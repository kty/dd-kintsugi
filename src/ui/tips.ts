// Plain-language hover help for every control in the pane.
// d = what it does, hi = turning it up, lo = turning it down.

export interface Tip {
  /** what it does */
  d: string;
  /** turning it up */
  hi?: string;
  /** turning it down */
  lo?: string;
}

export const TIPS: Record<string, Tip> = {
  // presets (controls added by tweakpane-plus, matched by label or title)
  preset: { d: 'Load a preset. Built-in ones change only the crack shape. Ones you saved bring back the whole look. Playback settings always stay as they are.' },
  name: { d: 'The name to save the current settings under.' },
  Save: { d: 'Save every current setting as a preset, under the name above.' },
  Update: { d: 'Overwrite the selected preset with the current settings.' },
  Remove: { d: 'Delete the selected preset. Built-in ones cannot be removed.' },
  Export: { d: 'Download all presets as presets.json, to keep or share. Drop a .json file on the window to load one back.' },

  // canvas
  canvasWidth: { d: 'Width of the picture in pixels. The canvas keeps this size whatever the window size, and is scaled to fit on screen.', hi: 'wider picture, cracks look shorter relative to it', lo: 'narrower picture' },
  canvasHeight: { d: 'Height of the picture in pixels. The canvas keeps this size whatever the window size, and is scaled to fit on screen.', hi: 'taller picture', lo: 'shorter picture' },
  canvasPadding: { d: 'Empty space kept around the canvas on screen. Click inside it to start cracks right at the edge. Does not change the picture itself.', hi: 'more room around the canvas', lo: 'canvas fills the area (0)' },
  orientation: { d: 'Landscape is wider than tall, portrait is taller than wide. Switching swaps width and height.' },

  // actions (buttons, keyed by title)
  '▶ Replay  (space)': { d: 'Grow the same cracks again from the first moment of impact.' },
  '🎲 New seed  (r)': { d: 'Same settings, new random roll. You get a different crack pattern of the same kind.' },
  '✨ Surprise me': { d: 'Randomise most shape settings at once. Good for finding happy accidents.' },
  '📋 Copy params': { d: 'Copy every setting as text so you can paste it back in chat.' },
  '🎲 New seed': { d: 'Same settings, new random roll. You get a different crack pattern of the same kind.' },
  '📥 Paste params': { d: 'Apply settings copied with Copy params, here or in the other app.' },
  'Reset all': { d: 'Put every setting back to its starting value. ⌘Z brings them back.' },

  // impact
  seed: { d: 'The dice roll behind all the randomness. Same seed and settings always give the exact same cracks.' },
  originX: { d: 'Where the hit lands, left to right.', hi: 'further right', lo: 'further left' },
  originY: { d: 'Where the hit lands, top to bottom.', hi: 'lower down', lo: 'higher up' },
  cracks: { d: 'How many main cracks shoot out from the hit point.', hi: 'a busy star of cracks', lo: 'a few, or just one line' },
  spread: { d: 'How wide the fan of main cracks opens, in degrees. 360 is a full circle.', hi: 'cracks go every way', lo: 'cracks all head roughly one way' },
  direction: { d: 'Which way the fan points when it is not a full circle. 0 is right, 90 is down.' },
  angleJitter: { d: 'How unevenly the main cracks are spaced around the fan.', hi: 'messy, clumped spacing', lo: 'neat, even spokes' },

  // growth
  maxLength: { d: 'How far a main crack can travel before it stops by itself.', hi: 'long cracks that cross the whole surface', lo: 'short cracks that stay near the hit' },
  lengthFalloff: { d: 'How long a branch is compared to the crack it grew from.', hi: 'branches nearly as long as their parent', lo: 'short little offshoots' },
  speed: { d: 'How fast a crack tip moves through the surface. Branches with different speeds race each other.', hi: 'that crack wins races and reaches further first', lo: 'slower tips, which other cracks can cut off' },
  speedFalloff: { d: 'How fast a branch grows compared to its parent.', hi: 'branches keep up with the main crack', lo: 'branches lag behind and finish later' },
  maxDepth: { d: 'How many generations of branches are allowed: branches of branches of branches…', hi: 'deep, tree-like detail', lo: 'only main cracks (0) or a few simple splits' },
  maxCracks: { d: 'A safety cap on the total number of cracks.', hi: 'lets dense webs grow fully', lo: 'stops early, keeps the pattern sparse' },

  // branching
  branchChance: { d: 'How often a crack splits, per 100 pixels travelled.', hi: 'lots of splitting, dense web', lo: 'few or no branches, clean lines' },
  branchAngle: { d: 'How sharply a branch turns away from its parent.', hi: 'branches peel off almost sideways', lo: 'branches run nearly alongside the parent' },
  branchAngleJitter: { d: 'How much each branch angle varies from the one above.', hi: 'unpredictable branch angles', lo: 'every branch leaves at the same angle' },
  forkSymmetry: { d: 'How many splits are a "Y" (the crack divides in two) instead of a side shoot.', hi: 'mostly Y forks, like a river delta', lo: 'mostly side branches off a main line' },
  minBranchSpacing: { d: 'The minimum gap along a crack between two branches.', hi: 'branches spaced out', lo: 'branches can bunch up close together' },
  stopOnHit: { d: 'When on, a crack stops where it runs into another crack. That creates the closed cells which become shards. When off, cracks pass through each other.' },

  // line character
  stepSize: { d: 'How long each straight piece of a crack is before it can change direction.', hi: 'angular, zig-zaggy and straight-edged', lo: 'smooth and finely detailed' },
  wander: { d: 'How much a crack slowly meanders off its course.', hi: 'big lazy S-curves', lo: 'cracks go straight' },
  wanderWavelength: { d: 'How long each meander wave is.', hi: 'long gentle bends', lo: 'tight, frequent wiggles' },
  jitter: { d: 'Small sharp kinks along the line, like a real fracture.', hi: 'rough and jagged', lo: 'clean and smooth' },
  curl: { d: 'A steady bend applied to every crack, in degrees per 100 px. Negative bends the other way.', hi: 'cracks curve into arcs or spirals', lo: 'no steady bending (0)' },
  curlVariance: { d: 'How much the bend differs from crack to crack.', hi: 'each crack curves its own way', lo: 'all cracks bend the same' },
  radialPull: { d: 'How strongly cracks are steered to point straight away from the hit.', hi: 'a clean starburst of rays', lo: 'cracks roam freely' },

  // look
  showLines: { d: 'Draw the crack lines. Turn off to see only the shards splitting apart, with no visible lines.' },
  lineColor: { d: 'Colour of the crack lines and junction blobs.' },
  lineWidth: { d: 'Thickness of the main cracks.', hi: 'bold, heavy lines', lo: 'hairline cracks' },
  widthFalloff: { d: 'How thick a branch is compared to its parent.', hi: 'branches as bold as the trunk', lo: 'branches get thin fast' },
  taper: { d: 'How much a crack thins out toward its tip.', hi: 'tips fade to a point', lo: 'same thickness end to end' },
  widthNoise: { d: 'Random swelling and thinning along each line.', hi: 'lumpy, hand-made lines', lo: 'even, uniform lines' },
  minWidth: { d: 'The thinnest any line is allowed to get.', hi: 'faint branches stay visible', lo: 'tips can thin out to almost nothing' },
  junctionBlob: { d: 'Size of the little pools where cracks meet or split, like gold collecting in a joint.', hi: 'big round blobs', lo: 'no blobs (0)' },

  // porcelain
  file: { d: 'The image or video currently used as the porcelain surface.' },
  '🖼 Load image / video…  (or drop)': { d: 'Pick an image or video to crack. You can also drag a file onto the canvas.' },
  '✕ Clear media': { d: 'Remove the image or video and go back to plain lines on black.' },
  mediaFit: { d: 'contain: the whole picture is visible. cover: the picture fills the screen and its edges get cropped.' },
  mediaScale: { d: 'How big the picture is on screen.', hi: 'bigger, may spill off screen', lo: 'smaller, with more black around it' },
  driftSpeed: { d: 'How fast broken shards float away once they come loose.', hi: 'shards fly apart', lo: 'shards barely move (0 = stay put)' },
  driftSpread: { d: 'How far each shard\'s direction strays from "straight away from the hit".', hi: 'shards scatter every which way', lo: 'everything pushes outward from the hit' },
  impactFalloff: { d: 'How much slower shards far from the hit move than ones close to it.', hi: 'only shards near the hit really move', lo: 'near and far shards move at the same speed' },
  render3d: { d: 'Draw the shards as real 3D slabs that can tilt, turn and move toward you. Off: the old flat look.' },
  thickness: { d: 'How thick each shard is. You see the edge when a piece tilts.', hi: 'chunky slabs', lo: 'paper-thin pieces' },
  spin: { d: 'How fast shards turn flat on the screen, like a wheel, as they float.', hi: 'pieces spin around', lo: 'shards keep their angle' },
  tumble: { d: 'How fast shards tip over in 3D, showing their edge and back. Only with 3D shards on.', hi: 'pieces flip and tumble', lo: 'pieces stay facing you' },
  gravity: { d: 'Pulls loose shards down, so they fall like torn cloth instead of floating away.', hi: 'shards drop fast', lo: 'no pull (0 = float in zero gravity)' },
  depthDrift: { d: 'Shards float slightly toward or away from you, so they grow or shrink.', hi: 'strong 3D floating feel', lo: 'everything stays flat' },
  driftEase: { d: 'How gently a shard starts moving once it breaks free, in sim frames.', hi: 'slow, soft start', lo: 'jumps to full speed immediately' },
  anchorLargest: { d: 'Keep the biggest piece fixed in place while everything else drifts off it.' },
  shardEdges: { d: 'Loose shards carry their crack lines with them. Off: lines stay only where the porcelain is still whole.' },

  // playback
  slowmo: { d: 'How fast the animation plays. ×1 is normal, fractions are slow motion.', hi: 'faster', lo: 'painfully slow' },
  progress: { d: 'How far through the animation you are. Drag it to scrub back and forth; the animation holds still while you drag.' },
  paused: { d: 'Stops the clock, so the picture stays where it is. The seek slider still moves it. Toggle with p.' },
  kintsugiMode: { d: 'Plays the break backwards: the pieces fly home, and gold lacquer is laid on each seam as soon as both its pieces are back, coat after coat, until it is whole. Toggle with k. Always shown in 3D.' },
  take: { d: 'Which length plays here and gets recorded. Preview squeezes the whole video into the preview length, with every part in the same proportion, so you can judge it in seconds; final is the real thing.' },
  finalLength: { d: 'The finished video\'s length, hold included: type it as minutes:seconds (14:00), or as 90s, 2 min.' },
  previewLength: { d: 'The preview\'s length: the same video, squeezed short to judge it quickly.' },
  startAt: { d: 'When the pieces start coming in, on the final video\'s clock (0:15). Before it the frame is empty. 0:00 starts straight away.' },
  firstLanding: { d: 'When the first piece lands, on the final video\'s clock (2:00). Before it, the pieces are still flying in from far away. A preview squeezes it in proportion.' },
  lastLanding: { d: 'When the last piece lands (12:00). Between the first and the last landing the pieces come home, and each seam starts its gold as soon as both its pieces are back, so landing and gold overlap.' },
  goldDone: { d: 'When the last coat of gold is done (15:00). The gold flows just fast enough to finish by then; the finished piece holds still from here to the end.' },
  timing: { d: 'When each part starts and ends, for the length that plays now, and how fast the gold flows to get every coat done in time.' },
  coats: { d: 'How many layers of lacquer go on each seam. Every coat makes the gold wider and more raised. More coats in the same time make the gold run faster.', hi: 'thick, heavily built-up gold', lo: 'one thin coat' },
  dryPause: { d: 'The wait after each coat while it dries, as a share of the coat itself: 1 waits as long as the coat took to lay.', hi: 'long pauses, the layers come in steps', lo: 'wet on wet, coats follow each other without a break' },
  lacquerWidth: { d: 'How wide one coat of lacquer is laid down, in pixels.', hi: 'broad gold bands', lo: 'fine gold threads' },
  lacquerLumps: { d: 'How uneven the lacquer is along a seam, as if laid by hand.', hi: 'swelling and thinning bands', lo: 'even width all along' },
  lacquerFlow: { d: 'How far the lacquer runs and smooths over the crack under it. Also fills where seams meet.', hi: 'soft, flowing, river-like shapes that ignore small zigzags', lo: 'gold follows every little kink of the crack' },
  lacquerEdge: { d: 'Where the edge of the gold sits on the spreading lacquer.', hi: 'tight gold, only the thickest part', lo: 'gold spreads wide over the pieces' },
  lacquerPools: { d: 'How far the lacquer webs across the corners where cracks meet, filling them with curved fillets, deeper in sharp corners than wide ones.', hi: 'broad webbed joins', lo: 'cracks just cross (0)' },
  lacquerTaper: { d: 'How much the lacquer follows the crack under it: thick on the main cracks, fine on branches, thinning to a point at the tips.', hi: 'strong contrast between trunks and twigs', lo: 'the same width everywhere (0)' },
  lacquerGrain: { d: 'Fine raggedness along the lacquer\'s edge, like a hand-laid line seen up close.', hi: 'rough, nicked edges', lo: 'perfectly smooth edges (0)' },
  lostPieces: { d: 'Pieces smaller than this area (in square pixels) are lost: they never fly back, and their hole fills with lacquer, as kintsugi fills a missing chip.', hi: 'more and bigger holes filled with gold', lo: 'every piece comes back (0)' },
  goldLook: { d: 'A ready-made gold surface, after real pieces: flat brushed leaf, a polished inlay sunk in the seam, a smooth flush strip, raised crinkled leaf, powder, a polished bead. Classic is the first, emboss-like shading, to compare. Sets only the gold surface settings below; edit any and it shows (custom).' },
  lacquerShading: { d: 'Metal: the gold reflects a studio around it, with a real section, texture and shadow. Classic: the first look, lit like an emboss, kept to compare. Only gold, highlight, gloss, relief and light direction apply to classic.' },
  lacquerRoughness: { d: 'How polished the gold is: how sharp the studio lights look in it.', hi: 'satin to matte, soft broad sheen', lo: 'mirror polish, crisp bright reflections' },
  lacquerElevation: { d: 'How high the key light stands over the piece, in degrees.', hi: 'light from overhead, short shadows', lo: 'raking light, long shadows, every bump shows' },
  lacquerSweep: { d: 'How far the studio turns over the whole video, in degrees. The highlights glide along the gold as it goes on, which is what makes metal look like metal in motion.', hi: 'more movement', lo: 'still light (0)' },
  lacquerHeight: { d: 'How far the gold stands above the pieces, in pixels. Below 0 it sits sunk in the seam, below the surface, its wall shading it. Thin lines stand lower than wide ones, as a liquid would.', hi: 'thick raised beads', lo: 'flush inlay (around 0) or sunk in the seam (below 0)' },
  lacquerShoulder: { d: 'How far in from its edge the gold reaches full height, in pixels.', hi: 'round, domed section', lo: 'flat top with a crisp edge' },
  lacquerRim: { d: 'A raised lip along the gold\'s edge, where the lacquer dried first.', hi: 'pronounced lip', lo: 'no lip (0)' },
  lacquerRipple: { d: 'Slow waves in the lacquer\'s surface, which break up its reflections.', hi: 'wavy, hand-laid surface', lo: 'perfectly smooth (0)' },
  lacquerBrush: { d: 'Brush streaks running along the gold.', hi: 'strongly streaked', lo: 'no streaks (0)' },
  lacquerPowder: { d: 'Gold powder sprinkled on the lacquer: fine grains that glint and twinkle as the light moves.', hi: 'dense, sparkly powder', lo: 'none (0)' },
  lacquerLeaf: { d: 'Gold leaf: crinkled sheets, each at its own tilt, with dark specks where the leaf tore.', hi: 'heavily crinkled, torn leaf', lo: 'none (0)' },
  lacquerPatina: { d: 'Patches of warmer, darker or paler gold, rougher or smoother, as wear and age leave it.', hi: 'patchy, aged gold', lo: 'even, new gold (0)' },
  lacquerTexture: { d: 'The size of the ripple, streaks, powder grains and leaf sheets.', hi: 'larger, coarser texture', lo: 'finer texture' },
  lacquerShadow: { d: 'The shadow the raised gold casts on the pieces and on itself, or a sunk gold\'s wall casts on it.', hi: 'deep shadows', lo: 'none (0)' },
  lacquerBase: { d: 'The colour of the urushi lacquer under the gold, which shows along its edge and where leaf tore.' },
  lacquerBaseEdge: { d: 'How wide the dark urushi shows along the gold\'s edge, in pixels.', hi: 'a clear dark outline', lo: 'none (0)' },
  lacquerColor: { d: 'The colour of the gold.' },
  lacquerShine: { d: 'The colour the gold turns at grazing angles and in its brightest glints (metal), or of its highlights (classic).' },
  lacquerGloss: { d: 'How bright the lights the gold reflects are.', hi: 'brilliant, bright gold', lo: 'dim, subdued gold' },
  lacquerRelief: { d: 'Classic shading only: how raised and rounded the gold looks. Metal uses height and shoulder.', hi: 'thick, bulging beads', lo: 'flat gold paint (0)' },
  lacquerLight: { d: 'Which way the light falls on the gold, in degrees. 0 is from the right, 90 from the top.' },
  crackFade: { d: 'How strongly the crack lines show in kintsugi mode, under and around the gold.', hi: 'cracks as bright as set in Look (1)', lo: 'cracks hidden (0)' },
  designMode: { d: 'Shows the finished crack pattern at once, with drift, spin and gravity off so the pieces stay together. Every edit redraws instantly. Toggle with d.' },
  replayOnEdit: { d: 'When on, changing a setting restarts the animation from the hit. When off, you see the finished result immediately.' },
  autoLoop: { d: 'When finished, wait a moment, roll a new seed and play again. Endless screensaver mode.' },
  holdSeconds: { d: 'How long to pause on the finished picture before auto loop starts the next one.', hi: 'longer pause', lo: 'jump straight to the next' },

  // stats
  statCracks: { d: 'How many cracks (main ones and all branches) were made.' },
  statSegments: { d: 'How many small straight pieces make up all the cracks.' },
  statFrames: { d: 'How long the cracking takes, in simulation frames (60 per second at ×1).' },
  statShards: { d: 'How many closed pieces broke off and can drift.' },
};

