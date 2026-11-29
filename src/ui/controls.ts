// Tweakpane control panel. Owns no app state: it binds to the params object
// and reports user intent through handlers.

import { Pane } from 'tweakpane';
import { isParamKey, type ParamKey, type Params } from '@/core/params';
import { PRESETS } from '@/core/presets';
import { attachTips } from './tips';

// stat keys must never collide with param names (monitors emit 'change' too)
export interface Stats {
  statCracks: number;
  statSegments: number;
  statFrames: number;
  statShards: number;
  progress: number;
}

export interface ControlsState {
  stats: Stats;
  media: { name: string };
  preset: { preset: string };
}

export interface ControlsHandlers {
  onParamChange(key: ParamKey): void;
  onPreset(name: string): void;
  onPlaybackSpeed(): void;
  replay(): void;
  newSeed(): void;
  surprise(): void;
  copyParams(): void;
  reset(): void;
  pickMedia(): void;
  clearMedia(): void;
}

// log-scale slider: ×1/1024 (painful slow-mo) … ×8
const fmtSpeed = (v: number) => {
  const x = Math.pow(2, v);
  return x >= 1 ? `×${+x.toFixed(2)}` : `×1/${+(1 / x).toFixed(1)}`;
};
const int = (v: number) => v.toFixed(0);

