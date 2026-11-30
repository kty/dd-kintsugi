// Control panel, built on tweakpane-plus: undo/redo, auto-save, presets and
// per-row ↺ come from the kit. This module owns no app state: it binds to the
// params object and reports rebuild work and button presses through handlers.

import { createPane, type KeysConfig } from '@kty/tweakpane-plus';
import { CANVAS_KEYS, CANVAS_MAX, CANVAS_MIN, DEFAULTS, DRIFT_KEYS, LOOK_KEYS, PANE_ID, PLAYBACK_KEYS, presetPatch, SCENE_3D_KEYS, type ParamKey, type Params } from '@/core/params';
import { PRESETS } from '@/core/presets';
import type { Quality } from '@/lib/recorder';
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
  replay(): void;
  newSeed(): void;
  surprise(): void;
  copyParams(): void;
  pickMedia(): void;
  clearMedia(): void;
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
    else keys[k] = { effect: rebuild, covers: [redraw] };
  }
  keys.playbackSpeed = { presets: false, effect: () => { syncSlowmo(); h.onPlaybackSpeed(); } };

  const ui = createPane({
    id: PANE_ID,
    container,
    title: 'Kintsugi crack sim',
    keyboard: { hideMode: 'class', hideClass: 'hidden' }, // h collapses the docked sidebar
    params: P,
    defaults: DEFAULTS,
    keys,
    presets: Object.fromEntries(Object.entries(PRESETS).map(([name, p]) => [name, presetPatch(p)])),
    appendPanels: false,
  });
  const { pane } = ui;

  const fPresets = pane.addFolder({ title: 'Presets', expanded: false });
  ui.addPresets(fPresets);

  const fCanvas = pane.addFolder({ title: 'Canvas', expanded: false });
  fCanvas.addBinding(P, 'canvasWidth', { min: CANVAS_MIN, max: CANVAS_MAX, step: 1, label: 'width px' });
  fCanvas.addBinding(P, 'canvasHeight', { min: CANVAS_MIN, max: CANVAS_MAX, step: 1, label: 'height px' });
  fCanvas.addBinding(P, 'canvasPadding', { min: 0, max: 200, step: 1, label: 'padding px' });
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

  const fShape = pane.addFolder({ title: 'Impact', expanded: false });
  fShape.addBinding(P, 'seed', { min: 0, max: 99999, step: 1 });
  fShape.addBinding(P, 'originX', { min: 0, max: 1, step: 0.01, label: 'origin x' });
  fShape.addBinding(P, 'originY', { min: 0, max: 1, step: 0.01, label: 'origin y' });
  fShape.addBinding(P, 'cracks', { min: 1, max: 24, step: 1, label: 'primary cracks' });
  fShape.addBinding(P, 'spread', { min: 0, max: 360, step: 1, label: 'fan spread°' });
  fShape.addBinding(P, 'direction', { min: -180, max: 180, step: 1, label: 'fan direction°' });
  fShape.addBinding(P, 'angleJitter', { min: 0, max: 90, step: 1, label: 'angle jitter°' });

  const fGrowth = pane.addFolder({ title: 'Growth', expanded: false });
  fGrowth.addBinding(P, 'maxLength', { min: 50, max: 4000, step: 10, label: 'length' });
  fGrowth.addBinding(P, 'lengthFalloff', { min: 0.1, max: 1.2, step: 0.01, label: 'length falloff' });
  fGrowth.addBinding(P, 'speed', { min: 0.5, max: 40, step: 0.5 });
  fGrowth.addBinding(P, 'speedFalloff', { min: 0.3, max: 1.2, step: 0.01, label: 'speed falloff' });
  fGrowth.addBinding(P, 'maxDepth', { min: 0, max: 12, step: 1, label: 'max depth' });
  fGrowth.addBinding(P, 'maxCracks', { min: 1, max: 2000, step: 1, label: 'max cracks' });

  const fBranch = pane.addFolder({ title: 'Branching', expanded: false });
  fBranch.addBinding(P, 'branchChance', { min: 0, max: 6, step: 0.05, label: 'amount /100px' });
  fBranch.addBinding(P, 'branchAngle', { min: 0, max: 120, step: 1, label: 'angle°' });
  fBranch.addBinding(P, 'branchAngleJitter', { min: 0, max: 60, step: 1, label: 'angle jitter°' });
  fBranch.addBinding(P, 'forkSymmetry', { min: 0, max: 1, step: 0.01, label: 'Y-fork ratio' });
  fBranch.addBinding(P, 'minBranchSpacing', { min: 0, max: 300, step: 1, label: 'min spacing' });
  fBranch.addBinding(P, 'stopOnHit', { label: 'stop at cracks' });

  const fPath = pane.addFolder({ title: 'Line character', expanded: false });
  fPath.addBinding(P, 'stepSize', { min: 1, max: 30, step: 0.5, label: 'step (angularity)' });
  fPath.addBinding(P, 'wander', { min: 0, max: 90, step: 1, label: 'meander°' });
  fPath.addBinding(P, 'wanderWavelength', { min: 20, max: 1500, step: 5, label: 'meander scale' });
  fPath.addBinding(P, 'jitter', { min: 0, max: 60, step: 0.5, label: 'roughness°' });
  fPath.addBinding(P, 'curl', { min: -60, max: 60, step: 0.5, label: 'bend°/100px' });
  fPath.addBinding(P, 'curlVariance', { min: 0, max: 60, step: 0.5, label: 'bend variance' });
  fPath.addBinding(P, 'radialPull', { min: 0, max: 1, step: 0.01, label: 'radial pull' });

  const fLook = pane.addFolder({ title: 'Look', expanded: false });
  fLook.addBinding(P, 'showLines', { label: 'show lines' });
  fLook.addBinding(P, 'lineColor', { label: 'line color' });
  fLook.addBinding(P, 'lineWidth', { min: 0.25, max: 16, step: 0.05, label: 'width' });
  fLook.addBinding(P, 'widthFalloff', { min: 0.1, max: 1.2, step: 0.01, label: 'width falloff' });
  fLook.addBinding(P, 'taper', { min: 0, max: 1, step: 0.01 });
  fLook.addBinding(P, 'widthNoise', { min: 0, max: 1, step: 0.01, label: 'lumpiness' });
  fLook.addBinding(P, 'minWidth', { min: 0.1, max: 4, step: 0.05, label: 'min width' });
  fLook.addBinding(P, 'junctionBlob', { min: 0, max: 6, step: 0.05, label: 'junction pool' });

  const fPorc = pane.addFolder({ title: 'Porcelain & shards', expanded: false });
  fPorc.addBinding(state.media, 'file', { readonly: true, label: 'media' });
  fPorc.addButton({ title: '🖼 Load image / video…  (or drop)' }).on('click', h.pickMedia);
  fPorc.addButton({ title: '✕ Reset to default' }).on('click', h.clearMedia);
  fPorc.addBinding(P, 'mediaFit', { label: 'fit', options: { contain: 'contain', cover: 'cover' } });
  fPorc.addBinding(P, 'mediaScale', { min: 0.2, max: 1.5, step: 0.01, label: 'scale' });
  fPorc.addBinding(P, 'driftSpeed', { min: 0, max: 2, step: 0.005, label: 'drift speed' });
  fPorc.addBinding(P, 'driftSpread', { min: 0, max: 180, step: 1, label: 'drift spread°' });
  fPorc.addBinding(P, 'gravity', { min: 0, max: 0.2, step: 0.001, label: 'gravity' });
  fPorc.addBinding(P, 'impactFalloff', { min: 0, max: 3, step: 0.01, label: 'impact falloff' });
  fPorc.addBinding(P, 'render3d', { label: '3D shards' });
  fPorc.addBinding(P, 'thickness', { min: 0, max: 40, step: 0.5, label: 'thickness' });
  fPorc.addBinding(P, 'spin', { min: 0, max: 60, step: 0.1, label: 'spin°/100f' });
  fPorc.addBinding(P, 'tumble', { min: 0, max: 60, step: 0.1, label: 'tumble°/100f' });
  fPorc.addBinding(P, 'depthDrift', { min: 0, max: 2, step: 0.01, label: 'depth drift' });
  fPorc.addBinding(P, 'driftEase', { min: 1, max: 600, step: 1, label: 'ease-in (f)' });
  fPorc.addBinding(P, 'anchorLargest', { label: 'anchor largest' });
  fPorc.addBinding(P, 'shardEdges', { label: 'shard edges' });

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
  fPlay.addBinding(state.stats, 'progress', { readonly: true, label: 'progress %', format: (v: number) => v.toFixed(1) });
  fPlay.addBinding(P, 'replayOnEdit', { label: 'replay on edit' });
  fPlay.addBinding(P, 'autoLoop', { label: 'auto loop seeds' });
  fPlay.addBinding(P, 'holdSeconds', { min: 0, max: 10, step: 0.1, label: 'hold (s)' });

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
