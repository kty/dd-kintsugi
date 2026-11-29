// Porcelain mode: full redraw every frame (video + moving shards).

import type { Params } from '@/core/params';
import { DEG } from '@/core/random';
import type { CrackEdge, Face } from '@/sim/shards';
import type { Sim } from '@/sim/types';
import type { Rect } from '@/media';
import { junctionRadius, widthAt, type WidthParams } from './width';

export type PorcelainParams = WidthParams & Pick<Params,
  | 'showLines' | 'lineColor' | 'shardEdges' | 'anchorLargest'
  | 'driftSpeed' | 'driftSpread' | 'impactFalloff' | 'spin' | 'depthDrift' | 'driftEase'>;

export interface PorcelainFrame {
  ctx: CanvasRenderingContext2D;
  P: PorcelainParams;
  sim: Sim;
  source: CanvasImageSource;
  rect: Rect;
  width: number;
  height: number;
  t: number;
}

const isReleased = (P: PorcelainParams, f: Face, t: number) => f.release <= t && !(P.anchorLargest && f.largest);

function applyShardTransform(ctx: CanvasRenderingContext2D, P: PorcelainParams, f: Face, t: number) {
  const tau = t - f.release;
  const ramp = Math.max(1, P.driftEase);
  const d = tau < ramp ? (tau * tau) / (2 * ramp) : tau - ramp / 2; // ease in, then constant velocity
  const falloff = 1 / (1 + (P.impactFalloff * f.dist) / 250);
  const v = P.driftSpeed * f.energy * falloff;
  const ang = f.baseAng + f.angJit * P.driftSpread * DEG;
  const ox = Math.cos(ang) * v * d, oy = Math.sin(ang) * v * d;
  const rot = (f.spinR * P.spin * DEG * d) / 100;
  const sc = Math.min(3, Math.max(0.3, 1 + (f.depthR * P.depthDrift * d) / 1000));
  ctx.translate(f.cx + ox, f.cy + oy);
  ctx.rotate(rot);
  ctx.scale(sc, sc);
  ctx.translate(-f.cx, -f.cy);
}

// stroke graph edges grown by time t, batched by (quantised) width
function strokeEdges(ctx: CanvasRenderingContext2D, P: PorcelainParams, list: CrackEdge[], t: number) {
  const buckets = new Map<number, Path2D>();
  for (const e of list) {
    const s = e.seg;
    const frac = s.t1 > s.t0 ? (t - s.t0) / (s.t1 - s.t0) : 1;
    const uEnd = Math.min(e.u1, frac);
    if (uEnd <= e.u0) continue;
    const w = widthAt(P, s.c, s.sA + (s.sB - s.sA) * (e.u0 + uEnd) * 0.5);
    const k = Math.max(1, Math.round(w * 4));
    let path = buckets.get(k);
    if (!path) buckets.set(k, (path = new Path2D()));
    const dx = s.bx - s.ax, dy = s.by - s.ay;
    path.moveTo(s.ax + dx * e.u0, s.ay + dy * e.u0);
    path.lineTo(s.ax + dx * uEnd, s.ay + dy * uEnd);
  }
  for (const [k, path] of buckets) {
    ctx.lineWidth = k / 4;
    ctx.stroke(path);
  }
}

export function renderPorcelain({ ctx, P, sim, source, rect: r, width, height, t }: PorcelainFrame): void {
  const sh = sim.shards;
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, width, height);
  if (!sh) return;

  const released = sh.drawOrder.filter((f) => isReleased(P, f, t));
  const relSet = new Set(released.map((f) => f.id));

  // 1. intact porcelain, with holes where shards have left
  ctx.drawImage(source, r.x, r.y, r.w, r.h);
  if (released.length) {
    ctx.fillStyle = '#000';
    ctx.strokeStyle = '#000';
    ctx.lineWidth = 1.5;
    ctx.lineJoin = 'round';
    for (const f of released) { ctx.fill(f.path, 'evenodd'); ctx.stroke(f.path); }
  }

  // 2. drifting shards
  for (const f of released) {
    ctx.save();
    applyShardTransform(ctx, P, f, t);
    ctx.clip(f.path, 'evenodd');
    ctx.drawImage(source, r.x, r.y, r.w, r.h);
    ctx.restore();
  }

  if (!P.showLines) return;

  // 3. crack lines: static where any neighbour is still intact, else carried by shards
  ctx.strokeStyle = P.lineColor;
  ctx.fillStyle = P.lineColor;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const isStatic = (e: CrackEdge) => !relSet.has(e.face[0]) || !relSet.has(e.face[1]);
  strokeEdges(ctx, P, sh.edges.filter(isStatic), t);
  if (P.shardEdges) {
    for (const f of released) {
      ctx.save();
      applyShardTransform(ctx, P, f, t);
      strokeEdges(ctx, P, f.edges, t);
      ctx.restore();
    }
  }

  // 4. junction pools
  if (P.junctionBlob > 0) {
    const still = new Path2D();
    for (const j of sim.junctions) {
      if (j.t > t) break;
      const rad = junctionRadius(P, j);
      if (rad < 0.6) continue;
      const host = j.faces.length && j.faces.every((id) => relSet.has(id)) ? sh.faces[j.faces[0]!] : undefined;
      if (!host) {
        still.moveTo(j.x + rad, j.y);
        still.arc(j.x, j.y, rad, 0, Math.PI * 2);
        continue;
      }
      if (!P.shardEdges) continue;
      ctx.save();
      applyShardTransform(ctx, P, host, t);
      ctx.beginPath();
      ctx.arc(j.x, j.y, rad, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    ctx.fill(still);
  }
}
