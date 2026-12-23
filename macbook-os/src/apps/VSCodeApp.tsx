import '../styles/apps/vscode.css';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Bell,
  Blocks,
  BugPlay,
  ChevronRight,
  CircleUserRound,
  CircleX,
  Code,
  Columns2,
  Ellipsis,
  Files,
  GitBranch,
  RefreshCw,
  Search,
  Settings,
  TriangleAlert,
  X,
} from 'lucide-react';
import { Menu, MenuEntry } from '../components/ui/Menu';
import { profile } from '../data/portfolio';
import { os, useActiveAppId, useOS } from '../os/store';
import { Editor, EditorHandle, diffLines } from './vscode/Editor';
import { QuickOpen } from './vscode/QuickOpen';
import { ReadmePreview } from './vscode/Readme';
import { ExplorerView, ExtensionsView, OutlineList, RunView, ScmView, SearchView, SideViewId } from './vscode/SideViews';
import { CodeWatermark, FileTypeIcon, PreviewGlyph, RemoteGlyph, SymbolGlyph } from './vscode/icons';
import { outline } from './vscode/tokenize';
import { ALL_FOLDER_KEYS, FILE_IDS, FILES, FileId, WORKSPACE_NAME, buildTree, filePath, isFileId } from './vscode/workspace';

interface VSCodeAppProps {
  payload?: string;
}

interface Tab {
  id: FileId;
  /** A preview tab (italic title) is replaced by the next file opened with a single click. */
  pinned: boolean;
}

interface MenuState {
  x: number;
  y: number;
  items: MenuEntry[];
}

const ACTIVITIES: { id: SideViewId; label: string; shortcut: string; icon: React.ReactNode }[] = [
  { id: 'explorer', label: 'Explorer', shortcut: '⇧⌘E', icon: <Files size={24} strokeWidth={1.25} /> },
  { id: 'search', label: 'Search', shortcut: '⇧⌘F', icon: <Search size={24} strokeWidth={1.25} /> },
  { id: 'scm', label: 'Source Control', shortcut: '⌃⇧G', icon: <GitBranch size={24} strokeWidth={1.25} /> },
  { id: 'run', label: 'Run and Debug', shortcut: '⇧⌘D', icon: <BugPlay size={24} strokeWidth={1.25} /> },
  { id: 'extensions', label: 'Extensions', shortcut: '⇧⌘X', icon: <Blocks size={24} strokeWidth={1.25} /> },
];

const PANEL_TABS = ['Problems', 'Output', 'Debug Console', 'Terminal', 'Ports'] as const;
type PanelTab = (typeof PANEL_TABS)[number];

/** The three layout toggles at the right of the title bar. The lit region is filled while that part is showing. */
const LayoutGlyph: React.FC<{ part: 'left' | 'bottom' | 'right'; on: boolean }> = ({ part, on }) => (
  <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" aria-hidden="true">
    <rect x="1.5" y="2.5" width="13" height="11" rx="1.5" />
    {part === 'left' ? (
      <path d="M5.5 2.5v11" />
    ) : part === 'right' ? (
      <path d="M10.5 2.5v11" />
    ) : (
      <path d="M1.5 9.5h13" />
    )}
    {on ? (
      <path
        fill="currentColor"
        stroke="none"
        d={part === 'left' ? 'M2 3.5h3.5v9H2z' : part === 'right' ? 'M10.5 3.5H14v9h-3.5z' : 'M2 9.5h12V13H2z'}
      />
    ) : null}
  </svg>
);

const initialContents = () =>
  Object.fromEntries(FILE_IDS.map((id) => [id, FILES[id].content])) as Record<FileId, string>;

/** The last commit. The working tree is one small edit ahead of it, as a real checkout usually is. */
const initialHead = (): Record<FileId, string> => ({
  ...initialContents(),
  chainsec: FILES.chainsec.content.replace('"preview",\n    "stellar_soroban": "planned"', '"preview"'),
});

