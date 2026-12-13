import './style.css';
import { isTyping } from '@kty/tweakpane-plus';
import { clampCanvasDim, DEFAULTS, formatClock, FROZEN_DRIFT, initialParams, pasteNote, readParams, type ParamKey, type Params } from '@/core/params';
import { APP_DEFAULTS, PRESETS, surpriseValues } from '@/core/presets';
import { mulberry32 } from '@/core/random';
import { Porcelain } from '@/media';
import { LineRenderer } from '@/render/lines';
import { renderPorcelain, settleTime, shardExits, type ExitView } from '@/render/porcelain';
import { Porcelain3D } from '@/render/porcelain3d';
import { LacquerPainter } from '@/render/lacquer';
import { repairTimeline, seamGeometry, simTimeAt, type RepairTimeline } from '@/sim/repair';
import { resetWidths } from '@/render/width';
import { buildShards } from '@/sim/shards';
import { simulate } from '@/sim/simulate';
import type { Sim } from '@/sim/types';
import { bitrateFor, Cancelled, canStreamToDisk, downloadBlob, even, frameCount, hasWebCodecs, pickVideoFile, record, timestampSlug } from '@/lib/recorder';
import { copyText } from '@/ui/simPanel';
import { createControls, RECORD_TITLE, type ControlsState } from '@/ui/controls';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

// ---------------------------------------------------------------------------
// State
// ---------------------------------------------------------------------------

// The live params object. tweakpane-plus restores the saved session into it,
// saves it, and writes every change (sliders, undo, presets, ui.set) into it.
const P = initialParams(APP_DEFAULTS);

const stage = $('stage');
const canvas = $<HTMLCanvasElement>('c');
const ctx = canvas.getContext('2d')!;
const view = { W: 0, H: 0, dpr: 1 };
const lines = new LineRenderer(ctx, P);
const porcelain = new Porcelain(() => {
  if (recording) { editedWhileRecording = true; return; }
  state.media.file = porcelain.name || '—';
  replay();
});

// 3D porcelain: the 2D canvas becomes a transparent line layer, used as a texture
const p3d = new Porcelain3D(canvas);
// kintsugi mode's gold is a 3D surface: it always shows in the 3D view
const use3D = () => porcelain.loaded && (P.render3d || P.kintsugiMode);
const lacquer = new LacquerPainter();
let linesT = -1; // sim time the line layer was last drawn up to

let sim: Sim | null = null;
let playT = 0;
let holdUntil = 0;
/** kintsugi mode: seconds into the repair (the break in reverse, then the coats) */
let repairT = 0;

const state: ControlsState = {
  stats: { statCracks: 0, statSegments: 0, statFrames: 0, statShards: 0, progress: 0 },
  media: { file: '—' },
  record: { fps: 30, scale: 1, quality: 'High', info: '' },
  timing: { info: '' },
  playback: { paused: false },
};
/** the seek slider is held: the clock waits for it */
let scrubbing = false;

// Crack design mode: the finished pattern, pieces held together. A recording
// always plays the real replay.
const designing = () => P.designMode && !recording;
// the params the shards are posed with: drift frozen while designing
const RP = () => (designing() ? { ...P, ...FROZEN_DRIFT } : P);

// what the shard exit test sees: the canvas and, in 3D, the slabs
const exitView = (s: Sim): ExitView => ({
  W: view.W, H: view.H, duration: s.duration,
  slab: use3D() ? { thickness: P.thickness, seed: P.seed, tumble: RP().tumble } : null,
});
const exits = (s: Sim) => (s.shards ? shardExits(RP(), s.shards, exitView(s)) : new Float64Array());

// sim time at which everything stops moving: the last crack, or the last shard drifting off screen
const endTime = () => (!sim ? 0 : sim.shards && porcelain.loaded && !designing() ? settleTime(P, sim.shards, exitView(sim)) : sim.duration);

