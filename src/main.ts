import './style.css';
import { isTyping } from '@kty/tweakpane-plus';
import { clampCanvasDim, DEFAULTS, initialParams, parseParams, type ParamKey, type Params } from '@/core/params';
import { PRESETS, surpriseValues } from '@/core/presets';
import { mulberry32 } from '@/core/random';
import { Porcelain } from '@/media';
import { LineRenderer } from '@/render/lines';
import { renderPorcelain, settleTime, shardExits, type ExitView } from '@/render/porcelain';
import { Porcelain3D } from '@/render/porcelain3d';
import { resetWidths } from '@/render/width';
import { buildShards } from '@/sim/shards';
import { simulate } from '@/sim/simulate';
import type { Sim } from '@/sim/types';
import { createControls, type ControlsState } from '@/ui/controls';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

// ---------------------------------------------------------------------------
// State
// ---------------------------------------------------------------------------

// The live params object. tweakpane-plus restores the saved session into it,
// saves it, and writes every change (sliders, undo, presets, ui.set) into it.
const P = initialParams();

const stage = $('stage');
const canvas = $<HTMLCanvasElement>('c');
const ctx = canvas.getContext('2d')!;
const view = { W: 0, H: 0, dpr: 1 };
const lines = new LineRenderer(ctx, P);
const porcelain = new Porcelain(() => {
  state.media.file = porcelain.name || '—';
  replay();
});

// 3D porcelain: the 2D canvas becomes a transparent line layer, used as a texture
const p3d = new Porcelain3D(canvas);
const use3D = () => porcelain.loaded && P.render3d;
let linesT = -1; // sim time the line layer was last drawn up to

let sim: Sim | null = null;
let playT = 0;
let holdUntil = 0;

const state: ControlsState = {
  stats: { statCracks: 0, statSegments: 0, statFrames: 0, statShards: 0, progress: 0 },
  media: { file: '—' },
};

// what the shard exit test sees: the canvas and, in 3D, the slabs
const exitView = (s: Sim): ExitView => ({
  W: view.W, H: view.H, duration: s.duration,
  slab: use3D() ? { thickness: P.thickness, seed: P.seed, tumble: P.tumble } : null,
});
const exits = (s: Sim) => (s.shards ? shardExits(P, s.shards, exitView(s)) : new Float64Array());

// sim time at which everything stops moving: the last crack, or the last shard drifting off screen
const endTime = () => (!sim ? 0 : sim.shards && porcelain.loaded ? settleTime(P, sim.shards, exitView(sim)) : sim.duration);

// ---------------------------------------------------------------------------
// Rendering
// ---------------------------------------------------------------------------

// W×H is the logical canvas (sim coordinates), set by the canvas params and
// independent of the window. The element is scaled to fit the stage (the area
// left of the docked panel) minus the canvas padding; the
// backing store gets extra resolution (up to 2×) only when the canvas is shown
// larger than W×H. Returns true when the backing store was reallocated.
function resize(): boolean {
  view.W = clampCanvasDim(P.canvasWidth);
  view.H = clampCanvasDim(P.canvasHeight);
  const pad = Math.max(0, P.canvasPadding) * 2;
  const fit = Math.max(0.01, Math.min((stage.clientWidth - pad) / view.W, (stage.clientHeight - pad) / view.H));
  canvas.style.width = `${Math.max(1, Math.floor(view.W * fit))}px`;
  canvas.style.height = `${Math.max(1, Math.floor(view.H * fit))}px`;
  const k = Math.min(2, Math.max(1, fit * (window.devicePixelRatio || 1)));
  p3d.resize(view.W, view.H, k, canvas.style.width, canvas.style.height);
  const bw = Math.round(view.W * k), bh = Math.round(view.H * k);
  if (canvas.width === bw && canvas.height === bh && k === view.dpr) return false;
  view.dpr = k;
  canvas.width = bw;
  canvas.height = bh;
  ctx.setTransform(k, 0, 0, k, 0, 0);
  return true;
}

function clear() {
  if (use3D()) ctx.clearRect(0, 0, view.W, view.H);
  else { ctx.fillStyle = '#000'; ctx.fillRect(0, 0, view.W, view.H); }
  lines.reset(sim);
  linesT = -1;
}

function build3D() {
  if (!sim || !use3D()) return;
  p3d.build(sim.shards, porcelain.el, porcelain.rect(P, view.W, view.H), { thickness: P.thickness, seed: P.seed });
}

