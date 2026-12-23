import React, { useEffect, useRef } from 'react';
import { Hero } from './Details';
import { FsNode } from './fs';
import { ItemIcon } from './icons';
import { isBackground, itemProps, ViewProps } from './viewTypes';

/** Gallery view: the selected item, large, over a filmstrip of everything in the folder. */
export const GalleryView: React.FC<ViewProps & { items: FsNode[] }> = (props) => {
  const { items, selection, onSelect, onBackgroundContextMenu, emptyLabel } = props;
  const stripRef = useRef<HTMLDivElement>(null);
  const shown = items.find((n) => selection.has(n.id)) ?? items[0];

  useEffect(() => {
    const el = stripRef.current?.querySelector<HTMLElement>('.is-selected');
    el?.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' });
  }, [shown?.id]);

  return (
    <div
      className="fd-gallery"
      onContextMenu={(e) => {
        e.preventDefault();
        onBackgroundContextMenu(e);
      }}
    >
      <div className="fd-gallery-stage">
        {emptyLabel ? (
          <div className="fd-empty">{emptyLabel}</div>
        ) : shown ? (
          <div className="fd-gallery-art" key={shown.id} data-item-id={shown.id}>
            <Hero node={shown} size={220} />
          </div>
        ) : null}
      </div>
      <div
        ref={stripRef}
        className="fd-gallery-strip fk-scroll"
        role="listbox"
        aria-label="Items"
        aria-orientation="horizontal"
        onPointerDown={(e) => {
          if (e.button === 0 && isBackground(e)) onSelect([]);
        }}
      >
        {items.map((node) => {
          const selected = selection.has(node.id);
          return (
            <div key={node.id} className={`fd-film ${selected ? 'is-selected' : ''}`} title={node.name} {...itemProps(node, selected, props)}>
              <ItemIcon node={node} size={48} />
            </div>
          );
        })}
      </div>
    </div>
  );
};
