// WorldRadio Hybrid Visual Engine (WebGL / GPU)
// Reconstructs & blends 10 curated scenes inspired by recovered classic Sonique (.svp) plugins:
//   0: Fractal Tunnel      — HB's Fractal v1.02 (polar tunnel + Julia set z = z² + c)
//   1: Cosmic Whimsical    — CoR's Cosmic Nebulae × WhimsicalZoomer v1.1
//   2: Solar Ember Fractal — Novembers Fire × HB's Fractal (heat-warped flames + filigree)
//   3: Wormhole Starwave   — The Rabbit Hole v1.1 × Starwave 1.0
//   4: Aurora WorldRadio   — Signature WorldRadio fusion (Cosmic rings × Aurora × Julia)

export const VISUAL_SCENES = [
  { id: 0, name: 'Fractal Tunnel', credit: "HB's Fractal" },
  { id: 1, name: 'Cosmic Whimsical', credit: 'Cosmic Nebulae × Whimsical Zoomer' },
  { id: 2, name: 'Solar Ember Fractal', credit: "Novembers Fire × HB's Fractal" },
  { id: 3, name: 'Wormhole Starwave', credit: 'Rabbit Hole × Starwave' },
  { id: 4, name: 'Aurora WorldRadio', credit: 'Mezcla WorldRadio' },
  { id: 5, name: 'Cascada de colores', credit: 'Graves · Voces · Agudos' },
  { id: 6, name: 'Pulso Austral', credit: 'Aorta × Scope' },
  { id: 7, name: 'Ruta Neón', credit: 'SpectraGrid × Rainbow Reaction' },
  { id: 8, name: 'Eclipse del Plata', credit: 'Corona × CosmicBelt' },
  { id: 9, name: 'Vitral Sonoro', credit: 'Pixel Ballet × LightSpectrum' },
];

const CROSSFADE_SECONDS_DESKTOP = 2.8;
const CROSSFADE_SECONDS_MOBILE = 2.0;
const AUTO_ROTATE_SECONDS = 48.0;

function detectMobileGpu() {
  if (typeof window === 'undefined') return false;
  const coarse = window.matchMedia?.('(pointer: coarse)')?.matches;
  const smallTouch =
    (navigator.maxTouchPoints || 0) > 0 &&
    Math.min(window.screen?.width || 9999, window.screen?.height || 9999) <= 900;
  return Boolean(coarse || smallTouch);
}

const VERTEX_SHADER = `
attribute vec2 a_pos;
void main() {
  gl_Position = vec4(a_pos, 0.0, 1.0);
}
`;

