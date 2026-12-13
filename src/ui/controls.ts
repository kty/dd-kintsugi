// Control panel, built on tweakpane-plus: undo/redo, auto-save, presets and
// per-row ↺ come from the kit. This module owns no app state: it binds to the
// params object and reports rebuild work and button presses through handlers.

import { createPane, type KeysConfig } from '@kty/tweakpane-plus';
import { PARAM_BOUNDS } from '@/core/bounds';
import { CANVAS_KEYS, DEFAULTS, DRIFT_KEYS, KINTSUGI_KEYS, LACQUER_SURFACE_KEYS, LOOK_KEYS, PANE_ID, PLAYBACK_KEYS, SCENE_3D_KEYS, type ParamKey, type Params } from '@/core/params';
import type { Quality } from '@/lib/recorder';
import { addDriftMotion, addDriftTurn, addKintsugiFolder, addLookFolder, addModes, addShapeFolders, addThickness, presetRecipes } from './simPanel';
import { APP_DEFAULTS } from '@/core/presets';
import { attachTips } from './tips';

// Readouts live outside the params object: everything in params is saved,
// preset-able and undoable.
export interface Stats {
  statCracks: number;
  statSegments: number;
  statFrames: number;
  statShards: number;
  progress: number;
}

/** Video export settings: a viewing choice, so not saved, preset or undoable. */
export interface RecordSettings {
  fps: number;
  scale: number;
  quality: Quality;
  /** readout: length · frames · size */
  info: string;
}

export interface ControlsState {
  stats: Stats;
  media: { file: string };
  record: RecordSettings;
  /** kintsugi mode's timing, spelled out: when each part starts and ends */
  timing: { info: string };
  /** the clock stands still (p): the seek slider still moves it */
  playback: { paused: boolean };
}

export interface ControlsHandlers {
  /** Shape changed: re-simulate. `keys` are the params that changed in this batch. */
  rebuild(keys: ParamKey[]): void;
  /** Only the line look changed: redraw what is already simulated. */
  redraw(): void;
  /** Only how the canvas sits on screen changed (padding): refit it. */
  layout(): void;
  /** 3D on/off or slab geometry changed: rebuild the 3D scene. */
  rebuild3D(): void;
  onPlaybackSpeed(): void;
  /** jump to `fraction` (0..1) of the animation; `dragging` while the slider is held */
  seek(fraction: number, dragging: boolean): void;
  replay(): void;
  newSeed(): void;
  surprise(): void;
  copyParams(): void;
  pickMedia(): void;
  clearMedia(): void;
  /** crack design mode turned on or off */
  designMode(): void;
  /** kintsugi mode turned on or off */
  kintsugiMode(): void;
  /** the lacquer's timing or look changed */
  kintsugiLook(): void;
  /** preview ↔ final length */
  take(): void;
  /** start a recording, or cancel the one running */
  record(): void;
  /** a record setting changed: refresh the readout */
  recordSettings(): void;
}

// log-scale slider: ×1/1024 (painful slow-mo) … ×8
const fmtSpeed = (v: number) => {
  const x = Math.pow(2, v);
  return x >= 1 ? `×${+x.toFixed(2)}` : `×1/${+(1 / x).toFixed(1)}`;
};
const int = (v: number) => v.toFixed(0);
export const RECORD_TITLE = '⏺ Record replay  (v)';

