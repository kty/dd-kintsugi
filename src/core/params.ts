export type MediaFit = 'contain' | 'cover';
/** How the gold is shaded: 'metal' reflects a studio around it; 'classic' is the first, emboss-like look, kept to compare. */
export type LacquerShading = 'metal' | 'classic';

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
  // timing: the whole video's length, and moments on its clock (typed for the
  // final video; a preview squeezes them in proportion). The gold's speed is
  // worked out so the last coat is done when the gold is due.
  take: 'preview' as 'preview' | 'final', // which length plays and records
  finalLength: '1:00', // m:ss, the finished video
  previewLength: '0:10', // m:ss, the same video squeezed short to judge it
  startAt: '0:00', // m:ss, the pieces start coming in: before it, the frame is empty
  firstLanding: '0:14', // m:ss, the first piece lands: before it, they are still flying in
  lastLanding: '0:23', // m:ss, the last piece lands
  goldDone: '0:54', // m:ss, the last coat is done; the finished piece holds still after it
  coats: 5, // layers of lacquer laid on each seam
  dryPause: 0.3, // pause between coats, × one coat's run (0 = wet on wet)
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
  // the gold's surface (render/lacquerShader.ts): 'metal' shading only, except the light
  lacquerShading: 'metal' as LacquerShading,
  lacquerHeight: 2.5, // how far the gold stands above the pieces (px); below 0 it sits sunk in the seam
  lacquerShoulder: 7, // how far in from the edge the gold reaches its full height (px): small = flat top, sharp edge
  lacquerRim: 0, // a raised lip along the edge, where the lacquer dried first
  lacquerRoughness: 0.3, // 0 = mirror polish, 1 = matte, satin in between
  lacquerElevation: 40, // how high the light stands over the piece (deg): low = long shadows, raking highlights
  lacquerSweep: 0, // how far the studio turns over the whole video (deg): highlights glide along the gold
  lacquerRipple: 0.2, // slow waves in the lacquer's surface
  lacquerBrush: 0.15, // brush streaks running along the gold
  lacquerPowder: 0, // gold powder: fine glints that twinkle as the light moves
  lacquerLeaf: 0, // gold leaf: crinkled sheets, with dark specks where the leaf tore
  lacquerPatina: 0.2, // patches of warmer, paler, duller gold
  lacquerTexture: 1, // size of the ripple, streaks, powder and leaf
  lacquerShadow: 0.5, // shadow the raised gold casts on the pieces and on itself
  lacquerBase: '#3a1a0e', // the dark urushi lacquer under the gold
  lacquerBaseEdge: 0.6, // how wide the dark lacquer shows along the gold's edge (px)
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
export const PLAYBACK_KEYS = new Set<ParamKey>(['playbackSpeed', 'autoLoop', 'holdSeconds', 'replayOnEdit', 'designMode', 'kintsugiMode', 'take']);

/**
 * The gold's surface: how it is shaded, not where it lies. Changing one only
 * re-shades; the lacquer map stays as it is. What a gold look (LACQUER_LOOKS) sets.
 */
export const LACQUER_SURFACE_KEYS = new Set<ParamKey>([
  'lacquerShading', 'lacquerColor', 'lacquerShine', 'lacquerGloss', 'lacquerRelief', 'lacquerLight',
  'lacquerHeight', 'lacquerShoulder', 'lacquerRim', 'lacquerRoughness', 'lacquerElevation', 'lacquerSweep',
  'lacquerRipple', 'lacquerBrush', 'lacquerPowder', 'lacquerLeaf', 'lacquerPatina', 'lacquerTexture',
  'lacquerShadow', 'lacquerBase', 'lacquerBaseEdge',
]);

