import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useOS } from '../../os/store';
import { ResultIcon } from '../spotlight/ResultIcon';
import { usePresence } from '../spotlight/usePresence';
import { cancelPowerRequest, confirmPowerRequest, powerPrompt, PowerRequest } from './powerPrompt';

/** Mirrors mb-alert-out in menubar.css. */
const EXIT_MS = 150;
/** Do nothing and the Mac goes ahead on its own, exactly as the real alert warns. */
const COUNTDOWN_S = 60;

interface Copy {
  title: string;
  /** The informative text, given the seconds left. */
  message: (seconds: string) => string;
  confirm: string;
  glyph: 'restart' | 'power';
}

const COPY: Record<PowerRequest, Copy> = {
  restart: {
    title: 'Are you sure you want to restart your computer now?',
    message: (s) => `If you do nothing, the computer will restart automatically in ${s}.`,
    confirm: 'Restart',
    glyph: 'restart',
  },
  'shut-down': {
    title: 'Are you sure you want to shut down your computer now?',
    message: (s) => `If you do nothing, the computer will shut down automatically in ${s}.`,
    confirm: 'Shut Down',
    glyph: 'power',
  },
  'log-out': {
    title: 'Are you sure you want to quit all applications and log out now?',
    message: (s) => `If you do nothing, you will be logged out automatically in ${s}.`,
    confirm: 'Log Out',
    glyph: 'power',
  },
};

const seconds = (n: number) => (n === 1 ? '1 second' : `${n} seconds`);

const Alert: React.FC<{ request: PowerRequest; closing: boolean }> = ({ request, closing }) => {
  const copy = COPY[request];
  const reopenWindows = powerPrompt.use((s) => s.reopenWindows);
  const [left, setLeft] = useState(COUNTDOWN_S);
  const boxRef = useRef<HTMLDivElement>(null);

  // The alert takes the keyboard like any new window, and gives it back when it goes.
  useLayoutEffect(() => {
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const box = boxRef.current;
    box?.focus({ preventScroll: true });
    return () => {
      // StrictMode rehearses this cleanup while the alert is still up: only hand focus back for real.
      if (powerPrompt.get().request) return;
      const active = document.activeElement;
      if (previous?.isConnected && (!active || active === document.body || box?.contains(active))) {
        previous.focus({ preventScroll: true });
      }
    };
  }, []);

  useEffect(() => {
    if (closing) return;
    const timer = window.setInterval(() => setLeft((n) => Math.max(0, n - 1)), 1000);
    return () => window.clearInterval(timer);
  }, [closing]);

  useEffect(() => {
    if (left === 0 && !closing) confirmPowerRequest();
  }, [left, closing]);

  useEffect(() => {
    if (closing) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' && e.key !== 'Enter') return;
      // An open menu owns both keys first.
      if (document.querySelector('.os-menu')) return;
      const target = e.target instanceof Element ? e.target : null;
      // Return on a button or the checkbox that has keyboard focus is that control's own business.
      if (e.key === 'Enter' && target?.closest('.mb-alert button, .mb-alert input')) return;
      e.preventDefault();
      e.stopPropagation();
      if (e.key === 'Enter') confirmPowerRequest();
      else cancelPowerRequest();
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [closing]);

  return (
    <div className={`mb-alert-layer ${closing ? 'is-closing' : ''}`}>
      <div ref={boxRef} className="mb-alert" role="alertdialog" aria-modal="false" aria-label={copy.title} tabIndex={-1}>
        <div className="mb-alert-icon">
          <ResultIcon icon={{ type: 'tile', glyph: copy.glyph, tone: 'gray' }} size={64} />
        </div>
        <h2 className="mb-alert-title">{copy.title}</h2>
        <p className="mb-alert-message" aria-live="off">
          {copy.message(seconds(left))}
        </p>
        <label className="mb-alert-check">
          <input
            type="checkbox"
            checked={reopenWindows}
            onChange={(e) => powerPrompt.set({ reopenWindows: e.target.checked })}
          />
          <span className="mb-alert-check-box" aria-hidden="true">
            <svg viewBox="0 0 14 14" width="14" height="14">
              <path d="M3.4 7.4l2.5 2.6 4.8-6" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </span>
          <span>Reopen windows when logging back in</span>
        </label>
        <div className="mb-alert-buttons">
          <button type="button" className="mb-push" onClick={cancelPowerRequest}>
            Cancel
          </button>
          <button type="button" className="mb-push is-default" onClick={confirmPowerRequest}>
            {copy.confirm}
          </button>
        </div>
      </div>
    </div>
  );
};

/** The confirmation alert for Restart, Shut Down and Log Out. Mounted once, by the menu bar. */
export const PowerAlert: React.FC = () => {
  const request = powerPrompt.use((s) => s.request);
  const power = useOS((s) => s.power);
  const { mounted, closing, generation } = usePresence(request !== null, EXIT_MS);
  // Keep drawing the same wording while the alert fades out.
  const shown = useRef<PowerRequest>('restart');
  if (request) shown.current = request;

  // Locking or sleeping by another route withdraws the question.
  useEffect(() => {
    if (power !== 'desktop') cancelPowerRequest();
  }, [power]);

  if (!mounted) return null;
  // A different question is a new alert: its countdown starts over.
  return <Alert key={`${generation}:${shown.current}`} request={shown.current} closing={closing} />;
};
