/**
 * Geometry and motion for windows: where a window may sit (zoom, tiles, phone
 * sheet), and the keyframes for every window animation (open, close, genie).
 * Pure functions only; WindowController drives them.
 */
import { AppId } from '../types/os';
import { DOCK_RESERVE, MENUBAR_HEIGHT, MOBILE_BREAKPOINT } from './apps';
import { fallbackDockRect, getDockIconRect } from './dockRegistry';
import { prefersReducedMotion, SPRING, SpringCurve } from './motion';

export interface Frame {
  x: number;
  y: number;
  width: number;
  height: number;
}

export type TileZone =
  | 'left'
  | 'right'
  | 'top'
  | 'bottom'
  | 'top-left'
  | 'top-right'
  | 'bottom-left'
  | 'bottom-right'
  | 'fill';

/** Gap around and between tiled windows ("Tiled windows have margins" in Sequoia). */
export const TILE_GAP = 8;
/** Height of the classic title bar. Mirrors `--win-titlebar-h` in window.css. */
export const TITLEBAR_HEIGHT = 28;
/** How much of a window must stay reachable when it is dragged off an edge. */
const KEEP_ON_SCREEN = 80;
/** Pointer distance from a screen edge that arms a tile. */
const EDGE_ZONE = 5;
/** Along an armed edge, this close to a corner means a quarter tile. */
const CORNER_ZONE = 120;

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const clamp01 = (v: number) => clamp(v, 0, 1);

export const sameFrame = (a: Frame, b: Frame) =>
  a.x === b.x && a.y === b.y && a.width === b.width && a.height === b.height;

export const isPhone = () => window.innerWidth <= MOBILE_BREAKPOINT;

/** The screen minus the menu bar and the Dock: what a zoomed window (or a phone sheet) fills. */
export function workArea(): Frame {
  return {
    x: 0,
    y: MENUBAR_HEIGHT,
    width: window.innerWidth,
    height: Math.max(120, window.innerHeight - MENUBAR_HEIGHT - DOCK_RESERVE),
  };
}

/** The frame of a tile. A window never shrinks below its minimum size; it overflows the tile instead. */
export function tileFrame(zone: TileZone, minWidth: number, minHeight: number): Frame {
  const area = workArea();
  const g = TILE_GAP;
  // The Dock reserve already leaves air under the work area, so there is no extra gap at the bottom.
  const fullW = area.width - 2 * g;
  const fullH = area.height - g;
  const halfW = (area.width - 3 * g) / 2;
  const halfH = (area.height - 2 * g) / 2;

  const isLeft = zone === 'left' || zone === 'top-left' || zone === 'bottom-left';
  const isRight = zone === 'right' || zone === 'top-right' || zone === 'bottom-right';
  const isTop = zone === 'top' || zone === 'top-left' || zone === 'top-right';
  const isBottom = zone === 'bottom' || zone === 'bottom-left' || zone === 'bottom-right';

  const width = Math.max(isLeft || isRight ? halfW : fullW, Math.min(minWidth, fullW));
  const height = Math.max(isTop || isBottom ? halfH : fullH, Math.min(minHeight, fullH));
  const x = isRight ? area.x + area.width - g - width : area.x + g;
  const y = isBottom ? area.y + area.height - height : area.y + g;

  return { x: Math.round(x), y: Math.round(y), width: Math.round(width), height: Math.round(height) };
}

/** The same size, centred in the work area. */
export function centeredFrame(size: Frame): Frame {
  const area = workArea();
  return {
    x: Math.round(area.x + (area.width - size.width) / 2),
    y: Math.round(Math.max(area.y, area.y + (area.height - size.height) / 2)),
    width: size.width,
    height: size.height,
  };
}

