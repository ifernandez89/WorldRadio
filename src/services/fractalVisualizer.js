// HB's Fractal v1.02 (Sonique Fractal.svp) — Modern WebGL / GPU Reimplementation
// Reconstructs the authentic 2-layer architecture recovered from Fractal.svp:
//   1) Spinning monochrome polar tunnel with 2x2 diagonal marbled/horizon quadrants & S-curved seams
//   2) Translucent glowing quadratic Julia set (z = z^2 + c) with 3-phase (0, 2π/3, 4π/3) color cycling

const VERTEX_SHADER = `
attribute vec2 a_pos;
void main() {
  gl_Position = vec4(a_pos, 0.0, 1.0);
}
`;

const FRAGMENT_SHADER = `
precision highp float;

uniform vec2 u_res;
uniform float u_time;
uniform float u_rot;
uniform float u_tunnelRot;
uniform float u_tunnelScroll;
uniform vec2 u_c;
uniform float u_zoom;
uniform float u_hue;
uniform float u_energy;
uniform float u_bass;
uniform float u_playing;

// Lightweight deterministic 2D hash & value noise for the marbled quadrant ridges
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
  for (int i = 0; i < 3; i++) {
    v += a * vnoise(p);
    p = m * p * 2.05;
    a *= 0.5;
  }
  return v;
}

// Procedural reconstruction of Fractal.svp's embedded 256x256 tileable grayscale texture
float sampleTunnelTile(vec2 uv) {
  vec2 t = fract(uv);

  // S-curved beveled seams separating the 2x2 quadrants
  float waveX = 0.045 * sin(t.y * 6.2831853);
  float waveY = 0.045 * sin(t.x * 6.2831853);
  float sx = fract(t.x + waveX);
  float sy = fract(t.y + waveY);

  float qx = step(0.5, sx);
  float qy = step(0.5, sy);
  float isLight = abs(qx - qy); // diagonal checkerboard (2 light, 2 dark)

  // Distance to quadrant seam for the bright beveled ridges seen in the original tile
  float dx = min(abs(sx - 0.5), min(sx, 1.0 - sx));
  float dy = min(abs(sy - 0.5), min(sy, 1.0 - sy));
  float seamDist = min(dx, dy);
  float bevel = exp(-seamDist * 52.0) * 0.68;

  // Dark quadrant: fine dark turbulent ridges
  vec2 qUv = fract(vec2(sx, sy) * 2.0);
  float ridges = fbm(qUv * vec2(10.0, 14.0));
  float darkTex = 0.07 + 0.16 * smoothstep(0.32, 0.78, ridges);

  // Light quadrant: misty horizon band with darker central streak (matches embedded_table.png)
  float band = abs(qUv.y - 0.44 - 0.06 * sin(qUv.x * 6.2831853));
  float cloud = fbm(qUv * vec2(4.0, 6.0));
  float horizonDark = exp(-band * 9.0) * (0.55 + 0.35 * cloud);
  float lightTex = clamp(0.76 - horizonDark * 0.65 + (cloud - 0.5) * 0.14, 0.08, 0.85);

  float base = mix(darkTex, lightTex, isLight);
  return clamp(base + bevel, 0.0, 1.0);
}

// Authentic 3-phase RGB palette from Fractal.svp (offsets 0, 2π/3, 4π/3)
vec3 fractalPalette(float phase) {
  vec3 c = 0.5 + 0.5 * vec3(
    sin(phase),
    sin(phase + 2.0943951),
    sin(phase + 4.1887902)
  );
  // Subtle vibrancy lift while preserving classic cyan -> emerald -> gold -> rose cycle
  return pow(clamp(c, 0.0, 1.0), vec3(0.88));
}

void main() {
  vec2 frag = gl_FragCoord.xy;
  vec2 uv = (frag - 0.5 * u_res) / min(u_res.x, u_res.y);

  // Subtle aspect expansion so wide visor fills nicely without clipping
  float aspect = u_res.x / max(u_res.y, 1.0);
  vec2 p = uv;
  if (aspect > 1.35) {
    p *= 1.05;
  }

  // ==================== LAYER 1: POLAR TUNNEL ====================
  float r = length(p);
  float ang = atan(p.y, p.x);

  float tunnelU = (ang + u_tunnelRot) / 6.2831853 + 0.04 * sin(r * 4.0 - u_time * 0.8);
  float tunnelV = 0.42 / (r + 0.085) + u_tunnelScroll;

  float tileVal = sampleTunnelTile(vec2(tunnelU, tunnelV));

  // Subtle concentric depth rings & dark center abyss (visible in HB's Fractal frames)
  float rings = 0.92 + 0.08 * sin(22.0 / (r + 0.16) + u_tunnelScroll * 12.56637);
  float centerFog = smoothstep(0.03, 0.55, r);
  float edgeVignette = 1.0 - smoothstep(0.65, 1.45, r) * 0.28;
  float tunnelLum = tileVal * rings * centerFog * edgeVignette * (0.42 + 0.22 * u_playing + 0.14 * u_energy);
  vec3 bgCol = vec3(tunnelLum * 0.94, tunnelLum * 0.98, tunnelLum * 1.03);

  // ==================== LAYER 2: JULIA SET (z = z^2 + c) ====================
  float cr = cos(u_rot);
  float sr = sin(u_rot);
  mat2 rotMat = mat2(cr, -sr, sr, cr);

  vec2 z = rotMat * p * u_zoom;
  vec2 c = u_c;

  float escapeIter = 0.0;
  float escaped = 0.0;
  float minTrap = 1e6;
  float orbitGlow = 0.0;

  const int MAX_ITER = 26;
  for (int i = 0; i < MAX_ITER; i++) {
    float x2 = z.x * z.x;
    float y2 = z.y * z.y;
    float mag2 = x2 + y2;

    if (mag2 > 16.0) {
      // Smooth continuous iteration count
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

  // Classic HB's Fractal translucent multi-shell layering:
  // Soft outer veil + crisp inner fractal lobes + radiant bright core/island
  float outerVeil = smoothstep(0.05, 0.34, normIter) * 0.42;
  float midShell = pow(smoothstep(0.16, 0.78, normIter), 1.35) * 0.72;
  float innerCore = escaped < 0.5
    ? (0.78 + 0.35 * exp(-minTrap * 2.2))
    : pow(normIter, 3.2) * 0.85;
  float trapSpark = clamp(orbitGlow * 0.085, 0.0, 0.65);

  float fractalIntensity = (outerVeil + midShell + innerCore * 0.55 + trapSpark * 0.35);
  fractalIntensity *= (0.48 + 0.52 * u_playing + 0.35 * u_energy + 0.18 * u_bass);

  vec3 baseHue = fractalPalette(u_hue);
  vec3 highlightHue = mix(baseHue, vec3(1.0, 0.98, 0.9), 0.55);

  // Color shifts slightly hotter toward the inner fractal filaments & core
  float coreMix = clamp(innerCore * 0.65 + trapSpark * 0.45, 0.0, 1.0);
  vec3 fractalCol = mix(baseHue, highlightHue, coreMix * 0.72) * fractalIntensity;

  // Translucent additive-screen composite over the polar tunnel
  // Keeps the spinning tunnel rays faintly visible through the glowing fractal
  float veilAlpha = clamp(outerVeil * 0.95 + midShell * 0.55, 0.0, 0.78);
  vec3 col = bgCol * (1.0 - veilAlpha * 0.32) + fractalCol * 0.92;

  // Gentle bloom / soft highlight compression so bright islands glow without harsh clipping
  col = 1.0 - exp(-col * 1.18);

  // Subtle dark chassis frame softening when paused/idle
  col *= (0.72 + 0.28 * u_playing);

  gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}
`;

