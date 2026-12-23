import '../styles/apps/safari.css';
import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Copy, PanelLeft, Plus, Share, X } from 'lucide-react';
import { Menu, MenuEntry } from '../components/ui/Menu';
import { DURATION, EASE, SPRING } from '../os/motion';
import { os, useOS } from '../os/store';
import { AddressField, AddressFieldHandle } from './safari/AddressField';
import { captureFlip, FlipSnapshot, FlipTiming, playFlip } from './safari/flip';
import { ChainSecPage, EcosystemsPage, ExternalPage, GitHubPage, Navigate, NotFoundPage, ProjectPage, StartPage } from './safari/pages';
import { PortfolioPage } from './safari/PortfolioPage';
import { Sidebar } from './safari/Sidebar';
import { SiteIcon } from './safari/SiteIcon';
import { LiveLocation, pageForPayload, PageId, pageInfo } from './safari/sites';
import { TabBar } from './safari/TabBar';
import { useTabOverview } from './safari/useTabOverview';

interface SafariAppProps {
  isActive?: boolean;
  onFocus?: () => void;
}

interface Tab {
  id: number;
  /** The tab's own history, and where in it the tab currently is. */
  stack: PageId[];
  at: number;
  /** Bumped by Reload: remounts the page. */
  reload: number;
  loading: boolean;
  /** Where the embedded site says it is, while the tab shows it. */
  live?: LiveLocation;
}

/** How long a built-in page pretends to load: long enough to see the bar, short enough not to wait for it. */
const LOAD_MS = 420;
const SIDEBAR_OPEN: FlipTiming = SPRING.smooth;
const SIDEBAR_CLOSE: FlipTiming = { duration: DURATION.window, easing: EASE.inOut };
const TAB_MOVE: FlipTiming = SPRING.smooth;

/** The page a new window opens with, as set in Safari's General settings. */
const HOMEPAGE: PageId = 'portfolio';

let tabSeq = 0;
const createTab = (page: PageId): Tab => ({ id: ++tabSeq, stack: [page], at: 0, reload: 0, loading: page === 'portfolio' });
const pageOf = (tab: Tab) => tab.stack[tab.at];

/** The Start Page appears at once; everything else shows the loading bar. */
const loads = (page: PageId) => page !== 'start';

