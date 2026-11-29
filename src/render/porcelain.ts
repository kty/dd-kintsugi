// Porcelain mode: full redraw every frame (video + moving shards).

import type { Params } from '@/core/params';
import { DEG, gauss, mulberry32 } from '@/core/random';
import type { CrackEdge, Face, Shards } from '@/sim/shards';
import type { Point } from '@/sim/types';
import type { Sim } from '@/sim/types';
import type { Rect } from '@/media';
import { junctionRadius, widthAt, type WidthParams } from './width';

export type DriftParams = Pick<Params,
  'anchorLargest' | 'driftSpeed' | 'driftSpread' | 'impactFalloff' | 'spin' | 'depthDrift' | 'driftEase' | 'gravity'>;

export type PorcelainParams = WidthParams & DriftParams & Pick<Params, 'showLines' | 'lineColor' | 'shardEdges'>;

export interface PorcelainFrame {
  ctx: CanvasRenderingContext2D;
  P: PorcelainParams;
  sim: Sim;
  source: CanvasImageSource;
  rect: Rect;
  width: number;
  height: number;
  t: number;
  /** per-face exit times from shardExits(): shards past theirs are not drawn */
  exits: Float64Array;
}

export const isReleased = (P: DriftParams, f: Face, t: number) => f.release <= t && !(P.anchorLargest && f.largest);

export interface DriftPose {
  /** eased distance travelled (sim frames at full speed) */
  d: number;
  /** offset from rest, canvas px (y down) */
  x: number;
  y: number;
  /** in-plane rotation, radians, clockwise on screen */
  rot: number;
  /** relative size change from floating toward (+) / away from (-) the viewer */
  depth: number;
}

/** Where a released shard has drifted to by time t. Shared by the 2D and 3D renderers. */
export function driftPose(P: DriftParams, f: Face, t: number): DriftPose {
  const tau = t - f.release;
  const ramp = Math.max(1, P.driftEase);
  const d = tau < ramp ? (tau * tau) / (2 * ramp) : tau - ramp / 2; // ease in, then constant velocity
  const falloff = 1 / (1 + (P.impactFalloff * f.dist) / 250);
  const v = P.driftSpeed * f.energy * falloff;
  const ang = f.baseAng + f.angJit * P.driftSpread * DEG;
  // gravity: free fall from release, each shard a little heavier or lighter (air drag)
  const g = P.gravity * (0.85 + 0.375 * (f.energy - 0.6));
  return {
    d,
    x: Math.cos(ang) * v * d,
    y: Math.sin(ang) * v * d + 0.5 * g * tau * tau,
    rot: (f.spinR * P.spin * DEG * d) / 100,
    depth: (f.depthR * P.depthDrift * d) / 1000,
  };
}

/** Safety cap: shards still in view this long after the last crack (e.g. no drift speed) just stop there. */
export const MAX_DRIFT_FRAMES = 6000;
const EXIT_SAMPLES = 256;
const EXIT_MARGIN = 4; // px around the canvas still counted as visible (line width, antialiasing)

/** Out-of-plane tumble personality of a 3D shard: an in-plane tilt axis and a rate. */
export function tumbleOf(seed: number, f: Face): { axisAng: number; rate: number } {
  const rng = mulberry32((seed * 131 + f.id * 7919 + 3) | 0);
  const axisAng = rng() * Math.PI * 2;
  return { axisAng, rate: gauss(rng) };
}

export interface ExitView {
  W: number;
  H: number;
  /** sim time the last crack forms */
  duration: number;
  /** the 3D renderer's slabs, or null for the flat 2D renderer */
  slab: { thickness: number; seed: number; tumble: number } | null;
}

interface Outline { r: number; hull: Point[] }
const outlines = new WeakMap<Shards, Outline[]>();

// per face: bounding radius around the centroid (the pivot of spin and tumble)
// and the convex hull of the outline, centroid-relative
function shardOutlines(sh: Shards): Outline[] {
  let o = outlines.get(sh);
  if (o) return o;
  o = sh.faces.map((f) => {
    const pts = f.pts.map((p) => ({ x: p.x - f.cx, y: p.y - f.cy }));
    return { r: Math.max(0, ...pts.map((p) => Math.hypot(p.x, p.y))), hull: convexHull(pts) };
  });
  outlines.set(sh, o);
  return o;
}

function convexHull(pts: Point[]): Point[] {
  const p = [...pts].sort((a, b) => a.x - b.x || a.y - b.y);
  if (p.length < 3) return p;
  const cross = (o: Point, a: Point, b: Point) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
  const lo: Point[] = [], hi: Point[] = [];
  for (const q of p) { while (lo.length > 1 && cross(lo.at(-2)!, lo.at(-1)!, q) <= 0) lo.pop(); lo.push(q); }
  for (const q of p.reverse()) { while (hi.length > 1 && cross(hi.at(-2)!, hi.at(-1)!, q) <= 0) hi.pop(); hi.push(q); }
  return [...lo.slice(0, -1), ...hi.slice(0, -1)];
}

