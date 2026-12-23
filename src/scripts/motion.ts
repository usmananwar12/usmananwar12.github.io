/**
 * Motion core for the whole site.
 *
 * One module owns smooth scrolling, the preloader, the BUILD/BREAK mode and
 * every declarative `data-*` behaviour, so components mostly write markup.
 * Component scripts import from here and register work with `onReady()`.
 *
 * Declarative attributes (all optional, all no-ops under reduced motion):
 *   data-split="lines|words|chars"  masked text reveal on enter
 *   data-reveal[="clip|line|fade"]  block reveal on enter (default: rise)
 *   data-scrub-words                words fill in as the block scrolls past
 *   data-parallax="0.2"             vertical drift relative to scroll
 *   data-magnetic[="0.3"]           element leans toward the pointer
 *   data-cursor="VIEW"              label shown inside the cursor follower
 *   data-count="16"                 count up to the number on enter
 *   data-scramble                   glyph scramble on hover
 *   data-marquee[="-1"] data-speed  endless track that reacts to scroll speed
 *   data-mode-toggle                button that flips BUILD <-> BREAK
 *   data-mode-set="build|break"     button that selects one mode
 */
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { SplitText } from 'gsap/SplitText';
import { CustomEase } from 'gsap/CustomEase';
import Lenis from 'lenis';

gsap.registerPlugin(ScrollTrigger, SplitText, CustomEase);
CustomEase.create('expo', '0.16, 1, 0.3, 1');
CustomEase.create('inout', '0.76, 0, 0.24, 1');
gsap.defaults({ ease: 'expo', duration: 1 });

export { gsap, ScrollTrigger, SplitText };

export type Mode = 'build' | 'break';

const root = document.documentElement;

export const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
export const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
export const embedded = window.self !== window.top;

/** Media query for effects that need room and motion (pins, horizontal reels). */
export const DESKTOP_MOTION = '(min-width: 900px) and (prefers-reduced-motion: no-preference)';

export let lenis: Lenis | null = null;

/* ------------------------------------------------------------------ ready */

let isReady = false;
const readyQueue: (() => void)[] = [];

/**
 * Run `cb` once the preloader has lifted and fonts are loaded. Create
 * ScrollTriggers and intro timelines in here. Runs immediately if already ready.
 */
export function onReady(cb: () => void) {
  if (isReady) cb();
  else readyQueue.push(cb);
}

/* ------------------------------------------------------------------- mode */

const modeListeners = new Set<(mode: Mode) => void>();

export const getMode = (): Mode => (root.dataset.mode === 'break' ? 'break' : 'build');

/** Subscribe to mode changes. Called once right away unless `immediate: false`. */
export function onMode(cb: (mode: Mode) => void, opts: { immediate?: boolean } = {}) {
  modeListeners.add(cb);
  if (opts.immediate !== false) cb(getMode());
  return () => modeListeners.delete(cb);
}

function syncModeControls() {
  const mode = getMode();
  document.querySelectorAll<HTMLElement>('[data-mode-toggle]').forEach((el) => {
    el.setAttribute('aria-pressed', String(mode === 'break'));
    el.dataset.state = mode;
  });
  document.querySelectorAll<HTMLElement>('[data-mode-set]').forEach((el) => {
    el.setAttribute('aria-pressed', String(el.dataset.modeSet === mode));
  });
}

/** Switch mode. `origin` is where the wipe grows from (viewport pixels). */
export function setMode(next: Mode, origin?: { x: number; y: number }) {
  if (next === getMode()) return;

  const apply = () => {
    root.dataset.mode = next;
    document
      .querySelector('meta[data-theme-color]')
      ?.setAttribute('content', next === 'break' ? '#ebe5d6' : '#0b0b0a');
    try {
      localStorage.setItem('mode', next);
    } catch {}
    syncModeControls();
    modeListeners.forEach((cb) => cb(next));
  };

  const startVT = (document as any).startViewTransition?.bind(document);
  if (reduced || !startVT) {
    apply();
    return;
  }

  const x = origin?.x ?? window.innerWidth - 90;
  const y = origin?.y ?? 32;
  const r = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y));
  root.style.setProperty('--wipe-x', `${x}px`);
  root.style.setProperty('--wipe-y', `${y}px`);
  root.style.setProperty('--wipe-r', `${Math.ceil(r)}px`);
  root.classList.add('is-wiping');
  const vt = startVT(apply);
  vt.finished.finally(() => root.classList.remove('is-wiping'));
}

