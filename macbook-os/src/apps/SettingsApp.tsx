import './finder/kit.css';
import '../styles/apps/settings.css';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Search, X } from 'lucide-react';
import { profile } from '../data/portfolio';
import { os, useOS } from '../os/store';
import {
  AboutPane,
  AccountPane,
  AppearancePane,
  BluetoothPane,
  ControlCenterPane,
  DesktopDockPane,
  DisplaysPane,
  FocusPane,
  GeneralPane,
  NotificationsPane,
  PaneProps,
  SoftwareUpdatePane,
  SoundPane,
  WallpaperPane,
  WifiPane,
} from './settings/panes';
import { depthOf, PANE_GROUPS, PaneIcon, PaneId, PANES, prefs, rootOf, Route, ROUTE_TITLES } from './settings/registry';

const PAGES: Record<Route, React.FC<PaneProps>> = {
  account: AccountPane,
  wifi: WifiPane,
  bluetooth: BluetoothPane,
  general: GeneralPane,
  'general/about': AboutPane,
  'general/software-update': SoftwareUpdatePane,
  appearance: AppearancePane,
  'control-center': ControlCenterPane,
  'desktop-dock': DesktopDockPane,
  displays: DisplaysPane,
  wallpaper: WallpaperPane,
  notifications: NotificationsPane,
  sound: SoundPane,
  focus: FocusPane,
};

/** Payloads other areas already send, mapped to the pane they mean. */
const PAYLOAD_ROUTES: Record<string, string> = {
  'appearance-pane': 'appearance',
  dock: 'desktop-dock',
};

interface History {
  stack: Route[];
  index: number;
  /** How the page on screen arrived: a sidebar choice swaps at once, a sub-page slides. */
  motion: 'swap' | 'push' | 'pop';
}

const motionBetween = (from: Route, to: Route): History['motion'] => {
  if (rootOf(from) !== rootOf(to)) return 'swap';
  return depthOf(to) > depthOf(from) ? 'push' : 'pop';
};

