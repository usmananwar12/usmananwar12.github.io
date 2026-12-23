import '../styles/appswitcher.css';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { APP_IDS, APPS, MOBILE_BREAKPOINT } from '../os/apps';
import { os, useOS } from '../os/store';
import { AppId } from '../types/os';
import { AppIcon } from './AppIcons';

interface Entry {
  /** The window that comes forward when this entry is chosen. */
  id: AppId;
  /** The app that owns it: whose icon and name the switcher shows. */
  app: AppId;
}

interface Session {
  entries: Entry[];
  index: number;
  /** False during the first moments of a hold: a quick tap switches without the HUD ever appearing. */
  visible: boolean;
  /** The key being held down. Letting go of it activates the selection. Null: opened from the store, and sticky. */
  modifier: Modifier | null;
}

/**
 * Option+Tab is the shortcut. Control+Tab is honoured too wherever the browser hands it to the
 * page (an installed web app, full screen): most browsers keep it for their own tabs.
 */
type Modifier = 'Alt' | 'Control';

function modifierOf(e: KeyboardEvent): Modifier | null {
  if (e.metaKey || e.altKey === e.ctrlKey) return null;
  return e.altKey ? 'Alt' : 'Control';
}

/** A tap-and-release shorter than this never shows the HUD. */
const SHOW_DELAY = 120;
const ICON_SIZE = 88;
/** Padding of the selection plate around an icon. Mirrors --sw-plate-pad in appswitcher.css. */
const PLATE_PAD = 10;

/**
 * Running apps, most recently used first. A minimized app has left the stage, so it goes to the back.
 * Finder is always running, with or without a window, exactly as its Dock icon says.
 */
function runningEntries(): Entry[] {
  const { windows, desktopFocused } = os.get();
  const open = APP_IDS.map((id) => windows[id])
    .filter((w) => w.isOpen)
    .sort((a, b) => Number(a.isMinimized) - Number(b.isMinimized) || b.zIndex - a.zIndex);
  const seen = new Set<AppId>();
  const entries: Entry[] = [];
  for (const win of open) {
    // Trash is a Finder window, not an app of its own.
    const app: AppId = win.id === 'trash' ? 'finder' : win.id;
    if (seen.has(app)) continue;
    seen.add(app);
    entries.push({ id: win.id, app });
  }
  const finder = entries.findIndex((entry) => entry.app === 'finder');
  // The desktop is Finder's: while it is frontmost, Finder leads the row.
  if (desktopFocused && finder > 0) entries.unshift(...entries.splice(finder, 1));
  if (finder === -1) {
    const windowless: Entry = { id: 'finder', app: 'finder' };
    if (desktopFocused) entries.unshift(windowless);
    else entries.push(windowless);
  }
  return entries;
}

/** Bring the chosen app forward. Finder without a window comes forward as the desktop itself. */
function activate(entry: Entry) {
  if (os.get().windows[entry.id].isOpen) {
    os.openApp(entry.id);
    return;
  }
  os.setDesktopFocused(true);
  if (os.get().overlay === 'app-switcher') os.setOverlay(null);
}

const canSwitch = () => os.get().power === 'desktop' && window.innerWidth > MOBILE_BREAKPOINT;

