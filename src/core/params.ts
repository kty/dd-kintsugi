export type MediaFit = 'contain' | 'cover';

export const DEFAULTS = {
  // canvas: fixed render resolution (px), scaled to fit the window
  canvasWidth: 1920,
  canvasHeight: 1080,
  canvasPadding: 20, // screen px kept free around the canvas (display only)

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
  spin: 4, // deg per 100 sim frames (in-plane)
  tumble: 3, // deg per 100 sim frames (out-of-plane, 3D only)
  depthDrift: 0.15, // shards float toward / away from camera
  driftEase: 120, // sim frames to reach full drift speed
  gravity: 0, // downward pull on loose shards (px / sim frame²)
  anchorLargest: false, // keep the biggest piece in place
  shardEdges: true, // shards carry their crack edges
  render3d: true, // three.js slabs instead of the flat canvas
  thickness: 5, // shard slab thickness (px, 3D only)

  // crack design mode: the finished pattern, shards held in place, no animation
  designMode: false,

  // kintsugi mode: the break plays in reverse and gold lacquer seals each seam
  // as its two pieces meet, coat after coat (render/lacquer.ts, kintsugi/repair.ts)
  kintsugiMode: false,
  flySeconds: 8, // how long the pieces take to fly back together
  coats: 5, // layers of lacquer laid on each seam
  coatSeconds: 1.2, // one coat: the brush running along a seam
  coatPause: 0.6, // drying pause between coats
  lacquerWidth: 4.5, // width of one coat's stroke (px)
  lacquerLumps: 0.25, // uneven width along the seam
  lacquerFlow: 6, // how far the lacquer runs and smooths over the detail (px)
  lacquerEdge: 0.3, // where the edge of the lacquer sits: lower = spreads wider
  lacquerTaper: 1, // how much the lacquer follows the crack's own width: thick trunks, fine branches
  lacquerPools: 2, // how far the lacquer webs across the corners where seams meet
  lacquerGrain: 0.35, // fine raggedness of the lacquer's edge
  lostPieces: 250, // pieces smaller than this (px²) are lost: their hole is filled with lacquer
  lacquerColor: '#c99a2e',
  lacquerShine: '#fff1c2', // highlight colour
  lacquerGloss: 0.45, // highlight strength
  lacquerRelief: 0.4, // how raised and rounded the lacquer looks
  lacquerLight: 135, // where the light comes from (deg, 0 = right, 90 = top)
  crackFade: 0.15, // crack lines in kintsugi mode (0 = hidden, 1 = as set in Look)

  // playback
  playbackSpeed: 0.25, // sim frames per 1/60 s (log slider in the GUI)
  autoLoop: false,
  holdSeconds: 2,
  replayOnEdit: false,
};

export type Params = typeof DEFAULTS;
export type ParamKey = keyof Params;

export const LOOK_KEYS = new Set<ParamKey>([
  'lineWidth', 'widthFalloff', 'taper', 'widthNoise', 'minWidth', 'junctionBlob', 'showLines', 'lineColor',
]);
export const PLAYBACK_KEYS = new Set<ParamKey>(['playbackSpeed', 'autoLoop', 'holdSeconds', 'replayOnEdit', 'designMode', 'kintsugiMode']);

/** Kintsugi mode's timing and the lacquer's look: replay the repair, no re-simulating. */
export const KINTSUGI_KEYS = new Set<ParamKey>([
  'flySeconds', 'coats', 'coatSeconds', 'coatPause', 'lacquerWidth', 'lacquerLumps', 'lacquerFlow', 'lacquerEdge',
  'lacquerTaper', 'lacquerPools', 'lacquerGrain', 'lostPieces', 'lacquerColor', 'lacquerShine', 'lacquerGloss', 'lacquerRelief', 'lacquerLight', 'crackFade',
]);