function initModeControls() {
  syncModeControls();
  document.addEventListener('click', (e) => {
    const target = e.target as HTMLElement | null;
    const toggle = target?.closest<HTMLElement>('[data-mode-toggle]');
    const setter = target?.closest<HTMLElement>('[data-mode-set]');
    if (!toggle && !setter) return;
    const el = (toggle ?? setter)!;
    const r = el.getBoundingClientRect();
    const origin =
      e.clientX || e.clientY
        ? { x: e.clientX, y: e.clientY }
        : { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    const next: Mode = toggle ? (getMode() === 'build' ? 'break' : 'build') : (setter!.dataset.modeSet as Mode);
    setMode(next, origin);
  });

  // "B" flips the mode from anywhere, unless the user is typing.
  document.addEventListener('keydown', (e) => {
    if (e.key.toLowerCase() !== 'b' || e.metaKey || e.ctrlKey || e.altKey) return;
    const t = e.target as HTMLElement | null;
    if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
    setMode(getMode() === 'build' ? 'break' : 'build', { x: window.innerWidth / 2, y: window.innerHeight / 2 });
  });
}

/* ------------------------------------------------------------ annotations */

/**
 * Red-pen marks draw themselves when they are on screen in BREAK mode.
 * Marks are looked up live because text splitting can replace their nodes.
 */
const annSeen = new WeakSet<Element>();
const annVisible = new Set<HTMLElement>();
let annObserver: IntersectionObserver | null = null;

// The ink uses a non-scaling stroke in a stretched viewBox, so its dash
// pattern is in screen pixels: measure each path's on-screen length.
function measureAnnotation(el: HTMLElement) {
  const svg = el.querySelector<SVGSVGElement>('.ann__ink');
  if (!svg) return;
  const box = svg.getBoundingClientRect();
  const sx = box.width / 100;
  const sy = box.height / 100;
  svg.querySelectorAll<SVGPathElement>('path').forEach((path) => {
    const total = path.getTotalLength();
    let len = 0;
    let prev = path.getPointAtLength(0);
    for (let i = 1; i <= 24; i++) {
      const pt = path.getPointAtLength((total * i) / 24);
      len += Math.hypot((pt.x - prev.x) * sx, (pt.y - prev.y) * sy);
      prev = pt;
    }
    path.style.setProperty('--ann-len', `${Math.ceil(len) + 2}px`);
  });
}

function drawAnnotation(el: HTMLElement, delay: number) {
  measureAnnotation(el);
  el.style.setProperty('--ann-delay', `${delay}ms`);
  // Let the measured length apply before the transition starts.
  requestAnimationFrame(() => {
    if (getMode() === 'break') el.classList.add('is-drawn');
  });
}

/** Pick up annotation marks added or replaced since the last scan. */
export function scanAnnotations() {
  if (!annObserver) return;
  annVisible.forEach((el) => {
    if (!el.isConnected) annVisible.delete(el);
  });
  document.querySelectorAll<HTMLElement>('[data-ann]').forEach((el) => {
    if (annSeen.has(el)) return;
    annSeen.add(el);
    annObserver!.observe(el);
  });
}

function initAnnotations() {
  annObserver = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        const el = entry.target as HTMLElement;
        if (entry.isIntersecting && el.isConnected) {
          annVisible.add(el);
          if (getMode() === 'break' && isReady && !el.classList.contains('is-drawn')) {
            drawAnnotation(el, 120 + Number(el.dataset.annDelay || 0));
          }
        } else {
          annVisible.delete(el);
        }
      }
    },
    { rootMargin: '0px 0px -8% 0px', threshold: 0.2 },
  );
  scanAnnotations();

  const drawVisible = (base: number) => {
    const sorted = Array.from(annVisible)
      .filter((el) => el.isConnected)
      .sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top);
    sorted.forEach((el, i) => drawAnnotation(el, base + i * 110 + Number(el.dataset.annDelay || 0)));
  };

  onMode(
    (mode) => {
      if (mode === 'break') drawVisible(520);
      else document.querySelectorAll('[data-ann].is-drawn').forEach((el) => el.classList.remove('is-drawn'));
    },
    { immediate: false },
  );
  onReady(() => {
    if (getMode() === 'break') drawVisible(700);
  });
}

