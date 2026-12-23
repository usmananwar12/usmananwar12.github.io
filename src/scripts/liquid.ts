/**
 * Liquidity surface: the hero backdrop.
 *
 * A slowly flowing, domain-warped noise height field drawn as fine contour
 * lines (a depth chart read as a topographic map) with an ordered-dither
 * stipple between levels so it looks printed. Raw WebGL 1, no libraries.
 *
 * The pointer disturbs the surface through a low-resolution trail buffer
 * (two ping-pong framebuffers): every frame the previous trail is diffused,
 * decayed and stamped with the pointer's last movement. The draw pass reads
 * the trail to raise a hill under the wake, drag the noise domain along the
 * direction of travel and ride ripple rings on it, so contours bend and then
 * relax over a second or two. The trail lives in plain RGBA8, so it works
 * everywhere WebGL does.
 *
 * The canvas is transparent: it only draws ink. The page background shows
 * through, which keeps the BUILD/BREAK wipe seamless while the ink colour
 * blends via `setPalette()`.
 *
 * The loop stops when the canvas is offscreen or the tab is hidden, renders a
 * single still frame under reduced motion, survives context loss, and returns
 * an inert handle if WebGL is unavailable.
 */

export type RGB = readonly [number, number, number];

export interface LiquidPalette {
  /** Contour and stipple colour, 0-1 RGB. */
  line: RGB;
  /** Colour of the contour levels picked out near the pointer. */
  accent: RGB;
  /** Opacity of ordinary contour lines. */
  lineAlpha: number;
  /** Opacity of the stipple dots between lines. */
  shadeAlpha: number;
  /** Opacity of accent contour lines at full heat. */
  accentAlpha: number;
}

export interface LiquidOptions {
  palette?: LiquidPalette;
  /** Render one still frame instead of animating. Defaults to the media query. */
  reducedMotion?: boolean;
  /** Upper bound for the backing-store pixel ratio. */
  maxDpr?: number;
  /** Upper bound for backing-store pixels; the ratio is lowered to respect it. */
  maxPixels?: number;
}

export interface LiquidHandle {
  /** False when WebGL was unavailable and nothing will be drawn. */
  readonly ok: boolean;
  /** Blend to a new palette over `seconds` (0 = immediately). */
  setPalette(next: LiquidPalette, seconds?: number): void;
  /** Let the contours rise into view, low ground first. Hidden until called. */
  reveal(seconds?: number): void;
  destroy(): void;
}

const DEFAULT_PALETTE: LiquidPalette = {
  line: [0.925, 0.906, 0.859],
  accent: [0.831, 1, 0.227],
  lineAlpha: 0.2,
  shadeAlpha: 0.07,
  accentAlpha: 0.9,
};

const PRECISION = /* glsl */ `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
`;

const VERT = /* glsl */ `
attribute vec2 a_pos;
varying vec2 v_uv;
void main() {
  v_uv = a_pos * 0.5 + 0.5;
  gl_Position = vec4(a_pos, 0.0, 1.0);
}
`;

/** Trail buffer: R = disturbance, GB = direction of travel (signed, around MID). */
const SIM_FRAG = /* glsl */ `${PRECISION}
uniform sampler2D u_prev;
uniform vec2 u_texel;
uniform vec4 u_seg;
uniform vec2 u_vel;
uniform float u_force;
uniform float u_radius;
uniform float u_aspect;
uniform float u_decay;
uniform float u_fade;
varying vec2 v_uv;

const float MID = 128.0 / 255.0;

void main() {
  vec4 c = texture2D(u_prev, v_uv);
  vec4 n = texture2D(u_prev, v_uv + vec2(u_texel.x, 0.0))
         + texture2D(u_prev, v_uv - vec2(u_texel.x, 0.0))
         + texture2D(u_prev, v_uv + vec2(0.0, u_texel.y))
         + texture2D(u_prev, v_uv - vec2(0.0, u_texel.y));
  vec4 s = mix(c, n * 0.25, 0.42);

  // The constant fade guarantees 8-bit values reach zero instead of sticking.
  float inten = max(s.r * u_decay - u_fade, 0.0);
  vec2 vel = (s.gb - MID) * u_decay;

  vec2 asp = vec2(u_aspect, 1.0);
  vec2 p = v_uv * asp;
  vec2 a = u_seg.xy * asp;
  vec2 b = u_seg.zw * asp;
  vec2 pa = p - a;
  vec2 ba = b - a;
  float along = clamp(dot(pa, ba) / max(dot(ba, ba), 0.000001), 0.0, 1.0);
  float d = length(pa - ba * along);
  float splat = exp(-(d * d) / (u_radius * u_radius)) * u_force;

  inten = inten + splat * (1.0 - inten);
  vel = mix(vel, u_vel * 0.5, clamp(splat, 0.0, 1.0));

  gl_FragColor = vec4(inten, clamp(vel + MID, 0.0, 1.0), 1.0);
}
`;

