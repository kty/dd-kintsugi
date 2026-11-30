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
//    instead of the closed-form drift in update().

import * as THREE from 'three';
import type { Params } from '@/core/params';
import { DEG } from '@/core/random';
import type { Rect } from '@/media';
import { simplePolygons, type Face, type Shards } from '@/sim/shards';
import { driftPose, isReleased, tumbleOf, type DriftParams } from './porcelain';

const FOV = 30;

export type Porcelain3DParams = DriftParams & Pick<Params, 'tumble'>;

export interface Shard3D {
  f: Face;
  obj: THREE.Group;
  geo: THREE.ExtrudeGeometry;
  /** main outline (simple polygon) in local (centroid-relative, y-up) coords */
  poly: THREE.Vector2[];
  tumbleR: number;
  tiltAxis: THREE.Vector3;
  pos: THREE.Vector3;
  quat: THREE.Quaternion;
}

export interface BuildOptions {
  thickness: number;
  seed: number;
}

export class Porcelain3D {
  readonly renderer = new THREE.WebGLRenderer({ antialias: true });
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(FOV, 1, 1, 10000);
  shards: Shard3D[] = [];

  private W = 0;
  private H = 0;
  private camDist = 1;
  private mediaTex: THREE.Texture | null = null;
  private mediaEl: HTMLImageElement | HTMLVideoElement | null = null;
  private lineTex: THREE.CanvasTexture | null = null;
  private mats: { body: THREE.Material[]; lines: THREE.Material[] } | null = null;
  private readonly qSpin = new THREE.Quaternion();
  private readonly qTumble = new THREE.Quaternion();

  constructor(private lineCanvas: HTMLCanvasElement) {
    this.renderer.setClearColor(0x000000, 1);
    const el = this.renderer.domElement;
    el.id = 'gl';
    // sits in the same grid cell as the 2D canvas; clicks fall through to it
    Object.assign(el.style, { gridArea: '1 / 1', pointerEvents: 'none', display: 'none' });
    lineCanvas.after(el);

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
    this.W = W;
    this.H = H;
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(W, H, false);
    const cam = this.camera;
    this.camDist = H / 2 / Math.tan((FOV / 2) * DEG);
    cam.aspect = W / H;
    cam.near = this.camDist * 0.05;
    cam.far = this.camDist * 6;
    cam.position.set(W / 2, -H / 2, this.camDist);
    cam.lookAt(W / 2, -H / 2, 0);
    cam.updateProjectionMatrix();
  }

  setVisible(v: boolean): void {
    this.renderer.domElement.style.display = v ? 'block' : 'none';
  }

  private getMediaTex(media: HTMLImageElement | HTMLVideoElement): THREE.Texture {
    if (this.mediaEl === media && this.mediaTex) return this.mediaTex;
    this.mediaTex?.dispose();
    this.mediaEl = media;
    const tex = media instanceof HTMLVideoElement ? new THREE.VideoTexture(media) : new THREE.Texture(media);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = this.renderer.capabilities.getMaxAnisotropy();
    tex.needsUpdate = true;
    return (this.mediaTex = tex);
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
    return {
      // ExtrudeGeometry groups after splitCaps(): 0 = front, 1 = sides, 2 = back
      body: [
        new THREE.MeshBasicMaterial({ map: tex }),
        new THREE.MeshLambertMaterial({ color: 0xf1ede4 }),
        new THREE.MeshLambertMaterial({ color: 0xe6e1d6 }),
      ],
      lines: [
        new THREE.MeshBasicMaterial({
          map: lineTex, transparent: true, depthWrite: false,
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

  /** rect = media rect on the logical canvas. */
  build(sh: Shards | null, media: HTMLImageElement | HTMLVideoElement | null, rect: Rect | null, opts: BuildOptions): void {
    this.disposeAll();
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

      const { axisAng, rate } = tumbleOf(opts.seed, f);
      this.shards.push({
        f, obj, geo, poly,
        tumbleR: rate,
        tiltAxis: new THREE.Vector3(Math.cos(axisAng), Math.sin(axisAng), 0),
        pos: obj.position,
        quat: obj.quaternion,
      });
    }
  }

  /** Same drift model as the 2D renderer, plus z translation and out-of-plane tumble. */
  update(t: number, P: Porcelain3DParams, exits: Float64Array): void {
    const D = this.camDist;
    for (const s of this.shards) {
      const f = s.f;
      s.obj.visible = t < exits[f.id]!;
      if (!isReleased(P, f, t)) {
        s.pos.set(f.cx, -f.cy, 0);
        s.quat.identity();
        continue;
      }
      const p = driftPose(P, f, t);
      // depthDrift keeps its 2D meaning: z chosen to give the same apparent scale
      const z = Math.min(D * 0.85, D * (1 - 1 / Math.max(0.2, 1 + p.depth)));
      s.pos.set(f.cx + p.x, -(f.cy + p.y), z);
      this.qSpin.set(0, 0, Math.sin(-p.rot / 2), Math.cos(-p.rot / 2));
      this.qTumble.setFromAxisAngle(s.tiltAxis, (s.tumbleR * P.tumble * DEG * p.d) / 100);
      s.quat.copy(this.qSpin).multiply(this.qTumble);
    }
  }

  /** A paused video was seeked: upload its new frame on the next render. */
  refreshMedia(): void {
    if (this.mediaTex) this.mediaTex.needsUpdate = true;
  }

  render(linesDirty: boolean): void {
    if (linesDirty && this.lineTex) this.lineTex.needsUpdate = true;
    this.renderer.render(this.scene, this.camera);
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