// Kintsugi mode: the break plays backwards from the moment every piece has
// flown off, and lacquer is laid on each seam once both its pieces are home.
const repairing = () => P.kintsugiMode && porcelain.loaded && !!sim?.shards;
function timeline(): RepairTimeline | null {
  if (!sim?.shards || !porcelain.loaded) return null;
  const forwardEnd = settleTime(P, sim.shards, exitView(sim));
  return repairTimeline(P, sim.shards, seamGeometry(sim, sim.shards), forwardEnd);
}

// ---------------------------------------------------------------------------
// Rendering
// ---------------------------------------------------------------------------

// W×H is the logical canvas (sim coordinates), set by the canvas params and
// independent of the window. The element is scaled to fit the stage (the area
// left of the docked panel) minus the canvas padding; the
// backing store gets extra resolution (up to 2×) only when the canvas is shown
// larger than W×H. Returns true when the backing store was reallocated.
// while recording, the backing store is the export size instead of the display size
let exportScale: number | null = null;

function resize(): boolean {
  view.W = clampCanvasDim(P.canvasWidth);
  view.H = clampCanvasDim(P.canvasHeight);
  const pad = Math.max(0, P.canvasPadding) * 2;
  const fit = Math.max(0.01, Math.min((stage.clientWidth - pad) / view.W, (stage.clientHeight - pad) / view.H));
  canvas.style.width = `${Math.max(1, Math.floor(view.W * fit))}px`;
  canvas.style.height = `${Math.max(1, Math.floor(view.H * fit))}px`;
  const k = exportScale ?? Math.min(2, Math.max(1, fit * (window.devicePixelRatio || 1)));
  p3d.resize(view.W, view.H, k, canvas.style.width, canvas.style.height);
  const bw = Math.round(view.W * k), bh = Math.round(view.H * k);
  if (canvas.width === bw && canvas.height === bh && k === view.dpr) return false;
  view.dpr = k;
  lacquer.resize(view.W, view.H);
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
  lacquer.invalidate();
}

function build3D() {
  if (!sim || !use3D()) return;
  p3d.build(sim.shards, porcelain.el, porcelain.rect(P, view.W, view.H), { thickness: P.thickness, seed: P.seed });
}

// display-only size change (stage resized, padding edited); a reallocated
// backing store also needs a fresh 3D line texture
function refit() {
  if (recording || !resize()) return;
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
  if (repairing()) {
    repairT = replay && !designing() ? 0 : timeline()!.end;
    holdUntil = 0;
    state.stats.progress = repairT > 0 ? 100 : 0;
    return;
  }
  if (replay && !designing()) { playT = 0; holdUntil = 0; }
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
  renderPorcelain({ ctx, P: RP(), sim, source: porcelain.el, rect, width: view.W, height: view.H, t: playT, exits: exits(sim) });
}

// kintsugi mode at repair second repairT: pieces flying home, lacquer on the seams
function drawRepairFrame(sim: Sim, tl: RepairTimeline) {
  playT = simTimeAt(tl, repairT);
  // the whole crack pattern, toned down: the lacquer covers it as it goes on
  const dirty = linesT !== sim.duration;
  if (dirty) { lines.drawUpTo(sim, sim.duration); linesT = sim.duration; }
  p3d.setLineOpacity(P.crackFade);
  const mapDirty = lacquer.paint(P, seamGeometry(sim, sim.shards!), tl, repairT, porcelain.rect(P, view.W, view.H), sim.shards!.faces);
  p3d.setLacquer(lacquer.canvas);
  p3d.updateLacquer(P, mapDirty);
  // lost pieces never come back: their holes fill with lacquer instead
  const shown = exits(sim);
  for (const id of tl.lost) shown[id] = -Infinity;
  p3d.update(playT, RP(), shown);
  p3d.render(dirty);
}

function draw3DFrame(sim: Sim) {
  p3d.setLacquer(null);
  p3d.setLineOpacity(1);
  // lines grow on the (transparent) 2D canvas, uploaded only while they change
  const dirty = linesT < sim.duration && playT !== linesT;
  if (dirty) { lines.drawUpTo(sim, playT); linesT = playT; }
  p3d.update(playT, RP(), exits(sim));
  p3d.render(dirty);
}