/** Keep the title bar reachable: never above the menu bar, never under the Dock, never fully off a side. */
export function clampToScreen(frame: Frame): Frame {
  const maxY = Math.max(MENUBAR_HEIGHT, window.innerHeight - DOCK_RESERVE - TITLEBAR_HEIGHT);
  return {
    ...frame,
    x: clamp(frame.x, KEEP_ON_SCREEN - frame.width, window.innerWidth - KEEP_ON_SCREEN),
    y: clamp(frame.y, MENUBAR_HEIGHT, maxY),
  };
}

/**
 * Where a frame chosen on one size of screen sits on the screen as it is now (the browser window
 * was resized). The window is brought back on screen and shrunk to fit, down to its minimum size;
 * whatever hung off the right or bottom edge where it was chosen may hang off this one as far,
 * so a window parked half off screen is not yanked back by an unrelated resize.
 */
export function fitToScreen(
  frame: Frame,
  chosenOn: { width: number; height: number },
  minWidth: number,
  minHeight: number,
): Frame {
  const area = workArea();
  const floor = chosenOn.height - DOCK_RESERVE;
  const overWidth = Math.max(0, frame.width - chosenOn.width);
  const overHeight = Math.max(0, frame.height - (floor - MENUBAR_HEIGHT));
  const overRight = Math.max(0, frame.x + frame.width - chosenOn.width);
  const overBottom = Math.max(0, frame.y + frame.height - floor);
  const width = Math.max(Math.min(frame.width, area.width + overWidth), Math.min(minWidth, area.width));
  // Too tall for the screen even at its minimum height: it runs under the Dock rather than squash the app.
  const height = Math.max(Math.min(frame.height, area.height + overHeight), minHeight);
  return clampToScreen({
    x: Math.max(Math.min(frame.x, 0), Math.min(frame.x, area.width - width + overRight)),
    y: Math.min(frame.y, area.y + area.height - height + overBottom),
    width,
    height,
  });
}

/** Which tile, if any, the pointer arms while a window is being dragged. */
export function zoneAt(px: number, py: number): TileZone | null {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const nearTop = py < MENUBAR_HEIGHT + CORNER_ZONE;
  const nearBottom = py > vh - CORNER_ZONE;
  if (px <= EDGE_ZONE) return nearTop ? 'top-left' : nearBottom ? 'bottom-left' : 'left';
  if (px >= vw - 1 - EDGE_ZONE) return nearTop ? 'top-right' : nearBottom ? 'bottom-right' : 'right';
  if (py <= EDGE_ZONE) return px < CORNER_ZONE ? 'top-left' : px > vw - CORNER_ZONE ? 'top-right' : 'fill';
  return null;
}

/** Write a frame straight to an element. Windows are positioned with a transform from the top-left. */
export function writeFrame(el: HTMLElement, frame: Frame) {
  el.style.transform = `translate3d(${frame.x}px, ${frame.y}px, 0)`;
  el.style.width = `${frame.width}px`;
  el.style.height = `${frame.height}px`;
}

// ── Springs, sampled in JS ─────────────────────────────────────────────────

export interface Spring {
  at: (t: number) => number;
  duration: number;
}

/** Read a CSS `linear()` easing back into a function, so JS-driven motion uses the same springs as CSS. */
function sampler({ easing, duration }: SpringCurve): Spring {
  const points = easing
    .slice(easing.indexOf('(') + 1, easing.lastIndexOf(')'))
    .split(',')
    .map(Number);
  const last = points.length - 1;
  return {
    duration,
    at(t) {
      if (t <= 0) return 0;
      if (t >= 1) return 1;
      const i = t * last;
      const lo = Math.floor(i);
      return points[lo] + (points[lo + 1] - points[lo]) * (i - lo);
    },
  };
}

export const springSmooth = sampler(SPRING.smooth);
export const springSnappy = sampler(SPRING.snappy);

export interface Cancelable {
  cancel: () => void;
}

const lerp = (a: number, b: number, k: number) => a + (b - a) * k;

