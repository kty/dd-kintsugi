// Paints kintsugi mode's lacquer as a soft "how much lacquer is here" map, which
// the 3D view turns into a raised gold surface (Porcelain3D.setLacquer).
//
// Every coat strokes the seams it has reached so far, white on black; coats add
// up, so the map gets denser with every layer. The map is then blurred: the
// lacquer runs past the crack's fine zigzags and, where seams meet, the ink of
// three or more arms adds up into a pool, like ink trapped where calligraphy
// strokes cross. Cutting the blurred map at a level gives the lacquer's edge:
// smooth, flowing, much less detailed than the cracks under it.

import type { Params } from '@/core/params';
import type { Rect } from '@/media';
import { coatProgress, type RepairTimeline, type SeamGeometry } from '@/sim/repair';

export type LacquerParams = Pick<Params,
  'coats' | 'coatSeconds' | 'coatPause' | 'lacquerWidth' | 'lacquerLumps' | 'lacquerFlow' | 'lacquerPools'>;

/** The map is painted at this fraction of the canvas size: it is blurred anyway. */
export const LACQUER_SCALE = 0.5;
const WIDTH_BINS = 8;

export class LacquerPainter {
  /** the blurred map the 3D view reads (red channel) */
  readonly canvas = document.createElement('canvas');
  private readonly ctx = this.canvas.getContext('2d')!;
  private readonly sum = document.createElement('canvas');
  private readonly sumCtx = this.sum.getContext('2d')!;
  private readonly coat = document.createElement('canvas');
  private readonly coatCtx = this.coat.getContext('2d')!;
  /** what the last paint showed, to skip identical frames */
  private last = '';

  resize(W: number, H: number): void {
    const w = Math.max(1, Math.round(W * LACQUER_SCALE)), h = Math.max(1, Math.round(H * LACQUER_SCALE));
    for (const c of [this.canvas, this.sum, this.coat]) if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
    this.last = '';
  }

  /** Forget the last frame: the seams or the look changed. */
  invalidate(): void { this.last = ''; }

  /**
   * Paints the lacquer as it is at repair second `tau`. Returns false when the
   * picture is the same as last time (nothing to upload).
   */
  paint(P: LacquerParams, geo: SeamGeometry, tl: RepairTimeline, tau: number, rect: Rect | null): boolean {
    const coats = Math.max(1, Math.round(P.coats));
    // past the end nothing moves: one more paint at the end, then none
    const key = tau >= tl.end ? 'end' : tau <= 0 ? 'start' : `${tau}`;
    if (key === this.last) return false;
    this.last = key;

    const s = LACQUER_SCALE;
    const { sum, sumCtx, coat, coatCtx, ctx, canvas } = this;
    sumCtx.setTransform(1, 0, 0, 1, 0, 0);
    sumCtx.globalCompositeOperation = 'source-over';
    sumCtx.globalAlpha = 1;
    sumCtx.fillStyle = '#000';
    sumCtx.fillRect(0, 0, sum.width, sum.height);

    const W = Math.max(0.1, P.lacquerWidth);
    const binW = (b: number) => W * (1 + P.lacquerLumps * ((b + 0.5) / WIDTH_BINS * 2 - 1) * 0.8);
    const bins = Array.from({ length: WIDTH_BINS }, () => new Path2D());
    for (let k = 0; k < coats; k++) {
      let any = false;
      for (let b = 0; b < WIDTH_BINS; b++) bins[b] = new Path2D();
      const pools = new Path2D();
      geo.seams.forEach((seam, i) => {
        const p = coatProgress(P, tl.seamAt[i]!, k, tau);
        if (p <= 0) return;
        any = true;
        const reach = p * seam.length;
        const n = seam.lump.length;
        for (let j = 0; j < n && seam.at[j]! < reach; j++) {
          const b = Math.min(WIDTH_BINS - 1, Math.max(0, Math.floor((seam.lump[j]! * 0.5 + 0.5) * WIDTH_BINS)));
          const o = j * 4;
          const path = bins[b]!;
          path.moveTo(seam.pts[o]!, seam.pts[o + 1]!);
          path.lineTo(seam.pts[o + 2]!, seam.pts[o + 3]!);
        }
      });
      if (P.lacquerPools > 0) {
        const r = W * 0.5 * P.lacquerPools;
        geo.pools.forEach((pool, i) => {
          const p = coatProgress(P, tl.poolAt[i]!, k, tau);
          if (p <= 0) return;
          any = true;
          pools.moveTo(pool.x + r * p, pool.y);
          pools.arc(pool.x, pool.y, r * p, 0, Math.PI * 2);
        });
      }
      if (!any) break; // later coats start later still

      // one coat: the union of its strokes (overlaps inside a coat don't add up)
      coatCtx.setTransform(1, 0, 0, 1, 0, 0);
      coatCtx.clearRect(0, 0, coat.width, coat.height);
      coatCtx.setTransform(s, 0, 0, s, 0, 0);
      coatCtx.strokeStyle = coatCtx.fillStyle = '#fff';
      coatCtx.lineCap = coatCtx.lineJoin = 'round';
      bins.forEach((path, b) => { coatCtx.lineWidth = binW(b); coatCtx.stroke(path); });
      coatCtx.fill(pools);

      // coats add up
      sumCtx.globalCompositeOperation = 'lighter';
      sumCtx.globalAlpha = 1 / coats;
      sumCtx.drawImage(coat, 0, 0);
    }

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = 'source-over';
    ctx.filter = 'none';
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.save();
    if (rect) { ctx.beginPath(); ctx.rect(rect.x * s, rect.y * s, rect.w * s, rect.h * s); ctx.clip(); }
    const blur = Math.max(0, P.lacquerFlow) * s;
    ctx.filter = blur > 0.05 ? `blur(${blur}px)` : 'none';
    ctx.drawImage(sum, 0, 0);
    ctx.restore();
    return true;
  }
}
