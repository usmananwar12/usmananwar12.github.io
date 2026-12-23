import '../styles/apps/security.css';
import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ArrowUpRight, ChevronDown, Crosshair, Flag, Gauge, PanelLeft, Search, Trophy, Workflow, X } from 'lucide-react';
import { Menu } from '../components/ui/Menu';
import { SPRING, animate } from '../os/motion';
import { os } from '../os/store';
import { FindingsView } from './security/Findings';
import { SECTION_LABEL, SectionId, TOTAL_FINDINGS, paymate } from './security/data';
import { CHAINSEC_URL, FocusView, OverviewView, PipelineView, PlatformsView } from './security/sections';

const GROUPS: { title: string; items: { id: SectionId; icon: React.ReactNode; badge?: number }[] }[] = [
  {
    title: paymate.target,
    items: [
      { id: 'overview', icon: <Gauge size={16} strokeWidth={1.75} /> },
      { id: 'findings', icon: <Flag size={16} strokeWidth={1.75} />, badge: TOTAL_FINDINGS },
    ],
  },
  { title: 'ChainSec', items: [{ id: 'pipeline', icon: <Workflow size={16} strokeWidth={1.75} /> }] },
  {
    title: 'Research',
    items: [
      { id: 'focus', icon: <Crosshair size={16} strokeWidth={1.75} /> },
      { id: 'platforms', icon: <Trophy size={16} strokeWidth={1.75} /> },
    ],
  },
];

const SECTION_IDS = GROUPS.flatMap((g) => g.items.map((i) => i.id));
const SIDEBAR_WIDTH = 216;
/** Below this width the sidebar lies over the content instead of beside it. */
const COMPACT_WIDTH = 680;

