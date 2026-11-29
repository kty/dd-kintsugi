export type Rng = () => number;

export const DEG = Math.PI / 180;

export function mulberry32(seed: number): Rng {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Cheap approximate gaussian in roughly [-3, 3]. */
export const gauss = (rng: Rng) => (rng() + rng() + rng() - 1.5) * 2;

function hash1(i: number, seed: number): number {
  let h = Math.imul(i ^ seed, 0x27d4eb2d);
  h ^= h >>> 15;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  return (h >>> 0) / 4294967296;
}

/** Smooth 1D value noise in [-1, 1], two octaves. */
export function noise1(x: number, seed: number): number {
  const n = (x: number, s: number) => {
    const i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f);
    return hash1(i, s) * (1 - u) + hash1(i + 1, s) * u;
  };
  return (n(x, seed) * 0.7 + n(x * 2.3, seed + 977) * 0.3) * 2 - 1;
}
