// Closed-form shard motion: where a loose shard is at sim time t. Pure, no DOM
// and no three.js, so the 2D and 3D renderers here and other apps share it.

import type { Params } from '../core/params';
import { DEG, gauss, mulberry32 } from '../core/random';
import type { Face } from './shards';

export type DriftParams = Pick<Params,
  'anchorLargest' | 'driftSpeed' | 'driftSpread' | 'impactFalloff' | 'spin' | 'depthDrift' | 'driftEase' | 'gravity'>;

export type Porcelain3DParams = DriftParams & Pick<Params, 'tumble'>;

export const isReleased = (P: Pick<DriftParams, 'anchorLargest'>, f: Face, t: number) => f.release <= t && !(P.anchorLargest && f.largest);

export interface DriftPose {
  /** eased distance travelled (sim frames at full speed) */
  d: number;
  /** offset from rest, canvas px (y down) */
  x: number;
  y: number;
  /** in-plane rotation, radians, clockwise on screen */
  rot: number;
  /** relative size change from floating toward (+) / away from (-) the viewer */
  depth: number;
}

/** Where a released shard has drifted to by time t. Shared by the 2D and 3D renderers. */
export function driftPose(P: DriftParams, f: Face, t: number): DriftPose {
  const tau = t - f.release;
  const ramp = Math.max(1, P.driftEase);
  const d = tau < ramp ? (tau * tau) / (2 * ramp) : tau - ramp / 2; // ease in, then constant velocity
  const falloff = 1 / (1 + (P.impactFalloff * f.dist) / 250);
  const v = P.driftSpeed * f.energy * falloff;
  const ang = f.baseAng + f.angJit * P.driftSpread * DEG;
  // gravity: free fall from release, each shard a little heavier or lighter (air drag)
  const g = P.gravity * (0.85 + 0.375 * (f.energy - 0.6));
  return {
    d,
    x: Math.cos(ang) * v * d,
    y: Math.sin(ang) * v * d + 0.5 * g * tau * tau,
    rot: (f.spinR * P.spin * DEG * d) / 100,
    depth: (f.depthR * P.depthDrift * d) / 1000,
  };
}

/** Out-of-plane tumble personality of a 3D shard: an in-plane tilt axis and a rate. */
export function tumbleOf(seed: number, f: Face): { axisAng: number; rate: number } {
  const rng = mulberry32((seed * 131 + f.id * 7919 + 3) | 0);
  const axisAng = rng() * Math.PI * 2;
  return { axisAng, rate: gauss(rng) };
}

/** A shard's rigid 3D transform: position plus rotation quaternion (x, y, z, w). */
export interface ShardPose3D { x: number; y: number; z: number; qx: number; qy: number; qz: number; qw: number }

/**
 * The 3D pose of a shard at sim time t: the 2D drift plus z translation and
 * out-of-plane tumble. Used by Porcelain3D; this is where a physics step would
 * take over from the closed-form drift.
 *
 * Frame: world units = canvas px, y up (world y = -canvas y), the porcelain
 * plane at z = 0, toward the camera is +z. The pose places the shard's pivot,
 * its Face centroid (cx, cy), and rotates the shard about it: local shard
 * coordinates are (px - cx, cy - py, z). `D` is the camera distance at which
 * z = 0 maps 1:1 onto the canvas; z is chosen so depthDrift gives the same
 * apparent scale as in 2D. A shard that is not loose yet rests at
 * (cx, -cy, 0) with the identity rotation.
 */
export function shardPose3D(P: Porcelain3DParams, f: Face, t: number, seed: number, D: number): ShardPose3D {
  if (!isReleased(P, f, t)) return { x: f.cx, y: -f.cy, z: 0, qx: 0, qy: 0, qz: 0, qw: 1 };
  const p = driftPose(P, f, t);
  const z = Math.min(D * 0.85, D * (1 - 1 / Math.max(0.2, 1 + p.depth)));
  // spin: -rot about z (clockwise on screen in a y-up world)
  const sz = Math.sin(-p.rot / 2), sw = Math.cos(-p.rot / 2);
  // tumble: about the in-plane axis (kx, ky, 0)
  const { axisAng, rate } = tumbleOf(seed, f);
  const th = (rate * P.tumble * DEG * p.d) / 100;
  const s = Math.sin(th / 2);
  const tx = Math.cos(axisAng) * s, ty = Math.sin(axisAng) * s, tw = Math.cos(th / 2);
  // q = qSpin * qTumble, with qSpin = (0, 0, sz, sw) and qTumble = (tx, ty, 0, tw)
  return {
    x: f.cx + p.x,
    y: -(f.cy + p.y),
    z,
    qx: sw * tx - sz * ty,
    qy: sw * ty + sz * tx,
    qz: sz * tw,
    qw: sw * tw,
  };
}

/** Rotates (x, y, z) by a unit quaternion. */
export function rotateByQuat(q: Pick<ShardPose3D, 'qx' | 'qy' | 'qz' | 'qw'>, x: number, y: number, z: number): [number, number, number] {
  // v' = v + 2w (u × v) + 2 u × (u × v), u = (qx, qy, qz)
  const { qx, qy, qz, qw } = q;
  const cx = qy * z - qz * y, cy = qz * x - qx * z, cz = qx * y - qy * x;
  const ccx = qy * cz - qz * cy, ccy = qz * cx - qx * cz, ccz = qx * cy - qy * cx;
  return [x + 2 * (qw * cx + ccx), y + 2 * (qw * cy + ccy), z + 2 * (qw * cz + ccz)];
}