/** Structural view of a Tweakpane blade: folders have children, bindings a key, buttons a title, other blades a label. */
interface BladeLike {
  element: HTMLElement;
  children?: BladeLike[];
  key?: string;
  title?: string;
  label?: string;
}

const esc = (s: string) => s.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]!);

const tipHtml = (t: Tip) =>
  `<div>${esc(t.d)}</div>` +
  (t.hi ? `<div class="mt-1 text-neutral-400"><b class="font-semibold text-neutral-200">↑</b> ${esc(t.hi)}</div>` : '') +
  (t.lo ? `<div class="mt-1 text-neutral-400"><b class="font-semibold text-neutral-200">↓</b> ${esc(t.lo)}</div>` : '');

export function attachTips(root: BladeLike, container: HTMLElement, tips: Record<string, Tip> = TIPS) {
  const tip = document.createElement('div');
  tip.className =
    'pointer-events-none fixed z-10 max-w-[260px] rounded-md border border-neutral-700 bg-neutral-900 px-2.5 py-2 ' +
    'font-sans text-xs/[1.45] text-neutral-200 opacity-0 transition-opacity duration-100 data-on:opacity-100';
  document.body.appendChild(tip);
  let timer = 0;

  const show = (el: HTMLElement, t: Tip) => {
    clearTimeout(timer);
    timer = window.setTimeout(() => {
      tip.innerHTML = tipHtml(t);
      const r = el.getBoundingClientRect();
      tip.style.right = `${window.innerWidth - r.left + 8}px`;
      tip.dataset.on = '';
      const h = tip.offsetHeight;
      tip.style.top = `${Math.max(8, Math.min(window.innerHeight - h - 8, r.top + r.height / 2 - h / 2))}px`;
    }, 120);
  };
  const hide = () => { clearTimeout(timer); delete tip.dataset.on; };

  let attached = 0;
  const missing: string[] = [];
  const walk = (node: BladeLike) => {
    for (const api of node.children ?? []) {
      if (api.children) { walk(api); continue; }
      const k = api.key ?? api.title ?? api.label ?? '';
      const t = tips[k];
      if (!t) { missing.push(k); continue; }
      attached++;
      api.element.addEventListener('pointerenter', () => show(api.element, t));
      api.element.addEventListener('pointerleave', hide);
    }
  };
  walk(root);
  if (missing.length) console.warn('tooltips missing for:', missing);
  container.addEventListener('pointerleave', hide);
  window.addEventListener('pointerdown', hide, true);
  const dispose = () => {
    hide();
    container.removeEventListener('pointerleave', hide);
    window.removeEventListener('pointerdown', hide, true);
    tip.remove();
  };
  return { attached, missing, dispose };
}