let lastNow = 0;
function frame(now: number) {
  if (recording) { lastNow = 0; requestAnimationFrame(frame); return; } // the recorder owns the canvas
  updateRecordInfo();
  // sim time advances 60 sim-frames per real second at ×1, independent of display refresh rate
  const dt = lastNow ? Math.min(0.1, (now - lastNow) / 1000) : 0;
  lastNow = now;
  const tl = repairing() ? timeline() : null;
  const held = state.playback.paused || scrubbing;
  if (sim && tl) {
    if (designing()) repairT = tl.end;
    // the hold is part of the set length: once it has played, the video is over
    if (repairT < tl.total) {
      if (!held) {
        repairT = Math.min(tl.total, repairT + dt);
        state.stats.progress = (repairT / tl.total) * 100;
        if (repairT >= tl.total) holdUntil = now;
      }
    } else if (P.autoLoop && !held && !designing() && now > holdUntil) {
      setAndReplay({ seed: (P.seed + 1) % 100000 }, 'Auto loop');
    }
    p3d.setVisible(true);
    drawRepairFrame(sim, tl);
  } else if (sim) {
    const end = endTime();
    if (playT < end) {
      if (!held) {
        playT = Math.min(end, playT + dt * 60 * P.playbackSpeed);
        state.stats.progress = (playT / end) * 100;
        if (!porcelain.loaded) lines.drawUpTo(sim, playT);
        if (playT >= end) holdUntil = now + P.holdSeconds * 1000;
      }
    } else if (P.autoLoop && !held && !designing() && now > holdUntil) {
      setAndReplay({ seed: (P.seed + 1) % 100000 }, 'Auto loop');
    }
    p3d.setVisible(use3D());
    if (use3D()) draw3DFrame(sim);
    else if (porcelain.loaded) drawPorcelainFrame(sim);
  }
  requestAnimationFrame(frame);
}

// ---------------------------------------------------------------------------
// Recording
// ---------------------------------------------------------------------------

// A recording is the replay rendered offline, frame by frame, at the canvas
// size × scale: the crack growth and shard drift at the current playback
// speed, then the hold. Display refresh and dropped frames don't matter.

const MAX_FRAMES = 18000; // 10 min at 30 fps: past this (or MAX_MEMORY_BYTES) the mp4 goes straight to disk
const MAX_MEMORY_BYTES = 1.5e9; // an mp4 assembled in memory bigger than this risks the tab
const SIM_FPS = 60; // sim frames per real second at playback ×1

let recording = false;
let cancelRecording = false;
let editedWhileRecording = false;
const recOverlay = $('rec');

function recordPlan() {
  const { fps, scale } = state.record;
  const speed = P.playbackSpeed > 0 ? P.playbackSpeed : 1;
  const tl = repairing() ? timeline() : null;
  const end = tl ? tl.end : endTime();
  // kintsugi mode: exactly the set length, its hold included
  const seconds = tl ? tl.total : end / (SIM_FPS * speed) + Math.max(0, P.holdSeconds);
  return {
    end, speed, seconds, fps, tl,
    frames: frameCount(seconds, fps),
    width: even(clampCanvasDim(P.canvasWidth) * scale),
    height: even(clampCanvasDim(P.canvasHeight) * scale),
  };
}

/** The timing read-out: when each part of the kintsugi video starts and ends. */
function timingInfo(tl: RepairTimeline | null): string {
  if (!P.kintsugiMode) return 'kintsugi mode is off';
  if (!tl) return 'waiting for the porcelain';
  const c = (s: number) => formatClock(Math.round(s));
  return [
    `pieces ${c(0)}–${c(tl.reassembled)}`,
    `gold to ${c(tl.end)}, ${tl.speed < 10 ? tl.speed.toFixed(1) : Math.round(tl.speed)} px/s`,
    `hold ${c(tl.end)}–${c(tl.total)}`,
  ].join('\n');
}

