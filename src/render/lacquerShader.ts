// The gold lacquer's surface. The lacquer map (render/lacquer.ts) says how much
// lacquer lies at each point; above the edge level it is gold, and the amount
// above the edge is read as height: a bead, round in section like a drop of
// thick liquid held by its surface tension. The bead's slopes catch a key
// light (diffuse + a tight highlight) and a soft studio "sky" reflection,
// which is what makes polished gold read as metal rather than yellow paint.

export const LACQUER_VERT = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

export const LACQUER_FRAG = /* glsl */ `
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
