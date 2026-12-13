// Paints kintsugi mode's lacquer as a soft "how much lacquer is here" map, which
// the 3D view turns into a raised gold surface (Porcelain3D.setLacquer).
//
// Every coat strokes the seams it has reached so far, white on black; coats add
// up, so the map gets denser with every layer. The map is then blurred: the
// lacquer runs past the crack's fine zigzags and, where seams meet, the ink of
// three or more arms adds up into a pool, like ink trapped where calligraphy
// strokes cross. Cutting the blurred map at a level gives the lacquer's edge:
// smooth, flowing, much less detailed than the cracks under it.

import type { Params } from '../core/params';
import type { Rect } from '../media';
import type { Face } from '../sim/shards';
import { ARM_REACH, coatProgress, FILL_RUN, type Pool, type RepairTimeline, type SeamGeometry } from '../sim/repair';
import { widthAt, type WidthParams } from './width';

export type LacquerParams = WidthParams & Pick<Params,
  'coats' | 'lacquerWidth' | 'lacquerLumps' | 'lacquerFlow' | 'lacquerPools' | 'lacquerTaper'>;

/** The map is painted at this fraction of the canvas size: it is blurred anyway. */
export const LACQUER_SCALE = 0.5;
/** Stroke widths are grouped into this many steps, one canvas stroke each. */
const WIDTH_BINS = 12;
const MIN_W = 0.15, MAX_W = 2.5;
const FRONT = 5; // the flowing front narrows over this many coat widths
/** how strongly the unblurred lines count: enough to stay above the edge level */
const CORE = 0.6; // the bins span this range, × coat width