export const SettingsApp: React.FC = () => {
  const [history, setHistory] = useState<History>({ stack: ['appearance'], index: 0, motion: 'swap' });
  const [query, setQuery] = useState('');
  /** Narrow windows and phones show one column at a time. */
  const [narrowView, setNarrowView] = useState<'list' | 'page'>('list');
  const iconSize = prefs.use((p) => p.sidebarIconSize);
  const scrollRef = useRef<HTMLDivElement>(null);
  const headerRef = useRef<HTMLElement>(null);

  const route = history.stack[history.index];
  const root = rootOf(route);
  const Page = PAGES[route];

  const go = useCallback((to: Route) => {
    setNarrowView('page');
    setHistory((h) => {
      const from = h.stack[h.index];
      if (from === to) return h;
      return { stack: [...h.stack.slice(0, h.index + 1), to], index: h.index + 1, motion: motionBetween(from, to) };
    });
  }, []);

  const step = useCallback((dir: 1 | -1) => {
    setHistory((h) => {
      const index = h.index + dir;
      if (index < 0 || index >= h.stack.length) return h;
      return { ...h, index, motion: motionBetween(h.stack[h.index], h.stack[index]) };
    });
  }, []);

  useEffect(() => {
    os.setWindowTitle('settings', ROUTE_TITLES[route]);
  }, [route]);

  // Deep links from Spotlight, the desktop menu and the Quick Tour: os.openApp('settings', 'wallpaper').
  const payload = useOS((s) => s.windows.settings.payload);
  useEffect(() => {
    if (!payload) return;
    const target = PAYLOAD_ROUTES[payload] ?? payload;
    if (target in PAGES) go(target as Route);
  }, [payload, go]);

  // The header draws its hairline only once content has scrolled under it.
  useEffect(() => {
    const scroller = scrollRef.current;
    const header = headerRef.current;
    if (!scroller || !header) return;
    scroller.scrollTop = 0;
    const sync = () => header.toggleAttribute('data-scrolled', scroller.scrollTop > 1);
    sync();
    scroller.addEventListener('scroll', sync, { passive: true });
    return () => scroller.removeEventListener('scroll', sync);
  }, [route]);

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return null;
    return PANES.filter((pane) => `${pane.label} ${pane.keywords}`.toLowerCase().includes(q));
  }, [query]);

  const visibleIds = useMemo<PaneId[]>(
    () => (results ? results.map((pane) => pane.id) : ['account', ...PANES.map((pane) => pane.id)]),
    [results],
  );

  const onListKeyDown = (e: React.KeyboardEvent) => {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    e.preventDefault();
    const at = visibleIds.indexOf(root);
    const next = visibleIds[Math.max(0, Math.min(visibleIds.length - 1, at + (e.key === 'ArrowDown' ? 1 : -1)))];
    if (next) go(next);
  };

  const navRow = (pane: (typeof PANES)[number]) => (
    <button
      key={pane.id}
      type="button"
      tabIndex={-1}
      className={`set-nav-row ${root === pane.id ? 'is-selected' : ''}`}
      aria-current={root === pane.id ? 'page' : undefined}
      onClick={() => go(pane.id)}
    >
      <PaneIcon id={pane.id} />
      <span>{pane.label}</span>
    </button>
  );

  const canBack = history.index > 0;
  const canForward = history.index < history.stack.length - 1;
  const narrowBack = () => {
    if (depthOf(route) > 1) go(root);
    else setNarrowView('list');
  };

  return (
    <div className="fk set-app" data-narrow-view={narrowView} data-icon-size={iconSize}>
      <div className="set-layout">
        <aside className="set-sidebar">
          <div className="set-side-top" data-window-drag />
          <label className="fk-search set-search">
            <Search size={13} strokeWidth={2.2} aria-hidden="true" />
            <input
              type="text"
              value={query}
              placeholder="Search"
              aria-label="Search settings"
              spellCheck={false}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Escape' && query) {
                  e.stopPropagation();
                  setQuery('');
                } else if (e.key === 'Enter' && results?.[0]) go(results[0].id);
              }}
            />
            {query && (
              <button type="button" className="fk-search-clear" aria-label="Clear search" onClick={() => setQuery('')}>
                <X size={9} strokeWidth={3.4} />
              </button>
            )}
          </label>

          <nav className="set-nav" tabIndex={0} aria-label="Settings" onKeyDown={onListKeyDown}>
            {results ? (
              results.length ? (
                <div className="set-nav-group">{results.map(navRow)}</div>
              ) : (
                <p className="set-nav-empty">No Results for “{query.trim()}”</p>
              )
            ) : (
              <>
                <button
                  type="button"
                  tabIndex={-1}
                  className={`set-user ${root === 'account' ? 'is-selected' : ''}`}
                  aria-current={root === 'account' ? 'page' : undefined}
                  onClick={() => go('account')}
                >
                  <img src={profile.avatar} alt="" draggable={false} />
                  <span className="set-user-text">
                    <strong>{profile.name}</strong>
                    <span>{profile.role}</span>
                  </span>
                </button>
                {PANE_GROUPS.map((group, i) => (
                  <div key={i} className="set-nav-group">
                    {group.map(navRow)}
                  </div>
                ))}
              </>
            )}
          </nav>
        </aside>

        <main className="set-main">
          <header ref={headerRef} className="set-header" data-window-drag>
            <div className="fk-nav set-history">
              <button type="button" className="fk-tb-btn" aria-label="Back" title="Back" disabled={!canBack} onClick={() => step(-1)}>
                <ChevronLeft size={20} strokeWidth={2} />
              </button>
              <button type="button" className="fk-tb-btn" aria-label="Forward" title="Forward" disabled={!canForward} onClick={() => step(1)}>
                <ChevronRight size={20} strokeWidth={2} />
              </button>
            </div>
            <button
              type="button"
              className="set-narrow-back"
              aria-label={`Back to ${depthOf(route) > 1 ? ROUTE_TITLES[root] : 'Settings'}`}
              onClick={narrowBack}
            >
              <ChevronLeft size={19} strokeWidth={2.2} aria-hidden="true" />
            </button>
            <h1 className="set-title">{ROUTE_TITLES[route]}</h1>
          </header>
          <div ref={scrollRef} className="set-scroll">
            <div key={route} className={`set-page motion-${history.motion}`}>
              <Page go={go} />
            </div>
          </div>
        </main>
      </div>
    </div>
  );
};