function updateRecordInfo() {
  state.timing.info = timingInfo(repairing() ? timeline() : null);
  const { seconds, frames, width, height } = recordPlan();
  const ext = hasWebCodecs ? 'mp4' : 'webm, real time';
  const bytes = (bitrateFor(width, height, state.record.fps, state.record.quality) * seconds) / 8;
  const disk = frames > MAX_FRAMES || bytes > MAX_MEMORY_BYTES;
  const size = bytes >= 1e9 ? `≈${(bytes / 1e9).toFixed(1)} GB` : `≈${Math.round(bytes / 1e6)} MB`;
  state.record.info = `${formatClock(seconds)} · ${frames} f · ${width}×${height} · ${ext} ${size}${disk ? (canStreamToDisk ? ' · straight to disk' : ' · too long here, use Chrome') : ''}`;
}

function setRecordProgress(fraction: number | null) {
  const pct = Math.round((fraction ?? 0) * 100);
  recordButton.title = fraction === null ? RECORD_TITLE : `■ Cancel  (${pct}%)`;
  recOverlay.textContent = fraction === null ? '' : `recording ${pct}% · esc to cancel`;
}

const seekVideo = (v: HTMLVideoElement, t: number) =>
  new Promise<void>((resolve) => {
    if (Math.abs(v.currentTime - t) < 1e-4 && v.readyState >= 2) { resolve(); return; }
    v.addEventListener('seeked', () => resolve(), { once: true });
    v.currentTime = t;
  });

async function startRecording() {
  if (recording) { cancelRecording = true; return; }
  if (!sim) return;
  const plan = recordPlan();
  if (plan.frames === 0) { ui.notify('Nothing to record', 'info'); return; }
  // long or big: written straight to a file as it renders, not built in memory
  const bytes = (bitrateFor(plan.width, plan.height, plan.fps, state.record.quality) * plan.seconds) / 8;
  const toDisk = plan.frames > MAX_FRAMES || bytes > MAX_MEMORY_BYTES;
  if (toDisk && !canStreamToDisk) {
    ui.notify('Too long to record in this browser: use Chrome or Edge, which can write it straight to disk', 'info');
    return;
  }
  const name = `kintsugi-${P.seed}-${timestampSlug()}`;
  // asked first, while the click still counts as the user's
  const file = toDisk ? await pickVideoFile(`${name}.mp4`) : undefined;
  if (file === null) return;
  if (!hasWebCodecs) ui.notify('No WebCodecs: recording WebM in real time', 'info');

  // the export canvas has the exact (even) output size; every frame is the
  // live canvas (2D, or the WebGL one in 3D) drawn into it
  const out = Object.assign(document.createElement('canvas'), { width: plan.width, height: plan.height });
  const outCtx = out.getContext('2d')!;
  const video = porcelain.el instanceof HTMLVideoElement ? porcelain.el : null;
  const videoDur = video && Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 0;

  recording = true;
  cancelRecording = false;
  editedWhileRecording = false;
  ui.pane.disabled = true;
  recOverlay.dataset.on = '';
  setRecordProgress(0);
  try {
    const { blob, ext } = await record({
      ...plan,
      quality: state.record.quality,
      file,
      getCanvas: () => out,
      begin() {
        video?.pause();
        exportScale = state.record.scale;
        resize();
        clear();
        build3D();
        p3d.setVisible(use3D());
        playT = 0;
        repairT = 0;
      },
      prepare: video && videoDur
        ? async (_i, t) => { await seekVideo(video, t % videoDur); p3d.refreshMedia(); }
        : undefined,
      render(_i, t) {
        const s = sim!;
        if (plan.tl) { repairT = Math.min(plan.tl.total, t); drawRepairFrame(s, plan.tl); }
        else {
          playT = Math.min(plan.end, t * SIM_FPS * plan.speed);
          if (use3D()) draw3DFrame(s);
          else if (porcelain.loaded) drawPorcelainFrame(s);
          else lines.drawUpTo(s, playT);
        }
        const src = use3D() ? p3d.renderer.domElement : canvas;
        outCtx.drawImage(src, 0, 0, out.width, out.height);
      },
      end() {
        exportScale = null;
        recording = false;
        resize();
      },
      onProgress: setRecordProgress,
      isCancelled: () => cancelRecording,
    });
    if (blob) {
      downloadBlob(blob, `${name}.${ext}`);
      ui.notify(`Saved .${ext} (${(blob.size / 1e6).toFixed(1)} MB)`, 'info');
    } else ui.notify('Saved to the file you picked', 'info');
  } catch (e) {
    if (e instanceof Cancelled) ui.notify('Recording cancelled', 'info');
    else { console.error(e); ui.notify(`Recording failed: ${(e as Error).message}`, 'info'); }
  } finally {
    recording = false;
    ui.pane.disabled = false;
    delete recOverlay.dataset.on;
    setRecordProgress(null);
    video?.play().catch(() => {});
    // back to the live view: replay, picking up anything edited (undo, keys) meanwhile
    if (editedWhileRecording) regenerate({ replay: true });
    else { clear(); build3D(); playT = 0; repairT = 0; holdUntil = 0; }
  }
}

