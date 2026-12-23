import { trashItems } from '../../data/portfolio';
import { createStore } from '../../os/createStore';
import { os } from '../../os/store';

export type TrashItem = (typeof trashItems)[number];

interface TrashState {
  items: TrashItem[];
  /** True once the visitor has emptied the Trash, for the empty state's line. */
  emptied: boolean;
  /** Someone outside the window (the Dock menu) asked to empty the Trash: the window shows its alert. */
  confirmingEmpty: boolean;
}

/**
 * What is in the Trash. It lives outside the window so that an emptied Trash
 * stays empty when the window is closed and opened again, and so the Dock can
 * read `items.length` to draw a full or an empty bin:
 *
 *   const full = trashStore.use((s) => s.items.length > 0);
 */
export const trashStore = createStore<TrashState>({
  items: trashItems,
  emptied: false,
  confirmingEmpty: false,
});

/** Delete these items for good, with the Trash sound. Does nothing when none of them is in the Trash. */
export function removeFromTrash(names: string[]) {
  const { items } = trashStore.get();
  const left = items.filter((item) => !names.includes(item.name));
  if (left.length === items.length) return;
  trashStore.set({ items: left, emptied: left.length === 0 });
  os.playSound('trash');
}

/** Empty the Trash at once, with no questions asked. The alert's own button ends up here. */
export function emptyTrash() {
  removeFromTrash(trashStore.get().items.map((item) => item.name));
}

/**
 * "Empty Trash…" from anywhere (the Dock menu, a shortcut): brings the Trash
 * window forward and asks with the same alert as its own Empty button. Returns
 * false when the Trash is already empty, so the caller can disable its item.
 */
export function requestEmptyTrash(): boolean {
  if (!trashStore.get().items.length) return false;
  trashStore.set({ confirmingEmpty: true });
  os.openApp('trash');
  return true;
}
