// The demo page's picture, drawn into a texture for another app: the pieces
// with the media on them, the crack lines, and in kintsugi mode the gold.
// The same renderers this app draws with (LineRenderer, Porcelain3D,
// LacquerPainter), on the host's own three.js renderer, so a host shows what
// this app shows. Import from 'dd-kintsugi/stage': it needs the DOM and
// three.js, which the package entry does not.
//
//   const stage = new KintsugiStage(renderer, { width: 1920, height: 1080 });
//   stage.setSim(sim, shards, mediaTexture, P);
//   // every frame:
//   stage.renderBreak(P, simTime);           // the break, as this app replays it
//   stage.renderRepair(P, repairSeconds);    // kintsugi mode
//   material.uniforms.map.value = stage.target.texture;
//
// The texture holds linear light in sRGB storage (it reads back linear),
// alpha premultiplied: clear where no piece is. Mipmapped, so a host that
// samples it coarsely can read it averaged.

import * as THREE from 'three';
import { FROZEN_DRIFT, KINTSUGI_KEYS, LACQUER_SURFACE_KEYS, LOOK_KEYS, type ParamKey, type Params } from '../core/params';
import { repairTimeline, seamGeometry, simTimeAt, type RepairTimeline } from '../sim/repair';
import type { Shards } from '../sim/shards';
import type { Sim } from '../sim/types';
import { LacquerPainter } from './lacquer';
import { LineRenderer } from './lines';
import { settleTime, shardExits, type ExitView } from './porcelain';
import { Porcelain3D } from './porcelain3d';
import { resetWidths } from './width';

export interface StageOptions {
  /** the logical canvas, in this app's canvas pixels: what the sim ran over */
  width: number;
  height: number;
  /** the texture's size, × the canvas. Default 1. */
  scale?: number;
  /** MSAA samples. Default 4. */
  samples?: number;
}

export interface StageDraw {
  /**
   * Draw the pieces with the media on them (the default), or only what is
   * on them: the crack lines and the lacquer, every piece at rest. The
   * second is for a host that moves the pieces itself.
   */
  porcelain?: boolean;
  /** How much thicker the lines are drawn than the params say. Default 1. */
  lineScale?: number;
  /**
   * Also draw the same frame with no lines and no lacquer into `plainTarget`:
   * the bare pieces, for a host that reads the picture's light and dark (a
   * relief) and wants the marks left out of it. Costs a second render.
   */
  plain?: boolean;
}

/** The params a frame is drawn with: the host's, the lines' widths scaled. */
const scaled = (P: Params, k: number): Params => (k === 1 ? P : { ...P, lineWidth: P.lineWidth * k, minWidth: P.minWidth * k });

const keyOf = (P: Params, keys: Iterable<ParamKey>) => [...keys].map((k) => P[k]).join('|');

/** What the lacquer map is painted from: kintsugi params, less the gold's surface (shading only). */
const MAP_KEYS = [...KINTSUGI_KEYS].filter((k) => !LACQUER_SURFACE_KEYS.has(k));

export class KintsugiStage {
  /** the picture: what a host samples */
  readonly target: THREE.WebGLRenderTarget;
  /** the picture without its lines and lacquer: drawn only when a draw asks for `plain`, made when first asked for */
  private plainRT: THREE.WebGLRenderTarget | null = null;
  private readonly lineCanvas = document.createElement('canvas');
  private readonly lineCtx = this.lineCanvas.getContext('2d')!;
  /** the params the line renderer reads: refreshed in place every frame */
  private readonly lineP = {} as Params;
  private readonly lines = new LineRenderer(this.lineCtx, this.lineP);
  private readonly p3d: Porcelain3D;
  private readonly lacquer = new LacquerPainter();
  private readonly W: number;
  private readonly H: number;
  private sim: Sim | null = null;
  private shards: Shards | null = null;
  private media: THREE.Texture | null = null;
  /** what the slabs were built with: thickness, seed, the media */
  private built = '';
  /** sim time the lines are drawn up to, and the look they were drawn in */
  private linesT = -1;
  private linesLook = '';
  private lacquerLook = '';
  private tl: { key: string; tl: RepairTimeline } | null = null;

