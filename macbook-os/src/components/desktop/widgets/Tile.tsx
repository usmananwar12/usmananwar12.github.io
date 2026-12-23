import React from 'react';

interface TileProps {
  size: 'small' | 'medium';
  className?: string;
  /** Read by assistive tech as the widget's name. */
  label: string;
  /** Makes the whole widget a button, as a widget that opens its app is on macOS. */
  onOpen?: () => void;
  children: React.ReactNode;
}

/**
 * One desktop widget tile. The fill is a separate layer from the glass under
 * it so the tile can drain to translucent monochrome (and back) by animating
 * opacity and filter alone.
 */
export const Tile: React.FC<TileProps> = ({ size, className = '', label, onOpen, children }) => {
  const classes = `dw-tile dw-tile--${size} ${onOpen ? 'is-openable' : ''} ${className}`;
  const content = (
    <>
      <span className="dw-tile-fill" aria-hidden="true" />
      <span className="dw-tile-body">{children}</span>
    </>
  );
  return onOpen ? (
    <button type="button" className={classes} aria-label={label} onClick={onOpen}>
      {content}
    </button>
  ) : (
    <section className={classes} aria-label={label}>
      {content}
    </section>
  );
};
