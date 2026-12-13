// Kintsugi mode's timeline: the break played backwards, then gold lacquer laid
// on every seam, coat after coat, as soon as the two pieces on either side of it
// are back in place. Pure: no DOM, no three.js.
//
// Time here is the repair clock, in real seconds from the start of the replay
// (not sim frames). The video's length is set, and three moments on its clock:
// when the first piece lands, when the last one does, and when the gold is
// done. The replay is bent to hit the two landings exactly (whatever the drift
// settings), the finished piece holds still after the gold, and the gold flows
// at whatever speed gets the last coat done by then.

import { clockSeconds, formatClock, type Params } from '../core/params';
import { noise1 } from '../core/random';
import type { Face, Shards } from './shards';
import type { Crack, Sim } from './types';

export type RepairParams = Pick<Params, 'take' | 'finalLength' | 'previewLength' | 'startAt' | 'firstLanding' | 'lastLanding' | 'goldDone' | 'coats' | 'dryPause' | 'anchorLargest' | 'lostPieces'>;
type TimingParams = Pick<RepairParams, 'take' | 'finalLength' | 'previewLength' | 'startAt' | 'firstLanding' | 'lastLanding' | 'goldDone'>;

/** The video's length and where its parts end, in seconds. */
export interface RepairTiming {
  /** the whole video */
  total: number;
  /** the pieces start coming in here: before it, nothing but the empty frame */
  started: number;
  /** the first piece lands here: before it, the pieces are still flying in */
  firstLanded: number;
  /** the last piece lands here */
  reassembled: number;
  /** the last coat is done here; the finished piece holds still after it */
  gilded: number;
}

/** Least time each part keeps, as a share of the length, however the moments are typed. */
const GAP = 0.01, GOLD_SLIVER = 0.02;

/**
 * The timing the chosen take (preview or final) asks for. The moments are
 * typed on the final video's clock; a preview squeezes them in proportion.
 */
export function repairTiming(P: TimingParams): RepairTiming {
  const final = Math.max(1, clockSeconds(P.finalLength) ?? 60);
  const total = P.take === 'final' ? final : Math.max(1, clockSeconds(P.previewLength) ?? 10);
  // as shares of the final length, kept in order with a little room for each part
  const at = (v: string, fallback: number) => (clockSeconds(v) ?? fallback * final) / final;
  const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
  const start = clamp((clockSeconds(P.startAt) ?? 0) / final, 0, 1 - GOLD_SLIVER - 2 * GAP);
  const first = clamp(at(P.firstLanding, 0.2), start + GAP, 1 - GOLD_SLIVER - GAP);
  const last = clamp(at(P.lastLanding, 0.5), first + GAP, 1 - GOLD_SLIVER);
  const gold = clamp(at(P.goldDone, 0.9), last + GOLD_SLIVER, 1);
  return { total, started: total * start, firstLanded: total * first, reassembled: total * last, gilded: total * gold };
}

/**
 * How the replay runs: `u` is how far it has come down from all pieces gone
 * (0) to just before the first crack let go (1), on a log scale of sim time,
 * so pieces rush in from far away and slow down as they land. The repair
 * clock is bent through the typed landings: a smooth curve through
 * (0, 0), (first landing's u, its second), (last landing's u, its second) and
 * on to u = 1, monotone, without kinks.
 */
export interface ReplayCurve { sec: number[]; u: number[]; slope: number[] }

/** A monotone cubic (Fritsch–Carlson) through the knots: seconds → u. */
function replayCurve(sec: number[], u: number[]): ReplayCurve {
  const n = sec.length, d: number[] = [], m: number[] = new Array(n).fill(0);
  for (let i = 0; i < n - 1; i++) d.push((u[i + 1]! - u[i]!) / (sec[i + 1]! - sec[i]!));
  m[0] = d[0]!;
  m[n - 1] = d[n - 2]!;
  for (let i = 1; i < n - 1; i++) {
    const a = d[i - 1]!, b = d[i]!;
    // a mean that leans to the gentler side, so a long slow stretch isn't rushed into
    m[i] = a * b <= 0 ? 0 : (2 * a * b) / (a + b);
  }
  // keep it monotone: no overshoot between knots
  for (let i = 0; i < n - 1; i++) {
    const di = d[i]!;
    if (di === 0) { m[i] = 0; m[i + 1] = 0; continue; }
    const a = m[i]! / di, b = m[i + 1]! / di, h = a * a + b * b;
    if (h > 9) { const t = 3 / Math.sqrt(h); m[i] = t * a * di; m[i + 1] = t * b * di; }
  }
  return { sec, u, slope: m };
}

