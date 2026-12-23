import React, { useLayoutEffect, useRef, useState } from 'react';
import { ChevronRight, ChevronsUpDown } from 'lucide-react';
import { Menu } from '../../components/ui/Menu';

const clamp01 = (n: number) => Math.max(0, Math.min(1, n));

/* ── Switch ─────────────────────────────────────────────────────────────── */

interface SwitchProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  /** Accessible name: the row's label. */
  label: string;
}

/** The mini switch System Settings uses in every row: 26 × 15 with a 13px knob. */
export const Switch: React.FC<SwitchProps> = ({ checked, onChange, label }) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    aria-label={label}
    className={`set-switch ${checked ? 'is-on' : ''}`}
    onClick={() => onChange(!checked)}
  >
    <span className="set-switch-knob" />
  </button>
);

/* ── Slider ─────────────────────────────────────────────────────────────── */

interface SliderProps {
  label: string;
  value: number;
  min: number;
  max: number;
  /** Fires while dragging, at most once per frame and only when the rounded value changes. */
  onChange: (value: number) => void;
  /** The drag, click or key press finished. */
  onCommit?: (value: number) => void;
}

const KNOB = 16;

/**
 * A linear macOS slider. The position is a CSS variable written straight to the
 * element once per frame; the store only hears about it when the integer changes.
 */
export const Slider: React.FC<SliderProps> = ({ label, value, min, max, onChange, onCommit }) => {
  const ref = useRef<HTMLDivElement>(null);
  const drag = useRef({ active: false, moved: false, raf: 0, t: 0, value, left: 0, travel: 1 });
  const handlers = useRef({ onChange, onCommit });
  handlers.current = { onChange, onCommit };

  useLayoutEffect(() => {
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
    d.left = rect.left + KNOB / 2;
    d.travel = Math.max(1, rect.width - KNOB);
    d.active = true;
    d.moved = false;
    el.setPointerCapture(e.pointerId);
    el.classList.add('is-pressed');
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
    e.currentTarget.classList.remove('is-dragging', 'is-pressed');
    handlers.current.onCommit?.(d.value);
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const step = (max - min) / 16;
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
      className="set-slider"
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
      <span className="set-slider-track">
        <span className="set-slider-fill" />
      </span>
      <span className="set-slider-knob" />
    </div>
  );
};

/* ── Segmented control ──────────────────────────────────────────────────── */

interface SegmentedProps<T extends string> {
  label: string;
  options: readonly { id: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
}

/** Equal-width segments with one raised thumb that springs to the selection. */
export function Segmented<T extends string>({ label, options, value, onChange }: SegmentedProps<T>) {
  const index = Math.max(0, options.findIndex((o) => o.id === value));
  return (
    <div
      className="set-seg"
      role="radiogroup"
      aria-label={label}
      style={{ '--n': options.length, '--i': index } as React.CSSProperties}
      onKeyDown={(e) => {
        const dir = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
        if (!dir) return;
        e.preventDefault();
        const next = options[Math.max(0, Math.min(options.length - 1, index + dir))];
        if (next.id !== value) onChange(next.id);
      }}
    >
      <span className="set-seg-thumb" aria-hidden="true" />
      {options.map((option, i) => (
        <button
          key={option.id}
          type="button"
          role="radio"
          aria-checked={option.id === value}
          tabIndex={option.id === value ? 0 : -1}
          className={`set-seg-item ${option.id === value ? 'is-selected' : ''} ${
            i === index - 1 || i === index || i === options.length - 1 ? 'no-sep' : ''
          }`}
          onClick={() => onChange(option.id)}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

/* ── Pop-up button ──────────────────────────────────────────────────────── */

interface PopUpProps {
  label: string;
  options: readonly string[];
  value: string;
  onChange: (value: string) => void;
}

const MENU_ROW = 24;

/** A borderless pop-up button. Its menu opens with the current choice over the button, as AppKit does. */
export const PopUp: React.FC<PopUpProps> = ({ label, options, value, onChange }) => {
  const ref = useRef<HTMLButtonElement>(null);
  const [menu, setMenu] = useState<{ x: number; y: number } | null>(null);

  const open = () => {
    const rect = ref.current?.getBoundingClientRect();
    if (!rect) return;
    const index = Math.max(0, options.indexOf(value));
    setMenu({ x: rect.left - 22, y: rect.top + (rect.height - MENU_ROW) / 2 - 5 - index * MENU_ROW });
  };

  return (
    <>
      <button
        ref={ref}
        type="button"
        className={`set-popup ${menu ? 'is-open' : ''}`}
        aria-label={`${label}: ${value}`}
        aria-haspopup="menu"
        onClick={open}
      >
        <span>{value}</span>
        <ChevronsUpDown size={12} strokeWidth={2.2} aria-hidden="true" />
      </button>
      {menu && (
        <Menu
          x={menu.x}
          y={menu.y}
          label={label}
          minWidth={(ref.current?.offsetWidth ?? 0) + 30}
          items={options.map((option) => ({
            label: option,
            checked: option === value,
            onSelect: () => onChange(option),
          }))}
          onClose={() => setMenu(null)}
        />
      )}
    </>
  );
};

/* ── Push button ────────────────────────────────────────────────────────── */

export const PushButton: React.FC<React.ButtonHTMLAttributes<HTMLButtonElement>> = ({ className, ...rest }) => (
  <button type="button" className={`fk-push set-btn ${className ?? ''}`} {...rest} />
);

/* ── Grouped inset lists ────────────────────────────────────────────────── */

interface GroupProps {
  title?: string;
  /** Explanatory text under the group, in secondary type. */
  footer?: React.ReactNode;
  children: React.ReactNode;
}

export const Group: React.FC<GroupProps> = ({ title, footer, children }) => (
  <section className="set-section">
    {title && <h3 className="set-section-title">{title}</h3>}
    <div className="set-group">{children}</div>
    {footer && <p className="set-section-footer">{footer}</p>}
  </section>
);

interface RowProps {
  label: React.ReactNode;
  /** A second line of secondary text under the label. */
  sub?: React.ReactNode;
  icon?: React.ReactNode;
  /** The control, or a read-only value, on the trailing edge. */
  children?: React.ReactNode;
  /** Makes the whole row a button with a trailing chevron: it pushes a sub-page. */
  onOpen?: () => void;
  /** Stack the control under the label instead of beside it. */
  stacked?: boolean;
}

export const Row: React.FC<RowProps> = ({ label, sub, icon, children, onOpen, stacked }) => {
  const body = (
    <>
      {icon && <span className="set-row-icon">{icon}</span>}
      <span className="set-row-text">
        <span className="set-row-label">{label}</span>
        {sub && <span className="set-row-sub">{sub}</span>}
      </span>
      {children && <span className="set-row-control">{children}</span>}
      {onOpen && <ChevronRight className="set-row-chevron" size={14} strokeWidth={2.4} aria-hidden="true" />}
    </>
  );
  if (onOpen) {
    return (
      <button type="button" className="set-row is-link" onClick={onOpen}>
        {body}
      </button>
    );
  }
  return <div className={`set-row ${stacked ? 'is-stacked' : ''}`}>{body}</div>;
};

/** A read-only value on the trailing edge of a row. */
export const Value: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <span className="set-value">{children}</span>
);
