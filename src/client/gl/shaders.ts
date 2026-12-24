/** Shared by every pass that draws glass. All colour is linear light until the final pass. */
const LIGHT = /* glsl */ `
uniform sampler2D uColour, uMaterial, uNoise;
uniform vec2 uRes;
uniform float uTime;
uniform vec3 uSkyTop, uSkyLow;
uniform vec4 uSun;      // x, y (in screen heights), radius, strength
uniform vec3 uSunColour;
uniform float uSnow;
uniform vec4 uCandle;   // x, y (pixels), reach (pixels), strength

// The light behind the window at a point on screen: sky, drifting cloud, falling snow, sun.
vec3 backlight(vec2 px) {
  vec2 p = px / uRes.y;
  vec3 sky = mix(uSkyTop, uSkyLow, smoothstep(0.0, 1.0, p.y));
  float cloud = texture(uNoise, p * 0.33 + vec2(uTime * 0.0045, uTime * 0.001)).r * 0.62
              + texture(uNoise, p * 0.91 - vec2(uTime * 0.0065, 0.0)).r * 0.38;
  sky *= 0.62 + 0.76 * cloud;
  if (uSnow > 0.0) {
    float sway = sin(uTime * 0.35 + p.y * 3.0) * 0.012;
    float flakes = texture(uNoise, vec2(p.x + sway, p.y - uTime * 0.040) * 1.15).a
                 + texture(uNoise, vec2(p.x * 1.0 - sway, p.y - uTime * 0.024) * 2.10 + 0.37).a * 0.6;
    sky *= 1.0 + flakes * uSnow;
  }
  float r = distance(p, uSun.xy);
  sky += uSunColour * uSun.w * (1.5 * exp(-r * r / (uSun.z * uSun.z)) + 0.42 * exp(-r / (uSun.z * 2.6)));
  return sky;
}

float candle(vec2 px) {
  float d = distance(px, uCandle.xy) / uCandle.z;
  float flicker = 0.93 + 0.07 * sin(uTime * 7.3 + sin(uTime * 3.1) * 2.0);
  return uCandle.w * flicker / (1.0 + d * d * 3.2);
}

const vec3 WARM = vec3(1.34, 0.94, 0.52);

// light = cold sky coming through. warm = candlelight from within: the look of someone well fed.
vec3 shade(vec2 uv, vec2 texel, vec4 c, vec3 tint, vec2 px, float light, float warm) {
  vec3 base = pow(c.rgb / max(c.a, 0.001), vec3(2.2)) * tint;
  vec4 m = texture(uMaterial, uv);
  float rnd = m.b;

  // Hand-made glass: uneven thickness, streaks and the odd bubble, different in every piece.
  vec2 q = uv / texel;
  vec2 g = q * 0.0026 + vec2(rnd * 7.31, rnd * 3.17);
  vec4 n = texture(uNoise, g);
  float fine = texture(uNoise, g * 4.3 + 0.21).r;
  float thick = 0.62 + 0.62 * n.g + 0.34 * (fine - 0.5);
  vec3 through = pow(base, vec3(thick));

  vec3 back = backlight(px);
  float lit = light * (0.80 + 0.40 * rnd);
#ifndef GROUND
  lit = max(lit, m.g * 0.62);
#endif
  float front = candle(px);
  float breath = 0.92 + 0.16 * texture(uNoise, px / uRes.y * 0.5 + uTime * 0.02).r;
  vec3 colour = through * (back * lit + WARM * warm * breath * (0.82 + 0.36 * rnd)) * (1.0 + n.b * 0.55);
  colour += base * vec3(1.0, 0.66, 0.36) * front * 0.075;

  // Lead is dull metal: dark, with a thin warm edge where it catches the candle.
  float l = m.r;
  if (l > 0.004) {
    vec2 slope = vec2(
      texture(uMaterial, uv + vec2(texel.x, 0.0)).r - texture(uMaterial, uv - vec2(texel.x, 0.0)).r,
      texture(uMaterial, uv + vec2(0.0, texel.y)).r - texture(uMaterial, uv - vec2(0.0, texel.y)).r);
    vec3 N = normalize(vec3(-slope * 1.4, 0.55));
    vec3 L = normalize(vec3((uCandle.xy - px) / uCandle.z, 0.55));
    float spec = pow(max(dot(N, normalize(L + vec3(0.0, 0.0, 1.0))), 0.0), 18.0);
    float edge = 1.0 - smoothstep(0.55, 1.0, l);
    vec3 metal = vec3(0.0042, 0.0040, 0.0046)
      + vec3(1.0, 0.74, 0.48) * front * (0.010 * max(dot(N, L), 0.0) + 0.055 * spec * edge)
      + back * 0.006 * edge;
    colour = mix(colour, metal, l);
  }
  return colour;
}`;