/* ----------------------------------------------------------------- scroll */

function initLenis() {
  if (reduced) return;
  lenis = new Lenis({ lerp: 0.1, wheelMultiplier: 1, touchMultiplier: 1.4 });
  lenis.on('scroll', ScrollTrigger.update);
  gsap.ticker.add((time) => lenis!.raf(time * 1000));
  gsap.ticker.lagSmoothing(0);
}

/** Smooth-scroll to an element or selector, clearing the fixed header. */
export function scrollTo(target: string | HTMLElement, opts: { immediate?: boolean } = {}) {
  const el = typeof target === 'string' ? document.querySelector<HTMLElement>(target) : target;
  if (!el) return;
  if (lenis) {
    lenis.scrollTo(el, { offset: 0, immediate: opts.immediate, duration: 1.4 });
  } else {
    el.scrollIntoView({ behavior: 'auto', block: 'start' });
  }
}

function initAnchors() {
  document.addEventListener('click', (e) => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey) return;
    const a = (e.target as HTMLElement | null)?.closest<HTMLAnchorElement>('a[href*="#"]');
    if (!a || a.target === '_blank') return;
    const url = new URL(a.href, window.location.href);
    if (url.origin !== window.location.origin || url.pathname !== window.location.pathname) return;
    const id = decodeURIComponent(url.hash.slice(1));
    const el = id ? document.getElementById(id) : document.body;
    if (!el) return;
    e.preventDefault();
    if (id) history.pushState(null, '', `#${id}`);
    else history.pushState(null, '', url.pathname);
    window.dispatchEvent(new HashChangeEvent('hashchange'));
    if (id) scrollTo(el);
    else if (lenis) lenis.scrollTo(0, { duration: 1.4 });
    else window.scrollTo(0, 0);
  });
}

/* -------------------------------------------------------------- behaviours */

function initSplitReveals() {
  if (reduced) return;
  document.querySelectorAll<HTMLElement>('[data-split]').forEach((el) => {
    const kind = (el.dataset.split || 'lines') as 'lines' | 'words' | 'chars';
    const delay = Number(el.dataset.delay || 0);
    SplitText.create(el, {
      type: kind === 'chars' ? 'words,chars' : kind === 'words' ? 'lines,words' : 'lines',
      mask: kind === 'chars' ? 'words' : 'lines',
      autoSplit: true,
      aria: 'none',
      linesClass: 'split-line',
      onSplit(self) {
        const targets = kind === 'chars' ? self.chars : kind === 'words' ? self.words : self.lines;
        return gsap.from(targets, {
          yPercent: 110,
          duration: kind === 'chars' ? 0.9 : 1.15,
          stagger: kind === 'chars' ? 0.018 : kind === 'words' ? 0.03 : 0.09,
          delay,
          scrollTrigger: { trigger: el, start: 'top 88%', once: true },
          // Hand the DOM back once revealed so text reflows and nothing stays clipped.
          onComplete: () => {
            self.revert();
            scanAnnotations();
          },
        });
      },
    });
  });
}

