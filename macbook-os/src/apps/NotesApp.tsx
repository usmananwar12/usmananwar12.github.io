import './finder/kit.css';
import '../styles/apps/notes.css';
import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronLeft,
  Folder,
  Image,
  LayoutGrid,
  List,
  ListTodo,
  Lock,
  LockOpen,
  PanelLeft,
  Pin,
  Search,
  Share,
  SquarePen,
  Table,
  Trash2,
  X,
} from 'lucide-react';
import { Menu, MenuEntry } from '../components/ui/Menu';
import { prefersReducedMotion, SPRING } from '../os/motion';
import { os, useActiveAppId } from '../os/store';
import { useKeyFocus } from './finder/useKeyFocus';
import { ALL_FOLDER, dateSection, DEFAULT_FOLDER, editorDate, listDate, Note, notesActions, notesStore } from './notes/data';
import { BlockStyle, Editor, EditorHandle } from './notes/Editor';

interface NotesAppProps {
  payload?: string;
}

interface MenuState {
  x: number;
  y: number;
  items: MenuEntry[];
  label: string;
}

type SidebarState = 'shown' | 'hidden' | 'opening';
type NarrowPane = 'folders' | 'list' | 'note';

/** Below this window width the three columns become one, as on a phone. Mirrors the container query in notes.css. */
const NARROW_WIDTH = 600;

/** Leading padding of the list toolbar while the sidebar is shown. Mirrors `.nt-tb-list` in notes.css. */
const TOOLBAR_INSET = 10;

const STYLE_MENU: { style: BlockStyle; label: string; shortcut?: string }[] = [
  { style: 'h1', label: 'Title', shortcut: '⇧⌘T' },
  { style: 'h2', label: 'Heading', shortcut: '⇧⌘H' },
  { style: 'h3', label: 'Subheading', shortcut: '⇧⌘J' },
  { style: 'div', label: 'Body', shortcut: '⇧⌘B' },
  { style: 'pre', label: 'Monostyled', shortcut: '⇧⌘M' },
];

const LIST_MENU: { style: BlockStyle; label: string }[] = [
  { style: 'bulleted', label: '•  Bulleted List' },
  { style: 'dashed', label: '–  Dashed List' },
  { style: 'numbered', label: '1.  Numbered List' },
];

/** Pinned notes first, then newest edits, grouped under the headings Notes uses. */
function sectionize(notes: Note[], grouped: boolean): { label: string; notes: Note[] }[] {
  const sorted = [...notes].sort((a, b) => b.modified - a.modified);
  if (!grouped) return sorted.length ? [{ label: '', notes: sorted }] : [];
  const sections: { label: string; notes: Note[] }[] = [];
  const pinned = sorted.filter((n) => n.pinned);
  if (pinned.length) sections.push({ label: 'Pinned', notes: pinned });
  sorted
    .filter((n) => !n.pinned)
    .forEach((note) => {
      const label = dateSection(note.modified);
      const last = sections[sections.length - 1];
      if (last && last.label === label) last.notes.push(note);
      else sections.push({ label, notes: [note] });
    });
  return sections;
}

/**
 * Slide rows to their new places when the list changes (a new note, an edit that
 * moves a note to the top, a deletion), and let rows that just arrived settle in.
 */
function useListMotion(ref: React.RefObject<HTMLDivElement | null>, signature: string, scope: string) {
  const previous = useRef<{ scope: string; tops: Map<string, number> } | null>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) {
      previous.current = null;
      return;
    }
    const nodes = Array.from(el.querySelectorAll<HTMLElement>('[data-flip]'));
    const tops = new Map(nodes.map((node) => [node.dataset.flip!, node.offsetTop]));
    const before = previous.current;
    previous.current = { scope, tops };
    // Changing folder or search replaces the list outright: nothing travels.
    if (!before || before.scope !== scope || prefersReducedMotion()) return;
    nodes.forEach((node) => {
      const was = before.tops.get(node.dataset.flip!);
      const now = node.offsetTop;
      if (was === undefined) {
        node.animate(
          [
            { opacity: 0, transform: 'translateY(-10px) scale(0.97)' },
            { opacity: 0, offset: 0.2 },
            { opacity: 1, transform: 'none' },
          ],
          { duration: SPRING.snappy.duration, easing: SPRING.snappy.easing },
        );
      } else if (was !== now) {
        node.animate([{ transform: `translateY(${was - now}px)` }, { transform: 'none' }], {
          duration: SPRING.smooth.duration,
          easing: SPRING.smooth.easing,
        });
      }
    });
  }, [ref, signature, scope]);
}