export function createControls(container: HTMLElement, P: Params, state: ControlsState, h: ControlsHandlers) {
  // Effects are declared once per param and run for every source of change:
  // a slider, ⌘Z, ↺, a preset, Reset all, or ui.set from the canvas.
  const rebuild = (_: Params, keys: ParamKey[]) => h.rebuild(keys);
  const redraw = () => h.redraw();
  // set once the Canvas folder exists; effects can run before that (session restore)
  let orientation: { refresh(): void } | null = null;
  const canvasView = { orientation: 'landscape' as 'landscape' | 'portrait' };
  const isPortrait = () => P.canvasHeight > P.canvasWidth;
  const syncOrientation = () => {
    const v = isPortrait() ? 'portrait' : 'landscape';
    if (v === canvasView.orientation) return;
    canvasView.orientation = v;
    orientation?.refresh();
  };
  syncOrientation();
  const keys: KeysConfig<Params> = {};
  for (const k of Object.keys(DEFAULTS) as ParamKey[]) {
    if (PLAYBACK_KEYS.has(k)) keys[k] = { presets: false }; // playback is a viewing choice, not part of a look
    // output size is not part of a look either; re-simulating picks up the new size
    else if (k === 'canvasPadding') keys[k] = { presets: false, effect: () => h.layout() };
    else if (CANVAS_KEYS.has(k)) keys[k] = { presets: false, effect: (p, ks) => { syncOrientation(); rebuild(p, ks); }, covers: [redraw] };
    else if (DRIFT_KEYS.has(k)) keys[k] = {}; // read every frame, nothing to rebuild
    else if (SCENE_3D_KEYS.has(k)) keys[k] = { effect: () => h.rebuild3D() };
    else if (LOOK_KEYS.has(k)) keys[k] = { effect: redraw };
    else if (LACQUER_SURFACE_KEYS.has(k)) keys[k] = {}; // the gold's shading: read every frame
    else if (KINTSUGI_KEYS.has(k)) keys[k] = { effect: () => h.kintsugiLook() };
    else keys[k] = { effect: rebuild, covers: [redraw] };
  }
  keys.designMode = { presets: false, effect: () => h.designMode() };
  keys.kintsugiMode = { presets: false, effect: () => h.kintsugiMode() };
  keys.take = { presets: false, effect: () => h.take() };
  keys.playbackSpeed = { presets: false, effect: () => { syncSlowmo(); h.onPlaybackSpeed(); } };

  const ui = createPane({
    id: PANE_ID,
    container,
    title: 'Kintsugi crack sim',
    keyboard: { hideMode: 'class', hideClass: 'hidden' }, // h collapses the docked sidebar
    params: P,
    defaults: APP_DEFAULTS,
    keys,
    presets: presetRecipes(),
    appendPanels: false,
  });
  const { pane } = ui;

  addModes(pane, P, { keys: true });

  const fPresets = pane.addFolder({ title: 'Presets', expanded: false });
  ui.addPresets(fPresets);

  const fCanvas = pane.addFolder({ title: 'Canvas', expanded: false });
  fCanvas.addBinding(P, 'canvasWidth', { ...PARAM_BOUNDS.canvasWidth, label: 'width px' });
  fCanvas.addBinding(P, 'canvasHeight', { ...PARAM_BOUNDS.canvasHeight, label: 'height px' });
  fCanvas.addBinding(P, 'canvasPadding', { ...PARAM_BOUNDS.canvasPadding, label: 'padding px' });
  // Orientation is derived from width/height; switching it swaps them (one undo entry).
  syncOrientation(); // the restored session may differ from the defaults
  const orientationBinding = fCanvas.addBinding(canvasView, 'orientation', {
    label: 'orientation',
    options: { landscape: 'landscape', portrait: 'portrait' },
  });
  orientationBinding.on('change', (ev) => {
    if ((ev.value === 'portrait') === isPortrait()) return;
    ui.set({ canvasWidth: P.canvasHeight, canvasHeight: P.canvasWidth }, { label: 'Orientation' });
  });
  orientation = orientationBinding;

  const actions = pane.addFolder({ title: 'Actions', expanded: false });
  actions.addButton({ title: '▶ Replay  (space)' }).on('click', h.replay);
  actions.addButton({ title: '🎲 New seed  (r)' }).on('click', h.newSeed);
  actions.addButton({ title: '✨ Surprise me' }).on('click', h.surprise);
  actions.addButton({ title: '📋 Copy params' }).on('click', h.copyParams);
  ui.addActions(actions);

  addShapeFolders(pane, P);

  addLookFolder(pane, P);
  addKintsugiFolder(pane, P, state.timing, (patch, label) => ui.set(patch, { label }));

  const fPorc = pane.addFolder({ title: 'Porcelain & shards', expanded: false });
  fPorc.addBinding(state.media, 'file', { readonly: true, label: 'media' });
  fPorc.addButton({ title: '🖼 Load image / video…  (or drop)' }).on('click', h.pickMedia);
  fPorc.addButton({ title: '✕ Reset to default' }).on('click', h.clearMedia);
  fPorc.addBinding(P, 'mediaFit', { label: 'fit', options: { contain: 'contain', cover: 'cover' } });
  fPorc.addBinding(P, 'mediaScale', { ...PARAM_BOUNDS.mediaScale, label: 'scale' });
  addDriftMotion(fPorc, P);
  fPorc.addBinding(P, 'render3d', { label: '3D shards' });
  addThickness(fPorc, P);
  addDriftTurn(fPorc, P);

  // Playback speed is shown on a log slider, so the widget binds to a proxy
  // outside params and writes `playbackSpeed` through the pipeline. One drag is
  // one undo entry.
  const playback = { slowmo: Math.log2(P.playbackSpeed) };
  let speedDrag: { end(): void } | null = null;
  const fPlay = pane.addFolder({ title: 'Playback', expanded: false });
  const slowmo = fPlay.addBinding(playback, 'slowmo', { min: -10, max: 3, step: 0.1, label: 'speed', format: fmtSpeed });
  slowmo.on('change', (ev) => {
    speedDrag ??= ui.transaction('speed');
    ui.set({ playbackSpeed: +Math.pow(2, ev.value).toPrecision(4) });
    if (ev.last) { speedDrag.end(); speedDrag = null; }
  });
  // Follows playbackSpeed when it changes some other way (undo, Reset all, a saved session).
  function syncSlowmo() {
    const v = Math.log2(P.playbackSpeed);
    if (Math.abs(v - playback.slowmo) < 0.01) return;
    playback.slowmo = v;
    slowmo.refresh();
  }
  // Seek: the slider shows how far the animation is and, dragged, scrubs it.
  // It follows the clock from a timer, never while it is held.
  const seek = fPlay.addBinding(state.stats, 'progress', { min: 0, max: 100, step: 0.01, label: 'seek %', format: (v: number) => v.toFixed(2) });
  const pause = fPlay.addBinding(state.playback, 'paused', { label: 'pause (p)' });
  let seeking = false, syncing = false;
  seek.on('change', (ev) => {
    if (syncing) return;
    seeking = !ev.last;
    h.seek(ev.value / 100, seeking);
  });
  window.setInterval(() => {
    if (seeking) return;
    syncing = true;
    try { seek.refresh(); pause.refresh(); } finally { syncing = false; }
  }, 100);
  fPlay.addBinding(P, 'replayOnEdit', { label: 'replay on edit' });
  fPlay.addBinding(P, 'autoLoop', { label: 'auto loop seeds' });
  fPlay.addBinding(P, 'holdSeconds', { ...PARAM_BOUNDS.holdSeconds, label: 'hold (s)' });

  const fRec = pane.addFolder({ title: 'Record video', expanded: false });
  fRec.addBinding(state.record, 'fps', { options: { '24': 24, '30': 30, '60': 60 } }).on('change', h.recordSettings);
  fRec.addBinding(state.record, 'scale', { label: 'size', options: { '×0.5': 0.5, '×1 (canvas px)': 1, '×2': 2 } }).on('change', h.recordSettings);
  fRec.addBinding(state.record, 'quality', { options: { Standard: 'Standard', High: 'High', Max: 'Max' } }).on('change', h.recordSettings);
  fRec.addBinding(state.record, 'info', { readonly: true, label: 'output', interval: 250 });
  const recordButton = fRec.addButton({ title: RECORD_TITLE });
  recordButton.on('click', h.record);

  const fStats = pane.addFolder({ title: 'Stats', expanded: false });
  fStats.addBinding(state.stats, 'statCracks', { readonly: true, label: 'cracks', format: int });
  fStats.addBinding(state.stats, 'statSegments', { readonly: true, label: 'segments', format: int });
  fStats.addBinding(state.stats, 'statFrames', { readonly: true, label: 'sim frames', format: int });
  fStats.addBinding(state.stats, 'statShards', { readonly: true, label: 'shards', format: int });

  const tipInfo = attachTips(pane, container);

  return { ui, tipInfo, recordButton };
}

export type Controls = ReturnType<typeof createControls>;
