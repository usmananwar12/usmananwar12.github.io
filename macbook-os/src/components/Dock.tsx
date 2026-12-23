import '../styles/dock.css';
import React, { lazy, memo, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { trashStore } from '../apps/finder/trashStore';
import { profile } from '../data/portfolio';
import { APPS, DOCK_APPS } from '../os/apps';
import { registerDockIcon } from '../os/dockRegistry';
import { prefersReducedMotion } from '../os/motion';
import { os, selectActiveAppId, useOS } from '../os/store';
import { AppId } from '../types/os';
import { AppIcon } from './AppIcons';
import { DockMenu, DockMenuAnchor } from './dock/DockMenu';
import { DockMagnifier } from './dock/magnifier';
import { MenuEntry } from './ui/Menu';

type DockEntry =
  | { kind: 'app'; id: AppId; name: string }
  | { kind: 'launchpad'; id: 'launchpad'; name: string }
  | { kind: 'link'; id: 'github' | 'linkedin'; name: string; href: string }
  | { kind: 'trash'; id: 'trash'; name: string };

const app = (id: AppId): DockEntry => ({ kind: 'app', id, name: APPS[id].name });

/** Left of the divider: Finder, Launchpad, then the rest of the pinned apps. */
const APP_ENTRIES: DockEntry[] = [
  app('finder'),
  { kind: 'launchpad', id: 'launchpad', name: 'Launchpad' },
  ...DOCK_APPS.filter((id) => id !== 'finder').map(app),
];

const LINK_ENTRIES: DockEntry[] = [
  { kind: 'link', id: 'github', name: 'GitHub', href: profile.links.github },
  { kind: 'link', id: 'linkedin', name: 'LinkedIn', href: profile.links.linkedin },
];

const TRASH_ENTRY: DockEntry = { kind: 'trash', id: 'trash', name: APPS.trash.name };

const TILE_COUNT = APP_ENTRIES.length + LINK_ENTRIES.length + 1;

function activate(entry: DockEntry) {
  if (entry.kind === 'launchpad') os.toggleOverlay('launchpad');
  else if (entry.kind === 'link') window.open(entry.href, '_blank', 'noopener,noreferrer');
  else os.openApp(entry.id);
}

/** Finder is the one app that is always running: it has no Quit and never launches. */
const alwaysRunning = (id: string) => id === 'finder';

function menuFor(entry: DockEntry, emptyTrash: () => void): MenuEntry[] {
  if (entry.kind === 'trash') {
    return [
      { label: 'Open', onSelect: () => os.openApp('trash') },
      { type: 'separator' },
      { label: 'Empty Trash', disabled: trashStore.get().items.length === 0, onSelect: emptyTrash },
    ];
  }
  if (entry.kind !== 'app') return [{ label: 'Open', onSelect: () => activate(entry) }];

  const { id } = entry;
  const win = os.get().windows[id];
  const open = () => os.openApp(id);
  const options: MenuEntry = {
    label: 'Options',
    submenu: [
      { label: 'Keep in Dock', checked: true },
      ...(id === 'finder' ? [] : [{ label: 'Show in Finder', onSelect: () => os.openApp('finder', `app:${id}`) }]),
    ],
  };
  const windowItem: MenuEntry = {
    label: win.title,
    checked: !win.isMinimized && selectActiveAppId(os.get()) === id,
    onSelect: open,
  };
  const hideOrShow: MenuEntry = win.isMinimized
    ? { label: 'Show', onSelect: open }
    : { label: 'Hide', onSelect: () => os.minimizeWindow(id) };

  if (id === 'finder') {
    return [
      ...(win.isOpen ? [windowItem, { type: 'separator' } as const] : []),
      { label: 'New Finder Window', onSelect: open },
      { type: 'separator' },
      options,
      { type: 'separator' },
      { label: 'Show All Windows', disabled: !win.isOpen, onSelect: open },
      win.isOpen ? hideOrShow : { label: 'Hide', disabled: true },
    ];
  }
  if (!win.isOpen) return [options, { type: 'separator' }, { label: 'Open', onSelect: open }];
  return [
    windowItem,
    { type: 'separator' },
    options,
    { type: 'separator' },
    { label: 'Show All Windows', onSelect: open },
    hideOrShow,
    { label: 'Quit', onSelect: () => os.closeWindow(id) },
  ];
}

// A thrown object under gravity: quadratic ease-out going up, quadratic ease-in coming down.
// These are the exact cubic-bezier forms of those parabolas, so no motion token fits.
const RISE = 'cubic-bezier(0.333, 0.667, 0.667, 1)';
const FALL = 'cubic-bezier(0.333, 0, 0.667, 0.333)';
const BOUNCE_HEIGHT = '-46%';
/** One hop, up and down. */
const HOP_MS = 620;
/** An app that never finishes launching stops bouncing eventually. */
const MAX_HOPS = 16;
const LAUNCH_POLL_MS = 80;

/** An app has launched once its window has something in it (each app is a lazily loaded chunk). */
function hasLaunched(id: AppId): boolean {
  if (!os.get().windows[id].isOpen) return true;
  const body = document.querySelector(`[data-app-id="${id}"] .win-body`);
  return !!body && body.childElementCount > 0;
}

/**
 * The launch bounce. The icon keeps hopping for as long as the app takes to launch and
 * always finishes the hop it is on, so it lands instead of freezing in the air.
 * Returns a function that lets it land early (the app was quit before it finished launching).
 */
function bounceUntilLaunched(el: HTMLElement, id: AppId): () => void {
  if (prefersReducedMotion()) return () => undefined;
  // A relaunch while the last bounce is still landing starts again from the ground.
  el.getAnimations().forEach((running) => running.cancel());
  const animation = el.animate(
    [
      { transform: 'translate3d(0,0,0)', easing: RISE },
      { transform: `translate3d(0,${BOUNCE_HEIGHT},0)`, easing: FALL },
      { transform: 'translate3d(0,0,0)' },
    ],
    { duration: HOP_MS, iterations: MAX_HOPS },
  );
  let poll = 0;
  const land = () => {
    window.clearInterval(poll);
    const hop = animation.effect?.getComputedTiming().currentIteration;
    if (typeof hop === 'number') animation.effect?.updateTiming({ iterations: hop + 1 });
  };
  poll = window.setInterval(() => {
    if (hasLaunched(id)) land();
  }, LAUNCH_POLL_MS);
  const stop = () => window.clearInterval(poll);
  animation.finished.then(stop, stop);
  return land;
}

/** Touch has no right-click: holding a finger on an icon opens its menu. */
const LONG_PRESS_MS = 480;
const LONG_PRESS_SLOP = 10;

interface DockTileProps {
  entry: DockEntry;
  /** The Dock is one tab stop; arrow keys move between tiles. */
  tabStop?: boolean;
  onMenu: (entry: DockEntry, tile: HTMLElement) => void;
}

const DockTile: React.FC<DockTileProps> = memo(({ entry, tabStop, onMenu }) => {
  const { kind, id } = entry;
  const isOpen = useOS((s) => kind === 'app' && s.windows[id as AppId].isOpen);
  const running = isOpen || (kind === 'app' && alwaysRunning(id));
  const bounceRef = useRef<HTMLSpanElement>(null);
  const wasOpen = useRef(isOpen);
  const press = useRef({ timer: 0, x: 0, y: 0, fired: false });

  // Bounce on every launch, whoever asked for it: the Dock, Spotlight, Launchpad or Finder.
  useEffect(() => {
    const launched = isOpen && !wasOpen.current;
    wasOpen.current = isOpen;
    if (!launched || alwaysRunning(id) || !bounceRef.current) return;
    return bounceUntilLaunched(bounceRef.current, id as AppId);
  }, [isOpen, id]);

  useEffect(() => () => window.clearTimeout(press.current.timer), []);

  const setArt = useCallback(
    (el: HTMLSpanElement | null) => {
      if (kind === 'app' || kind === 'trash') registerDockIcon(id as AppId, el);
    },
    [kind, id],
  );

  const openMenu = (from: HTMLElement) => {
    const tile = from.closest('.dock-slot')?.querySelector<HTMLElement>('.dock-tile');
    if (tile) onMenu(entry, tile);
  };

  const cancelPress = () => window.clearTimeout(press.current.timer);

  const shared = {
    className: 'dock-tile',
    'aria-label': entry.name,
    tabIndex: tabStop ? 0 : -1,
    draggable: false,
    onKeyDown: (e: React.KeyboardEvent<HTMLElement>) => {
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        openMenu(e.currentTarget);
      }
    },
    onPointerDown: (e: React.PointerEvent<HTMLElement>) => {
      press.current.fired = false;
      if (e.pointerType === 'mouse') return;
      const tile = e.currentTarget;
      press.current.x = e.clientX;
      press.current.y = e.clientY;
      cancelPress();
      press.current.timer = window.setTimeout(() => {
        press.current.fired = true;
        openMenu(tile);
      }, LONG_PRESS_MS);
    },
    onPointerMove: (e: React.PointerEvent<HTMLElement>) => {
      const { x, y } = press.current;
      if (Math.hypot(e.clientX - x, e.clientY - y) > LONG_PRESS_SLOP) cancelPress();
    },
    onPointerUp: cancelPress,
    onPointerCancel: cancelPress,
    onPointerLeave: cancelPress,
    onClick: (e: React.MouseEvent<HTMLElement>) => {
      // The finger that opened the menu is lifting: that is not a click on the icon.
      if (press.current.fired) {
        press.current.fired = false;
        e.preventDefault();
        return;
      }
      if (entry.kind !== 'link') activate(entry);
    },
  };

  const art = (
    <span className="dock-bounce" ref={bounceRef}>
      <span className="dock-art" ref={setArt}>
        <AppIcon id={id} size={100} />
      </span>
    </span>
  );

  return (
    <div
      className={`dock-slot ${kind === 'link' ? 'dock-slot-link' : ''}`}
      data-dock-slot
      data-dock-label={entry.name}
      onContextMenu={(e) => {
        e.preventDefault();
        // A long press on Android arrives as a contextmenu too; the timer may already have answered it.
        cancelPress();
        if (!press.current.fired) openMenu(e.currentTarget);
        if (e.nativeEvent instanceof PointerEvent && e.nativeEvent.pointerType !== 'mouse') press.current.fired = true;
      }}
    >
      {entry.kind === 'link' ? (
        <a {...shared} href={entry.href} target="_blank" rel="noopener noreferrer">
          {art}
        </a>
      ) : (
        <button {...shared} type="button">
          {art}
        </button>
      )}
      {kind === 'app' && <span className={`dock-dot ${running ? 'is-on' : ''}`} aria-hidden="true" />}
    </div>
  );
});