/**
 * Tween between two frames on requestAnimationFrame. `onFrame` gets whole-pixel
 * frames so text stays crisp while the window is live-resizing, and `done` on the last one.
 */
export function tweenFrame(
  from: Frame,
  to: Frame,
  spring: Spring,
  onFrame: (frame: Frame, done: boolean) => void,
): Cancelable {
  if (prefersReducedMotion() || sameFrame(from, to)) {
    onFrame(to, true);
    return { cancel: () => undefined };
  }
  let raf = 0;
  const start = performance.now();
  const step = (now: number) => {
    const t = clamp01((now - start) / spring.duration);
    if (t >= 1) {
      onFrame(to, true);
      return;
    }
    const k = spring.at(t);
    const left = Math.round(lerp(from.x, to.x, k));
    const top = Math.round(lerp(from.y, to.y, k));
    const right = Math.round(lerp(from.x + from.width, to.x + to.width, k));
    const bottom = Math.round(lerp(from.y + from.height, to.y + to.height, k));
    onFrame({ x: left, y: top, width: right - left, height: bottom - top }, false);
    raf = requestAnimationFrame(step);
  };
  raf = requestAnimationFrame(step);
  return { cancel: () => cancelAnimationFrame(raf) };
}

// ── Open and close ─────────────────────────────────────────────────────────

/** Where an app's windows come from and go to: its Dock icon, or the bottom centre of the screen. */
export function dockTarget(id: AppId): DOMRect {
  return getDockIconRect(id) ?? fallbackDockRect();
}

const at = (x: number, y: number, scale = 1) => `translate3d(${x.toFixed(2)}px, ${y.toFixed(2)}px, 0) scale(${scale})`;

/** A new window grows out of its Dock icon. */
export function openKeyframes(frame: Frame, icon: DOMRect): Keyframe[] {
  const scale = clamp((icon.width * 1.6) / frame.width, 0.08, 0.5);
  const cx = icon.left + icon.width / 2;
  const cy = icon.top + icon.height / 2;
  return [
    { transform: at(cx - (frame.width * scale) / 2, cy - (frame.height * scale) / 2, scale) },
    { transform: at(frame.x, frame.y) },
  ];
}

/** Closing is curt: the window gives a little and is gone. */
export function closeKeyframes(frame: Frame): Keyframe[] {
  const scale = 0.97;
  return [
    { transform: at(frame.x, frame.y), opacity: 1 },
    {
      transform: at(frame.x + (frame.width * (1 - scale)) / 2, frame.y + (frame.height * (1 - scale)) / 2, scale),
      opacity: 0,
    },
  ];
}

// ── Genie ──────────────────────────────────────────────────────────────────

type Point = [number, number];

interface Homography {
  css: string;
  /** Screen point back to the element's own coordinate space. */
  toLocal: (x: number, y: number) => Point;
}

/** The projective transform taking a w×h box at the origin onto a quad (Heckbert's square-to-quad). */
function boxToQuad(w: number, h: number, tl: Point, tr: Point, br: Point, bl: Point): Homography {
  const [x0, y0] = tl;
  const [x1, y1] = tr;
  const [x2, y2] = br;
  const [x3, y3] = bl;
  const dx1 = x1 - x2;
  const dx2 = x3 - x2;
  const sx = x0 - x1 + x2 - x3;
  const dy1 = y1 - y2;
  const dy2 = y3 - y2;
  const sy = y0 - y1 + y2 - y3;
  const den = dx1 * dy2 - dy1 * dx2;
  const g = den ? (sx * dy2 - sy * dx2) / den : 0;
  const k = den ? (dx1 * sy - dy1 * sx) / den : 0;
  const a = x1 - x0 + g * x1;
  const b = x3 - x0 + k * x3;
  const c = x0;
  const d = y1 - y0 + g * y1;
  const e = y3 - y0 + k * y3;
  const f = y0;

  const n = (v: number) => Number(v.toFixed(9));
  const css = `matrix3d(${n(a / w)}, ${n(d / w)}, 0, ${n(g / w)}, ${n(b / h)}, ${n(e / h)}, 0, ${n(k / h)}, 0, 0, 1, 0, ${n(c)}, ${n(f)}, 0, 1)`;

  // Adjugate of [[a b c] [d e f] [g k 1]].
  const A = e - f * k;
  const B = c * k - b;
  const C = b * f - c * e;
  const D = f * g - d;
  const E = a - c * g;
  const F = c * d - a * f;
  const G = d * k - e * g;
  const H = b * g - a * k;
  const I = a * e - b * d;
  const toLocal = (x: number, y: number): Point => {
    const wq = G * x + H * y + I;
    return [((A * x + B * y + C) / wq) * w, ((D * x + E * y + F) / wq) * h];
  };
  return { css, toLocal };
}

