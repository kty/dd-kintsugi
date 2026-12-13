// The sim's own sections of the control panel, and a panel of only those
// (`import { createSimPanel } from 'dd-kintsugi/panel'`), for apps that run the
// sim themselves and mount it beside their own tuning panel. This app's full
// panel (controls.ts) builds the same sections, so a knob added here shows up
// in both. Relative imports only: this file is consumed as source by other apps.

import { createPane, type KeysConfig, type PaneKit, type PlusContainer } from '@kty/tweakpane-plus';
import { CANVAS_KEYS, DEFAULTS, DRIFT_KEYS, KINTSUGI_KEYS, LOOK_KEYS, pasteNote, PLAYBACK_KEYS, readParams, presetPatch, SCENE_3D_KEYS, type ParamKey, type Params } from '../core/params';
import { PRESETS, surpriseValues } from '../core/presets';
import { LACQUER_LOOKS, matchLacquerLook } from '../core/lacquerLooks';
import { PARAM_BOUNDS } from '../core/bounds';
import { attachTips } from './tips';

type Folder = PlusContainer<Params>;

/** Params that only matter to this app's display, not to the sim or its motion. */
const VIEW_KEYS = new Set<ParamKey>([...LOOK_KEYS, ...KINTSUGI_KEYS, ...PLAYBACK_KEYS, ...CANVAS_KEYS, ...SCENE_3D_KEYS, 'canvasPadding']);

/** Built-in presets as tweakpane-plus recipes. */
export const presetRecipes = () => Object.fromEntries(Object.entries(PRESETS).map(([name, p]) => [name, presetPatch(p)]));

/** Impact (with the seed), Growth, Branching and Line character. */
export function addShapeFolders(pane: Folder, P: Params): void {
  const fShape = pane.addFolder({ title: 'Impact', expanded: false });
  fShape.addBinding(P, 'seed', { ...PARAM_BOUNDS.seed });
  fShape.addBinding(P, 'originX', { ...PARAM_BOUNDS.originX, label: 'origin x' });
  fShape.addBinding(P, 'originY', { ...PARAM_BOUNDS.originY, label: 'origin y' });
  fShape.addBinding(P, 'cracks', { ...PARAM_BOUNDS.cracks, label: 'primary cracks' });
  fShape.addBinding(P, 'spread', { ...PARAM_BOUNDS.spread, label: 'fan spread°' });
  fShape.addBinding(P, 'direction', { ...PARAM_BOUNDS.direction, label: 'fan direction°' });
  fShape.addBinding(P, 'angleJitter', { ...PARAM_BOUNDS.angleJitter, label: 'angle jitter°' });

  const fGrowth = pane.addFolder({ title: 'Growth', expanded: false });
  fGrowth.addBinding(P, 'maxLength', { ...PARAM_BOUNDS.maxLength, label: 'length' });
  fGrowth.addBinding(P, 'lengthFalloff', { ...PARAM_BOUNDS.lengthFalloff, label: 'length falloff' });
  fGrowth.addBinding(P, 'speed', { ...PARAM_BOUNDS.speed });
  fGrowth.addBinding(P, 'speedFalloff', { ...PARAM_BOUNDS.speedFalloff, label: 'speed falloff' });
  fGrowth.addBinding(P, 'maxDepth', { ...PARAM_BOUNDS.maxDepth, label: 'max depth' });
  fGrowth.addBinding(P, 'maxCracks', { ...PARAM_BOUNDS.maxCracks, label: 'max cracks' });

  const fBranch = pane.addFolder({ title: 'Branching', expanded: false });
  fBranch.addBinding(P, 'branchChance', { ...PARAM_BOUNDS.branchChance, label: 'amount /100px' });
  fBranch.addBinding(P, 'branchAngle', { ...PARAM_BOUNDS.branchAngle, label: 'angle°' });
  fBranch.addBinding(P, 'branchAngleJitter', { ...PARAM_BOUNDS.branchAngleJitter, label: 'angle jitter°' });
  fBranch.addBinding(P, 'forkSymmetry', { ...PARAM_BOUNDS.forkSymmetry, label: 'Y-fork ratio' });
  fBranch.addBinding(P, 'minBranchSpacing', { ...PARAM_BOUNDS.minBranchSpacing, label: 'min spacing' });
  fBranch.addBinding(P, 'stopOnHit', { label: 'stop at cracks' });

  const fPath = pane.addFolder({ title: 'Line character', expanded: false });
  fPath.addBinding(P, 'stepSize', { ...PARAM_BOUNDS.stepSize, label: 'step (angularity)' });
  fPath.addBinding(P, 'wander', { ...PARAM_BOUNDS.wander, label: 'meander°' });
  fPath.addBinding(P, 'wanderWavelength', { ...PARAM_BOUNDS.wanderWavelength, label: 'meander scale' });
  fPath.addBinding(P, 'jitter', { ...PARAM_BOUNDS.jitter, label: 'roughness°' });
  fPath.addBinding(P, 'curl', { ...PARAM_BOUNDS.curl, label: 'bend°/100px' });
  fPath.addBinding(P, 'curlVariance', { ...PARAM_BOUNDS.curlVariance, label: 'bend variance' });
  fPath.addBinding(P, 'radialPull', { ...PARAM_BOUNDS.radialPull, label: 'radial pull' });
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
  fLook.addBinding(P, 'lineWidth', { ...PARAM_BOUNDS.lineWidth, label: 'width' });
  fLook.addBinding(P, 'widthFalloff', { ...PARAM_BOUNDS.widthFalloff, label: 'width falloff' });
  fLook.addBinding(P, 'taper', { ...PARAM_BOUNDS.taper });
  fLook.addBinding(P, 'widthNoise', { ...PARAM_BOUNDS.widthNoise, label: 'lumpiness' });
  fLook.addBinding(P, 'minWidth', { ...PARAM_BOUNDS.minWidth, label: 'min width' });
  fLook.addBinding(P, 'junctionBlob', { ...PARAM_BOUNDS.junctionBlob, label: 'junction pool' });
  return fLook;
}

