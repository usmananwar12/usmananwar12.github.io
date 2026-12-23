import { createStore } from '../../os/createStore';
import { AppId } from '../../types/os';

export type DesktopItemKind = 'folder' | 'alias' | 'pdf' | 'markdown' | 'exec';

export interface DesktopItem {
  id: string;
  label: string;
  kind: DesktopItemKind;
  /** What Finder would show in the Kind column: also the "Sort By Kind" key. */
  kindName: string;
  app: AppId;
  payload?: string;
}

/** The files on the desktop, in their default order from the top-right corner downward. */
export const DESKTOP_ITEMS: DesktopItem[] = [
  { id: 'projects', label: 'Projects', kind: 'folder', kindName: 'Folder', app: 'finder', payload: 'projects' },
  { id: 'audits', label: 'Security Audits', kind: 'alias', kindName: 'Alias', app: 'security' },
  { id: 'resume', label: 'Resume.pdf', kind: 'pdf', kindName: 'PDF Document', app: 'resume' },
  { id: 'about', label: 'About Me.md', kind: 'markdown', kindName: 'Markdown Document', app: 'notes', payload: 'about' },
  { id: 'terminal', label: 'Terminal.zsh', kind: 'exec', kindName: 'Unix Executable File', app: 'terminal' },
];

/** A grid cell. Columns count leftward from the right edge, rows downward from the menu bar. */
export interface Cell {
  col: number;
  row: number;
}

export type SortBy = 'none' | 'name' | 'kind';

export type TourStep = 'apps' | 'spotlight' | 'switcher' | 'context-menu' | 'control-center' | 'wallpaper';

export interface DesktopState {
  /** Where the visitor left each icon. The grid may move one if its cell no longer exists. */
  cells: Record<string, Cell>;
  /** Selected icon ids, in the order they were selected: the last one is the keyboard cursor. */
  selected: string[];
  sortBy: SortBy;
  /** Quick Tour steps the visitor has completed. */
  tour: Partial<Record<TourStep, boolean>>;
}

const STORAGE_KEY = 'usman-os:desktop:v1';

type Persisted = Pick<DesktopState, 'cells' | 'sortBy' | 'tour'>;

const defaultCells = (): Record<string, Cell> =>
  Object.fromEntries(DESKTOP_ITEMS.map((item, row) => [item.id, { col: 0, row }]));

function load(): Persisted {
  const fallback: Persisted = { cells: defaultCells(), sortBy: 'none', tour: {} };
  try {
    const raw = window.sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return fallback;
    const saved = JSON.parse(raw) as Partial<Persisted>;
    const cells = defaultCells();
    DESKTOP_ITEMS.forEach(({ id }) => {
      const cell = saved.cells?.[id];
      if (cell && Number.isInteger(cell.col) && Number.isInteger(cell.row)) cells[id] = { col: cell.col, row: cell.row };
    });
    const sortBy = saved.sortBy === 'name' || saved.sortBy === 'kind' ? saved.sortBy : 'none';
    return { cells, sortBy, tour: saved.tour ?? {} };
  } catch {
    return fallback;
  }
}

const store = createStore<DesktopState>({ ...load(), selected: [] });

let persisted: Persisted | null = null;
store.subscribe(() => {
  const { cells, sortBy, tour } = store.get();
  if (persisted && persisted.cells === cells && persisted.sortBy === sortBy && persisted.tour === tour) return;
  persisted = { cells, sortBy, tour };
  try {
    window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(persisted));
  } catch {
    /* private mode: the layout simply lasts until the tab reloads */
  }
});

const sameIds = (a: string[], b: string[]) => a.length === b.length && a.every((id, i) => id === b[i]);

export const useDesktop = store.use;

export const desktop = {
  get: store.get,
  subscribe: store.subscribe,

  select(ids: string[]) {
    if (!sameIds(store.get().selected, ids)) store.set({ selected: ids });
  },
  setCells(cells: Record<string, Cell>, sortBy: SortBy = 'none') {
    store.set({ cells, sortBy });
  },
  completeTourStep(step: TourStep, done = true) {
    const { tour } = store.get();
    if (!!tour[step] !== done) store.set({ tour: { ...tour, [step]: done } });
  },
};