// display-only size change (stage resized, padding edited); a reallocated
// backing store also needs a fresh 3D line texture
function refit() {
  if (!resize()) return;
  redrawToCurrent();
  build3D();
}

function regenerate({ replay }: { replay: boolean }) {
  resize(); // picks up a changed canvas size
  const base = simulate(P, view.W, view.H, porcelain.bounds(P, view.W, view.H));
  sim = { ...base, shards: porcelain.loaded ? buildShards(base, mulberry32(P.seed * 31 + 5)) : null };
  Object.assign(state.stats, {
    statCracks: sim.cracks.length,
    statSegments: sim.segs.length,
    statFrames: sim.duration,
    statShards: sim.shards?.releasable ?? 0,
  });
  clear();
  build3D();
  if (replay) { playT = 0; holdUntil = 0; }
  else { playT = endTime(); if (!porcelain.loaded) lines.drawUpTo(sim, playT); }
}

function replay() { regenerate({ replay: true }); }

function redrawToCurrent() {
  if (!sim) return;
  resetWidths(sim.cracks);
  if (porcelain.loaded) { if (use3D()) clear(); return; } // redrawn every frame anyway
  clear();
  lines.drawUpTo(sim, playT);
}

function drawPorcelainFrame(sim: Sim) {
  ctx.setTransform(view.dpr, 0, 0, view.dpr, 0, 0);
  const rect = porcelain.rect(P, view.W, view.H);
  if (!porcelain.ready || !porcelain.el || !rect) {
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, view.W, view.H);
    return;
  }
  renderPorcelain({ ctx, P, sim, source: porcelain.el, rect, width: view.W, height: view.H, t: playT, exits: exits(sim) });
}

function draw3DFrame(sim: Sim) {
  // lines grow on the (transparent) 2D canvas, uploaded only while they change
  const dirty = linesT < sim.duration && playT !== linesT;
  if (dirty) { lines.drawUpTo(sim, playT); linesT = playT; }
  p3d.update(playT, P, exits(sim));
  p3d.render(dirty);
}

let lastNow = 0;
function frame(now: number) {
  // sim time advances 60 sim-frames per real second at ×1, independent of display refresh rate
  const dt = lastNow ? Math.min(0.1, (now - lastNow) / 1000) : 0;
  lastNow = now;
  if (sim) {
    const end = endTime();
    if (playT < end) {
      playT = Math.min(end, playT + dt * 60 * P.playbackSpeed);
      state.stats.progress = (playT / end) * 100;
      if (!porcelain.loaded) lines.drawUpTo(sim, playT);
      if (playT >= end) holdUntil = now + P.holdSeconds * 1000;
    } else if (P.autoLoop && now > holdUntil) {
      setAndReplay({ seed: (P.seed + 1) % 100000 }, 'Auto loop');
    }
    p3d.setVisible(use3D());
    if (use3D()) draw3DFrame(sim);
    else if (porcelain.loaded) drawPorcelainFrame(sim);
  }
  requestAnimationFrame(frame);
}

// ---------------------------------------------------------------------------
// Actions
// ---------------------------------------------------------------------------

// Explicit actions (click, new seed, auto loop) always restart the animation,
// even when the change itself is small enough to follow `replayOnEdit`.
let replayNext = false;
function setAndReplay(patch: Partial<Params>, label: string) {
  replayNext = true;
  try { ui.set(patch, { label }); } finally { replayNext = false; }
}

function newSeed() {
  setAndReplay({ seed: Math.floor(Math.random() * 100000) }, 'New seed');
}

async function copyParams() {
  const text = JSON.stringify(P, null, 2);
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    const ta = document.createElement('textarea');
    ta.value = text;
    document.body.appendChild(ta);
    ta.select();
    document.execCommand('copy');
    ta.remove();
  }
  ui.notify('Params copied to clipboard', 'info');
}

const loadMedia = (p: Promise<void>) => p.catch((e: Error) => ui.notify(e.message, 'info'));
// clearing media falls back to the default dark gray plate
const resetMedia = () => loadMedia(porcelain.loadDefault(view.W, view.H));

const fileInput = Object.assign(document.createElement('input'), { type: 'file', accept: 'image/*,video/*', hidden: true });
fileInput.addEventListener('change', () => {
  loadMedia(porcelain.loadFile(fileInput.files?.[0]));
  fileInput.value = '';
});
document.body.appendChild(fileInput);

