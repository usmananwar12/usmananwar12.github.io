import { useEffect, useState } from 'react';
import { prefersReducedMotion } from '../../os/motion';

export interface Presence {
  /** Render the layer at all? True while open and while its exit animation plays. */
  mounted: boolean;
  /** The layer is on its way out: play the exit animation and ignore the pointer. */
  closing: boolean;
  /** Increments on every open. Use it as a React key so each open starts from a clean slate. */
  generation: number;
}

/** Keeps a layer mounted for `exitMs` after it closes, so it can animate out. */
export function usePresence(isOpen: boolean, exitMs: number): Presence {
  const [wasOpen, setWasOpen] = useState(isOpen);
  const [closing, setClosing] = useState(false);
  const [generation, setGeneration] = useState(0);

  // Derived during render, so there is never a frame where the layer unmounts before it can exit.
  if (isOpen !== wasOpen) {
    setWasOpen(isOpen);
    setClosing(!isOpen && !prefersReducedMotion());
    if (isOpen) setGeneration((g) => g + 1);
  }

  useEffect(() => {
    if (!closing) return;
    const timer = window.setTimeout(() => setClosing(false), exitMs);
    return () => window.clearTimeout(timer);
  }, [closing, exitMs]);

  return { mounted: isOpen || closing, closing, generation };
}
