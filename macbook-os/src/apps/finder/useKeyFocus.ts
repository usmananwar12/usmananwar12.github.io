import { RefObject, useEffect } from 'react';

/**
 * Gives an app's main view the keyboard when its window becomes frontmost, the
 * way a Mac window's first responder gets it back. Without this a window
 * brought forward from the Dock or the app switcher ignores its own shortcuts
 * until something inside it is clicked.
 *
 * Focus that is already inside the window (a search field the visitor just
 * clicked, an open sheet) is left alone.
 */
export function useKeyFocus(isActive: boolean, target: RefObject<HTMLElement | null>) {
  useEffect(() => {
    if (!isActive) return;
    const el = target.current;
    if (!el) return;
    const win = el.closest('.mac-window');
    if (win?.contains(document.activeElement)) return;
    el.focus({ preventScroll: true });
  }, [isActive, target]);
}
