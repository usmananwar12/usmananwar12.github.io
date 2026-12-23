import { RefObject, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { prefersReducedMotion, SPRING } from '../../os/motion';
import { os } from '../../os/store';

/**
 * Keep a layer mounted while its exit animation plays.
 * `mounted` stays true for `exitMs` after `open` goes false; `closing` is true in that window.
 */
export function usePresence(open: boolean, exitMs: number) {
  const [mounted, setMounted] = useState(open);
  if (open && !mounted) setMounted(true);

  useEffect(() => {
    if (open) return;
    const timer = window.setTimeout(() => setMounted(false), prefersReducedMotion() ? 0 : exitMs);
    return () => window.clearTimeout(timer);
  }, [open, exitMs]);

  return { mounted, closing: mounted && !open };
}

/**
 * The close rules both panels share: Escape, or a press anywhere that is not part of the
 * panel. Presses on a menu bar toggle are left alone, because that button closes the panel
 * itself (closing here first would make its toggle open the panel again).
 */
export function usePanelDismiss(active: boolean, isInside: (target: Element) => boolean) {
  const isInsideRef = useRef(isInside);
  isInsideRef.current = isInside;

  useEffect(() => {
    if (!active) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') os.setPanel(null);
    };
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target;
      if (!(target instanceof Element)) return;
      if (target.closest('[data-panel-toggle]') || isInsideRef.current(target)) return;
      os.setPanel(null);
    };
    window.addEventListener('keydown', onKeyDown);
    document.addEventListener('pointerdown', onPointerDown, true);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('pointerdown', onPointerDown, true);
    };
  }, [active]);
}

/** Re-render on an interval, returning the current time. Used for "2m ago" labels. */
export function useNow(intervalMs: number): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), intervalMs);
    return () => window.clearInterval(timer);
  }, [intervalMs]);
  return now;
}

function layoutTop(el: HTMLElement, root: HTMLElement): number {
  // offsetTop ignores transforms, so an element caught mid-animation still reports where
  // layout put it, not where it is currently drawn.
  let top = 0;
  let node: HTMLElement | null = el;
  while (node && node !== root) {
    top += node.offsetTop;
    node = node.offsetParent as HTMLElement | null;
  }
  return top;
}

/**
 * Layout animation for a vertical list. Every descendant carrying `data-flip` glides from
 * where it was to where layout now puts it, so a card that appears, expands or is cleared
 * makes its neighbours move like physical objects instead of jumping.
 * Animations are additive: a second change mid-flight bends the motion rather than restarting it.
 */
export function useFlip(rootRef: RefObject<HTMLElement | null>) {
  const positions = useRef(new Map<string, number>());

  useLayoutEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const previous = positions.current;
    const next = new Map<string, number>();
    const reduced = prefersReducedMotion();

    root.querySelectorAll<HTMLElement>('[data-flip]').forEach((el) => {
      const key = el.dataset.flip as string;
      const top = layoutTop(el, root);
      next.set(key, top);
      const before = previous.get(key);
      if (before === undefined || reduced) return;
      const delta = before - top;
      if (Math.abs(delta) < 0.5) return;
      el.animate([{ transform: `translateY(${delta}px)` }, { transform: 'translateY(0)' }], {
        duration: SPRING.smooth.duration,
        easing: SPRING.smooth.easing,
        composite: 'add',
      });
    });

    positions.current = next;
  }); // after every commit: measuring a dozen offsetTops is cheaper than tracking what changed
}