export const VSCodeApp: React.FC<VSCodeAppProps> = ({ payload }) => {
  const theme = useOS((s) => s.theme);
  const isFrontmost = useActiveAppId() === 'vscode';

  const [tabs, setTabs] = useState<Tab[]>([
    { id: 'stack', pinned: true },
    { id: 'paymate', pinned: true },
  ]);
  const [activeId, setActiveId] = useState<FileId | null>('stack');
  const [history, setHistory] = useState<{ stack: FileId[]; index: number }>({ stack: ['stack'], index: 0 });
  const [readmeSource, setReadmeSource] = useState(false);

  const [contents, setContents] = useState(initialContents);
  const [saved, setSaved] = useState(initialContents);
  const [head, setHead] = useState(initialHead);
  const [ahead, setAhead] = useState(0);

  const [sideView, setSideView] = useState<SideViewId>('explorer');
  const [sideOpen, setSideOpen] = useState(() => window.innerWidth > 768);
  const [panelOpen, setPanelOpen] = useState(false);
  const [panelTab, setPanelTab] = useState<PanelTab>('Terminal');
  const [auxOpen, setAuxOpen] = useState(false);
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(() => new Set(ALL_FOLDER_KEYS));
  const [quickOpen, setQuickOpen] = useState(false);
  const [menu, setMenu] = useState<MenuState | null>(null);

  const rootRef = useRef<HTMLDivElement>(null);
  const editorRef = useRef<EditorHandle>(null);
  const cursorRef = useRef<HTMLSpanElement>(null);
  const pendingReveal = useRef<{ id: FileId; line: number; column: number; length: number } | null>(null);
  /** Set when an action should leave the keyboard in the editor once it has rendered. */
  const wantsEditorFocus = useRef(false);
  const tablistRef = useRef<HTMLDivElement>(null);
  const [searchFocus, setSearchFocus] = useState(0);

  const tree = useMemo(buildTree, []);
  const active = activeId ? FILES[activeId] : null;
  const showsPreview = activeId === 'stack' && !readmeSource;

  const dirty = useMemo(() => new Set(FILE_IDS.filter((id) => contents[id] !== saved[id])), [contents, saved]);
  const modifiedList = useMemo(() => FILE_IDS.filter((id) => saved[id] !== head[id]), [saved, head]);
  const modified = useMemo(() => new Set(modifiedList), [modifiedList]);
  const symbols = useMemo(
    () => (active && !showsPreview ? outline(contents[active.id], active.language) : []),
    [active, showsPreview, contents],
  );
  const diff = useMemo(
    () => (active ? diffLines(head[active.id], contents[active.id]) : []),
    [active, head, contents],
  );

  /** The side bar floats over the editor when the window is narrow, so picking a file dismisses it. */
  const isCompact = () => (rootRef.current?.clientWidth ?? 1000) < 620;

  // ── Tabs and navigation ──────────────────────────────────────────────────
  const activate = useCallback((id: FileId, record = true) => {
    setActiveId(id);
    if (record) {
      setHistory((h) => {
        if (h.stack[h.index] === id) return h;
        const stack = [...h.stack.slice(0, h.index + 1), id];
        return { stack, index: stack.length - 1 };
      });
    }
  }, []);

  const openFile = useCallback(
    (id: FileId, pin: boolean, record = true) => {
      setTabs((prev) => {
        const existing = prev.find((t) => t.id === id);
        if (existing) return pin && !existing.pinned ? prev.map((t) => (t.id === id ? { ...t, pinned: true } : t)) : prev;
        if (!pin) {
          const previewAt = prev.findIndex((t) => !t.pinned);
          if (previewAt !== -1) return prev.map((t, i) => (i === previewAt ? { id, pinned: false } : t));
        }
        return [...prev, { id, pinned: pin }];
      });
      activate(id, record);
    },
    [activate],
  );

  const closeTabs = (ids: FileId[]) => {
    const next = tabs.filter((t) => !ids.includes(t.id));
    if (activeId && ids.includes(activeId)) {
      const at = tabs.findIndex((t) => t.id === activeId);
      const neighbour = next[Math.min(at, next.length - 1)];
      setActiveId(neighbour ? neighbour.id : null);
    }
    setTabs(next);
    // Closing discards unsaved edits, as "Don't Save" would.
    setContents((c) => {
      const reverted = { ...c };
      ids.forEach((id) => (reverted[id] = saved[id]));
      return reverted;
    });
  };

  const step = (dir: 1 | -1) => {
    const index = history.index + dir;
    const id = history.stack[index];
    if (!id) return;
    setHistory((h) => ({ ...h, index }));
    openFile(id, false, false);
  };

  // A deep link (Spotlight, Finder) opens the file it names.
  useEffect(() => {
    if (isFileId(payload)) openFile(payload, true);
  }, [payload, openFile]);

  useEffect(() => {
    os.setWindowTitle('vscode', active ? `${active.name} — ${WORKSPACE_NAME}` : WORKSPACE_NAME);
  }, [active]);

  // A jump (search result, outline) lands once the right editor is mounted.
  useEffect(() => {
    const jump = pendingReveal.current;
    if (jump && jump.id === activeId && !showsPreview) {
      pendingReveal.current = null;
      wantsEditorFocus.current = false;
      editorRef.current?.reveal(jump.line, jump.column, jump.length);
    } else if (wantsEditorFocus.current) {
      wantsEditorFocus.current = false;
      if (!window.matchMedia('(pointer: coarse)').matches) editorRef.current?.focus();
    }
  });

  // The active tab is always in view, however many are open and however narrow the group becomes.
  useEffect(() => {
    const list = tablistRef.current;
    if (!list) return;
    const reveal = () => {
      const tab = list.querySelector<HTMLElement>('.vsc-tab.is-active');
      if (!tab) return;
      const left = tab.offsetLeft - list.offsetLeft;
      if (left < list.scrollLeft) list.scrollLeft = left;
      else if (left + tab.offsetWidth > list.scrollLeft + list.clientWidth) list.scrollLeft = left + tab.offsetWidth - list.clientWidth;
    };
    reveal();
    const observer = new ResizeObserver(reveal);
    observer.observe(list);
    return () => observer.disconnect();
  }, [activeId, tabs]);

  const revealIn = (id: FileId, line: number, column = 0, length = 0) => {
    pendingReveal.current = { id, line, column, length };
    if (id === 'stack') setReadmeSource(true);
    openFile(id, true);
    if (isCompact()) setSideOpen(false);
  };

  // ── Editing ──────────────────────────────────────────────────────────────
  const onEdit = useCallback(
    (text: string) => {
      if (!activeId) return;
      setContents((c) => ({ ...c, [activeId]: text }));
      setTabs((prev) => (prev.some((t) => t.id === activeId && !t.pinned) ? prev.map((t) => (t.id === activeId ? { ...t, pinned: true } : t)) : prev));
    },
    [activeId],
  );

  const save = useCallback(() => {
    if (activeId) setSaved((s) => ({ ...s, [activeId]: contents[activeId] }));
  }, [activeId, contents]);

  const onCursor = useCallback((line: number, column: number, selected: number) => {
    if (cursorRef.current) {
      cursorRef.current.textContent = `Ln ${line + 1}, Col ${column + 1}${selected ? ` (${selected} selected)` : ''}`;
    }
  }, []);

  /** Dismissing Go to File hands the keyboard back to the editor it was opened over. */
  const closeQuickOpen = useCallback((byKeyboard: boolean) => {
    wantsEditorFocus.current = byKeyboard;
    setQuickOpen(false);
  }, []);

  // ── Layout ───────────────────────────────────────────────────────────────
  const pickActivity = (id: SideViewId) => {
    if (sideOpen && sideView === id) setSideOpen(false);
    else {
      setSideView(id);
      setSideOpen(true);
      if (id === 'search') setSearchFocus((n) => n + 1);
    }
  };

  // Workbench shortcuts, only while Code is the frontmost app.
  useEffect(() => {
    if (!isFrontmost) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey) || e.altKey) return;
      const state = os.get();
      if (state.overlay || state.power !== 'desktop') return;
      const key = e.key.toLowerCase();
      const show = (view: SideViewId) => {
        setSideView(view);
        setSideOpen(true);
        if (view === 'search') setSearchFocus((n) => n + 1);
      };
      if (!e.shiftKey && key === 'p') setQuickOpen(true);
      else if (!e.shiftKey && key === 'b') setSideOpen((v) => !v);
      else if (!e.shiftKey && key === 'j') setPanelOpen((v) => !v);
      else if (e.shiftKey && key === 'e') show('explorer');
      else if (e.shiftKey && key === 'f') show('search');
      else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isFrontmost]);

  /** Drag the side bar's edge. Width is written to a CSS variable, never to React state. */
  const startSash = (e: React.PointerEvent<HTMLDivElement>) => {
    const root = rootRef.current;
    if (!root) return;
    const sash = e.currentTarget;
    const side = sash.parentElement as HTMLElement;
    const startX = e.clientX;
    const startWidth = side.getBoundingClientRect().width;
    sash.setPointerCapture(e.pointerId);
    sash.classList.add('is-dragging');
    const move = (ev: PointerEvent) => {
      const width = Math.max(170, Math.min(root.clientWidth * 0.6, startWidth + ev.clientX - startX));
      root.style.setProperty('--vsc-side-w', `${width}px`);
    };
    const up = () => {
      sash.classList.remove('is-dragging');
      sash.removeEventListener('pointermove', move);
      sash.removeEventListener('pointerup', up);
      sash.removeEventListener('pointercancel', up);
    };
    sash.addEventListener('pointermove', move);
    sash.addEventListener('pointerup', up);
    sash.addEventListener('pointercancel', up);
  };

  // ── Menus ────────────────────────────────────────────────────────────────
  const openMenuBelow = (e: React.MouseEvent, items: MenuEntry[], above = false) => {
    const rect = e.currentTarget.getBoundingClientRect();
    // The Menu keeps itself on screen; this estimate only decides where its bottom edge aims.
    const height = items.reduce((sum, item) => sum + (item.type === 'separator' ? 11 : 24), 10);
    setMenu({ x: above ? rect.right + 2 : rect.left, y: above ? rect.bottom - height : rect.bottom + 4, items });
  };

  const fileMenu = (id: FileId, isTab: boolean): MenuEntry[] => [
    ...(isTab
      ? ([
          { label: 'Close', shortcut: '⌘W', onSelect: () => closeTabs([id]) },
          { label: 'Close Others', shortcut: '⌥⌘T', disabled: tabs.length < 2, onSelect: () => closeTabs(tabs.filter((t) => t.id !== id).map((t) => t.id)) },
          { label: 'Close All', shortcut: '⌘K ⌘W', onSelect: () => closeTabs(tabs.map((t) => t.id)) },
          { type: 'separator' },
          { label: 'Keep Open', shortcut: '⌘K ↩', disabled: tabs.find((t) => t.id === id)?.pinned, onSelect: () => openFile(id, true) },
        ] as MenuEntry[])
      : ([
          { label: 'Open', onSelect: () => openFile(id, true) },
          { label: 'Open to the Side', shortcut: '⌃↩', disabled: true },
        ] as MenuEntry[])),
    { type: 'separator' },
    { label: 'Reveal in Finder', shortcut: '⌥⌘R', onSelect: () => os.openApp('finder') },
    { label: 'Copy Path', shortcut: '⌥⌘C', onSelect: () => void navigator.clipboard?.writeText(`~/${WORKSPACE_NAME}/${filePath(id)}`).catch(() => undefined) },
    { label: 'Copy Relative Path', shortcut: '⌥⇧⌘C', onSelect: () => void navigator.clipboard?.writeText(filePath(id)).catch(() => undefined) },
  ];

  const manageMenu: MenuEntry[] = [
    { label: 'Command Palette…', shortcut: '⇧⌘P', onSelect: () => setQuickOpen(true) },
    { type: 'separator' },
    { label: 'Settings', shortcut: '⌘,', onSelect: () => os.openApp('settings') },
    { label: 'Extensions', shortcut: '⇧⌘X', onSelect: () => pickActivity('extensions') },
    {
      label: 'Themes',
      submenu: [
        { label: 'Dark Modern', checked: theme === 'dark', onSelect: () => os.setTheme('dark') },
        { label: 'Light Modern', checked: theme === 'light', onSelect: () => os.setTheme('light') },
      ],
    },
    { type: 'separator' },
    { label: 'Check for Updates…', disabled: true },
  ];

  const accountMenu: MenuEntry[] = [
    { type: 'header', label: `${profile.name} (GitHub)` },
    { label: 'Open GitHub Profile', onSelect: () => window.open(profile.links.github, '_blank', 'noopener,noreferrer') },
    { type: 'separator' },
    { label: 'Turn on Settings Sync…', disabled: true },
  ];

  const tabLabel = (id: FileId) => (id === 'stack' && !readmeSource ? `Preview ${FILES[id].name}` : FILES[id].name);

  return (
    <div ref={rootRef} className={`vsc ${isFrontmost ? '' : 'is-blurred'}`}>
      {/* Title bar: the window's drag area, with the command centre in the middle. */}
      <header className="vsc-titlebar" data-window-drag>
        <div className="vsc-title-center">
          <button type="button" className="vsc-icon-btn" aria-label="Go Back" disabled={history.index <= 0} onClick={() => step(-1)}>
            <ArrowLeft size={16} strokeWidth={1.5} />
          </button>
          <button
            type="button"
            className="vsc-icon-btn"
            aria-label="Go Forward"
            disabled={history.index >= history.stack.length - 1}
            onClick={() => step(1)}
          >
            <ArrowRight size={16} strokeWidth={1.5} />
          </button>
          <button type="button" className="vsc-command-center" onClick={() => setQuickOpen(true)} aria-label={`Search ${WORKSPACE_NAME}`}>
            <Search size={13} strokeWidth={1.75} />
            <span>{WORKSPACE_NAME}</span>
          </button>
        </div>
        <div className="vsc-layout-controls">
          <button type="button" className="vsc-icon-btn" aria-label="Toggle Primary Side Bar" aria-pressed={sideOpen} onClick={() => setSideOpen((v) => !v)}>
            <LayoutGlyph part="left" on={sideOpen} />
          </button>
          <button type="button" className="vsc-icon-btn" aria-label="Toggle Panel" aria-pressed={panelOpen} onClick={() => setPanelOpen((v) => !v)}>
            <LayoutGlyph part="bottom" on={panelOpen} />
          </button>
          <button type="button" className="vsc-icon-btn" aria-label="Toggle Secondary Side Bar" aria-pressed={auxOpen} onClick={() => setAuxOpen((v) => !v)}>
            <LayoutGlyph part="right" on={auxOpen} />
          </button>
        </div>
      </header>

      <div className="vsc-workbench">
        <nav className="vsc-activity" aria-label="Activity Bar">
          <div className="vsc-activity-group">
            {ACTIVITIES.map((item) => (
              <button
                key={item.id}
                type="button"
                className={`vsc-activity-btn ${sideOpen && sideView === item.id ? 'is-active' : ''}`}
                aria-label={`${item.label} (${item.shortcut})`}
                aria-pressed={sideOpen && sideView === item.id}
                onClick={() => pickActivity(item.id)}
              >
                {item.icon}
                {item.id === 'scm' && modifiedList.length > 0 ? <span className="vsc-badge">{modifiedList.length}</span> : null}
              </button>
            ))}
          </div>
          <div className="vsc-activity-group">
            <button type="button" className="vsc-activity-btn" aria-label="Accounts" onClick={(e) => openMenuBelow(e, accountMenu, true)}>
              <CircleUserRound size={24} strokeWidth={1.25} />
            </button>
            <button type="button" className="vsc-activity-btn" aria-label="Manage" onClick={(e) => openMenuBelow(e, manageMenu, true)}>
              <Settings size={24} strokeWidth={1.25} />
            </button>
          </div>
        </nav>

        {sideOpen ? (
          <aside className="vsc-side" aria-label={ACTIVITIES.find((a) => a.id === sideView)?.label}>
            {sideView === 'explorer' ? (
              <ExplorerView
                tree={tree}
                expanded={expanded}
                activeId={activeId}
                dirty={dirty}
                modified={modified}
                symbols={symbols}
                onToggleFolder={(key) =>
                  setExpanded((prev) => {
                    const next = new Set(prev);
                    if (!next.delete(key)) next.add(key);
                    return next;
                  })
                }
                onCollapseAll={() => setExpanded(new Set())}
                onOpen={(id, pin) => {
                  // A single click previews and leaves the keyboard in the tree; opening for good moves it to the editor.
                  wantsEditorFocus.current = pin;
                  openFile(id, pin);
                  if (isCompact()) setSideOpen(false);
                }}
                onReveal={(line) => activeId && revealIn(activeId, line)}
                onFileMenu={(id, x, y) => setMenu({ x, y, items: fileMenu(id, false) })}
              />
            ) : sideView === 'search' ? (
              <SearchView contents={contents} focusRequest={searchFocus} onOpenMatch={revealIn} />
            ) : sideView === 'scm' ? (
              <ScmView
                modified={modifiedList}
                ahead={ahead}
                onOpen={(id) => revealIn(id, Math.max(0, diffLines(head[id], contents[id]).findIndex(Boolean)))}
                onCommit={() => {
                  setHead(saved);
                  setAhead((n) => n + 1);
                }}
                onSync={() => setAhead(0)}
              />
            ) : sideView === 'run' ? (
              <RunView />
            ) : (
              <ExtensionsView />
            )}
            <div className="vsc-sash" onPointerDown={startSash} />
          </aside>
        ) : null}

        <main className="vsc-main">
          <div className="vsc-group">
            {tabs.length > 0 ? (
              <div className="vsc-tabs">
                <div ref={tablistRef} className="vsc-tablist" role="tablist">
                  {tabs.map((tab) => {
                    const file = FILES[tab.id];
                    const isActive = tab.id === activeId;
                    const isDirty = dirty.has(tab.id);
                    return (
                      <div
                        key={tab.id}
                        role="tab"
                        tabIndex={0}
                        aria-selected={isActive}
                        className={`vsc-tab ${isActive ? 'is-active' : ''} ${tab.pinned ? '' : 'is-preview'} ${isDirty ? 'is-dirty' : ''} ${
                          modified.has(tab.id) ? 'is-modified' : ''
                        }`}
                        onPointerDown={(e) => {
                          if (e.button === 0) activate(tab.id);
                        }}
                        onAuxClick={(e) => {
                          if (e.button === 1) closeTabs([tab.id]);
                        }}
                        onDoubleClick={() => openFile(tab.id, true)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') activate(tab.id);
                        }}
                        onContextMenu={(e) => {
                          e.preventDefault();
                          setMenu({ x: e.clientX, y: e.clientY, items: fileMenu(tab.id, true) });
                        }}
                      >
                        {tab.id === 'stack' && !readmeSource ? <PreviewGlyph /> : <FileTypeIcon language={file.language} />}
                        <span className="vsc-tab-label">{tabLabel(tab.id)}</span>
                        <button
                          type="button"
                          className="vsc-tab-close"
                          aria-label={`Close ${file.name}`}
                          onPointerDown={(e) => e.stopPropagation()}
                          onClick={() => closeTabs([tab.id])}
                        >
                          <span className="vsc-tab-dot" />
                          <X size={16} strokeWidth={1.25} />
                        </button>
                      </div>
                    );
                  })}
                </div>
                <div className="vsc-tab-actions">
                  {activeId === 'stack' ? (
                    <button
                      type="button"
                      className="vsc-icon-btn"
                      aria-label={readmeSource ? 'Open Preview' : 'Show Source'}
                      onClick={() => setReadmeSource((v) => !v)}
                    >
                      {readmeSource ? <PreviewGlyph /> : <Code size={16} strokeWidth={1.5} />}
                    </button>
                  ) : null}
                  <button type="button" className="vsc-icon-btn" aria-label="Split Editor Right" disabled>
                    <Columns2 size={16} strokeWidth={1.5} />
                  </button>
                  <button
                    type="button"
                    className="vsc-icon-btn"
                    aria-label="More Actions"
                    onClick={(e) =>
                      openMenuBelow(e, [
                        { label: 'Close All', shortcut: '⌘K ⌘W', onSelect: () => closeTabs(tabs.map((t) => t.id)) },
                        { label: 'Close Saved', shortcut: '⌘K U', onSelect: () => closeTabs(tabs.filter((t) => !dirty.has(t.id)).map((t) => t.id)) },
                      ])
                    }
                  >
                    <Ellipsis size={16} strokeWidth={1.5} />
                  </button>
                </div>
              </div>
            ) : null}

            {active && !showsPreview ? (
              <div className="vsc-breadcrumbs" aria-label="Breadcrumbs">
                {active.path.map((segment) => (
                  <React.Fragment key={segment}>
                    <span className="vsc-crumb">{segment}</span>
                    <ChevronRight size={14} strokeWidth={1.5} className="vsc-crumb-sep" />
                  </React.Fragment>
                ))}
                <span className="vsc-crumb">
                  <FileTypeIcon language={active.language} />
                  {active.name}
                </span>
                {active.symbol ? (
                  <>
                    <ChevronRight size={14} strokeWidth={1.5} className="vsc-crumb-sep" />
                    <span className="vsc-crumb">
                      <SymbolGlyph kind="class" />
                      {active.symbol}
                    </span>
                  </>
                ) : null}
              </div>
            ) : null}

            <div className="vsc-editor-area">
              {!active ? (
                <div className="vsc-watermark">
                  <CodeWatermark />
                  <dl>
                    <dt>Show All Commands</dt>
                    <dd><kbd>⇧</kbd><kbd>⌘</kbd><kbd>P</kbd></dd>
                    <dt>Go to File</dt>
                    <dd><kbd>⌘</kbd><kbd>P</kbd></dd>
                    <dt>Find in Files</dt>
                    <dd><kbd>⇧</kbd><kbd>⌘</kbd><kbd>F</kbd></dd>
                    <dt>Toggle Panel</dt>
                    <dd><kbd>⌘</kbd><kbd>J</kbd></dd>
                  </dl>
                </div>
              ) : showsPreview ? (
                <ReadmePreview />
              ) : (
                <Editor
                  ref={editorRef}
                  docKey={active.id}
                  language={active.language}
                  content={contents[active.id]}
                  minimap
                  diff={diff}
                  onChange={onEdit}
                  onSave={save}
                  onCursor={onCursor}
                />
              )}
              {quickOpen ? (
                <QuickOpen
                  recent={[...new Set([...history.stack].reverse()), ...FILE_IDS].filter((id, i, all) => all.indexOf(id) === i)}
                  onPick={(id) => {
                    wantsEditorFocus.current = true;
                    setQuickOpen(false);
                    openFile(id, true);
                  }}
                  onClose={closeQuickOpen}
                />
              ) : null}
            </div>
          </div>

          {panelOpen ? (
            <section className="vsc-panel" aria-label="Panel">
              <div className="vsc-panel-head">
                <div className="vsc-panel-tabs" role="tablist">
                  {PANEL_TABS.map((name) => (
                    <button
                      key={name}
                      type="button"
                      role="tab"
                      aria-selected={panelTab === name}
                      className={`vsc-panel-tab ${panelTab === name ? 'is-active' : ''}`}
                      onClick={() => setPanelTab(name)}
                    >
                      {name}
                    </button>
                  ))}
                </div>
                <button type="button" className="vsc-icon-btn" aria-label="Hide Panel" onClick={() => setPanelOpen(false)}>
                  <X size={16} strokeWidth={1.5} />
                </button>
              </div>
              <div className="vsc-panel-body">
                {panelTab === 'Terminal' ? (
                  <pre className="vsc-terminal">
                    <span className="vsc-term-host">{profile.username}@{profile.hostname}</span> {WORKSPACE_NAME} % <i className="vsc-term-cursor" />
                  </pre>
                ) : panelTab === 'Problems' ? (
                  <p className="vsc-empty">No problems have been detected in the workspace.</p>
                ) : panelTab === 'Ports' ? (
                  <p className="vsc-empty">No forwarded ports. Forward a port to access your locally running services over the internet.</p>
                ) : (
                  <p className="vsc-empty">{panelTab === 'Output' ? 'No output yet.' : 'Start a debug session to evaluate expressions.'}</p>
                )}
              </div>
            </section>
          ) : null}
        </main>

        {auxOpen ? (
          <aside className="vsc-aux" aria-label="Secondary Side Bar">
            <div className="vsc-view-title">
              <h2>Outline</h2>
              <div className="vsc-view-actions">
                <button type="button" className="vsc-icon-btn" aria-label="Close Secondary Side Bar" onClick={() => setAuxOpen(false)}>
                  <X size={16} strokeWidth={1.5} />
                </button>
              </div>
            </div>
            <OutlineList symbols={symbols} onReveal={(line) => activeId && revealIn(activeId, line)} />
          </aside>
        ) : null}
      </div>

      <footer className="vsc-status">
        <div className="vsc-status-side">
          <button type="button" className="vsc-status-item is-remote" aria-label="Open a Remote Window">
            <RemoteGlyph />
          </button>
          <button type="button" className="vsc-status-item" aria-label="Source Control" onClick={() => pickActivity('scm')}>
            <GitBranch size={13} strokeWidth={1.75} />
            <span>main{modifiedList.length > 0 ? '*' : ''}</span>
          </button>
          <button type="button" className="vsc-status-item" aria-label="Synchronize Changes" onClick={() => setAhead(0)}>
            <RefreshCw size={12} strokeWidth={1.75} />
            {ahead > 0 ? <span>0↓ {ahead}↑</span> : null}
          </button>
          <button
            type="button"
            className="vsc-status-item"
            aria-label="No Problems"
            onClick={() => {
              setPanelTab('Problems');
              setPanelOpen(true);
            }}
          >
            <CircleX size={13} strokeWidth={1.75} />
            <span>0</span>
            <TriangleAlert size={13} strokeWidth={1.75} />
            <span>0</span>
          </button>
        </div>
        <div className="vsc-status-side">
          {active && !showsPreview ? (
            <>
              <span className="vsc-status-item" ref={cursorRef}>
                Ln 1, Col 1
              </span>
              <span className="vsc-status-item is-optional">Spaces: {active.language === 'json' ? 2 : 4}</span>
              <span className="vsc-status-item is-optional">UTF-8</span>
              <span className="vsc-status-item is-optional">LF</span>
              <span className="vsc-status-item">
                <span className="vsc-status-braces">{'{ }'}</span>
                {active.languageLabel}
              </span>
            </>
          ) : null}
          <button type="button" className="vsc-status-item" aria-label="Notifications">
            <Bell size={13} strokeWidth={1.75} />
          </button>
        </div>
      </footer>

      {menu ? <Menu x={menu.x} y={menu.y} items={menu.items} onClose={() => setMenu(null)} /> : null}
    </div>
  );
};
