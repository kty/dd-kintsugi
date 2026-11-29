export type MediaFit = 'contain' | 'cover';

export const DEFAULTS = {
  seed: 7,
  originX: 0.5,
  originY: 0.5,

  // shape: how the impact starts
  cracks: 5, // primary cracks from the impact point
  spread: 360, // angular range they fan out over (deg)
  direction: 0, // centre of the fan (deg)
  angleJitter: 15, // randomness of the starting angles (deg)

  // growth
  maxLength: 900, // length of a primary crack (px)
  lengthFalloff: 0.6, // child length multiplier per generation
  speed: 6, // primary crack speed (px / frame)
  speedFalloff: 0.85, // child speed multiplier per generation
  maxDepth: 4, // max branching generations
  maxCracks: 400,

  // branching
  branchChance: 1.2, // expected branches per 100px
  branchAngle: 45, // deg
  branchAngleJitter: 15,
  forkSymmetry: 0.3, // 0 = side branch, 1 = symmetric Y fork
  minBranchSpacing: 30, // px between branches on one crack
  stopOnHit: true, // cracks terminate when they reach another crack (T-junctions → cells)

  // path character
  stepSize: 4, // segment length (px) — bigger = more angular
  wander: 25, // low-frequency meander amplitude (deg)
  wanderWavelength: 220, // px per meander
  jitter: 6, // high-frequency per-step roughness (deg)
  curl: 0, // constant bend (deg / 100px), sweeping arcs
  curlVariance: 10, // per-crack random bend (deg / 100px)
  radialPull: 0, // steer away from impact point

  // look
  lineWidth: 3,
  widthFalloff: 0.7, // child width relative to parent at the branch point
  taper: 0.7, // thinning toward crack tips
  widthNoise: 0.4, // lumpy thickness, like hand-applied lacquer
  minWidth: 0.4,
  junctionBlob: 1.4, // pooling at junctions
  showLines: true, // false = cracks only cut, never drawn
  lineColor: '#ffffff',

  // porcelain (dropped image / video) + shards
  mediaFit: 'contain' as MediaFit,
  mediaScale: 0.85,
  driftSpeed: 0.08, // px per sim frame
  driftSpread: 25, // deg of randomness around "away from impact"
  impactFalloff: 0.6, // far shards get less push
  spin: 4, // deg per 100 sim frames
  depthDrift: 0.15, // shards float toward / away from camera
  driftEase: 120, // sim frames to reach full drift speed
  driftTime: 900, // sim frames shards keep drifting after the last crack
  anchorLargest: false, // keep the biggest piece in place
  shardEdges: true, // shards carry their crack edges

  // playback
  playbackSpeed: 0.25, // sim frames per 1/60 s (log slider in the GUI)
  autoLoop: false,
  holdSeconds: 2,
  replayOnEdit: false,
};

export type Params = typeof DEFAULTS;
export type ParamKey = keyof Params;

export const isParamKey = (k: unknown): k is ParamKey => typeof k === 'string' && k in DEFAULTS;

export const LOOK_KEYS = new Set<ParamKey>([
  'lineWidth', 'widthFalloff', 'taper', 'widthNoise', 'minWidth', 'junctionBlob', 'showLines', 'lineColor',
]);
export const PLAYBACK_KEYS = new Set<ParamKey>(['playbackSpeed', 'autoLoop', 'holdSeconds', 'replayOnEdit']);
export const DRIFT_KEYS = new Set<ParamKey>([
  'driftSpeed', 'driftSpread', 'impactFalloff', 'spin', 'depthDrift', 'driftEase', 'driftTime', 'anchorLargest', 'shardEdges',
]);

/** Presets only describe crack shape: these survive a preset switch. */
const KEEP_ON_PRESET: ParamKey[] = [...PLAYBACK_KEYS, ...DRIFT_KEYS, 'mediaFit', 'mediaScale', 'showLines', 'lineColor'];

export const pick = (P: Params, keys: Iterable<ParamKey>): Partial<Params> =>
  Object.fromEntries([...keys].map((k) => [k, P[k]]));

/** Full param set for switching to a preset while keeping playback/drift/look choices. */
export const presetValues = (P: Params, preset: Partial<Params>): Params => ({
  ...DEFAULTS,
  ...pick(P, KEEP_ON_PRESET),
  seed: P.seed,
  ...preset,
});

const STORAGE_KEY = 'kintsugi-params-v1';

export function loadParams(): Params {
  const P = { ...DEFAULTS };
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null') as Partial<Params> | null;
    if (saved) for (const k of Object.keys(DEFAULTS) as ParamKey[]) if (k in saved) (P as Record<ParamKey, unknown>)[k] = saved[k];
  } catch {}
  return P;
}

export function saveParams(P: Params): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(P));
  } catch {}
}

/** Overwrite P in place with `vals`, falling back to defaults for anything missing. */
export function assignParams(P: Params, vals: Partial<Params>): void {
  for (const k of Object.keys(DEFAULTS) as ParamKey[]) {
    (P as Record<ParamKey, unknown>)[k] = k in vals ? vals[k] : DEFAULTS[k];
  }
}