export const SafariApp: React.FC<SafariAppProps> = ({ isActive = true, onFocus }) => {
  const payload = useOS((s) => s.windows.safari.payload);
  // Safari launches with one tab: the homepage, or the page it was asked to open.
  const [tabs, setTabs] = useState<Tab[]>(() => {
    const target = (payload && pageForPayload(payload)) || HOMEPAGE;
    return [{ ...createTab(target), loading: loads(target) }];
  });
  const [activeId, setActiveId] = useState(() => tabs[0].id);
  const [sidebar, setSidebar] = useState(false);
  const [overview, setOverview] = useState(false);
  const [shareMenu, setShareMenu] = useState<{ x: number; y: number } | null>(null);

  const rootRef = useRef<HTMLDivElement>(null);
  const chromeRef = useRef<HTMLElement>(null);
  const pagesRef = useRef<HTMLDivElement>(null);
  const fieldRef = useRef<AddressFieldHandle>(null);

  const active = tabs.find((tab) => tab.id === activeId) ?? tabs[0];
  const page = pageOf(active);
  const info = useMemo(() => pageInfo(page, active.live), [page, active.live]);
  const hasTabBar = tabs.length > 1;

  const patchTab = useCallback((id: number, patch: Partial<Tab>) => {
    setTabs((list) => list.map((tab) => (tab.id === id ? { ...tab, ...patch } : tab)));
  }, []);

  // ── Layout changes are played back with transforms (see flip.ts) ─────────
  const pendingFlip = useRef<{ before: FlipSnapshot; timing: FlipTiming } | null>(null);
  const prepareFlip = (timing: FlipTiming) => {
    if (rootRef.current) pendingFlip.current = { before: captureFlip(rootRef.current), timing };
  };
  useLayoutEffect(() => {
    const flip = pendingFlip.current;
    if (!flip || !rootRef.current) return;
    pendingFlip.current = null;
    playFlip(rootRef.current, flip.before, flip.timing);
  });

  // ── Loading ───────────────────────────────────────────────────────────────
  const loadTimers = useRef(new Map<number, number>());
  const settleLater = useCallback(
    (id: number) => {
      window.clearTimeout(loadTimers.current.get(id));
      loadTimers.current.set(
        id,
        window.setTimeout(() => {
          loadTimers.current.delete(id);
          patchTab(id, { loading: false });
        }, LOAD_MS),
      );
    },
    [patchTab],
  );
  useEffect(() => {
    const timers = loadTimers.current;
    return () => timers.forEach((timer) => window.clearTimeout(timer));
  }, []);

  /** Start the right kind of load for a page: the iframe reports its own; built-in pages take a beat. */
  const beginLoad = (id: number, target: PageId) => {
    if (target !== 'portfolio' && loads(target)) settleLater(id);
    else window.clearTimeout(loadTimers.current.get(id));
  };

  const lastActive = useRef(active.id);
  useLayoutEffect(() => {
    const field = fieldRef.current;
    if (!field) return;
    const switched = lastActive.current !== active.id;
    lastActive.current = active.id;
    if (active.loading) field.startLoad();
    else if (switched) field.resetLoad();
    else field.finishLoad();
  }, [active.id, active.loading, active.at, active.reload]);

  // ── Navigation ────────────────────────────────────────────────────────────
  const navigate: Navigate = (target, options) => {
    setOverview(false);
    if (options?.newTab) {
      prepareFlip(TAB_MOVE);
      const tab = { ...createTab(target), loading: loads(target) };
      setTabs((list) => [...list, tab]);
      setActiveId(tab.id);
      beginLoad(tab.id, target);
      return;
    }
    const id = active.id;
    setTabs((list) =>
      list.map((tab) => {
        if (tab.id !== id) return tab;
        // Going to the page you are on is a reload, not a new history entry.
        if (pageOf(tab) === target) return { ...tab, reload: tab.reload + 1, loading: loads(target) };
        return {
          ...tab,
          stack: [...tab.stack.slice(0, tab.at + 1), target],
          at: tab.at + 1,
          reload: 0,
          loading: loads(target),
          live: undefined,
        };
      }),
    );
    beginLoad(id, target);
  };

  const step = (delta: -1 | 1) => {
    const target = active.stack[active.at + delta];
    if (target === undefined) return;
    patchTab(active.id, { at: active.at + delta, reload: 0, loading: loads(target), live: undefined });
    beginLoad(active.id, target);
  };

  const reload = () => {
    patchTab(active.id, { reload: active.reload + 1, loading: loads(page), live: undefined });
    beginLoad(active.id, page);
  };

  const stop = () => {
    window.clearTimeout(loadTimers.current.get(active.id));
    patchTab(active.id, { loading: false });
  };

  // ── Tabs ──────────────────────────────────────────────────────────────────
  const selectTab = (id: number) => {
    setActiveId(id);
    setOverview(false);
  };

  const addTab = () => {
    navigate('start', { newTab: true });
    // A new tab hands the keyboard to the address field, except where that would raise a touch keyboard.
    if (!window.matchMedia('(pointer: coarse)').matches) window.setTimeout(() => fieldRef.current?.focus(), 80);
  };

  const closeTab = (id: number) => {
    if (tabs.length === 1) {
      os.closeWindow('safari');
      return;
    }
    prepareFlip(TAB_MOVE);
    const index = tabs.findIndex((tab) => tab.id === id);
    const rest = tabs.filter((tab) => tab.id !== id);
    window.clearTimeout(loadTimers.current.get(id));
    setTabs(rest);
    if (id === activeId) setActiveId((rest[index] ?? rest[index - 1]).id);
  };

  const closeOtherTabs = (id: number) => {
    prepareFlip(TAB_MOVE);
    setTabs((list) => list.filter((tab) => tab.id === id));
    setActiveId(id);
  };

  const duplicateTab = (id: number) => {
    const source = tabs.find((tab) => tab.id === id);
    if (!source) return;
    prepareFlip(TAB_MOVE);
    const copy: Tab = { ...source, id: ++tabSeq, reload: 0, loading: loads(pageOf(source)), live: undefined };
    setTabs((list) => list.flatMap((tab) => (tab.id === id ? [tab, copy] : [tab])));
    setActiveId(copy.id);
    beginLoad(copy.id, pageOf(copy));
  };

  // ── Links opened from elsewhere in the system (Spotlight, Finder, the Dock) ─
  // The launch payload chose the first tab; a later one arrives while Safari is running.
  const seenPayload = useRef(payload);
  const openPayloadRef = useRef<(target: PageId) => void>(() => undefined);
  openPayloadRef.current = (target) => {
    const existing = tabs.find((tab) => pageOf(tab) === target);
    if (existing) selectTab(existing.id);
    // A link from another app opens in a new tab, unless the front tab is an untouched Start Page.
    else navigate(target, { newTab: !(page === 'start' && active.stack.length === 1) });
  };
  useEffect(() => {
    if (payload === seenPayload.current) return;
    seenPayload.current = payload;
    const target = payload ? pageForPayload(payload) : null;
    if (target) openPayloadRef.current(target);
  }, [payload]);

  const closeOverview = useCallback(() => setOverview(false), []);

  const toggleSidebar = () => {
    prepareFlip(sidebar ? SIDEBAR_CLOSE : SIDEBAR_OPEN);
    setSidebar(!sidebar);
  };

  // ── Window title ──────────────────────────────────────────────────────────
  useEffect(() => {
    os.setWindowTitle('safari', info.title);
  }, [info.title]);

  // ── The toolbar's hairline: present once content has scrolled beneath it ──
  const syncScrolled = useCallback(() => {
    const scroller = pagesRef.current?.querySelector('.saf-host.is-active .saf-scroll');
    // The live site scrolls inside its iframe, out of reach: it always gets the line.
    chromeRef.current?.toggleAttribute('data-scrolled', scroller ? scroller.scrollTop > 0 : true);
  }, []);
  useLayoutEffect(syncScrolled);
  useEffect(() => {
    const pages = pagesRef.current;
    if (!pages) return;
    pages.addEventListener('scroll', syncScrolled, { capture: true, passive: true });
    return () => pages.removeEventListener('scroll', syncScrolled, { capture: true });
  }, [syncScrolled]);

  useTabOverview({ rootRef, pagesRef, chromeRef, open: overview, tabCount: tabs.length, isActive, onClose: closeOverview });

  // ── Share ─────────────────────────────────────────────────────────────────
  const shareItems = useMemo<MenuEntry[]>(
    () => [
      { label: 'Copy Link', onSelect: () => void navigator.clipboard?.writeText(info.url).catch(() => undefined) },
      { label: 'Open in Browser', onSelect: () => window.open(info.href, '_blank', 'noopener,noreferrer') },
      { type: 'separator' },
      { label: 'Mail', onSelect: () => os.openApp('mail') },
    ],
    [info.url, info.href],
  );

  const renderPage = (tab: Tab) => {
    const target = pageOf(tab);
    if (target === 'portfolio') {
      return (
        <PortfolioPage
          isFront={isActive}
          onFocusWindow={onFocus}
          onLoaded={() => patchTab(tab.id, { loading: false })}
          onLocation={(live) => patchTab(tab.id, { live })}
        />
      );
    }
    if (target === 'start') return <StartPage onNavigate={navigate} />;
    if (target === 'chainsec') return <ChainSecPage onNavigate={navigate} />;
    if (target === 'github') return <GitHubPage onNavigate={navigate} />;
    if (target === 'ecosystems') return <EcosystemsPage />;
    if (target.startsWith('project:')) return <ProjectPage id={target.slice(8)} onNavigate={navigate} />;
    if (target.startsWith('external:')) return <ExternalPage url={target.slice(9)} />;
    return <NotFoundPage page={target} onNavigate={navigate} />;
  };

  const className = [
    'saf-app',
    sidebar ? 'is-sidebar-open' : '',
    hasTabBar ? 'has-tabbar' : '',
    overview ? 'is-overview' : '',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <div ref={rootRef} className={className}>
      <Sidebar open={sidebar} currentPage={page} onNavigate={navigate} onToggle={toggleSidebar} />
      <div className="saf-scrim" onClick={toggleSidebar} aria-hidden="true" />

      <div className="saf-main">
        <div ref={pagesRef} className="saf-pages">
          {tabs.map((tab) => (
            <div
              key={tab.id}
              className={`saf-host ${tab.id === active.id ? 'is-active' : ''}`}
              inert={tab.id !== active.id || overview}
            >
              <React.Fragment key={`${tab.at}:${pageOf(tab)}:${tab.reload}`}>{renderPage(tab)}</React.Fragment>
            </div>
          ))}

          {overview ? (
            <div className="saf-overview" onClick={() => setOverview(false)}>
              {tabs.map((tab) => {
                const tabInfo = pageInfo(pageOf(tab), tab.live);
                return (
                  <div key={tab.id} className={`saf-ov-cell ${tab.id === active.id ? 'is-current' : ''}`}>
                    <button
                      type="button"
                      className="saf-ov-open"
                      aria-label={`Show ${tabInfo.title}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        selectTab(tab.id);
                      }}
                    />
                    <button
                      type="button"
                      className="saf-ov-close"
                      aria-label={`Close ${tabInfo.title}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        closeTab(tab.id);
                      }}
                    >
                      <X size={11} strokeWidth={2.6} />
                    </button>
                    <div className="saf-ov-label">
                      <SiteIcon icon={tabInfo.icon} size={14} />
                      <span>{tabInfo.title}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : null}
        </div>

        <header ref={chromeRef} className="saf-chrome">
          <div className="saf-toolbar" data-window-drag>
            <div className="saf-tb-group is-leading" data-saf-flip>
              {!sidebar ? (
                <button type="button" className="saf-tb-btn saf-tb-sidebar" onClick={toggleSidebar} aria-label="Show sidebar">
                  <PanelLeft size={17} strokeWidth={1.7} />
                </button>
              ) : null}
              <button type="button" className="saf-tb-btn" onClick={() => step(-1)} disabled={active.at === 0} aria-label="Back">
                <ChevronLeft size={20} strokeWidth={1.9} />
              </button>
              <button
                type="button"
                className="saf-tb-btn"
                onClick={() => step(1)}
                disabled={active.at >= active.stack.length - 1}
                aria-label="Forward"
              >
                <ChevronRight size={20} strokeWidth={1.9} />
              </button>
            </div>

            <AddressField
              ref={fieldRef}
              info={info}
              loading={active.loading}
              onNavigate={(target) => navigate(target)}
              onReload={reload}
              onStop={stop}
            />

            <div className="saf-tb-group is-trailing" data-saf-flip>
              <button
                type="button"
                className="saf-tb-btn"
                disabled={!info.url}
                aria-label="Share"
                aria-haspopup="menu"
                onClick={(e) => {
                  const rect = e.currentTarget.getBoundingClientRect();
                  setShareMenu({ x: rect.left - 8, y: rect.bottom + 6 });
                }}
              >
                <Share size={16} strokeWidth={1.7} />
              </button>
              <button type="button" className="saf-tb-btn" onClick={addTab} aria-label="New tab">
                <Plus size={18} strokeWidth={1.8} />
              </button>
              <button
                type="button"
                className={`saf-tb-btn ${overview ? 'is-on' : ''}`}
                onClick={() => setOverview(!overview)}
                aria-label="Show tab overview"
                aria-pressed={overview}
              >
                <Copy size={16} strokeWidth={1.7} />
              </button>
            </div>
          </div>

          {hasTabBar ? (
            <TabBar
              tabs={tabs.map((tab) => ({ id: tab.id, info: pageInfo(pageOf(tab), tab.live) }))}
              activeId={active.id}
              onSelect={selectTab}
              onClose={closeTab}
              onCloseOthers={closeOtherTabs}
              onDuplicate={duplicateTab}
              onNewTab={addTab}
            />
          ) : null}
        </header>
      </div>

      {shareMenu ? (
        <Menu items={shareItems} x={shareMenu.x} y={shareMenu.y} onClose={() => setShareMenu(null)} label="Share" />
      ) : null}
    </div>
  );
};
