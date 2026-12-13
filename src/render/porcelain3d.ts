// Minimal three.js renderer for porcelain mode. Every shard (intact or loose)
// is a thin extruded slab textured with the media; loose ones get a full 3D
// transform (translate xyz + spin + tumble).
//
// World units = logical canvas pixels, y up (world y = -canvas y), porcelain
// plane at z = 0. The camera is placed so z = 0 maps 1:1 onto the canvas, so
// at rest the 3D view matches the flat 2D one exactly.
//
// Hooks for later:
//  - lighting: front caps use MeshBasicMaterial; swap for MeshStandardMaterial
//    (+ normal / roughness maps) in makeMaterials(); geometry already has
//    normals and media UVs on every vertex.
//  - collisions: each shard keeps its outline (`poly`, local coords) and its
//    transform lives in `pos` / `quat`, so a physics step can own those
//    instead of the closed-form drift (shardPose3D in sim/drift.ts).

import * as THREE from 'three';
import { DEG } from '../core/random';
import type { Rect } from '../media';
import { simplePolygons, type Face, type Shards } from '../sim/shards';
import { shardPose3D, type Porcelain3DParams } from '../sim/drift';
import type { Params } from '../core/params';
import { LACQUER_VERT, LACQUER_FRAG, LACQUER_FRAG_CLASSIC } from './lacquerShader';
import { LacquerDistance } from './lacquerDistance';

export type LacquerLook = Pick<Params,
  'coats' | 'lacquerEdge' | 'lacquerGrain' | 'lacquerColor' | 'lacquerShine' | 'lacquerGloss' | 'lacquerRelief' | 'lacquerLight'
  | 'lacquerShading' | 'lacquerHeight' | 'lacquerShoulder' | 'lacquerRim' | 'lacquerRoughness' | 'lacquerElevation' | 'lacquerSweep'
  | 'lacquerRipple' | 'lacquerBrush' | 'lacquerPowder' | 'lacquerLeaf' | 'lacquerPatina' | 'lacquerTexture' | 'lacquerShadow'
  | 'lacquerBase' | 'lacquerBaseEdge'>;

type LacquerMesh = THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;

const FOV = 30;

export interface Shard3D {
  f: Face;
  obj: THREE.Group;
  geo: THREE.ExtrudeGeometry;
  /** main outline (simple polygon) in local (centroid-relative, y-up) coords */
  poly: THREE.Vector2[];
  pos: THREE.Vector3;
  quat: THREE.Quaternion;
}

export interface BuildOptions {
  thickness: number;
  seed: number;
}

export class Porcelain3D {
  /**
   * What draws the scene: its own, on a canvas placed after the line canvas,
   * or the host's (see `KintsugiStage`), which renders into a target instead.
   */
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(FOV, 1, 1, 10000);
  shards: Shard3D[] = [];

  private W = 0;
  private H = 0;
  private camDist = 1;
  private mediaTex: THREE.Texture | null = null;
  private mediaEl: HTMLImageElement | HTMLVideoElement | THREE.Texture | null = null;
  private lineTex: THREE.CanvasTexture | null = null;
  private mats: { body: THREE.Material[]; lines: THREE.Material[] } | null = null;
  /** seed of the current build: picks each shard's tumble (tumbleOf) */
  private seed = 0;
  /** kintsugi mode's gold: a sheet over the whole canvas, drawn where the lacquer map says so */
  private lacquer: { mesh: LacquerMesh; tex: THREE.CanvasTexture; metal: THREE.ShaderMaterial; classic: THREE.ShaderMaterial } | null = null;
  /** the metal gold's distance from its edge, worked out from the lacquer map */
  private lacquerDist: LacquerDistance | null = null;
  private lineOpacity = 1;
  private bodiesShown = true;
  private readonly ownsRenderer: boolean;