function buildFragmentShader(isMobile) {
  const header = isMobile
    ? `
#define MOBILE_QUALITY 1
precision mediump float;
#define MAX_ITER 16
#define FBM_OCTAVES 3
#define COSMIC_RINGS 4
#define ZOOM_LAYERS 3
`
    : `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
#define MAX_ITER 24
#define FBM_OCTAVES 4
#define COSMIC_RINGS 5
#define ZOOM_LAYERS 4
`;

  return `${header}
uniform highp vec2 u_res;
uniform highp float u_time;
uniform float u_rot;
uniform float u_tunnelRot;
uniform highp float u_tunnelScroll;
uniform vec2 u_c;
uniform float u_zoom;
uniform float u_hue;
uniform float u_energy;
uniform float u_bass;
uniform float u_playing;
uniform sampler2D u_history;
uniform float u_sceneA;
uniform sampler2D u_previous;
uniform float u_row;
uniform float u_blend;

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float vnoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  float a = hash21(i);
  float b = hash21(i + vec2(1.0, 0.0));
  float c = hash21(i + vec2(0.0, 1.0));
  float d = hash21(i + vec2(1.0, 1.0));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  mat2 m = mat2(0.8, 0.6, -0.6, 0.8);
  for (int i = 0; i < FBM_OCTAVES; i++) {
    v += a * vnoise(p);
    p = m * p * 2.03;
    a *= 0.5;
  }
  return v;
}

// Authentic 3-phase RGB palette from Fractal.svp (offsets 0, 2π/3, 4π/3)
vec3 triPalette(float phase) {
  vec3 c = 0.5 + 0.5 * vec3(
    sin(phase),
    sin(phase + 2.0943951),
    sin(phase + 4.1887902)
  );
  return pow(clamp(c, 0.0, 1.0), vec3(0.88));
}

// Procedural reconstruction of Fractal.svp's embedded 256x256 tileable texture
float sampleTunnelTile(vec2 uv) {
  vec2 t = fract(uv);
  float waveX = 0.045 * sin(t.y * 6.2831853);
  float waveY = 0.045 * sin(t.x * 6.2831853);
  float sx = fract(t.x + waveX);
  float sy = fract(t.y + waveY);

  float qx = step(0.5, sx);
  float qy = step(0.5, sy);
  float isLight = abs(qx - qy);

  float dx = min(abs(sx - 0.5), min(sx, 1.0 - sx));
  float dy = min(abs(sy - 0.5), min(sy, 1.0 - sy));
  float bevel = exp(-min(dx, dy) * 52.0) * 0.68;

  vec2 qUv = fract(vec2(sx, sy) * 2.0);
  float ridges = fbm(qUv * vec2(10.0, 14.0));
  float darkTex = 0.07 + 0.16 * smoothstep(0.32, 0.78, ridges);

  float band = abs(qUv.y - 0.44 - 0.06 * sin(qUv.x * 6.2831853));
  float cloud = fbm(qUv * vec2(4.0, 6.0));
  float horizonDark = exp(-band * 9.0) * (0.55 + 0.35 * cloud);
  float lightTex = clamp(0.76 - horizonDark * 0.65 + (cloud - 0.5) * 0.14, 0.08, 0.85);

  return clamp(mix(darkTex, lightTex, isLight) + bevel, 0.0, 1.0);
}

// Reusable smooth quadratic Julia evaluator: returns vec3(normIter, innerCore, trapSpark)
vec3 evalJulia(vec2 z, vec2 c) {
  float escapeIter = 0.0;
  float escaped = 0.0;
  float minTrap = 100.0;
  float orbitGlow = 0.0;

  for (int i = 0; i < MAX_ITER; i++) {
    float x2 = z.x * z.x;
    float y2 = z.y * z.y;
    float mag2 = x2 + y2;

    if (mag2 > 16.0) {
      float logZn = log(mag2) * 0.5;
      float nu = log(max(logZn / log(2.0), 1e-4)) / log(2.0);
      escapeIter = float(i) + 1.0 - nu;
      escaped = 1.0;
      break;
    }

    minTrap = min(minTrap, mag2);
    orbitGlow += exp(-mag2 * 1.45);
    z = vec2(x2 - y2 + c.x, 2.0 * z.x * z.y + c.y);
  }

  float normIter = escaped > 0.5 ? clamp(escapeIter / float(MAX_ITER), 0.0, 1.0) : 1.0;
  float innerCore = escaped < 0.5
    ? (0.78 + 0.35 * exp(-minTrap * 2.2))
    : pow(normIter, 3.2) * 0.85;
  float trapSpark = clamp(orbitGlow * 0.085, 0.0, 0.65);

  return vec3(normIter, innerCore, trapSpark);
}

// ==================== SCENE 0: FRACTAL TUNNEL (HB's Fractal v1.02) ====================
vec3 sceneFractalTunnel(vec2 p) {
  float r = length(p);
  float ang = atan(p.y, p.x);

  float tunnelU = (ang + u_tunnelRot) / 6.2831853 + 0.04 * sin(r * 4.0 - u_time * 0.8);
  float tunnelV = 0.42 / (r + 0.085) + u_tunnelScroll;

  float tileVal = sampleTunnelTile(vec2(tunnelU, tunnelV));
  float rings = 0.92 + 0.08 * sin(22.0 / (r + 0.16) + u_tunnelScroll * 12.56637);
  float centerFog = smoothstep(0.03, 0.55, r);
  float edgeVignette = 1.0 - smoothstep(0.65, 1.45, r) * 0.28;
  float tunnelLum = tileVal * rings * centerFog * edgeVignette * (0.42 + 0.22 * u_playing + 0.14 * u_energy);
  vec3 bgCol = vec3(tunnelLum * 0.94, tunnelLum * 0.98, tunnelLum * 1.03);

  float cr = cos(u_rot);
  float sr = sin(u_rot);
  vec2 z = mat2(cr, -sr, sr, cr) * p * u_zoom;
  vec3 j = evalJulia(z, u_c);

  float outerVeil = smoothstep(0.05, 0.34, j.x) * 0.42;
  float midShell = pow(smoothstep(0.16, 0.78, j.x), 1.35) * 0.72;
  float intensity = (outerVeil + midShell + j.y * 0.55 + j.z * 0.35);
  intensity *= (0.48 + 0.52 * u_playing + 0.35 * u_energy + 0.18 * u_bass);

  vec3 baseHue = triPalette(u_hue);
  vec3 hiHue = mix(baseHue, vec3(1.0, 0.98, 0.9), 0.55);
  vec3 fractalCol = mix(baseHue, hiHue, clamp(j.y * 0.65 + j.z * 0.45, 0.0, 1.0) * 0.72) * intensity;

  float veilAlpha = clamp(outerVeil * 0.95 + midShell * 0.55, 0.0, 0.78);
  return bgCol * (1.0 - veilAlpha * 0.32) + fractalCol * 0.92;
}

// ==================== SCENE 1: COSMIC WHIMSICAL (Cosmic Nebulae x Whimsical Zoomer) ====================
vec3 sceneCosmicWhimsical(vec2 p) {
  float neb = fbm(p * 2.4 + vec2(u_time * 0.08, -u_time * 0.06));
  float neb2 = fbm(p * 4.2 - vec2(u_time * 0.11, u_time * 0.07));
  vec3 col = vec3(0.03, 0.035, 0.06)
           + vec3(0.18, 0.04, 0.16) * smoothstep(0.32, 0.85, neb) * (0.5 + 0.5 * u_playing)
           + vec3(0.02, 0.12, 0.18) * smoothstep(0.42, 0.88, neb2) * (0.4 + 0.5 * u_energy);

  for (int i = 0; i < COSMIC_RINGS; i++) {
    float fi = float(i);
    float life = fract(u_time * (0.14 + fi * 0.025) + fi * 0.217);
    vec2 center = vec2(
      sin(fi * 2.31 + u_time * 0.22) * 0.58,
      cos(fi * 1.77 - u_time * 0.18) * 0.34
    );
    float targetR = 0.04 + life * (0.28 + 0.16 * u_energy);
    float dRing = abs(length(p - center) - targetR);
    float fade = sin(life * 3.14159265);
    float ringGlow = exp(-dRing * 58.0) * fade * (0.55 + 0.65 * u_playing);
    float ringSoft = exp(-dRing * 16.0) * fade * 0.24;
    vec3 ringTint = mix(vec3(0.86, 0.18, 0.68), vec3(0.55, 0.22, 0.95), fract(fi * 0.37));
    col += ringTint * (ringGlow + ringSoft);
  }

  for (int k = 0; k < 2; k++) {
    float fk = float(k);
    vec2 orbPos = vec2(cos(u_time * 0.38 + fk * 3.14159) * 0.42, sin(u_time * 0.29 + fk * 3.14159) * 0.22);
    vec2 q = p - orbPos;
    float qa = atan(q.y, q.x);
    float qr = length(q);
    float waveR = 0.16 + 0.045 * sin(qa * 7.0 + u_time * 2.2 + fk * 2.0)
                + 0.028 * cos(qa * 4.0 - u_time * 1.7) * (0.5 + u_energy);
    float contour = exp(-abs(qr - waveR) * 85.0) * (0.45 + 0.55 * u_playing);
    col += vec3(0.45, 0.95, 0.96) * contour * 0.72;
  }

  for (int i = 0; i < ZOOM_LAYERS; i++) {
    float fi = float(i);
    float depth = fract(u_tunnelScroll * 0.42 + fi / float(ZOOM_LAYERS));
    float sc = mix(0.45, 2.35, depth);
    float ang = (depth - 0.5) * 1.35 * sin(u_time * 0.28 + fi) + u_rot * 0.25;
    float ca = cos(ang);
    float sa = sin(ang);
    vec2 rp = mat2(ca, -sa, sa, ca) * (p * sc);

    float waveY = 0.24 * sin(rp.x * 5.2 + u_time * 2.1 + fi * 1.7)
                + 0.13 * cos(rp.x * 11.5 - u_time * 3.0 + fi) * (0.45 + 0.8 * u_energy);
    float dy = abs(rp.y - waveY);

    float beads = 0.45 + 0.55 * pow(max(0.0, 0.5 + 0.5 * cos(rp.x * 38.0 + u_time * 4.0)), 2.5);
    float env = sin(depth * 3.14159265) * exp(-abs(rp.x) * 0.65);
    float ribbon = exp(-dy * 42.0) * beads * env * (0.62 + 0.68 * u_playing + 0.35 * u_bass);
    float halo = exp(-dy * 11.0) * env * 0.22;

    vec3 ribCol = mix(
      vec3(0.15, 0.91, 0.65),
      vec3(0.08, 0.68, 1.0),
      0.5 + 0.5 * sin(rp.x * 3.0 + u_time + fi)
    );
    col += ribCol * (ribbon * 1.15 + halo);
  }

  return col;
}

// ==================== SCENE 2: SOLAR EMBER FRACTAL (Novembers Fire x HB's Fractal) ====================
vec3 sceneSolarEmber(vec2 p) {
  float fy = clamp(p.y + 0.52, 0.0, 1.25);

  vec2 flow = vec2(p.x * 2.6, fy * 2.2 - u_time * (0.95 + 0.75 * u_playing));
  float n1 = fbm(flow);
  float n2 = fbm(flow * 2.1 + vec2(n1 * 1.4, -u_time * 0.6));
  float flameShape = (1.15 - fy * 1.08) + (n1 * 0.62 + n2 * 0.45 - 0.52) * (0.85 + 0.45 * u_energy + 0.3 * u_bass);
  float heat = clamp(flameShape, 0.0, 1.35);

  vec3 fireCol = vec3(0.04, 0.015, 0.012);
  fireCol = mix(fireCol, vec3(0.55, 0.05, 0.02), smoothstep(0.05, 0.36, heat));
  fireCol = mix(fireCol, vec3(1.0, 0.35, 0.08), smoothstep(0.32, 0.72, heat));
  fireCol = mix(fireCol, vec3(1.0, 0.78, 0.22), smoothstep(0.68, 1.05, heat));
  fireCol = mix(fireCol, vec3(1.0, 0.96, 0.78), smoothstep(1.0, 1.32, heat));

  vec2 warp = vec2(n1 - 0.5, n2 - 0.5) * (0.22 + 0.14 * u_energy);
  float cr = cos(u_rot * 0.65);
  float sr = sin(u_rot * 0.65);
  vec2 z = mat2(cr, -sr, sr, cr) * (p + warp) * (u_zoom * 0.92);
  vec3 j = evalJulia(z, u_c * 0.94);

  float filigree = (pow(smoothstep(0.18, 0.85, j.x), 1.6) * 0.75 + j.z * 0.42)
                 * (0.38 + 0.62 * u_playing + 0.35 * u_bass);
  vec3 goldTint = mix(vec3(1.0, 0.46, 0.14), vec3(1.0, 0.88, 0.45), clamp(j.y, 0.0, 1.0));

  vec2 emberUv = vec2(p.x * 9.0 + sin(fy * 5.0 + u_time) * 0.4, fy * 9.0 - u_time * 2.2);
  vec2 ei = floor(emberUv);
  vec2 ef = fract(emberUv) - 0.5;
  float sparkSeed = hash21(ei);
  float spark = step(0.86, sparkSeed) * exp(-dot(ef, ef) * 28.0) * (1.0 - fy * 0.75) * (0.4 + 0.8 * u_playing);

  return fireCol * (0.72 + 0.32 * u_playing) + goldTint * filigree * 0.78 + vec3(1.0, 0.72, 0.3) * spark;
}

// ==================== SCENE 3: WORMHOLE STARWAVE (Rabbit Hole x Starwave 1.0) ====================
vec3 sceneWormholeStarwave(vec2 p) {
  vec2 vanish = vec2(sin(u_time * 0.48) * 0.16, cos(u_time * 0.36) * 0.11);
  vec2 q = p - vanish;
  float r = length(q);
  float ang = atan(q.y, q.x);

  float depth = 0.55 / (r + 0.075) + u_tunnelScroll * 2.1;
  float twistAng = ang + 0.22 * sin(depth * 0.35 - u_time * 0.7) + u_tunnelRot * 0.6;

  float lat = abs(fract(depth * 0.85) - 0.5);
  float lon = abs(fract(twistAng * 14.0 / 6.2831853) - 0.5);
  float wireLat = smoothstep(0.055, 0.008, lat);
  float wireLon = smoothstep(0.055, 0.008, lon);
  float wire = max(wireLat, wireLon * 0.85);

  float fog = smoothstep(0.03, 0.44, r) * (1.0 - smoothstep(0.7, 1.5, r) * 0.25);
  vec3 holeTint = mix(vec3(0.32, 0.55, 0.95), vec3(0.72, 0.45, 0.98), 0.5 + 0.5 * sin(depth * 0.5 + u_hue));
  vec3 col = vec3(0.02, 0.022, 0.04) + holeTint * wire * fog * (0.48 + 0.45 * u_playing + 0.28 * u_energy);

  for (int i = 0; i < 4; i++) {
    float fi = float(i);
    float isCenter = step(fi, 0.5);
    float orbitT = u_time * (0.72 + fi * 0.14) + fi * 2.09439;
    float orbitR = mix(0.36 + 0.12 * sin(u_time * 0.6 + fi), 0.04, isCenter);
    vec2 starPos = vanish * 0.4 + vec2(cos(orbitT), sin(orbitT * 1.15)) * orbitR * vec2(1.25, 0.82);

    vec2 velDir = normalize(vec2(-sin(orbitT) * 1.25, cos(orbitT * 1.15) * 0.94) + vec2(0.001));
    vec2 d = p - starPos;
    float dr = length(d);
    float da = atan(d.y, d.x);

    float petals = 0.048 + 0.022 * u_bass + 0.016 * sin(da * 9.0 + u_time * 5.0 + fi)
                 + 0.01 * cos(da * 15.0 - u_time * 7.0);
    float rim = exp(-abs(dr - petals) * 95.0);
    float core = exp(-dr * 28.0) * 0.95;
    float aura = exp(-dr * 9.5) * 0.38;

    float along = dot(d, -velDir);
    float perp = length(d + velDir * max(0.0, along));
    float tail = (1.0 - isCenter) * smoothstep(0.0, 0.04, along) * exp(-along * 5.5) * exp(-perp * 18.0) * 0.52;

    vec3 starTint = mix(vec3(0.84, 0.62, 1.0), vec3(1.0, 0.94, 1.0), clamp(rim + core, 0.0, 1.0));
    col += starTint * (rim * 1.1 + core * 0.8 + aura + tail) * (0.52 + 0.62 * u_playing + 0.25 * u_bass);
  }

  return col;
}

// ==================== SCENE 4: AURORA WORLDRADIO (Signature Multi-Effect Blend) ====================
vec3 sceneAuroraWorldRadio(vec2 p) {
  vec2 ap = vec2(p.x * 1.9, p.y * 1.4);
  float w1 = fbm(ap + vec2(u_time * 0.16, -u_time * 0.12));
  float w2 = fbm(ap * 1.8 - vec2(w1 * 1.3, u_time * 0.18));

  float curtainA = exp(-abs(p.y - 0.16 * sin(p.x * 3.2 + u_time * 0.7) - (w1 - 0.5) * 0.55) * 4.2);
  float curtainB = exp(-abs(p.y + 0.14 * cos(p.x * 2.8 - u_time * 0.6) - (w2 - 0.5) * 0.55) * 4.5);

  vec3 mint = vec3(0.15, 0.91, 0.65);
  vec3 signal = vec3(1.0, 0.35, 0.12);
  vec3 deep = vec3(0.03, 0.04, 0.07);

  vec3 col = deep
           + mint * curtainA * (0.48 + 0.45 * u_playing + 0.25 * u_energy)
           + signal * curtainB * (0.42 + 0.48 * u_playing + 0.32 * u_bass);

  float r = length(p);
  float pulseWave = fract(r * 3.6 - u_tunnelScroll * 0.95);
  float ring = exp(-abs(pulseWave - 0.5) * 36.0) * smoothstep(0.05, 0.28, r) * (1.0 - smoothstep(0.55, 1.25, r));
  col += mix(mint, signal, 0.5 + 0.5 * sin(r * 5.0 - u_time)) * ring * (0.35 + 0.55 * u_bass);

  float cr = cos(u_rot * 0.55);
  float sr = sin(u_rot * 0.55);
  vec2 z = mat2(cr, -sr, sr, cr) * (p + vec2(w1 - 0.5, w2 - 0.5) * 0.15) * (u_zoom * 0.96);
  vec3 j = evalJulia(z, u_c);
  float veil = (pow(smoothstep(0.15, 0.82, j.x), 1.45) * 0.52 + j.z * 0.32) * (0.42 + 0.58 * u_playing);
  vec3 fracTint = mix(mint, mix(signal, vec3(1.0, 0.94, 0.82), 0.45), 0.5 + 0.5 * sin(u_hue + j.x * 3.0));
  col += fracTint * veil * 0.82;

  return col;
}

// Original WorldRadio scenes. Each reads the latest row of the spectrum.
float band(float x) {
  return texture2D(u_history, vec2(clamp(x, 0.025, 0.975), u_row)).r;
}

vec3 pulsoAustral(vec2 p) {
  float r = length(p);
  float a = atan(p.y, p.x + 0.0001);
  float phase = a * 3.0 + u_time;
  float signal = band(abs(sin(a * 0.5)));
  float radius = 0.24 + 0.045 * u_bass + 0.095 * signal;
  float d = abs(r - radius - 0.025 * sin(phase) - 0.012 * cos(17.0 * a - u_time));
  float echo = abs(r - radius * 0.83 + 0.035 * sin(phase));
  vec3 tint = mix(vec3(0.08, 0.98, 0.84), vec3(0.36, 0.19, 1.0), 0.5 + 0.5 * cos(a + u_rot));
  float ticks = smoothstep(0.45, 0.95, cos(a * 80.0)) * exp(-25.0 * abs(r - 0.40));
  return tint * (0.016 / (d + 0.004) + ticks * signal + 0.22 * exp(-6.0 * r))
       + vec3(1.0, 0.36, 0.17) * 0.006 / (echo + 0.004);
}

vec3 rutaNeon(vec2 p) {
  float horizon = p.y - 0.04;
  vec2 sun = p - vec2(0.0, 0.11);
  float disk = 1.0 - smoothstep(0.151, 0.155, length(sun) - u_bass * 0.023);
  float stripes = smoothstep(-0.8, -0.5, sin(135.0 * p.y + u_time));
  vec3 sky = vec3(0.45, 0.04, 0.36) * exp(-4.0 * abs(horizon));
  sky += vec3(1.7, 0.33 + p.y, 0.08) * disk * stripes;
  float skyline = 0.14 * band(fract(abs(p.x))) * smoothstep(0.13, 0.33, abs(p.x));
  if (horizon > skyline) return sky;
  if (horizon > 0.0) return vec3(0.15, 0.8, 1.0) * exp(-180.0 * (skyline - horizon));
  float z = 1.0 / (0.08 - horizon);
  vec2 cell = abs(fract(vec2(p.x * z * 1.8, z * 1.6 - 2.0 * u_time)) - 0.5);
  float wire = smoothstep(0.44, 0.5, max(cell.x, cell.y));
  return vec3(0.07, 0.015, 0.15) + mix(vec3(0.1, 0.88, 1.0), vec3(1.0, 0.08, 0.48),
    0.5 + 0.5 * sin(p.x * 5.0 + u_rot)) * wire * (0.4 + u_energy) * smoothstep(0.0, 0.12, -horizon);
}

vec3 eclipsePlata(vec2 p) {
  float r = length(p);
  float edge = r - 0.18 - 0.025 * u_bass;
  float a = atan(p.y, p.x + 0.0001);
  float flare = 0.6 + 0.4 * sin(9.0 * a + 2.0 * u_time + sin(13.0 * a - u_time));
  vec3 corona = vec3(1.0, 0.47, 0.13) * (0.012 / (abs(edge) + 0.003)
    + flare * exp(-12.0 * abs(edge)) * (0.5 + u_energy));
  vec2 q = vec2(p.x, 4.0 * (p.y + p.x * 0.28));
  float orbit = abs(length(q) - 0.38);
  float shard = band(fract(0.5 + p.x + 0.08 * u_time));
  vec3 belt = vec3(0.26, 0.76, 1.0) * (0.2 + shard) * 0.022 / (orbit + 0.005);
  float star = step(0.986, hash21(floor(p * 96.0))) * (0.4 + 0.3 * sin(u_time + p.x * 30.0));
  return (corona + star + (q.y > 0.0 ? belt : vec3(0.0))) * smoothstep(-0.008, 0.0, edge)
       + (q.y <= 0.0 ? belt : vec3(0.0));
}

vec3 vitralSonoro(vec2 p) {
  float a = atan(p.y, p.x + 0.0001) + u_rot * 0.36;
  float fold = abs(mod(a, 0.785398) - 0.392699);
  vec2 q = vec2(cos(fold), sin(fold)) * length(p) * (12.0 - 1.4 * u_bass);
  q.y += 0.5 * sin(q.x - u_time);
  vec2 tile = floor(q);
  vec2 f = abs(fract(q) - 0.5);
  float v = band(fract(tile.x * 0.11 + tile.y * 0.23));
  float cut = 1.0 - smoothstep(0.40, 0.49, max(f.x, f.y) + 0.18 * min(f.x, f.y));
  vec3 glass = 0.54 + 0.46 * cos(vec3(0.0, 2.1, 4.2) + tile.x * 0.54 + tile.y + u_hue);
  return glass * (0.08 + cut * (0.22 + 2.5 * v * v)) * (1.2 - f.y);
}

vec3 renderScene(float id, vec2 p) {
  if (id < 0.5) return sceneFractalTunnel(p);
  if (id < 1.5) return sceneCosmicWhimsical(p);
  if (id < 2.5) return sceneSolarEmber(p);
  if (id < 3.5) return sceneWormholeStarwave(p);
  if (id < 4.5) return sceneAuroraWorldRadio(p);
  if (id > 8.5) return vitralSonoro(p);
  if (id > 7.5) return eclipsePlata(p);
  if (id > 6.5) return rutaNeon(p);
  if (id > 5.5) return pulsoAustral(p);
  vec2 pos = gl_FragCoord.xy / u_res;
  float strength = texture2D(u_history, vec2(pos.x, fract(u_row + (1.0 - pos.y) * 0.9921875))).r;
  vec3 tint = mix(vec3(0.08, 1.0, 0.66), vec3(0.72, 0.25, 1.0), pos.x);
  return vec3(0.01, 0.03, 0.07) + tint * strength * 1.7 + vec3(1.0, 0.62, 0.1) * pow(strength, 4.0);
}

void main() {
  vec2 uv = (gl_FragCoord.xy - 0.5 * u_res) / min(u_res.x, u_res.y);
  float aspect = u_res.x / max(u_res.y, 1.0);
  vec2 p = aspect > 1.35 ? uv * 1.04 : uv;

  vec3 col = renderScene(u_sceneA, p);
  col = 1.0 - exp(-max(col, vec3(0.0)) * 1.18);
  col *= (0.72 + 0.28 * u_playing);

  if (u_blend < 1.0) {
    vec3 previous = texture2D(u_previous, gl_FragCoord.xy / u_res).rgb;
    col = mix(previous, col, smoothstep(0.0, 1.0, u_blend));
  }
  gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}
`;
}

