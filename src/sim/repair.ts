// Kintsugi mode's timeline: the break played backwards, then gold lacquer laid
// on every seam, coat after coat, as soon as the two pieces on either side of it
// are back in place. Pure: no DOM, no three.js.
//
// Time here is the repair clock, in real seconds from the start of the replay
// (not sim frames): the fly-in is squeezed into `flySeconds` whatever the drift
// settings, and coats take as long as they are set to take.

import type { Params } from '../core/params';
import { noise1 } from '../core/random';
import type { Face, Shards } from './shards';
import type { Crack, Sim } from './types';

export type RepairParams = Pick<Params, 'flySeconds' | 'coats' | 'coatSeconds' | 'coatPause' | 'anchorLargest' | 'lostPieces'>;

/**
 * One seam: every crack edge between the same two pieces (or, for a hairline
 * crack that splits nothing off, inside the same piece), in order along the
 * cracks, so a coat can run along it from one end to the other.
 */
export interface Seam {
  faces: [number, number];
  /** pieces as x0, y0, x1, y1 (canvas px), in brush order */
  pts: Float32Array;
  /** arc length at the start of each piece, and the total at the end */
  at: Float32Array;
  length: number;
  /** smooth noise in [-1, 1] per piece: where the coat runs thicker or thinner */
  lump: Float32Array;
  /** per piece: the crack it lies on and how far along it, for the crack's own width */
  crack: Crack[];
  arc: Float32Array;
}

/**
 * Where three or more pieces meet (a Y or T in the cracks). The lacquer webs
 * across the corners between the arms there, like ink caught where strokes
 * cross: `arms` are the cracks leaving the point, each as x, y pairs from it
 * outward (up to ARM_REACH px), so the web can reach a chosen way along them.
 */
export interface Pool { x: number; y: number; faces: number[]; arms: Float32Array[]; rand: number }

/** How far along each arm a junction keeps its arm's path (px). */
export const ARM_REACH = 160;

export interface SeamGeometry { seams: Seam[]; pools: Pool[] }

const geometry = new WeakMap<Shards, SeamGeometry>();

/** The seams and pools of a shattered piece; cached per Shards. */
export function seamGeometry(sim: Pick<Sim, 'junctions'>, sh: Shards): SeamGeometry {
  let g = geometry.get(sh);
  if (g) return g;
  const byPair = new Map<string, Shards['edges']>();
  for (const e of sh.edges) {
    const [a, b] = e.face;
    // a === b: a crack that runs into a piece without splitting it off (a
    // hairline); it gets lacquer too, once that piece is home
    if (a < 0 || b < 0) continue;
    const key = a < b ? `${a},${b}` : `${b},${a}`;
    let list = byPair.get(key);
    if (!list) byPair.set(key, (list = []));
    list.push(e);
  }
  const seams: Seam[] = [];
  for (const [key, list] of byPair) {
    const arc = (e: Shards['edges'][number]) => e.seg.sA + (e.seg.sB - e.seg.sA) * Math.min(e.u0, e.u1);
    list.sort((p, q) => p.seg.c.id - q.seg.c.id || arc(p) - arc(q));
    const n = list.length;
    const pts = new Float32Array(n * 4), at = new Float32Array(n + 1), lump = new Float32Array(n);
    const crack: Crack[] = [], arcs = new Float32Array(n);
    let s = 0;
    list.forEach((e, i) => {
      // pieces of a crack run from its birth outward: keep that direction
      const fwd = e.u0 <= e.u1;
      const p = fwd ? e.a : e.b, q = fwd ? e.b : e.a;
      pts.set([p.x, p.y, q.x, q.y], i * 4);
      at[i] = s;
      s += Math.hypot(q.x - p.x, q.y - p.y);
      lump[i] = noise1(e.seg.c.widthOff + arc(e) / 110, 5151);
      crack.push(e.seg.c);
      arcs[i] = arc(e);
    });
    at[n] = s;
    const [a, b] = key.split(',').map(Number) as [number, number];
    seams.push({ faces: [a, b], pts, at, length: s, lump, crack, arc: arcs });
  }

  // the crack network as a graph, to walk the arms out of each junction
  const key = (x: number, y: number) => Math.round(x * 256) + ',' + Math.round(y * 256);
  interface GNode { x: number; y: number; next: GNode[] }
  const nodes = new Map<string, GNode>();
  const node = (p: { x: number; y: number }) => {
    const k = key(p.x, p.y);
    let n = nodes.get(k);
    if (!n) nodes.set(k, (n = { x: p.x, y: p.y, next: [] }));
    return n;
  };
  for (const e of sh.edges) {
    const a = node(e.a), b = node(e.b);
    a.next.push(b);
    b.next.push(a);
  }
  const pools: Pool[] = [];
  for (const j of sim.junctions) {
    const faces = [...new Set(j.faces.filter((f) => f >= 0))];
    const start = nodes.get(key(j.x, j.y));
    if (faces.length < 3 || !start) continue;
    const arms = start.next.map((first) => {
      const xy = [start.x, start.y];
      let prev = start, cur = first, len = 0;
      for (;;) {
        len += Math.hypot(cur.x - prev.x, cur.y - prev.y);
        xy.push(cur.x, cur.y);
        // carry on through plain bends; stop at the next junction or the reach
        if (len >= ARM_REACH || cur.next.length !== 2) break;
        const nxt = cur.next[0] === prev ? cur.next[1]! : cur.next[0]!;
        prev = cur;
        cur = nxt;
      }
      return Float32Array.from(xy);
    });
    const rand = (noise1(j.x * 0.013 + j.y * 0.007, 777) + 1) / 2;
    pools.push({ x: j.x, y: j.y, faces, arms, rand });
  }
  g = { seams, pools };
  geometry.set(sh, g);
  return g;
}

