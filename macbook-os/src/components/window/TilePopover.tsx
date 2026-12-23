import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { TileZone } from '../../os/windowMotion';

export type TileAction = TileZone | 'center';

interface TilePopoverProps {
  /** The green light's centre x and bottom edge, in viewport px. */
  x: number;
  y: number;
  closing: boolean;
  onPick: (action: TileAction) => void;
  onDismiss: () => void;
  onExited: () => void;
  onPointerEnter: () => void;
  onPointerLeave: (e: React.PointerEvent) => void;
}

interface Glyph {
  action: TileAction;
  label: string;
  /** The filled part of the 20×12 screen inside the glyph: x, y, width, height. */
  rect: [number, number, number, number];
}

const HALVES: Glyph[] = [
  { action: 'left', label: 'Left Half', rect: [0, 0, 9.25, 12] },
  { action: 'right', label: 'Right Half', rect: [10.75, 0, 9.25, 12] },
  { action: 'top', label: 'Top Half', rect: [0, 0, 20, 5.25] },
  { action: 'bottom', label: 'Bottom Half', rect: [0, 6.75, 20, 5.25] },
];

const QUARTERS: Glyph[] = [
  { action: 'top-left', label: 'Top Left Quarter', rect: [0, 0, 9.25, 5.25] },
  { action: 'top-right', label: 'Top Right Quarter', rect: [10.75, 0, 9.25, 5.25] },
  { action: 'bottom-left', label: 'Bottom Left Quarter', rect: [0, 6.75, 9.25, 5.25] },
  { action: 'bottom-right', label: 'Bottom Right Quarter', rect: [10.75, 6.75, 9.25, 5.25] },
];

const ARRANGE: Glyph[] = [
  { action: 'fill', label: 'Fill', rect: [0, 0, 20, 12] },
  { action: 'center', label: 'Center', rect: [4.5, 2.5, 11, 7] },
];

const GlyphButton: React.FC<{ glyph: Glyph; onPick: (action: TileAction) => void }> = ({ glyph, onPick }) => {
  const [x, y, w, h] = glyph.rect;
  return (
    <button type="button" className="wtp-btn" aria-label={glyph.label} onClick={() => onPick(glyph.action)}>
      <svg viewBox="0 0 26 18" width="26" height="18" aria-hidden="true">
        <rect className="wtp-screen" x="0.75" y="0.75" width="24.5" height="16.5" rx="3.75" />
        <rect className="wtp-fill" x={x + 3} y={y + 3} width={w} height={h} rx="1.6" />
      </svg>
    </button>
  );
};

/**
 * The Sequoia tiling popover that drops from the green light after a hover.
 * Not a menu: a small glass panel of glyph buttons, so it does not use <Menu>.
 */
export const TilePopover: React.FC<TilePopoverProps> = ({
  x,
  y,
  closing,
  onPick,
  onDismiss,
  onExited,
  onPointerEnter,
  onPointerLeave,
}) => {
  const ref = useRef<HTMLDivElement>(null);
  const [left, setLeft] = useState(x - 30);

  // Keep the panel on screen.
  useLayoutEffect(() => {
    const width = ref.current?.offsetWidth ?? 0;
    setLeft(Math.max(8, Math.min(x - 30, window.innerWidth - width - 8)));
  }, [x]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onDismiss();
    };
    const onDown = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) onDismiss();
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('pointerdown', onDown, true);
    window.addEventListener('blur', onDismiss);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('pointerdown', onDown, true);
      window.removeEventListener('blur', onDismiss);
    };
  }, [onDismiss]);

  return createPortal(
    <div
      ref={ref}
      className={`win-tile-popover ${closing ? 'is-closing' : ''}`}
      style={{ left, top: y + 9, '--wtp-origin-x': `${x - left}px` } as React.CSSProperties}
      role="group"
      aria-label="Move and resize window"
      onPointerEnter={onPointerEnter}
      onPointerLeave={onPointerLeave}
      onAnimationEnd={(e) => {
        if (closing && e.target === ref.current) onExited();
      }}
    >
      <div className="wtp-label">Move &amp; Resize</div>
      <div className="wtp-row">
        {HALVES.map((glyph) => (
          <GlyphButton key={glyph.action} glyph={glyph} onPick={onPick} />
        ))}
      </div>
      <div className="wtp-row">
        {QUARTERS.map((glyph) => (
          <GlyphButton key={glyph.action} glyph={glyph} onPick={onPick} />
        ))}
      </div>
      <div className="wtp-label">Fill &amp; Arrange</div>
      <div className="wtp-row">
        {ARRANGE.map((glyph) => (
          <GlyphButton key={glyph.action} glyph={glyph} onPick={onPick} />
        ))}
      </div>
    </div>,
    document.body,
  );
};
