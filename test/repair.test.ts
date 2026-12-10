// Kintsugi mode's timeline: pure, runs in Node.
import { describe, expect, it } from 'vitest';
import { buildShards, DEFAULTS, isReleased, mulberry32, simulate } from '../src/package';
import { coatProgress, coatSeconds, FILL_RUN, repairTimeline, seamGeometry, simTimeAt } from '../src/sim/repair';

const W = 1920, H = 1080;
const P = { ...DEFAULTS, kintsugiMode: true };
const sim = simulate(P, W, H, { x0: 200, y0: 80, x1: 1720, y1: 1000 });
const shards = buildShards(sim, mulberry32(P.seed * 31 + 5));
const geo = seamGeometry(sim, shards);
const START = 5000;
const tl = repairTimeline(P, shards, geo, START);

describe('seams', () => {
  it('cover every crack edge inside the piece, hairlines included, once', () => {
    const between = shards.edges.filter((e) => e.face[0] >= 0 && e.face[1] >= 0);
    expect(between.some((e) => e.face[0] === e.face[1])).toBe(true);
    const pieces = geo.seams.reduce((n, s) => n + s.lump.length, 0);
    expect(pieces).toBe(between.length);
    const pairs = new Set(geo.seams.map((s) => s.faces.join()));
    expect(pairs.size).toBe(geo.seams.length);
  });

  it('measure each unbroken run piece by piece, from its own start', () => {
    for (const s of geo.seams) {
      expect(s.at[0]).toBe(0);
      let longest = 0;
      for (let i = 0; i < s.lump.length; i++) {
        const o = i * 4, len = Math.hypot(s.pts[o + 2]! - s.pts[o]!, s.pts[o + 3]! - s.pts[o + 1]!);
        if (i > 0) {
          const joined = Math.hypot(s.pts[o]! - s.pts[o - 2]!, s.pts[o + 1]! - s.pts[o - 1]!) <= 0.01;
          const prevEnd = s.at[i - 1]! + Math.hypot(s.pts[o - 2]! - s.pts[o - 4]!, s.pts[o - 1]! - s.pts[o - 3]!);
          expect(s.at[i]).toBeCloseTo(joined ? prevEnd : 0, 2);
        }
        longest = Math.max(longest, s.at[i]! + len);
        expect(Math.abs(s.lump[i]!)).toBeLessThanOrEqual(1);
      }
      expect(s.length).toBeCloseTo(longest, 2);
    }
  });

  it('web the corners where three or more pieces meet, along the arms leaving the junction', () => {
    expect(geo.pools.length).toBeGreaterThan(0);
    for (const p of geo.pools) {
      expect(new Set(p.faces).size).toBeGreaterThanOrEqual(3);
      expect(p.arms.length).toBeGreaterThanOrEqual(2);
      for (const arm of p.arms) {
        expect(arm[0]).toBeCloseTo(p.x, 3);
        expect(arm[1]).toBeCloseTo(p.y, 3);
        expect(arm.length).toBeGreaterThanOrEqual(4);
      }
    }
  });
});

describe('repair timeline', () => {
  it('plays the break backwards: from all pieces gone down to all pieces home', () => {
    expect(simTimeAt(P, tl, 0)).toBeCloseTo(START);
    let prev = Infinity;
    for (let s = 0; s <= P.flySeconds; s += 0.25) {
      const t = simTimeAt(P, tl, s);
      expect(t).toBeLessThanOrEqual(prev);
      prev = t;
    }
    const home = simTimeAt(P, tl, P.flySeconds);
    for (const f of shards.faces) expect(isReleased(P, f, home)).toBe(false);
  });

  it('lands each piece at the second its replayed sim time comes back to its release', () => {
    for (const f of shards.faces) {
      if (tl.lost.has(f.id)) continue;
      if (!Number.isFinite(f.release)) { expect(tl.landed[f.id]).toBe(0); continue; }
      const s = tl.landed[f.id]!;
      expect(s).toBeGreaterThan(0);
      expect(s).toBeLessThanOrEqual(P.flySeconds);
      expect(simTimeAt(P, tl, s)).toBeCloseTo(f.release, 3);
    }
  });

  it('starts lacquer on a seam only once both its pieces are home', () => {
    geo.seams.forEach((s, i) => {
      for (const f of s.faces) expect(tl.seamAt[i]).toBeGreaterThanOrEqual(tl.landed[f]!);
    });
  });

  it('ends when the last coat on the last seam is done', () => {
    for (let k = 0; k < P.coats; k++) {
      geo.seams.forEach((s, i) => expect(coatProgress(P, tl.seamAt[i]!, s.length, k, tl.end)).toBe(1));
      geo.pools.forEach((_, i) => expect(coatProgress(P, tl.poolAt[i]!, FILL_RUN, k, tl.end)).toBe(1));
    }
    const unfinished = geo.seams.some((s, i) => coatProgress(P, tl.seamAt[i]!, s.length, P.coats - 1, tl.end - 0.05) < 1)
      || geo.pools.some((_, i) => coatProgress(P, tl.poolAt[i]!, FILL_RUN, P.coats - 1, tl.end - 0.05) < 1);
    expect(unfinished).toBe(true);
  });

  it('lays coats one after another, with the drying pause between them', () => {
    const at = 2, len = 600, run = coatSeconds(P, len);
    expect(run).toBeCloseTo(len / P.flowSpeed);
    expect(coatProgress(P, at, len, 0, at)).toBe(0);
    expect(coatProgress(P, at, len, 0, at + run / 2)).toBeCloseTo(0.5);
    expect(coatProgress(P, at, len, 1, at + run + P.coatPause / 2)).toBe(0);
    expect(coatProgress(P, at, len, 1, at + run + P.coatPause + run)).toBe(1);
  });

  it('runs the gold at one steady speed: a seam twice as long takes twice as long', () => {
    expect(coatProgress(P, 0, 900, 0, 1)).toBeCloseTo(coatProgress(P, 0, 450, 0, 0.5));
    expect(coatProgress(P, 0, 900, 0, 1) * 900).toBeCloseTo(P.flowSpeed);
  });

  it('loses the smallest pieces, and fills their holes once every piece around them is home', () => {
    expect(tl.lost.size).toBeGreaterThan(0);
    for (const id of tl.lost) expect(Math.abs(shards.faces[id]!.area)).toBeLessThan(P.lostPieces);
    geo.seams.forEach((s) => {
      const [a, b] = s.faces;
      if (tl.lost.has(a) && !tl.lost.has(b)) expect(tl.landed[a]).toBeGreaterThanOrEqual(tl.landed[b]!);
    });
    expect(repairTimeline({ ...P, lostPieces: 0 }, shards, geo, START).lost.size).toBe(0);
  });

  it('keeps the anchored piece home from the start', () => {
    const anchored = repairTimeline({ ...P, anchorLargest: true }, shards, geo, START);
    const big = shards.faces.find((f) => f.largest)!;
    expect(anchored.landed[big.id]).toBe(0);
  });
});
