// Every number setting's slider range: lowest, highest and step. The panels
// build their sliders from this list, and other apps that show these settings
// (`import { PARAM_BOUNDS } from 'dd-kintsugi'`) read it too, so a range
// changed here changes everywhere. Relative imports only: consumed as source.

import { CANVAS_MAX, CANVAS_MIN, type ParamKey } from './params';

export interface ParamBounds {
  readonly min: number;
  readonly max: number;
  readonly step: number;
}

export const PARAM_BOUNDS = {
  seed: { min: 0, max: 99999, step: 1 },
  originX: { min: 0, max: 1, step: 0.01 },
  originY: { min: 0, max: 1, step: 0.01 },
  cracks: { min: 1, max: 24, step: 1 },
  spread: { min: 0, max: 360, step: 1 },
  direction: { min: -180, max: 180, step: 1 },
  angleJitter: { min: 0, max: 90, step: 1 },
  maxLength: { min: 50, max: 4000, step: 10 },
  lengthFalloff: { min: 0.1, max: 1.2, step: 0.01 },
  speed: { min: 0.5, max: 40, step: 0.5 },
  speedFalloff: { min: 0.3, max: 1.2, step: 0.01 },
  maxDepth: { min: 0, max: 12, step: 1 },
  maxCracks: { min: 1, max: 2000, step: 1 },
  branchChance: { min: 0, max: 6, step: 0.05 },
  branchAngle: { min: 0, max: 360, step: 1 },
  branchAngleJitter: { min: 0, max: 60, step: 1 },
  forkSymmetry: { min: 0, max: 1, step: 0.01 },
  minBranchSpacing: { min: 0, max: 300, step: 1 },
  stepSize: { min: 1, max: 30, step: 0.5 },
  wander: { min: 0, max: 90, step: 1 },
  wanderWavelength: { min: 20, max: 1500, step: 5 },
  jitter: { min: 0, max: 60, step: 0.5 },
  curl: { min: -60, max: 60, step: 0.5 },
  curlVariance: { min: 0, max: 60, step: 0.5 },
  radialPull: { min: 0, max: 1, step: 0.01 },
  lineWidth: { min: 0.25, max: 32, step: 0.05 },
  widthFalloff: { min: 0.1, max: 1.2, step: 0.01 },
  taper: { min: 0, max: 1, step: 0.01 },
  widthNoise: { min: 0, max: 1, step: 0.01 },
  minWidth: { min: 0.1, max: 4, step: 0.05 },
  junctionBlob: { min: 0, max: 6, step: 0.05 },
  reassemble: { min: 0.02, max: 0.95, step: 0.01 },
  holdEnd: { min: 0, max: 0.5, step: 0.01 },
  coats: { min: 1, max: 12, step: 1 },
  dryPause: { min: 0, max: 3, step: 0.05 },
  lacquerWidth: { min: 0.5, max: 40, step: 0.1 },
  lacquerTaper: { min: 0, max: 2, step: 0.01 },
  lacquerLumps: { min: 0, max: 1, step: 0.01 },
  lacquerFlow: { min: 0, max: 40, step: 0.1 },
  lacquerEdge: { min: 0.02, max: 1, step: 0.01 },
  lacquerPools: { min: 0, max: 8, step: 0.05 },
  lacquerGrain: { min: 0, max: 1.5, step: 0.01 },
  lostPieces: { min: 0, max: 3000, step: 10 },
  lacquerGloss: { min: 0, max: 2, step: 0.01 },
  lacquerRelief: { min: 0, max: 4, step: 0.01 },
  lacquerLight: { min: -180, max: 180, step: 1 },
  lacquerHeight: { min: -6, max: 12, step: 0.05 },
  lacquerShoulder: { min: 0.3, max: 24, step: 0.1 },
  lacquerRim: { min: 0, max: 1, step: 0.01 },
  lacquerRoughness: { min: 0, max: 1, step: 0.01 },
  lacquerElevation: { min: 5, max: 90, step: 1 },
  lacquerSweep: { min: -180, max: 180, step: 1 },
  lacquerRipple: { min: 0, max: 1, step: 0.01 },
  lacquerBrush: { min: 0, max: 1, step: 0.01 },
  lacquerPowder: { min: 0, max: 1, step: 0.01 },
  lacquerLeaf: { min: 0, max: 1, step: 0.01 },
  lacquerPatina: { min: 0, max: 1, step: 0.01 },
  lacquerTexture: { min: 0.25, max: 4, step: 0.01 },
  lacquerShadow: { min: 0, max: 1, step: 0.01 },
  lacquerBaseEdge: { min: 0, max: 4, step: 0.05 },
  crackFade: { min: 0, max: 1, step: 0.01 },
  thickness: { min: 0, max: 40, step: 0.5 },
  driftSpeed: { min: 0, max: 2, step: 0.005 },
  driftSpread: { min: 0, max: 180, step: 1 },
  gravity: { min: 0, max: 0.2, step: 0.001 },
  impactFalloff: { min: 0, max: 3, step: 0.01 },
  spin: { min: -60, max: 60, step: 0.1 },
  tumble: { min: 0, max: 60, step: 0.1 },
  depthDrift: { min: -2, max: 2, step: 0.01 },
  driftEase: { min: 1, max: 600, step: 1 },
  canvasWidth: { min: CANVAS_MIN, max: CANVAS_MAX, step: 1 },
  canvasHeight: { min: CANVAS_MIN, max: CANVAS_MAX, step: 1 },
  canvasPadding: { min: 0, max: 200, step: 1 },
  mediaScale: { min: 0.2, max: 1.5, step: 0.01 },
  holdSeconds: { min: 0, max: 10, step: 0.1 },
} as const satisfies Partial<Record<ParamKey, ParamBounds>>;

/** The settings that have a slider range. */
export type BoundedKey = keyof typeof PARAM_BOUNDS;
