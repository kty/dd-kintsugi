import { Pane } from 'https://cdn.jsdelivr.net/npm/tweakpane@4.0.5/dist/tweakpane.min.js';
import { buildShards } from './shards.js';
import { attachTips } from './tips.js';

// ---------------------------------------------------------------------------
// Params
// ---------------------------------------------------------------------------

const DEFAULTS = {
  // canvas: fixed render resolution, scaled to fit the window
  canvasWidth: 1920,
  canvasHeight: 1080,

  seed: 7,
  originX: 0.5,
  originY: 0.5,

  // shape: how the impact starts
  cracks: 5,            // primary cracks from the impact point
  spread: 360,          // angular range they fan out over (deg)
  direction: 0,         // centre of the fan (deg)
  angleJitter: 15,      // randomness of the starting angles (deg)

  // growth
  maxLength: 900,       // length of a primary crack (px)
  lengthFalloff: 0.6,   // child length multiplier per generation
  speed: 6,             // primary crack speed (px / frame)
  speedFalloff: 0.85,   // child speed multiplier per generation
  maxDepth: 4,          // max branching generations
  maxCracks: 400,

  // branching
  branchChance: 1.2,    // expected branches per 100px
  branchAngle: 45,      // deg
  branchAngleJitter: 15,
  forkSymmetry: 0.3,    // 0 = side branch, 1 = symmetric Y fork
  minBranchSpacing: 30, // px between branches on one crack
  stopOnHit: true,      // cracks terminate when they reach another crack (T-junctions → cells)

  // path character
  stepSize: 4,          // segment length (px) — bigger = more angular
  wander: 25,           // low-frequency meander amplitude (deg)
  wanderWavelength: 220,// px per meander
  jitter: 6,            // high-frequency per-step roughness (deg)
  curl: 0,              // constant bend (deg / 100px), sweeping arcs
  curlVariance: 10,     // per-crack random bend (deg / 100px)
  radialPull: 0,        // steer away from impact point

  // look
  lineWidth: 3,
  widthFalloff: 0.7,    // child width relative to parent at the branch point
  taper: 0.7,           // thinning toward crack tips
  widthNoise: 0.4,      // lumpy thickness, like hand-applied lacquer
  minWidth: 0.4,
  junctionBlob: 1.4,    // pooling at junctions
  showLines: true,      // false = cracks only cut, never drawn
  lineColor: '#ffffff',

  // porcelain (dropped image / video) + shards
  mediaFit: 'contain',  // contain | cover
  mediaScale: 0.85,
  driftSpeed: 0.08,     // px per sim frame
  driftSpread: 25,      // deg of randomness around "away from impact"
  impactFalloff: 0.6,   // far shards get less push
  spin: 4,              // deg per 100 sim frames
  depthDrift: 0.15,     // shards float toward / away from camera
  driftEase: 120,       // sim frames to reach full drift speed
  driftTime: 900,       // sim frames shards keep drifting after the last crack
  anchorLargest: false, // keep the biggest piece in place
  shardEdges: true,     // shards carry their white crack edges

  // playback
  playbackSpeed: 0.25,  // sim frames per 1/60 s (log slider in the GUI)
  autoLoop: false,
  holdSeconds: 2,
  replayOnEdit: false,
};

const PRESETS = {
  'Default': {},
  'Single line': {
    cracks: 2, spread: 360, angleJitter: 12, branchChance: 0, maxLength: 3000, speed: 8,
    wander: 22, wanderWavelength: 260, jitter: 16, stepSize: 2.5, curlVariance: 4,
    lineWidth: 3.5, widthNoise: 0.7, taper: 0.15, junctionBlob: 0,
  },
  'Forked branch': {
    cracks: 2, spread: 360, angleJitter: 30, branchChance: 0.45, branchAngle: 50, branchAngleJitter: 20,
    forkSymmetry: 0.2, maxDepth: 2, lengthFalloff: 0.35, maxLength: 2200, speed: 7,
    wander: 18, wanderWavelength: 160, jitter: 11, stepSize: 3, curlVariance: 6,
    lineWidth: 2.6, widthNoise: 0.3, taper: 0.75, junctionBlob: 0.8,
  },
  'Flowing river': {
    cracks: 2, spread: 360, angleJitter: 40, branchChance: 0.2, branchAngle: 70, branchAngleJitter: 15,
    forkSymmetry: 1, maxDepth: 2, lengthFalloff: 0.85, maxLength: 2000, speed: 6,
    wander: 45, wanderWavelength: 520, jitter: 0, stepSize: 4, curlVariance: 14,
    lineWidth: 4, widthFalloff: 0.85, widthNoise: 0.08, taper: 0.3, junctionBlob: 2.6,
  },
  'Cellular web': {
    cracks: 4, spread: 360, angleJitter: 30, branchChance: 1.6, branchAngle: 80, branchAngleJitter: 20,
    forkSymmetry: 0.15, maxDepth: 9, maxCracks: 700, lengthFalloff: 0.92, speedFalloff: 0.96,
    maxLength: 1400, speed: 7, minBranchSpacing: 45, stopOnHit: true,
    wander: 22, wanderWavelength: 240, jitter: 4, stepSize: 4, curlVariance: 12,
    lineWidth: 2.6, widthFalloff: 0.9, widthNoise: 0.45, taper: 0.25, junctionBlob: 1.8,
  },
  'Impact fan': {
    originX: 0.75, originY: 0.35,
    cracks: 12, spread: 110, direction: 180, angleJitter: 6, branchChance: 0.3, branchAngle: 14,
    branchAngleJitter: 8, forkSymmetry: 0.6, maxDepth: 2, maxCracks: 90, lengthFalloff: 0.6, maxLength: 1500,
    speed: 9, speedFalloff: 0.9, wander: 6, wanderWavelength: 300, jitter: 4, stepSize: 4,
    curl: 0, curlVariance: 6, radialPull: 0.3, stopOnHit: false,
    lineWidth: 1.8, widthNoise: 0.3, taper: 0.8, junctionBlob: 0.6,
  },
  'Starburst': {
    seed: 55384, originX: 0.229, originY: 0.486,
    cracks: 10, spread: 360, direction: 161, angleJitter: 15,
    maxLength: 2090, lengthFalloff: 0.69, speed: 6, speedFalloff: 0.85, maxDepth: 8, maxCracks: 400,
    branchChance: 0.85, branchAngle: 42, branchAngleJitter: 15, forkSymmetry: 0.11, minBranchSpacing: 30,
    stopOnHit: true, stepSize: 4.5, wander: 47, wanderWavelength: 345, jitter: 12.5,
    curl: 0, curlVariance: 16, radialPull: 0,
    lineWidth: 4.45, widthFalloff: 0.7, taper: 0.74, widthNoise: 0.49, minWidth: 0.4, junctionBlob: 0.9,
  },
  // Starburst from low-left, lines hidden: shards hang in place and barely turn
  'Suspended shards': {
    seed: 55384, originX: 0.37, originY: 0.815,
    cracks: 10, spread: 360, direction: 161, angleJitter: 15,
    maxLength: 2090, lengthFalloff: 0.69, speed: 6, speedFalloff: 0.85, maxDepth: 8, maxCracks: 400,
    branchChance: 0.85, branchAngle: 42, branchAngleJitter: 15, forkSymmetry: 0.11, minBranchSpacing: 30,
    stopOnHit: true, stepSize: 4.5, wander: 47, wanderWavelength: 345, jitter: 12.5,
    curl: 0, curlVariance: 16, radialPull: 0,
    lineWidth: 4.45, widthFalloff: 0.7, taper: 0.74, widthNoise: 0.49, minWidth: 0.4, junctionBlob: 0.9,
    showLines: false, lineColor: '#000000',
    mediaFit: 'cover', mediaScale: 1.43,
    driftSpeed: 0, driftSpread: 0, impactFalloff: 0, spin: 0.7, depthDrift: 0.09,
    driftEase: 120, driftTime: 6000, anchorLargest: false, shardEdges: true,
  },
  'Pyrex arcs': {
    originX: 0.2, originY: 0.8,
    cracks: 14, spread: 100, direction: -40, angleJitter: 5, branchChance: 0.5, branchAngle: 35,
    branchAngleJitter: 15, forkSymmetry: 0.4, maxDepth: 3, lengthFalloff: 0.55, maxLength: 1800,
    speed: 10, speedFalloff: 0.8, wander: 8, wanderWavelength: 400, jitter: 2, stepSize: 4,
    curl: 11, curlVariance: 5, radialPull: 0, stopOnHit: true,
    lineWidth: 1.6, widthNoise: 0.25, taper: 0.6, junctionBlob: 1,
  },
};

