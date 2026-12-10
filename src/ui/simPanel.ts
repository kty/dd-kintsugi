// The sim's own sections of the control panel, and a panel of only those
// (`import { createSimPanel } from 'dd-kintsugi/panel'`), for apps that run the
// sim themselves and mount it beside their own tuning panel. This app's full
// panel (controls.ts) builds the same sections, so a knob added here shows up
// in both. Relative imports only: this file is consumed as source by other apps.

import { createPane, type KeysConfig, type PaneKit, type PlusContainer } from '@kty/tweakpane-plus';
import { CANVAS_KEYS, DEFAULTS, DRIFT_KEYS, KINTSUGI_KEYS, LOOK_KEYS, pasteNote, PLAYBACK_KEYS, readParams, presetPatch, SCENE_3D_KEYS, type ParamKey, type Params } from '../core/params';
import { PRESETS, surpriseValues } from '../core/presets';
import { attachTips } from './tips';

type Folder = PlusContainer<Params>;

/** Params that only matter to this app's display, not to the sim or its motion. */
const VIEW_KEYS = new Set<ParamKey>([...LOOK_KEYS, ...KINTSUGI_KEYS, ...PLAYBACK_KEYS, ...CANVAS_KEYS, ...SCENE_3D_KEYS, 'canvasPadding']);

/** Built-in presets as tweakpane-plus recipes. */
export const presetRecipes = () => Object.fromEntries(Object.entries(PRESETS).map(([name, p]) => [name, presetPatch(p)]));

/** Impact (with the seed), Growth, Branching and Line character. */
export function addShapeFolders(pane: Folder, P: Params): void {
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
  fBranch.addBinding(P, 'branchAngle', { min: 0, max: 360, step: 1, label: 'angle°' });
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
}

/** Design mode and kintsugi mode: how the sim is shown. `keys` adds their keyboard keys to the labels. */
export function addModes(pane: Folder, P: Params, { keys = false } = {}): void {
  pane.addBinding(P, 'designMode', { label: keys ? 'design mode (d)' : 'design mode' });
  pane.addBinding(P, 'kintsugiMode', { label: keys ? 'kintsugi mode (k)' : 'kintsugi mode' });
}

/** The crack lines' look. */
export function addLookFolder(pane: Folder, P: Params): Folder {
  const fLook = pane.addFolder({ title: 'Look', expanded: false });
  fLook.addBinding(P, 'showLines', { label: 'show lines' });
  fLook.addBinding(P, 'lineColor', { label: 'line color' });
  fLook.addBinding(P, 'lineWidth', { min: 0.25, max: 32, step: 0.05, label: 'width' });
  fLook.addBinding(P, 'widthFalloff', { min: 0.1, max: 1.2, step: 0.01, label: 'width falloff' });
  fLook.addBinding(P, 'taper', { min: 0, max: 1, step: 0.01 });
  fLook.addBinding(P, 'widthNoise', { min: 0, max: 1, step: 0.01, label: 'lumpiness' });
  fLook.addBinding(P, 'minWidth', { min: 0.1, max: 4, step: 0.05, label: 'min width' });
  fLook.addBinding(P, 'junctionBlob', { min: 0, max: 6, step: 0.05, label: 'junction pool' });
  return fLook;
}

const pct = (v: number) => `${Math.round(v * 100)}%`;

/**
 * Kintsugi mode: the repair's timing, then the lacquer's shape, then its
 * gold. `timing.info` is a read-out of when each part starts and ends.
 */
