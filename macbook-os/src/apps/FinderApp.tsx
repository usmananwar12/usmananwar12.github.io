import './finder/kit.css';
import '../styles/apps/finder.css';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, CircleEllipsis, PanelLeft, Search, Share, Tag, X } from 'lucide-react';
import { Menu, MenuEntry } from '../components/ui/Menu';
import { profile } from '../data/portfolio';
import { animate, DURATION, EASE } from '../os/motion';
import { os, useActiveAppId, useOS } from '../os/store';
import { AppId } from '../types/os';
import { ColumnView } from './finder/ColumnView';
import { describe, InfoRow, wherePath } from './finder/describe';
import { Hero } from './finder/Details';
import {
  formatDate,
  formatSize,
  FsNode,
  getNode,
  GroupKey,
  groupNodes,
  HOME_ID,
  isFolder,
  itemCount,
  OpenAction,
  pathTo,
  resolvePayload,
  ROOT,
  Sort,
  SortKey,
  sortNodes,
  TAG_IDS,
  TAGS,
} from './finder/fs';
import { GalleryView } from './finder/GalleryView';
import {
  ColumnsViewGlyph,
  GalleryViewGlyph,
  GroupGlyph,
  IconsViewGlyph,
  ItemIcon,
  ListViewGlyph,
  PopupChevron,
  TagDot,
} from './finder/icons';
import { IconView } from './finder/IconView';
import { ListView } from './finder/ListView';
import { PreviewPane } from './finder/PreviewPane';
import { QuickLook, QuickLookVariant } from './finder/QuickLook';
import { Sidebar } from './finder/Sidebar';
import { useKeyFocus } from './finder/useKeyFocus';
import { ItemHandlers, ViewMode } from './finder/viewTypes';

interface FinderAppProps {
  payload?: string;
  onOpenApp: (id: AppId, payload?: string) => void;
}

interface MenuState {
  x: number;
  y: number;
  items: MenuEntry[];
  /** The toolbar button that owns the menu, so it stays pressed while the menu is up. */
  owner?: 'group' | 'share' | 'tag' | 'more';
}

interface PanelState {
  id: string;
  mode: 'look' | 'info';
  closing: boolean;
}

const DEFAULT_PLACE = { folder: 'projects', select: 'project:paymate' };
const TYPE_AHEAD_MS = 900;

const VIEWS: { id: ViewMode; label: string; glyph: React.ReactNode }[] = [
  { id: 'icons', label: 'Icons', glyph: <IconsViewGlyph /> },
  { id: 'list', label: 'List', glyph: <ListViewGlyph /> },
  { id: 'columns', label: 'Columns', glyph: <ColumnsViewGlyph /> },
  { id: 'gallery', label: 'Gallery', glyph: <GalleryViewGlyph /> },
];

const SORT_LABELS: Record<SortKey, string> = { name: 'Name', kind: 'Kind', modified: 'Date Modified', size: 'Size' };
const GROUP_LABELS: Record<GroupKey, string> = { none: 'None', kind: 'Kind', tags: 'Tags' };

function quickLookVariant(node: FsNode): QuickLookVariant {
  if (node.icon.type !== 'doc') return 'icon';
  switch (node.detail?.type) {
    case 'resume':
      return 'resume';
    case 'audit':
      return 'paper';
    case 'readme':
    case 'role':
    case 'profile':
    case 'contact':
    case 'program':
      return 'page';
    default:
      return 'icon';
  }
}

const posixPath = (node: FsNode) =>
  `/${pathTo(node)
    .slice(1)
    .map((n) => n.name)
    .join('/')}`;

function copyText(text: string) {
  navigator.clipboard?.writeText(text).catch(() => {
    /* clipboard permission denied: nothing to do */
  });
}

