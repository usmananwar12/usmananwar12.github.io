/**
 * Layout changes in Safari (the sidebar opening, a tab arriving, the tab bar
 * appearing) are applied at once and then played back with transforms: each
 * marked element starts where it used to be and settles where it now is.
 * Nothing animates width, height or margins.
 */
import { animate } from '../../os/motion';

export interface FlipSnapshot {
  rects: Map<Element, DOMRect>;
  mainLeft: number;
  chromeHeight: number;
}

export interface FlipTiming {
  duration: number;
  easing: string;
}

const MARKED = '[data-saf-flip]';

const parts = (root: HTMLElement) => ({
  main: root.querySelector<HTMLElement>('.saf-main'),
  chrome: root.querySelector<HTMLElement>('.saf-chrome'),
});

export function captureFlip(root: HTMLElement): FlipSnapshot {
  const { main, chrome } = parts(root);
  const rects = new Map<Element, DOMRect>();
  root.querySelectorAll(MARKED).forEach((el) => rects.set(el, el.getBoundingClientRect()));
  return {
    rects,
    mainLeft: main?.getBoundingClientRect().left ?? 0,
    chromeHeight: chrome?.offsetHeight ?? 0,
  };
}

export function playFlip(root: HTMLElement, before: FlipSnapshot, timing: FlipTiming) {
  const { main, chrome } = parts(root);
  const options: KeyframeAnimationOptions = { ...timing, fill: 'none' };

  // Measure everything first: once an animation starts, rects report its first frame.
  const shift = (main?.getBoundingClientRect().left ?? 0) - before.mainLeft;
  const grown = (chrome?.offsetHeight ?? 0) - before.chromeHeight;
  const marked = Array.from(root.querySelectorAll<HTMLElement>(MARKED)).map((el) => ({
    el,
    was: before.rects.get(el),
    now: el.getBoundingClientRect(),
  }));

  // The main pane slides as one piece when the sidebar takes or gives back its column.
  if (main && Math.abs(shift) > 0.5) {
    // While it slides, pages may draw past their right edge (see safari.css).
    root.toggleAttribute('data-sliding', true);
    void animate(main, [{ transform: `translateX(${-shift}px)` }, { transform: 'translateX(0)' }], options).then(() => {
      if (!main.getAnimations().length) root.removeAttribute('data-sliding');
    });
  }

  // The toolbar's lower edge comes down with the tab bar instead of jumping.
  if (chrome && grown > 0.5) {
    animate(chrome, [{ clipPath: `inset(0 0 ${grown}px 0)` }, { clipPath: 'inset(0 0 0 0)' }], options);
  }

  for (const { el, was, now } of marked) {
    if (!was) {
      if (el.dataset.safFlip === 'tab') {
        animate(el, [{ opacity: 0, transform: 'scale(0.94)' }, { opacity: 1, transform: 'scale(1)' }], options);
      }
      continue;
    }
    if (!now.width && !now.height) continue;
    // The pane's own slide is added back in, so each element starts exactly where it was.
    // Edge-to-edge elements ("y") only ever move vertically: they ride along with the pane.
    const dx = el.dataset.safFlip === 'y' ? 0 : was.left + was.width / 2 - (now.left + now.width / 2) + shift;
    const dy = was.top - now.top;
    if (Math.abs(dx) < 0.5 && Math.abs(dy) < 0.5) continue;
    // A tab that grew is unveiled from its old width, so its longer title never crosses a neighbour.
    const veil = el.dataset.safFlip === 'tab' ? Math.max(0, (now.width - was.width) / 2) : 0;
    animate(
      el,
      veil
        ? [
            { transform: `translate(${dx}px, ${dy}px)`, clipPath: `inset(0 ${veil}px)` },
            { transform: 'translate(0, 0)', clipPath: 'inset(0 0px)' },
          ]
        : [{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'translate(0, 0)' }],
      options,
    );
  }
}