interface OpenMenu {
  anchor: DockMenuAnchor;
  items: MenuEntry[];
}

// The alert is Finder's: fetched the first time it is needed, with the rest of Finder's kit.
const Alert = lazy(() => import('../apps/finder/Alert').then((m) => ({ default: m.Alert })));

function emptyTrashNow() {
  if (trashStore.get().items.length === 0) return;
  trashStore.set({ items: [], emptied: true });
  os.playSound('trash');
}

export const Dock: React.FC = () => {
  const magnification = useOS((s) => s.dockMagnification);
  const onDesktop = useOS((s) => s.power === 'desktop');
  const rowRef = useRef<HTMLDivElement>(null);
  const shelfRef = useRef<HTMLDivElement>(null);
  const labelRef = useRef<HTMLDivElement>(null);
  const magnifier = useRef<DockMagnifier | null>(null);
  const [menu, setMenu] = useState<OpenMenu | null>(null);
  const [confirmEmpty, setConfirmEmpty] = useState(false);
  // The focus ring belongs to the keyboard: it shows only while focus arrived by Tab or the arrow keys.
  const [keyboard, setKeyboard] = useState(false);

  useEffect(() => {
    if (!rowRef.current || !shelfRef.current || !labelRef.current) return;
    const instance = new DockMagnifier(rowRef.current, shelfRef.current, labelRef.current);
    magnifier.current = instance;
    return () => {
      instance.destroy();
      magnifier.current = null;
    };
  }, []);

  useEffect(() => {
    magnifier.current?.setEnabled(magnification);
  }, [magnification]);

  // While a menu hangs off an icon the Dock holds its pose, as the real one does.
  useEffect(() => {
    magnifier.current?.setFrozen(menu !== null);
  }, [menu]);

  const askEmptyTrash = useCallback(() => setConfirmEmpty(true), []);

  // Locking the screen or sleeping puts away whatever the Dock had up: a Return typed at the
  // lock screen must never answer an alert left open behind it.
  useEffect(() => {
    if (onDesktop) return;
    setMenu(null);
    setConfirmEmpty(false);
  }, [onDesktop]);

  const openMenu = useCallback(
    (entry: DockEntry, tile: HTMLElement) => {
      let anchor = magnifier.current?.settledPose(tile);
      if (!anchor) {
        // Phones: the Dock never swells (and may be scrolled), so the icon is where it is drawn.
        const rect = (tile.querySelector('.dock-art') ?? tile).getBoundingClientRect();
        anchor = { centreX: rect.left + rect.width / 2, top: rect.top };
      }
      setMenu({ anchor, items: menuFor(entry, askEmptyTrash) });
    },
    [askEmptyTrash],
  );

  const closeMenu = useCallback(() => setMenu(null), []);

  const onKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (!step && e.key !== 'Home' && e.key !== 'End') return;
    const tiles = Array.from(e.currentTarget.querySelectorAll<HTMLElement>('.dock-tile')).filter(
      (tile) => tile.offsetParent !== null,
    );
    const current = tiles.indexOf(document.activeElement as HTMLElement);
    if (current === -1) return;
    e.preventDefault();
    const next = e.key === 'Home' ? 0 : e.key === 'End' ? tiles.length - 1 : current + step;
    tiles[Math.max(0, Math.min(tiles.length - 1, next))].focus();
  };

  const onFocus = (e: React.FocusEvent<HTMLDivElement>) => {
    const tile = (e.target as HTMLElement).closest<HTMLElement>('.dock-tile');
    // Decided once, as focus arrives: a key pressed after a click must not light the ring up later.
    const byKeyboard = !!tile?.matches(':focus-visible');
    setKeyboard(byKeyboard);
    magnifier.current?.setFocused(byKeyboard ? tile : null);
  };

  const onBlur = () => {
    setKeyboard(false);
    magnifier.current?.setFocused(null);
  };

  const rowStyle = useMemo(() => ({ '--dock-count': TILE_COUNT }) as React.CSSProperties, []);

  return (
    <nav className="dock" aria-label="Dock">
      <div
        ref={rowRef}
        className={`dock-row ${keyboard ? 'is-keyboard' : ''}`}
        role="toolbar"
        aria-orientation="horizontal"
        style={rowStyle}
        onKeyDown={onKeyDown}
        onFocus={onFocus}
        onBlur={onBlur}
        onPointerDown={onBlur}
        // Clicking the Dock never takes keyboard focus, as on a Mac: it stays in the app being used,
        // and nothing hands it back to an icon (with a ring) when a menu or an alert closes.
        onMouseDown={(e) => e.preventDefault()}
        onContextMenu={(e) => e.preventDefault()}
      >
        <div ref={shelfRef} className="dock-shelf" aria-hidden="true" />
        <div className="dock-scroller">
          {APP_ENTRIES.map((entry, index) => (
            <DockTile key={entry.id} entry={entry} tabStop={index === 0} onMenu={openMenu} />
          ))}
          <div className="dock-slot dock-divider" data-dock-slot aria-hidden="true" />
          {LINK_ENTRIES.map((entry) => (
            <DockTile key={entry.id} entry={entry} onMenu={openMenu} />
          ))}
          <DockTile entry={TRASH_ENTRY} onMenu={openMenu} />
        </div>
      </div>
      <div ref={labelRef} className="dock-label" aria-hidden="true" />
      {menu && <DockMenu anchor={menu.anchor} items={menu.items} onClose={closeMenu} />}
      {confirmEmpty &&
        // The alert belongs to the screen, not to the Dock: it sits with the other modal layers.
        createPortal(
          <div className="dock-alert fk" onContextMenu={(e) => e.preventDefault()}>
            <Suspense fallback={null}>
              <Alert
                icon={<AppIcon id="finder" size={64} />}
                title="Are you sure you want to permanently erase the items in the Trash?"
                message="You can’t undo this action."
                confirmLabel="Empty Trash"
                cancelLabel="Cancel"
                destructive
                onConfirm={() => {
                  emptyTrashNow();
                  setConfirmEmpty(false);
                }}
                onCancel={() => setConfirmEmpty(false)}
              />
            </Suspense>
          </div>,
          document.body,
        )}
    </nav>
  );
};
