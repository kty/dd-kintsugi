// The gold lacquer's surface, two ways.
//
// LACQUER_FRAG_CLASSIC, the first look, kept to compare: the lacquer map
// (render/lacquer.ts) says how much lacquer lies at each point; above the edge
// level it is gold, and the amount above the edge is read as height. Lit with
// a diffuse key light and a highlight, it reads like an emboss.
//
// LACQUER_FRAG (metal): the gold's height comes from how far each point is
// from the gold's edge (render/lacquerDistance.ts), so a section has a real
// profile: flush, a rounded bead, or sunk into the seam, and thin lines stand
// lower than wide ones, as a liquid would. Its surface takes ripple, brush
// streaks, powder or crinkled leaf. Metal has no diffuse light: it is lit
// only by what it reflects, a studio of soft boxes around it, tinted by the
// gold (Fresnel), blurred by its roughness. The raised gold shades itself and
// casts a soft shadow on the pieces; the dark urushi under it shows at its
// edge and where the leaf tore.

export const LACQUER_VERT = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

export const LACQUER_FRAG_CLASSIC = /* glsl */ `
uniform sampler2D uMap;
uniform vec2 uTexel;
uniform float uLevel;
uniform float uGrain;
uniform float uRelief;
uniform float uGloss;
uniform vec3 uColor;
uniform vec3 uShine;
uniform vec3 uLight;
varying vec2 vUv;

// value noise, for the fine raggedness of a hand-laid edge
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), u.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), u.x), u.y);
}
// the edge level here: nudged up and down a little, at two small scales
float level(vec2 uv) {
  vec2 px = uv / uTexel;
  float n = vnoise(px * 0.12) * 0.6 + vnoise(px * 0.4) * 0.3 + vnoise(px * 1.1) * 0.1;
  return uLevel * (1.0 + uGrain * (n - 0.5) * 1.6);
}

// height of the bead: 0 at the edge, rising fast then flattening (round section)
float height(vec2 uv) {
  float d = texture2D(uMap, uv).g;
  float h = clamp((d - uLevel) / max(0.02, 0.85 - uLevel), 0.0, 1.0);
  // a low plateau: the rim rounds off, the top stays nearly flat, as lacquer
  // levels itself out under its own weight
  return smoothstep(0.0, 0.45, h) * 0.85 + h * 0.15;
}

void main() {
  float d = texture2D(uMap, vUv).r;
  float aa = max(fwidth(d), 1e-4);
  float lv = level(vUv);
  float mask = smoothstep(lv - aa, lv + aa, d);
  if (mask < 0.004) discard;

  vec2 dx = vec2(uTexel.x * 1.5, 0.0), dy = vec2(0.0, uTexel.y * 1.5);
  float gx = height(vUv + dx) - height(vUv - dx);
  float gy = height(vUv + dy) - height(vUv - dy);
  vec3 n = normalize(vec3(-gx * uRelief * 2.5, -gy * uRelief * 2.5, 1.0));

  vec3 V = vec3(0.0, 0.0, 1.0);
  vec3 L = normalize(uLight);
  float diff = max(dot(n, L), 0.0);
  float spec = pow(max(dot(reflect(-L, n), V), 0.0), 60.0);
  float sheen = pow(max(dot(reflect(-L, n), V), 0.0), 8.0);
  // studio sky: bright toward the light, dark the other way, seen in the slopes
  vec3 R = reflect(-V, n);
  float sky = smoothstep(-0.6, 0.9, dot(normalize(R.xy + 1e-5), normalize(L.xy + 1e-5)) * length(R.xy) * 2.0);

  vec3 col = uColor * (0.28 + 0.62 * diff);
  col += uColor * sky * 0.55;
  col += mix(uColor, uShine, 0.5) * sheen * 0.35 * uGloss;
  col += uShine * spec * 1.6 * uGloss;
  gl_FragColor = vec4(col, mask);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

/** The edge level, with its hand-laid raggedness: shared by the distance pass and the metal gold. */
const LEVEL = /* glsl */ `
uniform sampler2D uMap;
uniform vec2 uTexel;
uniform float uLevel;
uniform float uGrain;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), u.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), u.x), u.y);
}
float level(vec2 uv) {
  vec2 px = uv / uTexel;
  float n = vnoise(px * 0.12) * 0.6 + vnoise(px * 0.4) * 0.3 + vnoise(px * 1.1) * 0.1;
  return uLevel * (1.0 + uGrain * (n - 0.5) * 1.6);
}
`;

// ---- distance to the gold's edge, by jump flooding ----------------------------
// Two floods at once: xy = the nearest pixel outside the gold, zw = the
// nearest inside it (-1 = none known yet). Seed: every pixel is its own
// nearest of its kind. Each flood step looks `uStep` pixels away in 8
// directions and keeps the nearest of each kind any neighbour knows of. Inside
// the gold, the first gives its distance from the edge; outside, the second
// how far the gold is (where its shadow can reach).

export const FULLSCREEN_VERT = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
`;

