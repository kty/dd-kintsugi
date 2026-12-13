import { DEFAULTS, type Params } from './params';

// shared base for the Starburst family
const STARBURST: Partial<Params> = {
  seed: 55384,
  cracks: 10, spread: 360, direction: 161, angleJitter: 15,
  maxLength: 2090, lengthFalloff: 0.69, speed: 6, speedFalloff: 0.85, maxDepth: 8, maxCracks: 400,
  branchChance: 0.85, branchAngle: 42, branchAngleJitter: 15, forkSymmetry: 0.11, minBranchSpacing: 30,
  stopOnHit: true, stepSize: 4.5, wander: 47, wanderWavelength: 345, jitter: 12.5,
  curl: 0, curlVariance: 16, radialPull: 0,
  lineWidth: 4.45, widthFalloff: 0.7, taper: 0.74, widthNoise: 0.49, minWidth: 0.4, junctionBlob: 0.9,
};

// Tomoki's "Lumpy 6" (2026-12-10): few long, lumpy cracks sealed with one
// thick coat of muted gold. The demo page starts here (APP_DEFAULTS).
const LUMPY_6: Partial<Params> = {
  seed: 70651, originX: 0.18, originY: 0.542,
  cracks: 3, spread: 360, direction: 34, angleJitter: 68,
  maxLength: 3010, lengthFalloff: 0.65, speed: 11, speedFalloff: 0.7,
  maxDepth: 1, maxCracks: 12, branchChance: 0.2, branchAngle: 153, branchAngleJitter: 5,
  forkSymmetry: 1, minBranchSpacing: 165, stopOnHit: true,
  stepSize: 27.5, wander: 90, wanderWavelength: 680, jitter: 18.5, curl: 0, curlVariance: 25, radialPull: 0.45,
  lineWidth: 4.75, widthFalloff: 0.81, taper: 0.57, widthNoise: 0, minWidth: 4, junctionBlob: 1.75,
  showLines: true, lineColor: '#796947',
  driftSpeed: 0, driftSpread: 23, impactFalloff: 0, spin: 4, tumble: 1.3, depthDrift: 0.3, driftEase: 60, gravity: 0.017,
  anchorLargest: false, shardEdges: true, render3d: true, thickness: 20,
  finalLength: '14:00', previewLength: '0:10', firstLanding: '4:31', lastLanding: '8:22', goldDone: '13:26', coats: 4, dryPause: 0,
  lacquerWidth: 11.2, lacquerLumps: 0.52, lacquerFlow: 7.8, lacquerEdge: 1, lacquerTaper: 0.78, lacquerPools: 4.1,
  lacquerGrain: 0.31, lostPieces: 2220, lacquerColor: '#ab8b42', lacquerShine: '#d1ca88', lacquerGloss: 2,
  lacquerRelief: 0.26, lacquerLight: 117, crackFade: 0,
};

/** The demo page's own starting point (and what "Reset all" goes back to): Lumpy 6, in kintsugi mode. */
export const APP_DEFAULTS: Params = {
  ...DEFAULTS, ...LUMPY_6,
  canvasWidth: 1920, canvasHeight: 1080, canvasPadding: 20, mediaFit: 'cover', mediaScale: 1.43,
  kintsugiMode: true, playbackSpeed: 0.25, autoLoop: false, holdSeconds: 2, replayOnEdit: false,
};