  constructor(private lineCanvas: HTMLCanvasElement, renderer?: THREE.WebGLRenderer) {
    this.ownsRenderer = !renderer;
    this.renderer = renderer ?? new THREE.WebGLRenderer({ antialias: true });
    if (this.ownsRenderer) {
      this.renderer.setClearColor(0x000000, 1);
      const el = this.renderer.domElement;
      el.id = 'gl';
      // sits in the same grid cell as the 2D canvas; clicks fall through to it
      Object.assign(el.style, { gridArea: '1 / 1', pointerEvents: 'none', display: 'none' });
      lineCanvas.after(el);
    }

    this.scene.add(new THREE.AmbientLight(0xffffff, 0.9));
    const sun = new THREE.DirectionalLight(0xffffff, 2.2);
    sun.position.set(-0.5, 0.8, 1);
    this.scene.add(sun);
  }

  /** W×H logical canvas, dpr backing-store scale, css display size. */
  resize(W: number, H: number, dpr: number, cssW: string, cssH: string): void {
    const el = this.renderer.domElement;
    el.style.width = cssW;
    el.style.height = cssH;
    if (W === this.W && H === this.H && dpr === this.renderer.getPixelRatio()) return;
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(W, H, false);
    this.setFrame(W, H);
  }

  /**
   * The logical canvas, W×H: where the camera stands so z = 0 maps one to
   * one onto it. All `resize` does when the renderer is the host's.
   */
  setFrame(W: number, H: number): void {
    this.W = W;
    this.H = H;
    const cam = this.camera;
    this.camDist = H / 2 / Math.tan((FOV / 2) * DEG);
    cam.aspect = W / H;
    cam.near = this.camDist * 0.05;
    cam.far = this.camDist * 6;
    cam.position.set(W / 2, -H / 2, this.camDist);
    cam.lookAt(W / 2, -H / 2, 0);
    cam.updateProjectionMatrix();
    this.fitLacquer();
  }

  private fitLacquer() {
    if (!this.lacquer) return;
    const { mesh } = this.lacquer;
    mesh.scale.set(this.W, this.H, 1);
    // just above the pieces at rest; a piece still flying in passes in front of it
    mesh.position.set(this.W / 2, -this.H / 2, 0.5);
  }