export const SEED_FRAG = /* glsl */ `
${LEVEL}
varying vec2 vUv;
void main() {
  float d = texture2D(uMap, vUv).r;
  gl_FragColor = d >= level(vUv) ? vec4(-1.0, -1.0, gl_FragCoord.xy) : vec4(gl_FragCoord.xy, -1.0, -1.0);
}
`;

export const FLOOD_FRAG = /* glsl */ `
uniform sampler2D uPrev;
uniform vec2 uSize;
uniform float uStep;
void main() {
  vec2 p = gl_FragCoord.xy;
  vec4 best = texture2D(uPrev, p / uSize);
  float bo = best.x < 0.0 ? 1e20 : dot(best.xy - p, best.xy - p);
  float bi = best.z < 0.0 ? 1e20 : dot(best.zw - p, best.zw - p);
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    if (i == 0 && j == 0) continue;
    vec2 q = p + vec2(float(i), float(j)) * uStep;
    if (q.x < 0.0 || q.y < 0.0 || q.x > uSize.x || q.y > uSize.y) continue;
    vec4 s = texture2D(uPrev, q / uSize);
    if (s.x >= 0.0) { float d = dot(s.xy - p, s.xy - p); if (d < bo) { bo = d; best.xy = s.xy; } }
    if (s.z >= 0.0) { float d = dot(s.zw - p, s.zw - p); if (d < bi) { bi = d; best.zw = s.zw; } }
  }
  gl_FragColor = best;
}
`;

/**
 * Distances in canvas pixels (`uScale` canvas px per target px), capped where
 * none was found: r = from the gold's edge, inside it (0 outside); g = to the
 * gold, outside it (0 inside).
 */
export const DIST_FRAG = /* glsl */ `
uniform sampler2D uPrev;
uniform vec2 uSize;
uniform float uScale;
uniform float uCap;
void main() {
  vec2 p = gl_FragCoord.xy;
  vec4 s = texture2D(uPrev, p / uSize);
  float d = s.x < 0.0 ? uCap : max(0.0, length(s.xy - p) - 0.5) * uScale;
  float o = s.z < 0.0 ? uCap : max(0.0, length(s.zw - p) - 0.5) * uScale;
  gl_FragColor = vec4(min(d, uCap), min(o, uCap), 0.0, 1.0);
}
`;

/** A small gaussian along `uDir`: rounds off the ridge down a thin line's middle. */
export const BLUR_FRAG = /* glsl */ `
uniform sampler2D uPrev;
uniform vec2 uSize;
uniform vec2 uDir;
void main() {
  vec2 p = gl_FragCoord.xy;
  float w[5]; w[0] = 0.2270; w[1] = 0.1945; w[2] = 0.1216; w[3] = 0.0540; w[4] = 0.0162;
  vec2 s = texture2D(uPrev, p / uSize).rg * w[0];
  for (int i = 1; i < 5; i++) {
    s += texture2D(uPrev, (p + uDir * float(i)) / uSize).rg * w[i];
    s += texture2D(uPrev, (p - uDir * float(i)) / uSize).rg * w[i];
  }
  gl_FragColor = vec4(s, 0.0, 1.0);
}
`;

// ---- the metal gold ----------------------------------------------------------

