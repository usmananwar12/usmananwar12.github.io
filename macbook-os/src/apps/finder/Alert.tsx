import './kit.css';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { prefersReducedMotion } from '../../os/motion';

export interface AlertProps {
  /** The app's icon, 64px. */
  icon: React.ReactNode;
  /** The bold message. */
  title: string;
  /** The smaller informative text under it. */
  message?: string;
  confirmLabel: string;
  /** Omit for an alert with a single button. */
  cancelLabel?: string;
  /** Styles the confirm button as an action that cannot be undone. */
  destructive?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

const EXIT_MS = 150;

/**
 * A macOS alert, modal to the window it is rendered in (its app root must be
 * position: relative). Return confirms, Escape cancels, and the window behind
 * is dimmed and out of reach until one of them happens.
 */
export const Alert: React.FC<AlertProps> = ({
  icon,
  title,
  message,
  confirmLabel,
  cancelLabel,
  destructive,
  onConfirm,
  onCancel,
}) => {
  const [closing, setClosing] = useState(false);
  const boxRef = useRef<HTMLDivElement>(null);
  const done = useRef(false);

  const finish = useCallback((then: () => void) => {
    if (done.current) return;
    done.current = true;
    setClosing(true);
    window.setTimeout(then, prefersReducedMotion() ? 0 : EXIT_MS);
  }, []);

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    boxRef.current?.focus({ preventScroll: true });
    return () => previous?.focus?.({ preventScroll: true });
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' && e.key !== 'Enter') return;
      // A button that has keyboard focus answers Return itself.
      if (e.key === 'Enter' && (e.target as HTMLElement).closest?.('.fk-alert button')) return;
      e.preventDefault();
      e.stopPropagation();
      finish(e.key === 'Enter' ? onConfirm : onCancel);
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [finish, onConfirm, onCancel]);

  return (
    <div className={`fk-alert-layer ${closing ? 'is-closing' : ''}`}>
      <div className="fk-alert-scrim" />
      <div ref={boxRef} className="fk-alert" role="alertdialog" aria-modal="true" aria-label={title} tabIndex={-1}>
        <div className="fk-alert-icon">{icon}</div>
        <h2>{title}</h2>
        {message ? <p>{message}</p> : null}
        <div className="fk-alert-buttons">
          {cancelLabel ? (
            <button type="button" className="fk-push is-large" onClick={() => finish(onCancel)}>
              {cancelLabel}
            </button>
          ) : null}
          <button
            type="button"
            className={`fk-push is-large ${destructive ? 'is-destructive' : 'is-default'}`}
            onClick={() => finish(onConfirm)}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
};