// Derive a consistent musical tempo & energy profile from the tuned station
function computeStationProfile(station) {
  if (!station) {
    return { seed: 0.37, bpm: 108, energy: 0.55, hueOffset: 0.0 };
  }
  const str = `${station.stationuuid || ''}|${station.name || ''}`;
  let hash = 2166136261;
  for (let i = 0; i < str.length; i++) {
    hash ^= str.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const seed = ((hash >>> 0) % 10000) / 10000;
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
  };
}

export class FractalVisualizer {
  constructor({
    container,
    canvas,
    hudTitle,
    hudSub,
    hintEl,
    btnClose,
    onFullscreenChange,
  } = {}) {
    this.container = container;
    this.canvas = canvas;
    this.hudTitle = hudTitle || null;
    this.hudSub = hudSub || null;
    this.hintEl = hintEl || null;
    this.btnClose = btnClose || null;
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
    this._hue = 0.85; // Start in classic HB's Fractal cyan/teal range
    this._smoothPlay = 0;
    this._smoothEnergy = 0.18;
    this._smoothBass = 0;
    this._cx = -0.52;
    this._cy = 0.52;

    this._status = 'idle';
    this._volume = 0.85;
    this._muted = false;
    this._station = null;
    this._profile = computeStationProfile(null);

    this._isFullscreen = false;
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
        }) ||
        this.canvas.getContext('experimental-webgl');

      if (gl) {
        const vs = this._compileShader(gl, gl.VERTEX_SHADER, VERTEX_SHADER);
        const fs = this._compileShader(gl, gl.FRAGMENT_SHADER, FRAGMENT_SHADER);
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
        };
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

    // Desktop double-click to toggle fullscreen
    this.container.addEventListener('dblclick', (e) => {
      if (e.target.closest?.('.fractal-fs-close')) return;
      e.preventDefault();
      this.toggleFullscreen();
    });

    // Reliable mobile double-tap (avoids browser zoom & works on iOS/Android)
    this.container.addEventListener(
      'touchend',
      (e) => {
        if (e.target.closest?.('.fractal-fs-close')) return;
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

    // Reveal floating fullscreen HUD briefly on pointer move
    this.container.addEventListener('mousemove', () => {
      if (this._isFullscreen) {
        this._revealFsHud();
      }
    });

    if (this.btnClose) {
      this.btnClose.addEventListener('click', (e) => {
        e.stopPropagation();
        this.exitFullscreen();
      });
    }

    // Keep state synced when native browser fullscreen exits via Escape or OS gesture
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

    // Escape key fallback (especially when in CSS overlay fullscreen without native API)
    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && this._isFullscreen) {
        e.preventDefault();
        this.exitFullscreen();
      }
    });

    // Pause animation when browser tab is hidden to save battery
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
    const dpr = Math.min(window.devicePixelRatio || 1, this._isFullscreen ? 1.75 : 1.5);
    const w = Math.max(2, Math.round(cssW * dpr));
    const h = Math.max(2, Math.round(cssH * dpr));

    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }
    if (this.useWebGL && this.gl) {
      this.gl.viewport(0, 0, w, h);
    }
  }

  setPlaybackState({ status, station, volume, muted } = {}) {
    if (status) this._status = status;
    if (typeof volume === 'number') this._volume = volume;
    if (typeof muted === 'boolean') this._muted = muted;

    if (station && station.stationuuid !== this._station?.stationuuid) {
      this._station = station;
      this._profile = computeStationProfile(station);
    } else if (!station) {
      this._station = null;
    }

    if (this.container) {
      this.container.dataset.status = this._status;
    }

    if (this.hudTitle) {
      this.hudTitle.textContent = this._station?.name || 'WorldRadio · HB\'s Fractal';
    }
    if (this.hudSub) {
      const subParts = [];
      if (this._status === 'playing') subParts.push('EN VIVO');
      else if (this._status === 'loading') subParts.push('SINTONIZANDO...');
      else if (this._status === 'paused') subParts.push('EN PAUSA');
      else subParts.push('EN ESPERA');
      subParts.push("HB's Fractal");
      this.hudSub.textContent = subParts.join(' · ');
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
        // iOS Safari or blocked native fullscreen: CSS full-viewport overlay stays active seamlessly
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
    }, 2800);
  }

  _startLoop() {
    if (this._rafId !== null) return;
    const step = (ts) => {
      this._rafId = requestAnimationFrame(step);
      if (!this._lastTs) {
        this._lastTs = ts;
        return;
      }
      const dt = Math.min(0.05, Math.max(0.001, (ts - this._lastTs) / 1000));
      this._lastTs = ts;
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

  _update(dt) {
    const isPlaying = this._status === 'playing';
    const isLoading = this._status === 'loading';
    const volScale = this._muted ? 0.25 : 0.35 + 0.65 * this._volume;
    const playTarget = isPlaying ? 1.0 : isLoading ? 0.45 : 0.0;

    // Exponential smoothing (~0.94/frame decay like HB's Fractal)
    const decay = 1 - Math.pow(0.06, dt * 2.5);
    this._smoothPlay += (playTarget - this._smoothPlay) * decay;

    // Advance simulation clock faster when playing
    const speed = 0.28 + 0.72 * this._smoothPlay;
    this._simTime += dt * speed;

    // Synthesize a rich musical beat/energy envelope shaped by station tempo & genre
    const { bpm, energy: genreEnergy, seed, hueOffset } = this._profile;
    const beatPhase = (this._simTime * bpm) / 60.0;
    const kick = Math.pow(Math.max(0, Math.sin(beatPhase * Math.PI)), 6.0);
    const barSwell = 0.5 + 0.5 * Math.sin(this._simTime * 0.42 + seed * 6.283);
    const phraseLull = 0.5 + 0.5 * Math.sin(this._simTime * 0.16 + seed * 12.56);
    const shimmer = 0.5 + 0.5 * Math.sin(this._simTime * 3.1 + Math.cos(this._simTime * 1.7));

    const targetBass = isPlaying ? (0.35 + 0.65 * kick) * genreEnergy * volScale : 0.08 * barSwell;
    const targetEnergy = isPlaying
      ? (0.28 + 0.48 * barSwell + 0.24 * shimmer) * genreEnergy * volScale
      : isLoading
        ? 0.25 + 0.15 * shimmer
        : 0.12;

    this._smoothBass += (targetBass - this._smoothBass) * (1 - Math.pow(0.02, dt * 4));
    this._smoothEnergy += (targetEnergy - this._smoothEnergy) * (1 - Math.pow(0.08, dt * 3));

    // Tunnel & fractal rotations (gentle hypnotic drift when idle, dynamic when playing)
    this._tunnelRot += dt * (0.14 + 0.32 * this._smoothEnergy) * Math.sin(this._simTime * 0.13 + 0.8);
    this._tunnelScroll += dt * (0.12 + 0.42 * this._smoothPlay + 0.26 * this._smoothBass);
    this._rot += dt * (0.18 + 0.46 * this._smoothEnergy);

    // Classic 3-phase color cycling (~20-30s full rainbow loop, accelerated slightly by energy)
    this._hue = (this._hue + dt * (0.16 + 0.14 * this._smoothEnergy)) % (Math.PI * 2);
    const activeHue = this._hue + hueOffset * 0.15;
    this._renderHue = activeHue;

    // Julia constant c(t) orbit:
    // Periodically dips toward the connected golden island regime (|c| ~ 0.38..0.58)
    // and blooms outward into twin luminous spiral lobes (|c| ~ 0.72..0.98) on energetic phrases!
    const orbitAngle = this._simTime * 0.34 + seed * 6.283;
    const radiusBase = 0.44 + 0.44 * phraseLull;
    const radiusAudio = 0.14 * this._smoothEnergy + 0.08 * this._smoothBass;
    const cRadius = Math.min(1.02, radiusBase + radiusAudio * this._smoothPlay);

    // Slight Lissajous modulation keeps the Julia shapes endlessly varied and organic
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
      gl.uniform1f(u.hue, this._renderHue ?? this._hue);
      gl.uniform1f(u.energy, this._smoothEnergy);
      gl.uniform1f(u.bass, this._smoothBass);
      gl.uniform1f(u.playing, this._smoothPlay);
      gl.drawArrays(gl.TRIANGLES, 0, 6);
      return;
    }

    // Lightweight Canvas 2D fallback (if WebGL is unavailable)
    if (this.ctx2d) {
      const ctx = this.ctx2d;
      const w = this.canvas.width;
      const h = this.canvas.height;
      const cx = w * 0.5;
      const cy = h * 0.5;
      const maxR = Math.hypot(cx, cy);

      ctx.fillStyle = '#090b10';
      ctx.fillRect(0, 0, w, h);

      const hueDeg = (((this._renderHue ?? this._hue) * 180) / Math.PI) % 360;
      const grad = ctx.createRadialGradient(cx, cy, 4, cx, cy, maxR * 0.85);
      grad.addColorStop(0, `hsla(${hueDeg}, 90%, 62%, ${0.28 + 0.45 * this._smoothPlay})`);
      grad.addColorStop(0.55, `hsla(${(hueDeg + 40) % 360}, 80%, 40%, ${0.15 + 0.25 * this._smoothEnergy})`);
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
  }
}
