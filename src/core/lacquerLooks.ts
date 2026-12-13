// Gold looks: ready-made settings for the gold's surface, after real kintsugi
// and gold-inlay pieces. Each one sets only surface params
// (LACQUER_SURFACE_KEYS): where the lacquer lies, how wide and how many coats,
// stays as it is. Apply one as a patch: `Object.assign(P, LACQUER_LOOKS[name])`,
// or `ui.set(...)` in a panel. Relative imports only: consumed as source.

import type { ParamKey, Params } from './params';

const METAL: Partial<Params> = {
  lacquerShading: 'metal', lacquerHeight: 2.5, lacquerShoulder: 7, lacquerRim: 0, lacquerRoughness: 0.3,
  lacquerElevation: 40, lacquerSweep: 0, lacquerRipple: 0.2, lacquerBrush: 0.15, lacquerPowder: 0, lacquerLeaf: 0,
  lacquerPatina: 0.2, lacquerTexture: 1, lacquerShadow: 0.5, lacquerBase: '#3a1a0e', lacquerBaseEdge: 0.6,
  lacquerColor: '#c99a2e', lacquerShine: '#fff1c2', lacquerGloss: 1,
};

export const LACQUER_LOOKS = {
  /** the first look, shaded like an emboss: to compare against */
  'Classic (emboss)': { lacquerShading: 'classic' },
  /** gold over a hairline crack in concrete: flat, brushed, ragged lip, worn */
  'Flat leaf': {
    ...METAL, lacquerHeight: 0.35, lacquerShoulder: 1.2, lacquerRim: 0.55, lacquerRoughness: 0.5,
    lacquerRipple: 0.25, lacquerBrush: 0.55, lacquerLeaf: 0.3, lacquerPatina: 0.45, lacquerShadow: 0.15,
    lacquerBaseEdge: 1.2, lacquerColor: '#c9a646', lacquerShine: '#fff3c4', lacquerGloss: 0.8, lacquerElevation: 45,
  },
  /** orange-gold sunk into the crack, polished: sharp glints, a shaded wall */
  'Glossy inlay': {
    ...METAL, lacquerHeight: -1.5, lacquerShoulder: 2, lacquerRoughness: 0.12, lacquerRipple: 0.15,
    lacquerBrush: 0.05, lacquerPatina: 0.15, lacquerShadow: 0.7, lacquerBaseEdge: 0.4,
    lacquerColor: '#d08a1e', lacquerShine: '#ffe2a0', lacquerGloss: 1.2, lacquerElevation: 30,
  },
  /** a brass strip set flush in a polished floor: smooth satin, no relief */
  'Smooth inlay': {
    ...METAL, lacquerHeight: 0.15, lacquerShoulder: 0.6, lacquerRoughness: 0.32, lacquerRipple: 0.05,
    lacquerBrush: 0.1, lacquerPatina: 0.1, lacquerShadow: 0, lacquerBaseEdge: 0,
    lacquerColor: '#c8a04a', lacquerShine: '#fff0c8', lacquerGloss: 0.9, lacquerElevation: 55,
  },
  /** thick built-up lacquer under crinkled leaf: raised, rough, self-shadowing */
  'Raised leaf': {
    ...METAL, lacquerHeight: 4, lacquerShoulder: 5, lacquerRim: 0.25, lacquerRoughness: 0.35, lacquerRipple: 0.4,
    lacquerBrush: 0.35, lacquerPowder: 0.2, lacquerLeaf: 0.7, lacquerPatina: 0.45, lacquerShadow: 0.8,
    lacquerBaseEdge: 0.5, lacquerColor: '#d4b25a', lacquerShine: '#fff6d8', lacquerGloss: 1, lacquerElevation: 35,
  },
  /** gold powder sprinkled on wet lacquer (maki-e): soft, granular, twinkling */
  'Powder': {
    ...METAL, lacquerHeight: 1.2, lacquerShoulder: 3, lacquerRoughness: 0.55, lacquerRipple: 0.15, lacquerBrush: 0,
    lacquerPowder: 0.8, lacquerPatina: 0.25, lacquerShadow: 0.4, lacquerColor: '#c9a03c',
  },
  /** a round, mirror-polished bead of gold */
  'Polished bead': {
    ...METAL, lacquerHeight: 2.5, lacquerShoulder: 6, lacquerRoughness: 0.08, lacquerRipple: 0.25,
    lacquerBrush: 0.05, lacquerPatina: 0.1, lacquerShadow: 0.6,
  },
} satisfies Record<string, Partial<Params>>;

export type LacquerLookName = keyof typeof LACQUER_LOOKS;

/** Equal, numbers to within a slider's rounding (a panel may store 1.5 as 1.5000000000000002). */
const same = (a: unknown, b: unknown) => (typeof a === 'number' && typeof b === 'number' ? Math.abs(a - b) < 1e-6 : a === b);

/** The look the params match (on every key it sets), if any. */
export function matchLacquerLook(P: Params): LacquerLookName | null {
  for (const [name, look] of Object.entries(LACQUER_LOOKS) as [LacquerLookName, Partial<Params>][]) {
    const keys = Object.keys(look) as ParamKey[];
    if (name === 'Classic (emboss)' ? P.lacquerShading === 'classic' : keys.every((k) => same(P[k], look[k]))) return name;
  }
  return null;
}

