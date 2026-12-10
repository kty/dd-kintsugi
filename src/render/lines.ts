// Incremental line renderer for the plain (no media) mode: only paints what
// grew since the last frame, so the canvas is never cleared during playback.

import type { Params } from '../core/params';
import type { Seg, Sim } from '../sim/types';
import { junctionRadius, widthAt, type WidthParams } from './width';

export type LineParams = WidthParams & Pick<Params, 'showLines' | 'lineColor'>;

export class LineRenderer {
  private segPtr = 0;
  private juncPtr = 0;

  constructor(private ctx: CanvasRenderingContext2D, private P: LineParams) {}

  reset(sim: Sim | null): void {
    this.segPtr = 0;
    this.juncPtr = 0;
    if (sim) for (const s of sim.segs) s.drawn = 0;
  }

  // draw the part of a segment between fractions f0..f1 (incremental, so slow-mo grows smoothly)
  private piece(s: Seg, f0: number, f1: number) {
    const { ctx } = this;
    const dx = s.bx - s.ax, dy = s.by - s.ay;
    ctx.lineWidth = widthAt(this.P, s.c, (s.sA + s.sB) * 0.5);
    ctx.beginPath();
    ctx.moveTo(s.ax + dx * f0, s.ay + dy * f0);
    ctx.lineTo(s.ax + dx * f1, s.ay + dy * f1);
    ctx.stroke();
  }

  drawUpTo(sim: Sim, t: number): void {
    const { ctx, P } = this;
    if (!P.showLines) return;
    ctx.strokeStyle = P.lineColor;
    ctx.fillStyle = P.lineColor;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    const segs = sim.segs;
    while (this.segPtr < segs.length && segs[this.segPtr]!.t1 <= t) {
      const s = segs[this.segPtr++]!;
      if (s.drawn < 1) { this.piece(s, s.drawn, 1); s.drawn = 1; }
    }
    // tips currently in flight
    for (let i = this.segPtr; i < segs.length; i++) {
      const s = segs[i]!;
      if (s.t1 - t > sim.maxSegDur) break;
      if (s.t0 >= t) continue;
      const f = (t - s.t0) / (s.t1 - s.t0);
      if (f > s.drawn) { this.piece(s, s.drawn, f); s.drawn = f; }
    }
    const js = sim.junctions;
    if (P.junctionBlob <= 0) { this.juncPtr = js.length; return; }
    while (this.juncPtr < js.length && js[this.juncPtr]!.t <= t) {
      const j = js[this.juncPtr++]!;
      const r = junctionRadius(P, j);
      if (r < 0.6) continue;
      ctx.beginPath();
      ctx.arc(j.x, j.y, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}
