// Turns the finished crack network into a planar graph and extracts its closed
// faces — each face is a shard of porcelain that can drift away once its
// boundary has fully cracked.

export function buildShards(sim, rng) {
  const { segs, bounds: B, boundaryPts, junctions, origin } = sim;

  // --- nodes / edges -------------------------------------------------------
  const nodes = [];
  const nodeMap = new Map();
  const key = (x, y) => Math.round(x * 256) + ',' + Math.round(y * 256);
  const node = (x, y) => {
    const k = key(x, y);
    let n = nodeMap.get(k);
    if (!n) { n = { id: nodes.length, x, y, out: [] }; nodes.push(n); nodeMap.set(k, n); }
    return n;
  };

  const edges = [];
  const edgeSet = new Set();
  function addEdge(a, b, seg, u0, u1) {
    if (a === b) return;
    const k = a.id < b.id ? a.id + '_' + b.id : b.id + '_' + a.id;
    if (edgeSet.has(k)) return;
    edgeSet.add(k);
    const e = { id: edges.length, a, b, seg, u0, u1, t: seg ? seg.t0 + (seg.t1 - seg.t0) * u1 : 0, face: [-1, -1] };
    const h0 = { e, dir: 0, from: a, to: b, ang: Math.atan2(b.y - a.y, b.x - a.x) };
    const h1 = { e, dir: 1, from: b, to: a, ang: Math.atan2(a.y - b.y, a.x - b.x) };
    e.h = [h0, h1];
    a.out.push(h0); b.out.push(h1);
    edges.push(e);
  }

  for (const s of segs) {
    const pts = [{ u: 0, x: s.ax, y: s.ay }, ...s.splits.sort((p, q) => p.u - q.u), { u: 1, x: s.bx, y: s.by }];
    let prev = node(pts[0].x, pts[0].y), pu = 0;
    for (let i = 1; i < pts.length; i++) {
      const n = node(pts[i].x, pts[i].y);
      if (n === prev) continue;
      addEdge(prev, n, s, pu, pts[i].u);
      prev = n; pu = pts[i].u;
    }
  }

  // porcelain border, split wherever a crack reached it
  const w = B.x1 - B.x0, h = B.y1 - B.y0, eps = 0.01;
  const per = (p) => {
    if (Math.abs(p.y - B.y0) < eps) return p.x - B.x0;
    if (Math.abs(p.x - B.x1) < eps) return w + (p.y - B.y0);
    if (Math.abs(p.y - B.y1) < eps) return w + h + (B.x1 - p.x);
    return 2 * w + h + (B.y1 - p.y);
  };
  const ring = [
    { x: B.x0, y: B.y0 }, { x: B.x1, y: B.y0 }, { x: B.x1, y: B.y1 }, { x: B.x0, y: B.y1 }, ...boundaryPts,
  ].map((p) => ({ p, k: per(p) })).sort((a, b) => a.k - b.k);
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i].p, b = ring[(i + 1) % ring.length].p;
    addEdge(node(a.x, a.y), node(b.x, b.y), null, 0, 0);
  }

  // --- faces via half-edge walk ---------------------------------------------
  for (const n of nodes) {
    n.out.sort((a, b) => a.ang - b.ang);
    n.out.forEach((hh, i) => (hh.idx = i));
  }
  const next = (hh) => {
    const rev = hh.e.h[1 - hh.dir];
    const list = hh.to.out;
    return list[(rev.idx - 1 + list.length) % list.length];
  };

  const cycles = [];
  for (const e of edges) for (const start of e.h) {
    if (start.cycle !== undefined) continue;
    const cyc = { id: cycles.length, hs: [], area: 0, boundary: false };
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
  const faces = [];
  for (const c of cycles) {
    if (c.area > 0.5) {
      c.face = faces.length;
      const pts = c.hs.map((hh) => hh.from);
      faces.push({ id: faces.length, cycle: c, pts, holes: [], area: c.area });
    }
  }
  for (const c of cycles) {
    if (c.face !== undefined) continue;
    if (c.boundary) { c.face = -1; continue; } // outer face
    // island inside some face: attach as a hole of the smallest containing face
    const p = c.hs[0].from;
    let host = null;
    for (const f of faces) if ((!host || f.area < host.area) && pointInPoly(p.x, p.y, f.pts)) host = f;
    c.face = host ? host.id : -1;
    if (host && c.area < -0.5) host.holes.push(c.hs.map((hh) => hh.from));
  }
  for (const e of edges) { e.face[0] = cycles[e.h[0].cycle].face; e.face[1] = cycles[e.h[1].cycle].face; }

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
      const p = pts[i], q = pts[(i + 1) % pts.length];
      const cr = p.x * q.y - q.x * p.y;
      a2 += cr; cx += (p.x + q.x) * cr; cy += (p.y + q.y) * cr;
    }
    if (Math.abs(a2) > 1e-6) { f.cx = cx / (3 * a2); f.cy = cy / (3 * a2); }
    else { f.cx = pts[0].x; f.cy = pts[0].y; }

    const path = new Path2D();
    for (const ring of [pts, ...f.holes]) {
      ring.forEach((p, i) => (i ? path.lineTo(p.x, p.y) : path.moveTo(p.x, p.y)));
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
  for (const e of edges) {
    if (!e.seg) continue;
    const [f0, f1] = e.face;
    if (f0 >= 0) faces[f0].edges.push(e);
    if (f1 >= 0 && f1 !== f0) faces[f1].edges.push(e);
  }

  let largest = null;
  for (const f of faces) if (!largest || f.area > largest.area) largest = f;
  if (largest) largest.largest = true;

  // junction blobs follow the faces around them
  for (const j of junctions) {
    const n = nodeMap.get(key(j.x, j.y));
    const fs = new Set();
    if (n) for (const hh of n.out) { fs.add(hh.e.face[0]); fs.add(hh.e.face[1]); }
    j.faces = [...fs];
  }

  const crackEdges = edges.filter((e) => e.seg);
  const drawOrder = [...faces].sort((a, b) => b.area - a.area);
  return { faces, edges: crackEdges, drawOrder, releasable: faces.filter((f) => f.release < Infinity).length };
}

function gauss(rng) { return (rng() + rng() + rng() - 1.5) * 2; }

function pointInPoly(x, y, pts) {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const a = pts[i], b = pts[j];
    if ((a.y > y) !== (b.y > y) && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
}
