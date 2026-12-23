import React, { useEffect, useRef } from 'react';
import { ArrowUp, CircleAlert, Lock, X } from 'lucide-react';
import { profile } from '../../data/portfolio';

export type ComposerPhase = 'open' | 'closing' | 'sent';

interface ComposerProps {
  /** 'closing' fades the sheet out; 'sent' throws it off the top of the window. */
  phase: ComposerPhase;
  /** Counts presses of Send, so a repeated refusal shakes the sheet again. */
  attempt: number;
  fromName: string;
  fromEmail: string;
  subject: string;
  message: string;
  sending: boolean;
  error: string | null;
  setFromName: (value: string) => void;
  setFromEmail: (value: string) => void;
  setSubject: (value: string) => void;
  setMessage: (value: string) => void;
  onSubmit: (e: React.FormEvent) => void;
  onClose: () => void;
  /** The exit animation finished: unmount the sheet. */
  onGone: () => void;
}

/** The macOS activity indicator: eight spokes, stepped round. */
const Spinner = () => (
  <svg className="ml-spinner" viewBox="0 0 16 16" aria-hidden="true">
    {Array.from({ length: 8 }, (_, i) => (
      <rect key={i} x="7.1" y="1" width="1.8" height="4.4" rx="0.9" fill="currentColor" opacity={0.2 + (i / 7) * 0.8} transform={`rotate(${i * 45} 8 8)`} />
    ))}
  </svg>
);

/** The New Message sheet. It owns no state: the fields live in the Mail app, so closing it keeps a draft. */
export const Composer: React.FC<ComposerProps> = ({
  phase,
  attempt,
  fromName,
  fromEmail,
  sending,
  error,
  setFromName,
  setFromEmail,
  setSubject,
  setMessage,
  onSubmit,
  onClose,
  onGone,
  ...fields
}) => {
  // Sending clears the fields at once; the sheet keeps showing what was sent while it flies away.
  const shown = useRef({ subject: fields.subject, message: fields.message });
  if (phase === 'open') shown.current = { subject: fields.subject, message: fields.message };
  const { subject, message } = shown.current;

  const layerRef = useRef<HTMLDivElement>(null);
  const sheetRef = useRef<HTMLFormElement>(null);
  const emailRef = useRef<HTMLInputElement>(null);
  const bodyRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    // Start where the visitor has something left to fill in.
    (emailRef.current?.value ? bodyRef.current : emailRef.current)?.focus({ preventScroll: true });
  }, []);

  // A phone's on-screen keyboard covers the bottom of the page without resizing it: shorten the
  // sheet by what is covered, so the message body and the error banner stay above the keys.
  useEffect(() => {
    const viewport = window.visualViewport;
    const layer = layerRef.current;
    if (!viewport || !layer) return;
    const update = () => {
      const covered = layer.getBoundingClientRect().bottom - (viewport.offsetTop + viewport.height);
      layer.style.setProperty('--ml-keyboard', `${Math.max(0, Math.round(covered))}px`);
    };
    update();
    viewport.addEventListener('resize', update);
    viewport.addEventListener('scroll', update);
    return () => {
      viewport.removeEventListener('resize', update);
      viewport.removeEventListener('scroll', update);
    };
  }, []);

  // A refused message shakes the sheet, the way macOS refuses a wrong password.
  useEffect(() => {
    if (!error) return;
    const sheet = sheetRef.current;
    if (!sheet || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    sheet.animate(
      [0, -9, 8, -6, 5, -3, 0].map((x) => ({ transform: `translateX(${x}px)` })),
      { duration: 380, easing: 'ease-out' },
    );
  }, [error, attempt]);

  return (
    <div
      ref={layerRef}
      className={`ml-compose-layer is-${phase}`}
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.stopPropagation();
          onClose();
        }
      }}
    >
      <div className="ml-compose-scrim" onClick={onClose} />
      <form
        ref={sheetRef}
        className="ml-compose"
        noValidate
        aria-label="New Message"
        onSubmit={onSubmit}
        onAnimationEnd={(e) => {
          if (e.target === e.currentTarget && phase !== 'open') onGone();
        }}
      >
        <header className="ml-compose-head">
          <button type="button" className="ml-round-btn" aria-label="Close" onClick={onClose}>
            <X size={14} strokeWidth={2.4} />
          </button>
          <h2>{subject.trim() || 'New Message'}</h2>
          <button type="submit" className="ml-send-btn" aria-label="Send" title="Send message" disabled={sending}>
            {sending ? <Spinner /> : <ArrowUp size={16} strokeWidth={2.8} />}
          </button>
        </header>

        <div className="ml-field">
          <label>To:</label>
          <span className="ml-token" title={profile.links.email}>
            {profile.name}
          </span>
          <Lock className="ml-field-lock" size={11} strokeWidth={2.2} aria-label="Messages from this Mac always go to Usman" />
        </div>

        <div className="ml-field">
          <label htmlFor="mail-from-email">From:</label>
          <input
            ref={emailRef}
            id="mail-from-email"
            type="email"
            required
            value={fromEmail}
            disabled={sending}
            autoComplete="email"
            onChange={(e) => setFromEmail(e.target.value)}
            placeholder="your.email@domain.com (for reply + confirmation)"
          />
        </div>

        <div className="ml-field">
          <label htmlFor="mail-from-name">Name:</label>
          <input
            id="mail-from-name"
            type="text"
            value={fromName}
            disabled={sending}
            autoComplete="name"
            onChange={(e) => setFromName(e.target.value)}
            placeholder="Alex from Protocol Labs"
          />
        </div>

        <div className="ml-field">
          <label htmlFor="mail-subject">Subject:</label>
          <input id="mail-subject" type="text" value={subject} disabled={sending} onChange={(e) => setSubject(e.target.value)} />
        </div>

        <textarea
          ref={bodyRef}
          className="ml-compose-body"
          value={message}
          disabled={sending}
          aria-label="Message"
          onChange={(e) => setMessage(e.target.value)}
          placeholder="Write your message about Web3 engineering, smart contract audits, or collaborations..."
        />

        {error && (
          <div className="ml-compose-error" role="alert">
            <CircleAlert size={14} strokeWidth={2.2} aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}
      </form>
    </div>
  );
};
