import '../../styles/desktop.css';
import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { animate, DURATION, EASE, SPRING } from '../../os/motion';
import { os, useActiveAppId, useOS } from '../../os/store';
import { Menu, MenuEntry } from '../ui/Menu';
import { Cell, desktop, DESKTOP_ITEMS, DesktopItem, SortBy, useDesktop } from './desktopStore';
import { blockedCells, CELL_H, CELL_W, cellKey, cellOffset, clampCell, gridSize, GridSize, nearestFree, packCells, resolveCells } from './grid';
import { IconArt } from './IconArt';
import { IS_APPLE } from './platform';

const ITEM_IDS = DESKTOP_ITEMS.map((item) => item.id);
const ITEM_BY_ID = new Map(DESKTOP_ITEMS.map((item) => [item.id, item]));
/** Pointer travel, in px, before a press becomes a drag. */
const DRAG_SLOP = 4;
/** Clear space kept between a widget and the nearest icon cell. */
const WIDGET_GUTTER = 10;
const TYPE_SELECT_RESET_MS = 900;
/** A finger held still this long asks for the context menu, as a right-click would. */
const LONG_PRESS_MS = 480;
/** After a long press, the tap that the lifting finger produces is not a tap. */
const LONG_PRESS_CLICK_GUARD_MS = 700;

// ⌘ toggles on a Mac, where Control-click is a secondary click; Ctrl toggles everywhere else.
const isToggleClick = (e: { metaKey: boolean; ctrlKey: boolean }) => (IS_APPLE ? e.metaKey : e.ctrlKey || e.metaKey);

interface GridState {
  size: GridSize;
  blocked: string[];
}

interface MenuState {
  x: number;
  y: number;
  target: 'desktop' | 'icons';
}

interface IconProps {
  item: DesktopItem;
  cell: Cell;
  selected: boolean;
  tabbable: boolean;
  register: (id: string, el: HTMLButtonElement | null) => void;
  onPress: (e: React.PointerEvent, id: string) => void;
  onActivate: (e: React.MouseEvent, id: string) => void;
  onKeyboardFocus: (id: string) => void;
}

const DesktopIcon: React.FC<IconProps> = React.memo(
  ({ item, cell, selected, tabbable, register, onPress, onActivate, onKeyboardFocus }) => {
    const ref = useCallback((el: HTMLButtonElement | null) => register(item.id, el), [register, item.id]);
    return (
      <button
        ref={ref}
        type="button"
        role="option"
        aria-selected={selected}
        aria-label={item.label}
        data-desktop-icon={item.id}
        className={`desktop-icon ${selected ? 'is-selected' : ''}`}
        style={cellOffset(cell)}
        tabIndex={tabbable ? 0 : -1}
        onPointerDown={(e) => onPress(e, item.id)}
        onClick={(e) => onActivate(e, item.id)}
        onFocus={(e) => {
          if (e.currentTarget.matches(':focus-visible')) onKeyboardFocus(item.id);
        }}
      >
        <span className="desktop-icon-art">
          <IconArt item={item} />
        </span>
        <span className="desktop-icon-label">
          <span className="desktop-icon-name">{item.label}</span>
        </span>
      </button>
    );
  },
);

const intersects = (a: DOMRect, x1: number, y1: number, x2: number, y2: number) =>
  a.left < x2 && a.right > x1 && a.top < y2 && a.bottom > y1;

/**
 * The desktop itself: the layer under every window that owns the icons, their
 * selection, the rubber band and the desktop's context menu. Widgets are passed
 * in as children so they share its focus state and its coordinate space.
 */