const pct = (v: number) => `${Math.round(v * 100)}%`;

/**
 * Kintsugi mode: the repair's timing, then the lacquer's shape, then its
 * gold. `timing.info` is a read-out of when each part starts and ends.
 * `apply` sets a gold look's params (ui.set, so it is one undo step); without
 * it they are written into P.
 */
export function addKintsugiFolder(pane: Folder, P: Params, timing: { readonly info: string }, apply?: (patch: Partial<Params>, label: string) => void): Folder {
  const fKin = pane.addFolder({ title: 'Kintsugi', expanded: false });
  // timing: how long the video is and how it splits; the read-out does the maths
  fKin.addBinding(P, 'take', { label: 'play', options: { preview: 'preview', final: 'final' } });
  fKin.addBinding(P, 'finalLength', { label: 'final length' });
  fKin.addBinding(P, 'previewLength', { label: 'preview length' });
  fKin.addBinding(P, 'reassemble', { ...PARAM_BOUNDS.reassemble, label: 'reassemble', format: pct });
  fKin.addBinding(P, 'holdEnd', { ...PARAM_BOUNDS.holdEnd, label: 'hold at end', format: pct });
  fKin.addBinding(timing, 'info', { readonly: true, multiline: true, rows: 3, label: 'timing', interval: 250 });
  fKin.addBinding(P, 'coats', { ...PARAM_BOUNDS.coats, label: 'coats' });
  fKin.addBinding(P, 'dryPause', { ...PARAM_BOUNDS.dryPause, label: 'pause between coats' });
  fKin.addBinding(P, 'lacquerWidth', { ...PARAM_BOUNDS.lacquerWidth, label: 'coat width' });
  fKin.addBinding(P, 'lacquerTaper', { ...PARAM_BOUNDS.lacquerTaper, label: 'follow crack width' });
  fKin.addBinding(P, 'lacquerLumps', { ...PARAM_BOUNDS.lacquerLumps, label: 'lumpiness' });
  fKin.addBinding(P, 'lacquerFlow', { ...PARAM_BOUNDS.lacquerFlow, label: 'flow' });
  fKin.addBinding(P, 'lacquerEdge', { ...PARAM_BOUNDS.lacquerEdge, label: 'edge level' });
  fKin.addBinding(P, 'lacquerPools', { ...PARAM_BOUNDS.lacquerPools, label: 'junction webs' });
  fKin.addBinding(P, 'lacquerGrain', { ...PARAM_BOUNDS.lacquerGrain, label: 'ragged edge' });
  fKin.addBinding(P, 'lostPieces', { ...PARAM_BOUNDS.lostPieces, label: 'lost pieces px²' });
  fKin.addBinding(P, 'crackFade', { ...PARAM_BOUNDS.crackFade, label: 'crack lines' });
  addGoldFolder(fKin, P, apply);
  return fKin;
}

const CUSTOM = '(custom)';

/**
 * The gold's surface: a gold look to start from (or to compare: Classic is
 * the first, emboss-like shading), then its shading, profile, texture and
 * shadow.
 */