export const GROUND_VS = /* glsl */ `#version 300 es
in vec2 aPos; out vec2 vUv;
void main() { vUv = aPos; gl_Position = vec4(aPos.x * 2.0 - 1.0, 1.0 - aPos.y * 2.0, 0.0, 1.0); }`;

/**
 * The still parts of the window. Green in the material map says which group a pane belongs to.
 * Blue is its place in the queue: while a window is being built, pieces light up in that order.
 */
export const GROUND_FS = /* glsl */ `#version 300 es
precision highp float;
#define GROUND
in vec2 vUv; out vec4 o;
uniform float uPane[32], uGlow[32], uBuild[32];
uniform vec3 uDye[4], uDyeLight; uniform vec2 uDyeOn; uniform vec4 uDyeAt;
${LIGHT}
void main() {
  vec4 c = texture(uColour, vUv);
  vec4 m = texture(uMaterial, vUv);
  int pane = int(clamp(floor(m.g * 255.0 / 8.0), 0.0, 31.0));
  float since = uBuild[pane] - m.b, on = smoothstep(0.0, 0.025, since), spark = on * exp(-max(since, 0.0) * 14.0);
  vec2 texel = 1.0 / vec2(textureSize(uColour, 0));
  // Dye the blue glass around the table. A new colour spreads out from whoever brought it, with a bright edge.
  vec3 tint = vec3(1.0);
  float edge = 0.0;
  if (uDyeAt.z >= 0.0 && pane == 9) {
    float most = max(c.r, max(c.g, c.b)), blue = smoothstep(0.02, 0.16, c.b - max(c.r, c.g)), deep = smoothstep(0.1, 0.72, most);
    float past = uDyeAt.z - distance(vUv * uRes, uDyeAt.xy) - texture(uNoise, vUv * 1.7).r * uRes.y * 0.16, now = smoothstep(0.0, uRes.y * 0.05, past);
    vec4 was = vec4(mix(uDye[0], uDye[1], deep), uDyeOn.x), next = vec4(mix(uDye[2], uDye[3], deep), uDyeOn.y), d = mix(was, next, now);
    d.rgb = mix(was.rgb * was.a, next.rgb * next.a, now) / max(d.a, 0.001);
    c.rgb = mix(c.rgb, d.rgb, d.a * blue);
    tint = mix(tint, uDyeLight, d.a * blue);
    edge = now * (1.0 - smoothstep(0.0, uRes.y * 0.3, past)) * uDyeAt.w;
  }
  o = vec4(shade(vUv, texel, c, tint, vUv * uRes, uPane[pane] * on, uGlow[pane] * on + spark * 1.1 + edge), 1.0);
}`;

export const SPRITE_VS = /* glsl */ `#version 300 es
in vec2 aPos; in vec2 aUv; in vec3 aTint; in vec4 aFx;
out vec2 vUv; out vec3 vTint; out vec4 vFx; out vec2 vPx;
uniform vec2 uView;
void main() {
  vUv = aUv; vTint = aTint; vFx = aFx; vPx = aPos;
  gl_Position = vec4(aPos.x / uView.x * 2.0 - 1.0, 1.0 - aPos.y / uView.y * 2.0, 0.0, 1.0);
}`;

