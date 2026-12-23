/**
 * Everything a window does on screen, done imperatively.
 *
 * React (WindowFrame) owns what exists and the logical state in the store.
 * This controller owns the pixels: it is the only writer of the window's
 * transform, width and height, and it runs every animation (open, close,
 * genie, zoom, tile) and every gesture (drag, resize, edge tiling) with
 * direct style writes, committing to the store once when a gesture ends.
 */
import { MENUBAR_HEIGHT } from '../../os/apps';
import { DURATION, EASE, prefersReducedMotion, SPRING, SpringCurve } from '../../os/motion';
import { os } from '../../os/store';
import {
  Cancelable,
  centeredFrame,
  clampToScreen,
  clearPose,
  closeKeyframes,
  dockTarget,
  fitToScreen,
  Frame,
  genieKeyframes,
  glidePose,
  isPhone,
  openKeyframes,
  Pose,
  sameFrame,
  springSmooth,
  springSnappy,
  tileFrame,
  TileZone,
  tweenFrame,
  workArea,
  writeFrame,
  zoneAt,
} from '../../os/windowMotion';
import { AppId, WindowState } from '../../types/os';
import { EmbedHold } from './embeds';

export type ResizeDir = 'n' | 's' | 'e' | 'w' | 'ne' | 'nw' | 'se' | 'sw';

/** macOS closes a window in about 140ms: quicker than any duration token, on purpose. */
const CLOSE_MS = 140;
/** A zoomed or tiled window only comes loose once the pointer has clearly moved. */
const DETACH_DISTANCE = 6;

interface Snapshot {
  isOpen: boolean;
  isMinimized: boolean;
  vw: number;
  vh: number;
}

interface Motion {
  kind: 'open' | 'close' | 'genie';
  animations: Animation[];
  /** Genie only: which way it is currently running. */
  minimizing?: boolean;
}

interface Tile {
  zone: TileZone;
  frame: Frame;
  /** The frame to give back when the window is dragged out of its tile. */
  restore: Frame;
}

interface Drag {
  pointerId: number;
  startX: number;
  startY: number;
  x: number;
  y: number;
  /** Pointer position inside the window: a ratio across, a distance down. */
  ratioX: number;
  grabY: number;
  origin: Frame;
  active: boolean;
  /** Zoomed or tiled at the start: the window snaps back to this size under the pointer. */
  detachTo: Frame | null;
  resize: { from: Frame; to: Frame; start: number } | null;
  zone: TileZone | null;
  raf: number;
}

interface Resize {
  pointerId: number;
  handle: HTMLElement;
  dir: ResizeDir;
  startX: number;
  startY: number;
  x: number;
  y: number;
  origin: Frame;
  moved: boolean;
  raf: number;
}

/** Capture keeps the gesture alive over iframes and outside the browser window. */
function capture(el: HTMLElement, pointerId: number) {
  try {
    el.setPointerCapture(pointerId);
  } catch {
    /* the pointer is already gone: the gesture just ends on the next event */
  }
}

const boundsOf = (win: WindowState): Frame => ({ x: win.x, y: win.y, width: win.width, height: win.height });

/** Where a window rests: its own bounds, or the whole work area when zoomed or on a phone. */
export const restingFrame = (win: WindowState): Frame =>
  isPhone() || win.isMaximized ? workArea() : boundsOf(win);

/** The controller of each window that is on screen, so Mission Control can move the live windows. */
const controllers = new Map<AppId, WindowController>();

export const getWindowController = (id: AppId): WindowController | null => controllers.get(id) ?? null;

/** Windows that are already open when the desktop first appears do not animate in. */
let desktopSettled = false;
let settleScheduled = false;