  /**
   * Shows kintsugi mode's lacquer, read from `map` (LacquerPainter.canvas), or
   * hides it (null).
   */
  setLacquer(map: HTMLCanvasElement | null): void {
    if (!map) {
      if (this.lacquer) this.lacquer.mesh.visible = false;
      return;
    }
    if (this.lacquer?.tex.image !== map) {
      this.releaseLacquer();
      const tex = new THREE.CanvasTexture(map);
      tex.colorSpace = THREE.NoColorSpace;
      tex.generateMipmaps = false;
      tex.minFilter = THREE.LinearFilter;
      const common = { uMap: { value: tex }, uTexel: { value: new THREE.Vector2() }, uGrain: { value: 0 }, uLevel: { value: 0.1 } };
      const classic = new THREE.ShaderMaterial({
        vertexShader: LACQUER_VERT,
        fragmentShader: LACQUER_FRAG_CLASSIC,
        transparent: true,
        depthWrite: false,
        uniforms: {
          ...common,
          uRelief: { value: 1 },
          uGloss: { value: 0.7 },
          uColor: { value: new THREE.Color() },
          uShine: { value: new THREE.Color() },
          uLight: { value: new THREE.Vector3(0, 0, 1) },
        },
      });
      this.lacquerDist ??= new LacquerDistance(this.renderer);
      this.lacquerDist.invalidate();
      const metal = new THREE.ShaderMaterial({
        vertexShader: LACQUER_VERT,
        fragmentShader: LACQUER_FRAG,
        transparent: true,
        depthWrite: false,
        uniforms: {
          ...common,
          uDist: { value: this.lacquerDist.texture },
          uCanvas: { value: new THREE.Vector2(1, 1) },
          uCamDist: { value: 1 },
          uHeight: { value: 1 }, uShoulder: { value: 4 }, uRim: { value: 0 }, uRough: { value: 0.3 }, uGloss: { value: 1 },
          uColor: { value: new THREE.Color() }, uShine: { value: new THREE.Color() }, uBase: { value: new THREE.Color() },
          uBaseEdge: { value: 0 },
          uL: { value: new THREE.Vector3(0, 0, 1) },
          uRipple: { value: 0 }, uBrush: { value: 0 }, uPowder: { value: 0 }, uLeaf: { value: 0 }, uPatina: { value: 0 },
          uScale: { value: 1 }, uShadow: { value: 0 },
        },
      });
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), metal);
      mesh.renderOrder = 1;
      this.scene.add(mesh);
      this.lacquer = { mesh, tex, metal, classic };
      this.fitLacquer();
    }
    this.lacquer.mesh.visible = true;
  }

  /**
   * The lacquer's look; `mapDirty` = the map was repainted since the last
   * call. `progress` is how far through the video this frame is (0..1): the
   * studio turns by `lacquerSweep` over it.
   */
  updateLacquer(L: LacquerLook, mapDirty: boolean, progress = 0.5): void {
    if (!this.lacquer) return;
    const { tex, mesh, metal, classic } = this.lacquer;
    if (mapDirty) { tex.needsUpdate = true; this.lacquerDist?.invalidate(); }
    const img = tex.image as HTMLCanvasElement;
    // the edge level counts in coats: a single coat already shows as a thin line
    const level = Math.max(0.004, L.lacquerEdge / Math.max(1, Math.round(L.coats)));
    // the material uniforms share uMap, uTexel, uGrain and uLevel
    const u = classic.uniforms;
    (u.uTexel!.value as THREE.Vector2).set(1 / Math.max(1, img.width), 1 / Math.max(1, img.height));
    u.uLevel!.value = level;
    u.uGrain!.value = L.lacquerGrain;

    if (L.lacquerShading === 'classic') {
      mesh.material = classic;
      u.uRelief!.value = L.lacquerRelief;
      u.uGloss!.value = L.lacquerGloss;
      (u.uColor!.value as THREE.Color).set(L.lacquerColor);
      (u.uShine!.value as THREE.Color).set(L.lacquerShine);
      const a = L.lacquerLight * DEG;
      (u.uLight!.value as THREE.Vector3).set(Math.cos(a), Math.sin(a), 1.1).normalize();
      return;
    }

    mesh.material = metal;
    const dist = this.lacquerDist!;
    if (mapDirty) tex.needsUpdate = true;
    // the distance pass reads the map from the GPU: upload a repainted one first
    if (tex.needsUpdate) this.renderer.initTexture(tex);
    dist.update(tex, img.width, img.height, level, L.lacquerGrain, this.W, this.H);
    const m = metal.uniforms;
    m.uDist!.value = dist.texture;
    (m.uCanvas!.value as THREE.Vector2).set(this.W, this.H);
    m.uCamDist!.value = this.camDist;
    m.uHeight!.value = L.lacquerHeight;
    m.uShoulder!.value = L.lacquerShoulder;
    m.uRim!.value = L.lacquerRim;
    m.uRough!.value = L.lacquerRoughness;
    m.uGloss!.value = L.lacquerGloss;
    (m.uColor!.value as THREE.Color).set(L.lacquerColor);
    (m.uShine!.value as THREE.Color).set(L.lacquerShine);
    (m.uBase!.value as THREE.Color).set(L.lacquerBase);
    m.uBaseEdge!.value = L.lacquerBaseEdge;
    m.uRipple!.value = L.lacquerRipple;
    m.uBrush!.value = L.lacquerBrush;
    m.uPowder!.value = L.lacquerPowder;
    m.uLeaf!.value = L.lacquerLeaf;
    m.uPatina!.value = L.lacquerPatina;
    m.uScale!.value = Math.max(0.05, L.lacquerTexture);
    m.uShadow!.value = L.lacquerShadow;
    const az = (L.lacquerLight + L.lacquerSweep * (Math.min(1, Math.max(0, progress)) - 0.5)) * DEG;
    const el = Math.min(89.5, Math.max(1, L.lacquerElevation)) * DEG;
    (m.uL!.value as THREE.Vector3).set(Math.cos(az) * Math.cos(el), Math.sin(az) * Math.cos(el), Math.sin(el));
  }

  private releaseLacquer() {
    if (!this.lacquer) return;
    this.scene.remove(this.lacquer.mesh);
    this.lacquer.mesh.geometry.dispose();
    this.lacquer.metal.dispose();
    this.lacquer.classic.dispose();
    this.lacquer.tex.dispose();
    this.lacquer = null;
  }

  /** How strongly the crack lines show on the pieces (kintsugi mode tones them down). */
  setLineOpacity(o: number): void {
    this.lineOpacity = Math.min(1, Math.max(0, o));
    const m = this.mats?.lines[0] as THREE.MeshBasicMaterial | undefined;
    if (m) { m.opacity = this.lineOpacity; m.visible = this.lineOpacity > 0; }
  }

  setVisible(v: boolean): void {
    if (this.ownsRenderer) this.renderer.domElement.style.display = v ? 'block' : 'none';
  }

  /**
   * Whether the pieces' porcelain shows (the default), or only what is drawn
   * on them, the crack lines, and the lacquer: an overlay, for a host that
   * draws the pieces itself.
   */
  setBodiesVisible(v: boolean): void {
    this.bodiesShown = v;
    if (this.mats) for (const m of new Set(this.mats.body)) m.visible = v;
  }

  private getMediaTex(media: HTMLImageElement | HTMLVideoElement | THREE.Texture): THREE.Texture {
    // a texture is the host's own, set up as it wants: used as it is, never disposed here
    if (media instanceof THREE.Texture) {
      if (this.mediaEl !== media) this.releaseMedia();
      this.mediaEl = media;
      return media;
    }
    if (this.mediaEl === media && this.mediaTex) return this.mediaTex;
    this.releaseMedia();
    this.mediaEl = media;
    const tex = media instanceof HTMLVideoElement ? new THREE.VideoTexture(media) : new THREE.Texture(media);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = this.renderer.capabilities.getMaxAnisotropy();
    tex.needsUpdate = true;
    return (this.mediaTex = tex);
  }

  private releaseMedia() {
    this.mediaTex?.dispose();
    this.mediaTex = null;
    this.mediaEl = null;
  }

  private makeMaterials(tex: THREE.Texture, rect: Rect) {
    // recreated on every build: the line canvas may have been reallocated at a new size
    this.lineTex?.dispose();
    const lineTex = (this.lineTex = new THREE.CanvasTexture(this.lineCanvas));
    lineTex.colorSpace = THREE.SRGBColorSpace;
    lineTex.generateMipmaps = false;
    lineTex.minFilter = THREE.LinearFilter;
    // geometry UVs span the media rect; remap them into the full-canvas line layer
    lineTex.repeat.set(rect.w / this.W, rect.h / this.H);
    lineTex.offset.set(rect.x / this.W, (this.H - rect.y - rect.h) / this.H);

    const hidden = new THREE.MeshBasicMaterial({ visible: false });
    const visible = this.bodiesShown;
    return {
      // ExtrudeGeometry groups after splitCaps(): 0 = front, 1 = sides, 2 = back
      body: [
        new THREE.MeshBasicMaterial({ map: tex, visible }),
        new THREE.MeshLambertMaterial({ color: 0xf1ede4, visible }),
        new THREE.MeshLambertMaterial({ color: 0xe6e1d6, visible }),
      ],
      lines: [
        new THREE.MeshBasicMaterial({
          map: lineTex, transparent: true, depthWrite: false,
          opacity: this.lineOpacity, visible: this.lineOpacity > 0,
          polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4,
        }),
        hidden,
        hidden,
      ],
    };
  }

  private disposeAll() {
    for (const s of this.shards) { this.scene.remove(s.obj); s.geo.dispose(); }
    this.shards = [];
    if (this.mats) for (const m of new Set([...this.mats.body, ...this.mats.lines])) m.dispose();
    this.mats = null;
  }

  /** rect = media rect on the logical canvas. A texture as media is the host's: used as it is. */
  build(sh: Shards | null, media: HTMLImageElement | HTMLVideoElement | THREE.Texture | null, rect: Rect | null, opts: BuildOptions): void {
    this.disposeAll();
    this.seed = opts.seed;
    if (!sh || !media || !rect) return;
    const mats = (this.mats = this.makeMaterials(this.getMediaTex(media), rect));
    const depth = Math.max(0.01, opts.thickness);

    for (const f of sh.faces) {
      const toLocal = (p: { x: number; y: number }) => new THREE.Vector2(p.x - f.cx, f.cy - p.y);
      const polys = simplePolygons(f);
      if (!polys.length) continue;
      const shapes = polys.map((p) => {
        const shape = new THREE.Shape(p.outer.map(toLocal));
        for (const hole of p.holes) shape.holes.push(new THREE.Path(hole.map(toLocal)));
        return shape;
      });
      const poly = polys[0]!.outer.map(toLocal);
      const geo = new THREE.ExtrudeGeometry(shapes, { depth, bevelEnabled: false, curveSegments: 1 });
      geo.translate(0, 0, -depth); // front cap at z = 0
      splitCaps(geo);
      setMediaUVs(geo, f, rect);

      const obj = new THREE.Group();
      obj.add(new THREE.Mesh(geo, mats.body));
      obj.add(new THREE.Mesh(geo, mats.lines));
      obj.position.set(f.cx, -f.cy, 0);
      this.scene.add(obj);

      this.shards.push({
        f, obj, geo, poly,
        pos: obj.position,
        quat: obj.quaternion,
      });
    }
  }

  /** Same drift model as the 2D renderer, plus z translation and out-of-plane tumble (shardPose3D). */
  update(t: number, P: Porcelain3DParams, exits: Float64Array): void {
    for (const s of this.shards) {
      const f = s.f;
      s.obj.visible = t < exits[f.id]!;
      const p = shardPose3D(P, f, t, this.seed, this.camDist);
      s.pos.set(p.x, p.y, p.z);
      s.quat.set(p.qx, p.qy, p.qz, p.qw);
    }
  }

  /** A paused video was seeked: upload its new frame on the next render. */
  refreshMedia(): void {
    if (this.mediaTex) this.mediaTex.needsUpdate = true;
  }

  /**
   * Draws the scene: on its own canvas, or into `target` (cleared first to
   * `clear`, transparent by default). Whatever the renderer had set, target
   * and clear colour, is put back after.
   */
  render(linesDirty: boolean, target?: THREE.WebGLRenderTarget, clear: { color: THREE.ColorRepresentation; alpha: number } = { color: 0x000000, alpha: 0 }): void {
    if (linesDirty && this.lineTex) this.lineTex.needsUpdate = true;
    if (!target) { this.renderer.render(this.scene, this.camera); return; }
    const r = this.renderer;
    const before = { target: r.getRenderTarget(), color: r.getClearColor(new THREE.Color()), alpha: r.getClearAlpha(), autoClear: r.autoClear };
    r.setRenderTarget(target);
    r.setClearColor(clear.color, clear.alpha);
    r.clear();
    r.autoClear = false;
    r.render(this.scene, this.camera);
    r.autoClear = before.autoClear;
    r.setClearColor(before.color, before.alpha);
    r.setRenderTarget(before.target);
  }

  /** Lets go of everything it made: meshes, materials, textures. Not the host's renderer. */
  dispose(): void {
    this.disposeAll();
    this.releaseMedia();
    this.lineTex?.dispose();
    this.lineTex = null;
    this.releaseLacquer();
    this.lacquerDist?.dispose();
    this.lacquerDist = null;
    if (this.ownsRenderer) this.renderer.dispose();
  }
}

// ExtrudeGeometry emits a [caps, sides] group pair per shape; caps hold the
// bottom faces then the top faces, same count. Split them so the back can get
// its own material.
function splitCaps(geo: THREE.BufferGeometry) {
  const groups = geo.groups.slice();
  geo.clearGroups();
  for (const g of groups) {
    if (g.materialIndex !== 0) { geo.addGroup(g.start, g.count, 1); continue; }
    const half = g.count / 2;
    geo.addGroup(g.start, half, 2); // bottom = back (z = -depth)
    geo.addGroup(g.start + half, half, 0); // top = front (z = 0)
  }
}

function setMediaUVs(geo: THREE.BufferGeometry, f: Face, r: Rect) {
  const pos = geo.attributes.position!, uv = geo.attributes.uv!;
  for (let i = 0; i < pos.count; i++) {
    const sx = pos.getX(i) + f.cx, sy = f.cy - pos.getY(i);
    uv.setXY(i, (sx - r.x) / r.w, 1 - (sy - r.y) / r.h);
  }
  uv.needsUpdate = true;
}
