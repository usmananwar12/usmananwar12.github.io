/**
 * Embedded pages (the live site in Safari, the Spotify player) and a window that changes size.
 *
 * A page in an iframe lays itself out again every time its frame changes size, and the browser
 * holds the window's own next frame until it has. Springing a window between two sizes would ask
 * for that sixty times a second, and the spring stutters. So for the length of the spring each
 * embedded page is pinned at the larger of its two sizes and clipped to the box it would have
 * had: it changes size once, and the window reveals or covers it as it goes.
 */
import { Frame } from '../../os/windowMotion';

interface Held {
  frame: HTMLIFrameElement;
  box: HTMLElement;
  /** The page's size and its box's when it was pinned: the page follows its box from here. */
  width: number;
  height: number;
  boxWidth: number;
  boxHeight: number;
  /** What it is pinned at now. */
  pinnedWidth: number;
  pinnedHeight: number;
  /** Inline styles to give back. */
  frameCss: string;
  boxOverflow: string | null;
}

export class EmbedHold {
  private held: Held[] = [];

  /**
   * Pin the embedded pages of a window that is about to spring from one frame to another.
   * Calling it again mid-flight, for a new destination, only ever widens what is pinned.
   */
  hold(el: HTMLElement, from: Frame, to: Frame) {
    if (from.width === to.width && from.height === to.height) return;
    el.querySelectorAll('iframe').forEach((frame) => {
      const box = frame.parentElement;
      if (!box || this.held.some((h) => h.frame === frame)) return;
      const width = frame.offsetWidth;
      const height = frame.offsetHeight;
      if (!width || !height) return;
      const held: Held = {
        frame,
        box,
        width,
        height,
        boxWidth: box.clientWidth,
        boxHeight: box.clientHeight,
        pinnedWidth: width,
        pinnedHeight: height,
        frameCss: frame.style.cssText,
        boxOverflow: null,
      };
      // Pinned before anything is measured, so measuring never resizes the page.
      this.pin(held, width, height);
      // The window clips the page to the box it would have filled, without making that box scroll.
      if (getComputedStyle(box).overflow === 'visible') {
        held.boxOverflow = box.style.overflow;
        box.style.overflow = 'clip';
      }
      this.held.push(held);
    });
    if (!this.held.length) return;

    // Lay the window out once at its destination to learn how large each page will end up.
    const { width, height } = el.style;
    el.style.width = `${to.width}px`;
    el.style.height = `${to.height}px`;
    const sizes = this.held.map((h) => [
      h.width + h.box.clientWidth - h.boxWidth,
      h.height + h.box.clientHeight - h.boxHeight,
    ]);
    el.style.width = width;
    el.style.height = height;
    this.held.forEach((h, i) =>
      this.pin(h, Math.max(h.pinnedWidth, sizes[i][0]), Math.max(h.pinnedHeight, sizes[i][1])),
    );
  }

  /** Hand every page back to its own layout: it takes the size its box now has. */
  release() {
    const held = this.held;
    this.held = [];
    held.forEach((h) => {
      h.frame.style.cssText = h.frameCss;
      if (h.boxOverflow !== null) h.box.style.overflow = h.boxOverflow;
    });
  }

  private pin(held: Held, width: number, height: number) {
    held.pinnedWidth = width;
    held.pinnedHeight = height;
    const { style } = held.frame;
    style.width = `${width}px`;
    style.height = `${height}px`;
    style.minWidth = style.maxWidth = `${width}px`;
    style.minHeight = style.maxHeight = `${height}px`;
    style.flex = 'none';
  }
}