export const PRESETS: Record<string, Partial<Params>> = {
  Default: {},
  'Lumpy 6': LUMPY_6,
  'Single line': {
    cracks: 2, spread: 360, angleJitter: 12, branchChance: 0, maxLength: 3000, speed: 8,
    wander: 22, wanderWavelength: 260, jitter: 16, stepSize: 2.5, curlVariance: 4,
    lineWidth: 3.5, widthNoise: 0.7, taper: 0.15, junctionBlob: 0,
  },
  'Forked branch': {
    cracks: 2, spread: 360, angleJitter: 30, branchChance: 0.45, branchAngle: 50, branchAngleJitter: 20,
    forkSymmetry: 0.2, maxDepth: 2, lengthFalloff: 0.35, maxLength: 2200, speed: 7,
    wander: 18, wanderWavelength: 160, jitter: 11, stepSize: 3, curlVariance: 6,
    lineWidth: 2.6, widthNoise: 0.3, taper: 0.75, junctionBlob: 0.8,
  },
  'Flowing river': {
    cracks: 2, spread: 360, angleJitter: 40, branchChance: 0.2, branchAngle: 70, branchAngleJitter: 15,
    forkSymmetry: 1, maxDepth: 2, lengthFalloff: 0.85, maxLength: 2000, speed: 6,
    wander: 45, wanderWavelength: 520, jitter: 0, stepSize: 4, curlVariance: 14,
    lineWidth: 4, widthFalloff: 0.85, widthNoise: 0.08, taper: 0.3, junctionBlob: 2.6,
  },
  'Cellular web': {
    cracks: 4, spread: 360, angleJitter: 30, branchChance: 1.6, branchAngle: 80, branchAngleJitter: 20,
    forkSymmetry: 0.15, maxDepth: 9, maxCracks: 700, lengthFalloff: 0.92, speedFalloff: 0.96,
    maxLength: 1400, speed: 7, minBranchSpacing: 45, stopOnHit: true,
    wander: 22, wanderWavelength: 240, jitter: 4, stepSize: 4, curlVariance: 12,
    lineWidth: 2.6, widthFalloff: 0.9, widthNoise: 0.45, taper: 0.25, junctionBlob: 1.8,
  },
  'Impact fan': {
    originX: 0.75, originY: 0.35,
    cracks: 12, spread: 110, direction: 180, angleJitter: 6, branchChance: 0.3, branchAngle: 14,
    branchAngleJitter: 8, forkSymmetry: 0.6, maxDepth: 2, maxCracks: 90, lengthFalloff: 0.6, maxLength: 1500,
    speed: 9, speedFalloff: 0.9, wander: 6, wanderWavelength: 300, jitter: 4, stepSize: 4,
    curl: 0, curlVariance: 6, radialPull: 0.3, stopOnHit: false,
    lineWidth: 1.8, widthNoise: 0.3, taper: 0.8, junctionBlob: 0.6,
  },
  Starburst: { ...STARBURST, originX: 0.229, originY: 0.486 },
  // Starburst from low-left, lines hidden: shards hang in place and barely turn
  'Suspended shards': {
    ...STARBURST, originX: 0.37, originY: 0.815,
    showLines: false, lineColor: '#000000',
    mediaFit: 'cover', mediaScale: 1.43,
    driftSpeed: 0, driftSpread: 0, impactFalloff: 0, spin: 0.7, tumble: 0.6, depthDrift: 0.09,
    driftEase: 120, gravity: 0, anchorLargest: false, shardEdges: true,
  },
  // torn cloth: shards barely push apart and just fall away as they come loose
  'Falling cloth': {
    ...STARBURST, originX: 0.5, originY: 0.3,
    mediaFit: 'cover', mediaScale: 1.43,
    driftSpeed: 0.01, driftSpread: 10, impactFalloff: 0, spin: 1.2, tumble: 2.5, depthDrift: 0.02,
    driftEase: 60, gravity: 0.02, anchorLargest: false, shardEdges: true,
  },
  // two gold cracks from the left edge, dense branching, shards drift slowly apart
  'Gold veins': {
    seed: 64216, originX: 0, originY: 0.15,
    cracks: 2, spread: 360, direction: -140, angleJitter: 19,
    maxLength: 1590, lengthFalloff: 0.38, speed: 6, speedFalloff: 0.85, maxDepth: 6, maxCracks: 400,
    branchChance: 2.25, branchAngle: 31, branchAngleJitter: 16, forkSymmetry: 0, minBranchSpacing: 30,
    stopOnHit: true, stepSize: 2.9, wander: 45, wanderWavelength: 350, jitter: 13.5,
    curl: 0, curlVariance: 4, radialPull: 0,
    lineWidth: 2.65, widthFalloff: 0.7, taper: 0.22, widthNoise: 0.43, minWidth: 0.4, junctionBlob: 1.95,
    showLines: true, lineColor: '#f4c867',
    mediaFit: 'cover', mediaScale: 1.43,
    driftSpeed: 0.065, driftSpread: 0, impactFalloff: 0, spin: 0.7, depthDrift: 0.09,
    driftEase: 120, gravity: 0, anchorLargest: false, shardEdges: true,
  },
  'Pyrex arcs': {
    originX: 0.2, originY: 0.8,
    cracks: 14, spread: 100, direction: -40, angleJitter: 5, branchChance: 0.5, branchAngle: 35,
    branchAngleJitter: 15, forkSymmetry: 0.4, maxDepth: 3, lengthFalloff: 0.55, maxLength: 1800,
    speed: 10, speedFalloff: 0.8, wander: 8, wanderWavelength: 400, jitter: 2, stepSize: 4,
    curl: 11, curlVariance: 5, radialPull: 0, stopOnHit: true,
    lineWidth: 1.6, widthNoise: 0.25, taper: 0.6, junctionBlob: 1,
  },
};

export type PresetName = keyof typeof PRESETS;

/** Random shape params layered over `P` ("Surprise me"). */
export function surpriseValues(P: Params, r: () => number = Math.random): Params {
  const pick = (a: number, b: number) => a + (b - a) * r();
  return {
    ...P,
    seed: Math.floor(r() * 100000),
    cracks: Math.round(pick(1, 10)),
    spread: r() < 0.6 ? 360 : Math.round(pick(40, 200)),
    direction: Math.round(pick(-180, 180)),
    angleJitter: Math.round(pick(0, 40)),
    maxLength: Math.round(pick(600, 2500)),
    lengthFalloff: +pick(0.3, 0.95).toFixed(2),
    maxDepth: Math.round(pick(0, 8)),
    branchChance: +pick(0, 2.5).toFixed(2),
    branchAngle: Math.round(pick(10, 95)),
    branchAngleJitter: Math.round(pick(0, 30)),
    forkSymmetry: +r().toFixed(2),
    stopOnHit: r() < 0.75,
    stepSize: +pick(2, 8).toFixed(1),
    wander: Math.round(pick(0, 50)),
    wanderWavelength: Math.round(pick(80, 600)),
    jitter: +pick(0, 15).toFixed(1),
    curl: r() < 0.3 ? +pick(-30, 30).toFixed(1) : 0,
    curlVariance: +pick(0, 20).toFixed(1),
    lineWidth: +pick(1.2, 5).toFixed(2),
    taper: +pick(0, 0.9).toFixed(2),
    widthNoise: +pick(0, 0.7).toFixed(2),
    junctionBlob: +pick(0, 3).toFixed(2),
  };
}