/** Moving pieces. aFx is cold light, warm light, alpha, additive. */
export const SPRITE_FS = /* glsl */ `#version 300 es
precision highp float;
in vec2 vUv; in vec3 vTint; in vec4 vFx; in vec2 vPx; out vec4 o;
uniform vec2 uView;
${LIGHT}
void main() {
  vec4 c = texture(uColour, vUv);
  if (c.a < 0.004) discard;
  vec2 texel = 1.0 / vec2(textureSize(uColour, 0));
  float a = c.a * vFx.z;
  if (vFx.w > 0.5) {
    o = vec4(pow(c.rgb / max(c.a, 0.001), vec3(2.2)) * vTint * vFx.x * a, 0.0);
    return;
  }
  o = vec4(shade(vUv, texel, c, vTint, vPx / uView * uRes, vFx.x, vFx.y) * a, a);
}`;

const FULL = /* glsl */ `#version 300 es
precision highp float;
in vec2 vUv; out vec4 o;
uniform sampler2D uTex; uniform vec2 uTexel;
`;
export const FULL_VS = /* glsl */ `#version 300 es
in vec2 aPos; out vec2 vUv;
void main() { vUv = aPos; gl_Position = vec4(aPos * 2.0 - 1.0, 0.0, 1.0); }`;

export const DOWN_FS = /* glsl */ `${FULL}
uniform float uKnee;
vec3 tap(vec2 d) { return min(texture(uTex, vUv + d * uTexel).rgb, vec3(24.0)); }
void main() {
  vec3 c = tap(vec2(0.0)) * 4.0 + tap(vec2(-1.0)) + tap(vec2(1.0)) + tap(vec2(1.0, -1.0)) + tap(vec2(-1.0, 1.0));
  c /= 8.0;
  if (uKnee > 0.0) { float b = max(c.r, max(c.g, c.b)); c *= smoothstep(uKnee * 0.35, uKnee * 1.6, b); }
  o = vec4(c, 1.0);
}`;

export const UP_FS = /* glsl */ `${FULL}
uniform float uGain;
void main() {
  vec2 h = uTexel;
  vec3 c = texture(uTex, vUv + vec2(-h.x * 2.0, 0.0)).rgb + texture(uTex, vUv + vec2(h.x * 2.0, 0.0)).rgb
         + texture(uTex, vUv + vec2(0.0, -h.y * 2.0)).rgb + texture(uTex, vUv + vec2(0.0, h.y * 2.0)).rgb
         + 2.0 * (texture(uTex, vUv + vec2(-h.x, h.y)).rgb + texture(uTex, vUv + h).rgb
         + texture(uTex, vUv + vec2(h.x, -h.y)).rgb + texture(uTex, vUv - h).rgb);
  o = vec4(c / 12.0 * uGain, 1.0);
}`;

/** Light shafts: smear the bright parts away from the sun. */
export const RAYS_FS = /* glsl */ `${FULL}
uniform vec2 uFrom; uniform float uSeed;
float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233)) + uSeed) * 43758.5453); }
void main() {
  vec2 step = (uFrom - vUv) / 26.0;
  vec2 p = vUv + step * hash(gl_FragCoord.xy);
  vec3 sum = vec3(0.0); float w = 1.0, total = 0.0;
  for (int i = 0; i < 26; i++) { sum += texture(uTex, p).rgb * w; total += w; w *= 0.945; p += step; }
  o = vec4(sum / total, 1.0);
}`;

export const FINAL_FS = /* glsl */ `${FULL}
uniform sampler2D uBloom, uRaysTex;
uniform float uBloomGain, uRaysGain, uExposure, uFade, uSeed, uAspect;
float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233)) + uSeed) * 43758.5453); }
void main() {
  vec3 c = texture(uTex, vUv).rgb + texture(uBloom, vUv).rgb * uBloomGain + texture(uRaysTex, vUv).rgb * uRaysGain;
  vec2 v = (vUv - 0.5) * vec2(min(uAspect, 1.3), min(1.0 / uAspect, 1.3));
  c *= 1.0 - 0.55 * smoothstep(0.35, 0.95, length(v));
  c *= uExposure * uFade;
  c = c * (2.51 * c + 0.03) / (c * (2.43 * c + 0.59) + 0.14);
  c = pow(clamp(c, 0.0, 1.0), vec3(1.0 / 2.2));
  o = vec4(c + (hash(gl_FragCoord.xy) - 0.5) / 128.0, 1.0);
}`;
