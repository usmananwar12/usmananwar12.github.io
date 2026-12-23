import '../styles/launchpad.css';
import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Search } from 'lucide-react';
import { APPS, DOCK_RESERVE, LAUNCHPAD_APPS, MENUBAR_HEIGHT, MOBILE_BREAKPOINT } from '../os/apps';
import { animate, DURATION, EASE, prefersReducedMotion } from '../os/motion';
import { os, useOS } from '../os/store';
import { AppId } from '../types/os';
import { AppIcon } from './AppIcons';
import { Wallpaper } from './Wallpaper';

/**
 * entering: mounted in its hidden pose for one synchronous pass, so the first transition has a start.
 * closing:  the store already says closed; the layer stays mounted until its exit has played.
 */
type Phase = 'closed' | 'entering' | 'open' | 'closing';

/** How long the layer stays mounted after closing. Mirrors the exit transition in launchpad.css. */
const EXIT_MS = DURATION.window + 60;

interface Layout {
  cols: number;
  icon: number;
  pitchX: number;
  pitchY: number;
  phone: boolean;
}

/** Four columns on a phone leave no room for the long names, so they shorten the way iOS does. */
const PHONE_NAMES: Partial<Record<AppId, string>> = { vscode: 'Code', settings: 'Settings' };

/** At or below this viewport height the search field and page dots close up. Mirrors the media query in launchpad.css. */
const SHORT_VIEWPORT = 520;

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));

/** The grid is sized from the viewport, like the real one: columns first, then the icon to fit them. */
function computeLayout(count: number): Layout {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const phone = vw <= MOBILE_BREAKPOINT;
  const cols = vw >= 1180 ? 7 : vw >= 940 ? 6 : vw >= 620 ? 5 : 4;
  const rows = Math.max(1, Math.ceil(count / cols));
  const gridWidth = phone ? vw - 24 : Math.min(vw * 0.82, 1320);
  const pitchX = Math.floor(gridWidth / cols);
  // A phone on its side: the chrome tightens so two rows of icons still fit. Mirrors launchpad.css.
  const short = vh <= SHORT_VIEWPORT;
  // What is left between the search field and the page dots.
  const areaHeight = vh - MENUBAR_HEIGHT - DOCK_RESERVE - (short ? 62 : phone ? 84 : 104) - (short ? 16 : 40);
  const labelRoom = phone || short ? 34 : 46;
  const fitted = clamp(Math.min(pitchX * 0.585, areaHeight / rows - labelRoom), 44, 100);
  // Phones keep the home-screen size they know: about 60px whenever the column allows it.
  const icon = 2 * Math.round((phone ? Math.max(fitted, Math.min(60, pitchX - 24)) : fitted) / 2);
  const pitchY = Math.round(Math.min(icon + (phone ? 38 : 62), Math.max(areaHeight / rows, icon + 30)));
  return { cols, icon, pitchX, pitchY, phone };
}

function useLayout(count: number): Layout {
  const [layout, setLayout] = useState(() => computeLayout(count));
  useEffect(() => {
    const update = () =>
      setLayout((prev) => {
        const next = computeLayout(count);
        const same = (Object.keys(next) as (keyof Layout)[]).every((key) => next[key] === prev[key]);
        return same ? prev : next;
      });
    update();
    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
  }, [count]);
  return layout;
}

const words = (text: string) => text.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);

/**
 * Launchpad matches the start of words, never the middle: "s" finds Safari and
 * Visual Studio Code, not Notes. Names rank above what an app is about.
 */
function searchApps(query: string): AppId[] {
  const q = query.trim().toLowerCase();
  if (!q) return LAUNCHPAD_APPS;
  const scored: { id: AppId; score: number }[] = [];
  LAUNCHPAD_APPS.forEach((id, order) => {
    const app = APPS[id];
    const names = [app.name.toLowerCase(), app.menuName.toLowerCase()];
    let score = -1;
    if (names.some((name) => name.startsWith(q))) score = 0;
    else if (names.some((name) => words(name).some((word) => word.startsWith(q)))) score = 1;
    else if (q.length > 1 && words(`${app.blurb} ${app.title} ${id}`).some((word) => word.startsWith(q))) score = 2;
    if (score >= 0) scored.push({ id, score: score * 100 + order });
  });
  return scored.sort((x, y) => x.score - y.score).map((entry) => entry.id);
}

const ClearGlyph: React.FC = () => (
  <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
    <circle cx="7" cy="7" r="7" fill="currentColor" />
    <path d="M4.6 4.6l4.8 4.8M9.4 4.6l-4.8 4.8" stroke="var(--lp-clear-x)" strokeWidth="1.4" strokeLinecap="round" />
  </svg>
);