export const NotesApp: React.FC<NotesAppProps> = ({ payload }) => {
  const notes = notesStore.use((s) => s.notes);
  const [folder, setFolder] = useState(ALL_FOLDER);
  const [selectedId, setSelectedId] = useState<string | null>('about');
  const [view, setView] = useState<'list' | 'gallery'>('list');
  const [query, setQuery] = useState('');
  const [sidebar, setSidebar] = useState<SidebarState>('shown');
  const [narrowPane, setNarrowPane] = useState<NarrowPane>('note');
  const [menu, setMenu] = useState<MenuState | null>(null);
  /** The note that was just created: its editor takes the caret when it appears. */
  const [freshId, setFreshId] = useState<string | null>(null);

  const appRef = useRef<HTMLDivElement>(null);
  const mainRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const editorRef = useRef<EditorHandle>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const slides = useRef<Animation[]>([]);
  const previousSidebar = useRef<SidebarState>('shown');

  const isNarrow = () => (appRef.current?.offsetWidth ?? 9999) <= NARROW_WIDTH;

  /* ── What is on screen ─────────────────────────────────────────────── */

  const folders = useMemo(() => {
    const names = [DEFAULT_FOLDER];
    notes.forEach((n) => {
      if (!names.includes(n.folder)) names.push(n.folder);
    });
    return [
      { name: ALL_FOLDER, count: notes.length },
      ...names.map((name) => ({ name, count: notes.filter((n) => n.folder === name).length })),
    ];
  }, [notes]);

  const search = query.trim().toLowerCase();
  const visible = useMemo(() => {
    // Search looks through every folder, as it does in Notes.
    if (search) return notes.filter((n) => n.text.toLowerCase().includes(search));
    return folder === ALL_FOLDER ? notes : notes.filter((n) => n.folder === folder);
  }, [notes, folder, search]);

  const sections = useMemo(() => sectionize(visible, !search), [visible, search]);
  const ordered = useMemo(() => sections.flatMap((s) => s.notes), [sections]);
  const selected = ordered.find((n) => n.id === selectedId) ?? null;
  const editable = !!selected && selected.kind !== 'portfolio' && !selected.locked;

  useListMotion(
    listRef,
    sections.map((s) => `${s.label}:${s.notes.map((n) => n.id).join(',')}`).join('|'),
    `${view}/${folder}/${search}`,
  );

  // Keep something selected whenever the list has anything in it.
  useEffect(() => {
    if (!selected && ordered.length) setSelectedId(ordered[0].id);
  }, [selected, ordered]);

  useEffect(() => {
    os.setWindowTitle('notes', selected?.title || 'Notes');
  }, [selected?.title]);

  // Deep link from the desktop, Spotlight or a notification: open that note.
  useEffect(() => {
    if (!payload || !notesStore.get().notes.some((n) => n.id === payload)) return;
    setFolder(ALL_FOLDER);
    setQuery('');
    setView('list');
    setSelectedId(payload);
    setNarrowPane('note');
  }, [payload]);

  const isActive = useActiveAppId() === 'notes';
  useKeyFocus(isActive, listRef);

  // Coming back from the gallery, the list takes the keyboard again.
  useEffect(() => {
    if (view === 'list' && !appRef.current?.contains(document.activeElement)) listRef.current?.focus({ preventScroll: true });
  }, [view]);

  /* ── Actions ───────────────────────────────────────────────────────── */

  /** Notes throws away a new note that was left empty. */
  const discardIfEmpty = useCallback((id: string | null) => {
    const note = notesStore.get().notes.find((n) => n.id === id);
    if (note && note.kind === 'user' && !note.text.trim() && !note.html.includes('<img')) notesActions.remove(note.id);
  }, []);

  const select = useCallback(
    (id: string) => {
      if (id !== selectedId) discardIfEmpty(selectedId);
      setSelectedId(id);
      setFreshId(null);
      setNarrowPane('note');
    },
    [selectedId, discardIfEmpty],
  );

  const createNote = () => {
    discardIfEmpty(selectedId);
    const id = notesActions.create(folder === ALL_FOLDER ? DEFAULT_FOLDER : folder);
    setQuery('');
    setView('list');
    setSelectedId(id);
    setFreshId(id);
    setNarrowPane('note');
  };

  const deleteNote = (note: Note) => {
    if (note.kind !== 'user') return;
    const index = ordered.findIndex((n) => n.id === note.id);
    const next = ordered[index + 1] ?? ordered[index - 1] ?? null;
    const finish = () => {
      notesActions.remove(note.id);
      if (selectedId === note.id) setSelectedId(next?.id ?? null);
      setNarrowPane('list');
    };
    os.playSound('trash');
    const row = listRef.current?.querySelector<HTMLElement>(`[data-flip="${note.id}"]`);
    if (!row || prefersReducedMotion()) return finish();
    row
      .animate([{ opacity: 1 }, { opacity: 0, transform: 'scale(0.97)' }], { duration: 130, easing: 'ease-in', fill: 'forwards' })
      .finished.then(finish, finish);
  };

  const chooseFolder = (name: string) => {
    discardIfEmpty(selectedId);
    setFolder(name);
    setQuery('');
    setNarrowPane('list');
  };

  /* ── Sidebar: the content pane slides over it ──────────────────────── */

  const toggleSidebar = () => {
    if (isNarrow()) {
      setNarrowPane((pane) => (pane === 'folders' ? 'list' : 'folders'));
      return;
    }
    setSidebar((state) => (state === 'shown' ? 'hidden' : state === 'hidden' ? 'opening' : state));
  };

  useLayoutEffect(() => {
    const main = mainRef.current;
    const width = main?.parentElement?.querySelector<HTMLElement>('.nt-sidebar')?.offsetWidth ?? 0;
    const was = previousSidebar.current;
    previousSidebar.current = sidebar;
    slides.current.forEach((animation) => animation.cancel());
    slides.current = [];
    if (!main || !width || prefersReducedMotion()) {
      if (sidebar === 'opening') setSidebar('shown');
      return;
    }
    if (sidebar === 'shown' || (sidebar === 'hidden' && was !== 'shown')) return;

    // While the sidebar is away the view switch sits clear of the traffic lights, beside a second
    // sidebar button. The button holds its place on screen (over the sidebar's own) and the switch
    // travels to where the other layout puts it, so nothing jumps when the layout changes.
    const toggle = main.querySelector<HTMLElement>('.nt-tb-list .nt-sidebar-toggle');
    const views = main.querySelector<HTMLElement>('.nt-tb-seg');
    const shift = views ? views.offsetLeft - TOOLBAR_INSET : 0;
    const opening = sidebar === 'opening';
    const timing: KeyframeAnimationOptions = {
      duration: SPRING.smooth.duration,
      easing: SPRING.smooth.easing,
      fill: opening ? 'forwards' : 'none',
      direction: opening ? 'normal' : 'reverse',
    };
    // Opening plays these forwards and swaps the layout at the end; hiding swaps first and plays them backwards.
    const pane = main.animate([{ transform: 'none' }, { transform: `translateX(${width}px)` }], timing);
    slides.current = [pane];
    if (views) slides.current.push(views.animate([{ transform: 'none' }, { transform: `translateX(${-shift}px)` }], timing));
    if (toggle) slides.current.push(toggle.animate([{ transform: 'none' }, { transform: `translateX(${-width}px)` }], timing));
    if (opening) {
      pane.finished.then(
        () => setSidebar('shown'),
        () => undefined,
      );
    }
  }, [sidebar]);

  /* ── Menus ─────────────────────────────────────────────────────────── */

  const openMenuUnder = (e: React.MouseEvent<HTMLElement>, label: string, items: MenuEntry[]) => {
    const rect = e.currentTarget.getBoundingClientRect();
    setMenu({ x: rect.left, y: rect.bottom + 6, items, label });
  };

  const rowMenu = (e: React.MouseEvent, note: Note) => {
    e.preventDefault();
    select(note.id);
    setMenu({
      x: e.clientX,
      y: e.clientY,
      label: note.title || 'New Note',
      items: [
        {
          label: note.pinned ? 'Unpin Note' : 'Pin Note',
          icon: <Pin size={13} />,
          onSelect: () => notesActions.patch(note.id, { pinned: !note.pinned }),
        },
        {
          label: note.locked ? 'Remove Lock' : 'Lock Note',
          disabled: note.kind === 'portfolio',
          onSelect: () => notesActions.patch(note.id, { locked: !note.locked }),
        },
        { type: 'separator' },
        { label: 'New Note', shortcut: '⌘N', onSelect: createNote },
        { label: 'Copy Text', onSelect: () => navigator.clipboard?.writeText(note.text).catch(() => {}) },
        { type: 'separator' },
        { label: 'Delete', disabled: note.kind !== 'user', onSelect: () => deleteNote(note) },
      ],
    });
  };

  const styleMenu = (e: React.MouseEvent<HTMLElement>) => {
    const current = editorRef.current?.currentStyle() ?? 'div';
    const entry = ({ style, label, shortcut }: { style: BlockStyle; label: string; shortcut?: string }): MenuEntry => ({
      label,
      shortcut,
      checked: current === style,
      onSelect: () => editorRef.current?.setStyle(style),
    });
    openMenuUnder(e, 'Format', [...STYLE_MENU.map(entry), { type: 'separator' }, ...LIST_MENU.map(entry)]);
  };

  const shareMenu = (e: React.MouseEvent<HTMLElement>) => {
    if (!selected) return;
    openMenuUnder(e, 'Share', [
      { label: 'Mail', onSelect: () => os.openApp('mail') },
      { label: 'Copy', onSelect: () => navigator.clipboard?.writeText(selected.text).catch(() => {}) },
    ]);
  };

  const onPickImage = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') editorRef.current?.insertImage(reader.result);
    };
    reader.readAsDataURL(file);
  };

  const onListKeyDown = (e: React.KeyboardEvent) => {
    const index = ordered.findIndex((n) => n.id === selectedId);
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      const next = ordered[Math.max(0, Math.min(ordered.length - 1, index + (e.key === 'ArrowDown' ? 1 : -1)))];
      if (next && next.id !== selectedId) {
        select(next.id);
        listRef.current?.querySelector(`[data-flip="${next.id}"]`)?.scrollIntoView({ block: 'nearest' });
      }
    } else if (e.key === 'Enter') {
      e.preventDefault();
      editorRef.current?.focus();
    } else if ((e.key === 'Backspace' || e.key === 'Delete') && selected) {
      e.preventDefault();
      deleteNote(selected);
    }
  };

  /* ── Pieces ────────────────────────────────────────────────────────── */

  // Toolbar controls must not take focus, or the editor would lose its caret and the list its arrow keys.
  const keepCaret = (e: React.MouseEvent) => {
    if (!(e.target as HTMLElement).closest('.nt-search')) e.preventDefault();
  };

  const sidebarToggle = (
    <button type="button" className="fk-tb-btn nt-tb-btn nt-sidebar-toggle" aria-label="Toggle Sidebar" title="Show or hide folders" onClick={toggleSidebar}>
      <PanelLeft size={17} strokeWidth={1.7} />
    </button>
  );

  const lockIcon = selected && (selected.kind === 'portfolio' || selected.locked) ? <Lock size={16} strokeWidth={1.8} /> : <LockOpen size={16} strokeWidth={1.8} />;

  return (
    <div ref={appRef} className="fk nt-app" data-sidebar={sidebar} data-view={view} data-narrow-pane={narrowPane}>
      <div className="nt-layout">
        <aside className="nt-sidebar">
          <div className="nt-side-top" data-window-drag>
            {sidebarToggle}
          </div>
          <nav className="nt-folders" aria-label="Folders">
            <div className="nt-folder-head">iCloud</div>
            {folders.map((f) => (
              <button
                key={f.name}
                type="button"
                className={`nt-folder ${folder === f.name && !search ? 'is-selected' : ''}`}
                aria-current={folder === f.name && !search ? 'true' : undefined}
                onClick={() => chooseFolder(f.name)}
              >
                <Folder size={16} strokeWidth={1.8} aria-hidden="true" />
                <span className="nt-folder-name">{f.name}</span>
                <span className="nt-folder-count">{f.count}</span>
              </button>
            ))}
          </nav>
        </aside>

        <div ref={mainRef} className="nt-main">
          <header className="nt-toolbar" data-window-drag onMouseDown={keepCaret}>
            <div className="nt-tb-list">
              {sidebarToggle}
              <div className="nt-tb-seg" role="radiogroup" aria-label="View">
                <button
                  type="button"
                  role="radio"
                  aria-checked={view === 'list'}
                  aria-label="View as List"
                  title="List"
                  className={`fk-tb-btn nt-tb-btn ${view === 'list' ? 'is-on' : ''}`}
                  onClick={() => setView('list')}
                >
                  <List size={16} strokeWidth={1.9} />
                </button>
                <button
                  type="button"
                  role="radio"
                  aria-checked={view === 'gallery'}
                  aria-label="View as Gallery"
                  title="Gallery"
                  className={`fk-tb-btn nt-tb-btn ${view === 'gallery' ? 'is-on' : ''}`}
                  onClick={() => setView('gallery')}
                >
                  <LayoutGrid size={15} strokeWidth={1.9} />
                </button>
              </div>
              <span className="nt-tb-space" />
              <button
                type="button"
                className="fk-tb-btn nt-tb-btn"
                aria-label="Delete"
                title={selected?.kind === 'user' ? 'Delete this note' : 'Only notes you created can be deleted'}
                disabled={selected?.kind !== 'user'}
                onClick={() => selected && deleteNote(selected)}
              >
                <Trash2 size={16} strokeWidth={1.8} />
              </button>
            </div>

            <div className="nt-tb-editor">
              <button type="button" className="nt-narrow-back" onClick={() => setNarrowPane('list')}>
                <ChevronLeft size={20} strokeWidth={2.2} aria-hidden="true" />
                <span>{search ? 'Search' : folder}</span>
              </button>
              <button type="button" className="fk-tb-btn nt-tb-btn nt-tb-compose" aria-label="New Note" title="Create a note" onClick={createNote}>
                <SquarePen size={16} strokeWidth={1.8} />
              </button>
              <span className="nt-tb-space" />
              <div className="nt-tb-format">
                <button type="button" className="fk-tb-btn nt-tb-btn nt-tb-aa" aria-label="Format" title="Choose a style to apply to text" disabled={!editable} onMouseDown={keepCaret} onClick={styleMenu}>
                  Aa
                </button>
                <button type="button" className="fk-tb-btn nt-tb-btn" aria-label="Checklist" title="Make a checklist" disabled={!editable} onMouseDown={keepCaret} onClick={() => editorRef.current?.setStyle('checklist')}>
                  <ListTodo size={17} strokeWidth={1.8} />
                </button>
                <button type="button" className="fk-tb-btn nt-tb-btn nt-tb-extra" aria-label="Table" title="Add a table" disabled={!editable} onMouseDown={keepCaret} onClick={() => editorRef.current?.insertTable()}>
                  <Table size={16} strokeWidth={1.8} />
                </button>
                <button
                  type="button"
                  className="fk-tb-btn nt-tb-btn nt-tb-extra"
                  aria-label="Media"
                  title="Add a photo"
                  disabled={!editable}
                  onMouseDown={keepCaret}
                  onClick={(e) => openMenuUnder(e, 'Media', [{ label: 'Choose Photo…', onSelect: () => fileRef.current?.click() }])}
                >
                  <Image size={16} strokeWidth={1.8} />
                </button>
              </div>
              <span className="nt-tb-space" />
              <button
                type="button"
                className="fk-tb-btn nt-tb-btn nt-tb-extra"
                aria-label={selected?.locked ? 'Remove Lock' : 'Lock Note'}
                title={selected?.kind === 'portfolio' ? 'This note is read-only' : selected?.locked ? 'Unlock this note' : 'Lock this note'}
                disabled={!selected || selected.kind === 'portfolio'}
                onClick={() => selected && notesActions.patch(selected.id, { locked: !selected.locked })}
              >
                {lockIcon}
              </button>
              <button type="button" className="fk-tb-btn nt-tb-btn" aria-label="Share" title="Share this note" disabled={!selected} onClick={shareMenu}>
                <Share size={16} strokeWidth={1.8} />
              </button>
              <label className="fk-search nt-search">
                <Search size={13} strokeWidth={2.2} aria-hidden="true" />
                <input
                  ref={searchRef}
                  type="text"
                  value={query}
                  placeholder="Search"
                  aria-label="Search notes"
                  spellCheck={false}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    setView('list');
                    setNarrowPane('list');
                  }}
                  onKeyDown={(e) => {
                    if (e.key !== 'Escape') return;
                    e.stopPropagation();
                    // Escape clears the search first, then hands the keyboard back to the list.
                    if (query) setQuery('');
                    else listRef.current?.focus({ preventScroll: true });
                  }}
                />
                {query && (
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
                )}
              </label>
            </div>
          </header>

          <div className="nt-body">
            {view === 'list' ? (
              <>
                <div ref={listRef} className="nt-list" role="listbox" aria-label="Notes" tabIndex={0} onKeyDown={onListKeyDown}>
                  {sections.map((section) => (
                    <React.Fragment key={section.label || 'results'}>
                      {section.label && (
                        <div className="nt-list-head" data-flip={`head:${section.label}`}>
                          {section.label === 'Pinned' && <Pin size={10} strokeWidth={2.4} fill="currentColor" aria-hidden="true" />}
                          {section.label}
                        </div>
                      )}
                      {section.notes.map((note) => (
                        <div
                          key={note.id}
                          data-flip={note.id}
                          role="option"
                          aria-selected={note.id === selectedId}
                          className={`nt-row ${note.id === selectedId ? 'is-selected' : ''}`}
                          onClick={() => select(note.id)}
                          onContextMenu={(e) => rowMenu(e, note)}
                        >
                          <div className="nt-row-title">{note.title || 'New Note'}</div>
                          <div className="nt-row-meta">
                            <span className="nt-row-date">{listDate(note.modified)}</span>
                            <span className="nt-row-preview">{note.preview || 'No additional text'}</span>
                          </div>
                          <div className="nt-row-folder">
                            {note.locked ? <Lock size={11} strokeWidth={2} aria-hidden="true" /> : <Folder size={11} strokeWidth={2} aria-hidden="true" />}
                            {note.folder}
                          </div>
                        </div>
                      ))}
                    </React.Fragment>
                  ))}
                  {!ordered.length && <div className="nt-empty">{search ? 'No Results' : 'No Notes'}</div>}
                </div>

                <div className="nt-editor">
                  {selected && (
                    <>
                      <div className="nt-date">
                        {selected.locked && <Lock size={10} strokeWidth={2.4} aria-hidden="true" />}
                        {editorDate(selected.modified)}
                      </div>
                      <Editor ref={editorRef} note={selected} editable={editable} autoFocus={freshId === selected.id} />
                    </>
                  )}
                </div>
              </>
            ) : (
              <div className="nt-gallery">
                {ordered.map((note) => (
                  <button
                    key={note.id}
                    type="button"
                    className={`nt-card ${note.id === selectedId ? 'is-selected' : ''}`}
                    onClick={() => {
                      if (!isNarrow()) return setSelectedId(note.id);
                      setView('list');
                      select(note.id);
                    }}
                    onDoubleClick={() => {
                      setView('list');
                      select(note.id);
                    }}
                    onContextMenu={(e) => rowMenu(e, note)}
                  >
                    <span className="nt-thumb">
                      <span className="nt-doc" dangerouslySetInnerHTML={{ __html: note.html }} />
                    </span>
                    <span className="nt-card-title">{note.title || 'New Note'}</span>
                    <span className="nt-card-date">{listDate(note.modified)}</span>
                  </button>
                ))}
                {!ordered.length && <div className="nt-empty">No Notes</div>}
              </div>
            )}
          </div>
        </div>
      </div>

      <input ref={fileRef} type="file" accept="image/*" hidden onChange={onPickImage} />
      {menu && <Menu x={menu.x} y={menu.y} items={menu.items} label={menu.label} onClose={() => setMenu(null)} />}
    </div>
  );
};