const GENIE_STEPS = 40;
const GENIE_ROWS = 16;
/** The sheet is pulled toward the Dock before it slides; never stretch its content further than this. */
const GENIE_MAX_STRETCH = 1.3;
/** How much narrower the content itself may get toward the neck. The clip does the rest. */
const GENIE_MAX_TAPER = 1.3;
/** The clip starts this far outside the window so its shadow shrinks away instead of popping off. */
const GENIE_SHADOW_PAD = 140;

const easeInOutSine = (t: number) => 0.5 - 0.5 * Math.cos(Math.PI * t);
const smootherstep = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);
const easeOutCubic = (t: number) => 1 - (1 - t) ** 3;

/**
 * The genie effect, minimizing direction (play it in reverse to restore).
 *
 * The silhouette is built in screen space: the window's two sides bend into
 * S-curves that meet at the Dock icon, the bottom edge leading (phase one),
 * then the whole sheet slides down that fixed funnel and the top follows (phase
 * two, overlapping). Each keyframe is a projective transform that tapers the
 * live content toward the neck, plus a clip-path polygon that cuts the curved sides.
 */
export function genieKeyframes(frame: Frame, icon: DOMRect): Keyframe[] {
  const { x: L, y: T, width: W, height: H } = frame;
  const R = L + W;
  const B = T + H;
  const centre = icon.left + icon.width / 2;
  const neck = clamp(icon.width * 0.26, 5, 22);
  const neckL = centre - neck;
  const neckR = centre + neck;
  // The neck enters the icon from above, so it stays visible over the Dock's glass.
  const mouthY = Math.max(icon.top + icon.height * 0.3, T + 72);
  const span = mouthY - T;
  const stretch = clamp(span / H, 1, GENIE_MAX_STRETCH);
  const overhang = Math.max(0, B - mouthY);
  // The sides hold their width at the top, sweep in, and run straight down the neck for the last stretch.
  const funnel = (y: number) => smootherstep(clamp01(((y - T) / span - 0.02) / 0.86));

  const keyframes: Keyframe[] = [];
  for (let i = 0; i <= GENIE_STEPS; i++) {
    const p = i / GENIE_STEPS;
    const pull = easeInOutSine(clamp01(p / 0.5));
    const slide = clamp01((p - 0.16) / 0.84) ** 1.85;

    const top = T + span * slide;
    const scaleY = (1 + (stretch - 1) * pull) * (1 - 0.2 * slide);
    const contentBottom = top + H * scaleY;
    const bottom = Math.max(top + 0.5, Math.min(contentBottom, mouthY + overhang * (1 - pull)));

    const left = (y: number) => L + (neckL - L) * pull * funnel(y);
    const right = (y: number) => R + (neckR - R) * pull * funnel(y);

    // The content quad: exact along the top row, with straight sides that never cut inside the curves.
    const topL = left(top);
    const topR = right(top);
    let slopeL = Infinity;
    let slopeR = -Infinity;
    const rows: number[] = [];
    for (let j = 0; j <= GENIE_ROWS; j++) {
      const y = top + ((bottom - top) * j) / GENIE_ROWS;
      rows.push(y);
      if (j > 0 && y - top > 0.25) {
        slopeL = Math.min(slopeL, (left(y) - topL) / (y - top));
        slopeR = Math.max(slopeR, (right(y) - topR) / (y - top));
      }
    }
    if (!Number.isFinite(slopeL)) slopeL = 0;
    if (!Number.isFinite(slopeR)) slopeR = 0;
    const drop = contentBottom - top;
    let botL = topL + slopeL * drop;
    let botR = topR + slopeR * drop;
    const minBottom = (topR - topL) / GENIE_MAX_TAPER;
    if (botR - botL < minBottom) {
      const mid = (botL + botR) / 2;
      botL = Math.min(botL, mid - minBottom / 2);
      botR = Math.max(botR, mid + minBottom / 2);
    }
    const quad = boxToQuad(W, H, [topL, top], [topR, top], [botR, contentBottom], [botL, contentBottom]);

    const pad = GENIE_SHADOW_PAD * (1 - easeOutCubic(clamp01(p / 0.16)));
    const points: Point[] = [];
    for (let j = 0; j <= GENIE_ROWS; j++) {
      const y = rows[j];
      points.push(quad.toLocal(right(y) + pad, y + pad * ((2 * j) / GENIE_ROWS - 1)));
    }
    for (let j = GENIE_ROWS; j >= 0; j--) {
      const y = rows[j];
      points.push(quad.toLocal(left(y) - pad, y + pad * ((2 * j) / GENIE_ROWS - 1)));
    }

    keyframes.push({
      offset: p,
      transform: quad.css,
      clipPath: `polygon(${points.map(([x, y]) => `${x.toFixed(1)}px ${y.toFixed(1)}px`).join(', ')})`,
      opacity: p < 0.9 ? 1 : 1 - (p - 0.9) / 0.1,
    });
  }
  return keyframes;
}