function initReveals() {
  const els = gsap.utils.toArray<HTMLElement>('[data-reveal]');
  if (!els.length || reduced) return;

  const from = (el: HTMLElement) => {
    switch (el.dataset.reveal) {
      case 'clip':
        return { clipPath: 'inset(0 0 100% 0)' };
      case 'line':
        return { scaleX: 0 };
      case 'fade':
        return { autoAlpha: 0 };
      default:
        return { autoAlpha: 0, y: 44 };
    }
  };
  const to = (el: HTMLElement) => {
    switch (el.dataset.reveal) {
      case 'clip':
        return { clipPath: 'inset(0 0 0% 0)', duration: 1.3, ease: 'inout' };
      case 'line':
        return { scaleX: 1, duration: 1.4, ease: 'inout' };
      case 'fade':
        return { autoAlpha: 1, duration: 1 };
      default:
        return { autoAlpha: 1, y: 0, duration: 1.1 };
    }
  };

  els.forEach((el) => gsap.set(el, from(el)));
  ScrollTrigger.batch(els, {
    start: 'top 90%',
    once: true,
    onEnter: (batch) =>
      (batch as HTMLElement[]).forEach((el, i) =>
        gsap.to(el, { ...to(el), delay: i * 0.07 + Number(el.dataset.delay || 0), clearProps: 'transform,visibility,opacity' }),
      ),
  });
}

function initScrubWords() {
  if (reduced) return;
  document.querySelectorAll<HTMLElement>('[data-scrub-words]').forEach((el) => {
    SplitText.create(el, {
      type: 'words',
      autoSplit: true,
      aria: 'none',
      onSplit(self) {
        return gsap.fromTo(
          self.words,
          { opacity: 0.14 },
          {
            opacity: 1,
            ease: 'none',
            stagger: 0.08,
            scrollTrigger: { trigger: el, start: 'top 82%', end: 'bottom 52%', scrub: 0.6 },
          },
        );
      },
    });
  });
}

function initParallax() {
  if (reduced) return;
  document.querySelectorAll<HTMLElement>('[data-parallax]').forEach((el) => {
    const amount = Number(el.dataset.parallax || 0.15);
    gsap.fromTo(
      el,
      { yPercent: amount * 100 },
      {
        yPercent: -amount * 100,
        ease: 'none',
        scrollTrigger: { trigger: el.parentElement ?? el, start: 'top bottom', end: 'bottom top', scrub: true },
      },
    );
  });
}

function initMagnetic() {
  if (reduced || !finePointer) return;
  document.querySelectorAll<HTMLElement>('[data-magnetic]').forEach((el) => {
    const strength = Number(el.dataset.magnetic || 0.28);
    const xTo = gsap.quickTo(el, 'x', { duration: 0.9, ease: 'elastic.out(1, 0.45)' });
    const yTo = gsap.quickTo(el, 'y', { duration: 0.9, ease: 'elastic.out(1, 0.45)' });
    el.addEventListener('pointermove', (e) => {
      const r = el.getBoundingClientRect();
      xTo((e.clientX - (r.left + r.width / 2)) * strength);
      yTo((e.clientY - (r.top + r.height / 2)) * strength);
    });
    el.addEventListener('pointerleave', () => {
      xTo(0);
      yTo(0);
    });
  });
}

function initCursor() {
  const cursor = document.querySelector<HTMLElement>('[data-cursor-el]');
  if (!cursor || !finePointer || reduced) return;
  const label = cursor.querySelector<HTMLElement>('.cursor__label');
  const xTo = gsap.quickTo(cursor, 'x', { duration: 0.35, ease: 'power3.out' });
  const yTo = gsap.quickTo(cursor, 'y', { duration: 0.35, ease: 'power3.out' });

  window.addEventListener(
    'pointermove',
    (e) => {
      if (e.pointerType === 'touch') return;
      xTo(e.clientX);
      yTo(e.clientY);
      cursor.classList.add('is-on');

      const t = e.target as HTMLElement | null;
      const labelled = t?.closest<HTMLElement>('[data-cursor]');
      const text = labelled?.dataset.cursor;
      const interactive = t?.closest('a, button, [role="button"], [role="tab"], input, label');
      cursor.classList.toggle('is-hidden', text === 'hide');
      cursor.classList.toggle('is-label', !!text && text !== 'hide');
      cursor.classList.toggle('is-link', !text && !!interactive);
      if (label && text && text !== 'hide' && label.textContent !== text) label.textContent = text;
    },
    { passive: true },
  );
  document.addEventListener('pointerleave', () => cursor.classList.remove('is-on'));
  window.addEventListener('pointerdown', () => cursor.classList.add('is-down'));
  window.addEventListener('pointerup', () => cursor.classList.remove('is-down'));
}