  /**
   * The last frame drawn with `plain`: the pieces alone, no lines, no
   * lacquer. Made, as the target's twin, the first time it is asked for.
   */
  get plainTarget(): THREE.WebGLRenderTarget {
    return (this.plainRT ??= this.target.clone());
  }

  /** Draws the frame just drawn again without its marks, into `plainTarget`, then puts them back. */
  private renderPlain(lineOpacity: number, lacquer: HTMLCanvasElement | null): void {
    this.p3d.setLineOpacity(0);
    this.p3d.setLacquer(null);
    this.p3d.render(false, this.plainTarget);
    this.p3d.setLineOpacity(lineOpacity);
    this.p3d.setLacquer(lacquer);
  }

  constructor(renderer: THREE.WebGLRenderer, opts: StageOptions) {
    this.W = opts.width;
    this.H = opts.height;
    const k = opts.scale ?? 1;
    this.lineCanvas.width = Math.round(this.W);
    this.lineCanvas.height = Math.round(this.H);
    this.target = new THREE.WebGLRenderTarget(Math.round(this.W * k), Math.round(this.H * k), {
      samples: opts.samples ?? 4,
      colorSpace: THREE.SRGBColorSpace,
      generateMipmaps: true,
      minFilter: THREE.LinearMipmapLinearFilter,
      magFilter: THREE.LinearFilter,
    });
    this.p3d = new Porcelain3D(this.lineCanvas, renderer);
    this.p3d.setFrame(this.W, this.H);
    this.lacquer.resize(this.W, this.H);
  }

  /**
   * A new crack pattern, its pieces, and the media they carry: a texture
   * whose colour space is set as three should decode it (sRGB for a video
   * or a photo). Null media draws the pieces blank.
   */
  setSim(sim: Sim, shards: Shards, media: THREE.Texture | null, P: Params): void {
    if (sim !== this.sim) {
      this.sim = sim;
      this.shards = shards;
      this.tl = null;
      this.built = '';
      this.clearLines();
      this.lacquer.invalidate();
    }
    this.setMedia(media, P);
  }

  /** The media on the pieces, or the slab thickness, changed: build the pieces again. */
  setMedia(media: THREE.Texture | null, P: Params): void {
    this.media = media;
    this.build(P);
  }

  private build(P: Params) {
    const key = `${P.thickness}|${P.seed}|${this.media?.uuid ?? ''}`;
    if (key === this.built || !this.sim || !this.shards) return;
    this.built = key;
    this.p3d.build(this.shards, this.media ?? blankTexture(), { x: 0, y: 0, w: this.W, h: this.H }, { thickness: P.thickness, seed: P.seed });
  }

  private clearLines() {
    this.lineCtx.setTransform(1, 0, 0, 1, 0, 0);
    this.lineCtx.clearRect(0, 0, this.lineCanvas.width, this.lineCanvas.height);
    this.lines.reset(this.sim);
    this.linesT = -1;
  }

  /** What the shard exit test sees: the canvas and the slabs, as this app's 3D view. */
  private exitView(P: Params): ExitView {
    return { W: this.W, H: this.H, duration: this.sim?.duration ?? 0, slab: { thickness: P.thickness, seed: P.seed, tumble: P.tumble } };
  }

  /** The sim time everything has flown off by: where the break ends, and the repair starts. */
  breakEnd(P: Params): number {
    if (!this.sim || !this.shards) return 0;
    return settleTime(P, this.shards, this.exitView(P));
  }

  /** Kintsugi mode's timeline for these params: when each piece lands, when the gold is done. */
  timeline(P: Params): RepairTimeline | null {
    if (!this.sim || !this.shards) return null;
    const key = keyOf(P, ['take', 'finalLength', 'previewLength', 'startAt', 'firstLanding', 'lastLanding', 'goldDone', 'coats', 'dryPause', 'anchorLargest', 'lostPieces',
      'driftSpeed', 'driftSpread', 'impactFalloff', 'spin', 'tumble', 'depthDrift', 'driftEase', 'gravity', 'thickness', 'seed']);
    if (this.tl?.key !== key) {
      const tl = repairTimeline(P, this.shards, seamGeometry(this.sim, this.shards), this.breakEnd(P));
      this.tl = { key, tl };
    }
    return this.tl.tl;
  }

