import { MOBILE_BREAKPOINT } from '../../os/apps';

/**
 * Dock magnification, the way the real Dock does it.
 *
 * The Dock is treated as a strip of rubber. A scale field s(u) = 1 + gain · bell(u − pointer)
 * stretches it around the pointer, and every edge in the strip moves by the integral of the
 * stretch between the pointer and itself:
 *
 *     shift(u) = gain · ∫ bell, from the pointer to u
 *
 * Each tile is then as wide as its two shifted edges say, which gives three things for free:
 *   - the point under the pointer never moves, so tracking has no lag and no swim;
 *   - tiles stay edge to edge, neighbours are pushed apart by exactly what the big ones gained;
 *   - the two ends of the shelf stand still while the pointer travels along the middle, and
 *     only tuck in when the bell runs off an end.
 *
 * Nothing here touches React. The pointer is read from one window listener and every frame
 * writes transforms straight onto the elements.
 */

/** How far the bell reaches on each side of the pointer, in tiles. */
const BELL_RADIUS_TILES = 3.25;
/**
 * Peak growth of the scale field: the tile under the pointer ends up about 1.82x.
 * dock.css paints the artwork at 1 + this (--dock-art-res); keep the two together.
 */
const MAX_GAIN = 0.84;
/**
 * Stiffness of the critically damped spring that drives the engagement factor, per ms.
 * It starts from rest, so the swell has no first-frame jump, and reaches 95% after 4.74 / omega:
 * about 115ms in, 160ms out.
 */
const OMEGA_IN = 0.041;
const OMEGA_OUT = 0.03;
/** Gap between the top of the artwork and the tip of the label's arrow, px. */
const LABEL_GAP = 9;
const LABEL_ARROW = 6;
const SCREEN_MARGIN = 6;

interface Slot {
  el: HTMLElement;
  /** The part that scales. A divider has none: it only slides. */
  tile: HTMLElement | null;
  label: string | null;
  /** Resting left and right edges, in the row's own coordinates. */
  a: number;
  b: number;
  dx: number;
  k: number;
}

/** ∫ of the raised-cosine bell from 0 to d. Odd, and flat beyond ±r. */
function bellArea(d: number, r: number): number {
  const c = d < -r ? -r : d > r ? r : d;
  return 0.5 * (c + (r / Math.PI) * Math.sin((Math.PI * c) / r));
}

export class DockMagnifier {
  private slots: Slot[] = [];
  private stale = true;
  private rowLeft = 0;
  private rowTop = 0;
  private rowWidth = 0;
  private radius = 1;
  private gain = MAX_GAIN;
  private artSize = 0;
  private artTop = 0;

  /** Latest pointer, always recorded. */
  private rawX = 0;
  private rawInside = false;
  /** Pointer the layout uses. Held still while a Dock menu is open. */
  private x = 0;
  private inside = false;

  private engagement = 0;
  private velocity = 0;
  private frame = 0;
  private lastTime = 0;
  private styled = false;

  private enabled = true;
  private frozen = false;
  private focused: HTMLElement | null = null;
  private labelIndex = -1;
  /** A click puts the label away: it stays away until the pointer moves on to another icon. */
  private mutedIndex = -1;
  private labelWidth = 0;
  private labelHeight = 0;

  private readonly phone = window.matchMedia(`(max-width: ${MOBILE_BREAKPOINT}px)`);
  private readonly reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  constructor(
    private readonly row: HTMLElement,
    private readonly shelf: HTMLElement,
    private readonly label: HTMLElement,
  ) {
    window.addEventListener('pointermove', this.onPointer, { passive: true });
    window.addEventListener('pointerdown', this.onPointer, { passive: true });
    window.addEventListener('resize', this.onResize);
    window.addEventListener('blur', this.onGone);
    document.documentElement.addEventListener('pointerleave', this.onGone);
  }

  destroy() {
    window.removeEventListener('pointermove', this.onPointer);
    window.removeEventListener('pointerdown', this.onPointer);
    window.removeEventListener('resize', this.onResize);
    window.removeEventListener('blur', this.onGone);
    document.documentElement.removeEventListener('pointerleave', this.onGone);
    cancelAnimationFrame(this.frame);
    this.frame = 0;
    this.engagement = 0;
    this.velocity = 0;
    this.clearStyles();
    this.label.classList.remove('is-visible');
  }

