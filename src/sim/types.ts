import type { Shards } from './shards';

export interface Bounds { x0: number; y0: number; x1: number; y1: number }
export interface Point { x: number; y: number }

export interface Crack {
  id: number;
  gen: number;
  parent: Crack | null;
  /** arc length on the parent where this crack branched off */
  parentS: number;
  /** birth time (sim frames) */
  t0: number;
  x: number;
  y: number;
  /** arc length travelled */
  s: number;
  alive: boolean;
  carry: number;
  lastBranch: number;
  segCount: number;
  noiseOff: number;
  widthOff: number;
  speed: number;
  maxLen: number;
  curl: number;
  heading: number;
  kink: number;
  birthX: number;
  birthY: number;
  /** cached base width, computed lazily by the renderer */
  w0?: number;
}

export interface Split extends Point { u: number }

export interface Seg {
  ax: number; ay: number; bx: number; by: number;
  c: Crack;
  idx: number;
  sA: number; sB: number;
  t0: number; t1: number;
  /** fraction already drawn by the incremental line renderer */
  drawn: number;
  splits: Split[];
}

interface JunctionBase extends Point {
  t: number;
  c: Crack;
  s: number;
  /** ids of the shard faces around this junction (filled by buildShards) */
  faces: number[];
}
export type Junction =
  | (JunctionBase & { kind: 'branch' })
  | (JunctionBase & { kind: 'hit'; other: Crack; otherS: number });

export interface Sim {
  cracks: Crack[];
  segs: Seg[];
  junctions: Junction[];
  duration: number;
  maxSegDur: number;
  origin: Point;
  bounds: Bounds;
  boundaryPts: Point[];
  shards: Shards | null;
}
