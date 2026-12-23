import React, { useCallback, useEffect, useRef, useState } from 'react';
import { MOBILE_BREAKPOINT } from '../../os/apps';
import { os } from '../../os/store';
import { AppId } from '../../types/os';
import { TileAction, TilePopover } from './TilePopover';

interface TrafficLightsProps {
  id: AppId;
  onTile: (action: TileAction) => void;
}

/** Resting on the green light this long, or holding it down, opens the tiling popover, as in Sequoia. */
const HOVER_OPEN_MS = 500;
/** Time to travel from the light to the popover (or back) before it closes. */
const LEAVE_GRACE_MS = 240;

interface PopoverState {
  x: number;
  y: number;
  closing: boolean;
}

/**
 * Close, minimize, zoom. The glyphs stay hidden until the pointer is over the
 * group, then all three appear together (CSS: `.win-traffic-lights:hover`).
 */
export const TrafficLights: React.FC<TrafficLightsProps> = ({ id, onTile }) => {
  const zoomRef = useRef<HTMLButtonElement>(null);
  const timer = useRef(0);
  /** The press that opened the popover must not also zoom the window when it is let go. */
  const heldOpen = useRef(false);
  const [popover, setPopover] = useState<PopoverState | null>(null);

  const clearTimer = () => window.clearTimeout(timer.current);
  useEffect(() => clearTimer, []);

  const dismiss = useCallback(() => {
    clearTimer();
    setPopover((p) => (p && !p.closing ? { ...p, closing: true } : p));
  }, []);
  const exited = useCallback(() => setPopover(null), []);

  const openSoon = (held: boolean) => {
    clearTimer();
    if (window.innerWidth <= MOBILE_BREAKPOINT || (popover && !popover.closing)) return;
    timer.current = window.setTimeout(() => {
      const rect = zoomRef.current?.getBoundingClientRect();
      if (!rect) return;
      heldOpen.current = held;
      setPopover({ x: rect.left + rect.width / 2, y: rect.bottom, closing: false });
    }, HOVER_OPEN_MS);
  };

  const armOpen = (e: React.PointerEvent) => {
    if (e.pointerType === 'mouse' && e.buttons === 0) openSoon(false);
  };

  // Press and hold opens it too: the only way in for a finger, which cannot hover.
  const armHold = (e: React.PointerEvent) => {
    heldOpen.current = false;
    if (e.button === 0) openSoon(true);
  };

  // A finger "leaves" the moment it lifts, so only a mouse moving away closes the popover.
  const armClose = (e: React.PointerEvent) => {
    clearTimer();
    if (e.pointerType === 'mouse') timer.current = window.setTimeout(dismiss, LEAVE_GRACE_MS);
  };

  const pick = (action: TileAction) => {
    dismiss();
    onTile(action);
  };

  return (
    <div
      className="win-traffic-lights"
      role="group"
      aria-label="Window controls"
      data-no-drag
      data-popover={popover && !popover.closing ? '' : undefined}
    >
      <button type="button" className="tl-btn tl-close" aria-label="Close window" onClick={() => os.closeWindow(id)}>
        <svg viewBox="0 0 12 12" aria-hidden="true">
          <path d="M3.55 3.55l4.9 4.9M8.45 3.55l-4.9 4.9" />
        </svg>
      </button>
      <button
        type="button"
        className="tl-btn tl-min"
        aria-label="Minimize window"
        onClick={() => os.minimizeWindow(id)}
      >
        <svg viewBox="0 0 12 12" aria-hidden="true">
          <path d="M2.6 6h6.8" />
        </svg>
      </button>
      <button
        ref={zoomRef}
        type="button"
        className="tl-btn tl-zoom"
        aria-label="Zoom window"
        onPointerEnter={armOpen}
        onPointerLeave={armClose}
        onPointerDown={armHold}
        onPointerUp={clearTimer}
        onPointerCancel={clearTimer}
        onContextMenu={(e) => e.preventDefault()}
        onClick={() => {
          if (heldOpen.current) {
            heldOpen.current = false;
            return;
          }
          dismiss();
          if (window.innerWidth > MOBILE_BREAKPOINT) os.toggleMaximize(id);
        }}
      >
        <svg viewBox="0 0 12 12" aria-hidden="true">
          <path className="tl-solid" d="M3.3 3.3h4.55L3.3 7.85zM8.7 8.7H4.15L8.7 4.15z" />
        </svg>
      </button>
      {popover && (
        <TilePopover
          x={popover.x}
          y={popover.y}
          closing={popover.closing}
          onPick={pick}
          onDismiss={dismiss}
          onExited={exited}
          onPointerEnter={clearTimer}
          onPointerLeave={armClose}
        />
      )}
    </div>
  );
};