  /** The Dock magnification setting. Off: no growth, labels still show. */
  setEnabled(enabled: boolean) {
    if (this.enabled === enabled) return;
    this.enabled = enabled;
    this.request();
  }

  /** Hold the Dock exactly as it is (a menu is open over it) and hide the label. */
  setFrozen(frozen: boolean) {
    if (this.frozen === frozen) return;
    this.frozen = frozen;
    if (!frozen) {
      this.x = this.rawX;
      this.inside = this.rawInside;
    }
    this.request();
  }

  /** Keyboard focus shows the label too. Pass the focused tile, or null. */
  setFocused(tile: HTMLElement | null) {
    if (this.focused === tile) return;
    this.focused = tile;
    this.request();
  }

  /**
   * Where a tile's artwork will be once the Dock has finished swelling around the pointer:
   * its horizontal centre and its top edge, in viewport px. A menu anchors to this, so it
   * lands in the right place even when the click comes before the swell has finished.
   */
  settledPose(tile: HTMLElement): { centreX: number; top: number } | null {
    if (this.phone.matches) return null;
    if (this.stale || this.slots.length === 0) this.measure();
    const slot = this.slots.find((s) => s.tile === tile);
    if (!slot) return null;
    const amp = this.enabled && this.inside ? this.gain : 0;
    const p = this.x - this.rowLeft;
    const da = amp * bellArea(slot.a - p, this.radius);
    const db = amp * bellArea(slot.b - p, this.radius);
    const k = 1 + (db - da) / (slot.b - slot.a);
    return {
      centreX: this.rowLeft + (slot.a + slot.b) / 2 + (da + db) / 2,
      top: this.rowTop + this.artTop - (k - 1) * this.artSize,
    };
  }

  private onPointer = (e: PointerEvent) => {
    this.rawX = e.clientX;
    // A touch has no hover, and anything stacked above the Dock (a menu, Spotlight) owns the pointer.
    this.rawInside = e.pointerType !== 'touch' && e.target instanceof Node && this.row.contains(e.target);
    if (e.type === 'pointerdown' && this.rawInside) {
      if (this.stale || this.slots.length === 0) this.measure();
      this.mutedIndex = this.slotAt(e.clientX - this.rowLeft);
    }
    if (this.frozen) return;
    if (!this.rawInside && !this.inside && this.engagement === 0) return;
    this.x = this.rawX;
    this.inside = this.rawInside;
    this.request();
  };

  private onGone = () => {
    this.rawInside = false;
    if (this.frozen || (!this.inside && this.engagement === 0)) return;
    this.inside = false;
    this.request();
  };

  private onResize = () => {
    this.stale = true;
    this.request();
  };

  private request() {
    if (!this.frame) this.frame = requestAnimationFrame(this.tick);
  }

  /** Read the resting geometry. offset* values ignore the transforms this class writes. */
  private measure() {
    const rect = this.row.getBoundingClientRect();
    this.rowLeft = rect.left;
    this.rowTop = rect.top;
    this.rowWidth = rect.width;
    this.slots = [];
    this.row.querySelectorAll<HTMLElement>('[data-dock-slot]').forEach((el) => {
      const width = el.offsetWidth;
      if (width === 0) return;
      const a = el.offsetLeft;
      this.slots.push({
        el,
        tile: el.querySelector<HTMLElement>('.dock-tile'),
        label: el.dataset.dockLabel ?? null,
        a,
        b: a + width,
        dx: 0,
        k: 1,
      });
    });
    const first = this.slots.find((s) => s.tile);
    // The box the artwork rests in. (.dock-art itself is laid out larger and scaled down.)
    const art = first?.el.querySelector<HTMLElement>('.dock-bounce');
    if (first?.tile && art) {
      this.radius = (first.b - first.a) * BELL_RADIUS_TILES;
      this.artSize = art.offsetWidth;
      this.artTop = parseFloat(getComputedStyle(first.tile).paddingTop) || 0;
    }
    // The stretched strip is `gain × radius` wider. Never let it run off the screen.
    const room = window.innerWidth - 2 * SCREEN_MARGIN - this.rowWidth;
    this.gain = Math.max(0, Math.min(MAX_GAIN, room / this.radius));
    this.labelIndex = -1;
    this.stale = false;
  }