export const SecurityApp: React.FC = () => {
  const [section, setSection] = useState<SectionId>('overview');
  const [sidebarOpen, setSidebarOpen] = useState(() => window.innerWidth > 768);
  const [query, setQuery] = useState('');
  const [menu, setMenu] = useState<{ x: number; y: number } | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const shownOpen = useRef(sidebarOpen);

  const isCompact = () => (rootRef.current?.clientWidth ?? 1000) < COMPACT_WIDTH;

  useEffect(() => {
    os.setWindowTitle('security', `ChainSec — ${SECTION_LABEL[section]}`);
    scrollRef.current?.scrollTo({ top: 0 });
  }, [section]);

  // The sidebar slides on its own transition; the content pane, which has just
  // snapped to its new width, glides from where it was so the two move as one.
  useLayoutEffect(() => {
    if (shownOpen.current === sidebarOpen) return;
    shownOpen.current = sidebarOpen;
    const content = contentRef.current;
    if (!content || isCompact()) return;
    const from = sidebarOpen ? -SIDEBAR_WIDTH : SIDEBAR_WIDTH;
    void animate(content, [{ transform: `translateX(${from}px)` }, { transform: 'translateX(0)' }], {
      duration: SPRING.smooth.duration,
      easing: SPRING.smooth.easing,
    });
  }, [sidebarOpen]);

  // A window dragged too narrow for two columns puts the sidebar away, and brings it back
  // when there is room again, as a split view does.
  const tuckedAway = useRef(false);
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    let wasCompact = root.clientWidth < COMPACT_WIDTH;
    const observer = new ResizeObserver(() => {
      const compact = root.clientWidth < COMPACT_WIDTH;
      if (compact === wasCompact) return;
      wasCompact = compact;
      if (compact) {
        setSidebarOpen((isOpen) => {
          tuckedAway.current = isOpen;
          return false;
        });
      } else if (tuckedAway.current) {
        tuckedAway.current = false;
        setSidebarOpen(true);
      }
    });
    observer.observe(root);
    return () => observer.disconnect();
  }, []);

  const open = (id: SectionId) => {
    setSection(id);
    if (isCompact()) setSidebarOpen(false);
  };

  const onSearch = (value: string) => {
    setQuery(value);
    if (value.trim() && section !== 'findings') setSection('findings');
  };

  const onSidebarKeyDown = (e: React.KeyboardEvent) => {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    e.preventDefault();
    const at = SECTION_IDS.indexOf(section);
    const next = SECTION_IDS[Math.max(0, Math.min(SECTION_IDS.length - 1, at + (e.key === 'ArrowDown' ? 1 : -1)))];
    setSection(next);
  };

  const toggle = (
    <button
      type="button"
      className="cs-tool"
      aria-label={sidebarOpen ? 'Hide Sidebar' : 'Show Sidebar'}
      aria-pressed={sidebarOpen}
      onClick={() => setSidebarOpen((v) => !v)}
    >
      <PanelLeft size={17} strokeWidth={1.6} />
    </button>
  );

  return (
    <div ref={rootRef} className={`cs ${sidebarOpen ? '' : 'is-collapsed'}`}>
      <nav className="cs-sidebar" aria-label="Sections" inert={!sidebarOpen}>
        <div className="cs-sidebar-top" data-window-drag>
          {toggle}
        </div>
        <div className="cs-sidebar-scroll" role="listbox" aria-label="Sections" tabIndex={0} onKeyDown={onSidebarKeyDown}>
          {GROUPS.map((group) => (
            <React.Fragment key={group.title}>
              <h6>{group.title}</h6>
              {group.items.map((item) => (
                <div
                  key={item.id}
                  role="option"
                  aria-selected={section === item.id}
                  className={`cs-side-row ${section === item.id ? 'is-active' : ''}`}
                  onClick={() => open(item.id)}
                >
                  <span className="cs-side-icon">{item.icon}</span>
                  <span className="cs-side-label">{SECTION_LABEL[item.id]}</span>
                  {item.badge ? <span className="cs-side-badge">{item.badge}</span> : null}
                </div>
              ))}
            </React.Fragment>
          ))}
        </div>
      </nav>

      {/* On a narrow window the open sidebar covers the content: a click outside puts it away. */}
      <div className="cs-scrim" onClick={() => setSidebarOpen(false)} aria-hidden="true" />

      <div ref={contentRef} className="cs-content">
        <header className="cs-toolbar" data-window-drag>
          <div className="cs-toolbar-lead">{toggle}</div>
          <div className="cs-title">
            <strong>ChainSec</strong>
            <button
              type="button"
              className="cs-title-section"
              aria-label="Go to section"
              onClick={(e) => {
                const rect = e.currentTarget.getBoundingClientRect();
                setMenu({ x: rect.left - 8, y: rect.bottom + 4 });
              }}
            >
              <span>{SECTION_LABEL[section]}</span>
              <ChevronDown size={11} strokeWidth={2.4} />
            </button>
          </div>
          <div className="cs-toolbar-trail">
            <a className="cs-tool is-labelled" href={CHAINSEC_URL} target="_blank" rel="noopener noreferrer" aria-label="ChainSec on GitHub">
              <span>GitHub</span>
              <ArrowUpRight size={14} strokeWidth={1.9} />
            </a>
            <label className="cs-search">
              <Search size={13} strokeWidth={2.2} />
              <input
                value={query}
                onChange={(e) => onSearch(e.target.value)}
                onKeyDown={(e) => e.key === 'Escape' && setQuery('')}
                placeholder="Search"
                aria-label="Search findings"
                spellCheck={false}
              />
              {query ? (
                <button type="button" className="cs-search-clear" aria-label="Clear search" onClick={() => setQuery('')}>
                  <X size={10} strokeWidth={3} />
                </button>
              ) : null}
            </label>
          </div>
        </header>

        <div ref={scrollRef} className={`cs-view ${section === 'findings' ? 'is-fixed' : ''}`}>
          <div key={section} className="cs-view-inner">
            {section === 'overview' ? (
              <OverviewView onOpen={open} />
            ) : section === 'findings' ? (
              <FindingsView query={query} />
            ) : section === 'pipeline' ? (
              <PipelineView />
            ) : section === 'focus' ? (
              <FocusView />
            ) : (
              <PlatformsView />
            )}
          </div>
        </div>
      </div>

      {menu ? (
        <Menu
          x={menu.x}
          y={menu.y}
          label="Sections"
          onClose={() => setMenu(null)}
          items={GROUPS.flatMap((group, i) => [
            ...(i > 0 ? [{ type: 'separator' as const }] : []),
            { type: 'header' as const, label: group.title },
            ...group.items.map((item) => ({
              label: SECTION_LABEL[item.id],
              checked: section === item.id,
              onSelect: () => open(item.id),
            })),
          ])}
        />
      ) : null}
    </div>
  );
};
