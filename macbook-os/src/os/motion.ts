/**
 * Motion for the whole OS. Everything that moves uses these curves, so the
 * system feels like one hand animated it.
 *
 * In CSS, use the matching custom properties from tokens.css:
 *   transition: transform var(--spring-snappy-duration) var(--spring-snappy);
 * In JS (Web Animations API), use SPRING:
 *   el.animate(keyframes, { duration: SPRING.snappy.duration, easing: SPRING.snappy.easing });
 */

export interface SpringSpec {
  /** Perceptual duration in seconds (SwiftUI's `duration`). The curve settles a little after it. */
  duration: number;
  /** 0 = no overshoot, 0.3 = lively. Keep below 0.5. */
  bounce: number;
}

export interface SpringCurve {
  /** A CSS `linear()` easing that traces the spring. */
  easing: string;
  /** Time in ms for the spring to settle. Use this as the animation duration. */
  duration: number;
}

/** Sample a damped spring into a CSS `linear()` easing. */
export function springCurve({ duration, bounce }: SpringSpec, samples = 28): SpringCurve {
  const zeta = 1 - bounce;
  const w0 = (2 * Math.PI) / duration;
  const settle = Math.log(1000) / (zeta * w0);
  const position = (t: number) => {
    if (zeta >= 1) return 1 - Math.exp(-w0 * t) * (1 + w0 * t);
    const wd = w0 * Math.sqrt(1 - zeta * zeta);
    return 1 - Math.exp(-zeta * w0 * t) * (Math.cos(wd * t) + ((zeta * w0) / wd) * Math.sin(wd * t));
  };
  const points: number[] = [];
  for (let i = 0; i <= samples; i++) {
    points.push(i === samples ? 1 : Number(position((i / samples) * settle).toFixed(4)));
  }
  return { easing: `linear(${points.join(', ')})`, duration: Math.round(settle * 1000) };
}

export const SPRING = {
  /** No overshoot. Windows zooming, panels sliding, anything large. */
  smooth: springCurve({ duration: 0.42, bounce: 0 }),
  /** A hint of overshoot. Buttons, toggles, popovers, small surfaces. */
  snappy: springCurve({ duration: 0.36, bounce: 0.15 }),
  /** Visible overshoot. Launch, drop, playful confirmations. Use sparingly. */
  bouncy: springCurve({ duration: 0.46, bounce: 0.3 }),
  /** Slow and soft. Full-screen transitions such as Launchpad and Mission Control. */
  gentle: springCurve({ duration: 0.6, bounce: 0 }),
} as const;

export const EASE = {
  /** Things entering or responding to the pointer. */
  out: 'cubic-bezier(0.16, 1, 0.3, 1)',
  /** Things leaving. Exits are always faster than entrances. */
  in: 'cubic-bezier(0.4, 0, 1, 1)',
  /** Things moving from one place to another on screen. */
  inOut: 'cubic-bezier(0.65, 0, 0.35, 1)',
  /** Apple's default UIKit curve. Fades and colour changes. */
  standard: 'cubic-bezier(0.25, 0.1, 0.25, 1)',
} as const;

export const DURATION = {
  /** Hover and press feedback. */
  instant: 90,
  /** Fades, small state changes, menu dismissal. */
  fast: 160,
  /** Popovers and panels. */
  base: 240,
  /** Window open, close and zoom. */
  window: 320,
  /** Minimize to the Dock and restore from it. */
  genie: 460,
  /** Launchpad, Mission Control, lock and unlock. */
  scene: 520,
} as const;

/** True when the visitor asked the system for less motion. Cross-fade instead of moving. */
export function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * Run a Web Animations API animation and resolve when it ends (or is cancelled).
 * With reduced motion the animation is skipped and the promise resolves at once.
 */
export function animate(
  el: Element,
  keyframes: Keyframe[] | PropertyIndexedKeyframes,
  options: KeyframeAnimationOptions,
): Promise<void> {
  if (prefersReducedMotion()) return Promise.resolve();
  const animation = el.animate(keyframes, options);
  return animation.finished.then(
    () => undefined,
    () => undefined,
  );
}