function initCounters() {
  const els = document.querySelectorAll<HTMLElement>('[data-count]');
  els.forEach((el) => {
    const target = Number(el.dataset.count || 0);
    const pad = Number(el.dataset.pad || 0);
    const fmt = (n: number) => String(Math.round(n)).padStart(pad, '0');
    if (reduced) {
      el.textContent = fmt(target);
      return;
    }
    const state = { v: 0 };
    el.textContent = fmt(0);
    gsap.to(state, {
      v: target,
      duration: 1.6,
      ease: 'power3.out',
      scrollTrigger: { trigger: el, start: 'top 88%', once: true },
      onUpdate: () => (el.textContent = fmt(state.v)),
    });
  });
}

const GLYPHS = '!<>-_\\/[]{}=+*^?#0123456789ABCDEF';

/** Scramble an element's text and settle back on the original. */
export function scramble(el: HTMLElement, duration = 0.6) {
  if (reduced) return;
  const original = el.dataset.scrambleText ?? el.textContent ?? '';
  el.dataset.scrambleText = original;
  const state = { p: 0 };
  gsap.killTweensOf(state);
  gsap.to(state, {
    p: 1,
    duration,
    ease: 'none',
    onUpdate: () => {
      const shown = Math.floor(original.length * state.p);
      let out = '';
      for (let i = 0; i < original.length; i++) {
        const ch = original[i];
        out += i < shown || /\s/.test(ch) ? ch : GLYPHS[(Math.random() * GLYPHS.length) | 0];
      }
      el.textContent = out;
    },
    onComplete: () => (el.textContent = original),
  });
}

function initScramble() {
  document.querySelectorAll<HTMLElement>('[data-scramble]').forEach((el) => {
    const host = el.closest<HTMLElement>('a, button') ?? el;
    host.addEventListener('pointerenter', () => scramble(el));
  });
}

function initMarquees() {
  document.querySelectorAll<HTMLElement>('[data-marquee]').forEach((wrap) => {
    const track = wrap.firstElementChild as HTMLElement | null;
    if (!track) return;
    const baseDir = Number(wrap.dataset.marquee || 1) < 0 ? -1 : 1;
    const speed = Number(wrap.dataset.speed || 70); // px per second

    // Clone the track's children until it comfortably overflows twice.
    const originals = Array.from(track.children) as HTMLElement[];
    const unit = track.scrollWidth;
    if (!unit) return;
    const copies = Math.max(2, Math.ceil((window.innerWidth * 2) / unit) + 1);
    for (let c = 1; c < copies; c++) {
      originals.forEach((child) => {
        const clone = child.cloneNode(true) as HTMLElement;
        clone.setAttribute('aria-hidden', 'true');
        track.appendChild(clone);
      });
    }
    if (reduced) return;

    let x = 0;
    let dir = baseDir;
    let boost = 0;
    const setX = gsap.quickSetter(track, 'x', 'px');
    const setSkew = gsap.quickSetter(track, 'skewX', 'deg');
    let active = true;
    new IntersectionObserver(([entry]) => (active = entry.isIntersecting)).observe(wrap);

    gsap.ticker.add((_t, deltaMs) => {
      if (!active) return;
      const v = lenis ? lenis.velocity : 0;
      if (Math.abs(v) > 0.5) dir = (v > 0 ? 1 : -1) * baseDir;
      boost += (Math.min(Math.abs(v) * 0.09, 6) - boost) * 0.1;
      x -= dir * speed * (1 + boost) * (deltaMs / 1000);
      x = gsap.utils.wrap(-unit, 0, x);
      setX(x);
      setSkew(gsap.utils.clamp(-10, 10, -v * 0.12 * baseDir));
    });
  });
}