/**
 * Whether any part of the shard can be on screen at time t, using exactly the
 * pose the renderer gives it. The shard is convex-hulled, so a hull fully past
 * one edge of the canvas means the shard is too.
 */
function onScreen(P: DriftParams, f: Face, t: number, o: Outline, v: ExitView, tumbleAng: number): boolean {
  const p = driftPose(P, f, t);
  const cos = Math.cos(p.rot), sin = Math.sin(p.rot);
  const out = { l: true, r: true, t: true, b: true };
  const add = (x: number, y: number) => {
    out.l &&= x < -EXIT_MARGIN; out.r &&= x > v.W + EXIT_MARGIN;
    out.t &&= y < -EXIT_MARGIN; out.b &&= y > v.H + EXIT_MARGIN;
  };
  const x0 = f.cx + p.x, y0 = f.cy + p.y;
  if (!v.slab) {
    // 2D: rotate, then scale about the centroid (applyShardTransform)
    const sc = Math.min(3, Math.max(0.3, 1 + p.depth));
    for (const q of o.hull) add(x0 + sc * (q.x * cos - q.y * sin), y0 + sc * (q.x * sin + q.y * cos));
  } else {
    // 3D: same transform as Porcelain3D.update(), projected through its camera.
    // World is y-up; local outline points are (x, -y, z) with z in [-thickness, 0].
    const D = v.H / 2 / Math.tan(15 * DEG);
    const wz0 = Math.min(D * 0.85, D * (1 - 1 / Math.max(0.2, 1 + p.depth)));
    const { axisAng } = tumbleOf(v.slab.seed, f);
    const kx = Math.cos(axisAng), ky = Math.sin(axisAng);
    const th = (tumbleAng * v.slab.tumble * DEG * p.d) / 100;
    const ct = Math.cos(th), st = Math.sin(th);
    for (const q of o.hull) {
      for (const lz of [0, -v.slab.thickness]) {
        const lx = q.x, ly = -q.y;
        // tumble: Rodrigues about the in-plane axis k
        const kd = kx * lx + ky * ly;
        let ax = lx * ct + ky * lz * st + kx * kd * (1 - ct);
        let ay = ly * ct - kx * lz * st + ky * kd * (1 - ct);
        const az = lz * ct + (kx * ly - ky * lx) * st;
        // spin: -rot about z in y-up world = clockwise on screen
        const bx = ax * cos + ay * sin, by = -ax * sin + ay * cos;
        ax = bx; ay = by;
        const wx = x0 + ax, wy = -y0 + ay, wz = wz0 + az;
        const k = D / Math.max(1e-3, D - wz);
        add(v.W / 2 + (wx - v.W / 2) * k, v.H / 2 - (wy + v.H / 2) * k);
      }
    }
  }
  return !(out.l || out.r || out.t || out.b);
}

let exitCache: { sh: Shards; key: string; exits: Float64Array } | null = null;

/**
 * Sim time at which each released shard has drifted off screen for good
 * (Infinity for shards that never come loose or are still in view at the cap,
 * MAX_DRIFT_FRAMES after the last crack). Poses are sampled from the cap
 * backwards, so a shard that only ducks out of view mid-rotation and swings
 * back in is not counted as gone.
 */
export function shardExits(P: DriftParams, sh: Shards, v: ExitView): Float64Array {
  const key = JSON.stringify([P.anchorLargest, P.driftSpeed, P.driftSpread, P.impactFalloff, P.spin, P.depthDrift, P.driftEase, P.gravity, v]);
  if (exitCache?.sh === sh && exitCache.key === key) return exitCache.exits;
  const outl = shardOutlines(sh);
  const exits = new Float64Array(sh.faces.length).fill(Infinity);
  const tCap = v.duration + MAX_DRIFT_FRAMES;
  for (const f of sh.faces) {
    if (!isReleased(P, f, tCap)) continue;
    const tumbleAng = v.slab ? tumbleOf(v.slab.seed, f).rate : 0;
    const span = tCap - f.release;
    let exit = f.release; // off screen from the start (media larger than the canvas)
    for (let i = EXIT_SAMPLES; i >= 0; i--) {
      const t = f.release + (span * i) / EXIT_SAMPLES;
      if (onScreen(P, f, t, outl[f.id]!, v, tumbleAng)) {
        exit = i === EXIT_SAMPLES ? Infinity : f.release + (span * (i + 1)) / EXIT_SAMPLES;
        break;
      }
    }
    exits[f.id] = exit;
  }
  exitCache = { sh, key, exits };
  return exits;
}

