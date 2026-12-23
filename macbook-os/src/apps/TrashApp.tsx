import './finder/kit.css';
import '../styles/apps/finder.css';
import '../styles/apps/trash.css';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Search, X } from 'lucide-react';
import { AppIcon } from '../components/AppIcons';
import type { DocumentKind } from '../components/icons';
import { Menu, MenuEntry } from '../components/ui/Menu';
import { os, useActiveAppId, useOS } from '../os/store';
import { Alert, AlertProps } from './finder/Alert';
import { Description } from './finder/describe';
import { FsNode, itemCount, Sort, sortNodes } from './finder/fs';
import { IconsViewGlyph, ItemIcon, ListViewGlyph } from './finder/icons';
import { IconView } from './finder/IconView';
import { ListView } from './finder/ListView';
import { PreviewPane } from './finder/PreviewPane';
import { QuickLook } from './finder/QuickLook';
import { emptyTrash, removeFromTrash, TrashItem, trashStore } from './finder/trashStore';
import { useKeyFocus } from './finder/useKeyFocus';
import { ItemHandlers } from './finder/viewTypes';

const UNITS: Record<string, number> = { bytes: 1, KB: 1024, MB: 1024 * 1024 };

function docKind(name: string): DocumentKind {
  if (/\.sol$/.test(name)) return 'code';
  if (/\.fig$/.test(name)) return 'image';
  return 'generic';
}

/** A Trash entry dressed as a Finder item, so the Finder's own views can show it. */
function toNode(item: TrashItem, index: number): FsNode {
  const [amount, unit] = item.size.split(' ');
  // "Date Deleted" is free text in the data, so the list order stands in for it when sorting.
  const deleted = new Date(Date.now() - (index + 1) * 86_400_000);
  return {
    id: item.name,
    name: item.name,
    kind: item.kind,
    icon: { type: 'doc', doc: docKind(item.name) },
    modified: deleted,
    size: Number(amount) * (UNITS[unit] ?? 1),
    tags: [],
  };
}

type AlertState = Omit<AlertProps, 'icon' | 'onCancel'> & { onConfirm: () => void };
type PanelState = { id: string; mode: 'look' | 'info'; closing: boolean };