export class LacquerPainter {
  /** the map the 3D view reads: red = where the lacquer is, green = how high */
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
   * picture is the same as last time (nothing to upload). `faces` are the
   * pieces, by id: a lost one's hole fills with lacquer.
   */
  paint(P: LacquerParams, geo: SeamGeometry, tl: RepairTimeline, tau: number, rect: Rect | null, faces: Face[]): boolean {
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
    // each piece's width step: the crack's own width (thick trunks, fine
    // branches, thin tips) as far as `taper` says, times the hand's lumps
    const steps = geo.seams.map((seam) => {
      const n = seam.lump.length, out = new Uint8Array(n);
      for (let j = 0; j < n; j++) {
        const rel = Math.min(2, Math.max(0.2, widthAt(P, seam.crack[j]!, seam.arc[j]!) / Math.max(0.05, P.lineWidth)));
        const w = Math.pow(rel, 1.3 * P.lacquerTaper) * (1 + P.lacquerLumps * seam.lump[j]! * 0.5);
        const t = Math.log(Math.min(MAX_W, Math.max(MIN_W, w)) / MIN_W) / Math.log(MAX_W / MIN_W);
        out[j] = Math.min(WIDTH_BINS - 1, Math.floor(t * WIDTH_BINS));
      }
      return out;
    });
    const binW = (b: number) => W * MIN_W * Math.pow(MAX_W / MIN_W, (b + 0.5) / WIDTH_BINS);

    for (let k = 0; k < coats; k++) {
      let any = false;
      const bins = Array.from({ length: WIDTH_BINS }, () => new Path2D());
      // the narrowing tip, piece by piece at its exact width: binned, it would
      // swell in visible steps as the front moves on
      const tips: number[] = [];
      const fills = new Path2D();
      geo.seams.forEach((seam, i) => {
        const p = coatProgress(tl, tl.seamAt[i]!, seam.length, k, tau);
        if (p <= 0) return;
        any = true;
        // the gold's front: every run of the seam filled up to here, the last
        // piece only partly, so the front glides instead of jumping piece by
        // piece; just behind the front the stream narrows to a rounded tip,
        // like water feeling its way down a dry channel
        // the front runs on a tip's length past the seam's end, so the narrow
        // tip slides off it and the end widens smoothly instead of snapping
        // to full width the moment the seam is done
        const tip = FRONT * W, reach = p * (seam.length + tip);
        const n = seam.lump.length, step = steps[i]!;
        for (let j = 0; j < n; j++) {
          const a = seam.at[j]!;
          if (a >= reach) continue;
          const o = j * 4;
          const x0 = seam.pts[o]!, y0 = seam.pts[o + 1]!, x1 = seam.pts[o + 2]!, y1 = seam.pts[o + 3]!;
          const len = Math.hypot(x1 - x0, y1 - y0);
          const u = len > 0 ? Math.min(1, (reach - a) / len) : 1;
          const b = step[j]!;
          if (tip > 0 && reach - a - u * len < tip) {
            const f = 0.45 + 0.55 * Math.min(1, (reach - a - u * len) / tip);
            tips.push(x0, y0, x0 + (x1 - x0) * u, y0 + (y1 - y0) * u, binW(b) * f);
            continue;
          }
          const path = bins[b]!;
          path.moveTo(x0, y0);
          path.lineTo(x0 + (x1 - x0) * u, y0 + (y1 - y0) * u);
        }
      });
      if (P.lacquerPools > 0) {
        geo.pools.forEach((pool, i) => {
          const p = coatProgress(tl, tl.poolAt[i]!, FILL_RUN, k, tau);
          if (p <= 0) return;
          any = true;
          addWeb(fills, pool, W * P.lacquerPools * p * (0.55 + 0.9 * pool.rand));
        });
      }
      // lost pieces: the lacquer creeps in from the rim of the hole
      for (const id of tl.lost) {
        const p = coatProgress(tl, tl.landed[id]!, FILL_RUN, k, tau);
        const f = faces[id];
        if (p <= 0 || !f) continue;
        any = true;
        const g = 0.35 + 0.65 * p;
        f.pts.forEach((q, j) => {
          const x = f.cx + (q.x - f.cx) * g, y = f.cy + (q.y - f.cy) * g;
          if (j) fills.lineTo(x, y); else fills.moveTo(x, y);
        });
        fills.closePath();
      }
      if (!any) break; // later coats start later still

    // one coat: the union of its strokes (overlaps inside a coat don't add up)
      coatCtx.setTransform(1, 0, 0, 1, 0, 0);
      coatCtx.clearRect(0, 0, coat.width, coat.height);
      coatCtx.setTransform(s, 0, 0, s, 0, 0);
      coatCtx.strokeStyle = coatCtx.fillStyle = '#fff';
      coatCtx.lineCap = coatCtx.lineJoin = 'round';
      bins.forEach((path, b) => { coatCtx.lineWidth = binW(b); coatCtx.stroke(path); });
      for (let t = 0; t < tips.length; t += 5) {
        coatCtx.lineWidth = tips[t + 4]!;
        coatCtx.beginPath();
        coatCtx.moveTo(tips[t]!, tips[t + 1]!);
        coatCtx.lineTo(tips[t + 2]!, tips[t + 3]!);
        coatCtx.stroke();
      }
      coatCtx.fill(fills, 'nonzero');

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
    // The blur thins out fine lines until they break into drops; lacquer
    // doesn't do that, a thin line stays a line. So the red channel (where the
    // lacquer is) also keeps a barely-softened core of the strokes, while the
    // green channel (how high it stands) stays smooth, free of its jaggies.
    coatCtx.setTransform(1, 0, 0, 1, 0, 0);
    coatCtx.globalCompositeOperation = 'source-over';
    // opaque black first: the blur fades the image out at the canvas edge, and
    // the red 'multiply' below would show through wherever it isn't opaque,
    // drawing a faint frame of lacquer round the whole canvas
    coatCtx.fillStyle = '#000';
    coatCtx.fillRect(0, 0, coat.width, coat.height);
    coatCtx.filter = 'blur(0.8px)';
    coatCtx.drawImage(sum, 0, 0);
    coatCtx.filter = 'none';
    coatCtx.globalCompositeOperation = 'multiply';
    coatCtx.fillStyle = '#f00';
    coatCtx.fillRect(0, 0, coat.width, coat.height);
    coatCtx.globalCompositeOperation = 'source-over';
    ctx.save();
    if (rect) { ctx.beginPath(); ctx.rect(rect.x * s, rect.y * s, rect.w * s, rect.h * s); ctx.clip(); }
    ctx.globalCompositeOperation = 'lighten';
    ctx.globalAlpha = CORE;
    ctx.drawImage(coat, 0, 0);
    ctx.restore();
    return true;
  }
}

/**
 * The web of lacquer across the corners of a junction: from a point `d` along
 * each arm to the next arm's point, a curve that sags in toward the junction,
 * so the corner fills with a concave fillet, deeper in a sharp corner than a
 * wide one (as liquid creeps further into a narrow gap). Corners wider than
 * 150° (two arms running nearly straight on) are left alone. Each arm reaches
 * a little differently far, so no two junctions are the same.
 */
function addWeb(path: Path2D, pool: Pool, d: number): void {
  if (d <= 0.5) return;
  const pts = pool.arms.map((arm, i) => {
    // a short stub of a crack (or an arm that soon meets another junction)
    // can't carry a long web: at most part of the way along it
    const reach = Math.min(ARM_REACH, armLength(arm) * 0.4, d * (0.75 + 0.5 * frac(pool.rand * 7.31 + i * 0.618)));
    return pointAlong(arm, reach);
  }).filter((p): p is [number, number] => p !== null);
  if (pts.length < 2) return;
  const ang = (p: [number, number]) => Math.atan2(p[1] - pool.y, p[0] - pool.x);
  pts.sort((a, b) => ang(a) - ang(b));
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i]!, b = pts[(i + 1) % pts.length]!;
    let gap = ang(b) - ang(a);
    if (gap <= 0) gap += Math.PI * 2;
    if (gap > (150 * Math.PI) / 180) continue;
    // the curve's control point sits a little out from the junction: a full fillet
    const cx = pool.x + ((a[0] + b[0]) / 2 - pool.x) * 0.15, cy = pool.y + ((a[1] + b[1]) / 2 - pool.y) * 0.15;
    path.moveTo(pool.x, pool.y);
    path.lineTo(a[0], a[1]);
    path.quadraticCurveTo(cx, cy, b[0], b[1]);
    path.closePath();
  }
}

const frac = (x: number) => x - Math.floor(x);

const armLengths = new WeakMap<Float32Array, number>();
function armLength(arm: Float32Array): number {
  let l = armLengths.get(arm);
  if (l !== undefined) return l;
  l = 0;
  for (let i = 2; i < arm.length; i += 2) l += Math.hypot(arm[i]! - arm[i - 2]!, arm[i + 1]! - arm[i - 1]!);
  armLengths.set(arm, l);
  return l;
}

/** The point `d` px along an arm's path (x, y pairs), or its end if shorter. */
function pointAlong(arm: Float32Array, d: number): [number, number] | null {
  if (arm.length < 4) return null;
  let left = d;
  for (let i = 2; i < arm.length; i += 2) {
    const x0 = arm[i - 2]!, y0 = arm[i - 1]!, x1 = arm[i]!, y1 = arm[i + 1]!;
    const l = Math.hypot(x1 - x0, y1 - y0);
    if (l >= left) { const t = left / Math.max(1e-6, l); return [x0 + (x1 - x0) * t, y0 + (y1 - y0) * t]; }
    left -= l;
  }
  return [arm[arm.length - 2]!, arm[arm.length - 1]!];
}
