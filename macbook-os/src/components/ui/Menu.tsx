import '../../styles/menu.css';
import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ChevronRight, Check } from 'lucide-react';
import { useOS } from '../../os/store';

export type MenuEntry =
  | {
      type?: 'item';
      label: string;
      /** Shown right-aligned, e.g. '⌘N' or '⌥⌘D'. */
      shortcut?: string;
      icon?: React.ReactNode;
      /** Draws a checkmark in the leading gutter. */
      checked?: boolean;
      disabled?: boolean;
      /** Runs after the menu's select flash and fade. */
      onSelect?: () => void;
      /** One nested level, opened on hover or with the arrow keys. */
      submenu?: MenuEntry[];
    }
  | { type: 'separator' }
  | { type: 'header'; label: string };

export interface MenuProps {
  items: MenuEntry[];
  /** Top-left corner in viewport px. The menu shifts to stay on screen. */
  x: number;
  y: number;
  onClose: () => void;
  minWidth?: number;
  /**
   * Return true for a pointer target outside the menu that should NOT close it,
   * e.g. the menu bar title that owns this menu.
   */
  ignoreOutside?: (target: Element) => boolean;
  /** Left or Right pressed with no submenu to enter or leave: the menu bar moves to the next title. */
  onSideways?: (dir: 1 | -1) => void;
  /** Label for assistive tech. */
  label?: string;
}

const SELECT_FLASH_MS = 110;
const FADE_MS = 140;
const SUBMENU_DELAY_MS = 140;

/**
 * The one native menu for the whole OS: menu bar dropdowns, context menus,
 * Dock menus. It appears instantly, the chosen item flashes, then it fades out,
 * exactly as macOS menus do.
 *
 *   <Menu x={e.clientX} y={e.clientY} items={[{ label: 'Get Info', shortcut: '⌘I', onSelect }]} onClose={close} />
 */
export const Menu: React.FC<MenuProps> = (props) => createPortal(<MenuSurface {...props} depth={0} />, document.body);

interface SurfaceProps extends MenuProps {
  depth: number;
  /** For a submenu: the parent row's rect, so it can flip to the left when out of room. */
  parentRect?: DOMRect;
  /** For a submenu: opened from the keyboard, so its first item starts highlighted. */
  focusFirst?: boolean;
  /** For a submenu: where it leaves its key handler, for the root's one listener to call. */
  keyHandler?: React.RefObject<KeyHandler | null>;
}

/** Returns true when the key was used. */
type KeyHandler = (e: KeyboardEvent) => boolean;

const isSelectable = (entry: MenuEntry | undefined) =>
  !!entry && entry.type !== 'separator' && entry.type !== 'header' && !entry.disabled;