interface SurfaceProps {
  phase: Exclude<Phase, 'closed'>;
  rootRef: React.RefObject<HTMLDivElement | null>;
}

const LaunchpadSurface: React.FC<SurfaceProps> = ({ phase, rootRef }) => {
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<number | null>(null);
  const [launched, setLaunched] = useState<AppId | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const itemRefs = useRef(new Map<AppId, HTMLButtonElement>());
  const lastSlots = useRef(new Map<AppId, { x: number; y: number }>());
  const lastQuery = useRef('');

  const results = useMemo(() => searchApps(query), [query]);
  const layout = useLayout(LAUNCHPAD_APPS.length);
  const interactive = phase !== 'closing';

  // Refs let the one keyboard listener read fresh values without re-subscribing per keystroke.
  const live = useRef({ results, selected, query, cols: layout.cols });
  live.current = { results, selected, query, cols: layout.cols };

  const close = useCallback(() => os.setOverlay(null), []);

  const launch = useCallback((id: AppId) => {
    setLaunched(id);
    os.openApp(id);
  }, []);

  const changeQuery = useCallback((next: string) => {
    setQuery(next);
    // Searching always arms the first result, so Return launches it.
    setSelected(next.trim() ? 0 : null);
  }, []);

  // Whatever had focus before Launchpad opened gets it back if nothing else claims it.
  const [returnTo] = useState(() => (document.activeElement instanceof HTMLElement ? document.activeElement : null));

  useEffect(
    () => () => {
      if (returnTo?.isConnected && document.activeElement === document.body) returnTo.focus({ preventScroll: true });
    },
    [returnTo],
  );

  useEffect(() => {
    if (interactive) {
      // Opening, or reopened before the exit finished: nothing is being launched, and the caret is back.
      setLaunched(null);
      // A phone would answer a focused field with its keyboard, covering half the grid.
      if (window.matchMedia('(hover: hover)').matches) inputRef.current?.focus({ preventScroll: true });
    } else {
      // On the way out the field lets go, so keys typed during the exit do not vanish into it.
      inputRef.current?.blur();
    }
  }, [interactive]);

  useEffect(() => {
    if (!interactive) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const { results: list, selected: current, query: text, cols } = live.current;
      const input = inputRef.current;

      const step = (delta: number) => {
        e.preventDefault();
        if (!list.length) return;
        if (current === null) {
          setSelected(delta < 0 ? list.length - 1 : 0);
          return;
        }
        const next = current + delta;
        // Left and right run on through the rows; up and down stop at the edges.
        if (Math.abs(delta) === 1) setSelected(clamp(next, 0, list.length - 1));
        else if (next >= 0 && next < list.length) setSelected(next);
        else if (delta > 0 && Math.floor(current / cols) < Math.floor((list.length - 1) / cols)) setSelected(list.length - 1);
      };

      switch (e.key) {
        case 'Escape':
          e.preventDefault();
          e.stopPropagation();
          // Like the real one: the first Escape empties the field, the next one leaves.
          if (text) changeQuery('');
          else close();
          return;
        case 'ArrowRight':
          return step(1);
        case 'ArrowLeft':
          return step(-1);
        case 'ArrowDown':
          return step(cols);
        case 'ArrowUp':
          return step(-cols);
        case 'Enter': {
          e.preventDefault();
          const target = current !== null ? list[current] : text ? list[0] : undefined;
          if (target) launch(target);
          return;
        }
        case 'Tab':
          // Focus stays in the search field: the grid is driven by the arrow keys.
          e.preventDefault();
          input?.focus({ preventScroll: true });
          return;
        default:
          // Typing anywhere searches, wherever focus happens to be.
          if (e.key.length === 1 && input && document.activeElement !== input) input.focus({ preventScroll: true });
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [interactive, close, launch, changeQuery]);

  // Filtering: an icon that lands in a different slot fades up there. Nothing slides across the grid.
  useLayoutEffect(() => {
    const slots = new Map<AppId, { x: number; y: number }>();
    itemRefs.current.forEach((el, id) => slots.set(id, { x: el.offsetLeft, y: el.offsetTop }));
    if (query !== lastQuery.current) {
      slots.forEach((slot, id) => {
        const el = itemRefs.current.get(id);
        const before = lastSlots.current.get(id);
        if (!el || (before && before.x === slot.x && before.y === slot.y)) return;
        void animate(
          el,
          [
            { opacity: 0, transform: 'scale(0.92)' },
            { opacity: 1, transform: 'scale(1)' },
          ],
          { duration: DURATION.base, easing: EASE.out },
        );
      });
    }
    lastQuery.current = query;
    lastSlots.current = slots;
  }, [query, results, layout]);

  const onBackgroundClick = (e: React.MouseEvent) => {
    // On the way out the layer still catches clicks (the second half of a double-click
    // must not land on the desktop behind) but no longer acts on them.
    if (!interactive || (e.target as Element).closest('.lp-app, .lp-search')) return;
    close();
  };

  const activeId = selected !== null && results[selected] ? `lp-app-${results[selected]}` : undefined;
  const style = {
    '--lp-cols': layout.cols,
    '--lp-icon': `${layout.icon}px`,
    '--lp-pitch-x': `${layout.pitchX}px`,
    '--lp-pitch-y': `${layout.pitchY}px`,
  } as React.CSSProperties;

  return (
    <div
      ref={rootRef}
      className={`lp ${layout.phone ? 'is-phone' : ''}`}
      data-state={phase}
      role="dialog"
      aria-label="Launchpad"
      style={style}
      onClick={onBackgroundClick}
      // Launchpad has no context menus; the browser's own must not appear over it.
      onContextMenu={(e) => e.preventDefault()}
    >
      <div className="lp-frost" aria-hidden="true" />
      <div className="lp-backdrop" aria-hidden="true">
        <div className="lp-wall">
          <Wallpaper blurred />
        </div>
        <div className="lp-dim" />
      </div>

      <div className="lp-stage">
        <label className={`lp-search ${query ? 'has-query' : ''}`}>
          <span className="lp-search-field">
            <Search className="lp-search-glyph" size={13} strokeWidth={2.4} aria-hidden="true" />
            <input
              ref={inputRef}
              type="text"
              value={query}
              placeholder="Search"
              role="combobox"
              aria-label="Search apps"
              aria-expanded="true"
              aria-controls="lp-grid"
              aria-activedescendant={activeId}
              autoComplete="off"
              autoCorrect="off"
              autoCapitalize="off"
              spellCheck={false}
              onChange={(e) => changeQuery(e.target.value)}
            />
          </span>
          {query && (
            <button
              type="button"
              className="lp-search-clear"
              aria-label="Clear search"
              onClick={() => {
                changeQuery('');
                inputRef.current?.focus({ preventScroll: true });
              }}
            >
              <ClearGlyph />
            </button>
          )}
        </label>

        <div className="lp-pages">
          {results.length > 0 ? (
            <div className="lp-grid" id="lp-grid" role="listbox" aria-label="Apps">
              {results.map((id, index) => (
                <button
                  key={id}
                  id={`lp-app-${id}`}
                  ref={(el) => {
                    if (el) itemRefs.current.set(id, el);
                    else itemRefs.current.delete(id);
                  }}
                  type="button"
                  role="option"
                  aria-selected={selected === index}
                  tabIndex={-1}
                  className={`lp-app ${selected === index ? 'is-selected' : ''} ${launched === id ? 'is-launched' : ''}`}
                  // Keep the caret in the search field: a click launches without taking focus.
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => launch(id)}
                >
                  <span className="lp-icon">
                    <AppIcon id={id} size={layout.icon} />
                  </span>
                  <span className="lp-label">{(layout.phone && PHONE_NAMES[id]) || APPS[id].name}</span>
                </button>
              ))}
            </div>
          ) : (
            <p className="lp-empty" role="status">
              No Results
            </p>
          )}
        </div>

        <div className="lp-dots" aria-hidden="true">
          <span className="lp-dot is-current" />
        </div>
      </div>
    </div>
  );
};

export const Launchpad: React.FC = () => {
  const isOpen = useOS((s) => s.overlay === 'launchpad');
  const [phase, setPhase] = useState<Phase>(isOpen ? 'entering' : 'closed');
  const rootRef = useRef<HTMLDivElement>(null);

  // Follow the store during render, so there is never a frame in the wrong phase.
  if (isOpen && (phase === 'closed' || phase === 'closing')) setPhase(phase === 'closed' ? 'entering' : 'open');
  if (!isOpen && (phase === 'open' || phase === 'entering')) setPhase('closing');

  // The hidden pose must be computed once before the open pose replaces it, or nothing transitions.
  useLayoutEffect(() => {
    if (phase !== 'entering') return;
    void rootRef.current?.offsetWidth;
    setPhase('open');
  }, [phase]);

  useEffect(() => {
    if (phase !== 'closing') return;
    const timer = window.setTimeout(() => setPhase('closed'), prefersReducedMotion() ? 0 : EXIT_MS);
    return () => window.clearTimeout(timer);
  }, [phase]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'F4' || e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
      if (os.get().power !== 'desktop') return;
      e.preventDefault();
      os.toggleOverlay('launchpad');
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  if (phase === 'closed') return null;
  return <LaunchpadSurface phase={phase} rootRef={rootRef} />;
};
