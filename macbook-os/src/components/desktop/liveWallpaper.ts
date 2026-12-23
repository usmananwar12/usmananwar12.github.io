import { prefersReducedMotion } from '../../os/motion';

export type LiveMode = 'protocol-mesh' | 'cipher-rain';

interface Pointer {
  x: number;
  y: number;
}

/** The picture a canvas held before it changed size, and the size (CSS px) it was drawn at. */
interface Previous {
  image: HTMLCanvasElement;
  width: number;
  height: number;
}

/**
 * One canvas showing a live wallpaper. Every view of a mode shows the same simulation,
 * so the lock screen, the desktop behind it and Launchpad's backdrop are one picture:
 * locking and unlocking cross-fade between two identical frames.
 */
interface View {
  /** Called on mount and whenever the canvas changes size. Must leave a complete frame on the canvas. */
  resize(width: number, height: number, previous: Previous | null): void;
  /** Bring the picture up to `now` (the requestAnimationFrame clock, ms). */
  frame(now: number, pointer: Pointer): void;
  /** The canvas is on screen again after being hidden: catch up with whatever the other views drew meanwhile. */
  resume(): void;
  dispose(): void;
}

const OFFSCREEN: Pointer = { x: -9999, y: -9999 };
/** The longest step a simulation takes in one frame: after a pause it carries on, it does not leap. */
const MAX_DT = 64;

/* ── Protocol Mesh: a drifting constellation of nodes ─────────────────────── */

interface MeshNode {
  /** Position as a fraction of the canvas, so every view maps the same constellation onto its own size. */
  x: number;
  y: number;
  /** px per second */
  vx: number;
  vy: number;
  r: number;
  color: string;
}

const MESH_PALETTE = ['#38bdf8', '#a78bfa', '#34d399', '#60a5fa'];
const MESH_LINK = 165;
const MESH_REACH = 190;

/** The one constellation every Protocol Mesh canvas draws. */
const mesh = { nodes: [] as MeshNode[], last: 0 };

function advanceMesh(now: number, width: number, height: number) {
  const dt = Math.min(now - mesh.last, MAX_DT);
  // Already advanced this frame by another view.
  if (dt <= 0) return;
  mesh.last = now;
  const sx = dt / 1000 / width;
  const sy = dt / 1000 / height;
  for (const n of mesh.nodes) {
    n.x += n.vx * sx;
    n.y += n.vy * sy;
    if (n.x < 0 || n.x > 1) {
      n.vx *= -1;
      n.x = Math.max(0, Math.min(1, n.x));
    }
    if (n.y < 0 || n.y > 1) {
      n.vy *= -1;
      n.y = Math.max(0, Math.min(1, n.y));
    }
  }
}