const LOOK_KEYS = new Set(['lineWidth', 'widthFalloff', 'taper', 'widthNoise', 'minWidth', 'junctionBlob', 'showLines', 'lineColor']);
const PLAYBACK_KEYS = new Set(['playbackSpeed', 'autoLoop', 'holdSeconds', 'replayOnEdit']);
const DRIFT_KEYS = new Set(['driftSpeed', 'driftSpread', 'impactFalloff', 'spin', 'depthDrift', 'driftEase', 'driftTime', 'anchorLargest', 'shardEdges']);
// presets only describe crack shape: these survive a preset switch
const CANVAS_KEYS = new Set(['canvasWidth', 'canvasHeight']);
const KEEP_ON_PRESET = [...PLAYBACK_KEYS, ...DRIFT_KEYS, ...CANVAS_KEYS, 'mediaFit', 'mediaScale', 'showLines', 'lineColor'];
const keepOnPreset = () => Object.fromEntries(KEEP_ON_PRESET.map((k) => [k, P[k]]));

const STORAGE_KEY = 'kintsugi-params-v1';
const P = { ...DEFAULTS };
try {
  const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
  if (saved) for (const k in DEFAULTS) if (k in saved) P[k] = saved[k];
} catch {}
const save = () => { try { localStorage.setItem(STORAGE_KEY, JSON.stringify(P)); } catch {} };

// ---------------------------------------------------------------------------
// Random + noise
// ---------------------------------------------------------------------------

function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hash1(i, seed) {
  let h = Math.imul(i ^ seed, 0x27d4eb2d);
  h ^= h >>> 15; h = Math.imul(h, 0x85ebca6b); h ^= h >>> 13;
  return (h >>> 0) / 4294967296;
}

// smooth 1D value noise in [-1, 1], two octaves
function noise1(x, seed) {
  const n = (x, s) => {
    const i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f);
    return hash1(i, s) * (1 - u) + hash1(i + 1, s) * u;
  };
  return (n(x, seed) * 0.7 + n(x * 2.3, seed + 977) * 0.3) * 2 - 1;
}

const DEG = Math.PI / 180;

// ---------------------------------------------------------------------------
// Simulation — runs to completion up front; every segment gets a birth time,
// playback just reveals segments in time order.
// ---------------------------------------------------------------------------