/** Scroll `el` into view inside its own scroll area only, never the window around it. */
function reveal(el: HTMLElement | null | undefined) {
  const scroller = el?.closest<HTMLElement>('.fk-scroll');
  if (!el || !scroller) return;
  const a = el.getBoundingClientRect();
  const b = scroller.getBoundingClientRect();
  const headroom = scroller.querySelector<HTMLElement>('.fd-list-head')?.offsetHeight ?? 0;
  if (a.top < b.top + headroom) scroller.scrollTop -= b.top + headroom - a.top + 6;
  else if (a.bottom > b.bottom) scroller.scrollTop += a.bottom - b.bottom + 6;
  if (a.left < b.left) scroller.scrollLeft -= b.left - a.left + 6;
  else if (a.right > b.right) scroller.scrollLeft += a.right - b.right + 6;
}

export const FinderApp: React.FC<FinderAppProps> = ({ payload, onOpenApp }) => {
  const [initial] = useState(() => resolvePayload(payload) ?? DEFAULT_PLACE);
  const [nav, setNav] = useState({ stack: [initial.folder], index: 0 });
  const [selection, setSelection] = useState<string[]>(initial.select ? [initial.select] : []);
  const [view, setView] = useState<ViewMode>('icons');
  const [sort, setSort] = useState<Sort>({ key: 'name', ascending: true });
  const [groupBy, setGroupBy] = useState<GroupKey>('none');
  const [query, setQuery] = useState('');
  const [showPreview, setShowPreview] = useState(true);
  const [showPathBar, setShowPathBar] = useState(true);
  const [drawer, setDrawer] = useState(false);
  const [iconSize, setIconSize] = useState(64);
  const [menu, setMenu] = useState<MenuState | null>(null);
  const [panel, setPanel] = useState<PanelState | null>(null);

  const mainRef = useRef<HTMLDivElement>(null);
  const paneRef = useRef<HTMLDivElement>(null);
  const sliderRef = useRef<HTMLInputElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const anchor = useRef<string | null>(initial.select ?? null);
  const typed = useRef({ text: '', at: 0 });
  const lastPointer = useRef('mouse');
  const seenPayload = useRef(payload);

  const location = getNode(nav.stack[nav.index]) ?? ROOT;
  const isActive = useActiveAppId() === 'finder';
  const isMinimized = useOS((s) => s.windows.finder.isMinimized);

  // ── What is on screen ─────────────────────────────────────────────────────
  const items = useMemo(() => {
    const q = query.trim().toLowerCase();
    const all = location.children ?? [];
    const matching = q
      ? all.filter(
          (n) =>
            n.name.toLowerCase().includes(q) ||
            // "pdf" should find PDFs, but every folder's kind is just "Folder": that would match half the alphabet.
            (!isFolder(n) && n.kind.toLowerCase().includes(q)) ||
            n.tags.some((t) => TAGS[t].label.toLowerCase().startsWith(q)),
        )
      : all;
    return sortNodes(matching, sort);
  }, [location, query, sort]);

  const groups = useMemo(() => groupNodes(items, groupBy), [items, groupBy]);
  const ordered = useMemo(() => groups.flatMap((g) => g.items), [groups]);
  const selected = useMemo(() => new Set(selection), [selection]);
  const selectedNodes = useMemo(() => ordered.filter((n) => selected.has(n.id)), [ordered, selected]);
  const focusNode = selectedNodes.length === 1 ? selectedNodes[0] : null;

  /** Column view starts at the home folder, as the sidebar does, unless you are above it. */
  const columnPath = useMemo(() => {
    const chain = pathTo(location);
    const start = chain.findIndex((n) => n.id === HOME_ID);
    return start === -1 ? chain : chain.slice(start);
  }, [location]);

  const trail = useMemo(() => (focusNode ? [...pathTo(focusNode)] : pathTo(location)), [focusNode, location]);

  /** The file browser owns the keyboard: Finder's toolbar, sidebar and path bar never take focus from it. */
  const focusPane = useCallback(() => paneRef.current?.focus({ preventScroll: true }), []);
  const keepFocusInPane = useCallback(
    (e: React.MouseEvent) => {
      if ((e.target as HTMLElement).closest('.fk-search')) return;
      e.preventDefault();
      focusPane();
    },
    [focusPane],
  );

  // ── Navigation ────────────────────────────────────────────────────────────
  const select = useCallback((ids: string[]) => {
    setSelection(ids);
    anchor.current = ids.length ? ids[ids.length - 1] : null;
  }, []);

  const go = useCallback(
    (id: string, pick: string[] = []) => {
      if (!getNode(id)?.children) return;
      setNav((n) => (n.stack[n.index] === id ? n : { stack: [...n.stack.slice(0, n.index + 1), id], index: n.index + 1 }));
      select(pick);
      setQuery('');
      setPanel(null);
      setDrawer(false);
    },
    [select],
  );

  /** Back and forward land with the folder you came out of selected, as Finder does. */
  const step = useCallback(
    (delta: 1 | -1) => {
      const target = getNode(nav.stack[nav.index + delta]);
      if (!target) return;
      setNav((n) => ({ ...n, index: n.index + delta }));
      select(location.parent === target ? [location.id] : []);
      setQuery('');
      setPanel(null);
    },
    [nav, location, select],
  );

  const goUp = useCallback(() => {
    if (location.parent) go(location.parent.id, [location.id]);
  }, [go, location]);

  // A deep link that arrives while the window is already open moves it.
  useEffect(() => {
    if (payload === seenPayload.current) return;
    seenPayload.current = payload;
    const place = resolvePayload(payload);
    if (place) go(place.folder, place.select ? [place.select] : []);
  }, [payload, go]);

  useEffect(() => {
    os.setWindowTitle('finder', location.name);
  }, [location]);

  useKeyFocus(isActive, paneRef);

  // Gallery view always shows something: with nothing selected, it takes the first item.
  useEffect(() => {
    if (view === 'gallery' && !selectedNodes.length && ordered.length) select([ordered[0].id]);
  }, [view, selectedNodes.length, ordered, select]);

  // Keep the selected item in view when the keyboard moves it off the edge.
  useEffect(() => {
    const last = selection[selection.length - 1];
    if (!last) return;
    reveal(paneRef.current?.querySelector<HTMLElement>(`[data-item-id="${CSS.escape(last)}"][role="option"]`));
  }, [selection, view]);

  // ── Opening ───────────────────────────────────────────────────────────────
  const runOpen = useCallback(
    (open: OpenAction) => {
      if ('href' in open) window.open(open.href, '_blank', 'noopener,noreferrer');
      else onOpenApp(open.app, open.payload);
    },
    [onOpenApp],
  );

  const showPanel = useCallback((id: string, mode: PanelState['mode']) => setPanel({ id, mode, closing: false }), []);
  const closePanel = useCallback(() => setPanel((p) => (p && !p.closing ? { ...p, closing: true } : p)), []);

  const openNode = useCallback(
    (node: FsNode) => {
      if (isFolder(node)) return go(node.id);
      if (!node.open) return showPanel(node.id, 'look');
      // The icon darkens for a beat as its app launches, as in Finder.
      const icon = mainRef.current?.querySelector(`[data-item-id="${CSS.escape(node.id)}"] .fd-icon`);
      if (icon) {
        void animate(icon, [{ filter: 'brightness(0.55)' }, { filter: 'brightness(1)' }], {
          duration: DURATION.window,
          easing: EASE.out,
        });
      }
      runOpen(node.open);
    },
    [go, runOpen, showPanel],
  );

  // Quick Look belongs to the frontmost Finder window: it leaves with it.
  useEffect(() => {
    if (!isActive || isMinimized) closePanel();
  }, [isActive, isMinimized, closePanel]);

  // ── Selection ─────────────────────────────────────────────────────────────
  const handlers: ItemHandlers = {
    onItemPointerDown: (e, node) => {
      lastPointer.current = e.pointerType;
      if (e.pointerType !== 'mouse') return;
      const forMenu = e.button === 2 || (e.button === 0 && e.ctrlKey);
      if (forMenu) {
        if (!selected.has(node.id)) select([node.id]);
        return;
      }
      if (e.button !== 0) return;
      if (e.metaKey) {
        select(selected.has(node.id) ? selection.filter((id) => id !== node.id) : [...selection, node.id]);
      } else if (e.shiftKey && anchor.current) {
        const ids = ordered.map((n) => n.id);
        const a = ids.indexOf(anchor.current);
        const b = ids.indexOf(node.id);
        if (a === -1) select([node.id]);
        else {
          // The range is added to whatever was already picked with Command.
          const range = ids.slice(Math.min(a, b), Math.max(a, b) + 1);
          setSelection([...selection.filter((id) => !range.includes(id)), ...range]);
        }
      } else {
        select([node.id]);
      }
    },
    // Touch has no double-click: the first tap selects, a tap on the selection opens.
    onItemClick: (_, node) => {
      if (lastPointer.current === 'mouse') return;
      if (selection.length === 1 && selected.has(node.id)) openNode(node);
      else select([node.id]);
    },
    onItemOpen: openNode,
    onItemContextMenu: (e, node) => setMenu({ x: e.clientX, y: e.clientY, items: itemMenu(node) }),
  };

  const pickInColumn = (folder: FsNode, node: FsNode) => {
    if (isFolder(node)) go(node.id);
    else if (folder.id !== location.id) go(folder.id, [node.id]);
    else select([node.id]);
  };

  // ── Menus ─────────────────────────────────────────────────────────────────
  const itemMenu = (node: FsNode): MenuEntry[] => [
    { label: 'Open', shortcut: '⌘O', onSelect: () => openNode(node) },
    ...(node.parent && node.parent !== location
      ? [{ label: 'Show in Enclosing Folder', onSelect: () => go(node.parent!.id, [node.id]) }]
      : []),
    { type: 'separator' },
    { label: 'Get Info', shortcut: '⌘I', onSelect: () => showPanel(node.id, 'info') },
    { label: `Quick Look “${node.name}”`, shortcut: '⌘Y', onSelect: () => showPanel(node.id, 'look') },
    { type: 'separator' },
    { label: `Copy “${node.name}”`, shortcut: '⌘C', onSelect: () => copyText(node.name) },
    { label: 'Copy as Pathname', shortcut: '⌥⌘C', onSelect: () => copyText(posixPath(node)) },
  ];

  const viewEntries: MenuEntry[] = VIEWS.map((v) => ({
    label: `as ${v.label}`,
    checked: view === v.id,
    onSelect: () => setView(v.id),
  }));

  const sortEntries: MenuEntry[] = (Object.keys(SORT_LABELS) as SortKey[]).map((key) => ({
    label: SORT_LABELS[key],
    checked: sort.key === key,
    onSelect: () => setSort((s) => ({ key, ascending: s.key === key ? s.ascending : true })),
  }));

  const backgroundMenu = (): MenuEntry[] => [
    { label: 'New Folder', shortcut: '⇧⌘N', disabled: true },
    { type: 'separator' },
    { label: 'Get Info', shortcut: '⌘I', onSelect: () => showPanel(location.id, 'info') },
    { type: 'separator' },
    { label: 'View', submenu: viewEntries },
    { label: 'Sort By', submenu: sortEntries },
    { label: 'Use Groups', checked: groupBy !== 'none', onSelect: () => setGroupBy((g) => (g === 'none' ? 'kind' : 'none')) },
    { type: 'separator' },
    { label: showPreview ? 'Hide Preview' : 'Show Preview', shortcut: '⇧⌘P', onSelect: () => setShowPreview((v) => !v) },
    { label: showPathBar ? 'Hide Path Bar' : 'Show Path Bar', shortcut: '⌥⌘P', onSelect: () => setShowPathBar((v) => !v) },
  ];

  const groupMenu = (): MenuEntry[] => [
    { type: 'header', label: 'Group By' },
    ...(Object.keys(GROUP_LABELS) as GroupKey[]).map(
      (key): MenuEntry => ({ label: GROUP_LABELS[key], checked: groupBy === key, onSelect: () => setGroupBy(key) }),
    ),
    { type: 'separator' },
    { type: 'header', label: 'Sort By' },
    ...sortEntries,
    { type: 'separator' },
    { label: 'Ascending', checked: sort.ascending, onSelect: () => setSort((s) => ({ ...s, ascending: true })) },
    { label: 'Descending', checked: !sort.ascending, onSelect: () => setSort((s) => ({ ...s, ascending: false })) },
  ];

  const subject = focusNode ?? location;

  const shareMenu = (): MenuEntry[] => [
    { label: 'Mail', onSelect: () => onOpenApp('mail') },
    { type: 'separator' },
    { label: `Copy “${subject.name}”`, onSelect: () => copyText(subject.name) },
    { label: 'Copy as Pathname', onSelect: () => copyText(posixPath(subject)) },
  ];

  const tagMenu = (): MenuEntry[] => [
    { type: 'header', label: 'Tags' },
    ...TAG_IDS.map(
      (tag): MenuEntry => ({
        label: TAGS[tag].label,
        icon: <TagDot tag={tag} />,
        checked: subject.tags.includes(tag),
        onSelect: () => go(`tag:${tag}`),
      }),
    ),
  ];

  const popUp = (owner: NonNullable<MenuState['owner']>, items: () => MenuEntry[]) => (e: React.MouseEvent<HTMLElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    setMenu({ x: rect.left, y: rect.bottom + 6, items: items(), owner });
  };

  const onBackgroundContextMenu = (e: React.MouseEvent) => setMenu({ x: e.clientX, y: e.clientY, items: backgroundMenu() });

  // ── Keyboard ──────────────────────────────────────────────────────────────
  const moveSelection = (key: string) => {
    if (!ordered.length) return;
    const ids = ordered.map((n) => n.id);
    const at = anchor.current ? ids.indexOf(anchor.current) : -1;
    const pick = (i: number) => select([ids[Math.max(0, Math.min(ids.length - 1, i))]]);
    if (at === -1) return pick(key === 'ArrowUp' || key === 'ArrowLeft' ? ids.length - 1 : 0);

    if (view === 'columns') {
      if (key === 'ArrowLeft') return columnPath.length > 1 ? goUp() : undefined;
      if (key === 'ArrowRight') {
        const node = ordered[at];
        return isFolder(node) ? go(node.id, node.children[0] ? [sortNodes(node.children, sort)[0].id] : []) : undefined;
      }
      return pick(at + (key === 'ArrowDown' ? 1 : -1));
    }

    if (view === 'icons' && (key === 'ArrowUp' || key === 'ArrowDown')) {
      // Rows are found from the layout itself, so groups and any window width just work.
      const cells = [...(paneRef.current?.querySelectorAll<HTMLElement>('.fd-cell') ?? [])].map((el) => ({
        id: el.dataset.itemId!,
        rect: el.getBoundingClientRect(),
      }));
      const here = cells.find((c) => c.id === ids[at]);
      if (!here) return;
      const dir = key === 'ArrowDown' ? 1 : -1;
      const beyond = cells.filter((c) => (c.rect.top - here.rect.top) * dir > 4);
      if (!beyond.length) return;
      const rowTop = beyond.reduce((best, c) => (Math.abs(c.rect.top - here.rect.top) < Math.abs(best - here.rect.top) ? c.rect.top : best), beyond[0].rect.top);
      const row = beyond.filter((c) => Math.abs(c.rect.top - rowTop) < 4);
      const next = row.reduce((best, c) => (Math.abs(c.rect.left - here.rect.left) < Math.abs(best.rect.left - here.rect.left) ? c : best));
      return select([next.id]);
    }

    pick(at + (key === 'ArrowDown' || key === 'ArrowRight' ? 1 : -1));
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    // An open menu owns the keyboard.
    if (menu || (e.target as HTMLElement).closest('input')) return;
    const letterMod = e.metaKey || e.ctrlKey;
    const done = () => e.preventDefault();

    if (e.key.startsWith('Arrow')) {
      // Ctrl+ArrowUp is Mission Control's: only Command navigates folders.
      if (e.ctrlKey) return;
      done();
      if (e.metaKey && e.key === 'ArrowUp') goUp();
      else if (e.metaKey && e.key === 'ArrowDown') focusNode && openNode(focusNode);
      else if (!e.metaKey) moveSelection(e.key);
      return;
    }

    if (letterMod) {
      const key = e.key.toLowerCase();
      if (key === '[') step(-1);
      else if (key === ']') step(1);
      else if (key === 'a') setSelection(ordered.map((n) => n.id));
      else if (key === 'i') showPanel(subject.id, 'info');
      else if (key === 'y' && focusNode) showPanel(focusNode.id, 'look');
      else if (key === 'o' && focusNode) openNode(focusNode);
      else if (key === 'c' && focusNode) copyText(focusNode.name);
      else return;
      return done();
    }
    if (e.altKey) return;

    if (e.key === ' ') {
      done();
      if (!panel && selectedNodes.length) showPanel(selectedNodes[0].id, 'look');
    } else if (e.key === 'Enter') {
      if (focusNode) openNode(focusNode);
    } else if (e.key === 'Escape') {
      if (query) setQuery('');
      else if (selection.length) select([]);
    } else if (e.key.length === 1) {
      // Type the start of a name to jump to it.
      const now = performance.now();
      typed.current.text = now - typed.current.at < TYPE_AHEAD_MS ? typed.current.text + e.key : e.key;
      typed.current.at = now;
      const prefix = typed.current.text.toLowerCase();
      const match = ordered.find((n) => n.name.toLowerCase().startsWith(prefix));
      if (match) select([match.id]);
    }
  };

  // The icon-size slider writes a CSS variable while it is dragged and tells React once, on release.
  useEffect(() => {
    const slider = sliderRef.current;
    const main = mainRef.current;
    if (!slider || !main) return;
    const onInput = () => main.style.setProperty('--fd-icon-size', `${slider.value}px`);
    const onChange = () => {
      setIconSize(Number(slider.value));
      focusPane();
    };
    slider.addEventListener('input', onInput);
    slider.addEventListener('change', onChange);
    return () => {
      slider.removeEventListener('input', onInput);
      slider.removeEventListener('change', onChange);
    };
  }, [view, focusPane]);

  // ── Quick Look and Get Info ───────────────────────────────────────────────
  const panelNode = panel ? ((panel.mode === 'look' ? focusNode : null) ?? getNode(panel.id) ?? null) : null;
  const panelInfo = useMemo(() => (panelNode ? describe(panelNode) : null), [panelNode]);
  const general: InfoRow[] = panelNode
    ? [
        { label: 'Kind', value: panelNode.kind },
        { label: 'Size', value: isFolder(panelNode) ? itemCount(panelNode.children.length) : formatSize(panelNode.size) },
        { label: 'Where', value: wherePath(panelNode) || 'This Mac' },
        { label: 'Modified', value: formatDate(panelNode.modified, true) },
      ]
    : [];
  const originOf = (id: string) =>
    mainRef.current?.querySelector(`[data-item-id="${CSS.escape(id)}"] .fd-icon`)?.getBoundingClientRect() ?? null;

  const viewProps = {
    ...handlers,
    groups,
    selection: selected,
    onSelect: select,
    onBackgroundContextMenu,
    emptyLabel: ordered.length ? null : query.trim() ? 'No Results' : null,
  };

  const count = ordered.length;
  const status = selectedNodes.length
    ? `${selectedNodes.length} of ${count} selected`
    : `${itemCount(count)}, 412.83 GB available`;
  const title = query.trim() ? `Searching “${location.name}”` : location.name;

  return (
    <div className="fk fd-app" data-drawer={drawer} style={{ '--fd-icon-size': `${iconSize}px` } as React.CSSProperties}>
      <Sidebar location={location.id} onNavigate={go} onOpenApp={onOpenApp} onMouseDown={keepFocusInPane} />
      <button type="button" className="fd-drawer-scrim" aria-label="Close sidebar" tabIndex={-1} onClick={() => setDrawer(false)} />

      <div className="fd-main" ref={mainRef}>
        <header className="fk-toolbar fd-toolbar" data-window-drag onMouseDown={keepFocusInPane}>
          <button
            type="button"
            className="fk-tb-btn fd-drawer-toggle"
            aria-label="Show sidebar"
            aria-expanded={drawer}
            onClick={() => setDrawer((open) => !open)}
          >
            <PanelLeft size={17} strokeWidth={1.8} />
          </button>
          <div className="fk-nav">
            <button type="button" className="fk-tb-btn" aria-label="Back" title="Back" disabled={nav.index === 0} onClick={() => step(-1)}>
              <ChevronLeft size={20} strokeWidth={2} />
            </button>
            <button
              type="button"
              className="fk-tb-btn"
              aria-label="Forward"
              title="Forward"
              disabled={nav.index >= nav.stack.length - 1}
              onClick={() => step(1)}
            >
              <ChevronRight size={20} strokeWidth={2} />
            </button>
          </div>
          <div className="fk-title">{title}</div>
          <div className="fk-spacer" />

          <div className="fk-seg" role="radiogroup" aria-label="View">
            {VIEWS.map((v) => (
              <button
                key={v.id}
                type="button"
                role="radio"
                aria-checked={view === v.id}
                aria-label={`as ${v.label}`}
                title={`as ${v.label}`}
                onClick={() => setView(v.id)}
              >
                {v.glyph}
              </button>
            ))}
          </div>
          <button
            type="button"
            className={`fk-tb-btn fd-tb-extra ${menu?.owner === 'group' ? 'is-open' : ''}`}
            aria-label="Group and sort"
            title="Group"
            aria-haspopup="menu"
            onClick={popUp('group', groupMenu)}
          >
            <GroupGlyph />
            <PopupChevron />
          </button>
          <button
            type="button"
            className={`fk-tb-btn fd-tb-extra ${menu?.owner === 'share' ? 'is-open' : ''}`}
            aria-label="Share"
            title="Share"
            aria-haspopup="menu"
            onClick={popUp('share', shareMenu)}
          >
            <Share size={16} strokeWidth={1.8} />
          </button>
          <button
            type="button"
            className={`fk-tb-btn fd-tb-extra ${menu?.owner === 'tag' ? 'is-open' : ''}`}
            aria-label="Tags"
            title="Tags"
            aria-haspopup="menu"
            onClick={popUp('tag', tagMenu)}
          >
            <Tag size={16} strokeWidth={1.8} />
          </button>
          <button
            type="button"
            className={`fk-tb-btn fd-tb-more ${menu?.owner === 'more' ? 'is-open' : ''}`}
            aria-label="Action"
            title="Action"
            aria-haspopup="menu"
            onClick={popUp('more', () => (focusNode ? itemMenu(focusNode) : backgroundMenu()))}
          >
            <CircleEllipsis size={17} strokeWidth={1.8} />
            <PopupChevron />
          </button>

          <label className="fk-search fd-search">
            <Search size={13} strokeWidth={2.2} />
            <input
              ref={searchRef}
              type="search"
              placeholder="Search"
              aria-label={`Search ${location.name}`}
              value={query}
              spellCheck={false}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Escape') {
                  e.stopPropagation();
                  setQuery('');
                  focusPane();
                }
              }}
            />
            {query ? (
              <button
                type="button"
                className="fk-search-clear"
                aria-label="Clear search"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => {
                  setQuery('');
                  searchRef.current?.focus();
                }}
              >
                <X size={9} strokeWidth={3.4} />
              </button>
            ) : null}
          </label>
        </header>

        <div className="fd-body" data-preview={showPreview}>
          <div ref={paneRef} className="fd-pane" data-view={view} tabIndex={0} onKeyDown={onKeyDown}>
            {view === 'icons' ? <IconView {...viewProps} /> : null}
            {view === 'list' ? (
              <ListView
                {...viewProps}
                sort={sort}
                onSort={(key) => setSort((s) => ({ key, ascending: s.key === key ? !s.ascending : true }))}
              />
            ) : null}
            {view === 'columns' ? (
              <ColumnView
                {...handlers}
                path={columnPath}
                items={ordered}
                sort={sort}
                selection={selected}
                onSelect={select}
                onBackgroundContextMenu={onBackgroundContextMenu}
                onPick={(e, folder, node) => {
                  lastPointer.current = e.pointerType;
                  if (e.pointerType === 'mouse' && (e.button === 0 || e.button === 2)) pickInColumn(folder, node);
                }}
                onPickTap={(folder, node) => {
                  if (lastPointer.current !== 'mouse') pickInColumn(folder, node);
                }}
              />
            ) : null}
            {view === 'gallery' ? <GalleryView {...viewProps} items={ordered} /> : null}
          </div>

          {showPreview ? (
            <PreviewPane
              nodes={selectedNodes.length ? selectedNodes : [location]}
              onAction={runOpen}
              onQuickLook={() => showPanel(subject.id, 'look')}
              onMore={popUp('more', () => (focusNode ? itemMenu(focusNode) : backgroundMenu()))}
            />
          ) : null}
        </div>

        {showPathBar ? (
          <div className="fd-pathbar" aria-label="Path" onMouseDown={keepFocusInPane}>
            {trail.map((node, i) => (
              <React.Fragment key={node.id}>
                {i ? <ChevronRight className="fd-path-sep" size={10} strokeWidth={2.4} aria-hidden="true" /> : null}
                <button
                  type="button"
                  className="fd-path-item"
                  onClick={() => (isFolder(node) ? go(node.id) : undefined)}
                  onDoubleClick={() => (isFolder(node) ? undefined : openNode(node))}
                >
                  <ItemIcon node={node} size={16} />
                  <span>{node.name}</span>
                </button>
              </React.Fragment>
            ))}
          </div>
        ) : null}

        <div className="fd-statusbar">
          <span>{status}</span>
          {view === 'icons' ? (
            <input
              ref={sliderRef}
              className="fd-size-slider"
              type="range"
              min={48}
              max={112}
              step={4}
              defaultValue={iconSize}
              aria-label="Icon size"
            />
          ) : null}
        </div>
      </div>

      {menu ? <Menu x={menu.x} y={menu.y} items={menu.items} onClose={() => setMenu(null)} label="Finder" /> : null}

      {panel && panelNode && panelInfo ? (
        <QuickLook
          key={panel.mode}
          name={panelNode.name}
          variant={panel.mode === 'info' ? 'info' : quickLookVariant(panelNode)}
          description={panelInfo}
          general={general}
          hero={<Hero node={panelNode} size={panel.mode === 'info' ? 96 : 176} />}
          portrait={panelNode.detail?.type === 'contact' ? profile.avatar : undefined}
          closing={panel.closing}
          getOrigin={() => originOf(panelNode.id)}
          onRequestClose={closePanel}
          onExited={() => setPanel(null)}
          onOpen={isFolder(panelNode) || panelNode.open ? () => openNode(panelNode) : undefined}
        />
      ) : null}
    </div>
  );
};
