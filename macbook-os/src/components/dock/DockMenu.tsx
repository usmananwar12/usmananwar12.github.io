import React, { useLayoutEffect, useState } from 'react';
import { Menu, MenuEntry } from '../ui/Menu';

const MENU_LABEL = 'Dock menu';
/** Space between the top of the icon and the bottom of its menu, px. */
const GAP = 10;

export interface DockMenuAnchor {
  /** Horizontal centre of the icon artwork, viewport px. */
  centreX: number;
  /** Top of the icon artwork, viewport px. */
  top: number;
}

interface DockMenuProps {
  anchor: DockMenuAnchor;
  items: MenuEntry[];
  onClose: () => void;
}

/** A Dock menu rises from its icon: centred on it, sitting just above it. */
export const DockMenu: React.FC<DockMenuProps> = ({ anchor, items, onClose }) => {
  // First pass uses an estimate; the layout effect swaps in the measured size before paint.
  const [size, setSize] = useState(() => ({
    width: 190,
    height: 10 + items.reduce((h, entry) => h + (entry.type === 'separator' ? 11 : 24), 0),
  }));

  useLayoutEffect(() => {
    const el = document.querySelector<HTMLElement>(`.os-menu[aria-label="${MENU_LABEL}"]`);
    if (!el) return;
    const { offsetWidth: width, offsetHeight: height } = el;
    setSize((prev) => (prev.width === width && prev.height === height ? prev : { width, height }));
  }, [items]);

  return (
    <Menu
      label={MENU_LABEL}
      items={items}
      x={Math.round(anchor.centreX - size.width / 2)}
      y={Math.round(anchor.top - GAP - size.height)}
      onClose={onClose}
    />
  );
};
