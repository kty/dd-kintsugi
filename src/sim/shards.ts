// Turns the finished crack network into a planar graph and extracts its closed
// faces — each face is a shard of porcelain that can drift away once its
// boundary has fully cracked.

import { gauss, type Rng } from '@/core/random';
import type { SimResult } from './simulate';
import type { Point, Seg } from './types';

interface GraphNode extends Point { id: number; out: HalfEdge[] }

interface HalfEdge {
  e: Edge;
  dir: 0 | 1;
  from: GraphNode;
  to: GraphNode;
  ang: number;
  idx: number;
  cycle: number;
}

export interface Edge {
  id: number;
  a: GraphNode;
  b: GraphNode;
  /** null for porcelain-border edges */
  seg: Seg | null;
  u0: number;
  u1: number;
  t: number;
  face: [number, number];
  h: [HalfEdge, HalfEdge];
}
export type CrackEdge = Edge & { seg: Seg };

interface Cycle { id: number; hs: HalfEdge[]; area: number; boundary: boolean; face?: number }

export interface Face {
  id: number;
  cycle: Cycle;
  pts: Point[];
  holes: Point[][];
  area: number;
  /** sim time at which the shard comes loose (Infinity = never) */
  release: number;
  cx: number;
  cy: number;
  path: Path2D;
  edges: CrackEdge[];
  dist: number;
  baseAng: number;
  angJit: number;
  energy: number;
  spinR: number;
  depthR: number;
  largest?: boolean;
}

export interface Shards {
  faces: Face[];
  edges: CrackEdge[];
  drawOrder: Face[];
  releasable: number;
}

const isCrackEdge = (e: Edge): e is CrackEdge => e.seg !== null;