// edits that arrive mid-recording (⌘Z, a key) are applied once it's done
function unlessRecording<A extends unknown[]>(fn: (...a: A) => void) {
  return (...a: A) => { if (recording) { editedWhileRecording = true; return; } fn(...a); };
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
  await copyText(JSON.stringify(P, null, 2));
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

const { ui, tipInfo, recordButton } = createControls($('pane'), P, state, {
  rebuild: unlessRecording((keys: ParamKey[]) => {
    clearTimeout(editTimer);
    // a preset, Reset all, Surprise or undoing one changes many params at once: show it from the start
    if (replayNext || keys.length > 1) { replay(); return; }
    editTimer = window.setTimeout(() => regenerate({ replay: P.replayOnEdit }), P.replayOnEdit ? 120 : 0);
  }),
  redraw: unlessRecording(redrawToCurrent),
  layout: refit,
  rebuild3D: unlessRecording(() => { clear(); build3D(); }),
  seek: unlessRecording((fraction: number, dragging: boolean) => {
    scrubbing = dragging;
    if (!sim || designing()) return; // design mode always shows the finished pattern
    const f = Math.min(1, Math.max(0, fraction));
    const now = performance.now();
    const tl = repairing() ? timeline() : null;
    if (tl) {
      repairT = f * tl.total;
      if (repairT >= tl.total) holdUntil = now;
    } else {
      const end = endTime(), back = f * end < playT;
      playT = f * end;
      if (playT >= end) holdUntil = now + P.holdSeconds * 1000;
      // the line layer only draws forwards: going back, it starts over
      if (back) redrawToCurrent();
      else if (!porcelain.loaded) lines.drawUpTo(sim, playT);
    }
    state.stats.progress = f * 100;
  }),
  onPlaybackSpeed() {
    if (recording) return;
    // finished already? replay so the new speed is visible right away
    if (sim && playT >= endTime()) {
      clearTimeout(speedTimer);
      speedTimer = window.setTimeout(replay, 250);
    }
  },
  kintsugiMode: unlessRecording(() => {
    clearTimeout(editTimer);
    // the 3D view may have just been switched on for the gold: rebuild it
    regenerate({ replay: true });
  }),
  // the lacquer's timing or look changed: repaint it, the repair clock runs on
  kintsugiLook: () => lacquer.invalidate(),
  // preview ↔ final: a different video, from its start
  take: unlessRecording(() => { if (repairing()) replay(); }),
  designMode: unlessRecording(() => {
    clearTimeout(editTimer);
    // on: jump to the finished pattern; off: play it out from the hit
    regenerate({ replay: !P.designMode });
    state.stats.progress = P.designMode ? 100 : 0;
  }),
  replay,
  newSeed,
  surprise: () => ui.set(surpriseValues(P), { label: 'Surprise me' }),
  copyParams,
  pickMedia: () => fileInput.click(),
  clearMedia: resetMedia,
  record: startRecording,
  recordSettings: updateRecordInfo,
});

// ---------------------------------------------------------------------------
// Input + boot
// ---------------------------------------------------------------------------

// the whole stage takes clicks: a click in the padding snaps to the nearest canvas edge
stage.addEventListener('pointerdown', (e) => {
  if (e.button !== 0 || recording) return;
  const r = canvas.getBoundingClientRect();
  const at = (v: number) => +Math.min(1, Math.max(0, v)).toFixed(3);
  setAndReplay({ originX: at((e.clientX - r.left) / r.width), originY: at((e.clientY - r.top) / r.height) }, 'Move impact');
});

window.addEventListener('keydown', (e) => {
  if (recording) {
    if (e.key === 'Escape') cancelRecording = true;
    return;
  }
  if (isTyping(e.target) || (e.target as Element | null)?.closest?.('#pane')) return;
  if (e.code === 'Space') { e.preventDefault(); replay(); }
  if (e.key === 'r') newSeed();
  if (e.key === 'v') startRecording();
  if (e.key === 'd') ui.set({ designMode: !P.designMode }, { label: 'Design mode' });
  if (e.key === 'p') state.playback.paused = !state.playback.paused;
  if (e.key === 'k') ui.set({ kintsugiMode: !P.kintsugiMode }, { label: 'Kintsugi mode' });
});

const dropHint = $('drop');
let dragDepth = 0;
const setDropHint = (on: boolean) => (on ? (dropHint.dataset.on = '') : delete dropHint.dataset.on);
window.addEventListener('dragenter', (e) => { e.preventDefault(); dragDepth++; setDropHint(true); });
window.addEventListener('dragleave', () => { if (--dragDepth <= 0) { dragDepth = 0; setDropHint(false); } });
window.addEventListener('dragover', (e) => e.preventDefault());
window.addEventListener('drop', (e) => {
  e.preventDefault();
  if (recording) { dragDepth = 0; setDropHint(false); return; }
  dragDepth = 0;
  setDropHint(false);
  const file = e.dataTransfer?.files?.[0];
  if (file?.name.toLowerCase().endsWith('.json')) return; // a preset: tweakpane-plus loads it
  loadMedia(porcelain.loadFile(file));
});

// ⌘V / Ctrl+V: media loads like a drop, "Copy params" text is applied
window.addEventListener('paste', (e) => {
  if (recording) return;
  const file = [...(e.clipboardData?.files ?? [])].find((f) => /^(image|video)\//.test(f.type));
  if (file) {
    e.preventDefault();
    loadMedia(porcelain.loadFile(file));
    return;
  }
  if (isTyping(e.target)) return; // text fields paste as usual
  const text = e.clipboardData?.getData('text/plain').trim() ?? '';
  if (!text.includes('{')) return;
  e.preventDefault();
  const read = readParams(text);
  if (read) setAndReplay(read.params, 'Paste params');
  ui.notify(pasteNote(read), 'info');
});

// A phone has no "h" key: the panel button hides or brings back the panel by
// touch. Its label follows the panel, however it was hidden.
const pane = $('pane');
const panelToggle = $<HTMLButtonElement>('panel-toggle');
const syncToggle = () => { panelToggle.textContent = pane.classList.contains('hidden') ? 'Show panel' : 'Hide panel'; };
panelToggle.addEventListener('pointerdown', (e) => e.stopPropagation()); // not a new impact point
panelToggle.addEventListener('click', () => pane.classList.toggle('hidden'));
new MutationObserver(syncToggle).observe(pane, { attributes: true, attributeFilter: ['class'] });
syncToggle();

// the stage changes size with the window and when the panel is hidden (h):
// that only changes how the canvas is displayed, not the simulation
new ResizeObserver(refit).observe(stage);

// console access for quick experiments
Object.assign(window, {
  kintsugi: {
    P, DEFAULTS, PRESETS, replay,
    get state() { return { playT, repairT, duration: sim?.duration, repairEnd: timeline()?.end }; },
    /** kintsugi mode: jump to a second of the repair */
    seekRepair: (seconds: number) => { repairT = Math.max(0, seconds); lacquer.invalidate(); },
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
