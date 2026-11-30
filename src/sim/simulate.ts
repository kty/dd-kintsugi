// Simulation — runs to completion up front; every segment gets a birth time,
// playback just reveals segments in time order.

import type { Params } from '../core/params';
import { DEG, gauss as gaussOf, mulberry32, noise1 } from '../core/random';
import type { Bounds, Crack, Junction, Point, Seg } from './types';

export type SimParams = Pick<Params,
  | 'seed' | 'originX' | 'originY' | 'cracks' | 'spread' | 'direction' | 'angleJitter'
  | 'maxLength' | 'lengthFalloff' | 'speed' | 'speedFalloff' | 'maxDepth' | 'maxCracks'
  | 'branchChance' | 'branchAngle' | 'branchAngleJitter' | 'forkSymmetry' | 'minBranchSpacing' | 'stopOnHit'
  | 'stepSize' | 'wander' | 'wanderWavelength' | 'jitter' | 'curl' | 'curlVariance' | 'radialPull'>;

export interface SimResult {
  cracks: Crack[];
  segs: Seg[];
  junctions: Junction[];
  duration: number;
  maxSegDur: number;
  origin: Point;
  bounds: Bounds;
  boundaryPts: Point[];
}

// pass = crossing that must not stop the crack (own recent segments, parent/child near the
// branch point) but still has to become a graph node, or shard outlines self-intersect
interface Hit { t: number; u: number; seg: Seg; pass: boolean }

const CELL = 24;
const MAX_T = 6000;
const MAX_SEGS = 120000;