export const LACQUER_FRAG = /* glsl */ `
${LEVEL}
uniform sampler2D uDist;
uniform vec2 uCanvas;   // canvas size, px
uniform float uCamDist; // the camera's height over the canvas, px
uniform float uHeight, uShoulder, uRim, uRough, uGloss;
uniform vec3 uColor, uShine, uBase;
uniform float uBaseEdge;
uniform vec3 uL;        // toward the key light; z toward the camera
uniform float uRipple, uBrush, uPowder, uLeaf, uPatina, uScale, uShadow;
varying vec2 vUv;

float aaW;

// a hash that holds up at canvas-sized coordinates
float h12(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
vec2 h22(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973)); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.xx + p3.yz) * p3.zy); }
float n2(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(h12(i), h12(i + vec2(1, 0)), u.x), mix(h12(i + vec2(0, 1)), h12(i + vec2(1, 1)), u.x), u.y);
}
float fbm(vec2 p) {
  float s = 0.0, a = 0.5;
  for (int i = 0; i < 4; i++) { s += a * n2(p); p = p * 2.03 + 17.1; a *= 0.5; }
  return s / 0.9375;
}

float coverage(vec2 uv) {
  float d = texture2D(uMap, uv).r;
  float lv = level(uv);
  return smoothstep(lv - aaW, lv + aaW, d);
}

// the section: height over distance from the edge (px)
float shape(float dist) {
  float R = max(uShoulder, 0.3);
  float x = clamp(dist / R, 0.0, 1.0);
  float h = uHeight >= 0.0
    ? uHeight * (1.0 - pow(1.0 - x, 2.2))                    // rises fast, levels off: a bead, a plateau when wide
    : uHeight * (1.0 - 0.55 * (1.0 - x) * (1.0 - x));        // sunk: the surface climbs the walls a little
  // lacquer settles a little domed, even where wide: reflections slide across it
  if (uHeight > 0.0) h += uHeight * 0.35 * smoothstep(0.0, 1.0, dist / (3.0 * R));
  float rc = 0.8 + 0.3 * R;
  h += uRim * max(abs(uHeight), 0.8) * 0.9 * exp(-pow((dist - rc) / (0.35 * rc + 0.4), 2.0));
  return h;
}

// the gold's form, without its surface texture; m = coverage
float formH(vec2 uv, out float m, out float dist) {
  m = coverage(uv);
  dist = texture2D(uDist, uv).r;
  float g = texture2D(uMap, uv).g; // coats: the more laid on, the fuller
  return m * shape(dist) * mix(0.6, 1.0, clamp(g * 1.5, 0.0, 1.0));
}

// the surface: ripple, brush streaks, crinkled leaf (px of height); tear = leaf missing
float texH(vec2 px, float dist, out float tear) {
  float s = uScale, h = 0.0;
  tear = 0.0;
  if (uRipple > 0.001) h += (fbm(px / (26.0 * s)) - 0.5) * 1.2 * uRipple;
  if (uBrush > 0.001) {
    // streaks run along the gold: they follow the distance from its edge
    float q = dist / (1.4 * s) + 2.5 * fbm(px / (140.0 * s));
    float dash = smoothstep(0.3, 0.7, n2(px / (9.0 * s) + 4.1)); // streaks start and stop
    h += (n2(vec2(q * 1.7, fbm(px / (55.0 * s)) * 3.0)) - 0.5) * 0.9 * uBrush * dash;
  }
  if (uLeaf > 0.001) {
    vec2 p = px / (16.0 * s);
    vec2 ip = floor(p), fp = fract(p);
    float F1 = 8.0, F2 = 8.0;
    vec2 id = ip, c = ip;
    for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
      vec2 g = vec2(float(i), float(j));
      vec2 o = h22(ip + g);
      vec2 r = g + o - fp;
      float d = dot(r, r);
      if (d < F1) { F2 = F1; F1 = d; id = ip + g; c = ip + g + o; }
      else if (d < F2) F2 = d;
    }
    F1 = sqrt(F1); F2 = sqrt(F2);
    float ridge = 1.0 - smoothstep(0.0, 0.09, F2 - F1);  // where two sheets overlap
    float facet = dot(h22(id + 5.3) - 0.5, p - c) * 1.2; // each sheet lies at its own tilt
    float crinkle = (n2(px / (3.0 * s)) - 0.5) * 0.5;
    h += uLeaf * (ridge * 0.45 + facet * 0.6 + crinkle);
    tear = smoothstep(0.2, 0.6, uLeaf) * smoothstep(0.74, 0.8, n2(px / (5.0 * s) + id * 3.1)) * (1.0 - smoothstep(0.0, 0.25, F2 - F1));
  }
  return h;
}

float heightAt(vec2 uv) {
  float m, d, t;
  float h = formH(uv, m, d);
  return h + m * texH(uv * uCanvas, d, t);
}

// how much of the key light the form hides from a point at height h0 (0..1)
float shadowAt(vec2 uv, float h0) {
  vec2 dir = normalize(uL.xy + 1e-5);
  float tanE = uL.z / max(length(uL.xy), 1e-3);
  float hmax = abs(uHeight) * 1.3 + uRim * 1.2 + 0.5;
  float reach = min(hmax / max(tanE, 0.05), 80.0);
  float occ = 0.0;
  for (int i = 1; i <= 12; i++) {
    float t = reach * pow(float(i) / 12.0, 1.5);
    float mm, dd;
    float hq = formH(uv + dir * t / uCanvas, mm, dd);
    occ = max(occ, smoothstep(0.0, 0.35 + 0.12 * t, hq - (h0 + t * tanE)));
  }
  return occ;
}

// a soft box seen in direction R: C its centre, U a direction along its face
float box(vec3 R, vec3 C, vec3 U, vec2 size, float soft) {
  float c = dot(R, C);
  if (c <= 0.0) return 0.0;
  vec3 X = normalize(cross(U, C)), Y = cross(C, X);
  vec2 q = vec2(dot(R, X), dot(R, Y)) / c;
  vec2 d = abs(q) - size;
  float sd = length(max(d, 0.0)) + min(max(d.x, d.y), 0.0);
  return 1.0 - smoothstep(-soft, soft, sd);
}

// the studio around the piece, as seen in direction R by a surface this rough:
// x = everything but the key light, y = the key light (which shadows can hide).
// Overhead, where a flat gold looks, the ceiling is bright on the key's side
// and falls off past the zenith, so every ripple and slope shows as a change
// of light, and a flat inlay grades across the frame as the camera's angle
// to it changes. Low around, a dimmer room broken by window panes: what the
// steep sides of a bead see.
vec2 studio(vec3 R, float r) {
  float soft = 0.03 + 0.7 * r * r;
  float spread = 1.0 / (1.0 + 5.0 * r * r); // a blurred light is dimmer at its peak
  float k = 0.45 + 0.55 * min(uGloss, 2.0);
  vec2 az = normalize(uL.xy + 1e-5);
  vec3 U = vec3(-az.y, az.x, 0.0);
  float key = box(R, uL, U, vec2(0.6, 0.36), soft) * spread;
  // a long strip on the far side, low: a rim of light on the bead's shaded flank
  vec3 F = normalize(vec3(-az * cos(0.5), sin(0.5)));
  float fill = box(R, F, U, vec2(0.85, 0.06), soft) * spread;
  // the ceiling panel, leaning toward the key: its edge passes near the zenith
  vec3 T = normalize(vec3(az * 0.3, 1.0));
  float top = box(R, T, U, vec2(0.55, 0.7), soft + 0.12);
  float side = dot(R.xy, az); // toward the key (+) or away (-)
  float ceiling = mix(0.08, 0.32, smoothstep(-0.9, 0.7, side)) * smoothstep(-0.1, 0.5, R.z);
  float azR = atan(R.y, R.x);
  float panes = smoothstep(0.1, 0.5 + 0.4 * r, sin(azR * 3.0 + 1.3));
  float band = (1.0 - smoothstep(0.05, 0.3 + 0.3 * r, abs(R.z - 0.16))) * (0.25 + 0.75 * panes);
  float rest = 0.03 + ceiling + (1.6 * fill + 1.1 * top + 0.9 * band) * k;
  // the rougher, the more the surface sees the studio averaged
  float blur = r * r * 0.6;
  return vec2(mix(rest, 0.5 * k, blur), mix(10.0 * key * k, 0.45 * k, blur));
}

void main() {
  vec2 px = vUv * uCanvas;
  aaW = max(fwidth(texture2D(uMap, vUv).r), 1e-4);
  float m, dist;
  float h0 = formH(vUv, m, dist);

  if (m < 0.004) {
    // the pieces around the gold: its shadow, and a little contact darkening
    if (uShadow <= 0.001 || uHeight <= 0.0) discard;
    // beyond the shadow's reach of any gold: nothing to darken
    float tanE = uL.z / max(length(uL.xy), 1e-3);
    float reach = min((abs(uHeight) * 1.3 + uRim * 1.2 + 0.5) / max(tanE, 0.05), 80.0);
    if (texture2D(uDist, vUv).g > reach + 4.0) discard;
    float sh = shadowAt(vUv, 0.0);
    float ao = 0.0;
    for (int i = 0; i < 8; i++) {
      float a = float(i) * 0.785398;
      float mm, dd;
      ao += max(0.0, formH(vUv + vec2(cos(a), sin(a)) * 2.5 / uCanvas, mm, dd));
    }
    float a = clamp(sh * 0.55 + ao / 8.0 * 0.25, 0.0, 0.7) * uShadow;
    if (a < 0.004) discard;
    gl_FragColor = vec4(0.0, 0.0, 0.0, a);
    return;
  }

  float s = uScale, tear;
  texH(px, dist, tear);
  vec2 ex = vec2(1.0 / uCanvas.x, 0.0), ey = vec2(0.0, 1.0 / uCanvas.y);
  float hx = heightAt(vUv + ex) - heightAt(vUv - ex);
  float hy = heightAt(vUv + ey) - heightAt(vUv - ey);
  vec3 n = normalize(vec3(-hx * 0.5, -hy * 0.5, 1.0));
  vec3 V = normalize(vec3(uCanvas * 0.5, uCamDist) - vec3(px, h0));
  vec3 R = reflect(-V, n);

  float pt = fbm(px / (110.0 * s) + 7.3);
  float rough = clamp(uRough + uPatina * 0.3 * (pt - 0.5) * 2.0 + uBrush * 0.05 + uPowder * 0.15 + uLeaf * 0.05, 0.02, 1.0);
  vec2 env = studio(R, rough);
  float shadow = uShadow > 0.0 && uHeight > 0.0 ? shadowAt(vUv, h0) * uShadow : 0.0;
  if (uHeight < 0.0) {
    // sunk in the seam: the wall toward the light shades the gold under it
    shadow = uShadow > 0.0 ? shadowAt(vUv, h0) * uShadow : 0.0;
  }
  float R0 = max(uShoulder, 0.3);
  float occl = uHeight < 0.0 ? (1.0 - smoothstep(0.0, R0 * 1.2, dist)) * min(1.0, -uHeight / 2.0) * 0.5 : 0.0;

  // patina: patches warmer and darker, or paler
  vec3 F0 = uColor;
  F0 = mix(F0, F0 * vec3(1.05, 0.82, 0.6), uPatina * smoothstep(0.55, 0.8, pt));
  F0 = mix(F0, mix(F0, uShine, 0.3), uPatina * (1.0 - smoothstep(0.2, 0.45, pt)));
  float cosT = clamp(dot(n, V), 0.0, 1.0);
  vec3 F = F0 + (uShine - F0) * pow(1.0 - cosT, 5.0);
  float light = env.x + env.y * (1.0 - shadow);
  vec3 col = F * light * (1.0 - occl);

  if (uPowder > 0.001) {
    // gold powder: grains tilted every which way, a few of them catching the light
    float gs = 2.2 * s;
    vec2 c = floor(px / gs);
    if (h12(c) < uPowder * 0.85) {
      vec3 ng = normalize(n + vec3((h22(c + 3.7) - 0.5) * 1.1, 0.0));
      float dotShape = 1.0 - smoothstep(0.15, 0.35, length(fract(px / gs) - 0.5 - (h22(c + 9.1) - 0.5) * 0.4));
      float g = pow(max(dot(ng, normalize(uL + V)), 0.0), 90.0) * dotShape;
      col += uShine * g * 5.0 * (1.0 - shadow) * (0.4 + 0.6 * uGloss);
    }
    col *= 1.0 - 0.4 * uPowder * (h12(c + 1.3) - 0.3); // each grain a little brighter or darker
  }

  // the dark urushi under the gold: along its edge, and where the leaf tore
  float gold = (uBaseEdge > 0.0 ? smoothstep(uBaseEdge * 0.4, uBaseEdge + 0.35, dist) : 1.0) * (1.0 - tear);
  vec3 base = uBase * (0.3 + 0.25 * light) + vec3(0.04 + 0.96 * pow(1.0 - cosT, 5.0)) * light * 0.08;
  col = mix(base, col, gold);

  col = 1.0 - exp(-col * 1.3); // a soft shoulder: highlights roll off instead of clipping flat
  gl_FragColor = vec4(col, m);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;
