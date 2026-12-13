// The gold looks, as the package exposes them.
import { describe, expect, it } from 'vitest';
import { DEFAULTS, LACQUER_LOOKS, LACQUER_SURFACE_KEYS, KINTSUGI_KEYS, matchLacquerLook, PARAM_BOUNDS, readParams, type ParamKey } from '../src/package';

describe('gold looks', () => {
  it('set only gold surface params, every one a known param with a valid value', () => {
    for (const [name, look] of Object.entries(LACQUER_LOOKS)) {
      for (const k of Object.keys(look)) expect(LACQUER_SURFACE_KEYS.has(k as ParamKey), `${name}: ${k}`).toBe(true);
      expect(readParams(JSON.stringify(look))?.ignored, name).toEqual([]);
      for (const [k, v] of Object.entries(look)) {
        const b = (PARAM_BOUNDS as Record<string, { min: number; max: number }>)[k];
        if (b && typeof v === 'number') { expect(v, `${name}: ${k}`).toBeGreaterThanOrEqual(b.min); expect(v, `${name}: ${k}`).toBeLessThanOrEqual(b.max); }
      }
    }
  });

  it('are recognised from the params they set', () => {
    for (const [name, look] of Object.entries(LACQUER_LOOKS)) expect(matchLacquerLook({ ...DEFAULTS, ...look })).toBe(name);
    expect(matchLacquerLook({ ...DEFAULTS, ...LACQUER_LOOKS['Raised leaf'], lacquerLeaf: 0.1 })).toBeNull();
    expect(matchLacquerLook({ ...DEFAULTS, ...LACQUER_LOOKS['Glossy inlay'], lacquerHeight: -1.5000000000000002 })).toBe('Glossy inlay');
  });

  it('every surface param is a kintsugi param with a slider range or a fixed kind', () => {
    for (const k of LACQUER_SURFACE_KEYS) {
      expect(KINTSUGI_KEYS.has(k)).toBe(true);
      if (typeof DEFAULTS[k] === 'number') expect(PARAM_BOUNDS).toHaveProperty(k);
    }
  });

  it('reads the shading from pasted params, and refuses an unknown one', () => {
    expect(readParams('{"lacquerShading":"classic"}')?.params).toEqual({ lacquerShading: 'classic' });
    expect(readParams('{"lacquerShading":"chrome","seed":1}')?.ignored).toEqual(['lacquerShading']);
  });
});