export function createControls(container: HTMLElement, P: Params, state: ControlsState, h: ControlsHandlers) {
  const pane = new Pane({ container, title: 'Kintsugi crack sim' });
  const playback = { slowmo: Math.log2(P.playbackSpeed) };
  let suppress = false;

  pane.addBinding(state.preset, 'preset', {
    label: 'preset',
    options: Object.fromEntries(Object.keys(PRESETS).map((k) => [k, k])),
  }).on('change', (ev) => { if (!suppress) h.onPreset(ev.value); });

  const actions = pane.addFolder({ title: 'Actions' });
  actions.addButton({ title: '▶ Replay  (space)' }).on('click', h.replay);
  actions.addButton({ title: '🎲 New seed  (r)' }).on('click', h.newSeed);
  actions.addButton({ title: '✨ Surprise me' }).on('click', h.surprise);
  actions.addButton({ title: '📋 Copy params' }).on('click', h.copyParams);
  actions.addButton({ title: '↺ Reset all' }).on('click', h.reset);

  const fShape = pane.addFolder({ title: 'Impact' });
  fShape.addBinding(P, 'seed', { min: 0, max: 99999, step: 1 });
  fShape.addBinding(P, 'originX', { min: 0, max: 1, step: 0.01, label: 'origin x' });
  fShape.addBinding(P, 'originY', { min: 0, max: 1, step: 0.01, label: 'origin y' });
  fShape.addBinding(P, 'cracks', { min: 1, max: 24, step: 1, label: 'primary cracks' });
  fShape.addBinding(P, 'spread', { min: 0, max: 360, step: 1, label: 'fan spread°' });
  fShape.addBinding(P, 'direction', { min: -180, max: 180, step: 1, label: 'fan direction°' });
  fShape.addBinding(P, 'angleJitter', { min: 0, max: 90, step: 1, label: 'angle jitter°' });

  const fGrowth = pane.addFolder({ title: 'Growth' });
  fGrowth.addBinding(P, 'maxLength', { min: 50, max: 4000, step: 10, label: 'length' });
  fGrowth.addBinding(P, 'lengthFalloff', { min: 0.1, max: 1.2, step: 0.01, label: 'length falloff' });
  fGrowth.addBinding(P, 'speed', { min: 0.5, max: 40, step: 0.5 });
  fGrowth.addBinding(P, 'speedFalloff', { min: 0.3, max: 1.2, step: 0.01, label: 'speed falloff' });
  fGrowth.addBinding(P, 'maxDepth', { min: 0, max: 12, step: 1, label: 'max depth' });
  fGrowth.addBinding(P, 'maxCracks', { min: 1, max: 2000, step: 1, label: 'max cracks' });

  const fBranch = pane.addFolder({ title: 'Branching' });
  fBranch.addBinding(P, 'branchChance', { min: 0, max: 6, step: 0.05, label: 'amount /100px' });
  fBranch.addBinding(P, 'branchAngle', { min: 0, max: 120, step: 1, label: 'angle°' });
  fBranch.addBinding(P, 'branchAngleJitter', { min: 0, max: 60, step: 1, label: 'angle jitter°' });
  fBranch.addBinding(P, 'forkSymmetry', { min: 0, max: 1, step: 0.01, label: 'Y-fork ratio' });
  fBranch.addBinding(P, 'minBranchSpacing', { min: 0, max: 300, step: 1, label: 'min spacing' });
  fBranch.addBinding(P, 'stopOnHit', { label: 'stop at cracks' });

  const fPath = pane.addFolder({ title: 'Line character' });
  fPath.addBinding(P, 'stepSize', { min: 1, max: 30, step: 0.5, label: 'step (angularity)' });
  fPath.addBinding(P, 'wander', { min: 0, max: 90, step: 1, label: 'meander°' });
  fPath.addBinding(P, 'wanderWavelength', { min: 20, max: 1500, step: 5, label: 'meander scale' });
  fPath.addBinding(P, 'jitter', { min: 0, max: 60, step: 0.5, label: 'roughness°' });
  fPath.addBinding(P, 'curl', { min: -60, max: 60, step: 0.5, label: 'bend°/100px' });
  fPath.addBinding(P, 'curlVariance', { min: 0, max: 60, step: 0.5, label: 'bend variance' });
  fPath.addBinding(P, 'radialPull', { min: 0, max: 1, step: 0.01, label: 'radial pull' });

  const fLook = pane.addFolder({ title: 'Look' });
  fLook.addBinding(P, 'showLines', { label: 'show lines' });
  fLook.addBinding(P, 'lineColor', { label: 'line color' });
  fLook.addBinding(P, 'lineWidth', { min: 0.25, max: 16, step: 0.05, label: 'width' });
  fLook.addBinding(P, 'widthFalloff', { min: 0.1, max: 1.2, step: 0.01, label: 'width falloff' });
  fLook.addBinding(P, 'taper', { min: 0, max: 1, step: 0.01 });
  fLook.addBinding(P, 'widthNoise', { min: 0, max: 1, step: 0.01, label: 'lumpiness' });
  fLook.addBinding(P, 'minWidth', { min: 0.1, max: 4, step: 0.05, label: 'min width' });
  fLook.addBinding(P, 'junctionBlob', { min: 0, max: 6, step: 0.05, label: 'junction pool' });

  const fPorc = pane.addFolder({ title: 'Porcelain & shards' });
  fPorc.addBinding(state.media, 'name', { readonly: true, label: 'media' });
  fPorc.addButton({ title: '🖼 Load image / video…  (or drop)' }).on('click', h.pickMedia);
  fPorc.addButton({ title: '✕ Clear media' }).on('click', h.clearMedia);
  fPorc.addBinding(P, 'mediaFit', { label: 'fit', options: { contain: 'contain', cover: 'cover' } });
  fPorc.addBinding(P, 'mediaScale', { min: 0.2, max: 1.5, step: 0.01, label: 'scale' });
  fPorc.addBinding(P, 'driftSpeed', { min: 0, max: 2, step: 0.005, label: 'drift speed' });
  fPorc.addBinding(P, 'driftSpread', { min: 0, max: 180, step: 1, label: 'drift spread°' });
  fPorc.addBinding(P, 'impactFalloff', { min: 0, max: 3, step: 0.01, label: 'impact falloff' });
  fPorc.addBinding(P, 'spin', { min: 0, max: 60, step: 0.1, label: 'spin°/100f' });
  fPorc.addBinding(P, 'depthDrift', { min: 0, max: 2, step: 0.01, label: 'depth drift' });
  fPorc.addBinding(P, 'driftEase', { min: 1, max: 600, step: 1, label: 'ease-in (f)' });
  fPorc.addBinding(P, 'driftTime', { min: 0, max: 6000, step: 10, label: 'drift time (f)' });
  fPorc.addBinding(P, 'anchorLargest', { label: 'anchor largest' });
  fPorc.addBinding(P, 'shardEdges', { label: 'shard edges' });

  const fPlay = pane.addFolder({ title: 'Playback' });
  fPlay.addBinding(playback, 'slowmo', { min: -10, max: 3, step: 0.1, label: 'speed', format: fmtSpeed })
    .on('change', (ev) => {
      if (suppress) return;
      P.playbackSpeed = +Math.pow(2, ev.value).toPrecision(4);
      h.onPlaybackSpeed();
    });
  fPlay.addBinding(state.stats, 'progress', { readonly: true, label: 'progress %', format: (v: number) => v.toFixed(1) });
  fPlay.addBinding(P, 'replayOnEdit', { label: 'replay on edit' });
  fPlay.addBinding(P, 'autoLoop', { label: 'auto loop seeds' });
  fPlay.addBinding(P, 'holdSeconds', { min: 0, max: 10, step: 0.1, label: 'hold (s)' });

  const fStats = pane.addFolder({ title: 'Stats', expanded: false });
  fStats.addBinding(state.stats, 'statCracks', { readonly: true, label: 'cracks', format: int });
  fStats.addBinding(state.stats, 'statSegments', { readonly: true, label: 'segments', format: int });
  fStats.addBinding(state.stats, 'statFrames', { readonly: true, label: 'sim frames', format: int });
  fStats.addBinding(state.stats, 'statShards', { readonly: true, label: 'shards', format: int });

  const tipInfo = attachTips(pane, container);

  pane.on('change', (ev) => {
    if (suppress) return;
    const key = (ev.target as { key?: string }).key;
    if (isParamKey(key)) h.onParamChange(key);
  });

  return {
    pane,
    tipInfo,
    /** Re-read bound values without firing change handlers. */
    refresh() {
      suppress = true;
      playback.slowmo = Math.log2(P.playbackSpeed);
      pane.refresh();
      suppress = false;
    },
  };
}

export type Controls = ReturnType<typeof createControls>;