// ---------------------------------------------------------------------------
// Controls
// ---------------------------------------------------------------------------

let editTimer = 0;
let speedTimer = 0;

const { ui, tipInfo } = createControls($('pane'), P, state, {
  rebuild(keys: ParamKey[]) {
    clearTimeout(editTimer);
    // a preset, Reset all, Surprise or undoing one changes many params at once: show it from the start
    if (replayNext || keys.length > 1) { replay(); return; }
    editTimer = window.setTimeout(() => regenerate({ replay: P.replayOnEdit }), P.replayOnEdit ? 120 : 0);
  },
  redraw: redrawToCurrent,
  layout: refit,
  rebuild3D() { clear(); build3D(); },
  onPlaybackSpeed() {
    // finished already? replay so the new speed is visible right away
    if (sim && playT >= endTime()) {
      clearTimeout(speedTimer);
      speedTimer = window.setTimeout(replay, 250);
    }
  },
  replay,
  newSeed,
  surprise: () => ui.set(surpriseValues(P), { label: 'Surprise me' }),
  copyParams,
  pickMedia: () => fileInput.click(),
  clearMedia: resetMedia,
});

// ---------------------------------------------------------------------------
// Input + boot
// ---------------------------------------------------------------------------

// the whole stage takes clicks: a click in the padding snaps to the nearest canvas edge
stage.addEventListener('pointerdown', (e) => {
  if (e.button !== 0) return;
  const r = canvas.getBoundingClientRect();
  const at = (v: number) => +Math.min(1, Math.max(0, v)).toFixed(3);
  setAndReplay({ originX: at((e.clientX - r.left) / r.width), originY: at((e.clientY - r.top) / r.height) }, 'Move impact');
});

window.addEventListener('keydown', (e) => {
  if (isTyping(e.target) || (e.target as Element | null)?.closest?.('#pane')) return;
  if (e.code === 'Space') { e.preventDefault(); replay(); }
  if (e.key === 'r') newSeed();
});

const dropHint = $('drop');
let dragDepth = 0;
const setDropHint = (on: boolean) => (on ? (dropHint.dataset.on = '') : delete dropHint.dataset.on);
window.addEventListener('dragenter', (e) => { e.preventDefault(); dragDepth++; setDropHint(true); });
window.addEventListener('dragleave', () => { if (--dragDepth <= 0) { dragDepth = 0; setDropHint(false); } });
window.addEventListener('dragover', (e) => e.preventDefault());
window.addEventListener('drop', (e) => {
  e.preventDefault();
  dragDepth = 0;
  setDropHint(false);
  const file = e.dataTransfer?.files?.[0];
  if (file?.name.toLowerCase().endsWith('.json')) return; // a preset: tweakpane-plus loads it
  loadMedia(porcelain.loadFile(file));
});

// ⌘V / Ctrl+V: media loads like a drop, "Copy params" text is applied
window.addEventListener('paste', (e) => {
  const file = [...(e.clipboardData?.files ?? [])].find((f) => /^(image|video)\//.test(f.type));
  if (file) {
    e.preventDefault();
    loadMedia(porcelain.loadFile(file));
    return;
  }
  if (isTyping(e.target)) return; // text fields paste as usual
  const text = e.clipboardData?.getData('text/plain').trim() ?? '';
  if (!text.startsWith('{')) return;
  e.preventDefault();
  const params = parseParams(text);
  if (params) setAndReplay(params, 'Paste params');
  ui.notify(params ? 'Params pasted' : 'Clipboard is not valid params', 'info');
});

// the stage changes size with the window and when the panel is hidden (h):
// that only changes how the canvas is displayed, not the simulation
new ResizeObserver(refit).observe(stage);

// console access for quick experiments
Object.assign(window, {
  kintsugi: {
    P, DEFAULTS, PRESETS, replay,
    get state() { return { playT, duration: sim?.duration }; },
    preset: (name: string) => ui.presets.apply(name),
    loadMediaUrl: (url: string, type: string, name?: string) => loadMedia(porcelain.loadUrl(url, type, name)),
    clearMedia: resetMedia,
    tipInfo,
    ui,
    p3d,
    get shards() { return sim?.shards; },
    set: (vals: Partial<Params>) => ui.set(vals, { label: 'Console' }),
  },
});

resize();
resetMedia();
replay();
requestAnimationFrame(frame);
