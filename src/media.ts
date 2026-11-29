// The "porcelain": an image or video the cracks are cut into.

import type { Params } from '@/core/params';
import type { Bounds } from '@/sim/types';

export interface Rect { x: number; y: number; w: number; h: number }

const DEFAULT_FILL = '#1c1c1c';
const DEFAULT_NAME = 'default (dark gray)';

type MediaEl = HTMLImageElement | HTMLVideoElement;

export class Porcelain {
  el: MediaEl | null = null;
  w = 0;
  h = 0;
  url: string | null = null;
  name = '';

  constructor(private onChange: () => void) {}

  get loaded(): boolean { return this.el !== null; }

  /** Videos need at least one decoded frame before they can be drawn. */
  get ready(): boolean {
    return this.el instanceof HTMLVideoElement ? this.el.readyState >= 2 : this.el !== null;
  }

  rect(P: Pick<Params, 'mediaFit' | 'mediaScale'>, W: number, H: number): Rect | null {
    if (!this.el) return null;
    const fit = P.mediaFit === 'cover' ? Math.max : Math.min;
    const s = fit(W / this.w, H / this.h) * P.mediaScale;
    const w = this.w * s, h = this.h * s;
    return { x: (W - w) / 2, y: (H - h) / 2, w, h };
  }

  /** Area the cracks live in: the visible part of the media, or the whole canvas. */
  bounds(P: Pick<Params, 'mediaFit' | 'mediaScale'>, W: number, H: number): Bounds {
    const r = this.rect(P, W, H);
    if (!r) return { x0: 0, y0: 0, x1: W, y1: H };
    return { x0: Math.max(0, r.x), y0: Math.max(0, r.y), x1: Math.min(W, r.x + r.w), y1: Math.min(H, r.y + r.h) };
  }

  private set(el: MediaEl, w: number, h: number, url: string, name: string) {
    this.release(url);
    Object.assign(this, { el, w, h, url, name });
    this.onChange();
  }

  private release(keepUrl?: string) {
    if (this.el instanceof HTMLVideoElement) this.el.pause();
    if (this.url?.startsWith('blob:') && this.url !== keepUrl) URL.revokeObjectURL(this.url);
  }

  clear(): void {
    this.release();
    Object.assign(this, { el: null, w: 0, h: 0, url: null, name: '' });
    this.onChange();
  }

  /** The default porcelain: a solid dark gray plate shaped like the canvas. */
  loadDefault(W: number, H: number): Promise<void> {
    const s = 1200 / Math.max(W, H, 1);
    const c = Object.assign(document.createElement('canvas'), {
      width: Math.max(1, Math.round(W * s)),
      height: Math.max(1, Math.round(H * s)),
    });
    const g = c.getContext('2d')!;
    g.fillStyle = DEFAULT_FILL;
    g.fillRect(0, 0, c.width, c.height);
    return this.loadUrl(c.toDataURL('image/png'), 'image/png', DEFAULT_NAME);
  }

  /** Resolves once loaded; rejects with a user-facing message. */
  loadUrl(url: string, type: string, name = ''): Promise<void> {
    return new Promise((resolve, reject) => {
      if (type.startsWith('video/')) {
        const v = document.createElement('video');
        Object.assign(v, { muted: true, loop: true, playsInline: true, preload: 'auto' });
        v.addEventListener('loadeddata', () => {
          this.set(v, v.videoWidth, v.videoHeight, url, name);
          v.play().catch(() => {});
          resolve();
        }, { once: true });
        v.addEventListener('error', () => reject(new Error('Could not load that video')), { once: true });
        v.src = url;
      } else if (type.startsWith('image/')) {
        const img = new Image();
        img.onload = () => { this.set(img, img.naturalWidth, img.naturalHeight, url, name); resolve(); };
        img.onerror = () => reject(new Error('Could not load that image'));
        img.src = url;
      } else {
        reject(new Error('Drop an image or a video'));
      }
    });
  }

  loadFile(file: File | null | undefined): Promise<void> {
    if (!file) return Promise.resolve();
    return this.loadUrl(URL.createObjectURL(file), file.type || '', file.name);
  }
}