function curveAt(c: ReplayCurve, tau: number): number {
  const { sec, u, slope } = c, n = sec.length;
  if (tau <= sec[0]!) return u[0]!;
  if (tau >= sec[n - 1]!) return u[n - 1]!;
  let i = 0;
  while (tau > sec[i + 1]!) i++;
  const h = sec[i + 1]! - sec[i]!, t = (tau - sec[i]!) / h, t2 = t * t, t3 = t2 * t;
  return (2 * t3 - 3 * t2 + 1) * u[i]! + (t3 - 2 * t2 + t) * h * slope[i]! + (-2 * t3 + 3 * t2) * u[i + 1]! + (t3 - t2) * h * slope[i + 1]!;
}

/** The repair second the replay reaches u: the curve, read backwards. */
function curveSecond(c: ReplayCurve, target: number): number {
  const n = c.sec.length;
  if (target <= c.u[0]!) return c.sec[0]!;
  if (target >= c.u[n - 1]!) return c.sec[n - 1]!;
  for (let i = 0; i < n; i++) if (Math.abs(c.u[i]! - target) < 1e-12) return c.sec[i]!;
  let lo = c.sec[0]!, hi = c.sec[n - 1]!;
  for (let k = 0; k < 60; k++) {
    const mid = (lo + hi) / 2;
    if (curveAt(c, mid) < target) lo = mid; else hi = mid;
  }
  return (lo + hi) / 2;
}

/**
 * One seam: every crack edge between the same two pieces (or, for a hairline
 * crack that splits nothing off, inside the same piece), in order along the
 * cracks, so a coat can run along it from one end to the other.
 */