const DRAW_FRAG = /* glsl */ `#extension GL_OES_standard_derivatives : enable
${PRECISION}
uniform vec2 u_res;
uniform float u_time;
uniform float u_dpr;
uniform float u_cell;
uniform sampler2D u_trail;
uniform vec3 u_pointer;
uniform vec3 u_line;
uniform vec3 u_accent;
uniform vec3 u_alpha;
uniform float u_reveal;
varying vec2 v_uv;

const float MID = 128.0 / 255.0;
const float LEVELS = 8.0;

// 2D simplex noise (Ian McEwan, Ashima Arts; MIT).
vec3 permute(vec3 x) {
  return mod(((x * 34.0) + 1.0) * x, 289.0);
}

float snoise(vec2 v) {
  const vec4 C = vec4(0.211324865405187, 0.366025403784439, -0.577350269189626, 0.024390243902439);
  vec2 i = floor(v + dot(v, C.yy));
  vec2 x0 = v - i + dot(i, C.xx);
  vec2 i1 = (x0.x > x0.y) ? vec2(1.0, 0.0) : vec2(0.0, 1.0);
  vec4 x12 = x0.xyxy + C.xxzz;
  x12.xy -= i1;
  i = mod(i, 289.0);
  vec3 p = permute(permute(i.y + vec3(0.0, i1.y, 1.0)) + i.x + vec3(0.0, i1.x, 1.0));
  vec3 m = max(0.5 - vec3(dot(x0, x0), dot(x12.xy, x12.xy), dot(x12.zw, x12.zw)), 0.0);
  m = m * m;
  m = m * m;
  vec3 x = 2.0 * fract(p * C.www) - 1.0;
  vec3 h = abs(x) - 0.5;
  vec3 ox = floor(x + 0.5);
  vec3 a0 = x - ox;
  m *= 1.79284291400159 - 0.85373472095314 * (a0 * a0 + h * h);
  vec3 g;
  g.x = a0.x * x0.x + h.x * x0.y;
  g.yz = a0.yz * x12.xz + h.yz * x12.yw;
  return 130.0 * dot(m, g);
}

// Domain-warped height field, roughly -0.9 .. 0.9.
float field(vec2 p, float t) {
  vec2 w = vec2(
    snoise(p * 0.45 + vec2(0.0, t * 0.021)),
    snoise(p * 0.45 + vec2(7.3, 2.1 - t * 0.017))
  );
  vec2 q = p + w * 0.6;
  float h = snoise(q * 0.62 + vec2(t * 0.016, -t * 0.009)) * 0.68;
  h += snoise(q * 1.35 + vec2(3.1 - t * 0.022, 3.1 + t * 0.012)) * 0.2;
  return h;
}

float bayer2(vec2 a) {
  a = floor(a);
  return fract(a.x / 2.0 + a.y * a.y * 0.75);
}

float bayer4(vec2 a) {
  return bayer2(0.5 * a) * 0.25 + bayer2(a);
}

void main() {
  float aspect = u_res.x / u_res.y;
  vec4 tr = texture2D(u_trail, v_uv);
  float s = tr.r;
  vec2 vel = tr.gb - MID;

  vec2 p = (v_uv - 0.5) * vec2(aspect, 1.0) * 2.1;
  // The wake drags the surface along the direction the pointer travelled.
  p -= vel * s * 0.34;

  float h = field(p, u_time);
  // A hill under the wake, with ripple rings riding its slope as it relaxes.
  h += s * 0.2 + s * 0.07 * sin(s * 15.0 - u_time * 4.0);

  float f = h * LEVELS;
  float df = max(fwidth(f), 0.0001);
  float idx = floor(f + 0.5);
  float dist = abs(f - idx) / df;
  float major = 1.0 - step(0.5, mod(idx, 4.0));
  float halfW = (0.45 + 0.25 * major) * u_dpr;
  float ink = 1.0 - smoothstep(halfW - 0.5, halfW + 0.5, dist);
  // Where levels bunch up tighter than a few pixels, let them fade out.
  ink *= 1.0 - smoothstep(0.35, 0.8, df);

  // The accent picks out every other level near the pointer and along the wake.
  vec2 dp = (v_uv - u_pointer.xy) * vec2(aspect, 1.0);
  float prox = exp(-dot(dp, dp) / 0.05) * u_pointer.z;
  float heat = clamp(max(prox, s * 1.4), 0.0, 1.0);
  float pick = 1.0 - step(0.5, mod(idx, 2.0));
  float acc = heat * pick;

  // Reveal: low ground first, like a basin filling.
  float hn = clamp(0.5 + 0.55 * h, 0.0, 1.0);
  float rev = smoothstep(hn, hn + 0.2, u_reveal * 1.2);

  float aInk = ink * mix(u_alpha.x * mix(0.62, 1.0, major), u_alpha.z, acc) * rev;
  vec3 cInk = mix(u_line, u_accent, acc);

  // Ordered-dither stipple, denser on low ground, flat within each band.
  float band = floor(f);
  float tone = clamp(0.22 - band / LEVELS * 0.5, 0.0, 0.6);
  vec2 cell = floor(gl_FragCoord.xy / u_cell);
  float dots = step(bayer4(cell) + 0.03, tone);
  float aDot = dots * u_alpha.y * rev;

  float a = aInk + aDot * (1.0 - aInk);
  vec3 rgb = cInk * aInk + u_line * aDot * (1.0 - aInk);
  gl_FragColor = vec4(rgb, a);
}
`;

