// The package entry, consumed by another app: pure sim + motion, runs in Node.
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import {
  buildShards, DEFAULTS, driftPose, isReleased, mulberry32, parseParams, pasteNote, PRESETS, readParams,
  shardPose3D, simplePolygons, simulate, tumbleOf, type Face, type Params,
} from '../src/package';
import { APP_DEFAULTS } from '../src/core/presets';

const W = 1920, H = 1080;
const bounds = { x0: 0, y0: 0, x1: W, y1: H };
const run = (P: Params) => {
  const sim = simulate(P, W, H, bounds);
  return { sim, shards: buildShards(sim, mulberry32(P.seed * 31 + 5)) };
};

describe('package entry', () => {
  it('runs without a DOM', () => {
    expect(typeof (globalThis as { Path2D?: unknown }).Path2D).toBe('undefined');
    const { shards } = run(DEFAULTS);
    expect(shards.faces.length).toBeGreaterThan(1);
    expect('path' in shards.faces[0]!).toBe(false);
  });

  it('is deterministic for given params and seed', () => {
    const a = run(DEFAULTS), b = run(structuredClone(DEFAULTS));
    const sig = (r: ReturnType<typeof run>) => r.shards.faces.map((f) => [f.cx, f.cy, f.release, f.energy, simplePolygons(f).length]);
    expect(sig(a)).toEqual(sig(b));
    expect(a.sim.segs.length).toBe(b.sim.segs.length);
  });

  it('exposes presets and parses copied params', () => {
    expect(Object.keys(PRESETS).length).toBeGreaterThan(0);
    expect(parseParams(JSON.stringify(DEFAULTS))).toEqual(DEFAULTS);
    expect(parseParams('{"nope":1}')).toBeNull();
    expect(parseParams('not params')).toBeNull();
  });

  it('keeps every preset to known params', () => {
    for (const preset of Object.values(PRESETS)) expect(readParams(JSON.stringify(preset))?.ignored ?? []).toEqual([]);
    expect(Object.keys(APP_DEFAULTS).sort()).toEqual(Object.keys(DEFAULTS).sort());
  });

  it('pastes forgivingly: unknown keys and bad values are skipped, the rest kept', () => {
    const read = readParams(JSON.stringify({ seed: 7, fromTheFuture: 3, cracks: 'lots', coatSeconds: 1.2 }));
    expect(read).toEqual({ params: { seed: 7 }, ignored: ['fromTheFuture', 'cracks'] });
    expect(pasteNote(read)).toBe('Params pasted; skipped fromTheFuture, cracks');
    expect(pasteNote(null)).toBe('No params found in the clipboard');
  });

  it('reads params as people paste them', () => {
    const messy = "```json\n{\n  seed: '42', // my favourite\n  \"stopOnHit\": \"false\",\n  lineColor: 'ABC',\n  /* old */ cracks: 4,\n}\n```";
    expect(parseParams(messy)).toEqual({ seed: 42, stopOnHit: false, lineColor: '#aabbcc', cracks: 4 });
    expect(parseParams(JSON.stringify({ name: 'Shinsei', params: { seed: 9, spin: 2 } }))).toEqual({ seed: 9, spin: 2 });
  });
});

describe('shardPose3D', () => {
  const P = { ...DEFAULTS, spin: 9, tumble: 7, depthDrift: 0.6, gravity: 0.01 };
  const D = H / 2 / Math.tan(15 * (Math.PI / 180));
  const loose = (shards: ReturnType<typeof run>['shards']) => shards.faces.filter((f) => f.release < Infinity);

  // the transform Porcelain3D.update() computed inline before it was extracted
  function reference(f: Face, t: number, seed: number) {
    const DEG = Math.PI / 180;
    const p = driftPose(P, f, t);
    const z = Math.min(D * 0.85, D * (1 - 1 / Math.max(0.2, 1 + p.depth)));
    const { axisAng, rate } = tumbleOf(seed, f);
    const qSpin = new THREE.Quaternion(0, 0, Math.sin(-p.rot / 2), Math.cos(-p.rot / 2));
    const qTumble = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(Math.cos(axisAng), Math.sin(axisAng), 0), (rate * P.tumble * DEG * p.d) / 100);
    const q = qSpin.multiply(qTumble);
    return { x: f.cx + p.x, y: -(f.cy + p.y), z, qx: q.x, qy: q.y, qz: q.z, qw: q.w };
  }

  it('matches the 3D renderer transform for loose shards', () => {
    const { shards } = run(P);
    const faces = loose(shards);
    expect(faces.length).toBeGreaterThan(0);
    for (const f of faces) for (const dt of [0, 30, 400, 2000]) {
      const t = f.release + dt;
      const got = shardPose3D(P, f, t, P.seed, D);
      const want = reference(f, t, P.seed);
      for (const k of Object.keys(want) as (keyof typeof want)[]) expect(got[k]).toBeCloseTo(want[k], 9);
    }
  });

  it('rests at the centroid, unrotated, until released', () => {
    const { shards } = run(P);
    const f = loose(shards)[0]!;
    expect(isReleased(P, f, f.release - 1)).toBe(false);
    expect(shardPose3D(P, f, f.release - 1, P.seed, D)).toEqual({ x: f.cx, y: -f.cy, z: 0, qx: 0, qy: 0, qz: 0, qw: 1 });
  });
});

describe('line widths', () => {
  it('gives every grown segment and junction a width the renderer can stroke', async () => {
    const { junctionRadius, widthAt, LOOK_KEYS } = await import('../src/package');
    const P = { ...DEFAULTS, lineWidth: 4, taper: 0.5, widthNoise: 0.3, minWidth: 0.4, junctionBlob: 1 };
    const { sim } = run(P);
    for (const s of sim.segs) {
      const w = widthAt(P, s.c, (s.sA + s.sB) / 2);
      expect(w).toBeGreaterThanOrEqual(P.minWidth);
      expect(w).toBeLessThan(P.lineWidth * 2);
    }
    expect(sim.junctions.some((j) => junctionRadius(P, j) > 0)).toBe(true);
    expect(LOOK_KEYS.has('lineColor')).toBe(true);
  });
});