export interface Seam {
  faces: [number, number];
  /** pieces as x0, y0, x1, y1 (canvas px), in brush order */
  pts: Float32Array;
  /**
   * How far the gold has to run to reach the start of each piece. A seam can
   * be made of several unbroken runs (stretches of different cracks); the
   * gold flows down all of them at once, each from its own start, so `at`
   * counts from the start of the piece's run.
   */
  at: Float32Array;
  /** the longest run: how far the gold flows before the seam is covered */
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
    const pts = new Float32Array(n * 4), at = new Float32Array(n), lump = new Float32Array(n);
    const crack: Crack[] = [], arcs = new Float32Array(n);
    let s = 0, longest = 0;
    list.forEach((e, i) => {
      // pieces of a crack run from its birth outward: keep that direction
      const fwd = e.u0 <= e.u1;
      const p = fwd ? e.a : e.b, q = fwd ? e.b : e.a;
      pts.set([p.x, p.y, q.x, q.y], i * 4);
      // a piece that doesn't carry on from the one before starts a new run
      if (i > 0 && Math.hypot(p.x - pts[i * 4 - 2]!, p.y - pts[i * 4 - 1]!) > 0.01) s = 0;
      at[i] = s;
      s += Math.hypot(q.x - p.x, q.y - p.y);
      longest = Math.max(longest, s);
      lump[i] = noise1(e.seg.c.widthOff + arc(e) / 110, 5151);
      crack.push(e.seg.c);
      arcs[i] = arc(e);
    });
    const [a, b] = key.split(',').map(Number) as [number, number];
    seams.push({ faces: [a, b], pts, at, length: longest, lump, crack, arc: arcs });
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
export interface RepairTimeline extends RepairTiming {
  /** sim time the replay starts from: everything has flown off by then */
  start: number;
  /** sim time the fly-in ends at: every loose piece is home before it */
  floor: number;
  /** how the repair clock runs through the replay */
  curve: ReplayCurve;
  /** per face id: repair-clock second the piece lands (0 = never left); for a lost piece, when its hole is closed all round */
  landed: Float64Array;
  /** pieces that never come back (lostFaces) */
  lost: Set<number>;
  /** per seam (same order as SeamGeometry.seams): second its first coat starts */
  seamAt: Float64Array;
  /** per pool: second its first coat starts */
  poolAt: Float64Array;
  /** second the last coat on the last seam is done (= gilded) */
  end: number;
  /** the gold's flow speed (px per second), worked out from the timing */
  speed: number;
  /** coats, and the pause after each, × its run */
  coats: number;
  pause: number;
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

/** How far the replay has come down at sim time t: 0 = all pieces gone, 1 = the floor. */
function replayU(tl: Pick<RepairTimeline, 'start' | 'floor'>, t: number): number {
  if (tl.start <= tl.floor || t >= tl.start) return 0;
  return Math.min(1, Math.log(tl.start / Math.max(tl.floor, t)) / Math.log(tl.start / tl.floor));
}

/**
 * The sim time shown at repair second τ: from `start` (pieces gone) back down
 * to `floor`, on a log curve, so the pieces rush in from far away and slow
 * down as they land, the clock bent so the landings fall where they were set.
 */
export function simTimeAt(tl: Pick<RepairTimeline, 'start' | 'floor' | 'curve'>, tau: number): number {
  if (tl.start <= tl.floor) return tl.floor;
  return tl.start * Math.pow(tl.floor / tl.start, curveAt(tl.curve, tau));
}

/**
 * How far (px) the gold runs to fill a junction's web or a lost chip: they
 * take as long as a seam of this length.
 */
export const FILL_RUN = 120;

/** The timing, spelled out a line per part, for a read-out. */
export function timingLines(tl: Pick<RepairTimeline, 'started' | 'firstLanded' | 'reassembled' | 'end' | 'total' | 'speed'>): string[] {
  const c = (s: number) => formatClock(Math.round(s));
  return [
    ...(tl.started > 0 ? [`empty ${c(0)}–${c(tl.started)}`] : []),
    `flying in ${c(tl.started)}–${c(tl.firstLanded)}`,
    `landing ${c(tl.firstLanded)}–${c(tl.reassembled)}`,
    `gold to ${c(tl.end)}, ${tl.speed < 10 ? tl.speed.toFixed(1) : Math.round(tl.speed)} px/s`,
    `hold ${c(tl.end)}–${c(tl.total)}`,
  ];
}

/** `start` = sim time the pieces have all gone (the forward replay's end). */
export function repairTimeline(P: RepairParams, sh: Shards, geo: SeamGeometry, start: number): RepairTimeline {
  let minRelease = Infinity;
  for (const f of sh.faces) if (isLoose(P, f)) minRelease = Math.min(minRelease, f.release);
  const floor = Number.isFinite(minRelease) ? Math.max(0.5, minRelease * 0.8) : 0;
  const timing = repairTiming(P);
  const ends = { start: Math.max(start, floor), floor };
  const lost = lostFaces(P, sh);
  // where the first and the last piece to come back land on the replay, to
  // pin them to the set seconds; with nothing coming back, a plain straight run
  let uFirst = Infinity, uLast = -Infinity;
  for (const f of sh.faces) {
    if (!isLoose(P, f) || lost.has(f.id)) continue;
    const u = replayU(ends, f.release);
    uFirst = Math.min(uFirst, u);
    uLast = Math.max(uLast, u);
  }
  const { started: t0, firstLanded: t1, reassembled: t2 } = timing;
  // held at all pieces gone until they start coming in
  const lead = (sec: number[], u: number[]): [number[], number[]] => (t0 > 0 ? [[0, ...sec], [0, ...u]] : [sec, u]);
  let curve: ReplayCurve;
  if (!(uLast > uFirst) || uFirst <= 0 || uLast >= 1) {
    // one piece, or none: land it (or them) at the last landing
    const u = Number.isFinite(uLast) ? Math.min(Math.max(uLast, 1e-6), 1 - 1e-6) : 0.5;
    curve = replayCurve(...lead([t0, t2, t2 + ((t2 - t0) * (1 - u)) / u], [0, u, 1]));
  } else {
    // after the last landing the replay keeps the landing's pace down to the floor
    const tail = ((1 - uLast) * (t2 - t1)) / (uLast - uFirst);
    curve = replayCurve(...lead([t0, t1, t2, t2 + tail], [0, uFirst, uLast, 1]));
  }
  const tl = { ...ends, curve, ...timing };
  const landed = new Float64Array(sh.faces.length);
  for (const f of sh.faces) landed[f.id] = isLoose(P, f) ? curveSecond(curve, replayU(ends, f.release)) : 0;
  // a lost piece's hole is ready for lacquer once every piece around it is home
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
  // The gold's speed: the slowest that still gets every last coat done by
  // `gilded`. A run of L px touched at t needs L × runs / speed seconds,
  // `runs` = the coats plus their pauses, counted in coat runs.
  const coats = Math.max(1, Math.round(P.coats)), pause = Math.max(0, P.dryPause);
  const runs = coats + (coats - 1) * pause;
  let speed = 1;
  const need = (at: number, length: number) => { speed = Math.max(speed, (length * runs) / Math.max(1e-3, timing.gilded - at)); };
  geo.seams.forEach((s, i) => need(seamAt[i]!, s.length));
  poolAt.forEach((at) => need(at, FILL_RUN));
  for (const id of lost) need(landed[id]!, FILL_RUN);
  return { ...tl, landed, lost, seamAt, poolAt, coats, pause, speed, end: timing.gilded };
}

/**
 * How far coat k (0-based) has run along something `length` px long that was
 * touched at `touchAt`: 0..1. The gold flows at one steady speed, so a long
 * seam takes longer than a short one, like water finding its way down; each
 * coat is followed by a pause in proportion to its run.
 */
export function coatProgress(tl: Pick<RepairTimeline, 'speed' | 'pause'>, touchAt: number, length: number, k: number, tau: number): number {
  const run = Math.max(1e-3, length / tl.speed);
  const p = (tau - touchAt - k * run * (1 + tl.pause)) / run;
  return p >= 1 - 1e-9 ? 1 : Math.max(0, p); // the timeline's end rounds a hair short
}