/** Kintsugi mode's timing and the lacquer's look: replay the repair, no re-simulating. */
export const KINTSUGI_KEYS = new Set<ParamKey>([
  'finalLength', 'previewLength', 'startAt', 'firstLanding', 'lastLanding', 'goldDone', 'coats', 'dryPause', 'lacquerWidth', 'lacquerLumps', 'lacquerFlow', 'lacquerEdge',
  'lacquerTaper', 'lacquerPools', 'lacquerGrain', 'lostPieces', 'lacquerColor', 'lacquerShine', 'lacquerGloss', 'lacquerRelief', 'lacquerLight', 'crackFade',
  ...LACQUER_SURFACE_KEYS,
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

const COLOR_KEYS = new Set<ParamKey>(['lineColor', 'lacquerColor', 'lacquerShine', 'lacquerBase']);
const CLOCK_KEYS = new Set<ParamKey>(['finalLength', 'previewLength', 'startAt', 'firstLanding', 'lastLanding', 'goldDone']);
/** Clock params that can be 0:00: a moment, not a length. */
const ZERO_CLOCK_KEYS = new Set<ParamKey>(['startAt']);

/**
 * A length as people type it, in seconds: "14:00", "1:02:03", "90", "90s",
 * "2 min", "1.5m". Null if it isn't one.
 */
export function clockSeconds(v: string | number): number | null {
  if (typeof v === 'number') return Number.isFinite(v) && v > 0 ? v : null;
  const t = v.trim().toLowerCase();
  let s: number;
  if (/^\d+(\.\d+)?(:\d{1,2}(\.\d+)?){1,2}$/.test(t)) s = t.split(':').reduce((acc, part) => acc * 60 + Number(part), 0);
  else {
    const m = /^(\d+(?:\.\d+)?)\s*(h|hours?|m|mins?|minutes?|s|secs?|seconds?)?$/.exec(t);
    if (!m) return null;
    const unit = m[2]?.[0];
    s = Number(m[1]) * (unit === 'h' ? 3600 : unit === 'm' ? 60 : 1);
  }
  return s > 0 && Number.isFinite(s) ? s : null;
}

/** Seconds as m:ss (h:mm:ss past an hour), tenths kept when there are any. */
export function formatClock(seconds: number): string {
  const tenths = Math.round(seconds * 10);
  const whole = Math.floor(tenths / 10), frac = tenths % 10;
  const h = Math.floor(whole / 3600), m = Math.floor((whole % 3600) / 60), sec = whole % 60;
  const ss = String(sec).padStart(2, '0') + (frac ? `.${frac}` : '');
  return h ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`;
}

/** A pasted value as the param's own kind, or undefined if it can't be one. */
function asParamValue(k: ParamKey, v: unknown): unknown {
  if (k === 'mediaFit') return v === 'contain' || v === 'cover' ? v : undefined;
  if (k === 'take') return v === 'preview' || v === 'final' ? v : undefined;
  if (k === 'lacquerShading') return v === 'metal' || v === 'classic' ? v : undefined;
  if (CLOCK_KEYS.has(k)) {
    const s = typeof v === 'number' || typeof v === 'string' ? clockSeconds(v) : null;
    if (s === null && ZERO_CLOCK_KEYS.has(k) && (v === 0 || (typeof v === 'string' && /^\s*0+(\.0+)?(:0+(\.0+)?){0,2}\s*s?\s*$/.test(v)))) return '0:00';
    return s === null ? undefined : formatClock(s);
  }
  if (COLOR_KEYS.has(k)) {
    const m = typeof v === 'string' && /^\s*#?([0-9a-f]{6}|[0-9a-f]{3})\s*$/i.exec(v);
    if (!m) return undefined;
    const hex = m[1]!.length === 3 ? [...m[1]!].map((c) => c + c).join('') : m[1]!;
    return `#${hex.toLowerCase()}`;
  }
  switch (typeof DEFAULTS[k]) {
    case 'number': {
      const n = typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' ? Number(v) : NaN;
      return Number.isFinite(n) ? n : undefined;
    }
    case 'boolean':
      if (typeof v === 'boolean') return v;
      if (v === 'true' || v === 1) return true;
      if (v === 'false' || v === 0) return false;
      return undefined;
    default:
      return typeof v === typeof DEFAULTS[k] ? v : undefined;
  }
}

/** Params that no longer exist: ignored in older "Copy params" text. */
const REMOVED_KEYS = new Set(['driftTime', 'coatSeconds', 'flySeconds', 'flowSpeed', 'coatPause']);

/**
 * Older params set kintsugi timing as shares of the length (reassemble,
 * holdEnd). Turned into the moments that replaced them, as near as can be
 * told without the sim: the first piece used to land a little under half way
 * through the reassembly share, the last a little before its end.
 */
function oldTiming(obj: Record<string, unknown>): Record<string, unknown> {
  const { reassemble, holdEnd, ...rest } = obj;
  if (typeof reassemble !== 'number' && typeof holdEnd !== 'number') return obj;
  if ('firstLanding' in obj || 'lastLanding' in obj || 'goldDone' in obj) return rest;
  const length = clockSeconds(typeof obj.finalLength === 'string' || typeof obj.finalLength === 'number' ? obj.finalLength : DEFAULTS.finalLength) ?? 60;
  const share = typeof reassemble === 'number' ? Math.min(1, Math.max(0.02, reassemble)) : 0.4;
  const hold = typeof holdEnd === 'number' ? Math.min(0.9, Math.max(0, holdEnd)) : 0.1;
  const at = (f: number) => formatClock(Math.round(length * f));
  return { ...rest, firstLanding: at(share * 0.45), lastLanding: at(share * 0.85), goldDone: at(1 - hold) };
}

/** JSON as people paste it: maybe in a code block, with comments, trailing commas or bare keys. */
function looseJson(text: string): unknown {
  const from = text.indexOf('{'), to = text.lastIndexOf('}');
  if (from < 0 || to < from) return undefined;
  const body = text.slice(from, to + 1);
  try { return JSON.parse(body); } catch {}
  const tidy = body
    .replace(/\/\*[\s\S]*?\*\//g, '') // /* comments */
    .replace(/(^|[^:"'])\/\/.*$/gm, '$1') // // comments (not inside a URL)
    .replace(/[“”]/g, '"') // curly quotes
    .replace(/'([^'\n]*)'/g, (_, t: string) => JSON.stringify(t)) // 'single quotes'
    .replace(/([{,]\s*)([A-Za-z_$][\w$]*)\s*:/g, '$1"$2":') // bare keys
    .replace(/,\s*([}\]])/g, '$1'); // trailing commas
  try { return JSON.parse(tidy); } catch { return undefined; }
}

const isRecord = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const knownCount = (o: Record<string, unknown>) => Object.keys(o).filter((k) => Object.hasOwn(DEFAULTS, k)).length;

/** The object in the paste that holds the params: the top level, or one nested in it (a saved preset, say). */
function paramsObject(json: unknown, depth = 0): Record<string, unknown> | null {
  if (!isRecord(json)) return null;
  let best: Record<string, unknown> | null = knownCount(json) > 0 ? json : null;
  if (depth < 3) {
    for (const v of Object.values(json)) {
      const inner = paramsObject(v, depth + 1);
      if (inner && knownCount(inner) > (best ? knownCount(best) : 0)) best = inner;
    }
  }
  return best;
}

/**
 * Reads "Copy params" text forgivingly: all params or a few, from this
 * version or another, even slightly broken JSON. Keeps every known param with
 * a usable value (numbers as text are read as numbers) and lists the rest in
 * `ignored`. Null only when nothing in it is a param.
 */
export function readParams(text: string): { params: Partial<Params>; ignored: string[] } | null {
  const obj = paramsObject(looseJson(text));
  if (!obj) return null;
  const params: Record<string, unknown> = {}, ignored: string[] = [];
  for (const [k, v] of Object.entries(oldTiming(obj))) {
    if (REMOVED_KEYS.has(k)) continue;
    const value = Object.hasOwn(DEFAULTS, k) ? asParamValue(k as ParamKey, v) : undefined;
    if (value === undefined) ignored.push(k);
    else params[k] = value;
  }
  return Object.keys(params).length ? { params: params as Partial<Params>, ignored } : null;
}

/** readParams without the list of what it left out. */
export const parseParams = (text: string): Partial<Params> | null => readParams(text)?.params ?? null;

/** The note after a paste: what was taken, and what wasn't. */
export function pasteNote(read: ReturnType<typeof readParams>): string {
  if (!read) return 'No params found in the clipboard';
  const n = read.ignored.length;
  if (!n) return 'Params pasted';
  const names = read.ignored.slice(0, 3).join(', ') + (n > 3 ? ` and ${n - 3} more` : '');
  return `Params pasted; skipped ${names}`;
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

export function initialParams(base: Params = DEFAULTS): Params {
  const P = structuredClone(base);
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
