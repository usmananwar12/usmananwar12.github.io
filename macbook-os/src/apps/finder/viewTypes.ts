import React from 'react';
import { FsNode, NodeGroup, Sort, SortKey } from './fs';

export type ViewMode = 'icons' | 'list' | 'columns' | 'gallery';

/** What every item, in every view, reports back to the Finder window. */
export interface ItemHandlers {
  onItemPointerDown: (e: React.PointerEvent, node: FsNode) => void;
  onItemClick: (e: React.MouseEvent, node: FsNode) => void;
  onItemOpen: (node: FsNode) => void;
  onItemContextMenu: (e: React.MouseEvent, node: FsNode) => void;
}

export interface ViewProps extends ItemHandlers {
  groups: NodeGroup[];
  selection: ReadonlySet<string>;
  /** Replace the selection (marquee, click on empty space). */
  onSelect: (ids: string[]) => void;
  onBackgroundContextMenu: (e: React.MouseEvent) => void;
  /** Shown instead of the items when a search matches nothing. */
  emptyLabel: string | null;
}

export interface ListViewProps extends ViewProps {
  sort: Sort;
  onSort: (key: SortKey) => void;
  /** Header of the date column: Trash shows when things were deleted instead. */
  dateLabel?: string;
  /** Overrides the date column's text for an item. */
  dateText?: (node: FsNode) => string;
  sizeText?: (node: FsNode) => string;
}

/** Spread onto an item's element: identity for hit-testing, plus the shared handlers. */
export function itemProps(node: FsNode, selected: boolean, h: ItemHandlers) {
  return {
    'data-item-id': node.id,
    role: 'option' as const,
    'aria-selected': selected,
    onPointerDown: (e: React.PointerEvent) => h.onItemPointerDown(e, node),
    onClick: (e: React.MouseEvent) => h.onItemClick(e, node),
    onDoubleClick: () => h.onItemOpen(node),
    onContextMenu: (e: React.MouseEvent) => {
      e.preventDefault();
      e.stopPropagation();
      h.onItemContextMenu(e, node);
    },
  };
}

export const isBackground = (e: React.SyntheticEvent) => !(e.target as HTMLElement).closest('[data-item-id]');
