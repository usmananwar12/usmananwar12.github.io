import React, { useEffect, useRef } from 'react';
import { ChevronRight } from 'lucide-react';
import { FsNode, isFolder, Sort, sortNodes } from './fs';
import { ItemIcon, TagDots } from './icons';
import { ItemHandlers, itemProps } from './viewTypes';

interface ColumnViewProps extends ItemHandlers {
  /** The folders shown as columns, left to right. The last one is the current folder. */
  path: FsNode[];
  /** The current folder's items, already filtered and sorted. */
  items: FsNode[];
  sort: Sort;
  selection: ReadonlySet<string>;
  /** A click in any column: `folder` is the column it happened in. */
  onPick: (e: React.PointerEvent, folder: FsNode, node: FsNode) => void;
  /** The same, for a tap: touch selects on release so that scrolling a column never picks. */
  onPickTap: (folder: FsNode, node: FsNode) => void;
  onSelect: (ids: string[]) => void;
  onBackgroundContextMenu: (e: React.MouseEvent) => void;
}

/** Column view: one column per folder on the way down, the trail of ancestors picked out in grey. */
export const ColumnView: React.FC<ColumnViewProps> = (props) => {
  const { path, items, sort, selection, onPick, onPickTap, onSelect, onBackgroundContextMenu } = props;
  const hostRef = useRef<HTMLDivElement>(null);
  const current = path[path.length - 1];

  // Keep the newest column in view, the way Finder scrolls along as you dig down.
  useEffect(() => {
    const host = hostRef.current;
    if (host) host.scrollTo({ left: host.scrollWidth, behavior: 'smooth' });
  }, [current.id]);

  return (
    <div
      ref={hostRef}
      className="fd-columns fk-scroll"
      onContextMenu={(e) => {
        e.preventDefault();
        onBackgroundContextMenu(e);
      }}
    >
      {path.map((folder, depth) => {
        const last = depth === path.length - 1;
        const rows = last ? items : sortNodes(folder.children ?? [], sort);
        const next = path[depth + 1];
        return (
          <div
            key={folder.id}
            className="fd-column fk-scroll"
            role="listbox"
            aria-label={folder.name}
            onPointerDown={(e) => {
              if (e.button === 0 && e.target === e.currentTarget && last) onSelect([]);
            }}
          >
            {rows.map((node) => {
              const selected = last && selection.has(node.id);
              // The folder you are inside is lit in its parent's column; it takes the accent only while nothing deeper is selected.
              const onTrail = next?.id === node.id;
              const lit = onTrail && depth === path.length - 2 && selection.size === 0;
              const handlers = itemProps(node, selected || onTrail, props);
              return (
                <div
                  key={node.id}
                  className={`fd-col-row ${selected || lit ? 'is-selected' : ''} ${onTrail && !lit ? 'is-trail' : ''}`}
                  {...handlers}
                  data-item-id={last ? node.id : undefined}
                  onPointerDown={(e) => onPick(e, folder, node)}
                  onClick={() => onPickTap(folder, node)}
                >
                  <ItemIcon node={node} size={18} />
                  <span className="fd-row-name">{node.name}</span>
                  <TagDots tags={node.tags} />
                  {isFolder(node) ? <ChevronRight className="fd-col-chevron" size={12} strokeWidth={2.4} /> : null}
                </div>
              );
            })}
          </div>
        );
      })}
    </div>
  );
};
