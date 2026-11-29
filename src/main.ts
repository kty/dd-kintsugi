import './style.css';
import {
  assignParams, DEFAULTS, DRIFT_KEYS, LOOK_KEYS, loadParams, PLAYBACK_KEYS, presetValues, saveParams,
  type ParamKey, type Params,
} from '@/core/params';
import { PRESETS, surpriseValues } from '@/core/presets';
import { mulberry32 } from '@/core/random';
import { Porcelain } from '@/media';
import { LineRenderer } from '@/render/lines';
import { renderPorcelain } from '@/render/porcelain';
import { resetWidths } from '@/render/width';
import { buildShards } from '@/sim/shards';
import { simulate } from '@/sim/simulate';
import type { Sim } from '@/sim/types';
import { createControls, type ControlsState } from '@/ui/controls';
import { toast } from '@/ui/toast';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

// ---------------------------------------------------------------------------
// State
// ---------------------------------------------------------------------------

const P = loadParams();
const save = () => saveParams(P);

const canvas = $<HTMLCanvasElement>('c');
const ctx = canvas.getContext('2d')!;
const view = { W: 0, H: 0, dpr: 1 };
const lines = new LineRenderer(ctx, P);
const porcelain = new Porcelain(() => {
  state.media.name = porcelain.name || '—';
  replay();
});

let sim: Sim | null = null;
let playT = 0;
let holdUntil = 0;

const state: ControlsState = {
  stats: { statCracks: 0, statSegments: 0, statFrames: 0, statShards: 0, progress: 0 },
  media: { name: '—' },
  preset: { preset: 'Default' },
};

// sim time at which everything stops moving
const endTime = () => (sim ? sim.duration + (sim.shards?.releasable ? P.driftTime : 0) : 0);

// ---------------------------------------------------------------------------
// Rendering
// ---------------------------------------------------------------------------

function resize() {
  view.dpr = Math.min(2, window.devicePixelRatio || 1);
  view.W = window.innerWidth;
  view.H = window.innerHeight;
  canvas.width = Math.round(view.W * view.dpr);
  canvas.height = Math.round(view.H * view.dpr);
  ctx.setTransform(view.dpr, 0, 0, view.dpr, 0, 0);
}

function clear() {
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, view.W, view.H);
  lines.reset(sim);
}

function regenerate({ replay }: { replay: boolean }) {
  const base = simulate(P, view.W, view.H, porcelain.bounds(P, view.W, view.H));
  sim = { ...base, shards: porcelain.loaded ? buildShards(base, mulberry32(P.seed * 31 + 5)) : null };
  Object.assign(state.stats, {
    statCracks: sim.cracks.length,
    statSegments: sim.segs.length,
    statFrames: sim.duration,
    statShards: sim.shards?.releasable ?? 0,
  });
  clear();
  if (replay) { playT = 0; holdUntil = 0; }
  else { playT = endTime(); if (!porcelain.loaded) lines.drawUpTo(sim, playT); }
}

function replay() { regenerate({ replay: true }); }

function redrawToCurrent() {
  if (!sim) return;
  resetWidths(sim.cracks);
  if (porcelain.loaded) return; // redrawn every frame anyway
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
  renderPorcelain({ ctx, P, sim, source: porcelain.el, rect, width: view.W, height: view.H, t: playT });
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
      P.seed = (P.seed + 1) % 100000;
      controls.refresh();
      save();
      replay();
    }
    if (porcelain.loaded && sim) drawPorcelainFrame(sim);
  }
  requestAnimationFrame(frame);
}

// ---------------------------------------------------------------------------
// Actions
// ---------------------------------------------------------------------------

function applyValues(vals: Partial<Params>) {
  assignParams(P, vals);
  controls.refresh();
  save();
  replay();
}

function applyPreset(name: string) {
  state.preset.preset = name;
  applyValues(presetValues(P, PRESETS[name] ?? {}));
}

function newSeed() {
  P.seed = Math.floor(Math.random() * 100000);
  controls.refresh();
  save();
  replay();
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
  toast('Params copied to clipboard');
}

const loadMedia = (p: Promise<void>) => p.catch((e: Error) => toast(e.message));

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

const controls = createControls($('pane'), P, state, {
  onParamChange(key: ParamKey) {
    save();
    if (PLAYBACK_KEYS.has(key) || DRIFT_KEYS.has(key)) return;
    if (LOOK_KEYS.has(key)) { redrawToCurrent(); return; }
    clearTimeout(editTimer);
    editTimer = window.setTimeout(() => regenerate({ replay: P.replayOnEdit }), P.replayOnEdit ? 120 : 0);
  },
  onPreset: applyPreset,
  onPlaybackSpeed() {
    save();
    // finished already? replay so the new speed is visible right away
    if (sim && playT >= endTime()) {
      clearTimeout(speedTimer);
      speedTimer = window.setTimeout(replay, 250);
    }
  },
  replay,
  newSeed,
  surprise: () => applyValues(surpriseValues(P)),
  copyParams,
  reset() {
    state.preset.preset = 'Default';
    applyValues({ ...DEFAULTS });
  },
  pickMedia: () => fileInput.click(),
  clearMedia: () => porcelain.clear(),
});

// ---------------------------------------------------------------------------
// Input + boot
// ---------------------------------------------------------------------------

canvas.addEventListener('pointerdown', (e) => {
  P.originX = +(e.clientX / view.W).toFixed(3);
  P.originY = +(e.clientY / view.H).toFixed(3);
  controls.refresh();
  save();
  replay();
});

window.addEventListener('keydown', (e) => {
  if ((e.target as Element | null)?.closest?.('#pane')) return;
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
  loadMedia(porcelain.loadFile(e.dataTransfer?.files?.[0]));
});

let resizeTimer = 0;
window.addEventListener('resize', () => {
  clearTimeout(resizeTimer);
  resizeTimer = window.setTimeout(() => { resize(); regenerate({ replay: false }); }, 150);
});

// console access for quick experiments
Object.assign(window, {
  kintsugi: {
    P, DEFAULTS, PRESETS, replay,
    get state() { return { playT, duration: sim?.duration }; },
    preset: applyPreset,
    loadMediaUrl: (url: string, type: string, name?: string) => loadMedia(porcelain.loadUrl(url, type, name)),
    clearMedia: () => porcelain.clear(),
    tipInfo: controls.tipInfo,
    get shards() { return sim?.shards; },
    set: (vals: Partial<Params>) => applyValues({ ...P, ...vals }),
  },
});

resize();
replay();
requestAnimationFrame(frame);