function computeStationProfile(station) {
  if (!station) {
    return { seed: 0.37, bpm: 108, energy: 0.55, hueOffset: 0.0, preferredScene: 0 };
  }
  const str = `${station.stationuuid || ''}|${station.name || ''}`;
  let hash = 2166136261;
  for (let i = 0; i < str.length; i++) {
    hash ^= str.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const uHash = hash >>> 0;
  const seed = (uHash % 10000) / 10000;
  const tags = String(station.tags || '').toLowerCase();

  let bpm = 112;
  let energy = 0.72;
  if (/drum|dnb|jungle|hardcore|trance/.test(tags)) {
    bpm = 152;
    energy = 0.95;
  } else if (/techno|house|electronic|edm|dance|electro/.test(tags)) {
    bpm = 128;
    energy = 0.88;
  } else if (/rock|metal|punk|indie/.test(tags)) {
    bpm = 122;
    energy = 0.84;
  } else if (/cumbia|salsa|bachata|tropi|cuarteto|chicha/.test(tags)) {
    bpm = 98;
    energy = 0.82;
  } else if (/reggae|dub|ska|hip|rap/.test(tags)) {
    bpm = 92;
    energy = 0.76;
  } else if (/jazz|soul|funk|blues|lofi|lo-fi|chill/.test(tags)) {
    bpm = 86;
    energy = 0.62;
  } else if (/ambient|classical|piano|sleep|meditation/.test(tags)) {
    bpm = 64;
    energy = 0.46;
  } else if (/news|talk|sport|info/.test(tags)) {
    bpm = 76;
    energy = 0.42;
  }

  return {
    seed,
    bpm: bpm + (seed - 0.5) * 10,
    energy,
    hueOffset: seed * Math.PI * 2,
    preferredScene: uHash % VISUAL_SCENES.length,
  };
}

export class FractalVisualizer {
  constructor({
    container,
    canvas,
    hudTitle,
    hudSub,
    btnNextScene,
    btnClose,
    getAudioMetrics,
    onAudioMetrics,
    onFullscreenChange,
  } = {}) {
    this.container = container;
    this.canvas = canvas;
    this.hudTitle = hudTitle || null;
    this.hudSub = hudSub || null;
    this.btnNextScene = btnNextScene || null;
    this.btnClose = btnClose || null;
    this.getAudioMetrics = getAudioMetrics || null;
    this.onAudioMetrics = onAudioMetrics || null;
    this.onFullscreenChange = onFullscreenChange || (() => {});

    this.gl = null;
    this.ctx2d = null;
    this.program = null;
    this.uniforms = {};
    this.useWebGL = false;

    this._rafId = null;
    this._lastTs = 0;
    this._simTime = 0;
    this._rot = 0;
    this._tunnelRot = 0;
    this._tunnelScroll = 0;
    this._hue = 0.85;
    this._renderHue = 0.85;
    this._smoothPlay = 0;
    this._smoothEnergy = 0.18;
    this._smoothBass = 0;
    this._cx = -0.52;
    this._cy = 0.52;

    // Multi-effect crossfade state
    this._sceneA = 0;
    this._sceneB = 0;
    this._blend = 0;
    this._transitioning = false;
    this._sceneAge = 0;

    this._mode = 'radio';
    this._status = 'idle';
    this._volume = 0.85;
    this._muted = false;
    this._station = null;
    this._localTrack = null;
    this._activeMediaId = null;
    this._profile = computeStationProfile(null);

    this._isMobileGpu = detectMobileGpu();
    this._perfScale = 1.0;
    this._avgFrameMs = 16.6;
    this._perfCheckAccum = 0;
    this._smoothGoodAccum = 0;

    this._isFullscreen = false;
    this._nativeFullscreenActive = false;
    this._lastToggleTs = 0;
    this._isVisible = true;
    this._hudHideTimer = null;
    this._lastTapTime = 0;
    this._lastTapX = 0;
    this._lastTapY = 0;

    this._resizeObserver = null;
    this._intersectionObserver = null;

    this._initRenderer();
    this._bindInteractions();
    this._resize();
    this._updateHudText();
    this._startLoop();
  }

  _initRenderer() {
    if (!this.canvas) return;
    try {
      const gl =
        this.canvas.getContext('webgl', {
          alpha: false,
          antialias: false,
          depth: false,
          stencil: false,
          powerPreference: 'default',
          preserveDrawingBuffer: false,
        }) || this.canvas.getContext('experimental-webgl');

      if (gl) {
        const vs = this._compileShader(gl, gl.VERTEX_SHADER, VERTEX_SHADER);
        const fs = this._compileShader(gl, gl.FRAGMENT_SHADER, buildFragmentShader(this._isMobileGpu));
        const prog = gl.createProgram();
        gl.attachShader(prog, vs);
        gl.attachShader(prog, fs);
        gl.linkProgram(prog);
        if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
          throw new Error(gl.getProgramInfoLog(prog) || 'WebGL link failed');
        }

        const buf = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, buf);
        gl.bufferData(
          gl.ARRAY_BUFFER,
          new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
          gl.STATIC_DRAW
        );

        const posLoc = gl.getAttribLocation(prog, 'a_pos');
        gl.enableVertexAttribArray(posLoc);
        gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0);
        gl.useProgram(prog);

        this.gl = gl;
        this.program = prog;
        this.uniforms = {
          res: gl.getUniformLocation(prog, 'u_res'),
          time: gl.getUniformLocation(prog, 'u_time'),
          rot: gl.getUniformLocation(prog, 'u_rot'),
          tunnelRot: gl.getUniformLocation(prog, 'u_tunnelRot'),
          tunnelScroll: gl.getUniformLocation(prog, 'u_tunnelScroll'),
          c: gl.getUniformLocation(prog, 'u_c'),
          zoom: gl.getUniformLocation(prog, 'u_zoom'),
          hue: gl.getUniformLocation(prog, 'u_hue'),
          energy: gl.getUniformLocation(prog, 'u_energy'),
          bass: gl.getUniformLocation(prog, 'u_bass'),
          playing: gl.getUniformLocation(prog, 'u_playing'),
          sceneA: gl.getUniformLocation(prog, 'u_sceneA'),
          row: gl.getUniformLocation(prog, 'u_row'),
          blend: gl.getUniformLocation(prog, 'u_blend'),
        };
        // Capture the outgoing scene once. Never run two scene shaders per pixel.
        gl.activeTexture(gl.TEXTURE1);
        this.previous = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, this.previous);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, 1, 1, 0, gl.RGB, gl.UNSIGNED_BYTE, null);
        gl.uniform1i(gl.getUniformLocation(prog, 'u_previous'), 1);
        gl.activeTexture(gl.TEXTURE0);
        this.history = new Uint8Array(20);
        this.row = 0;
        this.texture = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, this.texture);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.LUMINANCE, 20, 128, 0, gl.LUMINANCE, gl.UNSIGNED_BYTE, null);
        this.useWebGL = true;
        return;
      }
    } catch {
      // Fall back gracefully to Canvas 2D
    }

    this.ctx2d = this.canvas.getContext('2d');
    this.useWebGL = false;
  }

  _compileShader(gl, type, source) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      const info = gl.getShaderInfoLog(shader);
      gl.deleteShader(shader);
      throw new Error(info || 'Shader compile failed');
    }
    return shader;
  }

  _bindInteractions() {
    if (!this.container) return;

    this.container.addEventListener('dblclick', (e) => {
      if (e.target.closest?.('.fractal-fs-actions')) return;
      e.preventDefault();
      this.toggleFullscreen();
    });

    this.container.addEventListener(
      'touchend',
      (e) => {
        if (e.target.closest?.('.fractal-fs-actions')) return;
        if (e.changedTouches.length !== 1) return;
        const touch = e.changedTouches[0];
        const now = performance.now();
        const dt = now - this._lastTapTime;
        const dist = Math.hypot(touch.clientX - this._lastTapX, touch.clientY - this._lastTapY);

        if (dt > 40 && dt < 330 && dist < 34) {
          e.preventDefault();
          this._lastTapTime = 0;
          this.toggleFullscreen();
        } else {
          this._lastTapTime = now;
          this._lastTapX = touch.clientX;
          this._lastTapY = touch.clientY;
          if (this._isFullscreen) {
            this._revealFsHud();
          }
        }
      },
      { passive: false }
    );

    this.container.addEventListener('mousemove', () => {
      if (this._isFullscreen) {
        this._revealFsHud();
      }
    });

    if (this.btnNextScene) {
      this.btnNextScene.addEventListener('click', (e) => {
        e.stopPropagation();
        this.nextScene(1);
        if (this._isFullscreen) this._revealFsHud();
      });
    }

    if (this.btnClose) {
      this.btnClose.addEventListener('click', (e) => {
        e.stopPropagation();
        this.exitFullscreen();
      });
    }

    const onFsChange = () => {
      const fsEl = document.fullscreenElement || document.webkitFullscreenElement;
      if (!fsEl && this._isFullscreen && this._nativeFullscreenActive) {
        this._nativeFullscreenActive = false;
        this._applyFullscreenState(false);
      }
      this._resize();
    };
    document.addEventListener('fullscreenchange', onFsChange);
    document.addEventListener('webkitfullscreenchange', onFsChange);

    window.addEventListener('keydown', (e) => {
      if (!this._isFullscreen) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        this.exitFullscreen();
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        this.nextScene(1);
        this._revealFsHud();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        this.nextScene(-1);
        this._revealFsHud();
      }
    });

    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        this._stopLoop();
      } else if (this._isVisible || this._isFullscreen) {
        this._lastTs = 0;
        this._startLoop();
      }
    });

    if ('ResizeObserver' in window) {
      this._resizeObserver = new ResizeObserver(() => this._resize());
      this._resizeObserver.observe(this.container);
    } else {
      window.addEventListener('resize', () => this._resize());
    }

    if ('IntersectionObserver' in window) {
      this._intersectionObserver = new IntersectionObserver(
        ([entry]) => {
          this._isVisible = entry.isIntersecting;
          if (this._isVisible || this._isFullscreen) {
            this._lastTs = 0;
            this._startLoop();
          } else {
            this._stopLoop();
          }
        },
        { threshold: 0.05 }
      );
      this._intersectionObserver.observe(this.container);
    }
  }

  _resize() {
    if (!this.canvas || !this.container) return;
    const rect = this.container.getBoundingClientRect();
    const cssW = Math.max(1, Math.round(rect.width));
    const cssH = Math.max(1, Math.round(rect.height));

    // Adaptive pixel-budget DPR: crisp on desktop, silky 60 FPS on mobile GPUs (e.g. Adreno 509)
    const nativeDpr = window.devicePixelRatio || 1;
    let baseScale;
    if (this._isMobileGpu) {
      baseScale = this._isFullscreen ? 0.78 : Math.min(nativeDpr, 1.0);
    } else {
      baseScale = Math.min(nativeDpr, 1.5);
    }

    const effScale = baseScale * this._perfScale;
    let w = Math.max(2, Math.round(cssW * effScale));
    let h = Math.max(2, Math.round(cssH * effScale));

    // Hard pixel budget cap so ultrawide/4K or tall FHD+ mobile screens never choke the fragment shader
    const maxPixels = this._isMobileGpu
      ? (this._isFullscreen ? 230000 : 120000)
      : (this._isFullscreen ? 1450000 : 260000);
    const budget = maxPixels * this._perfScale ** 2;
    if (w * h > budget) {
      const shrink = Math.sqrt(budget / (w * h));
      w = Math.max(2, Math.round(w * shrink));
      h = Math.max(2, Math.round(h * shrink));
    }

    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }
    if (this.useWebGL && this.gl) {
      this.gl.viewport(0, 0, w, h);
    }
  }

  getActiveScene() {
    const idx = this._transitioning ? this._sceneB : this._sceneA;
    return VISUAL_SCENES[idx] || VISUAL_SCENES[0];
  }

  transitionToScene(targetIdx) {
    const count = VISUAL_SCENES.length;
    const next = ((targetIdx % count) + count) % count;
    const currentVisible = this._transitioning ? this._sceneB : this._sceneA;
    if (next === currentVisible) return;

    // If mid-transition, snap outgoing slot cleanly to whichever side is dominant
    if (this._transitioning && this._blend >= 0.5) {
      this._sceneA = this._sceneB;
    }
    this._captureNext = true;
    this._sceneB = next;
    this._blend = 0;
    this._transitioning = true;
    this._sceneAge = 0;
    this._updateHudText();
  }

  nextScene(step = 1) {
    const current = this._transitioning ? this._sceneB : this._sceneA;
    this.transitionToScene(current + step);
  }

  setPlaybackState({ mode, status, station, localTrack, volume, muted } = {}) {
    if (mode) this._mode = mode;
    if (status) this._status = status;
    if (typeof volume === 'number') this._volume = volume;
    if (typeof muted === 'boolean') this._muted = muted;

    this._station = station || null;
    this._localTrack = localTrack || null;

    const media = this._mode === 'local' ? this._localTrack : this._station;
    const nextId = this._mode === 'local' ? media?.id || null : media?.stationuuid || null;

    if (media && nextId !== this._activeMediaId) {
      this._activeMediaId = nextId;
      this._profile = computeStationProfile(
        this._mode === 'local'
          ? { stationuuid: media.id, name: media.name, tags: media.artist || '' }
          : media
      );

      // Smoothly crossfade to a different visual blend whenever the station or local track changes
      const current = this._transitioning ? this._sceneB : this._sceneA;
      let target = this._profile.preferredScene;
      if (target === current) {
        target = (current + 1) % VISUAL_SCENES.length;
      }
      this.transitionToScene(target);
    } else if (!media) {
      this._activeMediaId = null;
    }

    if (this.container) {
      this.container.dataset.status = this._status;
    }
    this._updateHudText();
  }

  _updateHudText() {
    const scene = this.getActiveScene();
    const activeName =
      this._mode === 'local'
        ? this._localTrack?.name || 'Reproductor Local'
        : this._station?.name || 'WorldRadio';
    if (this.hudTitle) {
      this.hudTitle.textContent = activeName;
    }
    if (this.hudSub) {
      const statusText =
        this._status === 'playing'
          ? this._mode === 'local'
            ? 'LOCAL'
            : 'EN VIVO'
          : this._status === 'loading'
            ? 'CARGANDO...'
            : this._status === 'paused'
              ? 'EN PAUSA'
              : 'EN ESPERA';
      this.hudSub.textContent = `${statusText} · ${scene.name}`;
    }
  }

  isFullscreen() {
    return this._isFullscreen;
  }

  async toggleFullscreen() {
    const now = performance.now();
    if (now - this._lastToggleTs < 360) return;
    this._lastToggleTs = now;
    if (this._isFullscreen) {
      await this.exitFullscreen();
    } else {
      await this.enterFullscreen();
    }
  }

  async enterFullscreen() {
    if (this._isFullscreen || !this.container) return;
    this._nativeFullscreenActive = false;
    this._applyFullscreenState(true);

    const req =
      this.container.requestFullscreen ||
      this.container.webkitRequestFullscreen ||
      this.container.msRequestFullscreen;

    if (typeof req === 'function') {
      try {
        await req.call(this.container);
        this._nativeFullscreenActive = true;
      } catch {
        this._nativeFullscreenActive = false;
      }
    }
    this._resize();
  }

  async exitFullscreen() {
    if (!this._isFullscreen) return;
    const fsEl = document.fullscreenElement || document.webkitFullscreenElement;
    this._nativeFullscreenActive = false;
    this._applyFullscreenState(false);

    if (fsEl) {
      const exit = document.exitFullscreen || document.webkitExitFullscreen;
      if (typeof exit === 'function') {
        try {
          await exit.call(document);
        } catch {
          // ignore
        }
      }
    }
    this._resize();
  }

  _applyFullscreenState(active) {
    this._isFullscreen = active;
    if (this.container) {
      this.container.classList.toggle('is-fullscreen', active);
      this.container.setAttribute('aria-expanded', String(active));
    }
    document.body.classList.toggle('fractal-fs-open', active);
    this._perfScale = 1.0;
    this._avgFrameMs = 16.6;
    this._perfCheckAccum = 0;
    this._smoothGoodAccum = 0;
    if (active) {
      this._revealFsHud();
      this._lastTs = 0;
      this._startLoop();
    } else {
      clearTimeout(this._hudHideTimer);
      this.container?.classList.remove('is-hud-hidden');
    }
    this.onFullscreenChange(active);
  }

  _revealFsHud() {
    if (!this.container) return;
    this.container.classList.remove('is-hud-hidden');
    clearTimeout(this._hudHideTimer);
    this._hudHideTimer = setTimeout(() => {
      if (this._isFullscreen) {
        this.container?.classList.add('is-hud-hidden');
      }
    }, 3000);
  }

  _startLoop() {
    if (this._rafId !== null) return;
    const step = (ts) => {
      this._rafId = requestAnimationFrame(step);
      if (!this._lastTs) {
        this._lastTs = ts;
        return;
      }
      const rawDtMs = ts - this._lastTs;
      const dt = Math.min(0.05, Math.max(0.001, rawDtMs / 1000));
      this._lastTs = ts;
      this._monitorPerformance(rawDtMs);
      this._update(dt);
      this._render();
    };
    this._rafId = requestAnimationFrame(step);
  }

  _stopLoop() {
    if (this._rafId !== null) {
      cancelAnimationFrame(this._rafId);
      this._rafId = null;
    }
  }

  _monitorPerformance(rawDtMs) {
    if (!this.useWebGL || rawDtMs <= 0) return;
    rawDtMs = Math.min(150, rawDtMs);
    this._avgFrameMs = this._avgFrameMs * 0.9 + rawDtMs * 0.1;
    this._perfCheckAccum += rawDtMs / 1000;

    if (this._perfCheckAccum < 0.65) return;
    this._perfCheckAccum = 0;

    const minScale = this._isMobileGpu ? 0.55 : 0.65;
    if (this._avgFrameMs > 23.5 && this._perfScale > minScale) {
      this._perfScale = Math.max(minScale, +(this._perfScale - 0.12).toFixed(2));
      this._smoothGoodAccum = 0;
      this._resize();
    } else if (this._avgFrameMs < 18 && !this._transitioning && this._perfScale < 1.0) {
      this._smoothGoodAccum += 0.65;
      if (this._smoothGoodAccum >= 2.6) {
        this._perfScale = Math.min(1.0, +(this._perfScale + 0.08).toFixed(2));
        this._smoothGoodAccum = 0;
        this._resize();
      }
    } else {
      this._smoothGoodAccum = 0;
    }
  }

  _update(dt) {
    const isPlaying = this._status === 'playing';
    const isLoading = this._status === 'loading';
    const volScale = this._muted ? 0.25 : 0.35 + 0.65 * this._volume;
    const playTarget = isPlaying ? 1.0 : isLoading ? 0.45 : 0.0;

    // Advance crossfade smoothly
    if (this._transitioning) {
      const fadeSec = this._isMobileGpu ? CROSSFADE_SECONDS_MOBILE : CROSSFADE_SECONDS_DESKTOP;
      this._blend += dt / fadeSec;
      if (this._blend >= 1.0) {
        this._sceneA = this._sceneB;
        this._blend = 0;
        this._transitioning = false;
      }
    } else if (isPlaying) {
      // Gently cycle to the next visual blend during long continuous radio playback
      this._sceneAge += dt;
      if (this._sceneAge >= AUTO_ROTATE_SECONDS) {
        this.nextScene(1);
      }
    }

    const decay = 1 - Math.pow(0.06, dt * 2.5);
    this._smoothPlay += (playTarget - this._smoothPlay) * decay;

    const speed = 0.28 + 0.72 * this._smoothPlay;
    this._simTime += dt * speed;

    const { bpm, energy: genreEnergy, seed, hueOffset } = this._profile;
    const fft = this.getAudioMetrics ? this.getAudioMetrics() : null;
    if (this.onAudioMetrics) {
      this.onAudioMetrics(fft);
    }

    let targetBass;
    let targetEnergy;
    const phraseLull = 0.5 + 0.5 * Math.sin(this._simTime * 0.16 + seed * 12.56);

    if (fft) {
      // Emphasize rising low frequencies instead of sustained bass.
      targetBass = Math.min(1.25, fft.bass + fft.pulse * 0.65);
      targetEnergy = Math.min(1.15, fft.energy * 1.3 + fft.treble * 0.25);
    } else {
      const beatPhase = (this._simTime * bpm) / 60.0;
      const kick = Math.pow(Math.max(0, Math.sin(beatPhase * Math.PI)), 6.0);
      const barSwell = 0.5 + 0.5 * Math.sin(this._simTime * 0.42 + seed * 6.283);
      const shimmer = 0.5 + 0.5 * Math.sin(this._simTime * 3.1 + Math.cos(this._simTime * 1.7));

      targetBass = isPlaying ? (0.35 + 0.65 * kick) * genreEnergy * volScale : 0.08 * barSwell;
      targetEnergy = isPlaying
        ? (0.28 + 0.48 * barSwell + 0.24 * shimmer) * genreEnergy * volScale
        : isLoading
          ? 0.25 + 0.15 * shimmer
          : 0.12;
    }

    const intensity = this.intensity ?? 1;
    targetBass *= intensity;
    targetEnergy *= intensity;
    if (this.history && this._simTime >= (this.nextRow || 0)) {
      this.nextRow = this._simTime + 0.045;
      this.row = (this.row + 127) % 128;
      for (let i = 0; i < 20; i++) {
        const simulated = targetEnergy * (0.6 + 0.4 * Math.sin(i * 2 + this._simTime * 5));
        this.history[i] = Math.min(255, 255 * (fft ? fft.bars[i] * intensity : simulated));
      }
      const gl = this.gl;
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, this.row, 20, 1, gl.LUMINANCE, gl.UNSIGNED_BYTE, this.history);
    }
    const bassSmooth = fft ? 1 - Math.pow(0.005, dt * 6) : 1 - Math.pow(0.02, dt * 4);
    const energySmooth = fft ? 1 - Math.pow(0.02, dt * 5) : 1 - Math.pow(0.08, dt * 3);
    this._smoothBass += (targetBass - this._smoothBass) * bassSmooth;
    this._smoothEnergy += (targetEnergy - this._smoothEnergy) * energySmooth;

    this._tunnelRot += dt * (0.14 + 0.32 * this._smoothEnergy) * Math.sin(this._simTime * 0.13 + 0.8);
    this._tunnelScroll += dt * (0.12 + 0.42 * this._smoothPlay + 0.26 * this._smoothBass);
    this._rot += dt * (0.18 + 0.46 * this._smoothEnergy);

    this._hue = (this._hue + dt * (0.16 + 0.14 * this._smoothEnergy + (fft ? fft.mid * intensity * 0.4 : 0))) % (Math.PI * 2);
    this._renderHue = this._hue + hueOffset * 0.15;

    const orbitAngle = this._simTime * 0.34 + seed * 6.283;
    const radiusBase = 0.44 + 0.44 * phraseLull;
    const radiusAudio = 0.14 * this._smoothEnergy + 0.08 * this._smoothBass;
    const cRadius = Math.min(1.02, radiusBase + radiusAudio * this._smoothPlay);

    const targetCx = cRadius * Math.cos(orbitAngle) - 0.18 * Math.sin(orbitAngle * 0.5);
    const targetCy = cRadius * Math.sin(orbitAngle) + 0.12 * Math.cos(orbitAngle * 0.7);
    this._cx += (targetCx - this._cx) * Math.min(1, dt * 3.5);
    this._cy += (targetCy - this._cy) * Math.min(1, dt * 3.5);
  }

  _render() {
    if (this.useWebGL && this.gl) {
      const gl = this.gl;
      const u = this.uniforms;
      const zoom = 2.65 - 0.55 * this._smoothEnergy - 0.22 * this._smoothBass;

      gl.uniform2f(u.res, this.canvas.width, this.canvas.height);
      gl.uniform1f(u.time, this._simTime);
      gl.uniform1f(u.rot, this._rot);
      gl.uniform1f(u.tunnelRot, this._tunnelRot);
      gl.uniform1f(u.tunnelScroll, this._tunnelScroll);
      gl.uniform2f(u.c, this._cx, this._cy);
      gl.uniform1f(u.zoom, zoom);
      gl.uniform1f(u.hue, this._renderHue);
      gl.uniform1f(u.energy, this._smoothEnergy);
      gl.uniform1f(u.bass, this._smoothBass);
      gl.uniform1f(u.playing, this._smoothPlay);
      gl.uniform1f(u.row, (this.row + 0.5) / 128);
      const capture = this._captureNext && this._transitioning;
      const blend = this._transitioning && !capture;
      gl.uniform1f(u.sceneA, blend ? this._sceneB : this._sceneA);
      gl.uniform1f(u.blend, blend ? this._blend : 1);
      gl.drawArrays(gl.TRIANGLES, 0, 6);
      if (capture) {
        gl.activeTexture(gl.TEXTURE1);
        gl.copyTexImage2D(gl.TEXTURE_2D, 0, gl.RGB, 0, 0, this.canvas.width, this.canvas.height, 0);
        gl.activeTexture(gl.TEXTURE0);
        this._captureNext = false;
      }
      return;
    }

    if (this.ctx2d) {
      const ctx = this.ctx2d;
      const w = this.canvas.width;
      const h = this.canvas.height;
      const cx = w * 0.5;
      const cy = h * 0.5;
      const maxR = Math.hypot(cx, cy);

      ctx.fillStyle = '#090b10';
      ctx.fillRect(0, 0, w, h);

      const hueDeg = ((this._renderHue * 180) / Math.PI + this._sceneA * 65) % 360;
      const grad = ctx.createRadialGradient(cx, cy, 4, cx, cy, maxR * 0.85);
      grad.addColorStop(0, `hsla(${hueDeg}, 90%, 62%, ${0.28 + 0.45 * this._smoothPlay})`);
      grad.addColorStop(0.55, `hsla(${(hueDeg + 48) % 360}, 80%, 40%, ${0.15 + 0.25 * this._smoothEnergy})`);
      grad.addColorStop(1, 'rgba(9, 11, 16, 0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);
    }
  }

  destroy() {
    this._stopLoop();
    clearTimeout(this._hudHideTimer);
    this._resizeObserver?.disconnect();
    this._intersectionObserver?.disconnect();
    this.gl?.deleteTexture(this.previous);
    this.gl?.deleteTexture(this.texture);
  }
}
