// How far each point of the gold is from the gold's edge, in canvas pixels:
// what the metal gold's section is shaped from (lacquerShader.ts). Worked out
// on the GPU by jump flooding over the lacquer map, at canvas resolution, then
// softened a little so a thin line's middle is round, not a crease. Rendered
// with whatever renderer draws the scene (this app's or a host's); its render
// target and clear settings are put back after.

import * as THREE from 'three';
import { BLUR_FRAG, DIST_FRAG, FLOOD_FRAG, FULLSCREEN_VERT, SEED_FRAG } from './lacquerShader';

/** Distances are found up to this far (canvas px); further in, the gold is flat anyway. */
const CAP = 96;

export class LacquerDistance {
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly quad: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  private readonly seed: THREE.ShaderMaterial;
  private readonly flood: THREE.ShaderMaterial;
  private readonly dist: THREE.ShaderMaterial;
  private readonly blur: THREE.ShaderMaterial;
  private a: THREE.WebGLRenderTarget | null = null;
  private b: THREE.WebGLRenderTarget | null = null;
  private out: THREE.WebGLRenderTarget | null = null;
  /** placeholder until the first update: no gold anywhere */
  private readonly empty = new THREE.DataTexture(new Uint8Array(4), 1, 1);
  private key = '';

  constructor(private readonly renderer: THREE.WebGLRenderer) {
    const mk = (fragmentShader: string, uniforms: Record<string, THREE.IUniform>) =>
      new THREE.ShaderMaterial({ vertexShader: FULLSCREEN_VERT, fragmentShader, uniforms, depthTest: false, depthWrite: false });
    this.seed = mk(SEED_FRAG, {
      uMap: { value: null }, uTexel: { value: new THREE.Vector2() }, uLevel: { value: 0.1 }, uGrain: { value: 0 },
    });
    this.flood = mk(FLOOD_FRAG, { uPrev: { value: null }, uSize: { value: new THREE.Vector2() }, uStep: { value: 1 } });
    this.dist = mk(DIST_FRAG, { uPrev: { value: null }, uSize: { value: new THREE.Vector2() }, uScale: { value: 1 }, uCap: { value: CAP } });
    this.blur = mk(BLUR_FRAG, { uPrev: { value: null }, uSize: { value: new THREE.Vector2() }, uDir: { value: new THREE.Vector2() } });
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.seed);
    this.quad.frustumCulled = false;
    this.scene.add(this.quad);
    this.empty.needsUpdate = true;
  }

  /** The distances: red = canvas px from the gold's edge, inside it (0 outside); green = to the gold, outside it. */
  get texture(): THREE.Texture {
    return this.out?.texture ?? this.empty;
  }

  /** Forget the last result: the map changed. */
  invalidate(): void { this.key = ''; }

  /**
   * Works the distances out again for the lacquer map `map` (what
   * LacquerPainter painted), cut at `level` with `grain` raggedness, over a
   * W×H canvas. Skipped when nothing it depends on changed since last time.
   */
  update(map: THREE.Texture, mapW: number, mapH: number, level: number, grain: number, W: number, H: number): void {
    const w = Math.max(1, Math.round(W)), h = Math.max(1, Math.round(H));
    const key = `${level}|${grain}|${w}|${h}|${mapW}|${mapH}`;
    if (key === this.key) return;
    this.key = key;
    this.ensureTargets(w, h);

    const r = this.renderer;
    const before = { target: r.getRenderTarget(), autoClear: r.autoClear };
    r.autoClear = false;

    const su = this.seed.uniforms;
    su.uMap!.value = map;
    (su.uTexel!.value as THREE.Vector2).set(1 / Math.max(1, mapW), 1 / Math.max(1, mapH));
    su.uLevel!.value = level;
    su.uGrain!.value = grain;
    let src = this.a!, dst = this.b!;
    this.pass(this.seed, src);

    const size = new THREE.Vector2(w, h);
    let step = 1;
    while (step * 2 <= CAP) step *= 2;
    const steps: number[] = [];
    for (let s = step; s >= 1; s = Math.floor(s / 2)) steps.push(s);
    steps.push(1); // one more single step mends JFA's rare misses
    for (const s of steps) {
      const u = this.flood.uniforms;
      u.uPrev!.value = src.texture;
      (u.uSize!.value as THREE.Vector2).copy(size);
      u.uStep!.value = s;
      this.pass(this.flood, dst);
      [src, dst] = [dst, src];
    }

    const du = this.dist.uniforms;
    du.uPrev!.value = src.texture;
    (du.uSize!.value as THREE.Vector2).copy(size);
    this.pass(this.dist, dst);
    [src, dst] = [dst, src];

    // two rounds of a gaussian, taps 2 px apart (sigma ≈ 4 px): rounds the
    // crease down a line's middle, and where it forks at a junction
    const bu = this.blur.uniforms;
    (bu.uSize!.value as THREE.Vector2).copy(size);
    for (let round = 0; round < 2; round++) {
      bu.uPrev!.value = src.texture;
      (bu.uDir!.value as THREE.Vector2).set(2, 0);
      this.pass(this.blur, dst);
      bu.uPrev!.value = dst.texture;
      (bu.uDir!.value as THREE.Vector2).set(0, 2);
      const into = round === 1 ? this.out! : src;
      this.pass(this.blur, into);
    }

    r.autoClear = before.autoClear;
    r.setRenderTarget(before.target);
  }

  private pass(mat: THREE.ShaderMaterial, target: THREE.WebGLRenderTarget) {
    this.quad.material = mat;
    this.renderer.setRenderTarget(target);
    this.renderer.render(this.scene, this.camera);
  }

  private ensureTargets(w: number, h: number) {
    if (this.a && this.a.width === w && this.a.height === h) return;
    this.disposeTargets();
    // pixel coordinates need full floats past 2048 px; half floats where the GPU can't render to floats
    const float = this.renderer.extensions.has('EXT_color_buffer_float');
    const flood = { type: float ? THREE.FloatType : THREE.HalfFloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false, generateMipmaps: false };
    this.a = new THREE.WebGLRenderTarget(w, h, flood);
    this.b = new THREE.WebGLRenderTarget(w, h, flood);
    this.out = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, generateMipmaps: false });
  }

  private disposeTargets() {
    this.a?.dispose(); this.b?.dispose(); this.out?.dispose();
    this.a = this.b = this.out = null;
  }

  dispose(): void {
    this.disposeTargets();
    for (const m of [this.seed, this.flood, this.dist, this.blur]) m.dispose();
    this.quad.geometry.dispose();
    this.empty.dispose();
  }
}