export class WindowController {
  private el: HTMLElement | null = null;
  private preview: HTMLElement | null = null;
  private win: WindowState | null = null;
  private prev: Snapshot | null = null;
  /** What is on screen right now. */
  private shown: Frame = { x: 0, y: 0, width: 0, height: 0 };
  /** Where the window is, or is heading. */
  private goal: Frame = this.shown;
  private motion: Motion | null = null;
  private tween: Cancelable | null = null;
  private previewTween: Cancelable | null = null;
  private previewShown: Frame | null = null;
  private interacting = false;
  private tile: Tile | null = null;
  /** The frame the visitor gave the window, and the size of screen they gave it on. */
  private chosen: { frame: Frame; vw: number; vh: number } | null = null;
  /** The stored bounds as this controller last saw or wrote them. */
  private known: Frame | null = null;
  private embeds = new EmbedHold();
  private drag: Drag | null = null;
  private resize: Resize | null = null;
  /** In Mission Control's arrangement: a pose glide holds the window there, over its own frame. */
  private arranged = false;
  /** The glide that is taking the window home again after Mission Control. */
  private homing: Animation | null = null;
  private homingTimer = 0;
  private onClosed: () => void = () => undefined;

  constructor(private readonly id: AppId) {}

  /**
   * Called after every render. Compares the logical state with what it was and
   * either snaps to it or plays the transition between the two.
   */
  sync(el: HTMLElement | null, preview: HTMLElement | null, win: WindowState, isOpen: boolean, onClosed: () => void) {
    this.onClosed = onClosed;
    this.win = win;
    if (!settleScheduled) {
      settleScheduled = true;
      requestAnimationFrame(() => (desktopSettled = true));
    }
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const phone = isPhone();
    const bounds = boundsOf(win);
    // Bounds this controller did not write were chosen by the visitor (a drag, a menu), on this screen.
    // A phone shows every window as a sheet, so nothing is chosen there.
    const moved = !this.known || !sameFrame(bounds, this.known);
    this.known = bounds;
    if (!phone && (moved || !this.chosen)) this.chosen = { frame: bounds, vw, vh };
    else if (moved) this.chosen = null;
    if (!el) {
      this.dispose();
      return;
    }
    const fresh = el !== this.el;
    const viewportChanged = !fresh && !!this.prev && (this.prev.vw !== vw || this.prev.vh !== vh);

    // A tile lasts only while the window still sits exactly in it.
    if (this.tile && !sameFrame(this.tile.frame, bounds)) this.tile = null;
    if (isOpen && !phone && (fresh || viewportChanged)) {
      // The screen is not the one the window was placed on: a tile is cut again, anything else is
      // brought back on screen. The store is corrected first and this runs again with the result.
      const fitted = this.tile
        ? tileFrame(this.tile.zone, win.minWidth, win.minHeight)
        : this.chosen && fitToScreen(this.chosen.frame, { width: this.chosen.vw, height: this.chosen.vh }, win.minWidth, win.minHeight);
      if (fitted && !sameFrame(fitted, bounds)) {
        if (this.tile) this.tile.frame = fitted;
        this.known = fitted;
        os.updateWindowBounds(this.id, fitted);
        return;
      }
    }

    if (fresh) {
      this.dispose();
      this.el = el;
      controllers.set(this.id, this);
    }
    this.preview = preview;
    const prev = this.prev;
    this.prev = { isOpen, isMinimized: win.isMinimized, vw, vh };

    const target = restingFrame(win);

    if (fresh || !prev) {
      this.place(target);
      if (win.isMinimized) this.setHidden(true);
      else if (isOpen && desktopSettled) this.playOpen();
      return;
    }

    if (!isOpen) {
      if (prev.isOpen) this.playClose(prev.isMinimized);
      return;
    }
    if (!prev.isOpen) {
      // Reopened before the close animation finished.
      this.cancelMotion();
      this.dropArrangement();
      this.setHidden(false);
      this.place(target);
      if (!win.isMinimized) this.playOpen();
      return;
    }

    if (win.isMinimized !== prev.isMinimized) {
      this.endGesture(true);
      this.playGenie(win.isMinimized, target);
      return;
    }
    if (win.isMinimized) {
      // Hidden (or on its way into the Dock): nothing to show, and the genie must not be disturbed.
      if (!this.motion && !sameFrame(target, this.goal)) this.place(target);
      return;
    }
    if (this.interacting || sameFrame(target, this.goal)) return;

    if (phone || viewportChanged || this.motion) this.place(target, false);
    else this.glideTo(target);
  }