  /** Brings the lines up to sim time t in the look of `sp`: redrawn from scratch going back, or in a new look. */
  private drawLines(sp: Params, t: number): boolean {
    const look = keyOf(sp, LOOK_KEYS);
    if (look !== this.linesLook) {
      this.linesLook = look;
      resetWidths(this.sim!.cracks);
      this.lacquer.invalidate();
      this.clearLines();
    }
    if (t === this.linesT) return false;
    if (t < this.linesT) this.clearLines();
    Object.assign(this.lineP, sp);
    this.lines.drawUpTo(this.sim!, t);
    this.linesT = t;
    return true;
  }

  /**
   * The break at sim time t, as this app replays it: the cracks grown so
   * far, the loose pieces drifting off. In design mode, the finished pattern
   * with every piece held in place.
   */
  renderBreak(P: Params, t: number, draw: StageDraw = {}): void {
    if (!this.sim || !this.shards) return;
    this.build(P);
    const RP = P.designMode ? { ...P, ...FROZEN_DRIFT } : P;
    const time = P.designMode ? this.sim.duration : Math.max(0, t);
    const sp = scaled(P, draw.lineScale ?? 1);
    const dirty = this.drawLines(sp, Math.min(time, this.sim.duration));
    this.p3d.setLacquer(null);
    this.p3d.setLineOpacity(1);
    this.p3d.setBodiesVisible(draw.porcelain ?? true);
    const exits = draw.porcelain === false ? noExits(this.shards) : shardExits(RP, this.shards, { ...this.exitView(P), duration: this.sim.duration });
    this.p3d.update(draw.porcelain === false ? 0 : time, RP, exits);
    this.p3d.render(dirty, this.target);
    if (draw.plain) this.renderPlain(1, null);
  }

  /**
   * Kintsugi mode at repair second tau: the break in reverse, then the gold
   * laid on the seams coat after coat. In design mode, the finished repair.
   */
  renderRepair(P: Params, tau: number, draw: StageDraw = {}): void {
    if (!this.sim || !this.shards) return;
    const tl = this.timeline(P);
    if (!tl) return;
    this.build(P);
    const shards = this.shards;
    const at = P.designMode ? tl.end : Math.max(0, tau);
    const sp = scaled(P, draw.lineScale ?? 1);
    // the whole crack pattern, toned down: the lacquer covers it as it goes on
    const dirty = this.drawLines(sp, this.sim.duration);
    this.p3d.setLineOpacity(P.crackFade);
    const look = keyOf(P, MAP_KEYS);
    if (look !== this.lacquerLook) { this.lacquerLook = look; this.lacquer.invalidate(); }
    const mapDirty = this.lacquer.paint(sp, seamGeometry(this.sim, shards), tl, at, { x: 0, y: 0, w: this.W, h: this.H }, shards.faces);
    this.p3d.setLacquer(this.lacquer.canvas);
    this.p3d.updateLacquer(P, mapDirty, at / Math.max(1e-6, tl.total));
    this.p3d.setBodiesVisible(draw.porcelain ?? true);
    const porcelain = draw.porcelain !== false;
    // lost pieces never come back: their holes fill with lacquer instead
    const shown = porcelain ? new Float64Array(shardExits(P, shards, this.exitView(P))) : noExits(shards);
    for (const id of tl.lost) shown[id] = -Infinity;
    this.p3d.update(porcelain ? simTimeAt(tl, at) : 0, P, shown);
    this.p3d.render(dirty, this.target);
    if (draw.plain) this.renderPlain(P.crackFade, this.lacquer.canvas);
  }

  dispose(): void {
    this.p3d.dispose();
    this.target.dispose();
    this.plainRT?.dispose();
  }
}

/** Every piece shown, whatever the time. */
const noExits = (sh: Shards) => new Float64Array(sh.faces.length).fill(Infinity);

let blank: THREE.Texture | null = null;
/** Pieces with no media: this app's plain dark plate. */
function blankTexture(): THREE.Texture {
  if (blank) return blank;
  const data = new Uint8Array([0, 0, 0, 255]);
  blank = new THREE.DataTexture(data, 1, 1);
  blank.needsUpdate = true;
  return blank;
}