/** When, on the repair clock, each piece is back in place, and when the repair ends. */
export interface RepairTimeline {
  /** sim time the replay starts from: everything has flown off by then */
  start: number;
  /** sim time the fly-in ends at: every loose piece is home before it */
  floor: number;
  /** per face id: repair-clock second the piece lands (0 = never left); for a lost piece, when its hole is closed all round */
  landed: Float64Array;
  /** pieces that never come back (lostFaces) */
  lost: Set<number>;
  /** per seam (same order as SeamGeometry.seams): second its first coat starts */
  seamAt: Float64Array;
  /** per pool: second its first coat starts */
  poolAt: Float64Array;
  /** second the last coat on the last seam is done */
  end: number;
}

const isLoose = (P: Pick<RepairParams, 'anchorLargest'>, f: Face) => Number.isFinite(f.release) && !(P.anchorLargest && f.largest);

/**
 * Pieces too small to find again: they never fly back, and their hole is
 * filled with lacquer, as kintsugi fills a lost chip.
 */
export function lostFaces(P: Pick<RepairParams, 'lostPieces' | 'anchorLargest'>, sh: Shards): Set<number> {
  const lost = new Set<number>();
  if (P.lostPieces <= 0) return lost;
  for (const f of sh.faces) if (isLoose(P, f) && Math.abs(f.area) < P.lostPieces) lost.add(f.id);
  return lost;
}

/**
 * The sim time shown at repair second τ: from `start` (pieces gone) back down
 * to `floor` over flySeconds, on a log curve, so the pieces rush in from far
 * away and slow down as they land, landings spread out instead of bunched up.
 */
export function simTimeAt(P: Pick<RepairParams, 'flySeconds'>, tl: Pick<RepairTimeline, 'start' | 'floor'>, tau: number): number {
  const F = Math.max(0.01, P.flySeconds);
  const k = Math.min(1, Math.max(0, tau / F));
  if (tl.start <= tl.floor) return tl.floor;
  return tl.start * Math.pow(tl.floor / tl.start, k);
}

/** The inverse of simTimeAt: the repair second the sim time comes down to t. */
function secondAt(P: Pick<RepairParams, 'flySeconds'>, tl: Pick<RepairTimeline, 'start' | 'floor'>, t: number): number {
  if (tl.start <= tl.floor || t >= tl.start) return 0;
  const F = Math.max(0.01, P.flySeconds);
  return F * Math.min(1, Math.log(tl.start / Math.max(tl.floor, t)) / Math.log(tl.start / tl.floor));
}

/** One coat's cycle: the brush run plus the drying pause. */
const coatCycle = (P: Pick<RepairParams, 'coatSeconds' | 'coatPause'>) => Math.max(0.01, P.coatSeconds) + Math.max(0, P.coatPause);

/** `start` = sim time the pieces have all gone (the forward replay's end). */
export function repairTimeline(P: RepairParams, sh: Shards, geo: SeamGeometry, start: number): RepairTimeline {
  let minRelease = Infinity;
  for (const f of sh.faces) if (isLoose(P, f)) minRelease = Math.min(minRelease, f.release);
  const floor = Number.isFinite(minRelease) ? Math.max(0.5, minRelease * 0.8) : 0;
  const tl = { start: Math.max(start, floor), floor };
  const landed = new Float64Array(sh.faces.length);
  for (const f of sh.faces) landed[f.id] = isLoose(P, f) ? secondAt(P, tl, f.release) : 0;
  // a lost piece's hole is ready for lacquer once every piece around it is home
  const lost = lostFaces(P, sh);
  const ready = new Float64Array(landed);
  for (const id of lost) ready[id] = 0;
  for (const s of geo.seams) {
    const [a, b] = s.faces;
    if (lost.has(a) && !lost.has(b)) ready[a] = Math.max(ready[a]!, landed[b]!);
    if (lost.has(b) && !lost.has(a)) ready[b] = Math.max(ready[b]!, landed[a]!);
  }
  landed.set(ready);
  const latest = (faces: number[]) => Math.max(0, ...faces.map((f) => landed[f] ?? 0));
  const seamAt = Float64Array.from(geo.seams, (s) => latest(s.faces));
  const poolAt = Float64Array.from(geo.pools, (p) => latest(p.faces));
  const lastTouch = Math.max(0, ...seamAt, ...poolAt);
  const coats = Math.max(1, Math.round(P.coats));
  const end = lastTouch + (coats - 1) * coatCycle(P) + Math.max(0.01, P.coatSeconds);
  return { ...tl, landed, lost, seamAt, poolAt, end };
}

/** How far coat k (0-based) has run along a seam that was touched at `touchAt`: 0..1. */
export function coatProgress(P: Pick<RepairParams, 'coatSeconds' | 'coatPause'>, touchAt: number, k: number, tau: number): number {
  const t0 = touchAt + k * coatCycle(P);
  const p = (tau - t0) / Math.max(0.01, P.coatSeconds);
  return p >= 1 - 1e-9 ? 1 : Math.max(0, p); // the timeline's end rounds a hair short
}