export const DesktopSurface: React.FC<{ children?: React.ReactNode }> = ({ children }) => {
  const surfaceRef = useRef<HTMLDivElement>(null);
  const iconsRef = useRef<HTMLDivElement>(null);
  const bandRef = useRef<HTMLDivElement>(null);
  const ghostsRef = useRef<HTMLDivElement>(null);
  const iconEls = useRef(new Map<string, HTMLButtonElement>());
  const suppressClick = useRef(false);
  const suppressClickUntil = useRef(0);
  const quietFocus = useRef(false);
  const lastPointerType = useRef('mouse');
  const typed = useRef({ text: '', at: 0 });

  const cells = useDesktop((s) => s.cells);
  const selected = useDesktop((s) => s.selected);
  const sortBy = useDesktop((s) => s.sortBy);
  const theme = useOS((s) => s.theme);
  const activeAppId = useActiveAppId();

  const [grid, setGrid] = useState<GridState>(() => ({
    size: gridSize(window.innerWidth, window.innerHeight),
    blocked: [],
  }));
  const [menu, setMenu] = useState<MenuState | null>(null);

  const blocked = useMemo(() => new Set(grid.blocked), [grid.blocked]);
  const resolved = useMemo(() => resolveCells(ITEM_IDS, cells, grid.size, blocked), [cells, grid.size, blocked]);

  // Handlers below are created once; they read the latest layout through this ref.
  const live = useRef({ resolved, size: grid.size, blocked });
  live.current = { resolved, size: grid.size, blocked };

  /**
   * Move keyboard focus to an icon without the focus itself selecting it. Tabbing onto an icon
   * selects it; a press or an arrow key has already decided the selection, and a held ⌘ or Shift
   * makes the browser treat that focus as keyboard focus too.
   */
  const focusQuietly = useCallback((el: HTMLElement) => {
    quietFocus.current = true;
    el.focus({ preventScroll: true });
    quietFocus.current = false;
  }, []);

  const register = useCallback((id: string, el: HTMLButtonElement | null) => {
    if (el) iconEls.current.set(id, el);
    else iconEls.current.delete(id);
  }, []);

  /* ── Grid: follows the desktop's size and flows around the widgets ─────── */
  useLayoutEffect(() => {
    const surface = surfaceRef.current;
    if (!surface) return;
    const measure = () => {
      // Layout sizes, not client rects: the shell is scaled while it sits behind the lock screen.
      const width = surface.clientWidth;
      const size = gridSize(width, surface.clientHeight);
      const boxes = Array.from(surface.querySelectorAll<HTMLElement>('.dw-tile'))
        .filter((tile) => tile.offsetWidth > 0)
        .map((tile) => {
          let left = tile.offsetLeft;
          let top = tile.offsetTop;
          for (let p = tile.offsetParent as HTMLElement | null; p && p !== surface; p = p.offsetParent as HTMLElement | null) {
            left += p.offsetLeft;
            top += p.offsetTop;
          }
          return {
            left: left - WIDGET_GUTTER,
            top: top - WIDGET_GUTTER,
            right: left + tile.offsetWidth + WIDGET_GUTTER,
            bottom: top + tile.offsetHeight + WIDGET_GUTTER,
          };
        });
      const nextBlocked = blockedCells(boxes, width, size);
      setGrid((prev) =>
        prev.size.cols === size.cols && prev.size.rows === size.rows && prev.blocked.join() === nextBlocked.join()
          ? prev
          : { size, blocked: nextBlocked },
      );
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(surface);
    return () => observer.disconnect();
  }, []);

  /* ── Focus: a press anywhere on the desktop makes it frontmost (no window is active, the menu
        bar reads Finder). The store hands focus back when a window is pressed or comes forward. ── */
  const onPointerDownCapture = (e: React.PointerEvent) => {
    // A click that lands while the lock screen is still fading out was meant for the lock screen.
    if (document.querySelector('.lock-screen')) return;
    // React events bubble through portals: a press in the desktop's own menu is not a press on the desktop.
    if (surfaceRef.current?.contains(e.target as Node)) os.setDesktopFocused(true);
  };

  /* ── FLIP: move icons to wherever `mutate` puts them, on a spring ──────── */
  const flip = useCallback((mutate: () => void) => {
    const first = new Map<string, DOMRect>();
    iconEls.current.forEach((el, id) => {
      first.set(id, el.getBoundingClientRect());
      el.getAnimations().forEach((a) => a.cancel());
    });
    flushSync(mutate);
    iconEls.current.forEach((el, id) => {
      const from = first.get(id);
      if (!from) return;
      const to = el.getBoundingClientRect();
      const dx = from.left - to.left;
      const dy = from.top - to.top;
      if (Math.abs(dx) < 0.5 && Math.abs(dy) < 0.5) return;
      void animate(el, [{ translate: `${dx}px ${dy}px` }, { translate: '0px 0px' }], {
        duration: SPRING.snappy.duration,
        easing: SPRING.snappy.easing,
      });
    });
  }, []);

  const arrange = useCallback(
    (order: string[], nextSort: SortBy) => {
      const { size, blocked: blockedNow } = live.current;
      flip(() => desktop.setCells(packCells(order, size, blockedNow), nextSort));
    },
    [flip],
  );

  const sortIcons = useCallback(
    (by: 'name' | 'kind') => {
      const byName = (a: DesktopItem, b: DesktopItem) => a.label.localeCompare(b.label, undefined, { sensitivity: 'base' });
      const order = [...DESKTOP_ITEMS].sort((a, b) => (by === 'kind' ? a.kindName.localeCompare(b.kindName) || byName(a, b) : byName(a, b)));
      arrange(order.map((item) => item.id), by);
    },
    [arrange],
  );

  /** Clean Up: close every gap, keeping the icons in the order they are in now. */
  const cleanUp = useCallback(() => {
    const { resolved: now } = live.current;
    const order = [...ITEM_IDS].sort((a, b) => now[a].col - now[b].col || now[a].row - now[b].row);
    arrange(order, 'none');
  }, [arrange]);

  /* ── Opening: a ghost of the icon zooms toward the viewer and fades ────── */
  const openItems = useCallback((ids: string[]) => {
    const host = ghostsRef.current;
    ids.forEach((id) => {
      const item = ITEM_BY_ID.get(id);
      if (!item) return;
      const art = iconEls.current.get(id)?.querySelector<HTMLElement>('.desktop-icon-art');
      if (art && host) {
        const from = art.getBoundingClientRect();
        const origin = host.getBoundingClientRect();
        const ghost = art.cloneNode(true) as HTMLElement;
        ghost.classList.add('desktop-icon-ghost');
        ghost.style.left = `${from.left - origin.left}px`;
        ghost.style.top = `${from.top - origin.top}px`;
        host.appendChild(ghost);
        // Not EASE.out: that curve is nearly finished after a few frames, and the ghost would never be seen.
        void animate(
          ghost,
          [
            { transform: 'scale(1)', opacity: 0.8 },
            { transform: 'scale(2.6)', opacity: 0 },
          ],
          { duration: DURATION.window, easing: EASE.standard, fill: 'forwards' },
        ).then(() => ghost.remove());
      }
      os.openApp(item.app, item.payload);
    });
  }, []);

  /* ── Dragging icons ────────────────────────────────────────────────────── */
  const dropIcons = useCallback(
    (grabbed: string, ids: string[], dx: number, dy: number) => {
      const { resolved: now, size, blocked: blockedNow } = live.current;
      const taken = new Set(blockedNow);
      ITEM_IDS.forEach((id) => {
        if (!ids.includes(id)) taken.add(cellKey(now[id]));
      });
      const next = { ...now };
      // The icon under the pointer claims its cell first; the rest of the group settles around it.
      [grabbed, ...ids.filter((id) => id !== grabbed)].forEach((id) => {
        const want = clampCell(
          { col: Math.round(now[id].col - dx / CELL_W), row: Math.round(now[id].row + dy / CELL_H) },
          size,
        );
        const cell = nearestFree(want, size, taken);
        taken.add(cellKey(cell));
        next[id] = cell;
      });
      // The drag image is gone: each icon picks up where its image was let go, then springs into its cell.
      ids.forEach((id) => {
        const node = iconEls.current.get(id);
        if (node) node.style.translate = `${dx}px ${dy}px`;
      });
      flip(() => {
        ids.forEach((id) => iconEls.current.get(id)?.style.removeProperty('translate'));
        desktop.setCells(next, 'none');
      });
    },
    [flip],
  );

  /** A long press on a touch screen stands in for the right-click. Returns a function that cancels it. */
  const armLongPress = useCallback((e: React.PointerEvent, open: () => void) => {
    if (e.pointerType !== 'touch') return () => undefined;
    const timer = window.setTimeout(() => {
      suppressClickUntil.current = performance.now() + LONG_PRESS_CLICK_GUARD_MS;
      open();
    }, LONG_PRESS_MS);
    return () => window.clearTimeout(timer);
  }, []);

  const onIconPress = useCallback(
    (e: React.PointerEvent, id: string) => {
      lastPointerType.current = e.pointerType;
      if (e.button !== 0) return;
      const el = iconEls.current.get(id);
      const surface = surfaceRef.current;
      if (!el || !surface) return;
      focusQuietly(el);

      const before = desktop.get().selected;
      const wasSelected = before.includes(id);
      const toggle = isToggleClick(e);
      // A plain press on one icon of a group may start a group drag: only collapse to it on release.
      let collapseOnRelease = false;
      if (toggle || e.shiftKey) {
        if (!wasSelected) desktop.select([...before, id]);
        else if (toggle) {
          desktop.select(before.filter((other) => other !== id));
          return;
        }
      } else if (wasSelected) {
        collapseOnRelease = before.length > 1;
      } else {
        desktop.select([id]);
      }
      // Control-click on a Mac is a secondary click: the context menu follows, never a drag.
      if (IS_APPLE && e.ctrlKey) return;

      const pointerId = e.pointerId;
      const startX = e.clientX;
      const startY = e.clientY;
      let ids: string[] = [];
      let dragging = false;
      let held = false;
      let raf = 0;
      let dx = 0;
      let dy = 0;
      let limit = { minX: 0, maxX: 0, minY: 0, maxY: 0 };
      /** What follows the pointer: a translucent image of the dragged icons. The icons themselves stay put, as in Finder. */
      let image: HTMLDivElement | null = null;

      const cancelLongPress = armLongPress(e, () => {
        held = true;
        setMenu({ x: startX, y: startY, target: 'icons' });
      });

      const apply = () => {
        raf = 0;
        if (image) image.style.translate = `${dx}px ${dy}px`;
      };

      const onMove = (ev: PointerEvent) => {
        if (ev.pointerId !== pointerId || held) return;
        const rawX = ev.clientX - startX;
        const rawY = ev.clientY - startY;
        if (!dragging) {
          if (Math.hypot(rawX, rawY) < DRAG_SLOP) return;
          cancelLongPress();
          dragging = true;
          ids = desktop.get().selected.slice();
          // The group may travel until its outermost icon meets an edge of the desktop.
          const bounds = surface.getBoundingClientRect();
          limit = { minX: -Infinity, maxX: Infinity, minY: -Infinity, maxY: Infinity };
          image = document.createElement('div');
          image.className = 'desktop-drag-image';
          image.inert = true;
          ids.forEach((dragged) => {
            const node = iconEls.current.get(dragged);
            if (!node) return;
            const rect = node.getBoundingClientRect();
            limit.minX = Math.max(limit.minX, bounds.left - rect.left);
            limit.maxX = Math.min(limit.maxX, bounds.right - rect.right);
            limit.minY = Math.max(limit.minY, bounds.top - rect.top);
            limit.maxY = Math.min(limit.maxY, bounds.bottom - rect.bottom);
            const copy = node.cloneNode(true) as HTMLElement;
            copy.classList.remove('is-selected');
            copy.removeAttribute('data-desktop-icon');
            image?.appendChild(copy);
          });
          ghostsRef.current?.appendChild(image);
        }
        dx = Math.max(limit.minX, Math.min(limit.maxX, rawX));
        dy = Math.max(limit.minY, Math.min(limit.maxY, rawY));
        if (!raf) raf = requestAnimationFrame(apply);
      };

      const finish = (ev: PointerEvent) => {
        if (ev.pointerId !== pointerId) return;
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', finish);
        window.removeEventListener('pointercancel', finish);
        cancelLongPress();
        if (!dragging) {
          if (collapseOnRelease && !held) desktop.select([id]);
          return;
        }
        cancelAnimationFrame(raf);
        image?.remove();
        // The click that ends a drag must not count toward a double-click.
        suppressClick.current = true;
        window.setTimeout(() => (suppressClick.current = false), 0);
        // A cancelled drag leaves everything where it was.
        if (ev.type !== 'pointercancel') dropIcons(id, ids, dx, dy);
      };

      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', finish);
      window.addEventListener('pointercancel', finish);
    },
    [armLongPress, dropIcons, focusQuietly],
  );

  const onIconActivate = useCallback(
    (e: React.MouseEvent, id: string) => {
      if (suppressClick.current || performance.now() < suppressClickUntil.current) return;
      if (isToggleClick(e) || e.shiftKey) return;
      // Double-click opens. A finger has no double-click: one tap opens, as on iOS.
      if (e.detail >= 2 || (e.detail === 1 && lastPointerType.current === 'touch')) openItems([id]);
    },
    [openItems],
  );

  const onIconKeyboardFocus = useCallback((id: string) => {
    if (quietFocus.current) return;
    os.setDesktopFocused(true);
    if (!desktop.get().selected.includes(id)) desktop.select([id]);
  }, []);

  /* ── Rubber-band selection ─────────────────────────────────────────────── */
  const onSurfacePointerDown = (e: React.PointerEvent) => {
    lastPointerType.current = e.pointerType;
    if (e.button !== 0 || (e.target !== surfaceRef.current && e.target !== iconsRef.current)) return;
    const surface = surfaceRef.current;
    const band = bandRef.current;
    if (!surface || !band) return;
    surface.focus({ preventScroll: true });

    const toggle = isToggleClick(e);
    const base = toggle || e.shiftKey ? desktop.get().selected : [];
    desktop.select(base);

    const bounds = surface.getBoundingClientRect();
    const pointerId = e.pointerId;
    const startX = e.clientX;
    const startY = e.clientY;
    // Icons cannot move while a band is being drawn, so their boxes are read once.
    const targets = ITEM_IDS.map((id) => {
      const el = iconEls.current.get(id);
      return {
        id,
        boxes: el
          ? [el.querySelector('.desktop-icon-art'), el.querySelector('.desktop-icon-name')]
              .filter((part): part is Element => !!part)
              .map((part) => part.getBoundingClientRect())
          : [],
      };
    });
    let x = startX;
    let y = startY;
    let raf = 0;
    let active = false;

    const cancelLongPress = armLongPress(e, () => openDesktopMenu(startX, startY));

    const apply = () => {
      raf = 0;
      const x1 = Math.min(startX, x);
      const y1 = Math.min(startY, y);
      const x2 = Math.max(startX, x);
      const y2 = Math.max(startY, y);
      band.style.transform = `translate3d(${x1 - bounds.left}px, ${y1 - bounds.top}px, 0)`;
      band.style.width = `${x2 - x1}px`;
      band.style.height = `${y2 - y1}px`;
      const hit = targets.filter((t) => t.boxes.some((box) => intersects(box, x1, y1, x2, y2))).map((t) => t.id);
      // ⌘-drag inverts what the band touches; a plain or Shift drag adds to it.
      const next = toggle
        ? [...base.filter((id) => !hit.includes(id)), ...hit.filter((id) => !base.includes(id))]
        : [...base, ...hit.filter((id) => !base.includes(id))];
      // The store ignores an unchanged selection, so this re-renders only when an icon enters or leaves.
      desktop.select(next);
    };

    const onMove = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId) return;
      x = Math.max(bounds.left, Math.min(bounds.right, ev.clientX));
      y = Math.max(bounds.top, Math.min(bounds.bottom, ev.clientY));
      if (!active) {
        if (Math.hypot(x - startX, y - startY) < DRAG_SLOP) return;
        cancelLongPress();
        active = true;
        band.classList.add('is-active');
      }
      if (!raf) raf = requestAnimationFrame(apply);
    };

    const finish = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId) return;
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', finish);
      window.removeEventListener('pointercancel', finish);
      cancelLongPress();
      if (!active) return;
      cancelAnimationFrame(raf);
      apply();
      band.classList.remove('is-active');
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', finish);
    window.addEventListener('pointercancel', finish);
  };

  /* ── Keyboard: arrows, Return, type-to-select, as in Finder ────────────── */
  const focusIcon = (id: string) => {
    const el = iconEls.current.get(id);
    if (el) focusQuietly(el);
  };

  const moveCursor = (dCol: number, dRow: number, extend: boolean) => {
    const current = selected[selected.length - 1];
    let target: string | undefined;
    if (!current) {
      target = [...ITEM_IDS].sort((a, b) => resolved[a].col - resolved[b].col || resolved[a].row - resolved[b].row)[0];
    } else {
      const from = resolved[current];
      let best = Infinity;
      ITEM_IDS.forEach((id) => {
        if (id === current) return;
        const along = (resolved[id].col - from.col) * dCol + (resolved[id].row - from.row) * dRow;
        if (along <= 0) return;
        const across = Math.abs((resolved[id].col - from.col) * dRow) + Math.abs((resolved[id].row - from.row) * dCol);
        const score = along + across * 2.5;
        if (score < best) {
          best = score;
          target = id;
        }
      });
    }
    if (!target) return;
    const next = target;
    desktop.select(extend ? [...selected.filter((id) => id !== next), next] : [next]);
    focusIcon(next);
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    // Widgets are ordinary controls: their keys are their own.
    if ((e.target as Element).closest('.dw-layer')) return;
    const command = e.metaKey || e.ctrlKey;
    if (e.altKey || (command && e.key.startsWith('Arrow'))) return;
    // Anything but a letter ends the word being typed for type-to-select.
    if (e.key.length !== 1) typed.current.text = '';
    switch (e.key) {
      case 'ArrowLeft':
        e.preventDefault();
        // Columns are counted from the right edge, so moving left is +1.
        moveCursor(1, 0, e.shiftKey);
        return;
      case 'ArrowRight':
        e.preventDefault();
        moveCursor(-1, 0, e.shiftKey);
        return;
      case 'ArrowUp':
        e.preventDefault();
        moveCursor(0, -1, e.shiftKey);
        return;
      case 'ArrowDown':
        e.preventDefault();
        moveCursor(0, 1, e.shiftKey);
        return;
      case 'Enter':
        if (!selected.length) return;
        e.preventDefault();
        openItems(selected);
        return;
      case 'Escape':
        if (!selected.length) return;
        desktop.select([]);
        surfaceRef.current?.focus({ preventScroll: true });
        return;
      default:
        break;
    }
    if (command) {
      if (e.key.toLowerCase() === 'a') {
        e.preventDefault();
        desktop.select(ITEM_IDS);
      }
      return;
    }
    if (e.key.length !== 1 || e.key === ' ') return;
    const now = performance.now();
    typed.current = { text: (now - typed.current.at > TYPE_SELECT_RESET_MS ? '' : typed.current.text) + e.key.toLowerCase(), at: now };
    const match = DESKTOP_ITEMS.find((item) => item.label.toLowerCase().startsWith(typed.current.text));
    if (match) {
      desktop.select([match.id]);
      focusIcon(match.id);
    }
  };

  /* ── Context menus ─────────────────────────────────────────────────────── */
  const openDesktopMenu = (x: number, y: number) => {
    desktop.select([]);
    desktop.completeTourStep('context-menu');
    setMenu({ x, y, target: 'desktop' });
  };

  const onContextMenu = (e: React.MouseEvent) => {
    e.preventDefault();
    // Android also sends `contextmenu` for the long press that has just opened the menu.
    if (performance.now() < suppressClickUntil.current) return;
    const icon = (e.target as Element).closest<HTMLElement>('[data-desktop-icon]');
    const id = icon?.dataset.desktopIcon;
    if (id) {
      if (!desktop.get().selected.includes(id)) desktop.select([id]);
      setMenu({ x: e.clientX, y: e.clientY, target: 'icons' });
      return;
    }
    openDesktopMenu(e.clientX, e.clientY);
  };

  const closeMenu = useCallback(() => setMenu(null), []);

  // Menus are drawn above everything, the lock screen included: one must not outlive the desktop
  // when the screen locks or sleeps under it (a shortcut, or Lock Screen chosen elsewhere).
  useEffect(
    () =>
      os.subscribe(() => {
        if (os.get().power !== 'desktop') setMenu(null);
      }),
    [],
  );

  const menuItems = useMemo<MenuEntry[]>(() => {
    if (!menu) return [];
    if (menu.target === 'icons') {
      return [
        { label: 'Open', onSelect: () => openItems(desktop.get().selected) },
        { type: 'separator' },
        { label: 'Get Info', disabled: true },
        { label: 'Rename', disabled: true },
        { type: 'separator' },
        { label: 'Clean Up', onSelect: cleanUp },
      ];
    }
    return [
      { label: 'New Folder', disabled: true },
      { label: 'Get Info', disabled: true },
      { label: 'Change Wallpaper…', onSelect: () => os.openApp('settings', 'wallpaper') },
      { label: theme === 'dark' ? 'Use Light Appearance' : 'Use Dark Appearance', onSelect: os.toggleTheme },
      { type: 'separator' },
      { label: 'Open Projects', onSelect: () => os.openApp('finder', 'projects') },
      { label: 'New Terminal Window', onSelect: () => os.openApp('terminal') },
      { type: 'separator' },
      {
        label: 'Sort By',
        submenu: [
          { label: 'None', checked: sortBy === 'none', onSelect: () => desktop.setCells(desktop.get().cells, 'none') },
          { type: 'separator' },
          { label: 'Name', checked: sortBy === 'name', onSelect: () => sortIcons('name') },
          { label: 'Kind', checked: sortBy === 'kind', onSelect: () => sortIcons('kind') },
        ],
      },
      { label: 'Clean Up', onSelect: cleanUp },
      { type: 'separator' },
      { label: 'Show Desktop', onSelect: os.minimizeAllWindows },
      { label: 'Lock Screen', onSelect: os.lock },
    ];
  }, [menu, theme, sortBy, openItems, cleanUp, sortIcons]);

  // No active window: the desktop was clicked, or nothing is open.
  const isFront = activeAppId === null;
  const cursor = selected[selected.length - 1] ?? ITEM_IDS[0];

  return (
    <div
      ref={surfaceRef}
      className={`desktop-surface ${isFront ? 'is-front' : ''}`}
      tabIndex={-1}
      onPointerDownCapture={onPointerDownCapture}
      onPointerDown={onSurfacePointerDown}
      onContextMenu={onContextMenu}
      onKeyDown={onKeyDown}
    >
      {children}

      <div ref={iconsRef} className="desktop-icons" role="listbox" aria-label="Desktop" aria-multiselectable="true">
        {DESKTOP_ITEMS.map((item) => (
          <DesktopIcon
            key={item.id}
            item={item}
            cell={resolved[item.id]}
            selected={selected.includes(item.id)}
            tabbable={item.id === cursor}
            register={register}
            onPress={onIconPress}
            onActivate={onIconActivate}
            onKeyboardFocus={onIconKeyboardFocus}
          />
        ))}
      </div>

      <div ref={ghostsRef} className="desktop-ghosts" aria-hidden="true" />
      <div ref={bandRef} className="desktop-band" aria-hidden="true" />

      {menu ? <Menu items={menuItems} x={menu.x} y={menu.y} onClose={closeMenu} label="Desktop" /> : null}
    </div>
  );
};