  private tick = (now: number) => {
    this.frame = 0;
    const dt = this.lastTime ? Math.min(64, now - this.lastTime) : 16;
    this.lastTime = now;

    const phone = this.phone.matches;
    const target = this.inside && !phone ? 1 : 0;
    if (this.stale || (target === 1 && this.engagement === 0)) this.measure();

    if (this.reducedMotion.matches) {
      this.engagement = target;
      this.velocity = 0;
    } else {
      // Exact step of a critically damped spring: stable at any frame rate, and reversing
      // mid-flight keeps its velocity, so a pointer that grazes the Dock never makes it twitch.
      const omega = target === 1 ? OMEGA_IN : OMEGA_OUT;
      const offset = this.engagement - target;
      const impulse = (this.velocity + omega * offset) * dt;
      const decay = Math.exp(-omega * dt);
      this.engagement = target + (offset + impulse) * decay;
      this.velocity = (this.velocity - omega * impulse) * decay;
      if (Math.abs(this.engagement - target) < 0.003 && Math.abs(this.velocity) < 0.0002) {
        this.engagement = target;
        this.velocity = 0;
      }
    }

    this.layout(phone);

    if (this.engagement !== target) this.request();
    else this.lastTime = 0;
  };

  private layout(phone: boolean) {
    const amp = this.enabled && !phone ? this.engagement * this.gain : 0;
    const p = this.x - this.rowLeft;
    const r = this.radius;

    if (amp > 0) {
      for (let i = 0; i < this.slots.length; i++) {
        const s = this.slots[i];
        const da = amp * bellArea(s.a - p, r);
        const db = amp * bellArea(s.b - p, r);
        s.dx = (da + db) / 2;
        s.k = 1 + (db - da) / (s.b - s.a);
        s.el.style.transform = `translate3d(${s.dx.toFixed(2)}px,0,0)`;
        if (s.tile) s.tile.style.transform = `scale(${s.k.toFixed(4)})`;
      }
      this.shelf.style.left = `${(amp * bellArea(-p, r)).toFixed(2)}px`;
      this.shelf.style.right = `${(-amp * bellArea(this.rowWidth - p, r)).toFixed(2)}px`;
      this.styled = true;
    } else if (this.styled) {
      this.clearStyles();
    }

    let labelled = -1;
    if (!this.frozen && !phone) {
      const hovered = this.inside ? this.slotAt(p) : -1;
      if (hovered !== this.mutedIndex) this.mutedIndex = -1;
      if (hovered !== -1) labelled = hovered === this.mutedIndex ? -1 : hovered;
      else if (this.focused) labelled = this.slots.findIndex((s) => s.tile === this.focused);
    }
    this.placeLabel(labelled);
  }

  /**
   * The labelled slot at p (row coordinates), or -1. Resting edges are the right ones to test
   * against even while the Dock is swollen: the strip stretches around the pointer, so the
   * point under it is the one point that has not moved.
   */
  private slotAt(p: number): number {
    return this.slots.findIndex((s) => s.label !== null && p >= s.a && p < s.b);
  }

  private placeLabel(index: number) {
    const slot = index === -1 ? undefined : this.slots[index];
    if (!slot) {
      if (this.labelIndex !== -1) this.label.classList.remove('is-visible');
      this.labelIndex = -1;
      return;
    }
    if (index !== this.labelIndex) {
      this.label.textContent = slot.label;
      this.labelWidth = this.label.offsetWidth;
      this.labelHeight = this.label.offsetHeight;
      this.label.classList.add('is-visible');
      this.labelIndex = index;
    }
    const centre = this.rowLeft + (slot.a + slot.b) / 2 + slot.dx;
    const top = this.rowTop + this.artTop - (slot.k - 1) * this.artSize;
    const left = Math.round(
      Math.max(SCREEN_MARGIN, Math.min(window.innerWidth - SCREEN_MARGIN - this.labelWidth, centre - this.labelWidth / 2)),
    );
    const y = Math.round(top - LABEL_GAP - LABEL_ARROW - this.labelHeight);
    this.label.style.transform = `translate3d(${left}px,${y}px,0)`;
    this.label.style.setProperty('--dock-label-arrow', `${(centre - left).toFixed(1)}px`);
  }

  private clearStyles() {
    for (const s of this.slots) {
      s.dx = 0;
      s.k = 1;
      s.el.style.transform = '';
      if (s.tile) s.tile.style.transform = '';
    }
    this.shelf.style.left = '';
    this.shelf.style.right = '';
    this.styled = false;
  }
}
