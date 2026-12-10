# Handoff: make the crack sim importable as a package

From the `droga-do-installation` repo (the Droga Do website), 2026-11-29. To be turned into
a ticket here.

## Why

The installation's projector gets a **Shatter**: its Video Fabric (a 16:9 sheet of dots
showing a video) breaks along a dd-kintsugi crack pattern into **Shards**. Each Shard
moves as one rigid body, using this repo's drift model. Played backwards, the Shards fly back
together into an unbroken Fabric.

The installation will **run this repo's sim itself**, live, from params and a seed. It will
not play back a baked export. The point is to iterate on the crack pattern quickly, in both
apps, with one params object between them. So this repo needs to become a package the
installation can import: the sim, the motion and a sim-only panel.

Proof of concept: quick and dirty is fine. Nothing here needs to be polished for other users.

## How the installation will consume it

- `package.json`: `"dd-kintsugi": "github:kty/dd-kintsugi#main"`. pnpm's lockfile pins
  whatever commit `main` was at install time. The installation moves forward with
  `pnpm update dd-kintsugi`, and later pins to a tag (`#v0.1.0`).
- Local dev: an env var in the installation's `.env.local`
  (`KINTSUGI_SRC=/Users/tomoki/dev/dd-kintsugi/src`) makes its Vite alias the package to
  this working copy. Saving a sim file here hot-reloads the projector.
- Cloudflare's build will fetch the package with a read-only GitHub token. That setup
  belongs to the installation and is out of scope here.
- The package is consumed as **TypeScript source**, with no build step. Vite compiles it.

## What to change here

### 1. A package entry point

Add a `src/package.ts` (or similar) and point `package.json` at it:

```json
"exports": {
  ".": "./src/package.ts",
  "./panel": "./src/ui/simPanel.ts"
}
```

It re-exports: `simulate`, `buildShards`, `simplePolygons`, `driftPose`, `isReleased`,
`tumbleOf`, the new `shardPose3D` (see 3), `DEFAULTS`, `PRESETS`, the `Params` /
`SimParams` / `DriftParams` / `Face` / `Shards` / `SimResult` types, and whatever is needed to
parse pasted params JSON (the function behind Ctrl/Cmd+V).

Two things are needed for the entry to work from another repo:

- **No `@/` imports in anything the entry reaches.** `@/` would resolve against the
  *installation's* `src/`, not this one. Use relative imports in `src/sim`, `src/core`,
  `src/render/porcelain.ts` (or the file `driftPose` ends up in) and the sim panel. This
  repo's own app can keep `@/` elsewhere.
- **No DOM in the sim.** `buildShards` creates a `Path2D` per Face (`shards.ts`, `f.path`).
  Move that into the 2D renderer (build it lazily there, e.g. a `WeakMap<Face, Path2D>`).
  The installation's Vitest runs in Node, where `Path2D` does not exist. No three.js in
  the entry either.

### 2. Keep the pure functions pure

`driftPose(P, f, t)` and `tumbleOf(seed, f)` already are. Make sure they are reachable
without pulling in the 2D canvas renderer: split them out of `render/porcelain.ts` into
e.g. `src/sim/drift.ts` if needed.

### 3. `shardPose3D`: the 3D pose as a pure function

`Porcelain3D.update()` (`render/porcelain3d.ts`, around lines 187–203) works out each
loose Shard's 3D transform inline: position `(cx + p.x, -(cy + p.y), z)`, with `z` derived
from `p.depth` and the camera distance `D`, and the rotation `qSpin * qTumble`. Pull it into
a pure function the installation can call per Shard, per frame:

```ts
shardPose3D(P: Porcelain3DParams, f: Face, t: number, seed: number, D: number)
  => { x: number; y: number; z: number; qx: number; qy: number; qz: number; qw: number }
```

Plain numbers, with no `THREE.Quaternion` in the signature, so the entry stays free of
three.js. Document the frame it returns: world units = canvas px, y up, plane at z = 0,
the pivot at the Face centroid. `D` is the camera distance at which z = 0 maps 1:1 onto the
canvas. The installation will pass its own value. `Porcelain3D.update()` then calls this
function, so both apps share one implementation.

### 4. A sim-only panel

The installation's projector mounts this repo's panel **beside its own tuning panel**, so a
knob added here shows up there for free. Export a variant of `createControls` that builds
only the sim's sections into a given container:

- **In:** Impact, Growth, Branching, Line character, the drift knobs from "Porcelain &
  shards" (`DRIFT_KEYS` plus `tumble`), the seed, Actions limited to *New seed*,
  *Surprise me*, *Copy params* and paste params, and Presets.
- **Out:** Canvas, Look, media loading, Playback, Stats, 3D render toggles.

Its handlers are the installation's: it passes callbacks for "params changed (cracks need
re-simulating)" and "drift params changed (no rebuild needed)". The existing key
classification (`DRIFT_KEYS` etc.) already makes this split. Give it its own pane id so its
saved state does not collide with this app's panel.

The params object stays **the same shape as this app's `Params`**, so Copy params here
and paste there (and back) just works.

## Contract the installation relies on

- `simulate(P, W, H, bounds)` then `buildShards(sim, rng)` are deterministic for a given
  params and seed. The installation calls them with `W, H` = its Fabric's 16:9 frame in
  canvas px (e.g. 1920 × 1080) and normalises to 0–1 itself.
- Each `Face` gives the installation: its polygons via `simplePolygons(f)` (canvas px,
  y down; outer rings and holes), `cx, cy`, `release` (sim frames, `Infinity` = never
  loose), and the personality fields `driftPose` reads.
- The installation maps its Shatter progress 0–1 onto sim time from 0 to a tuned end time,
  and needs nothing else from `settleTime` or the exit logic.

## Later, not now

- **Seams.** The installation will want to draw the crack lines over its dots (the
  kintsugi lacquer). The segment data (`sim.segs` with `t0, t1` and widths) is already in
  `SimResult`. Just don't make it harder to reach. No work needed now.
- Collisions or real physics replacing the closed-form drift: `shardPose3D` is the seam
  where that would go.

## Done when

- `import { simulate, buildShards, shardPose3D } from 'dd-kintsugi'` works from another
  Vite + TS project with no aliases configured, and in Node (Vitest).
- `import { createSimPanel } from 'dd-kintsugi/panel'` mounts the sim-only panel into a
  given element.
- This app looks and behaves exactly as before, with the 2D and 3D renderers using the
  extracted functions.
- Pushed to `main`.