const SIM_UNIFORMS = [
  'u_prev',
  'u_texel',
  'u_seg',
  'u_vel',
  'u_force',
  'u_radius',
  'u_aspect',
  'u_decay',
  'u_fade',
] as const;

const DRAW_UNIFORMS = [
  'u_res',
  'u_time',
  'u_dpr',
  'u_cell',
  'u_trail',
  'u_pointer',
  'u_line',
  'u_accent',
  'u_alpha',
  'u_reveal',
] as const;

type Locations<K extends string> = Record<K, WebGLUniformLocation | null>;

interface Target {
  tex: WebGLTexture;
  fbo: WebGLFramebuffer;
}

interface Resources {
  draw: WebGLProgram;
  sim: WebGLProgram;
  uDraw: Locations<(typeof DRAW_UNIFORMS)[number]>;
  uSim: Locations<(typeof SIM_UNIFORMS)[number]>;
  quad: WebGLBuffer;
  targets: [Target, Target] | null;
  simW: number;
  simH: number;
  /** Index of the target holding the latest trail. */
  read: 0 | 1;
}

function compile(gl: WebGLRenderingContext, type: number, source: string): WebGLShader | null {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    if (import.meta.env?.DEV && !gl.isContextLost()) {
      console.warn('[liquid] shader failed to compile:', gl.getShaderInfoLog(shader));
    }
    gl.deleteShader(shader);
    return null;
  }
  return shader;
}

