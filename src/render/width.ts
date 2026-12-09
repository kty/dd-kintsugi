import type { Params } from '../core/params';
import { noise1 } from '../core/random';
import type { Crack, Junction } from '../sim/types';

export type WidthParams = Pick<Params, 'lineWidth' | 'widthFalloff' | 'taper' | 'widthNoise' | 'minWidth' | 'junctionBlob'>;

const baseW0 = (P: WidthParams, c: Crack): number =>
  (c.w0 ??= c.parent ? baseWidthAt(P, c.parent, c.parentS) * P.widthFalloff : P.lineWidth);

function baseWidthAt(P: WidthParams, c: Crack, s: number): number {
  return Math.max(P.minWidth, baseW0(P, c) * (1 - P.taper * Math.min(1, s / c.maxLen)));
}

/** Width along a crack, cached per crack (parents always precede children). */
export function widthAt(P: WidthParams, c: Crack, s: number): number {
  const taper = 1 - P.taper * Math.min(1, s / c.maxLen);
  const lump = 1 + P.widthNoise * noise1(c.widthOff + s / 35, 4242);
  return Math.max(P.minWidth, baseW0(P, c) * taper * lump);
}

export function junctionRadius(P: WidthParams, j: Junction): number {
  let w = widthAt(P, j.c, j.s);
  if (j.kind === 'hit') w = Math.max(w, widthAt(P, j.other, j.otherS));
  return w * 0.5 * P.junctionBlob;
}

/** Invalidate cached widths after a look param changed. */
export function resetWidths(cracks: Crack[]): void {
  for (const c of cracks) c.w0 = undefined;
}