// B = porcelain bounds {x0,y0,x1,y1}; cracks are clipped exactly to it
function simulate(P, W, H, B) {
  const rng = mulberry32(P.seed * 9973 + 1);
  const gauss = () => (rng() + rng() + rng() - 1.5) * 2;
  const seedInt = (P.seed * 7919) | 0;

  const CELL = 24;
  const grid = new Map();
  const cellKey = (cx, cy) => cx * 73856093 ^ cy * 19349663;

  const cracks = [];
  const segs = [];
  const junctions = [];
  const boundaryPts = [];
  const ox = Math.min(B.x1 - 2, Math.max(B.x0 + 2, P.originX * W));
  const oy = Math.min(B.y1 - 2, Math.max(B.y0 + 2, P.originY * H));
  const step = Math.max(1, P.stepSize);

  // p is inside B; if q is outside, return where p→q exits (snapped exactly onto the edge)
  function clipToBounds(px, py, qx, qy) {
    let t = 1, sx = null, sy = null, tt;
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

  function makeCrack(x, y, dir, gen, parent, parentS, t0) {
    const c = {
      id: cracks.length, gen, parent, parentS, t0,
      x, y, s: 0, alive: true, carry: 0, lastBranch: 0, segCount: 0,
      noiseOff: rng() * 1000, widthOff: rng() * 1000,
      speed: P.speed * Math.pow(P.speedFalloff, gen),
      maxLen: P.maxLength * Math.pow(P.lengthFalloff, gen) * (0.75 + 0.5 * rng()),
      curl: (P.curl + gauss() * P.curlVariance) * DEG / 100,
      birthX: x, birthY: y,
    };
    // base heading chosen so that heading + meander(0) == dir (no kink at birth)
    c.heading = dir - wobble(c);
    cracks.push(c);
    return c;
  }

  function wobble(c) {
    return noise1(c.noiseOff + c.s / Math.max(10, P.wanderWavelength), seedInt) * P.wander * DEG;
  }

  function insertSeg(seg) {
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

  function related(c, seg) {
    const o = seg.c;
    const near = step * 4;
    if (o.parent === c) return Math.hypot(seg.ax - o.birthX, seg.ay - o.birthY) < near;
    if (c.parent === o) return Math.hypot(seg.ax - c.birthX, seg.ay - c.birthY) < near;
    return false;
  }

  // all intersections of p→q with existing segments, nearest first
  function findHits(c, px, py, qx, qy) {
    const x0 = Math.floor(Math.min(px, qx) / CELL), x1 = Math.floor(Math.max(px, qx) / CELL);
    const y0 = Math.floor(Math.min(py, qy) / CELL), y1 = Math.floor(Math.max(py, qy) / CELL);
    const hits = [];
    const seen = new Set();
    const rx = qx - px, ry = qy - py;
    for (let cx = x0; cx <= x1; cx++) for (let cy = y0; cy <= y1; cy++) {
      const arr = grid.get(cellKey(cx, cy));
      if (!arr) continue;
      for (const s of arr) {
        if (s.c === c && s.idx >= c.segCount - 3) continue;
        if ((s.ax === px && s.ay === py) || (s.bx === px && s.by === py)) continue;
        if (seen.has(s) || related(c, s)) continue;
        seen.add(s);
        const sx = s.bx - s.ax, sy = s.by - s.ay;
        const den = rx * sy - ry * sx;
        if (Math.abs(den) < 1e-9) continue;
        const t = ((s.ax - px) * sy - (s.ay - py) * sx) / den;
        const u = ((s.ax - px) * ry - (s.ay - py) * rx) / den;
        if (t > 1e-6 && t <= 1 && u >= 0 && u <= 1) hits.push({ t, u, seg: s });
      }
    }
    return hits.sort((a, b) => a.t - b.t);
  }

  function advance(c, time) {
    c.heading += c.curl * step;
    if (P.radialPull) {
      const away = Math.atan2(c.y - oy, c.x - ox);
      let d = away - c.heading;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      c.heading += d * Math.min(1, P.radialPull * step / 40);
    }
    const wob = wobble(c);
    // correlated roughness: short random walk that decays → visible kinks, not sub-pixel noise
    c.kink = (c.kink || 0) * 0.7 + gauss() * P.jitter * DEG * 0.6;
    const dir = c.heading + wob + c.kink;
    const qx = c.x + Math.cos(dir) * step;
    const qy = c.y + Math.sin(dir) * step;
    let nx = qx, ny = qy, frac = 1; // frac: how much of p→q this step actually covers

    const hits = findHits(c, c.x, c.y, qx, qy);
    let hit = null;
    if (P.stopOnHit && hits.length) {
      hit = hits[0];
      frac = hit.t;
      nx = c.x + (qx - c.x) * frac; ny = c.y + (qy - c.y) * frac;
    }
    const exit = clipToBounds(c.x, c.y, nx, ny);
    if (exit) {
      hit = null;
      frac *= exit.t;
      nx = exit.x; ny = exit.y;
    }

    const len = Math.hypot(nx - c.x, ny - c.y);
    // continuous birth time: each crack tip moves at constant speed from its own t0
    const seg = {
      ax: c.x, ay: c.y, bx: nx, by: ny, c, idx: c.segCount, sA: c.s, sB: c.s + len,
      t0: c.t0 + c.s / c.speed, t1: c.t0 + (c.s + len) / c.speed, drawn: 0, splits: [],
    };
    // record junctions so shards can be extracted later
    if (hit) {
      hit.seg.splits.push({ u: hit.u, x: nx, y: ny });
    } else if (!P.stopOnHit) {
      for (const hh of hits) {
        if (hh.t >= frac) break;
        const pt = { x: c.x + (qx - c.x) * hh.t, y: c.y + (qy - c.y) * hh.t };
        seg.splits.push({ u: hh.t / frac, ...pt });
        hh.seg.splits.push({ u: hh.u, ...pt });
      }
    }
    c.segCount++;
    insertSeg(seg);
    c.x = nx; c.y = ny; c.s += len;

    if (hit) {
      c.alive = false;
      junctions.push({ x: nx, y: ny, t: seg.t1, kind: 'hit', c, s: c.s, other: hit.seg.c, otherS: hit.seg.sA });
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
        rng() < P.branchChance * step / 100) {
      const side = rng() < 0.5 ? -1 : 1;
      const ang = Math.max(2, P.branchAngle + gauss() * P.branchAngleJitter) * DEG;
      const cur = c.heading + wob;
      let childDir;
      if (rng() < P.forkSymmetry) {
        childDir = cur + side * ang * 0.5;
        c.heading -= side * ang * 0.5;
      } else {
        childDir = cur + side * ang;
      }
      makeCrack(nx, ny, childDir, c.gen + 1, c, c.s, seg.t1);
      c.lastBranch = c.s;
      junctions.push({ x: nx, y: ny, t: seg.t1, kind: 'branch', c, s: c.s });
    }
  }

  // primary cracks
  const n = Math.max(1, P.cracks | 0);
  const full = P.spread >= 359.9;
  for (let i = 0; i < n; i++) {
    let a;
    if (n === 1) a = P.direction;
    else if (full) a = P.direction + (360 * i) / n;
    else a = P.direction - P.spread / 2 + (P.spread * i) / (n - 1);
    a = (a + gauss() * P.angleJitter * 0.5) * DEG;
    makeCrack(ox, oy, a, 0, null, 0, 0);
  }
  for (const c of cracks) c.segCount = 0;

  let time = 0;
  const MAX_T = 6000, MAX_SEGS = 120000;
  while (time < MAX_T && segs.length < MAX_SEGS) {
    time++;
    let any = false;
    const snapshot = cracks.length;
    for (let i = 0; i < snapshot; i++) {
      const c = cracks[i];
      if (!c.alive) continue;
      if (c.segCount === undefined) c.segCount = 0;
      any = true;
      let budget = c.speed + c.carry;
      while (budget >= step && c.alive) { advance(c, time); budget -= step; }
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

// width along a crack, computed lazily (parents always precede children)
function widthAt(c, s) {
  if (c.w0 === undefined) {
    c.w0 = c.parent ? baseWidthAt(c.parent, c.parentS) * P.widthFalloff : P.lineWidth;
  }
  const taper = 1 - P.taper * Math.min(1, s / c.maxLen);
  const lump = 1 + P.widthNoise * noise1(c.widthOff + s / 35, 4242);
  return Math.max(P.minWidth, c.w0 * taper * lump);
}
function baseWidthAt(c, s) {
  if (c.w0 === undefined) widthAt(c, 0);
  return Math.max(P.minWidth, c.w0 * (1 - P.taper * Math.min(1, s / c.maxLen)));
}

// ---------------------------------------------------------------------------
// Rendering
// ---------------------------------------------------------------------------

const canvas = document.getElementById('c');
const ctx = canvas.getContext('2d');
let W = 0, H = 0, dpr = 1;
let sim = null;
let playT = 0, segPtr = 0, juncPtr = 0, holdUntil = 0;

// dropped porcelain: an <img> or <video>
const media = { el: null, w: 0, h: 0, url: null, name: '' };
const hasMedia = () => !!media.el;

function mediaRect() {
  if (!hasMedia()) return null;
  const s = (P.mediaFit === 'cover' ? Math.max(W / media.w, H / media.h) : Math.min(W / media.w, H / media.h)) * P.mediaScale;
  const w = media.w * s, h = media.h * s;
  return { x: (W - w) / 2, y: (H - h) / 2, w, h };
}

function simBounds() {
  const r = mediaRect();
  if (!r) return { x0: 0, y0: 0, x1: W, y1: H };
  return { x0: Math.max(0, r.x), y0: Math.max(0, r.y), x1: Math.min(W, r.x + r.w), y1: Math.min(H, r.y + r.h) };
}

// sim time at which everything stops moving
function endTime() {
  if (!sim) return 0;
  return sim.duration + (sim.shards && sim.shards.releasable ? P.driftTime : 0);
}

const clampDim = (v) => Math.max(64, Math.min(8192, Math.round(+v || 0)));

// W×H is the logical canvas (sim coordinates), independent of the window.
// The element is scaled to fit the window; the backing store gets extra
// resolution (up to 2×) only when the canvas is shown larger than W×H.
// Returns true when the backing store was reallocated (contents lost).
function resize() {
  W = clampDim(P.canvasWidth); H = clampDim(P.canvasHeight);
  const fit = Math.min(window.innerWidth / W, window.innerHeight / H);
  const cssW = Math.max(1, Math.floor(W * fit)), cssH = Math.max(1, Math.floor(H * fit));
  canvas.style.width = `${cssW}px`;
  canvas.style.height = `${cssH}px`;
  const k = Math.min(2, Math.max(1, fit * (window.devicePixelRatio || 1)));
  const bw = Math.round(W * k), bh = Math.round(H * k);
  if (canvas.width === bw && canvas.height === bh && k === dpr) return false;
  dpr = k;
  canvas.width = bw; canvas.height = bh;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return true;
}

function clear() {
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, W, H);
  segPtr = 0; juncPtr = 0;
  if (sim) for (const s of sim.segs) s.drawn = 0;
}

// draw the part of a segment between fractions f0..f1 (incremental, so slow-mo grows smoothly)
function drawPiece(s, f0, f1) {
  const dx = s.bx - s.ax, dy = s.by - s.ay;
  ctx.lineWidth = widthAt(s.c, (s.sA + s.sB) * 0.5);
  ctx.beginPath();
  ctx.moveTo(s.ax + dx * f0, s.ay + dy * f0);
  ctx.lineTo(s.ax + dx * f1, s.ay + dy * f1);
  ctx.stroke();
}

function resetWidths() { if (sim) for (const c of sim.cracks) c.w0 = undefined; }

function drawUpTo(t) {
  if (!P.showLines) return;
  ctx.strokeStyle = P.lineColor;
  ctx.fillStyle = P.lineColor;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const segs = sim.segs;
  while (segPtr < segs.length && segs[segPtr].t1 <= t) {
    const s = segs[segPtr++];
    if (s.drawn < 1) { drawPiece(s, s.drawn, 1); s.drawn = 1; }
  }
  // tips currently in flight
  for (let i = segPtr; i < segs.length; i++) {
    const s = segs[i];
    if (s.t1 - t > sim.maxSegDur) break;
    if (s.t0 >= t) continue;
    const f = (t - s.t0) / (s.t1 - s.t0);
    if (f > s.drawn) { drawPiece(s, s.drawn, f); s.drawn = f; }
  }
  if (P.junctionBlob > 0) {
    const js = sim.junctions;
    while (juncPtr < js.length && js[juncPtr].t <= t) {
      const j = js[juncPtr++];
      let w = widthAt(j.c, j.s);
      if (j.kind === 'hit') w = Math.max(w, widthAt(j.other, j.otherS));
      const r = w * 0.5 * P.junctionBlob;
      if (r < 0.6) continue;
      ctx.beginPath();
      ctx.arc(j.x, j.y, r, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    juncPtr = sim.junctions.length;
  }
}

function regenerate({ replay }) {
  sim = simulate(P, W, H, simBounds());
  sim.shards = hasMedia() ? buildShards(sim, mulberry32(P.seed * 31 + 5)) : null;
  stats.statCracks = sim.cracks.length;
  stats.statSegments = sim.segs.length;
  stats.statFrames = sim.duration;
  stats.statShards = sim.shards ? sim.shards.releasable : 0;
  clear();
  if (replay) { playT = 0; holdUntil = 0; }
  else { playT = endTime(); if (!hasMedia()) drawUpTo(playT); }
}

function redrawToCurrent() {
  resetWidths();
  if (hasMedia()) return; // redrawn every frame anyway
  clear();
  drawUpTo(playT);
}

// ---------------------------------------------------------------------------
// Porcelain mode: full redraw every frame (video + moving shards)
// ---------------------------------------------------------------------------

function isReleased(f, t) {
  return f.release <= t && !(P.anchorLargest && f.largest);
}

function applyShardTransform(f, t) {
  const tau = t - f.release;
  const ramp = Math.max(1, P.driftEase);
  const d = tau < ramp ? (tau * tau) / (2 * ramp) : tau - ramp / 2; // ease in, then constant velocity
  const falloff = 1 / (1 + (P.impactFalloff * f.dist) / 250);
  const v = P.driftSpeed * f.energy * falloff;
  const ang = f.baseAng + f.angJit * P.driftSpread * DEG;
  const ox = Math.cos(ang) * v * d, oy = Math.sin(ang) * v * d;
  const rot = (f.spinR * P.spin * DEG * d) / 100;
  const sc = Math.min(3, Math.max(0.3, 1 + (f.depthR * P.depthDrift * d) / 1000));
  ctx.translate(f.cx + ox, f.cy + oy);
  ctx.rotate(rot);
  ctx.scale(sc, sc);
  ctx.translate(-f.cx, -f.cy);
}

// stroke graph edges grown by time t, batched by (quantised) width
function strokeEdges(list, t) {
  const buckets = new Map();
  for (const e of list) {
    const s = e.seg;
    const frac = s.t1 > s.t0 ? (t - s.t0) / (s.t1 - s.t0) : 1;
    const uEnd = Math.min(e.u1, frac);
    if (uEnd <= e.u0) continue;
    const w = widthAt(s.c, s.sA + (s.sB - s.sA) * (e.u0 + uEnd) * 0.5);
    const k = Math.max(1, Math.round(w * 4));
    let path = buckets.get(k);
    if (!path) buckets.set(k, (path = new Path2D()));
    const dx = s.bx - s.ax, dy = s.by - s.ay;
    path.moveTo(s.ax + dx * e.u0, s.ay + dy * e.u0);
    path.lineTo(s.ax + dx * uEnd, s.ay + dy * uEnd);
  }
  for (const [k, path] of buckets) { ctx.lineWidth = k / 4; ctx.stroke(path); }
}

function junctionRadius(j) {
  let w = widthAt(j.c, j.s);
  if (j.kind === 'hit') w = Math.max(w, widthAt(j.other, j.otherS));
  return w * 0.5 * P.junctionBlob;
}

function renderPorcelain(t) {
  const sh = sim.shards;
  const r = mediaRect();
  const ready = media.el instanceof HTMLVideoElement ? media.el.readyState >= 2 : true;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, W, H);
  if (!ready) return;

  const released = sh.drawOrder.filter((f) => isReleased(f, t));
  const relSet = new Set(released.map((f) => f.id));

  // 1. intact porcelain, with holes where shards have left
  ctx.drawImage(media.el, r.x, r.y, r.w, r.h);
  if (released.length) {
    ctx.fillStyle = '#000';
    ctx.strokeStyle = '#000';
    ctx.lineWidth = 1.5;
    ctx.lineJoin = 'round';
    for (const f of released) { ctx.fill(f.path, 'evenodd'); ctx.stroke(f.path); }
  }

  // 2. drifting shards
  for (const f of released) {
    ctx.save();
    applyShardTransform(f, t);
    ctx.clip(f.path, 'evenodd');
    ctx.drawImage(media.el, r.x, r.y, r.w, r.h);
    ctx.restore();
  }

  if (!P.showLines) return;

  // 3. crack lines: static where any neighbour is still intact, else carried by shards
  ctx.strokeStyle = P.lineColor;
  ctx.fillStyle = P.lineColor;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const isStatic = (e) => !relSet.has(e.face[0]) || !relSet.has(e.face[1]);
  strokeEdges(sh.edges.filter(isStatic), t);
  if (P.shardEdges) {
    for (const f of released) {
      ctx.save();
      applyShardTransform(f, t);
      strokeEdges(f.edges, t);
      ctx.restore();
    }
  }

  // 4. junction pools
  if (P.junctionBlob > 0) {
    const still = new Path2D();
    for (const j of sim.junctions) {
      if (j.t > t) break;
      const rad = junctionRadius(j);
      if (rad < 0.6) continue;
      const host = j.faces.every((id) => relSet.has(id)) ? sh.faces[j.faces[0]] : null;
      if (!host) { still.moveTo(j.x + rad, j.y); still.arc(j.x, j.y, rad, 0, Math.PI * 2); continue; }
      if (!P.shardEdges) continue;
      ctx.save();
      applyShardTransform(host, t);
      ctx.beginPath(); ctx.arc(j.x, j.y, rad, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }
    ctx.fill(still);
  }
}

// ---------------------------------------------------------------------------
// Media loading (drag & drop / file picker)
// ---------------------------------------------------------------------------

function setMedia(el, w, h, url, name) {
  if (media.el instanceof HTMLVideoElement) media.el.pause();
  if (media.url && media.url !== url) URL.revokeObjectURL(media.url);
  Object.assign(media, { el, w, h, url, name });
  mediaState.name = name || '—';
  replay();
}

function clearMedia() {
  if (media.el instanceof HTMLVideoElement) media.el.pause();
  if (media.url?.startsWith('blob:')) URL.revokeObjectURL(media.url);
  Object.assign(media, { el: null, w: 0, h: 0, url: null, name: '' });
  mediaState.name = '—';
  replay();
}

function loadMediaUrl(url, type, name) {
  if (type.startsWith('video/')) {
    const v = document.createElement('video');
    v.muted = true; v.loop = true; v.playsInline = true; v.preload = 'auto';
    v.addEventListener('loadeddata', () => { setMedia(v, v.videoWidth, v.videoHeight, url, name); v.play().catch(() => {}); }, { once: true });
    v.addEventListener('error', () => toast('Could not load that video'), { once: true });
    v.src = url;
  } else if (type.startsWith('image/')) {
    const img = new Image();
    img.onload = () => setMedia(img, img.naturalWidth, img.naturalHeight, url, name);
    img.onerror = () => toast('Could not load that image');
    img.src = url;
  } else {
    toast('Drop an image or a video');
  }
}

function loadMediaFile(file) {
  if (!file) return;
  loadMediaUrl(URL.createObjectURL(file), file.type || '', file.name);
}

function replay() { regenerate({ replay: true }); }

let lastNow = 0;
function frame(now) {
  // sim time advances 60 sim-frames per real second at ×1, independent of display refresh rate
  const dt = lastNow ? Math.min(0.1, (now - lastNow) / 1000) : 0;
  lastNow = now;
  if (sim) {
    const end = endTime();
    if (playT < end) {
      playT = Math.min(end, playT + dt * 60 * P.playbackSpeed);
      stats.progress = (playT / end) * 100;
      if (!hasMedia()) drawUpTo(playT);
      if (playT >= end) holdUntil = now + P.holdSeconds * 1000;
    } else if (P.autoLoop && now > holdUntil) {
      P.seed = (P.seed + 1) % 100000;
      pane.refresh();
      save();
      replay();
    }
    if (hasMedia()) renderPorcelain(playT);
  }
  requestAnimationFrame(frame);
}

// ---------------------------------------------------------------------------
// GUI
// ---------------------------------------------------------------------------

// stat keys must never collide with param names (monitors emit 'change' too)
const stats = { statCracks: 0, statSegments: 0, statFrames: 0, statShards: 0, progress: 0 };
const mediaState = { name: '—' };
const playbackProxy = { slowmo: 0 };
let speedTimer = 0;
const pane = new Pane({ container: document.getElementById('pane'), title: 'Kintsugi crack sim' });
let suppress = false;

const presetState = { preset: 'Default' };
pane.addBinding(presetState, 'preset', {
  label: 'preset',
  options: Object.fromEntries(Object.keys(PRESETS).map((k) => [k, k])),
}).on('change', (ev) => {
  applyValues({ ...DEFAULTS, ...keepOnPreset(), seed: P.seed, ...PRESETS[ev.value] });
});

const fCanvas = pane.addFolder({ title: 'Canvas' });
const orientState = { orientation: 'landscape' };
const syncOrientation = () => { orientState.orientation = P.canvasHeight > P.canvasWidth ? 'portrait' : 'landscape'; };
syncOrientation();
fCanvas.addBinding(P, 'canvasWidth', { min: 64, max: 8192, step: 1, label: 'width px' });
fCanvas.addBinding(P, 'canvasHeight', { min: 64, max: 8192, step: 1, label: 'height px' });
fCanvas.addBinding(orientState, 'orientation', {
  label: 'orientation',
  options: { landscape: 'landscape', portrait: 'portrait' },
}).on('change', (ev) => {
  if (suppress) return;
  const portrait = P.canvasHeight > P.canvasWidth;
  if ((ev.value === 'portrait') === portrait) return;
  [P.canvasWidth, P.canvasHeight] = [P.canvasHeight, P.canvasWidth];
  suppress = true; pane.refresh(); suppress = false;
  save();
  applyCanvasSize();
});

function applyCanvasSize() {
  resize();
  regenerate({ replay: P.replayOnEdit });
}

const actions = pane.addFolder({ title: 'Actions' });
actions.addButton({ title: '▶ Replay  (space)' }).on('click', replay);
actions.addButton({ title: '🎲 New seed  (r)' }).on('click', newSeed);
actions.addButton({ title: '✨ Surprise me' }).on('click', surprise);
actions.addButton({ title: '📋 Copy params' }).on('click', copyParams);
actions.addButton({ title: '↺ Reset all' }).on('click', () => {
  presetState.preset = 'Default';
  applyValues({ ...DEFAULTS });
});

const fShape = pane.addFolder({ title: 'Impact' });
fShape.addBinding(P, 'seed', { min: 0, max: 99999, step: 1 });
fShape.addBinding(P, 'originX', { min: 0, max: 1, step: 0.01, label: 'origin x' });
fShape.addBinding(P, 'originY', { min: 0, max: 1, step: 0.01, label: 'origin y' });
fShape.addBinding(P, 'cracks', { min: 1, max: 24, step: 1, label: 'primary cracks' });
fShape.addBinding(P, 'spread', { min: 0, max: 360, step: 1, label: 'fan spread°' });
fShape.addBinding(P, 'direction', { min: -180, max: 180, step: 1, label: 'fan direction°' });
fShape.addBinding(P, 'angleJitter', { min: 0, max: 90, step: 1, label: 'angle jitter°' });

const fGrowth = pane.addFolder({ title: 'Growth' });
fGrowth.addBinding(P, 'maxLength', { min: 50, max: 4000, step: 10, label: 'length' });
fGrowth.addBinding(P, 'lengthFalloff', { min: 0.1, max: 1.2, step: 0.01, label: 'length falloff' });
fGrowth.addBinding(P, 'speed', { min: 0.5, max: 40, step: 0.5 });
fGrowth.addBinding(P, 'speedFalloff', { min: 0.3, max: 1.2, step: 0.01, label: 'speed falloff' });
fGrowth.addBinding(P, 'maxDepth', { min: 0, max: 12, step: 1, label: 'max depth' });
fGrowth.addBinding(P, 'maxCracks', { min: 1, max: 2000, step: 1, label: 'max cracks' });

const fBranch = pane.addFolder({ title: 'Branching' });
fBranch.addBinding(P, 'branchChance', { min: 0, max: 6, step: 0.05, label: 'amount /100px' });
fBranch.addBinding(P, 'branchAngle', { min: 0, max: 120, step: 1, label: 'angle°' });
fBranch.addBinding(P, 'branchAngleJitter', { min: 0, max: 60, step: 1, label: 'angle jitter°' });
fBranch.addBinding(P, 'forkSymmetry', { min: 0, max: 1, step: 0.01, label: 'Y-fork ratio' });
fBranch.addBinding(P, 'minBranchSpacing', { min: 0, max: 300, step: 1, label: 'min spacing' });
fBranch.addBinding(P, 'stopOnHit', { label: 'stop at cracks' });

const fPath = pane.addFolder({ title: 'Line character' });
fPath.addBinding(P, 'stepSize', { min: 1, max: 30, step: 0.5, label: 'step (angularity)' });
fPath.addBinding(P, 'wander', { min: 0, max: 90, step: 1, label: 'meander°' });
fPath.addBinding(P, 'wanderWavelength', { min: 20, max: 1500, step: 5, label: 'meander scale' });
fPath.addBinding(P, 'jitter', { min: 0, max: 60, step: 0.5, label: 'roughness°' });
fPath.addBinding(P, 'curl', { min: -60, max: 60, step: 0.5, label: 'bend°/100px' });
fPath.addBinding(P, 'curlVariance', { min: 0, max: 60, step: 0.5, label: 'bend variance' });
fPath.addBinding(P, 'radialPull', { min: 0, max: 1, step: 0.01, label: 'radial pull' });

const fLook = pane.addFolder({ title: 'Look' });
fLook.addBinding(P, 'showLines', { label: 'show lines' });
fLook.addBinding(P, 'lineColor', { label: 'line color' });
fLook.addBinding(P, 'lineWidth', { min: 0.25, max: 16, step: 0.05, label: 'width' });
fLook.addBinding(P, 'widthFalloff', { min: 0.1, max: 1.2, step: 0.01, label: 'width falloff' });
fLook.addBinding(P, 'taper', { min: 0, max: 1, step: 0.01 });
fLook.addBinding(P, 'widthNoise', { min: 0, max: 1, step: 0.01, label: 'lumpiness' });
fLook.addBinding(P, 'minWidth', { min: 0.1, max: 4, step: 0.05, label: 'min width' });
fLook.addBinding(P, 'junctionBlob', { min: 0, max: 6, step: 0.05, label: 'junction pool' });

const fPorc = pane.addFolder({ title: 'Porcelain & shards' });
const fileInput = Object.assign(document.createElement('input'), { type: 'file', accept: 'image/*,video/*', hidden: true });
fileInput.addEventListener('change', () => { loadMediaFile(fileInput.files[0]); fileInput.value = ''; });
document.body.appendChild(fileInput);
fPorc.addBinding(mediaState, 'name', { readonly: true, label: 'media' });
fPorc.addButton({ title: '🖼 Load image / video…  (or drop)' }).on('click', () => fileInput.click());
fPorc.addButton({ title: '✕ Clear media' }).on('click', clearMedia);
fPorc.addBinding(P, 'mediaFit', { label: 'fit', options: { contain: 'contain', cover: 'cover' } });
fPorc.addBinding(P, 'mediaScale', { min: 0.2, max: 1.5, step: 0.01, label: 'scale' });
fPorc.addBinding(P, 'driftSpeed', { min: 0, max: 2, step: 0.005, label: 'drift speed' });
fPorc.addBinding(P, 'driftSpread', { min: 0, max: 180, step: 1, label: 'drift spread°' });
fPorc.addBinding(P, 'impactFalloff', { min: 0, max: 3, step: 0.01, label: 'impact falloff' });
fPorc.addBinding(P, 'spin', { min: 0, max: 60, step: 0.1, label: 'spin°/100f' });
fPorc.addBinding(P, 'depthDrift', { min: 0, max: 2, step: 0.01, label: 'depth drift' });
fPorc.addBinding(P, 'driftEase', { min: 1, max: 600, step: 1, label: 'ease-in (f)' });
fPorc.addBinding(P, 'driftTime', { min: 0, max: 6000, step: 10, label: 'drift time (f)' });
fPorc.addBinding(P, 'anchorLargest', { label: 'anchor largest' });
fPorc.addBinding(P, 'shardEdges', { label: 'shard edges' });

const fPlay = pane.addFolder({ title: 'Playback' });
// log-scale slider: ×1/1024 (painful slow-mo) … ×8
const fmtSpeed = (v) => {
  const x = Math.pow(2, v);
  return x >= 1 ? `×${+x.toFixed(2)}` : `×1/${+(1 / x).toFixed(1)}`;
};
playbackProxy.slowmo = Math.log2(P.playbackSpeed);
fPlay.addBinding(playbackProxy, 'slowmo', { min: -10, max: 3, step: 0.1, label: 'speed', format: fmtSpeed })
  .on('change', (ev) => {
    if (suppress) return;
    P.playbackSpeed = +Math.pow(2, ev.value).toPrecision(4);
    save();
    // finished already? replay so the new speed is visible right away
    if (sim && playT >= endTime()) {
      clearTimeout(speedTimer);
      speedTimer = setTimeout(replay, 250);
    }
  });
fPlay.addBinding(stats, 'progress', { readonly: true, label: 'progress %', format: (v) => v.toFixed(1) });
fPlay.addBinding(P, 'replayOnEdit', { label: 'replay on edit' });
fPlay.addBinding(P, 'autoLoop', { label: 'auto loop seeds' });
fPlay.addBinding(P, 'holdSeconds', { min: 0, max: 10, step: 0.1, label: 'hold (s)' });

const fStats = pane.addFolder({ title: 'Stats', expanded: false });
fStats.addBinding(stats, 'statCracks', { readonly: true, label: 'cracks', format: (v) => v.toFixed(0) });
fStats.addBinding(stats, 'statSegments', { readonly: true, label: 'segments', format: (v) => v.toFixed(0) });
fStats.addBinding(stats, 'statFrames', { readonly: true, label: 'sim frames', format: (v) => v.toFixed(0) });
fStats.addBinding(stats, 'statShards', { readonly: true, label: 'shards', format: (v) => v.toFixed(0) });
const tipInfo = attachTips(pane);

let editTimer = 0;
pane.on('change', (ev) => {
  if (suppress) return;
  const key = ev.target?.key;
  if (!key || !(key in P)) return;
  if (CANVAS_KEYS.has(key)) {
    P[key] = clampDim(P[key]);
    syncOrientation();
    suppress = true; pane.refresh(); suppress = false;
    save();
    clearTimeout(editTimer);
    editTimer = setTimeout(applyCanvasSize, 120);
    return;
  }
  save();
  if (PLAYBACK_KEYS.has(key) || DRIFT_KEYS.has(key)) return;
  if (LOOK_KEYS.has(key)) { redrawToCurrent(); return; }
  clearTimeout(editTimer);
  editTimer = setTimeout(() => regenerate({ replay: P.replayOnEdit }), P.replayOnEdit ? 120 : 0);
});

function applyValues(vals) {
  suppress = true;
  for (const k in DEFAULTS) P[k] = k in vals ? vals[k] : DEFAULTS[k];
  playbackProxy.slowmo = Math.log2(P.playbackSpeed);
  syncOrientation();
  pane.refresh();
  suppress = false;
  save();
  resize();
  replay();
}

function newSeed() {
  P.seed = Math.floor(Math.random() * 100000);
  suppress = true; pane.refresh(); suppress = false;
  save();
  replay();
}

function surprise() {
  const r = Math.random;
  const pick = (a, b) => a + (b - a) * r();
  const v = {
    ...P,
    seed: Math.floor(r() * 100000),
    cracks: Math.round(pick(1, 10)),
    spread: r() < 0.6 ? 360 : Math.round(pick(40, 200)),
    direction: Math.round(pick(-180, 180)),
    angleJitter: Math.round(pick(0, 40)),
    maxLength: Math.round(pick(600, 2500)),
    lengthFalloff: +pick(0.3, 0.95).toFixed(2),
    maxDepth: Math.round(pick(0, 8)),
    branchChance: +pick(0, 2.5).toFixed(2),
    branchAngle: Math.round(pick(10, 95)),
    branchAngleJitter: Math.round(pick(0, 30)),
    forkSymmetry: +r().toFixed(2),
    stopOnHit: r() < 0.75,
    stepSize: +pick(2, 8).toFixed(1),
    wander: Math.round(pick(0, 50)),
    wanderWavelength: Math.round(pick(80, 600)),
    jitter: +pick(0, 15).toFixed(1),
    curl: r() < 0.3 ? +pick(-30, 30).toFixed(1) : 0,
    curlVariance: +pick(0, 20).toFixed(1),
    lineWidth: +pick(1.2, 5).toFixed(2),
    taper: +pick(0, 0.9).toFixed(2),
    widthNoise: +pick(0, 0.7).toFixed(2),
    junctionBlob: +pick(0, 3).toFixed(2),
  };
  applyValues(v);
}

async function copyParams() {
  const text = JSON.stringify(P, null, 2);
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    const ta = document.createElement('textarea');
    ta.value = text; document.body.appendChild(ta); ta.select();
    document.execCommand('copy'); ta.remove();
  }
  toast('Params copied to clipboard');
}

function toast(msg) {
  const el = document.getElementById('toast');
  el.textContent = msg; el.style.opacity = 1;
  clearTimeout(toast.t); toast.t = setTimeout(() => (el.style.opacity = 0), 1400);
}

// ---------------------------------------------------------------------------
// Input + boot
// ---------------------------------------------------------------------------

canvas.addEventListener('pointerdown', (e) => {
  const r = canvas.getBoundingClientRect();
  P.originX = +Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)).toFixed(3);
  P.originY = +Math.min(1, Math.max(0, (e.clientY - r.top) / r.height)).toFixed(3);
  suppress = true; pane.refresh(); suppress = false;
  save();
  replay();
});

window.addEventListener('keydown', (e) => {
  if (e.target.closest?.('#pane')) return;
  if (e.code === 'Space') { e.preventDefault(); replay(); }
  if (e.key === 'r') newSeed();
});

const dropHint = document.getElementById('drop');
let dragDepth = 0;
window.addEventListener('dragenter', (e) => { e.preventDefault(); dragDepth++; dropHint.classList.add('on'); });
window.addEventListener('dragleave', () => { if (--dragDepth <= 0) { dragDepth = 0; dropHint.classList.remove('on'); } });
window.addEventListener('dragover', (e) => e.preventDefault());
window.addEventListener('drop', (e) => {
  e.preventDefault();
  dragDepth = 0; dropHint.classList.remove('on');
  loadMediaFile(e.dataTransfer?.files?.[0]);
});

let resizeTimer = 0;
window.addEventListener('resize', () => {
  clearTimeout(resizeTimer);
  // window size only changes how the canvas is displayed, not the simulation
  resizeTimer = setTimeout(() => { if (resize()) redrawToCurrent(); }, 150);
});

// console access for quick experiments
window.kintsugi = {
  P, DEFAULTS, PRESETS, replay,
  get state() { return { playT, duration: sim?.duration }; },
  preset: (name) => { presetState.preset = name; applyValues({ ...DEFAULTS, ...keepOnPreset(), seed: P.seed, ...PRESETS[name] }); },
  loadMediaUrl, clearMedia, tipInfo,
  get shards() { return sim?.shards; },
  set: (vals) => applyValues({ ...P, ...vals }),
};

resize();
replay();
requestAnimationFrame(frame);