export function addKintsugiFolder(pane: Folder, P: Params, timing: { readonly info: string }): Folder {
  const fKin = pane.addFolder({ title: 'Kintsugi', expanded: false });
  // timing: how long the video is and how it splits; the read-out does the maths
  fKin.addBinding(P, 'take', { label: 'play', options: { preview: 'preview', final: 'final' } });
  fKin.addBinding(P, 'finalLength', { label: 'final length' });
  fKin.addBinding(P, 'previewLength', { label: 'preview length' });
  fKin.addBinding(P, 'reassemble', { min: 0.02, max: 0.95, step: 0.01, label: 'reassemble', format: pct });
  fKin.addBinding(P, 'holdEnd', { min: 0, max: 0.5, step: 0.01, label: 'hold at end', format: pct });
  fKin.addBinding(timing, 'info', { readonly: true, multiline: true, rows: 3, label: 'timing', interval: 250 });
  fKin.addBinding(P, 'coats', { min: 1, max: 12, step: 1, label: 'coats' });
  fKin.addBinding(P, 'dryPause', { min: 0, max: 3, step: 0.05, label: 'pause between coats' });
  fKin.addBinding(P, 'lacquerWidth', { min: 0.5, max: 40, step: 0.1, label: 'coat width' });
  fKin.addBinding(P, 'lacquerTaper', { min: 0, max: 2, step: 0.01, label: 'follow crack width' });
  fKin.addBinding(P, 'lacquerLumps', { min: 0, max: 1, step: 0.01, label: 'lumpiness' });
  fKin.addBinding(P, 'lacquerFlow', { min: 0, max: 40, step: 0.1, label: 'flow' });
  fKin.addBinding(P, 'lacquerEdge', { min: 0.02, max: 1, step: 0.01, label: 'edge level' });
  fKin.addBinding(P, 'lacquerPools', { min: 0, max: 8, step: 0.05, label: 'junction webs' });
  fKin.addBinding(P, 'lacquerGrain', { min: 0, max: 1.5, step: 0.01, label: 'ragged edge' });
  fKin.addBinding(P, 'lostPieces', { min: 0, max: 3000, step: 10, label: 'lost pieces px²' });
  fKin.addBinding(P, 'lacquerColor', { label: 'gold' });
  fKin.addBinding(P, 'lacquerShine', { label: 'highlight' });
  fKin.addBinding(P, 'lacquerGloss', { min: 0, max: 2, step: 0.01, label: 'gloss' });
  fKin.addBinding(P, 'lacquerRelief', { min: 0, max: 4, step: 0.01, label: 'relief' });
  fKin.addBinding(P, 'lacquerLight', { min: -180, max: 180, step: 1, label: 'light from°' });
  fKin.addBinding(P, 'crackFade', { min: 0, max: 1, step: 0.01, label: 'crack lines' });
  return fKin;
}

/** The 3D slabs' thickness. */
export function addThickness(f: Folder, P: Params): void {
  f.addBinding(P, 'thickness', { min: 0, max: 40, step: 0.5, label: 'thickness' });
}

/** Drift knobs, part 1: where shards go. */
export function addDriftMotion(f: Folder, P: Params): void {
  f.addBinding(P, 'driftSpeed', { min: 0, max: 2, step: 0.005, label: 'drift speed' });
  f.addBinding(P, 'driftSpread', { min: 0, max: 180, step: 1, label: 'drift spread°' });
  f.addBinding(P, 'gravity', { min: 0, max: 0.2, step: 0.001, label: 'gravity' });
  f.addBinding(P, 'impactFalloff', { min: 0, max: 3, step: 0.01, label: 'impact falloff' });
}

/** Drift knobs, part 2: how shards turn, and which stay put. */
export function addDriftTurn(f: Folder, P: Params): void {
  f.addBinding(P, 'spin', { min: -60, max: 60, step: 0.1, label: 'spin°/100f' });
  f.addBinding(P, 'tumble', { min: 0, max: 60, step: 0.1, label: 'tumble°/100f' });
  f.addBinding(P, 'depthDrift', { min: -2, max: 2, step: 0.01, label: 'depth drift' });
  f.addBinding(P, 'driftEase', { min: 1, max: 600, step: 1, label: 'ease-in (f)' });
  f.addBinding(P, 'anchorLargest', { label: 'anchor largest' });
  f.addBinding(P, 'shardEdges', { label: 'shard edges' });
}

/** Writes text to the clipboard, falling back to execCommand where the API is blocked. */
export async function copyText(text: string): Promise<void> {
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
}

export interface SimPanelHandlers {
  /**
   * Crack shape changed: re-simulate (simulate + buildShards). `keys` changed in
   * this batch. A batch that also changed drift params (a preset, a paste,
   * Surprise me) calls only this, not `drift`: read drift params from P afresh.
   */
  rebuild(keys: ParamKey[]): void;
  /** Only drift params changed: no rebuild, the next frame's poses pick them up. */
  drift(keys: ParamKey[]): void;
  /** Only how it is shown changed (look, kintsugi mode, the modes, thickness): optional. */
  view?(keys: ParamKey[]): void;
}

