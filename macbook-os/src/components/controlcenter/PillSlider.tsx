import React, { useLayoutEffect, useRef } from 'react';

interface PillSliderProps {
  /** Accessible name, e.g. "Display brightness". */
  label: string;
  value: number;
  min: number;
  max: number;
  /** Fires while dragging, at most once per frame and only when the rounded value changes. */
  onChange: (value: number) => void;
  /** Pointer went down on the track. */
  onBegin?: () => void;
  /** The drag or key press finished. */
  onCommit?: (value: number) => void;
  /** The glyph drawn inside the leading end of the track. */
  children: React.ReactNode;
}

const clamp01 = (n: number) => Math.max(0, Math.min(1, n));

/**
 * The Control Center slider: a pill track whose fill ends in a round knob, with the glyph
 * sitting inside the fill. The position lives in a CSS variable written straight to the
 * element once per frame, so dragging never waits for React.
 */
export const PillSlider: React.FC<PillSliderProps> = ({ label, value, min, max, onChange, onBegin, onCommit, children }) => {
  const ref = useRef<HTMLDivElement>(null);
  const drag = useRef({ active: false, moved: false, raf: 0, t: 0, value, left: 0, travel: 1 });
  const handlers = useRef({ onChange, onCommit });
  handlers.current = { onChange, onCommit };

  useLayoutEffect(() => {
    // While a drag is live the pointer owns the position; the store only echoes it back rounded.
    if (drag.current.active) return;
    drag.current.value = value;
    ref.current?.style.setProperty('--t', String(clamp01((value - min) / (max - min))));
  }, [value, min, max]);

  const flush = () => {
    const d = drag.current;
    d.raf = 0;
    ref.current?.style.setProperty('--t', d.t.toFixed(4));
    const next = Math.round(min + d.t * (max - min));
    if (next !== d.value) {
      d.value = next;
      handlers.current.onChange(next);
    }
  };

  const track = (clientX: number) => {
    const d = drag.current;
    d.t = clamp01((clientX - d.left) / d.travel);
    if (!d.raf) d.raf = requestAnimationFrame(flush);
  };

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    const el = e.currentTarget;
    const rect = el.getBoundingClientRect();
    const d = drag.current;
    // The knob is as wide as the track is tall and its centre follows the pointer.
    d.left = rect.left + rect.height / 2;
    d.travel = Math.max(1, rect.width - rect.height);
    d.active = true;
    d.moved = false;
    el.setPointerCapture(e.pointerId);
    onBegin?.();
    track(e.clientX);
  };

  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d.active) return;
    if (!d.moved) {
      // A click glides to the pointer; from the first movement the knob is glued to it.
      d.moved = true;
      e.currentTarget.classList.add('is-dragging');
    }
    track(e.clientX);
  };

  const onPointerEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d.active) return;
    if (d.raf) {
      cancelAnimationFrame(d.raf);
      flush();
    }
    d.active = false;
    e.currentTarget.classList.remove('is-dragging');
    handlers.current.onCommit?.(d.value);
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const step = (max - min) / 16; // the same sixteen steps as the brightness and volume keys
    let next: number;
    if (e.key === 'ArrowRight' || e.key === 'ArrowUp') next = value + step;
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') next = value - step;
    else if (e.key === 'Home') next = min;
    else if (e.key === 'End') next = max;
    else return;
    e.preventDefault();
    next = Math.round(Math.max(min, Math.min(max, next)));
    if (next === value) return;
    onChange(next);
    onCommit?.(next);
  };

  return (
    <div
      ref={ref}
      className="ctrl-slider"
      role="slider"
      tabIndex={0}
      aria-label={label}
      aria-valuemin={min}
      aria-valuemax={max}
      aria-valuenow={value}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerEnd}
      onPointerCancel={onPointerEnd}
      onKeyDown={onKeyDown}
    >
      <span className="ctrl-slider__fill" />
      <span className="ctrl-slider__knob" />
      <span className="ctrl-slider__glyph">{children}</span>
    </div>
  );
};