const MenuSurface: React.FC<SurfaceProps> = ({
  items,
  x,
  y,
  onClose,
  minWidth,
  ignoreOutside,
  onSideways,
  label,
  depth,
  parentRect,
  focusFirst,
  keyHandler,
}) => {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState({ left: x, top: y });
  const [active, setActive] = useState(() => (focusFirst ? items.findIndex(isSelectable) : -1));
  const [openSub, setOpenSub] = useState(-1);
  const [subFocusFirst, setSubFocusFirst] = useState(false);
  const subKeys = useRef<KeyHandler | null>(null);
  const power = useOS((s) => s.power);
  const [flashing, setFlashing] = useState(-1);
  const [closing, setClosing] = useState(false);
  const subTimer = useRef(0);
  const rowRefs = useRef<(HTMLDivElement | null)[]>([]);

  // Keep the menu on screen.
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const { width, height } = el.getBoundingClientRect();
    const margin = 6;
    let left = x;
    let top = y;
    if (left + width > window.innerWidth - margin) {
      left = parentRect ? parentRect.left - width + 4 : window.innerWidth - width - margin;
    }
    if (top + height > window.innerHeight - margin) top = window.innerHeight - height - margin;
    setPos({ left: Math.max(margin, left), top: Math.max(margin, top) });
  }, [x, y, items, parentRect]);

  const dismiss = useCallback(
    (after?: () => void) => {
      setClosing(true);
      window.setTimeout(() => {
        onClose();
        after?.();
      }, FADE_MS);
    },
    [onClose],
  );

  const choose = useCallback(
    (index: number) => {
      const entry = items[index];
      if (!entry || entry.type === 'separator' || entry.type === 'header') return;
      if (entry.disabled || flashing !== -1) return;
      if (entry.submenu) {
        setOpenSub(index);
        return;
      }
      // macOS: the item blinks once, then the menu fades.
      setFlashing(index);
      window.setTimeout(() => dismiss(entry.onSelect), SELECT_FLASH_MS);
    },
    [items, flashing, dismiss],
  );

  // Only the root menu listens for outside clicks and keys.
  useEffect(() => {
    if (depth !== 0) return;
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Element;
      if (target.closest('.os-menu')) return;
      if (ignoreOutside?.(target)) return;
      onClose();
    };
    const onBlur = () => onClose();
    window.addEventListener('pointerdown', onPointerDown, true);
    window.addEventListener('blur', onBlur);
    window.addEventListener('resize', onBlur);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown, true);
      window.removeEventListener('blur', onBlur);
      window.removeEventListener('resize', onBlur);
    };
  }, [depth, onClose, ignoreOutside]);

  // The menu is drawn above everything, so it must not outlast the desktop: lock, sleep, restart.
  useEffect(() => {
    if (depth === 0 && power !== 'desktop') onClose();
  }, [depth, power, onClose]);

  const step = (from: number, dir: 1 | -1) => {
    for (let n = 1; n <= items.length; n++) {
      const i = (from + dir * n + items.length * 2) % items.length;
      if (isSelectable(items[i])) return i;
    }
    return from;
  };

  const openSubFromKeys = (index: number) => {
    setSubFocusFirst(true);
    setOpenSub(index);
  };

  const handleKey: KeyHandler = (e) => {
    // The deepest open menu answers first.
    if (openSub !== -1 && subKeys.current?.(e)) return true;
    // A submenu the pointer opened, with nothing chosen in it yet: only the step into it is its own.
    if (depth > 0 && active === -1) {
      if (e.key !== 'ArrowRight') return false;
      setActive(step(-1, 1));
      return true;
    }
    window.clearTimeout(subTimer.current);
    const entry = items[active];
    const hasSubmenu = isSelectable(entry) && 'submenu' in entry && !!entry.submenu;
    switch (e.key) {
      case 'ArrowDown':
      case 'ArrowUp':
        setOpenSub(-1);
        setActive(e.key === 'ArrowDown' ? step(active, 1) : step(active === -1 ? 0 : active, -1));
        return true;
      case 'ArrowRight':
        if (hasSubmenu && openSub !== active) openSubFromKeys(active);
        else if (depth === 0 && onSideways) onSideways(1);
        else return false;
        return true;
      case 'ArrowLeft':
        if (openSub !== -1) {
          setActive(openSub);
          setOpenSub(-1);
        } else if (depth === 0 && onSideways) onSideways(-1);
        else return false;
        return true;
      case 'Enter':
      case ' ':
        if (hasSubmenu) openSubFromKeys(active);
        else if (active !== -1) choose(active);
        return true;
      case 'Escape':
        onClose();
        return true;
      default:
        return false;
    }
  };

  const handleKeyRef = useRef(handleKey);
  useLayoutEffect(() => {
    handleKeyRef.current = handleKey;
    if (keyHandler) keyHandler.current = handleKey;
  });
  useLayoutEffect(
    () => () => {
      if (keyHandler) keyHandler.current = null;
    },
    [keyHandler],
  );

  // One listener for the whole menu: the root hears every key and passes it down.
  useEffect(() => {
    if (depth !== 0) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (!handleKeyRef.current(e)) return;
      e.preventDefault();
      e.stopImmediatePropagation();
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [depth]);

  useEffect(() => () => window.clearTimeout(subTimer.current), []);

  const hover = (index: number, hasSubmenu: boolean) => {
    setActive(index);
    window.clearTimeout(subTimer.current);
    subTimer.current = window.setTimeout(() => {
      setSubFocusFirst(false);
      setOpenSub(hasSubmenu ? index : -1);
    }, SUBMENU_DELAY_MS);
  };

  const hasGutter = items.some((e) => e.type !== 'separator' && e.type !== 'header' && e.checked !== undefined);
  const subEntry = openSub !== -1 ? items[openSub] : undefined;
  const subRect = openSub !== -1 ? rowRefs.current[openSub]?.getBoundingClientRect() : undefined;

  return (
    <>
      <div
        ref={ref}
        className={`os-menu ${closing ? 'is-closing' : ''} ${hasGutter ? 'has-gutter' : ''}`}
        style={{ left: pos.left, top: pos.top, minWidth }}
        role="menu"
        aria-label={label}
        onContextMenu={(e) => e.preventDefault()}
        onPointerLeave={() => {
          if (openSub === -1) setActive(-1);
        }}
      >
        {items.map((entry, index) => {
          if (entry.type === 'separator') return <div key={index} className="os-menu-sep" role="separator" />;
          if (entry.type === 'header') {
            return (
              <div key={index} className="os-menu-header">
                {entry.label}
              </div>
            );
          }
          const isActive = (active === index || openSub === index) && !entry.disabled;
          return (
            <div
              key={index}
              ref={(el) => {
                rowRefs.current[index] = el;
              }}
              className={`os-menu-item ${isActive ? 'is-active' : ''} ${entry.disabled ? 'is-disabled' : ''} ${
                flashing === index ? 'is-flashing' : ''
              }`}
              role="menuitem"
              aria-disabled={entry.disabled || undefined}
              aria-haspopup={entry.submenu ? 'menu' : undefined}
              onPointerEnter={() => hover(index, !!entry.submenu && !entry.disabled)}
              onPointerUp={() => choose(index)}
            >
              {hasGutter && <span className="os-menu-check">{entry.checked ? <Check size={12} strokeWidth={3} /> : null}</span>}
              {entry.icon ? <span className="os-menu-icon">{entry.icon}</span> : null}
              <span className="os-menu-label">{entry.label}</span>
              {entry.shortcut ? <span className="os-menu-shortcut">{entry.shortcut}</span> : null}
              {entry.submenu ? <ChevronRight className="os-menu-chevron" size={12} strokeWidth={2.6} /> : null}
            </div>
          );
        })}
      </div>

      {subEntry && subEntry.type !== 'separator' && subEntry.type !== 'header' && subEntry.submenu && subRect ? (
        <MenuSurface
          key={openSub}
          items={subEntry.submenu}
          x={subRect.right - 4}
          y={subRect.top - 5}
          parentRect={subRect}
          depth={depth + 1}
          focusFirst={subFocusFirst}
          keyHandler={subKeys}
          onClose={onClose}
        />
      ) : null}
    </>
  );
};
