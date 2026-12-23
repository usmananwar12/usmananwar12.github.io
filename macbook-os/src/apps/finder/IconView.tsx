import React, { useRef } from 'react';
import { ItemIcon, TagDot } from './icons';
import { isBackground, itemProps, ViewProps } from './viewTypes';

const DRAG_SLOP = 4;

interface Cell {
  el: HTMLElement;
  id: string;
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/**
 * Icon view: a grid of 64px icons with their names underneath. Dragging over
 * empty space rubber-bands a selection; the band is drawn and hit-tested
 * straight on the DOM, and the selection reaches React once, on release.
 */
export const IconView: React.FC<ViewProps> = (props) => {
  const { groups, selection, onSelect, onBackgroundContextMenu, emptyLabel } = props;
  const hostRef = useRef<HTMLDivElement>(null);
  const bandRef = useRef<HTMLDivElement>(null);

  const startBand = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 || e.pointerType !== 'mouse' || !isBackground(e)) return;
    const host = hostRef.current;
    const band = bandRef.current;
    if (!host || !band) return;
    onSelect([]);

    const origin = host.getBoundingClientRect();
    const toContent = (x: number, y: number) => ({ x: x - origin.left + host.scrollLeft, y: y - origin.top + host.scrollTop });
    const start = toContent(e.clientX, e.clientY);
    const cells: Cell[] = [...host.querySelectorAll<HTMLElement>('[data-item-id]')].map((el) => {
      const r = el.getBoundingClientRect();
      const a = toContent(r.left, r.top);
      return { el, id: el.dataset.itemId!, left: a.x, top: a.y, right: a.x + r.width, bottom: a.y + r.height };
    });

    let pointer = { x: e.clientX, y: e.clientY };
    let frame = 0;
    let dragging = false;

    const draw = () => {
      frame = 0;
      const now = toContent(pointer.x, pointer.y);
      const left = Math.min(start.x, now.x);
      const top = Math.min(start.y, now.y);
      const width = Math.abs(now.x - start.x);
      const height = Math.abs(now.y - start.y);
      if (!dragging && Math.hypot(width, height) < DRAG_SLOP) return;
      dragging = true;
      band.style.transform = `translate(${left}px, ${top}px)`;
      band.style.width = `${width}px`;
      band.style.height = `${height}px`;
      band.dataset.visible = 'true';
      cells.forEach((c) => {
        const hit = c.left < left + width && c.right > left && c.top < top + height && c.bottom > top;
        c.el.toggleAttribute('data-banded', hit);
      });
    };

    const onMove = (ev: PointerEvent) => {
      pointer = { x: ev.clientX, y: ev.clientY };
      if (!frame) frame = requestAnimationFrame(draw);
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      cancelAnimationFrame(frame);
      delete band.dataset.visible;
      const picked = cells.filter((c) => c.el.hasAttribute('data-banded'));
      cells.forEach((c) => c.el.removeAttribute('data-banded'));
      if (picked.length) onSelect(picked.map((c) => c.id));
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  };

  return (
    <div
      ref={hostRef}
      className="fd-icons fk-scroll"
      role="listbox"
      aria-label="Items"
      aria-multiselectable="true"
      onPointerDown={startBand}
      onContextMenu={(e) => {
        e.preventDefault();
        onBackgroundContextMenu(e);
      }}
    >
      {emptyLabel ? <div className="fd-empty">{emptyLabel}</div> : null}
      {groups.map((group) => (
        <React.Fragment key={group.label ?? 'all'}>
          {group.label ? <div className="fd-group-label">{group.label}</div> : null}
          <div className="fd-grid">
            {group.items.map((node) => {
              const selected = selection.has(node.id);
              return (
                <div key={node.id} className={`fd-cell ${selected ? 'is-selected' : ''}`} {...itemProps(node, selected, props)}>
                  <div className="fd-cell-icon">
                    <ItemIcon node={node} size={64} />
                  </div>
                  <div className="fd-cell-name">
                    <span className="fd-cell-label">
                      <span className="fd-cell-clamp">
                        <span>
                          {node.tags[0] ? <TagDot tag={node.tags[0]} /> : null}
                          {node.name}
                        </span>
                      </span>
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </React.Fragment>
      ))}
      <div ref={bandRef} className="fd-band" aria-hidden="true" />
    </div>
  );
};