function link(gl: WebGLRenderingContext, vertex: string, fragment: string): WebGLProgram | null {
  const vs = compile(gl, gl.VERTEX_SHADER, vertex);
  const fs = compile(gl, gl.FRAGMENT_SHADER, fragment);
  const program = gl.createProgram();
  if (!vs || !fs || !program) return null;
  gl.attachShader(program, vs);
  gl.attachShader(program, fs);
  gl.bindAttribLocation(program, 0, 'a_pos');
  gl.linkProgram(program);
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    if (import.meta.env?.DEV && !gl.isContextLost()) {
      console.warn('[liquid] program failed to link:', gl.getProgramInfoLog(program));
    }
    gl.deleteProgram(program);
    return null;
  }
  return program;
}

function locate<K extends string>(gl: WebGLRenderingContext, program: WebGLProgram, names: readonly K[]): Locations<K> {
  const out = {} as Locations<K>;
  for (const name of names) out[name] = gl.getUniformLocation(program, name);
  return out;
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const ease = (t: number) => t * t * (3 - 2 * t);

type Flat = [number, number, number, number, number, number, number, number, number];
const flatten = (p: LiquidPalette): Flat => [
  p.line[0],
  p.line[1],
  p.line[2],
  p.accent[0],
  p.accent[1],
  p.accent[2],
  p.lineAlpha,
  p.shadeAlpha,
  p.accentAlpha,
];

export function initLiquid(canvas: HTMLCanvasElement, options: LiquidOptions = {}): LiquidHandle {
  const inert: LiquidHandle = { ok: false, setPalette() {}, reveal() {}, destroy() {} };

  const still = options.reducedMotion ?? window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const maxDpr = options.maxDpr ?? 1.75;
  const maxPixels = options.maxPixels ?? 3_000_000;

  let context: WebGLRenderingContext | null = null;
  try {
    context = canvas.getContext('webgl', {
      alpha: true,
      premultipliedAlpha: true,
      antialias: false,
      depth: false,
      stencil: false,
      preserveDrawingBuffer: false,
      powerPreference: 'high-performance',
    });
  } catch {
    context = null;
  }
  if (!context) return inert;
  const gl: WebGLRenderingContext = context;

  /* ------------------------------------------------------------ resources */

  function createTarget(w: number, h: number): Target | null {
    const tex = gl.createTexture();
    const fbo = gl.createFramebuffer();
    if (!tex || !fbo) return null;
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.deleteTexture(tex);
      gl.deleteFramebuffer(fbo);
      return null;
    }
    // Calm surface: no disturbance, no direction.
    gl.viewport(0, 0, w, h);
    gl.clearColor(0, 128 / 255, 128 / 255, 1);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    return { tex, fbo };
  }

  function build(): Resources | null {
    if (gl.isContextLost()) return null;
    if (!gl.getExtension('OES_standard_derivatives')) return null;
    const draw = link(gl, VERT, DRAW_FRAG);
    const sim = link(gl, VERT, SIM_FRAG);
    const quad = gl.createBuffer();
    if (!draw || !sim || !quad) return null;

    // One oversized triangle covers the viewport.
    gl.bindBuffer(gl.ARRAY_BUFFER, quad);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);
    gl.activeTexture(gl.TEXTURE0);

    return {
      draw,
      sim,
      uDraw: locate(gl, draw, DRAW_UNIFORMS),
      uSim: locate(gl, sim, SIM_UNIFORMS),
      quad,
      targets: null,
      simW: 0,
      simH: 0,
      read: 0,
    };
  }

  function ensureTargets(r: Resources, w: number, h: number) {
    if (r.targets && r.simW === w && r.simH === h) return;
    if (r.targets) {
      for (const t of r.targets) {
        gl.deleteTexture(t.tex);
        gl.deleteFramebuffer(t.fbo);
      }
      r.targets = null;
    }
    const a = createTarget(w, h);
    const b = createTarget(w, h);
    if (a && b) {
      r.targets = [a, b];
      r.simW = w;
      r.simH = h;
      r.read = 0;
    }
  }

  let res: Resources | null = build();
  if (!res) return inert;

  /* ---------------------------------------------------------------- state */

  let destroyed = false;
  let lost = false;
  let visible = false;
  let running = false;
  let raf = 0;
  let lastFrame = 0;
  // Start somewhere interesting rather than at the noise origin.
  let time = 37;

  let cssW = 0;
  let cssH = 0;
  let bufferDpr = 1;
  let quality = 1;
  let frameAvg = 1 / 60;
  let frameCount = 0;

  // Palette blending.
  let palNow = flatten(options.palette ?? DEFAULT_PALETTE);
  let palFrom = palNow;
  let palTo = palNow;
  let palStart = 0;
  let palDur = 0;

  // Reveal.
  let reveal = still ? 1 : 0;
  let revealStart = -1;
  let revealDur = 0;

  // Pointer.
  const ptr = { x: 0, y: 0, has: false, moved: false, tap: false, fine: true };
  let prevU = 0;
  let prevV = 0;
  let hasPrev = false;
  let ptrU = 0.5;
  let ptrV = 0.5;
  let inside = false;
  let presence = 0;
  let lastActive = -1e9;
  let wanderU = 0.5;
  let wanderV = 0.5;
  let hasWander = false;

  /* --------------------------------------------------------------- sizing */

  function resize() {
    if (!res || cssW <= 0 || cssH <= 0) return;
    let dpr = Math.min(window.devicePixelRatio || 1, maxDpr) * quality;
    const pixels = cssW * cssH * dpr * dpr;
    if (pixels > maxPixels) dpr *= Math.sqrt(maxPixels / pixels);
    dpr = Math.max(dpr, 0.5);
    const w = Math.max(1, Math.round(cssW * dpr));
    const h = Math.max(1, Math.round(cssH * dpr));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    bufferDpr = w / cssW;
    ensureTargets(res, clamp(Math.round(cssW / 6), 96, 320), clamp(Math.round(cssH / 6), 64, 256));
  }

  /* ------------------------------------------------------------- stepping */

  /** Advance the trail buffer by one frame. */
  function step(dt: number, now: number) {
    const r = res;
    if (!r || !r.targets) return;
    const aspect = cssW / cssH;

    let force = 0;
    let velX = 0;
    let velY = 0;
    let segA = ptrU;
    let segB = ptrV;
    let segC = ptrU;
    let segD = ptrV;

    if (ptr.has && (ptr.moved || ptr.tap)) {
      const rect = canvas.getBoundingClientRect();
      const u = rect.width > 0 ? (ptr.x - rect.left) / rect.width : 0.5;
      const v = rect.height > 0 ? 1 - (ptr.y - rect.top) / rect.height : 0.5;
      inside = u > -0.04 && u < 1.04 && v > -0.04 && v < 1.04;
      if (inside) {
        if (!hasPrev) {
          prevU = u;
          prevV = v;
        }
        const dx = (u - prevU) * aspect;
        const dy = v - prevV;
        const dist = Math.hypot(dx, dy);
        const speed = dist / Math.max(dt, 0.008);
        force = Math.min(0.9, speed * 0.55);
        if (ptr.tap) force = Math.max(force, 0.85);
        if (dist > 1e-5) {
          const m = Math.min(1, speed * 0.6) / dist;
          velX = dx * m;
          velY = dy * m;
        }
        segA = prevU;
        segB = prevV;
        segC = u;
        segD = v;
        prevU = u;
        prevV = v;
        hasPrev = true;
        ptrU = u;
        ptrV = v;
        lastActive = now;
        hasWander = false;
      } else {
        hasPrev = false;
      }
      ptr.moved = false;
      ptr.tap = false;
    } else if (now - lastActive > 2600) {
      // Nobody is stirring: a slow wanderer keeps the surface alive.
      const a = time * 0.21;
      const u = 0.5 + 0.34 * Math.sin(a + 1.3);
      const v = 0.52 + 0.26 * Math.sin(a * 1.37);
      if (!hasWander) {
        wanderU = u;
        wanderV = v;
      }
      const dx = (u - wanderU) * aspect;
      const dy = v - wanderV;
      const dist = Math.hypot(dx, dy);
      if (dist > 1e-6) {
        velX = (dx / dist) * 0.35;
        velY = (dy / dist) * 0.35;
      }
      force = 0.016;
      segA = wanderU;
      segB = wanderV;
      segC = u;
      segD = v;
      wanderU = u;
      wanderV = v;
      hasWander = true;
    }

    const target = ptr.has && ptr.fine && inside ? 1 : 0;
    presence += (target - presence) * (1 - Math.exp(-dt * 6));

    const src = r.targets[r.read];
    const dstIndex: 0 | 1 = r.read === 0 ? 1 : 0;
    const dst = r.targets[dstIndex];

    gl.bindFramebuffer(gl.FRAMEBUFFER, dst.fbo);
    gl.viewport(0, 0, r.simW, r.simH);
    gl.useProgram(r.sim);
    gl.bindTexture(gl.TEXTURE_2D, src.tex);
    gl.uniform1i(r.uSim.u_prev, 0);
    gl.uniform2f(r.uSim.u_texel, 1 / r.simW, 1 / r.simH);
    gl.uniform4f(r.uSim.u_seg, segA, segB, segC, segD);
    gl.uniform2f(r.uSim.u_vel, velX, velY);
    gl.uniform1f(r.uSim.u_force, force);
    gl.uniform1f(r.uSim.u_radius, 0.055);
    gl.uniform1f(r.uSim.u_aspect, aspect);
    gl.uniform1f(r.uSim.u_decay, Math.exp(-dt / 0.85));
    gl.uniform1f(r.uSim.u_fade, 0.24 * dt);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    r.read = dstIndex;
  }

  function render(now: number) {
    const r = res;
    if (!r || !r.targets) return;

    if (palDur > 0) {
      const k = clamp((now - palStart) / palDur, 0, 1);
      const e = ease(k);
      palNow = palFrom.map((v, i) => mix(v, palTo[i] ?? v, e)) as Flat;
      if (k >= 1) palDur = 0;
    }
    if (revealStart >= 0) {
      const k = revealDur > 0 ? clamp((now - revealStart) / revealDur, 0, 1) : 1;
      reveal = 1 - Math.pow(1 - k, 3);
      if (k >= 1) revealStart = -1;
    }

    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.useProgram(r.draw);
    gl.bindTexture(gl.TEXTURE_2D, r.targets[r.read].tex);
    gl.uniform1i(r.uDraw.u_trail, 0);
    gl.uniform2f(r.uDraw.u_res, canvas.width, canvas.height);
    gl.uniform1f(r.uDraw.u_time, time);
    gl.uniform1f(r.uDraw.u_dpr, bufferDpr);
    gl.uniform1f(r.uDraw.u_cell, Math.max(1, Math.round(2 * bufferDpr)));
    gl.uniform3f(r.uDraw.u_pointer, ptrU, ptrV, presence);
    gl.uniform3f(r.uDraw.u_line, palNow[0], palNow[1], palNow[2]);
    gl.uniform3f(r.uDraw.u_accent, palNow[3], palNow[4], palNow[5]);
    gl.uniform3f(r.uDraw.u_alpha, palNow[6], palNow[7], palNow[8]);
    gl.uniform1f(r.uDraw.u_reveal, reveal);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  /** The single frame shown under reduced motion. */
  function renderStill() {
    if (lost || destroyed || !res || cssW <= 0) return;
    palNow = palTo;
    palDur = 0;
    reveal = 1;
    revealStart = -1;
    render(performance.now());
  }

  /* ----------------------------------------------------------------- loop */

  function frame(now: number) {
    raf = 0;
    if (!running) return;
    const raw = lastFrame ? (now - lastFrame) / 1000 : 1 / 60;
    lastFrame = now;
    const dt = clamp(raw, 0.001, 0.05);
    time += dt;

    step(dt, now);
    render(now);

    // If the GPU cannot keep up, trade resolution for frame rate.
    if (raw < 0.1) {
      frameAvg = frameAvg * 0.92 + raw * 0.08;
      frameCount++;
      if (frameCount > 90 && frameAvg > 0.024 && quality > 0.6) {
        quality = Math.max(0.6, quality * 0.8);
        frameCount = 0;
        frameAvg = 1 / 60;
        resize();
      }
    }

    raf = requestAnimationFrame(frame);
  }

  function sync() {
    const should = !still && !destroyed && !lost && visible && !document.hidden && !!res && cssW > 0 && cssH > 0;
    if (should && !running) {
      running = true;
      lastFrame = 0;
      raf = requestAnimationFrame(frame);
    } else if (!should && running) {
      running = false;
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
    }
  }

  /* --------------------------------------------------------------- events */

  const onPointerMove = (e: PointerEvent) => {
    ptr.x = e.clientX;
    ptr.y = e.clientY;
    ptr.has = true;
    ptr.moved = true;
    ptr.fine = e.pointerType !== 'touch';
  };
  const onPointerDown = (e: PointerEvent) => {
    onPointerMove(e);
    ptr.tap = true;
  };
  const onPointerGone = () => {
    ptr.has = false;
    hasPrev = false;
  };
  const onPointerUp = (e: PointerEvent) => {
    if (e.pointerType === 'touch') onPointerGone();
  };
  const onVisibility = () => sync();

  const onLost = (e: Event) => {
    e.preventDefault();
    lost = true;
    res = null;
    sync();
  };
  const onRestored = () => {
    lost = false;
    res = build();
    resize();
    if (still) renderStill();
    sync();
  };

  const ro = new ResizeObserver((entries) => {
    const entry = entries[entries.length - 1];
    if (!entry) return;
    const w = entry.contentRect.width;
    const h = entry.contentRect.height;
    if (w === cssW && h === cssH) return;
    cssW = w;
    cssH = h;
    resize();
    // Resizing clears the drawing buffer, so repaint in the same frame.
    if (still) renderStill();
    else if (running) render(performance.now());
    sync();
  });
  ro.observe(canvas);

  const io = new IntersectionObserver((entries) => {
    const entry = entries[entries.length - 1];
    if (!entry) return;
    visible = entry.isIntersecting;
    sync();
  });
  io.observe(canvas);

  if (!still) {
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('pointerdown', onPointerDown, { passive: true });
    window.addEventListener('pointerup', onPointerUp, { passive: true });
    window.addEventListener('pointercancel', onPointerGone, { passive: true });
    window.addEventListener('blur', onPointerGone);
    document.documentElement.addEventListener('pointerleave', onPointerGone);
    document.addEventListener('visibilitychange', onVisibility);
  }
  canvas.addEventListener('webglcontextlost', onLost);
  canvas.addEventListener('webglcontextrestored', onRestored);

  /* ------------------------------------------------------------------ api */

  return {
    ok: true,
    setPalette(next, seconds = 0) {
      palTo = flatten(next);
      if (still || seconds <= 0) {
        palNow = palTo;
        palDur = 0;
        if (still) renderStill();
        return;
      }
      palFrom = palNow;
      palStart = performance.now();
      palDur = seconds * 1000;
    },
    reveal(seconds = 2) {
      if (still) {
        renderStill();
        return;
      }
      revealStart = performance.now();
      revealDur = Math.max(0, seconds * 1000);
    },
    destroy() {
      if (destroyed) return;
      destroyed = true;
      sync();
      ro.disconnect();
      io.disconnect();
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerGone);
      window.removeEventListener('blur', onPointerGone);
      document.documentElement.removeEventListener('pointerleave', onPointerGone);
      document.removeEventListener('visibilitychange', onVisibility);
      canvas.removeEventListener('webglcontextlost', onLost);
      canvas.removeEventListener('webglcontextrestored', onRestored);
      res = null;
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    },
  };
}
