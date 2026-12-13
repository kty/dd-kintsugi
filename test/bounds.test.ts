import { describe, expect, it } from 'vitest';
import { DEFAULTS, PARAM_BOUNDS, type ParamKey } from '../src/package';

describe('PARAM_BOUNDS', () => {
  it('gives every number setting a slider range', () => {
    // playbackSpeed is shown on a log slider (2^-10..2^3), not a straight range
    const numbers = (Object.keys(DEFAULTS) as ParamKey[]).filter((k) => typeof DEFAULTS[k] === 'number' && k !== 'playbackSpeed');
    expect(numbers.filter((k) => !(k in PARAM_BOUNDS))).toEqual([]);
  });

  it('holds each default inside its range', () => {
    for (const [k, b] of Object.entries(PARAM_BOUNDS)) {
      const v = DEFAULTS[k as ParamKey] as number;
      expect(b.min, k).toBeLessThan(b.max);
      expect(v, k).toBeGreaterThanOrEqual(b.min);
      expect(v, k).toBeLessThanOrEqual(b.max);
    }
  });
});