  /** Stop everything and forget the element (it is unmounting). */
  dispose() {
    this.endGesture();
    this.cancelMotion();
    this.cancelTween();
    this.previewTween?.cancel();
    this.previewTween = null;
    this.previewShown = null;
    this.embeds.release();
    this.dropArrangement();
    if (controllers.get(this.id) === this) controllers.delete(this.id);
    this.el = null;
    this.preview = null;
    this.prev = null;
    this.tile = null;
  }

  // ── Placement ────────────────────────────────────────────────────────────

  private place(frame: Frame, cancelMotion = true) {
    if (cancelMotion) this.cancelMotion();
    this.cancelTween();
    this.goal = frame;
    this.paint(frame);
  }

  private paint(frame: Frame) {
    this.shown = frame;
    if (this.el) writeFrame(this.el, frame);
  }

  /** Zoom, un-zoom, tile, reset: the frame springs to its new place, live-resizing like AppKit. */
  private glideTo(frame: Frame) {
    this.cancelTween(true);
    this.goal = frame;
    // Embedded pages sit the spring out (see embeds.ts); one already held stays held.
    if (this.el && !prefersReducedMotion()) this.embeds.hold(this.el, this.shown, frame);
    let finished = false;
    const tween = tweenFrame(this.shown, frame, springSmooth, (f, done) => {
      this.paint(f);
      if (!done) return;
      finished = true;
      this.tween = null;
      this.embeds.release();
    });
    if (!finished) this.tween = tween;
  }

  private cancelTween(keepEmbeds = false) {
    this.tween?.cancel();
    this.tween = null;
    if (!keepEmbeds) this.embeds.release();
  }

  private cancelMotion() {
    const motion = this.motion;
    this.motion = null;
    motion?.animations.forEach((animation) => animation.cancel());
    this.el?.removeAttribute('data-motion');
  }

  private setHidden(hidden: boolean) {
    const el = this.el;
    if (!el) return;
    if (hidden && el.contains(document.activeElement)) (document.activeElement as HTMLElement).blur();
    el.toggleAttribute('data-minimized', hidden);
    el.inert = hidden;
  }

  // ── Open, close, genie ───────────────────────────────────────────────────