function createMeshView(ctx: CanvasRenderingContext2D): View {
  let width = 0;
  let height = 0;
  // The gradient and grid never change between frames: paint them once, blit every frame.
  const backdrop = document.createElement('canvas');
  // Node positions in this view's pixels, refreshed every frame.
  let xs = new Float32Array(0);
  let ys = new Float32Array(0);

  const paintBackdrop = (scale: number) => {
    backdrop.width = Math.max(1, Math.round(width * scale));
    backdrop.height = Math.max(1, Math.round(height * scale));
    const b = backdrop.getContext('2d');
    if (!b) return;
    b.setTransform(scale, 0, 0, scale, 0, 0);
    const grad = b.createRadialGradient(width * 0.5, height * 0.42, 40, width * 0.5, height * 0.5, Math.max(width, height) * 0.78);
    grad.addColorStop(0, '#0a1628');
    grad.addColorStop(0.55, '#050b16');
    grad.addColorStop(1, '#02050c');
    b.fillStyle = grad;
    b.fillRect(0, 0, width, height);
    b.strokeStyle = 'rgba(56, 189, 248, 0.035)';
    b.lineWidth = 1;
    b.beginPath();
    for (let x = 0.5; x < width; x += 64) {
      b.moveTo(x, 0);
      b.lineTo(x, height);
    }
    for (let y = 0.5; y < height; y += 64) {
      b.moveTo(0, y);
      b.lineTo(width, y);
    }
    b.stroke();
  };

  const paint = (pointer: Pointer) => {
    const nodes = mesh.nodes;
    if (xs.length !== nodes.length) {
      xs = new Float32Array(nodes.length);
      ys = new Float32Array(nodes.length);
    }
    for (let i = 0; i < nodes.length; i++) {
      xs[i] = nodes[i].x * width;
      ys[i] = nodes[i].y * height;
    }

    ctx.drawImage(backdrop, 0, 0, width, height);

    ctx.lineWidth = 0.9;
    for (let i = 0; i < nodes.length; i++) {
      const pdx = pointer.x - xs[i];
      const pdy = pointer.y - ys[i];
      const pd2 = pdx * pdx + pdy * pdy;
      if (pd2 < MESH_REACH * MESH_REACH) {
        ctx.strokeStyle = `rgba(56, 189, 248, ${((1 - Math.sqrt(pd2) / MESH_REACH) * 0.34).toFixed(3)})`;
        ctx.beginPath();
        ctx.moveTo(xs[i], ys[i]);
        ctx.lineTo(pointer.x, pointer.y);
        ctx.stroke();
      }
      for (let j = i + 1; j < nodes.length; j++) {
        const dx = xs[i] - xs[j];
        const dy = ys[i] - ys[j];
        const d2 = dx * dx + dy * dy;
        if (d2 >= MESH_LINK * MESH_LINK) continue;
        ctx.strokeStyle = `rgba(125, 211, 252, ${((1 - Math.sqrt(d2) / MESH_LINK) * 0.22).toFixed(3)})`;
        ctx.beginPath();
        ctx.moveTo(xs[i], ys[i]);
        ctx.lineTo(xs[j], ys[j]);
        ctx.stroke();
      }
    }

    for (let i = 0; i < nodes.length; i++) {
      const n = nodes[i];
      ctx.globalAlpha = 0.16;
      ctx.fillStyle = n.color;
      ctx.beginPath();
      ctx.arc(xs[i], ys[i], n.r * 3.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.beginPath();
      ctx.arc(xs[i], ys[i], n.r, 0, Math.PI * 2);
      ctx.fill();
    }
  };

  return {
    resize(w, h) {
      width = w;
      height = h;
      if (mesh.nodes.length === 0) {
        const count = Math.min(104, Math.max(44, Math.floor((w * h) / 15500)));
        mesh.nodes = Array.from({ length: count }, (_, i) => ({
          x: Math.random(),
          y: Math.random(),
          vx: (Math.random() - 0.5) * 25,
          vy: (Math.random() - 0.5) * 25,
          r: 1.5 + Math.random() * 2,
          color: MESH_PALETTE[i % MESH_PALETTE.length],
        }));
      }
      paintBackdrop(ctx.getTransform().a);
      paint(OFFSCREEN);
    },
    frame(now, pointer) {
      advanceMesh(now, width, height);
      paint(pointer);
    },
    // Every frame is painted from scratch from the shared nodes: nothing to catch up on.
    resume() {},
    dispose() {},
  };
}

/* ── Cipher Rain: falling hex, opcodes and maths glyphs ───────────────────── */

const RAIN_TOKENS = ['0', '1', 'x', 'a', 'f', '9', 'e', '7', 'c', 'λ', '∑', '⊕', '≠', 'Ξ', '◈'];
const RAIN_FONT = 14;
const RAIN_COLUMN = 22;
// Fixed 30 Hz steps: the trails look the same on a 60 Hz and a 120 Hz display, at half the work.
const RAIN_STEP_MS = 1000 / 30;
const RAIN_BG = '#03080c';
/** Steps a view may fall behind (two views painting on alternate frames) and still draw each one. */
const RAIN_HISTORY = 4;
/** Steps drawn at once on a canvas with nothing to copy, so the storm is already falling when it appears. */
const RAIN_PRIME_STEPS = 60;

interface RainView extends View {
  canvas: HTMLCanvasElement;
  /** The last step of the storm this canvas has drawn: how fresh its picture is. */
  painted: number;
  height: number;
}

/** The one storm every Cipher Rain canvas draws. A canvas keeps its own trails; the drops are shared. */
const rain = {
  /** Row of each column's falling head. */
  drops: [] as number[],
  speeds: [] as number[],
  /** The tallest canvas showing the storm: a drop falls this far before it may start again. */
  height: 0,
  last: 0,
  carry: 0,
  step: 0,
  /** Where the heads were at each of the last few steps, newest last. */
  history: [] as number[][],
  views: new Set<RainView>(),
};

function stepRain() {
  rain.history.push(rain.drops.slice());
  if (rain.history.length > RAIN_HISTORY) rain.history.shift();
  rain.step += 1;
  for (let i = 0; i < rain.drops.length; i++) {
    rain.drops[i] += rain.speeds[i];
    if (rain.drops[i] * RAIN_FONT > rain.height && Math.random() > 0.95) rain.drops[i] = -Math.random() * 14;
  }
}

function advanceRain(now: number) {
  const dt = Math.min(now - rain.last, MAX_DT);
  if (dt <= 0) return;
  rain.last = now;
  rain.carry += dt;
  while (rain.carry >= RAIN_STEP_MS) {
    rain.carry -= RAIN_STEP_MS;
    stepRain();
  }
}

function createRainView(canvas: HTMLCanvasElement, ctx: CanvasRenderingContext2D): View {
  let width = 0;
  let columns = 0;

  const paintStep = (heads: number[], pointer: Pointer) => {
    ctx.fillStyle = 'rgba(3, 8, 12, 0.15)';
    ctx.fillRect(0, 0, width, view.height);
    ctx.font = `500 ${RAIN_FONT}px ui-monospace, "SF Mono", "JetBrains Mono", Menlo, monospace`;
    const count = Math.min(columns, heads.length);
    for (let i = 0; i < count; i++) {
      const x = i * RAIN_COLUMN;
      const y = heads[i] * RAIN_FONT;
      if (y <= 0 || y >= view.height + RAIN_FONT) continue;
      const dx = x - pointer.x;
      const dy = y - pointer.y;
      ctx.fillStyle =
        dx * dx + dy * dy < 130 * 130
          ? 'rgba(56, 189, 248, 0.85)'
          : i % 5 === 0
            ? 'rgba(56, 189, 248, 0.36)'
            : 'rgba(16, 185, 129, 0.34)';
      ctx.fillText(RAIN_TOKENS[(Math.random() * RAIN_TOKENS.length) | 0], x, y);
    }
  };

  /** Take the picture of whichever other canvas has drawn the storm most recently. */
  const copyFresher = (): boolean => {
    let source: RainView | null = null;
    for (const other of rain.views) {
      if (other === view || other.canvas.width === 0 || other.painted <= view.painted) continue;
      if (!source || other.painted > source.painted) source = other;
    }
    if (!source) return false;
    ctx.drawImage(source.canvas, 0, 0, width, view.height);
    view.painted = source.painted;
    return true;
  };

  const view: RainView = {
    canvas,
    painted: -1,
    height: 0,
    resize(w, h, previous) {
      width = w;
      view.height = h;
      columns = Math.ceil(w / RAIN_COLUMN);
      const rows = h / RAIN_FONT;
      // New columns start mid-storm rather than with an empty sky.
      for (let i = rain.drops.length; i < columns; i++) {
        rain.drops.push(Math.random() * rows * 1.6 - rows * 0.6);
        rain.speeds.push(0.32 + Math.random() * 0.56);
      }
      rain.height = Math.max(rain.height, h);
      ctx.fillStyle = RAIN_BG;
      ctx.fillRect(0, 0, w, h);
      if (previous) {
        // Columns are a fixed number of pixels wide, so the old picture still lines up: keep it, unscaled.
        ctx.drawImage(previous.image, 0, 0, previous.width, previous.height);
        return;
      }
      view.painted = -1;
      if (copyFresher()) return;
      for (let i = 0; i < RAIN_PRIME_STEPS; i++) {
        stepRain();
        paintStep(rain.history[rain.history.length - 1], OFFSCREEN);
      }
      view.painted = rain.step;
    },
    frame(now, pointer) {
      advanceRain(now);
      const behind = rain.step - view.painted;
      if (behind <= 0) return;
      for (let i = Math.max(0, rain.history.length - behind); i < rain.history.length; i++) {
        paintStep(rain.history[i], pointer);
      }
      view.painted = rain.step;
    },
    resume() {
      copyFresher();
    },
    dispose() {
      rain.views.delete(view);
      rain.height = 0;
      rain.views.forEach((other) => (rain.height = Math.max(rain.height, other.height)));
    },
  };
  rain.views.add(view);
  return view;
}

/* ── Runner ───────────────────────────────────────────────────────────────── */

function isPainted(el: HTMLElement): boolean {
  if (typeof el.checkVisibility !== 'function') return true;
  return el.checkVisibility({ visibilityProperty: true, opacityProperty: true });
}

/** Holds a canvas's picture across a change of size, which clears it. One is enough: resizes are handled one at a time. */
let scratch: HTMLCanvasElement | null = null;

/**
 * Drive a live wallpaper on `canvas` and return a function that stops it.
 * It is deliberately cheap: the backing store is capped well below Retina, the
 * loop idles while the tab is hidden or the canvas is not painted (behind the
 * lock screen), and with reduced motion it renders a single still frame.
 */
export function runLiveWallpaper(canvas: HTMLCanvasElement, mode: LiveMode, lowRes = false): () => void {
  const ctx = canvas.getContext('2d', { alpha: false });
  if (!ctx) return () => undefined;

  const view = mode === 'cipher-rain' ? createRainView(canvas, ctx) : createMeshView(ctx);
  const still = prefersReducedMotion();
  // A wallpaper under a heavy blur needs no detail at all.
  const dpr = Math.min(window.devicePixelRatio || 1, lowRes ? 0.5 : 1.5);
  const pointer: Pointer = { ...OFFSCREEN };
  let origin = { left: 0, top: 0 };
  let size = { width: 0, height: 0 };
  let raf = 0;
  let ticks = 0;
  let painted = true;

  const resize = () => {
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    if (!width || !height) return;
    let previous: Previous | null = null;
    if (size.width && canvas.width && canvas.height) {
      scratch ??= document.createElement('canvas');
      scratch.width = canvas.width;
      scratch.height = canvas.height;
      scratch.getContext('2d')?.drawImage(canvas, 0, 0);
      previous = { image: scratch, ...size };
    }
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const rect = canvas.getBoundingClientRect();
    origin = { left: rect.left, top: rect.top };
    size = { width, height };
    view.resize(width, height, previous);
  };

  const frame = (now: number) => {
    raf = requestAnimationFrame(frame);
    // Checking visibility costs a style lookup: twice a second while showing, and often
    // while hidden, so the picture is moving again the moment the lock screen lifts.
    if (ticks++ % (painted ? 30 : 4) === 0) {
      const showing = isPainted(canvas);
      if (showing && !painted) view.resume();
      painted = showing;
    }
    if (painted) view.frame(now, pointer);
  };

  const start = () => {
    if (still || raf || document.hidden) return;
    raf = requestAnimationFrame(frame);
  };
  const stop = () => {
    cancelAnimationFrame(raf);
    raf = 0;
  };
  const onVisibility = () => (document.hidden ? stop() : start());
  const onPointerMove = (e: PointerEvent) => {
    pointer.x = e.clientX - origin.left;
    pointer.y = e.clientY - origin.top;
  };
  const onPointerLeave = () => {
    pointer.x = OFFSCREEN.x;
    pointer.y = OFFSCREEN.y;
  };

  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  resize();
  start();
  document.addEventListener('visibilitychange', onVisibility);
  if (!still) {
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    document.documentElement.addEventListener('pointerleave', onPointerLeave);
  }

  return () => {
    stop();
    observer.disconnect();
    view.dispose();
    document.removeEventListener('visibilitychange', onVisibility);
    window.removeEventListener('pointermove', onPointerMove);
    document.documentElement.removeEventListener('pointerleave', onPointerLeave);
  };
}