/** B = porcelain bounds; cracks are clipped exactly to it. */
export function simulate(P: SimParams, W: number, H: number, B: Bounds): SimResult {
  const rng = mulberry32(P.seed * 9973 + 1);
  const gauss = () => gaussOf(rng);
  const seedInt = (P.seed * 7919) | 0;

  const grid = new Map<number, Seg[]>();
  const cellKey = (cx: number, cy: number) => (cx * 73856093) ^ (cy * 19349663);

  const cracks: Crack[] = [];
  const segs: Seg[] = [];
  const junctions: Junction[] = [];
  const boundaryPts: Point[] = [];
  const ox = Math.min(B.x1 - 2, Math.max(B.x0 + 2, P.originX * W));
  const oy = Math.min(B.y1 - 2, Math.max(B.y0 + 2, P.originY * H));
  const step = Math.max(1, P.stepSize);

  // p is inside B; if q is outside, return where p→q exits (snapped exactly onto the edge)
  function clipToBounds(px: number, py: number, qx: number, qy: number) {
    let t = 1, sx: number | null = null, sy: number | null = null, tt: number;
    if (qx < B.x0 && (tt = (B.x0 - px) / (qx - px)) < t) { t = tt; sx = B.x0; sy = null; }
    if (qx > B.x1 && (tt = (B.x1 - px) / (qx - px)) < t) { t = tt; sx = B.x1; sy = null; }
    if (qy < B.y0 && (tt = (B.y0 - py) / (qy - py)) < t) { t = tt; sy = B.y0; sx = null; }
    if (qy > B.y1 && (tt = (B.y1 - py) / (qy - py)) < t) { t = tt; sy = B.y1; sx = null; }
    if (t >= 1) return null;
    t = Math.max(0, t);
    const x = sx ?? Math.min(B.x1, Math.max(B.x0, px + (qx - px) * t));
    const y = sy ?? Math.min(B.y1, Math.max(B.y0, py + (qy - py) * t));
    return { t, x, y };
  }

  const wobble = (c: Crack) =>
    noise1(c.noiseOff + c.s / Math.max(10, P.wanderWavelength), seedInt) * P.wander * DEG;

  function makeCrack(x: number, y: number, dir: number, gen: number, parent: Crack | null, parentS: number, t0: number) {
    const c: Crack = {
      id: cracks.length, gen, parent, parentS, t0,
      x, y, s: 0, alive: true, carry: 0, lastBranch: 0, segCount: 0, kink: 0, heading: 0,
      noiseOff: rng() * 1000, widthOff: rng() * 1000,
      speed: P.speed * Math.pow(P.speedFalloff, gen),
      maxLen: P.maxLength * Math.pow(P.lengthFalloff, gen) * (0.75 + 0.5 * rng()),
      curl: ((P.curl + gauss() * P.curlVariance) * DEG) / 100,
      birthX: x, birthY: y,
    };
    // base heading chosen so that heading + meander(0) == dir (no kink at birth)
    c.heading = dir - wobble(c);
    cracks.push(c);
    return c;
  }

  function insertSeg(seg: Seg) {
    const x0 = Math.floor(Math.min(seg.ax, seg.bx) / CELL), x1 = Math.floor(Math.max(seg.ax, seg.bx) / CELL);
    const y0 = Math.floor(Math.min(seg.ay, seg.by) / CELL), y1 = Math.floor(Math.max(seg.ay, seg.by) / CELL);
    for (let cx = x0; cx <= x1; cx++) for (let cy = y0; cy <= y1; cy++) {
      const k = cellKey(cx, cy);
      let arr = grid.get(k);
      if (!arr) grid.set(k, (arr = []));
      arr.push(seg);
    }
    segs.push(seg);
  }

  function related(c: Crack, seg: Seg) {
    const o = seg.c;
    const near = step * 4;
    if (o.parent === c) return Math.hypot(seg.ax - o.birthX, seg.ay - o.birthY) < near;
    if (c.parent === o) return Math.hypot(seg.ax - c.birthX, seg.ay - c.birthY) < near;
    return false;
  }

  // all intersections of p→q with existing segments, nearest first
  function findHits(c: Crack, px: number, py: number, qx: number, qy: number): Hit[] {
    const x0 = Math.floor(Math.min(px, qx) / CELL), x1 = Math.floor(Math.max(px, qx) / CELL);
    const y0 = Math.floor(Math.min(py, qy) / CELL), y1 = Math.floor(Math.max(py, qy) / CELL);
    const hits: Hit[] = [];
    const seen = new Set<Seg>();
    const rx = qx - px, ry = qy - py;
    for (let cx = x0; cx <= x1; cx++) for (let cy = y0; cy <= y1; cy++) {
      const arr = grid.get(cellKey(cx, cy));
      if (!arr) continue;
      for (const s of arr) {
        if ((s.ax === px && s.ay === py) || (s.bx === px && s.by === py)) continue;
        if (seen.has(s)) continue;
        seen.add(s);
        const pass = (s.c === c && s.idx >= c.segCount - 3) || related(c, s);
        const sx = s.bx - s.ax, sy = s.by - s.ay;
        const den = rx * sy - ry * sx;
        if (Math.abs(den) < 1e-9) continue;
        const t = ((s.ax - px) * sy - (s.ay - py) * sx) / den;
        const u = ((s.ax - px) * ry - (s.ay - py) * rx) / den;
        if (t > 1e-6 && t <= 1 && u >= 0 && u <= 1) hits.push({ t, u, seg: s, pass });
      }
    }
    return hits.sort((a, b) => a.t - b.t);
  }

  function advance(c: Crack) {
    c.heading += c.curl * step;
    if (P.radialPull) {
      const away = Math.atan2(c.y - oy, c.x - ox);
      let d = away - c.heading;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      c.heading += d * Math.min(1, (P.radialPull * step) / 40);
    }
    const wob = wobble(c);
    // correlated roughness: short random walk that decays → visible kinks, not sub-pixel noise
    c.kink = c.kink * 0.7 + gauss() * P.jitter * DEG * 0.6;
    const dir = c.heading + wob + c.kink;
    const qx = c.x + Math.cos(dir) * step;
    const qy = c.y + Math.sin(dir) * step;
    let nx = qx, ny = qy, frac = 1; // frac: how much of p→q this step actually covers

    const hits = findHits(c, c.x, c.y, qx, qy);
    let hit: Hit | null = null;
    const stop = P.stopOnHit ? hits.find((h) => !h.pass) : undefined;
    if (stop) {
      hit = stop;
      frac = hit.t;
      nx = c.x + (qx - c.x) * frac;
      ny = c.y + (qy - c.y) * frac;
    }
    const exit = clipToBounds(c.x, c.y, nx, ny);
    if (exit) {
      hit = null;
      frac *= exit.t;
      nx = exit.x;
      ny = exit.y;
    }

    const len = Math.hypot(nx - c.x, ny - c.y);
    // continuous birth time: each crack tip moves at constant speed from its own t0
    const seg: Seg = {
      ax: c.x, ay: c.y, bx: nx, by: ny, c, idx: c.segCount, sA: c.s, sB: c.s + len,
      t0: c.t0 + c.s / c.speed, t1: c.t0 + (c.s + len) / c.speed, drawn: 0, splits: [],
    };
    // record junctions so shards can be extracted later: the stopping hit, plus every
    // crossing passed through on the way (all of them when cracks don't stop on hits)
    if (hit) hit.seg.splits.push({ u: hit.u, x: nx, y: ny });
    for (const hh of hits) {
      if (hh.t >= frac) break;
      const pt = { x: c.x + (qx - c.x) * hh.t, y: c.y + (qy - c.y) * hh.t };
      seg.splits.push({ u: hh.t / frac, ...pt });
      hh.seg.splits.push({ u: hh.u, ...pt });
    }
    c.segCount++;
    insertSeg(seg);
    c.x = nx;
    c.y = ny;
    c.s += len;

    if (hit) {
      c.alive = false;
      junctions.push({ x: nx, y: ny, t: seg.t1, kind: 'hit', c, s: c.s, other: hit.seg.c, otherS: hit.seg.sA, faces: [] });
      return;
    }
    if (exit) {
      c.alive = false;
      boundaryPts.push({ x: nx, y: ny });
      return;
    }
    if (c.s >= c.maxLen) {
      c.alive = false;
      return;
    }

    // branching
    if (c.gen < P.maxDepth && cracks.length < P.maxCracks &&
        c.s - c.lastBranch > P.minBranchSpacing &&
        rng() < (P.branchChance * step) / 100) {
      const side = rng() < 0.5 ? -1 : 1;
      const ang = Math.max(2, P.branchAngle + gauss() * P.branchAngleJitter) * DEG;
      const cur = c.heading + wob;
      let childDir: number;
      if (rng() < P.forkSymmetry) {
        childDir = cur + side * ang * 0.5;
        c.heading -= side * ang * 0.5;
      } else {
        childDir = cur + side * ang;
      }
      makeCrack(nx, ny, childDir, c.gen + 1, c, c.s, seg.t1);
      c.lastBranch = c.s;
      junctions.push({ x: nx, y: ny, t: seg.t1, kind: 'branch', c, s: c.s, faces: [] });
    }
  }

  // primary cracks
  const n = Math.max(1, P.cracks | 0);
  const full = P.spread >= 359.9;
  for (let i = 0; i < n; i++) {
    let a: number;
    if (n === 1) a = P.direction;
    else if (full) a = P.direction + (360 * i) / n;
    else a = P.direction - P.spread / 2 + (P.spread * i) / (n - 1);
    a = (a + gauss() * P.angleJitter * 0.5) * DEG;
    makeCrack(ox, oy, a, 0, null, 0, 0);
  }

  let time = 0;
  while (time < MAX_T && segs.length < MAX_SEGS) {
    time++;
    let any = false;
    const snapshot = cracks.length;
    for (let i = 0; i < snapshot; i++) {
      const c = cracks[i]!;
      if (!c.alive) continue;
      any = true;
      let budget = c.speed + c.carry;
      while (budget >= step && c.alive) { advance(c); budget -= step; }
      c.carry = budget;
    }
    if (!any) break;
  }

  // playback order: segments complete in t1 order; partially-grown ones are drawn in between
  segs.sort((a, b) => a.t1 - b.t1);
  junctions.sort((a, b) => a.t - b.t);
  let duration = 0, maxSegDur = 0;
  for (const s of segs) {
    if (s.t1 > duration) duration = s.t1;
    if (s.t1 - s.t0 > maxSegDur) maxSegDur = s.t1 - s.t0;
  }
  return { cracks, segs, junctions, duration, maxSegDur, origin: { x: ox, y: oy }, bounds: B, boundaryPts };
}
