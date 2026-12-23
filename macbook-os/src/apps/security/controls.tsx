import React from 'react';
import { Severity, severityMeta } from './data';

interface SegmentedProps<T extends string> {
  label: string;
  options: { id: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
}

/** A native segmented control: equal segments, with the selection sliding under the labels. */
export function Segmented<T extends string>({ label, options, value, onChange }: SegmentedProps<T>) {
  const index = Math.max(0, options.findIndex((o) => o.id === value));
  return (
    <div
      className="cs-seg"
      role="radiogroup"
      aria-label={label}
      style={{ '--cs-seg-count': options.length, '--cs-seg-index': index } as React.CSSProperties}
      onKeyDown={(e) => {
        if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
        e.preventDefault();
        const nextIndex = (index + (e.key === 'ArrowRight' ? 1 : -1) + options.length) % options.length;
        onChange(options[nextIndex].id);
        // In a radio group the keyboard focus travels with the selection.
        e.currentTarget.querySelectorAll<HTMLElement>('[role="radio"]')[nextIndex]?.focus();
      }}
    >
      <span className="cs-seg-thumb" aria-hidden="true" />
      {options.map((option) => (
        <button
          key={option.id}
          type="button"
          role="radio"
          aria-checked={option.id === value}
          tabIndex={option.id === value ? 0 : -1}
          className={`cs-seg-item ${option.id === value ? 'is-selected' : ''}`}
          onClick={() => onChange(option.id)}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

/** The severity mark used everywhere: a system-colour dot and the word. */
export const SeverityLabel: React.FC<{ severity: Severity; children?: React.ReactNode }> = ({ severity, children }) => (
  <span className="cs-sev">
    <i className={`cs-dot is-${severity}`} aria-hidden="true" />
    {children ?? severityMeta(severity).label}
  </span>
);
