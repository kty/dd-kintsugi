// Package entry (`import … from 'dd-kintsugi'`): the crack sim and shard motion,
// consumed as TypeScript source by other Vite apps. Everything reachable from
// here uses relative imports (no `@/`) and needs no DOM and no three.js, so it
// also runs in Node. The tuning panel lives in 'dd-kintsugi/panel', and this
// app's picture, drawn into a texture on the host's three.js renderer, in
// 'dd-kintsugi/stage'.
//
//   const sim = simulate(P, W, H, bounds);
//   const shards = buildShards(sim, mulberry32(P.seed * 31 + 5)); // the seed this app uses
//   for (const f of shards.faces) shardPose3D(P, f, t, P.seed, D);

export { simulate, type SimParams, type SimResult } from './sim/simulate';
export { buildShards, simplePolygons, type CrackEdge, type Face, type Shards, type SimplePolygon } from './sim/shards';
export type { Bounds, Junction, Point, Seg, Sim } from './sim/types';
export {
  driftPose, isReleased, rotateByQuat, shardPose3D, tumbleOf,
  type DriftParams, type DriftPose, type Porcelain3DParams, type ShardPose3D,
} from './sim/drift';
// How thick a crack's line is along its length, and its junction pools: what
// this app's renderers stroke with, for apps that paint the lines themselves.
export { junctionRadius, resetWidths, widthAt, type WidthParams } from './render/width';
export { DEFAULTS, DRIFT_KEYS, LOOK_KEYS, parseParams, pasteNote, presetPatch, readParams, type ParamKey, type Params } from './core/params';
export { PRESETS, surpriseValues } from './core/presets';
export { mulberry32, type Rng } from './core/random';
// kintsugi mode's timeline, for hosts that play the repair themselves
export { repairTimeline, seamGeometry, simTimeAt, timingLines, type RepairTimeline } from './sim/repair';
export { FROZEN_DRIFT, KINTSUGI_KEYS, LACQUER_SURFACE_KEYS, SCENE_3D_KEYS, formatClock, type LacquerShading } from './core/params';
// ready-made looks for the gold's surface (and 'Classic (emboss)', the first shading, to compare)
export { LACQUER_LOOKS, matchLacquerLook, type LacquerLookName } from './core/lacquerLooks';
// every number setting's slider range, for apps that show these settings in their own GUI
export { PARAM_BOUNDS, type BoundedKey, type ParamBounds } from './core/bounds';
