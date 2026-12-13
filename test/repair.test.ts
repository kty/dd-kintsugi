// Kintsugi mode's timeline: pure, runs in Node.
import { describe, expect, it } from 'vitest';
import { buildShards, DEFAULTS, isReleased, mulberry32, simulate } from '../src/package';
import { coatProgress, FILL_RUN, repairTimeline, repairTiming, seamGeometry, simTimeAt, timingLines } from '../src/sim/repair';
import { clockSeconds, formatClock, readParams } from '../src/core/params';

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
    for (let s = 0; s <= tl.total; s += 0.25) {
      const t = simTimeAt(tl, s);
      expect(t).toBeLessThanOrEqual(prev);
      prev = t;
    }
    const home = simTimeAt(tl, tl.total);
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
  it('reads the moments off the final clock, a preview squeezing them in proportion', () => {
    const T = { finalLength: '15:30', previewLength: '0:31', startAt: '0:00', firstLanding: '2:00', lastLanding: '12:00', goldDone: '15:00' };
    expect(repairTiming({ ...T, take: 'final' })).toEqual({ total: 930, started: 0, firstLanded: 120, reassembled: 720, gilded: 900 });
    const p = repairTiming({ ...T, take: 'preview' });
    expect(p.total).toBe(31);
    expect(p.firstLanded).toBeCloseTo(4);
    expect(p.reassembled).toBeCloseTo(24);
    expect(p.gilded).toBeCloseTo(30);
  });

  it('keeps the moments in order, with a sliver of gold, however they are typed', () => {
    const t = repairTiming({ take: 'final', finalLength: '1:00', previewLength: '0:10', startAt: '0:00', firstLanding: '0:50', lastLanding: '0:20', goldDone: '2:00' });
    expect(t.firstLanded).toBeLessThan(t.reassembled);
    expect(t.gilded).toBeGreaterThan(t.reassembled);
    expect(t.gilded).toBeLessThanOrEqual(t.total);
    const late = repairTiming({ take: 'final', finalLength: '1:00', previewLength: '0:10', startAt: '0:00', firstLanding: '0:10', lastLanding: '1:00', goldDone: '1:00' });
    expect(late.gilded).toBe(60);
    expect(late.reassembled).toBeLessThan(60);
  });

  it('holds the frame empty until the pieces start coming in, then lands them on time', () => {
    const Q = { ...P, take: 'final' as const, finalLength: '1:00', startAt: '0:15', firstLanding: '0:30', lastLanding: '0:45', goldDone: '0:58' };
    const t = repairTimeline(Q, shards, geo, START);
    expect(t.started).toBe(15);
    for (const s of [0, 5, 10, 15]) expect(simTimeAt(t, s)).toBeCloseTo(t.start, 6);
    expect(simTimeAt(t, 16)).toBeLessThan(t.start);
    const back = shards.faces.filter((f) => Number.isFinite(f.release) && !t.lost.has(f.id)).map((f) => t.landed[f.id]!);
    expect(Math.min(...back)).toBeCloseTo(30, 3);
    expect(Math.max(...back)).toBeCloseTo(45, 3);
    expect(timingLines(t)[0]).toBe('empty 0:00–0:15');
  });

  it('reads 0:00 as a start, not as no value', () => {
    expect(readParams('{"startAt": "0:00"}')!.params).toEqual({ startAt: '0:00' });
    expect(readParams('{"startAt": 0}')!.params).toEqual({ startAt: '0:00' });
  });

  it('lands the first and the last piece exactly when they were set', () => {
    for (const [first, last] of [['0:05', '0:40'], ['0:30', '0:35'], ['0:02', '0:08']]) {
      const Q = { ...P, take: 'final' as const, finalLength: '1:00', firstLanding: first!, lastLanding: last!, goldDone: '0:58' };
      const t = repairTimeline(Q, shards, geo, START);
      const back = shards.faces.filter((f) => Number.isFinite(f.release) && !t.lost.has(f.id)).map((f) => t.landed[f.id]!);
      expect(Math.min(...back)).toBeCloseTo(clockSeconds(first!)!, 3);
      expect(Math.max(...back)).toBeCloseTo(clockSeconds(last!)!, 3);
      // and the replay never runs backwards
      let prev = Infinity;
      for (let s = 0; s <= 60; s += 0.1) {
        const sim = simTimeAt(t, s);
        expect(sim).toBeLessThanOrEqual(prev + 1e-9);
        prev = sim;
      }
    }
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

describe('older timing', () => {
  it('turns the old shares into moments on the clock', () => {
    const read = readParams(JSON.stringify({ finalLength: '14:00', reassemble: 0.95, holdEnd: 0.04 }))!;
    expect(read.ignored).toEqual([]);
    expect(read.params).toEqual({ finalLength: '14:00', firstLanding: '5:59', lastLanding: '11:18', goldDone: '13:26' });
  });

  it('leaves new moments alone, dropping old shares beside them', () => {
    const read = readParams(JSON.stringify({ reassemble: 0.5, lastLanding: '1:00' }))!;
    expect(read.params).toEqual({ lastLanding: '1:00' });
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