/** Drift values that hold every shard at rest: what crack design mode renders with. */
export const FROZEN_DRIFT = { driftSpeed: 0, gravity: 0, spin: 0, tumble: 0, depthDrift: 0 } satisfies Partial<Params>;
export const DRIFT_KEYS = new Set<ParamKey>([
  'driftSpeed', 'driftSpread', 'impactFalloff', 'spin', 'tumble', 'depthDrift', 'driftEase', 'gravity', 'anchorLargest', 'shardEdges',
]);

/** Change the 3D scene itself: rebuild the slabs, keep the simulation. */
export const SCENE_3D_KEYS = new Set<ParamKey>(['render3d', 'thickness']);

export const CANVAS_KEYS = new Set<ParamKey>(['canvasWidth', 'canvasHeight']);
export const CANVAS_MIN = 64;
export const CANVAS_MAX = 8192;
export const clampCanvasDim = (v: number) => Math.max(CANVAS_MIN, Math.min(CANVAS_MAX, Math.round(+v || 0)));

const isParamValue = (k: ParamKey, v: unknown): boolean => {
  if (k === 'mediaFit') return v === 'contain' || v === 'cover';
  if (k === 'lineColor' || k === 'lacquerColor' || k === 'lacquerShine') return typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v);
  return typeof v === typeof DEFAULTS[k] && (typeof v !== 'number' || Number.isFinite(v));
};

/** Params that no longer exist: ignored in older "Copy params" text. */
const REMOVED_KEYS = new Set(['driftTime']);

/**
 * Reads "Copy params" text (all params, or a subset). Returns null unless it is a
 * JSON object in which every key is a known param with a value of the right kind.
 */
export function parseParams(text: string): Partial<Params> | null {
  let json: unknown;
  try { json = JSON.parse(text); } catch { return null; }
  if (!json || typeof json !== 'object' || Array.isArray(json)) return null;
  const entries = Object.entries(json).filter(([k]) => !REMOVED_KEYS.has(k));
  const valid = entries.length > 0 && entries.every(([k, v]) => Object.hasOwn(DEFAULTS, k) && isParamValue(k as ParamKey, v));
  return valid ? (Object.fromEntries(entries) as Partial<Params>) : null;
}

/** Presets only describe crack shape: these survive a preset switch. */
const KEEP_ON_PRESET = new Set<ParamKey>([...PLAYBACK_KEYS, ...KINTSUGI_KEYS, ...DRIFT_KEYS, ...CANVAS_KEYS, ...SCENE_3D_KEYS, 'canvasPadding', 'mediaFit', 'mediaScale', 'showLines', 'lineColor']);

/**
 * A built-in preset as a patch: every shape param it doesn't name goes back to
 * its default, while playback/drift/look choices and the seed stay as they are.
 */
export const presetPatch = (preset: Partial<Params>): Partial<Params> => ({
  ...Object.fromEntries(
    (Object.keys(DEFAULTS) as ParamKey[])
      .filter((k) => k !== 'seed' && !KEEP_ON_PRESET.has(k))
      .map((k) => [k, DEFAULTS[k]]),
  ),
  ...preset,
});

// Settings saved before tweakpane-plus took over storage. Read once, into the
// starting values, until the kit has a session of its own; then dropped.
const LEGACY_STORAGE_KEY = 'kintsugi-params-v1';
export const PANE_ID = 'kintsugi';

export function initialParams(): Params {
  const P = structuredClone(DEFAULTS);
  try {
    if (localStorage.getItem(`tweakpane-plus:${PANE_ID}:session`)) {
      localStorage.removeItem(LEGACY_STORAGE_KEY);
      return P;
    }
    const saved = JSON.parse(localStorage.getItem(LEGACY_STORAGE_KEY) || 'null') as Partial<Params> | null;
    if (saved) for (const k of Object.keys(DEFAULTS) as ParamKey[]) if (k in saved) (P as Record<ParamKey, unknown>)[k] = saved[k];
  } catch {}
  return P;
}