/* -------------------------------------------------------------- preloader */

function runPreloader(): Promise<void> {
  const el = document.querySelector<HTMLElement>('[data-preloader]');
  if (!el) return Promise.resolve();

  const finish = () => {
    el.classList.add('is-done');
    root.classList.remove('is-loading');
  };
  const full = root.dataset.intro === 'full' && !reduced;
  const cols = el.querySelectorAll<HTMLElement>('.preloader__cols i');
  const ui = el.querySelector<HTMLElement>('.preloader__ui');
  const count = el.querySelector<HTMLElement>('[data-preloader-count]');
  const bar = el.querySelector<HTMLElement>('.preloader__bar');
  const lines = el.querySelectorAll<HTMLElement>('.preloader__log span');

  const fonts = Promise.race([
    document.fonts?.ready ?? Promise.resolve(),
    new Promise((res) => setTimeout(res, 2500)),
  ]);

  if (reduced) {
    return fonts.then(finish);
  }

  return new Promise<void>((resolve) => {
    const exit = () => {
      const tl = gsap.timeline({
        onComplete: finish,
      });
      tl.to(ui, { yPercent: -8, autoAlpha: 0, duration: 0.5, ease: 'power2.in' })
        .to(cols, { scaleY: 0, duration: 1.05, ease: 'inout', stagger: 0.07 }, '-=0.1')
        // Hand over while the curtain is still lifting so the page animates in under it.
        .add(() => resolve(), '-=0.95');
    };

    if (!full) {
      gsap.set(ui, { autoAlpha: 0 });
      fonts.then(() => gsap.delayedCall(0.15, exit));
      return;
    }

    try {
      sessionStorage.setItem('introSeen', '1');
    } catch {}

    const state = { v: 0 };
    const tl = gsap.timeline();
    tl.to(lines, { opacity: 1, duration: 0.01, stagger: 0.36 }, 0.1)
      .to(
        state,
        {
          v: 100,
          duration: 2.1,
          ease: 'power2.inOut',
          onUpdate: () => {
            if (count) count.textContent = String(Math.round(state.v)).padStart(3, '0');
          },
        },
        0,
      )
      .to(bar, { scaleX: 1, duration: 2.1, ease: 'power2.inOut' }, 0);

    Promise.all([fonts, tl.then()]).then(() => gsap.delayedCall(0.18, exit));
  });
}

/* ------------------------------------------------------------------- boot */

let booted = false;

/** Called once from the layout. Safe to call again (no-op). */
export function boot() {
  if (booted) return;
  booted = true;

  initLenis();
  lenis?.stop();
  initModeControls();
  initAnchors();
  initCursor();
  initAnnotations();

  const start = async () => {
    // Marquees measure their content, so they need final fonts.
    await runPreloader();
    initMarquees();
    initMagnetic();
    initScramble();
    initSplitReveals();
    initReveals();
    initScrubWords();
    initParallax();
    initCounters();

    isReady = true;
    readyQueue.splice(0).forEach((cb) => {
      try {
        cb();
      } catch (err) {
        console.error('[motion] onReady callback failed', err);
      }
    });

    // Pins change the page height, so order every trigger top to bottom, then measure.
    ScrollTrigger.sort();
    ScrollTrigger.refresh();
    lenis?.start();

    if (window.location.hash.length > 1) {
      const el = document.getElementById(decodeURIComponent(window.location.hash.slice(1)));
      if (el) scrollTo(el, { immediate: true });
    }
  };

  // Module scripts all run before DOMContentLoaded, so every component has
  // registered its onReady() work by the time this fires.
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, { once: true });
  else start();

  window.addEventListener('load', () => ScrollTrigger.refresh());
}