export interface SimPanelOptions {
  /** tweakpane-plus pane id, which namespaces its saved session and presets. Default 'kintsugi-sim'. */
  id?: string;
  title?: string;
  /**
   * Hover tooltips. They are styled with Tailwind classes, so the host's Tailwind
   * must scan this package's src/ui (`@source`). Default false.
   */
  tips?: boolean;
  /**
   * Everything else this app's panel has that a host can show too: design
   * and kintsugi mode, the lines' Look, the Kintsugi folder (with `timing`,
   * its read-out) and the slabs' thickness. Off by default: only the sim.
   */
  full?: { timing: { readonly info: string } };
  /** Builds the host's own rows at the top of the panel, above everything else. */
  top?(pane: Folder): void;
}

export interface SimPanel {
  ui: PaneKit<Params>;
  /** Applies "Copy params" text, as Ctrl/Cmd+V does in this app. Returns false if it is not valid params. */
  paste(text: string): boolean;
  dispose(): void;
}

/**
 * Builds the sim's sections (Presets, Actions, Impact, Growth, Branching,
 * Line character, Shard drift), and with `full` the look's too, into
 * `container`, bound to `P`. `P` has the same
 * shape as this app's params, so "Copy params" text moves between the two apps.
 */
export function createSimPanel(container: HTMLElement, P: Params, h: SimPanelHandlers, opts: SimPanelOptions = {}): SimPanel {
  const rebuild = (_: Params, keys: ParamKey[]) => h.rebuild(keys);
  const drift = (_: Params, keys: ParamKey[]) => h.drift(keys);
  const view = h.view ? (_: Params, keys: ParamKey[]) => h.view!(keys) : undefined;
  const viewKey = view ? { effect: view } : {};
  const keys: KeysConfig<Params> = {};
  for (const k of Object.keys(DEFAULTS) as ParamKey[]) {
    if (CANVAS_KEYS.has(k) || k === 'canvasPadding') keys[k] = { presets: false };
    else if (PLAYBACK_KEYS.has(k)) keys[k] = { presets: false, ...viewKey };
    else if (DRIFT_KEYS.has(k)) keys[k] = { effect: drift };
    else if (VIEW_KEYS.has(k)) keys[k] = viewKey;
    else keys[k] = { effect: rebuild, covers: [drift] };
  }

  const ui = createPane({
    id: opts.id ?? 'kintsugi-sim',
    container,
    title: opts.title ?? 'Kintsugi crack sim',
    params: P,
    defaults: DEFAULTS,
    keys,
    presets: presetRecipes(),
    appendPanels: false,
    keyboard: false, // the host's own panel likely binds ⌘Z; it can call paste() from its Ctrl/Cmd+V
    presetsFile: false,
    drop: false,
  });
  const { pane } = ui;

  const paste = (text: string) => {
    const read = readParams(text);
    if (read) ui.set(read.params, { label: 'Paste params' });
    ui.notify(pasteNote(read), 'info');
    return !!read;
  };

  opts.top?.(pane);
  if (opts.full) addModes(pane, P);

  const fPresets = pane.addFolder({ title: 'Presets', expanded: false });
  ui.addPresets(fPresets);

  const actions = pane.addFolder({ title: 'Actions', expanded: false });
  actions.addButton({ title: '🎲 New seed' }).on('click', () => ui.set({ seed: Math.floor(Math.random() * 100000) }, { label: 'New seed' }));
  actions.addButton({ title: '✨ Surprise me' }).on('click', () => ui.set(surpriseValues(P), { label: 'Surprise me' }));
  actions.addButton({ title: '📋 Copy params' }).on('click', async () => {
    await copyText(JSON.stringify(P, null, 2));
    ui.notify('Params copied to clipboard', 'info');
  });
  actions.addButton({ title: '📥 Paste params' }).on('click', async () => {
    let text = '';
    try { text = await navigator.clipboard.readText(); } catch {}
    paste(text);
  });
  ui.addActions(actions);

  addShapeFolders(pane, P);
  if (opts.full) {
    addLookFolder(pane, P);
    addKintsugiFolder(pane, P, opts.full.timing);
  }
  const fDrift = pane.addFolder({ title: 'Shard drift', expanded: false });
  addDriftMotion(fDrift, P);
  if (opts.full) addThickness(fDrift, P);
  addDriftTurn(fDrift, P);

  const tipInfo = opts.tips ? attachTips(pane, container) : null;

  return {
    ui,
    paste,
    dispose() {
      tipInfo?.dispose();
      ui.dispose();
    },
  };
}