export function addGoldFolder(parent: Folder, P: Params, apply?: (patch: Partial<Params>, label: string) => void): Folder {
  const f = parent.addFolder({ title: 'Gold surface', expanded: true });
  const pick = { goldLook: matchLacquerLook(P) ?? CUSTOM };
  const names = [CUSTOM, ...Object.keys(LACQUER_LOOKS)];
  const lookBinding = f.addBinding(pick, 'goldLook', { label: 'gold look', options: Object.fromEntries(names.map((n) => [n, n])) });
  let syncing = false;
  lookBinding.on('change', (ev) => {
    if (syncing || ev.value === CUSTOM) return;
    const look = LACQUER_LOOKS[ev.value as keyof typeof LACQUER_LOOKS] as Partial<Params> | undefined;
    if (!look) return;
    if (apply) apply(look, `Gold look: ${ev.value}`);
    else { Object.assign(P, look); parent.refresh?.(); }
  });
  // follow the params: a look edited by hand is custom
  f.on('change', () => {
    const now = matchLacquerLook(P) ?? CUSTOM;
    if (now === pick.goldLook) return;
    pick.goldLook = now;
    syncing = true;
    lookBinding.refresh();
    syncing = false;
  });
  f.addBinding(P, 'lacquerShading', { label: 'shading', options: { metal: 'metal', classic: 'classic' } });
  f.addBinding(P, 'lacquerColor', { label: 'gold' });
  f.addBinding(P, 'lacquerShine', { label: 'highlight' });
  f.addBinding(P, 'lacquerGloss', { ...PARAM_BOUNDS.lacquerGloss, label: 'gloss' });
  f.addBinding(P, 'lacquerRoughness', { ...PARAM_BOUNDS.lacquerRoughness, label: 'roughness' });
  f.addBinding(P, 'lacquerLight', { ...PARAM_BOUNDS.lacquerLight, label: 'light from°' });
  f.addBinding(P, 'lacquerElevation', { ...PARAM_BOUNDS.lacquerElevation, label: 'light height°' });
  f.addBinding(P, 'lacquerSweep', { ...PARAM_BOUNDS.lacquerSweep, label: 'light sweep°' });
  f.addBinding(P, 'lacquerRelief', { ...PARAM_BOUNDS.lacquerRelief, label: 'relief (classic)' });
  f.addBinding(P, 'lacquerHeight', { ...PARAM_BOUNDS.lacquerHeight, label: 'height px' });
  f.addBinding(P, 'lacquerShoulder', { ...PARAM_BOUNDS.lacquerShoulder, label: 'shoulder px' });
  f.addBinding(P, 'lacquerRim', { ...PARAM_BOUNDS.lacquerRim, label: 'rim' });
  f.addBinding(P, 'lacquerRipple', { ...PARAM_BOUNDS.lacquerRipple, label: 'ripple' });
  f.addBinding(P, 'lacquerBrush', { ...PARAM_BOUNDS.lacquerBrush, label: 'brush streaks' });
  f.addBinding(P, 'lacquerPowder', { ...PARAM_BOUNDS.lacquerPowder, label: 'powder' });
  f.addBinding(P, 'lacquerLeaf', { ...PARAM_BOUNDS.lacquerLeaf, label: 'leaf' });
  f.addBinding(P, 'lacquerPatina', { ...PARAM_BOUNDS.lacquerPatina, label: 'patina' });
  f.addBinding(P, 'lacquerTexture', { ...PARAM_BOUNDS.lacquerTexture, label: 'texture size' });
  f.addBinding(P, 'lacquerShadow', { ...PARAM_BOUNDS.lacquerShadow, label: 'shadow' });
  f.addBinding(P, 'lacquerBase', { label: 'urushi' });
  f.addBinding(P, 'lacquerBaseEdge', { ...PARAM_BOUNDS.lacquerBaseEdge, label: 'urushi edge px' });
  return f;
}

/** The 3D slabs' thickness. */
export function addThickness(f: Folder, P: Params): void {
  f.addBinding(P, 'thickness', { ...PARAM_BOUNDS.thickness, label: 'thickness' });
}

/** Drift knobs, part 1: where shards go. */
export function addDriftMotion(f: Folder, P: Params): void {
  f.addBinding(P, 'driftSpeed', { ...PARAM_BOUNDS.driftSpeed, label: 'drift speed' });
  f.addBinding(P, 'driftSpread', { ...PARAM_BOUNDS.driftSpread, label: 'drift spread°' });
  f.addBinding(P, 'gravity', { ...PARAM_BOUNDS.gravity, label: 'gravity' });
  f.addBinding(P, 'impactFalloff', { ...PARAM_BOUNDS.impactFalloff, label: 'impact falloff' });
}

/** Drift knobs, part 2: how shards turn, and which stay put. */
export function addDriftTurn(f: Folder, P: Params): void {
  f.addBinding(P, 'spin', { ...PARAM_BOUNDS.spin, label: 'spin°/100f' });
  f.addBinding(P, 'tumble', { ...PARAM_BOUNDS.tumble, label: 'tumble°/100f' });
  f.addBinding(P, 'depthDrift', { ...PARAM_BOUNDS.depthDrift, label: 'depth drift' });
  f.addBinding(P, 'driftEase', { ...PARAM_BOUNDS.driftEase, label: 'ease-in (f)' });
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
    addKintsugiFolder(pane, P, opts.full.timing, (patch, label) => ui.set(patch, { label }));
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