export const AppSwitcher: React.FC = () => {
  const overlay = useOS((s) => s.overlay);
  const [view, setView] = useState<Session | null>(null);
  // The key handlers work on this ref, so a burst of key events never waits on a render.
  const session = useRef<Session | null>(null);
  const showTimer = useRef(0);

  const commit = useCallback((next: Session | null) => {
    session.current = next;
    setView(next ? { ...next } : null);
  }, []);

  const show = useCallback(() => {
    window.clearTimeout(showTimer.current);
    const cur = session.current;
    if (!cur) return;
    commit({ ...cur, visible: true });
    if (os.get().overlay !== 'app-switcher') os.setOverlay('app-switcher');
  }, [commit]);

  const begin = useCallback(
    (modifier: Modifier | null, backwards = false) => {
      const entries = runningEntries();
      // Start on the previous app, so one tap flips between the last two.
      const index = entries.length > 1 ? (backwards ? entries.length - 1 : 1) : 0;
      commit({ entries, index, visible: false, modifier });
      if (modifier) showTimer.current = window.setTimeout(show, SHOW_DELAY);
      else show();
    },
    [commit, show],
  );

  const end = useCallback(
    (confirm: boolean) => {
      window.clearTimeout(showTimer.current);
      const cur = session.current;
      if (!cur) return;
      const chosen = cur.entries[cur.index];
      commit(null);
      if (confirm && chosen) activate(chosen);
      else if (os.get().overlay === 'app-switcher') os.setOverlay(null);
    },
    [commit],
  );

  const move = useCallback(
    (delta: number) => {
      const cur = session.current;
      if (!cur) return;
      const count = cur.entries.length;
      commit({ ...cur, index: (cur.index + delta + count) % count });
      show();
    },
    [commit, show],
  );

  const select = useCallback(
    (index: number) => {
      const cur = session.current;
      if (cur && cur.index !== index) commit({ ...cur, index });
    },
    [commit],
  );

  /** Q quits and H hides the selected app; the switcher stays up, as it does on a Mac. */
  const dismissSelected = useCallback(
    (how: 'quit' | 'hide') => {
      const cur = session.current;
      const chosen = cur?.entries[cur.index];
      if (!cur || !chosen) return;
      if (how === 'quit') os.closeWindow(chosen.id);
      else os.minimizeWindow(chosen.id);
      const entries = how === 'quit' ? runningEntries() : cur.entries;
      commit({ ...cur, entries, index: Math.min(cur.index, entries.length - 1) });
      show();
    },
    [commit, show],
  );

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const cur = session.current;
      const modifier = modifierOf(e);

      if (e.key === 'Tab' && modifier && (!cur?.modifier || cur.modifier === modifier)) {
        if (!cur && !canSwitch()) return;
        e.preventDefault();
        e.stopImmediatePropagation();
        if (!cur) {
          begin(modifier, e.shiftKey);
          return;
        }
        cur.modifier = modifier;
        move(e.shiftKey ? -1 : 1);
        return;
      }

      // A chord with any key other than the one being held belongs to someone else.
      if (!cur || e.metaKey || (e.altKey && cur.modifier !== 'Alt') || (e.ctrlKey && cur.modifier !== 'Control')) return;
      // While the switcher is up it owns the keyboard: nothing leaks into the app behind.
      e.preventDefault();
      e.stopImmediatePropagation();
      switch (e.code) {
        case 'Tab':
          move(e.shiftKey ? -1 : 1);
          break;
        case 'ArrowRight':
          move(1);
          break;
        case 'ArrowLeft':
        case 'Backquote':
          move(-1);
          break;
        case 'KeyQ':
          if (!e.repeat) dismissSelected('quit');
          break;
        case 'KeyH':
          if (!e.repeat) dismissSelected('hide');
          break;
        case 'Escape':
          end(false);
          break;
        case 'Enter':
        case 'Space':
          end(true);
          break;
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      const held = session.current?.modifier;
      if (held && e.key === held) end(true);
    };

    // The key was released while another window had focus: its key-up never arrives, so call it off.
    const onBlur = () => end(false);

    window.addEventListener('keydown', onKeyDown, true);
    window.addEventListener('keyup', onKeyUp, true);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown, true);
      window.removeEventListener('keyup', onKeyUp, true);
      window.removeEventListener('blur', onBlur);
      window.clearTimeout(showTimer.current);
    };
  }, [begin, dismissSelected, end, move]);

  // The store can open the switcher too (a menu item, a URL), and anything that closes overlays closes it.
  useEffect(() => {
    const cur = session.current;
    if (overlay === 'app-switcher' && !cur) {
      if (canSwitch()) begin(null);
      else os.setOverlay(null);
    } else if (overlay !== 'app-switcher' && cur?.visible) {
      window.clearTimeout(showTimer.current);
      commit(null);
    }
  }, [overlay, begin, commit]);

  if (!view?.visible) return null;

  const { entries, index } = view;
  // Shrink the icons rather than let a long row run off the screen.
  const room = Math.floor((window.innerWidth - 140) / entries.length) - PLATE_PAD * 2;
  const iconSize = Math.max(40, Math.min(ICON_SIZE, room));

  return (
    <div className="sw-layer" onMouseDown={() => end(false)} onContextMenu={(e) => e.preventDefault()}>
      <div
        className="sw-hud"
        role="listbox"
        aria-label="App switcher"
        aria-activedescendant={`sw-app-${entries[index].id}`}
        style={{ '--sw-icon': `${iconSize}px` } as React.CSSProperties}
        // A click must not pull keyboard focus out of the app it is about to hand over to.
        onMouseDown={(e) => {
          e.preventDefault();
          e.stopPropagation();
        }}
      >
        {entries.map((entry, i) => (
          <button
            key={entry.id}
            id={`sw-app-${entry.id}`}
            type="button"
            role="option"
            aria-selected={i === index}
            aria-label={APPS[entry.app].name}
            tabIndex={-1}
            className={`sw-app ${i === index ? 'is-selected' : ''}`}
            // The pointer only takes the selection once it actually moves, not when the HUD appears under it.
            onMouseMove={(e) => {
              if (e.movementX || e.movementY) select(i);
            }}
            onClick={() => {
              select(i);
              end(true);
            }}
          >
            <span className="sw-icon">
              <AppIcon id={entry.app} size={iconSize} />
            </span>
            {i === index && <span className="sw-name">{APPS[entry.app].name}</span>}
          </button>
        ))}
      </div>
    </div>
  );
};