export function buildShards(sim: SimResult, rng: Rng): Shards {
  const { segs, bounds: B, boundaryPts, junctions, origin } = sim;

  // --- nodes / edges -------------------------------------------------------
  const nodes: GraphNode[] = [];
  const nodeMap = new Map<string, GraphNode>();
  const key = (x: number, y: number) => Math.round(x * 256) + ',' + Math.round(y * 256);
  const node = (x: number, y: number) => {
    const k = key(x, y);
    let n = nodeMap.get(k);
    if (!n) {
      n = { id: nodes.length, x, y, out: [] };
      nodes.push(n);
      nodeMap.set(k, n);
    }
    return n;
  };

  const edges: Edge[] = [];
  const edgeSet = new Set<string>();
  function addEdge(a: GraphNode, b: GraphNode, seg: Seg | null, u0: number, u1: number) {
    if (a === b) return;
    const k = a.id < b.id ? a.id + '_' + b.id : b.id + '_' + a.id;
    if (edgeSet.has(k)) return;
    edgeSet.add(k);
    const e = {
      id: edges.length, a, b, seg, u0, u1,
      t: seg ? seg.t0 + (seg.t1 - seg.t0) * u1 : 0,
      face: [-1, -1],
    } as Omit<Edge, 'h'> as Edge;
    const h0: HalfEdge = { e, dir: 0, from: a, to: b, ang: Math.atan2(b.y - a.y, b.x - a.x), idx: 0, cycle: -1 };
    const h1: HalfEdge = { e, dir: 1, from: b, to: a, ang: Math.atan2(a.y - b.y, a.x - b.x), idx: 0, cycle: -1 };
    e.h = [h0, h1];
    a.out.push(h0);
    b.out.push(h1);
    edges.push(e);
  }

  for (const s of segs) {
    const pts = [{ u: 0, x: s.ax, y: s.ay }, ...s.splits.sort((p, q) => p.u - q.u), { u: 1, x: s.bx, y: s.by }];
    let prev = node(pts[0]!.x, pts[0]!.y), pu = 0;
    for (let i = 1; i < pts.length; i++) {
      const p = pts[i]!;
      const n = node(p.x, p.y);
      if (n === prev) continue;
      addEdge(prev, n, s, pu, p.u);
      prev = n;
      pu = p.u;
    }
  }

  // porcelain border, split wherever a crack reached it
  const w = B.x1 - B.x0, h = B.y1 - B.y0, eps = 0.01;
  const per = (p: Point) => {
    if (Math.abs(p.y - B.y0) < eps) return p.x - B.x0;
    if (Math.abs(p.x - B.x1) < eps) return w + (p.y - B.y0);
    if (Math.abs(p.y - B.y1) < eps) return w + h + (B.x1 - p.x);
    return 2 * w + h + (B.y1 - p.y);
  };
  const ring = [
    { x: B.x0, y: B.y0 }, { x: B.x1, y: B.y0 }, { x: B.x1, y: B.y1 }, { x: B.x0, y: B.y1 }, ...boundaryPts,
  ].map((p) => ({ p, k: per(p) })).sort((a, b) => a.k - b.k);
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i]!.p, b = ring[(i + 1) % ring.length]!.p;
    addEdge(node(a.x, a.y), node(b.x, b.y), null, 0, 0);
  }

  // --- faces via half-edge walk ---------------------------------------------
  for (const n of nodes) {
    n.out.sort((a, b) => a.ang - b.ang);
    n.out.forEach((hh, i) => (hh.idx = i));
  }
  const next = (hh: HalfEdge) => {
    const rev = hh.e.h[1 - hh.dir]!;
    const list = hh.to.out;
    return list[(rev.idx - 1 + list.length) % list.length]!;
  };

  const cycles: Cycle[] = [];
  for (const e of edges) for (const start of e.h) {
    if (start.cycle !== -1) continue;
    const cyc: Cycle = { id: cycles.length, hs: [], area: 0, boundary: false };
    let cur = start;
    do {
      cur.cycle = cyc.id;
      cyc.hs.push(cur);
      cyc.area += (cur.from.x * cur.to.y - cur.to.x * cur.from.y) * 0.5;
      if (!cur.e.seg) cyc.boundary = true;
      cur = next(cur);
    } while (cur !== start && cyc.hs.length < 1e6);
    cycles.push(cyc);
  }

  // positive area (y-down) = bounded face; others are the outer face or holes
  const faces: Face[] = [];
  for (const c of cycles) {
    if (c.area > 0.5) {
      c.face = faces.length;
      const pts = c.hs.map((hh) => hh.from);
      faces.push({ id: faces.length, cycle: c, pts, holes: [], area: c.area } as Partial<Face> as Face);
    }
  }
  for (const c of cycles) {
    if (c.face !== undefined) continue;
    if (c.boundary) { c.face = -1; continue; } // outer face
    // island inside some face: attach as a hole of the smallest containing face
    const p = c.hs[0]!.from;
    let host: Face | null = null;
    for (const f of faces) if ((!host || f.area < host.area) && pointInPoly(p.x, p.y, f.pts)) host = f;
    c.face = host ? host.id : -1;
    if (host && c.area < -0.5) host.holes.push(c.hs.map((hh) => hh.from));
  }
  for (const e of edges) {
    e.face[0] = cycles[e.h[0].cycle]!.face!;
    e.face[1] = cycles[e.h[1].cycle]!.face!;
  }

  // --- per-face data ----------------------------------------------------------
  for (const f of faces) {
    // release when the last crack separating it from a neighbour has formed
    let rel = -Infinity;
    for (const hh of f.cycle.hs) {
      const e = hh.e;
      if (e.seg && e.face[0] !== e.face[1]) rel = Math.max(rel, e.t);
    }
    f.release = faces.length > 1 && rel > -Infinity ? rel : Infinity;

    // centroid
    let cx = 0, cy = 0, a2 = 0;
    const pts = f.pts;
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i]!, q = pts[(i + 1) % pts.length]!;
      const cr = p.x * q.y - q.x * p.y;
      a2 += cr;
      cx += (p.x + q.x) * cr;
      cy += (p.y + q.y) * cr;
    }
    if (Math.abs(a2) > 1e-6) { f.cx = cx / (3 * a2); f.cy = cy / (3 * a2); }
    else { f.cx = pts[0]!.x; f.cy = pts[0]!.y; }

    const path = new Path2D();
    for (const r of [pts, ...f.holes]) {
      r.forEach((p, i) => (i ? path.lineTo(p.x, p.y) : path.moveTo(p.x, p.y)));
      path.closePath();
    }
    f.path = path;
    f.edges = [];

    // drift personality
    const dx = f.cx - origin.x, dy = f.cy - origin.y;
    f.dist = Math.hypot(dx, dy);
    f.baseAng = f.dist > 2 ? Math.atan2(dy, dx) : rng() * Math.PI * 2;
    f.angJit = gauss(rng);
    f.energy = 0.6 + 0.8 * rng();
    f.spinR = gauss(rng);
    f.depthR = gauss(rng);
  }
  const crackEdges = edges.filter(isCrackEdge);
  for (const e of crackEdges) {
    const [f0, f1] = e.face;
    if (f0 >= 0) faces[f0]!.edges.push(e);
    if (f1 >= 0 && f1 !== f0) faces[f1]!.edges.push(e);
  }

  let largest: Face | null = null;
  for (const f of faces) if (!largest || f.area > largest.area) largest = f;
  if (largest) largest.largest = true;

  // junction blobs follow the faces around them
  for (const j of junctions) {
    const n = nodeMap.get(key(j.x, j.y));
    const fs = new Set<number>();
    if (n) for (const hh of n.out) { fs.add(hh.e.face[0]); fs.add(hh.e.face[1]); }
    j.faces = [...fs];
  }

  const drawOrder = [...faces].sort((a, b) => b.area - a.area);
  return { faces, edges: crackEdges, drawOrder, releasable: faces.filter((f) => f.release < Infinity).length };
}

