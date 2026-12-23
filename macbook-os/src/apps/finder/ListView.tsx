import React from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { formatDate, formatSize, SortKey } from './fs';
import { ItemIcon, TagDots } from './icons';
import { isBackground, itemProps, ListViewProps } from './viewTypes';

const FILLER_ROWS = 48;

/**
 * List view: sortable columns over striped rows. The stripes carry on below
 * the last item to the bottom of the window, as they do in Finder.
 */
export const ListView: React.FC<ListViewProps> = (props) => {
  const { groups, selection, sort, onSort, onSelect, onBackgroundContextMenu, emptyLabel } = props;
  const columns: { key: SortKey; label: string; className: string }[] = [
    { key: 'name', label: 'Name', className: 'fd-c-name' },
    { key: 'modified', label: props.dateLabel ?? 'Date Modified', className: 'fd-c-date' },
    { key: 'size', label: 'Size', className: 'fd-c-size' },
    { key: 'kind', label: 'Kind', className: 'fd-c-kind' },
  ];
  let row = 0;

  return (
    <div
      className="fd-list fk-scroll"
      role="listbox"
      aria-label="Items"
      aria-multiselectable="true"
      onPointerDown={(e) => {
        if (e.button === 0 && isBackground(e) && !(e.target as HTMLElement).closest('.fd-list-head')) onSelect([]);
      }}
      onContextMenu={(e) => {
        e.preventDefault();
        onBackgroundContextMenu(e);
      }}
    >
      <div className="fd-list-head">
        {columns.map((col) => {
          const active = sort.key === col.key;
          return (
            <button
              key={col.key}
              type="button"
              className={`${col.className} ${active ? 'is-sorted' : ''}`}
              aria-label={`Sort by ${col.label}`}
              aria-pressed={active}
              onClick={() => onSort(col.key)}
            >
              <span>{col.label}</span>
              {active ? sort.ascending ? <ChevronUp size={11} strokeWidth={2.6} /> : <ChevronDown size={11} strokeWidth={2.6} /> : null}
            </button>
          );
        })}
      </div>

      {emptyLabel ? <div className="fd-empty">{emptyLabel}</div> : null}

      {groups.map((group) => (
        <React.Fragment key={group.label ?? 'all'}>
          {group.label ? <div className="fd-group-label">{group.label}</div> : null}
          {group.items.map((node) => {
            const selected = selection.has(node.id);
            const striped = row++ % 2 === 1;
            return (
              <div
                key={node.id}
                className={`fd-row ${striped ? 'is-striped' : ''} ${selected ? 'is-selected' : ''}`}
                {...itemProps(node, selected, props)}
              >
                <div className="fd-c-name">
                  <ItemIcon node={node} size={18} />
                  <span className="fd-row-name">{node.name}</span>
                  <TagDots tags={node.tags} />
                </div>
                <div className="fd-c-date">{props.dateText ? props.dateText(node) : formatDate(node.modified)}</div>
                <div className="fd-c-size">{props.sizeText ? props.sizeText(node) : formatSize(node.size)}</div>
                <div className="fd-c-kind">{node.kind}</div>
              </div>
            );
          })}
        </React.Fragment>
      ))}

      <div className="fd-list-fill" aria-hidden="true">
        {Array.from({ length: FILLER_ROWS }, (_, i) => (
          <div key={i} className={`fd-row ${(row + i) % 2 === 1 ? 'is-striped' : ''}`} />
        ))}
      </div>
    </div>
  );
};