  private playOpen() {
    const el = this.el;
    if (!el) return;
    this.cancelMotion();
    const fade = el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: DURATION.fast, easing: EASE.out });
    const animations = [fade];
    if (!prefersReducedMotion()) {
      animations.push(
        el.animate(openKeyframes(this.goal, dockTarget(this.id)), {
          duration: SPRING.snappy.duration,
          easing: SPRING.snappy.easing,
        }),
      );
    }
    const motion: Motion = { kind: 'open', animations };
    this.motion = motion;
    el.setAttribute('data-motion', 'open');
    animations[animations.length - 1].onfinish = () => {
      if (this.motion === motion) this.cancelMotion();
    };
  }

  private playClose(wasMinimized: boolean) {
    const el = this.el;
    this.endGesture();
    this.cancelMotion();
    this.cancelTween();
    this.tile = null;
    if (!el || wasMinimized) {
      this.onClosed();
      return;
    }
    // In Mission Control the window is not at its frame: it fades where it stands.
    const fadeOnly = prefersReducedMotion() || this.arranged;
    const keyframes = fadeOnly ? [{ opacity: 1 }, { opacity: 0 }] : closeKeyframes(this.shown);
    // Held on its last frame so nothing flashes back before React unmounts the window.
    const animation = el.animate(keyframes, { duration: CLOSE_MS, easing: EASE.in, fill: 'forwards' });
    const motion: Motion = { kind: 'close', animations: [animation] };
    this.motion = motion;
    el.setAttribute('data-motion', 'close');
    animation.onfinish = () => {
      if (this.motion === motion) this.onClosed();
    };
  }

  private playGenie(minimizing: boolean, target: Frame) {
    const el = this.el;
    if (!el) return;

    // Changed their mind mid-flight: run the same genie backwards from where it is.
    if (this.motion?.kind === 'genie') {
      this.motion.minimizing = minimizing;
      this.motion.animations[0].reverse();
      return;
    }

    this.cancelMotion();
    this.cancelTween();
    this.dropArrangement();
    this.paint(minimizing ? this.goal : target);
    this.goal = this.shown;
    if (!minimizing) this.setHidden(false);

    const keyframes = prefersReducedMotion()
      ? [{ opacity: 1 }, { opacity: 0 }]
      : genieKeyframes(this.shown, dockTarget(this.id));
    const animation = el.animate(keyframes, {
      duration: prefersReducedMotion() ? DURATION.fast : DURATION.genie,
      easing: 'linear',
      fill: 'both',
      direction: minimizing ? 'normal' : 'reverse',
    });
    const motion: Motion = { kind: 'genie', animations: [animation], minimizing };
    this.motion = motion;
    el.setAttribute('data-motion', 'genie');
    animation.onfinish = () => {
      if (this.motion !== motion) return;
      if (motion.minimizing) this.setHidden(true);
      this.cancelMotion();
    };
  }

  // ── Mission Control ──────────────────────────────────────────────────────

  /**
   * Glide to a place in Mission Control's arrangement (or to a new one when it re-flows).
   * Only a pose is animated: the frame, and so the app's own layout, never changes.
   */
  arrange(pose: Pose, spring: SpringCurve) {
    const el = this.el;
    if (!el) return;
    if (!this.arranged) {
      this.endGesture(true);
      // Whatever the window was doing is finished on the spot, so the pose starts from its frame.
      if (this.motion && this.motion.kind !== 'close') this.cancelMotion();
      if (this.tween) this.place(this.goal, false);
      // Called back while still gliding home: the new glide takes over from wherever that one is.
      window.clearTimeout(this.homingTimer);
      this.homing = null;
      if (el.contains(document.activeElement)) (document.activeElement as HTMLElement).blur();
      this.arranged = true;
      el.inert = true;
      el.setAttribute('data-mc', '');
    }
    glidePose(el, pose, spring);
  }

  /** Leave the arrangement and glide home. `instant` skips the glide. */
  release(instant = false) {
    const el = this.el;
    if (!this.arranged || !el) return;
    // Closing inside Mission Control: it keeps fading where it stands, and unmounting clears the rest.
    if (this.motion?.kind === 'close') return;
    if (instant || this.motion) {
      this.dropArrangement();
      return;
    }
    this.arranged = false;
    el.inert = el.hasAttribute('data-minimized');
    const animation = glidePose(el, { x: this.goal.x, y: this.goal.y, scale: 1 }, SPRING.smooth);
    this.homing = animation;
    // The spring is all but home by half-time: from there the window takes the pointer again.
    this.homingTimer = window.setTimeout(() => el.removeAttribute('data-mc'), SPRING.smooth.duration / 2);
    animation.onfinish = () => {
      if (this.homing === animation) this.stopHoming();
    };
  }

  /** End the glide home, wherever it has got to: the window is on its own frame again. */
  private stopHoming() {
    if (!this.homing) return;
    this.homing = null;
    window.clearTimeout(this.homingTimer);
    if (!this.el) return;
    clearPose(this.el);
    this.el.removeAttribute('data-mc');
  }

  /** Out of Mission Control with no animation. */
  private dropArrangement() {
    this.stopHoming();
    const el = this.el;
    if (!this.arranged || !el) return;
    this.arranged = false;
    clearPose(el);
    el.removeAttribute('data-mc');
    el.inert = el.hasAttribute('data-minimized');
  }

  // ── Tiling ───────────────────────────────────────────────────────────────

  /** Tile the window (green-light popover, or a drag released on a screen edge). */
  tileTo(zone: TileZone, restore?: Frame) {
    const win = this.win;
    if (!win || isPhone()) return;
    const frame = tileFrame(zone, win.minWidth, win.minHeight);
    this.tile = { zone, frame, restore: restore ?? this.tile?.restore ?? boundsOf(win) };
    // Bounds first: a tile is dropped the moment the stored bounds stop matching it.
    os.updateWindowBounds(this.id, frame);
    if (win.isMaximized) os.setMaximized(this.id, false);
  }

  /** Center the window on screen at its current size. */
  center() {
    const win = this.win;
    if (!win || isPhone()) return;
    const size = this.tile?.restore ?? boundsOf(win);
    this.tile = null;
    os.updateWindowBounds(this.id, centeredFrame(size));
    if (win.isMaximized) os.setMaximized(this.id, false);
  }

  /** True while the window sits in a tile or is zoomed: there is a previous size to go back to. */
  get hasPreviousSize(): boolean {
    return !!this.tile || !!this.win?.isMaximized;
  }

  /** Window > Move & Resize > Return to Previous Size: out of its tile (or zoom), back where it was. */
  returnToPreviousSize() {
    const win = this.win;
    if (!win || isPhone()) return;
    const restore = this.tile?.restore;
    this.tile = null;
    if (restore) os.updateWindowBounds(this.id, restore);
    if (win.isMaximized) os.setMaximized(this.id, false);
  }

  private showPreview(zone: TileZone | null) {
    const preview = this.preview;
    const win = this.win;
    if (!preview || !win) return;
    this.previewTween?.cancel();
    this.previewTween = null;
    if (!zone) {
      preview.removeAttribute('data-visible');
      this.previewShown = null;
      return;
    }
    const to = tileFrame(zone, win.minWidth, win.minHeight);
    // It grows out from under the window, or glides over from the tile it was showing.
    const from = this.previewShown ?? this.shown;
    preview.setAttribute('data-visible', '');
    this.previewTween = tweenFrame(from, to, springSnappy, (frame) => {
      this.previewShown = frame;
      writeFrame(preview, frame);
    });
  }

  // ── Drag ─────────────────────────────────────────────────────────────────

  /** Begin moving the window. Call from a pointerdown on the title bar or a `data-window-drag` strip. */
  startDrag(e: PointerEvent) {
    const el = this.el;
    const win = this.win;
    if (!el || !win || isPhone() || e.button !== 0 || this.drag || this.resize || this.arranged) return;
    if (this.motion?.kind === 'genie' || this.motion?.kind === 'close') return;
    this.cancelMotion();
    this.stopHoming();
    if (this.tween) this.place(this.goal);

    const origin = this.shown;
    const detachTo = win.isMaximized ? boundsOf(win) : (this.tile?.restore ?? null);
    this.drag = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      x: e.clientX,
      y: e.clientY,
      ratioX: (e.clientX - origin.x) / origin.width,
      grabY: e.clientY - origin.y,
      origin,
      active: false,
      detachTo,
      resize: null,
      zone: null,
      raf: 0,
    };
    capture(el, e.pointerId);
    el.addEventListener('pointermove', this.onDragMove);
    el.addEventListener('pointerup', this.onDragEnd);
    el.addEventListener('pointercancel', this.onDragEnd);
  }

  private onDragMove = (e: PointerEvent) => {
    const drag = this.drag;
    if (!drag || e.pointerId !== drag.pointerId) return;
    drag.x = e.clientX;
    drag.y = e.clientY;
    if (!drag.raf) drag.raf = requestAnimationFrame(this.dragFrame);
  };

  private dragFrame = () => {
    const drag = this.drag;
    if (!drag) return;
    drag.raf = 0;

    if (!drag.active) {
      const distance = Math.hypot(drag.x - drag.startX, drag.y - drag.startY);
      if (distance < (drag.detachTo ? DETACH_DISTANCE : 1)) return;
      drag.active = true;
      this.interacting = true;
      document.body.classList.add('is-window-interacting');
      if (drag.detachTo) {
        // Pulled out of zoom or a tile: it shrinks back to its own size under the pointer.
        drag.resize = { from: drag.origin, to: drag.detachTo, start: performance.now() };
        if (this.el && !prefersReducedMotion()) this.embeds.hold(this.el, drag.origin, drag.detachTo);
        this.tile = null;
        if (this.win?.isMaximized) os.setMaximized(this.id, false);
      }
    }

    let { width, height } = this.shown;
    if (drag.resize) {
      const t = prefersReducedMotion() ? 1 : (performance.now() - drag.resize.start) / springSmooth.duration;
      const k = springSmooth.at(t);
      width = Math.round(drag.resize.from.width + (drag.resize.to.width - drag.resize.from.width) * k);
      height = Math.round(drag.resize.from.height + (drag.resize.to.height - drag.resize.from.height) * k);
      if (t >= 1) {
        drag.resize = null;
        this.embeds.release();
      } else drag.raf = requestAnimationFrame(this.dragFrame);
    }

    const frame = clampToScreen({
      x: Math.round(drag.x - drag.ratioX * width),
      y: Math.round(drag.y - drag.grabY),
      width,
      height,
    });
    this.goal = frame;
    this.paint(frame);

    const zone = zoneAt(drag.x, drag.y);
    if (zone !== drag.zone) {
      drag.zone = zone;
      this.showPreview(zone);
    }
  };

  private onDragEnd = (e: PointerEvent) => {
    const drag = this.drag;
    if (!drag || e.pointerId !== drag.pointerId) return;
    if (e.type === 'pointerup') {
      drag.x = e.clientX;
      drag.y = e.clientY;
    }
    cancelAnimationFrame(drag.raf);
    if (drag.active || e.type === 'pointerup') this.dragFrame();
    cancelAnimationFrame(drag.raf);
    const zone = e.type === 'pointerup' ? drag.zone : null;
    const wasActive = drag.active;
    const restore = drag.detachTo ?? drag.origin;
    const settle = drag.resize?.to;
    this.releaseDrag();
    if (!wasActive) return;

    if (zone) {
      this.interacting = false;
      this.tileTo(zone, restore);
      return;
    }
    // Let go before the size finished settling: the store gets the final size and the glide finishes it.
    const final = settle ? { ...this.shown, width: settle.width, height: settle.height } : this.shown;
    os.updateWindowBounds(this.id, final);
    this.interacting = false;
    if (settle) this.glideTo(final);
  };

  private releaseDrag() {
    const drag = this.drag;
    const el = this.el;
    if (!drag) return;
    this.drag = null;
    cancelAnimationFrame(drag.raf);
    this.showPreview(null);
    document.body.classList.remove('is-window-interacting');
    if (!el) return;
    el.removeEventListener('pointermove', this.onDragMove);
    el.removeEventListener('pointerup', this.onDragEnd);
    el.removeEventListener('pointercancel', this.onDragEnd);
    if (el.hasPointerCapture(drag.pointerId)) el.releasePointerCapture(drag.pointerId);
  }

  // ── Resize ───────────────────────────────────────────────────────────────

  /** Begin resizing from an edge or corner handle. */
  startResize(dir: ResizeDir, handle: HTMLElement, e: PointerEvent) {
    if (!this.el || !this.win || isPhone() || e.button !== 0 || this.drag || this.resize || this.arranged) return;
    if (this.motion?.kind === 'genie' || this.motion?.kind === 'close') return;
    this.cancelMotion();
    this.stopHoming();
    if (this.tween) this.place(this.goal);

    this.resize = {
      pointerId: e.pointerId,
      handle,
      dir,
      startX: e.clientX,
      startY: e.clientY,
      x: e.clientX,
      y: e.clientY,
      origin: this.shown,
      moved: false,
      raf: 0,
    };
    this.interacting = true;
    document.body.classList.add('is-window-interacting');
    capture(handle, e.pointerId);
    handle.addEventListener('pointermove', this.onResizeMove);
    handle.addEventListener('pointerup', this.onResizeEnd);
    handle.addEventListener('pointercancel', this.onResizeEnd);
  }

  private onResizeMove = (e: PointerEvent) => {
    const resize = this.resize;
    if (!resize || e.pointerId !== resize.pointerId) return;
    resize.x = e.clientX;
    resize.y = e.clientY;
    if (!resize.raf) resize.raf = requestAnimationFrame(this.resizeFrame);
  };

  private resizeFrame = () => {
    const resize = this.resize;
    const win = this.win;
    if (!resize || !win) return;
    resize.raf = 0;
    const { dir, origin } = resize;
    const dx = resize.x - resize.startX;
    const dy = resize.y - resize.startY;
    if (dx === 0 && dy === 0 && !resize.moved) return;
    resize.moved = true;

    const right = origin.x + origin.width;
    const bottom = origin.y + origin.height;
    let { x, y, width, height } = origin;
    if (dir.includes('e')) width = Math.max(win.minWidth, origin.width + dx);
    if (dir.includes('s')) height = Math.max(win.minHeight, origin.height + dy);
    if (dir.includes('w')) {
      width = Math.max(win.minWidth, origin.width - dx);
      x = right - width;
    }
    if (dir.includes('n')) {
      // The top edge stops at the menu bar; the bottom edge stays where it was.
      const top = Math.max(MENUBAR_HEIGHT, Math.min(origin.y + dy, bottom - win.minHeight));
      y = top;
      height = bottom - top;
    }
    const frame = { x: Math.round(x), y: Math.round(y), width: Math.round(width), height: Math.round(height) };
    this.goal = frame;
    this.paint(frame);
  };

  private onResizeEnd = (e: PointerEvent) => {
    const resize = this.resize;
    if (!resize || e.pointerId !== resize.pointerId) return;
    if (e.type === 'pointerup') {
      resize.x = e.clientX;
      resize.y = e.clientY;
      cancelAnimationFrame(resize.raf);
      this.resizeFrame();
    }
    const moved = resize.moved;
    this.releaseResize();
    if (moved) {
      // A window resized by hand is neither zoomed nor tiled any more.
      this.tile = null;
      os.updateWindowBounds(this.id, this.shown);
      if (this.win?.isMaximized) os.setMaximized(this.id, false);
    }
    this.interacting = false;
  };

  private releaseResize() {
    const resize = this.resize;
    if (!resize) return;
    this.resize = null;
    cancelAnimationFrame(resize.raf);
    document.body.classList.remove('is-window-interacting');
    const { handle } = resize;
    handle.removeEventListener('pointermove', this.onResizeMove);
    handle.removeEventListener('pointerup', this.onResizeEnd);
    handle.removeEventListener('pointercancel', this.onResizeEnd);
    if (handle.hasPointerCapture(resize.pointerId)) handle.releasePointerCapture(resize.pointerId);
  }

  /**
   * Something else has taken the window over mid-gesture (it is minimizing, closing, or Mission
   * Control has opened). The drag or resize ends here; with `keep`, where it had got to is kept.
   */
  private endGesture(keep = false) {
    const moved = this.drag?.active || this.resize?.moved;
    const settle = this.drag?.resize?.to;
    this.releaseDrag();
    this.releaseResize();
    this.interacting = false;
    if (!keep || !moved) return;
    const frame = settle ? { ...this.shown, width: settle.width, height: settle.height } : this.shown;
    this.place(frame, false);
    this.tile = null;
    os.updateWindowBounds(this.id, frame);
    if (this.win?.isMaximized) os.setMaximized(this.id, false);
  }
}