/** Sim time at which nothing moves on screen any more. */
export function settleTime(P: DriftParams, sh: Shards, v: ExitView): number {
  const tCap = v.duration + MAX_DRIFT_FRAMES;
  const exits = shardExits(P, sh, v);
  let end = v.duration;
  for (const f of sh.faces) if (isReleased(P, f, tCap)) end = Math.max(end, Math.min(tCap, exits[f.id]!));
  return end;
}

function applyShardTransform(ctx: CanvasRenderingContext2D, P: PorcelainParams, f: Face, t: number) {
  const p = driftPose(P, f, t);
  const sc = Math.min(3, Math.max(0.3, 1 + p.depth));
  ctx.translate(f.cx + p.x, f.cy + p.y);
  ctx.rotate(p.rot);
  ctx.scale(sc, sc);
  ctx.translate(-f.cx, -f.cy);
}

// stroke graph edges grown by time t, batched by (quantised) width
function strokeEdges(ctx: CanvasRenderingContext2D, P: PorcelainParams, list: CrackEdge[], t: number) {
  const buckets = new Map<number, Path2D>();
  for (const e of list) {
    const s = e.seg;
    const frac = s.t1 > s.t0 ? (t - s.t0) / (s.t1 - s.t0) : 1;
    const uEnd = Math.min(e.u1, frac);
    if (uEnd <= e.u0) continue;
    const w = widthAt(P, s.c, s.sA + (s.sB - s.sA) * (e.u0 + uEnd) * 0.5);
    const k = Math.max(1, Math.round(w * 4));
    let path = buckets.get(k);
    if (!path) buckets.set(k, (path = new Path2D()));
    const dx = s.bx - s.ax, dy = s.by - s.ay;
    path.moveTo(s.ax + dx * e.u0, s.ay + dy * e.u0);
    path.lineTo(s.ax + dx * uEnd, s.ay + dy * uEnd);
  }
  for (const [k, path] of buckets) {
    ctx.lineWidth = k / 4;
    ctx.stroke(path);
  }
}

export function renderPorcelain({ ctx, P, sim, source, rect: r, width, height, t, exits }: PorcelainFrame): void {
  const sh = sim.shards;
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, width, height);
  if (!sh) return;

  const released = sh.drawOrder.filter((f) => isReleased(P, f, t));
  const relSet = new Set(released.map((f) => f.id));

  // 1. intact porcelain, with holes where shards have left
  ctx.drawImage(source, r.x, r.y, r.w, r.h);
  if (released.length) {
    ctx.fillStyle = '#000';
    ctx.strokeStyle = '#000';
    ctx.lineWidth = 1.5;
    ctx.lineJoin = 'round';
    for (const f of released) { ctx.fill(f.path, 'evenodd'); ctx.stroke(f.path); }
  }

  // 2. drifting shards (gone ones leave only their hole)
  const visible = released.filter((f) => t < exits[f.id]!);
  for (const f of visible) {
    ctx.save();
    applyShardTransform(ctx, P, f, t);
    ctx.clip(f.path, 'evenodd');
    ctx.drawImage(source, r.x, r.y, r.w, r.h);
    ctx.restore();
  }

  if (!P.showLines) return;

  // 3. crack lines: static where any neighbour is still intact, else carried by shards
  ctx.strokeStyle = P.lineColor;
  ctx.fillStyle = P.lineColor;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const isStatic = (e: CrackEdge) => !relSet.has(e.face[0]) || !relSet.has(e.face[1]);
  strokeEdges(ctx, P, sh.edges.filter(isStatic), t);
  if (P.shardEdges) {
    for (const f of visible) {
      ctx.save();
      applyShardTransform(ctx, P, f, t);
      strokeEdges(ctx, P, f.edges, t);
      ctx.restore();
    }
  }

  // 4. junction pools
  if (P.junctionBlob > 0) {
    const still = new Path2D();
    for (const j of sim.junctions) {
      if (j.t > t) break;
      const rad = junctionRadius(P, j);
      if (rad < 0.6) continue;
      const host = j.faces.length && j.faces.every((id) => relSet.has(id)) ? sh.faces[j.faces[0]!] : undefined;
      if (!host) {
        still.moveTo(j.x + rad, j.y);
        still.arc(j.x, j.y, rad, 0, Math.PI * 2);
        continue;
      }
      if (!P.shardEdges || t >= exits[host.id]!) continue;
      ctx.save();
      applyShardTransform(ctx, P, host, t);
      ctx.beginPath();
      ctx.arc(j.x, j.y, rad, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    ctx.fill(still);
  }
}
