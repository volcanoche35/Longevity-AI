/**
 * Bugün hero'su için "mürekkep" aura shader'ı (GLSL, three.js ShaderMaterial).
 *
 * İki tema rengi (uColorA = --primary, uColorB = zaman tonu) arasında yavaş akan,
 * domain-warp'lı 4 oktav değer gürültüsü. Alfa düşük (uMaxAlpha), ağırlık sağ üstte
 * (metin solda kalır), kenarlara doğru yumuşak sönüm (vignette) ve ince kağıt greni.
 * Parlak/neon vurgu yok: renk yalnız iki token arasında karışır, toplamsal ışık yok.
 * Precision ve position/uv bildirimleri ShaderMaterial tarafından eklenir.
 */

export const AURA_VERTEX = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`

export const AURA_FRAGMENT = /* glsl */ `
uniform float uTime;
uniform float uProgress;
uniform vec2 uPointer;
uniform float uReduced;
uniform vec3 uColorA;
uniform vec3 uColorB;
uniform float uAspect;
uniform float uMaxAlpha;
varying vec2 vUv;

float hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  float a = hash(i);
  float b = hash(i + vec2(1.0, 0.0));
  float c = hash(i + vec2(0.0, 1.0));
  float d = hash(i + vec2(1.0, 1.0));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

float fbm(vec2 p) {
  float v = 0.0;
  float amp = 0.5;
  mat2 rot = mat2(0.8, -0.6, 0.6, 0.8);
  for (int i = 0; i < 4; i++) {
    v += amp * noise(p);
    p = rot * p * 2.02 + vec2(1.7, 9.2);
    amp *= 0.5;
  }
  return v;
}

void main() {
  vec2 uv = vUv;
  vec2 p = uv - 0.5;
  p.x *= uAspect;
  p += uPointer;
  float t = uTime * 0.045;

  // Akışkan mürekkep: iki kat domain warp
  vec2 q = vec2(fbm(p * 1.6 + vec2(0.0, t)), fbm(p * 1.6 + vec2(5.2, -t)));
  vec2 w = vec2(
    fbm(p * 1.4 + 2.2 * q + vec2(1.7, 9.2) + t * 0.6),
    fbm(p * 1.4 + 2.2 * q + vec2(8.3, 2.8) - t * 0.4)
  );
  float ink = fbm(p * 1.2 + 2.0 * w);

  // İki token arasında karışım; ilerledikçe zaman tonu biraz daha görünür
  float mixT = smoothstep(0.25, 0.85, w.x + 0.15 * uProgress);
  vec3 col = mix(uColorA, uColorB, mixT);

  float density = smoothstep(0.30, 0.80, ink);

  // Vignette: ağırlık sağ üstte, kenarlara doğru yumuşak sönüm
  vec2 e = (uv - vec2(0.74, 0.64)) * vec2(1.0, 1.3);
  float vig = 1.0 - smoothstep(0.12, 0.85, length(e));
  float edge = smoothstep(0.0, 0.12, uv.x) * smoothstep(0.0, 0.12, 1.0 - uv.x)
             * smoothstep(0.0, 0.16, uv.y) * smoothstep(0.0, 0.16, 1.0 - uv.y);

  float alpha = density * vig * edge * (0.65 + 0.35 * uProgress);

  // İnce kağıt greni (düşük genlik; hareket kapalıysa sabit)
  float grain = hash(gl_FragCoord.xy + floor(uTime * 24.0) * (1.0 - uReduced)) - 0.5;
  alpha += grain * 0.035 * vig;

  alpha = clamp(alpha, 0.0, 1.0) * uMaxAlpha;
  gl_FragColor = vec4(col, alpha);
}
`