/** The Trash: a Finder window with one extra strip, and an Empty button that asks first. */
export const TrashApp: React.FC = () => {
  const items = trashStore.use((s) => s.items);
  const emptied = trashStore.use((s) => s.emptied);
  const confirmingEmpty = trashStore.use((s) => s.confirmingEmpty);
  const isActive = useActiveAppId() === 'trash';
  const isMinimized = useOS((s) => s.windows.trash.isMinimized);

  const [view, setView] = useState<'icons' | 'list'>('list');
  const [sort, setSort] = useState<Sort>({ key: 'modified', ascending: false });
  const [query, setQuery] = useState('');
  const [selection, setSelection] = useState<string[]>([]);
  const [alert, setAlert] = useState<AlertState | null>(null);
  const [menu, setMenu] = useState<{ x: number; y: number; items: MenuEntry[] } | null>(null);
  const [panel, setPanel] = useState<PanelState | null>(null);
  const mainRef = useRef<HTMLDivElement>(null);
  const paneRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const lastPointer = useRef('mouse');

  const byName = useMemo(() => new Map(items.map((item) => [item.name, item])), [items]);
  const nodes = useMemo(() => {
    const q = query.trim().toLowerCase();
    const all = items.map(toNode).filter((n) => !q || n.name.toLowerCase().includes(q) || n.kind.toLowerCase().includes(q));
    return sortNodes(all, sort);
  }, [items, query, sort]);
  const groups = useMemo(() => [{ label: null, items: nodes }], [nodes]);
  const selected = useMemo(() => new Set(selection), [selection]);
  const selectedNodes = useMemo(() => nodes.filter((n) => selected.has(n.id)), [nodes, selected]);
  const focusNode = selectedNodes.length === 1 ? selectedNodes[0] : null;

  const trashNode = useMemo<FsNode>(
    () => ({ id: 'trash', name: 'Trash', kind: 'Folder', icon: { type: 'app', app: 'trash' }, modified: new Date(), tags: [], children: nodes }),
    [nodes],
  );

  const describeItem = useCallback(
    (node: FsNode): Description => {
      const item = byName.get(node.id);
      if (!item) {
        return {
          title: 'Trash',
          tagline: items.length ? 'Things better left deleted' : 'Clean workspace, zero vulnerabilities.',
          summary: `Folder · ${itemCount(items.length)}`,
          info: [{ label: 'Where', value: 'usman' }],
          sections: [],
          tags: [],
          actions: [],
        };
      }
      return {
        title: item.name,
        // The note is the whole joke, so it sits right under the name.
        tagline: item.note,
        summary: `${item.kind} · ${item.size}`,
        info: [
          { label: 'Kind', value: item.kind },
          { label: 'Size', value: item.size },
          { label: 'Deleted', value: item.deleted },
          { label: 'Where', value: 'Trash' },
        ],
        sections: [],
        tags: [],
        actions: [],
      };
    },
    [byName, items.length],
  );

  const askEmpty = useCallback(() => {
    if (!trashStore.get().items.length) return;
    setPanel(null);
    setAlert({
      title: 'Are you sure you want to permanently erase the items in the Trash?',
      message: 'You can’t undo this action.',
      confirmLabel: 'Empty Trash',
      cancelLabel: 'Cancel',
      destructive: true,
      onConfirm: () => {
        setSelection([]);
        emptyTrash();
      },
    });
  }, []);

  // "Empty Trash…" chosen outside the window (the Dock menu) lands here, on the same alert.
  useEffect(() => {
    if (!confirmingEmpty) return;
    trashStore.set({ confirmingEmpty: false });
    askEmpty();
  }, [confirmingEmpty, askEmpty]);

  const askDelete = (node: FsNode) =>
    setAlert({
      title: `Are you sure you want to delete “${node.name}”?`,
      message: 'This item will be deleted immediately. You can’t undo this action.',
      confirmLabel: 'Delete',
      cancelLabel: 'Cancel',
      destructive: true,
      onConfirm: () => {
        setSelection([]);
        removeFromTrash([node.id]);
      },
    });

  /** Nothing in the Trash can be opened or put back: macOS says so with an alert, and so do we. */
  const refuse = (node: FsNode, verb: 'opened' | 'put back') => {
    os.playSound('error');
    setAlert({
      title:
        verb === 'opened'
          ? `The document “${node.name}” can’t be opened because it’s in the Trash.`
          : `“${node.name}” can’t be put back.`,
      message: verb === 'opened' ? 'To use this item, first drag it out of the Trash.' : byName.get(node.id)?.note,
      confirmLabel: 'OK',
      onConfirm: () => undefined,
    });
  };

  /** As in Finder, the toolbar never takes the keyboard away from the file list. */
  const keepFocusInPane = (e: React.MouseEvent) => {
    if ((e.target as HTMLElement).closest('.fk-search')) return;
    e.preventDefault();
    paneRef.current?.focus({ preventScroll: true });
  };

  // On launch, and again whenever an alert is dismissed, the keyboard belongs to the file list.
  useKeyFocus(isActive, paneRef);
  const alertOpen = alert !== null;
  useEffect(() => {
    if (!alertOpen) paneRef.current?.focus({ preventScroll: true });
  }, [alertOpen]);

  const showPanel = (id: string, mode: PanelState['mode']) => setPanel({ id, mode, closing: false });
  const closePanel = useCallback(() => setPanel((p) => (p && !p.closing ? { ...p, closing: true } : p)), []);
  // Quick Look belongs to the frontmost window: it leaves with it.
  useEffect(() => {
    if (!isActive || isMinimized) closePanel();
  }, [isActive, isMinimized, closePanel]);

  const itemMenu = (node: FsNode): MenuEntry[] => [
    { label: 'Open', onSelect: () => refuse(node, 'opened') },
    { label: 'Put Back', shortcut: '⌘⌫', onSelect: () => refuse(node, 'put back') },
    { label: 'Delete Immediately…', onSelect: () => askDelete(node) },
    { type: 'separator' },
    { label: 'Get Info', shortcut: '⌘I', onSelect: () => showPanel(node.id, 'info') },
    { label: `Quick Look “${node.name}”`, shortcut: '⌘Y', onSelect: () => showPanel(node.id, 'look') },
    { type: 'separator' },
    {
      label: `Copy “${node.name}”`,
      shortcut: '⌘C',
      onSelect: () => {
        navigator.clipboard?.writeText(node.name).catch(() => undefined);
      },
    },
  ];

  const backgroundMenu = (): MenuEntry[] => [
    { label: 'Empty Trash…', shortcut: '⇧⌘⌫', disabled: !items.length, onSelect: askEmpty },
    { type: 'separator' },
    { label: 'as Icons', checked: view === 'icons', onSelect: () => setView('icons') },
    { label: 'as List', checked: view === 'list', onSelect: () => setView('list') },
  ];

  const handlers: ItemHandlers = {
    onItemPointerDown: (e, node) => {
      lastPointer.current = e.pointerType;
      if (e.pointerType !== 'mouse') return;
      if (e.button === 2 || (e.button === 0 && e.ctrlKey)) {
        if (!selected.has(node.id)) setSelection([node.id]);
      } else if (e.button === 0) {
        if (e.metaKey) setSelection(selected.has(node.id) ? selection.filter((id) => id !== node.id) : [...selection, node.id]);
        else setSelection([node.id]);
      }
    },
    onItemClick: (_, node) => {
      if (lastPointer.current !== 'mouse') setSelection([node.id]);
    },
    onItemOpen: (node) => refuse(node, 'opened'),
    onItemContextMenu: (e, node) => setMenu({ x: e.clientX, y: e.clientY, items: itemMenu(node) }),
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (menu || alert || (e.target as HTMLElement).closest('input')) return;
    const at = focusNode ? nodes.indexOf(focusNode) : -1;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      if (e.ctrlKey || e.metaKey || !nodes.length) return;
      e.preventDefault();
      const forward = e.key === 'ArrowDown' || e.key === 'ArrowRight';
      const next = at === -1 ? (forward ? 0 : nodes.length - 1) : Math.max(0, Math.min(nodes.length - 1, at + (forward ? 1 : -1)));
      setSelection([nodes[next].id]);
    } else if (e.key === ' ') {
      e.preventDefault();
      if (!panel && focusNode) showPanel(focusNode.id, 'look');
    } else if (e.key === 'Enter' && focusNode) {
      refuse(focusNode, 'opened');
    } else if (e.key === 'Escape') {
      setSelection([]);
    } else if (e.key === 'Backspace' && e.metaKey) {
      e.preventDefault();
      if (e.shiftKey) askEmpty();
      else if (focusNode) refuse(focusNode, 'put back');
    } else if (e.key.toLowerCase() === 'i' && (e.metaKey || e.ctrlKey) && focusNode) {
      e.preventDefault();
      showPanel(focusNode.id, 'info');
    }
  };

  const panelNode = panel ? ((panel.mode === 'look' ? focusNode : null) ?? nodes.find((n) => n.id === panel.id) ?? null) : null;
  const viewProps = {
    ...handlers,
    groups,
    selection: selected,
    onSelect: setSelection,
    onBackgroundContextMenu: (e: React.MouseEvent) => setMenu({ x: e.clientX, y: e.clientY, items: backgroundMenu() }),
    emptyLabel: nodes.length || !query.trim() ? null : 'No Results',
  };

  return (
    <div className="fk fd-app tr-app">
      <div className="fd-main" ref={mainRef} inert={!!alert}>
        <header className="fk-toolbar fd-toolbar tr-toolbar" data-window-drag onMouseDown={keepFocusInPane}>
          <div className="fk-nav">
            <button type="button" className="fk-tb-btn" aria-label="Back" disabled>
              <ChevronLeft size={20} strokeWidth={2} />
            </button>
            <button type="button" className="fk-tb-btn" aria-label="Forward" disabled>
              <ChevronRight size={20} strokeWidth={2} />
            </button>
          </div>
          <div className="fk-title">Trash</div>
          <div className="fk-spacer" />
          <div className="fk-seg" role="radiogroup" aria-label="View">
            <button type="button" role="radio" aria-checked={view === 'icons'} aria-label="as Icons" title="as Icons" onClick={() => setView('icons')}>
              <IconsViewGlyph />
            </button>
            <button type="button" role="radio" aria-checked={view === 'list'} aria-label="as List" title="as List" onClick={() => setView('list')}>
              <ListViewGlyph />
            </button>
          </div>
          <label className="fk-search fd-search">
            <Search size={13} strokeWidth={2.2} />
            <input
              ref={searchRef}
              type="search"
              placeholder="Search"
              aria-label="Search Trash"
              value={query}
              spellCheck={false}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Escape') {
                  e.stopPropagation();
                  setQuery('');
                  paneRef.current?.focus({ preventScroll: true });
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

        <div className="tr-strip" onMouseDown={keepFocusInPane}>
          <span>Trash</span>
          <button type="button" className="fk-push" disabled={!items.length} onClick={askEmpty}>
            Empty
          </button>
        </div>

        <div className="fd-body">
          <div ref={paneRef} className="fd-pane" tabIndex={0} onKeyDown={onKeyDown}>
            {items.length === 0 ? (
              <div className="tr-empty">
                <strong>Trash is Empty</strong>
                {emptied ? <span>Trash emptied. Clean workspace, zero vulnerabilities.</span> : null}
              </div>
            ) : view === 'list' ? (
              <ListView
                {...viewProps}
                sort={sort}
                onSort={(key) => setSort((s) => ({ key, ascending: s.key === key ? !s.ascending : true }))}
                dateLabel="Date Deleted"
                dateText={(node) => byName.get(node.id)?.deleted ?? ''}
                sizeText={(node) => byName.get(node.id)?.size ?? ''}
              />
            ) : (
              <IconView {...viewProps} />
            )}
          </div>
          <PreviewPane
            nodes={selectedNodes.length ? selectedNodes : [trashNode]}
            describeNode={describeItem}
            onAction={() => undefined}
            onQuickLook={() => showPanel((focusNode ?? trashNode).id, focusNode ? 'look' : 'info')}
            onMore={(e) => {
              const rect = e.currentTarget.getBoundingClientRect();
              setMenu({ x: rect.left, y: rect.top - 6, items: focusNode ? itemMenu(focusNode) : backgroundMenu() });
            }}
          />
        </div>

        <div className="fd-statusbar">
          <span>{selectedNodes.length ? `${selectedNodes.length} of ${nodes.length} selected` : itemCount(nodes.length)}</span>
        </div>
      </div>

      {alert ? (
        <Alert
          {...alert}
          icon={<AppIcon id="finder" size={64} />}
          onConfirm={() => {
            alert.onConfirm();
            setAlert(null);
          }}
          onCancel={() => setAlert(null)}
        />
      ) : null}

      {menu ? <Menu x={menu.x} y={menu.y} items={menu.items} onClose={() => setMenu(null)} label="Trash" /> : null}

      {panel && (panelNode || panel.id === 'trash') ? (
        <QuickLook
          key={panel.mode}
          name={(panelNode ?? trashNode).name}
          variant={panel.mode === 'info' ? 'info' : 'icon'}
          description={describeItem(panelNode ?? trashNode)}
          general={describeItem(panelNode ?? trashNode).info}
          hero={<ItemIcon node={panelNode ?? trashNode} size={panel.mode === 'info' ? 96 : 176} />}
          closing={panel.closing}
          getOrigin={() =>
            mainRef.current?.querySelector(`[data-item-id="${CSS.escape((panelNode ?? trashNode).id)}"] .fd-icon`)?.getBoundingClientRect() ?? null
          }
          onRequestClose={closePanel}
          onExited={() => setPanel(null)}
        />
      ) : null}
    </div>
  );
};
