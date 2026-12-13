// Kintsugi mode's timeline: pure, runs in Node.
import { describe, expect, it } from 'vitest';
import { buildShards, DEFAULTS, isReleased, mulberry32, simulate } from '../src/package';
import { coatProgress, FILL_RUN, repairTimeline, repairTiming, seamGeometry, simTimeAt } from '../src/sim/repair';
import { clockSeconds, formatClock } from '../src/core/params';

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
    expect(simTimeAt(tl, 0)).toBeCloseTo(START);
    let prev = Infinity;
    for (let s = 0; s <= tl.reassembled; s += 0.25) {
      const t = simTimeAt(tl, s);
      expect(t).toBeLessThanOrEqual(prev);
      prev = t;
    }
    const home = simTimeAt(tl, tl.reassembled);
    for (const f of shards.faces) expect(isReleased(P, f, home)).toBe(false);
  });

  it('lands each piece at the second its replayed sim time comes back to its release', () => {
    for (const f of shards.faces) {
      if (tl.lost.has(f.id)) continue;
      if (!Number.isFinite(f.release)) { expect(tl.landed[f.id]).toBe(0); continue; }
      const s = tl.landed[f.id]!;
      expect(s).toBeGreaterThan(0);
      expect(s).toBeLessThanOrEqual(tl.reassembled);
      expect(simTimeAt(tl, s)).toBeCloseTo(f.release, 3);
    }
  });

  it('starts lacquer on a seam only once both its pieces are home', () => {
    geo.seams.forEach((s, i) => {
      for (const f of s.faces) expect(tl.seamAt[i]).toBeGreaterThanOrEqual(tl.landed[f]!);
    });
  });

  it('ends when the last coat on the last seam is done', () => {
    for (let k = 0; k < P.coats; k++) {
      geo.seams.forEach((s, i) => expect(coatProgress(tl, tl.seamAt[i]!, s.length, k, tl.end)).toBe(1));
      geo.pools.forEach((_, i) => expect(coatProgress(tl, tl.poolAt[i]!, FILL_RUN, k, tl.end)).toBe(1));
    }
    const unfinished = geo.seams.some((s, i) => coatProgress(tl, tl.seamAt[i]!, s.length, tl.coats - 1, tl.end - 0.05) < 1)
      || geo.pools.some((_, i) => coatProgress(tl, tl.poolAt[i]!, FILL_RUN, tl.coats - 1, tl.end - 0.05) < 1);
    expect(unfinished).toBe(true);
  });

  it('lays coats one after another, with the drying pause between them', () => {
    const at = 2, len = 600, run = len / tl.speed;
    expect(coatProgress(tl, at, len, 0, at)).toBe(0);
    expect(coatProgress(tl, at, len, 0, at + run / 2)).toBeCloseTo(0.5);
    expect(coatProgress(tl, at, len, 1, at + run + (run * tl.pause) / 2)).toBe(0);
    expect(coatProgress(tl, at, len, 1, at + run * (1 + tl.pause) + run)).toBe(1);
  });

  it('runs the gold at one steady speed: a seam twice as long takes twice as long', () => {
    expect(coatProgress(tl, 0, 900, 0, 1)).toBeCloseTo(coatProgress(tl, 0, 450, 0, 0.5));
    expect(coatProgress(tl, 0, 1e6, 0, 1) * 1e6).toBeCloseTo(tl.speed);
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

describe('timing', () => {
  it('splits the set length: reassemble, then gold, then the hold', () => {
    const t = repairTiming({ take: 'final', finalLength: '14:00', previewLength: '0:10', reassemble: 0.25, holdEnd: 0.1 });
    expect(t).toEqual({ total: 840, reassembled: 210, gilded: 756 });
    const p = repairTiming({ take: 'preview', finalLength: '14:00', previewLength: '0:10', reassemble: 0.25, holdEnd: 0.1 });
    expect(p.total).toBe(10);
    expect(p.reassembled / p.total).toBeCloseTo(t.reassembled / t.total);
    expect(p.gilded / p.total).toBeCloseTo(t.gilded / t.total);
  });

  it('keeps a sliver of gold however the shares are set', () => {
    const t = repairTiming({ take: 'preview', finalLength: '1:00', previewLength: '0:10', reassemble: 0.95, holdEnd: 0.9 });
    expect(t.gilded).toBeGreaterThan(t.reassembled);
    expect(t.gilded).toBeLessThanOrEqual(t.total);
  });

  it('lets the pieces take the whole length, the gold then running to the very end', () => {
    const t = repairTiming({ take: 'final', finalLength: '16:30', previewLength: '0:10', reassemble: 1, holdEnd: 0.04 });
    expect(t).toEqual({ total: 990, reassembled: 990, gilded: 990 });
    const Q = { ...P, take: 'final' as const, finalLength: '16:30', reassemble: 1 };
    const full = repairTimeline(Q, shards, geo, START);
    // the last piece still lands before the end, so every coat gets done in time
    expect(Math.max(...full.landed)).toBeLessThan(990);
    expect(Number.isFinite(full.speed)).toBe(true);
  });

  it('lands the last coat exactly when the gold part ends, in a preview and in a 14-minute final', () => {
    for (const take of ['preview', 'final'] as const) {
      const Q = { ...P, take, finalLength: '14:00' };
      const t = repairTimeline(Q, shards, geo, START);
      const done = (at: number, len: number) => at + (len / t.speed) * (t.coats + (t.coats - 1) * t.pause);
      const last = Math.max(...geo.seams.map((s, i) => done(t.seamAt[i]!, s.length)), ...[...t.poolAt].map((at) => done(at, FILL_RUN)));
      expect(last).toBeCloseTo(t.end, 6);
      expect(t.end).toBeCloseTo(t.gilded);
    }
  });
});

describe('lengths as typed', () => {
  it('reads m:ss, h:mm:ss, plain seconds and units', () => {
    expect(clockSeconds('14:00')).toBe(840);
    expect(clockSeconds('0:10')).toBe(10);
    expect(clockSeconds('1:02:03')).toBe(3723);
    expect(clockSeconds('90')).toBe(90);
    expect(clockSeconds('90s')).toBe(90);
    expect(clockSeconds('2 min')).toBe(120);
    expect(clockSeconds('1.5m')).toBe(90);
    expect(clockSeconds('soon')).toBeNull();
    expect(clockSeconds('0:00')).toBeNull();
  });

  it('writes m:ss', () => {
    expect(formatClock(840)).toBe('14:00');
    expect(formatClock(9.5)).toBe('0:09.5');
    expect(formatClock(3723)).toBe('1:02:03');
  });
});