// ── Poses (Mission Control) ────────────────────────────────────────────────

/** A place on screen at a scale, from the top-left corner: what Mission Control moves things between. */
export interface Pose {
  x: number;
  y: number;
  scale: number;
}

export const samePose = (a: Pose, b: Pose) =>
  Math.abs(a.x - b.x) < 0.01 && Math.abs(a.y - b.y) < 0.01 && Math.abs(a.scale - b.scale) < 0.0001;

export const poseCss = ({ x, y, scale }: Pose) =>
  `translate3d(${x.toFixed(2)}px, ${y.toFixed(2)}px, 0) scale(${Number(scale.toFixed(5))})`;

/** Where an element is right now, mid-flight included. Only valid for translate-and-scale transforms. */
export function readPose(el: Element): Pose {
  const m = new DOMMatrixReadOnly(getComputedStyle(el).transform);
  return { x: m.m41, y: m.m42, scale: m.m11 };
}

const glides = new WeakMap<Element, Animation>();

/**
 * Spring an element from wherever it is now to a pose, and hold it there. The
 * animation runs on the compositor and sits on top of the element's own
 * transform, which is left untouched: `clearPose` hands the element back to it.
 */
export function glidePose(el: HTMLElement, to: Pose, spring: SpringCurve): Animation {
  const from = readPose(el);
  const animation = el.animate([{ transform: poseCss(from) }, { transform: poseCss(to) }], {
    duration: prefersReducedMotion() ? 0 : spring.duration,
    easing: spring.easing,
    fill: 'both',
  });
  // The new glide already covers the old one, so dropping it cannot flash.
  glides.get(el)?.cancel();
  glides.set(el, animation);
  return animation;
}

/** Drop a glide (finished or not): the element is back on its own transform at once. */
export function clearPose(el: Element) {
  glides.get(el)?.cancel();
  glides.delete(el);
}