function pointInPoly(x: number, y: number, pts: Point[]): boolean {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const a = pts[i]!, b = pts[j]!;
    if ((a.y > y) !== (b.y > y) && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
}

// ---------------------------------------------------------------------------
// Simple polygons for triangulation / physics
// ---------------------------------------------------------------------------

export interface SimplePolygon { outer: Point[]; holes: Point[][] }

function signedArea(pts: Point[]): number {
  let a = 0;
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i]!, q = pts[(i + 1) % pts.length]!;
    a += p.x * q.y - q.x * p.y;
  }
  return a / 2;
}

// A face's boundary walk is not a simple polygon: dead-end cracks inside the
// face make it run out and back along the same nodes (zero-width spikes), and
// an island hanging off a crack shows up as a loop reached through such a
// spike. Cut the walk into simple loops wherever it revisits a node (nodes are
// shared objects, so identity is exact); spikes collapse into 2-point loops
// and are dropped.
function splitLoops(ring: Point[]): Point[][] {
  const loops: Point[][] = [];
  const stack: Point[] = [];
  const at = new Map<Point, number>();
  for (const p of ring) {
    const i = at.get(p);
    if (i !== undefined) {
      const loop = stack.splice(i);
      for (const q of loop) at.delete(q);
      loops.push(loop);
    }
    at.set(p, stack.length);
    stack.push(p);
  }
  loops.push(stack);
  return loops.filter((l) => l.length >= 3 && Math.abs(signedArea(l)) > 0.01);
}

/**
 * The face as simple polygons (outer ring + holes, no repeated vertices), in
 * the face's own winding. Islands reached through dead-end cracks become holes.
 */
export function simplePolygons(f: Face): SimplePolygon[] {
  const outers: Point[][] = [];
  const holes: Point[][] = [];
  // bounded faces wind positive (y-down); hole rings arrive wound the other way
  for (const loop of splitLoops(f.pts)) (signedArea(loop) > 0 ? outers : holes).push(loop);
  for (const ring of f.holes) for (const loop of splitLoops(ring)) (signedArea(loop) < 0 ? holes : outers).push(loop);

  const polys = outers.map((outer) => ({ outer, holes: [] as Point[][], area: signedArea(outer) }));
  polys.sort((a, b) => a.area - b.area); // smallest container wins
  for (const h of holes) {
    const onOuter = new Set<Point>();
    const host = polys.find((p) => {
      onOuter.clear();
      for (const q of p.outer) onOuter.add(q);
      // test a hole vertex the outer ring doesn't share (they can touch at a pinch)
      const probe = h.find((q) => !onOuter.has(q)) ?? h[0]!;
      return pointInPoly(probe.x, probe.y, p.outer);
    });
    host?.holes.push(h);
  }
  return polys.map(({ outer, holes }) => ({ outer, holes }));
}
