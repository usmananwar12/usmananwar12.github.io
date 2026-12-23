import { AppId } from '../types/os';

/**
 * Where each app's Dock icon is on screen.
 * The Dock registers its icon elements here; window animations read them so a
 * window can launch from, and minimize into, its own icon.
 */
const icons = new Map<AppId, HTMLElement>();

/** Call from a ref callback on the element that wraps the app's icon artwork. */
export function registerDockIcon(id: AppId, el: HTMLElement | null) {
  if (el) icons.set(id, el);
  else icons.delete(id);
}

/** The icon's current rect in viewport coordinates, or null if the app has no Dock icon mounted. */
export function getDockIconRect(id: AppId): DOMRect | null {
  const el = icons.get(id);
  if (!el || !el.isConnected) return null;
  const rect = el.getBoundingClientRect();
  return rect.width > 0 ? rect : null;
}

/** Where to animate when an app has no icon in the Dock: bottom centre of the screen. */
export function fallbackDockRect(): DOMRect {
  return new DOMRect(window.innerWidth / 2 - 24, window.innerHeight - 64, 48, 48);
}
