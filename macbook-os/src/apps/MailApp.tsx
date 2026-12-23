import './finder/kit.css';
import '../styles/apps/mail.css';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  CheckCircle2,
  ChevronLeft,
  Copy,
  FileText,
  Flag,
  Forward,
  Inbox,
  ListFilter,
  Mail,
  Reply,
  ReplyAll,
  Search,
  Send,
  SquarePen,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import { Menu, MenuEntry } from '../components/ui/Menu';
import { profile } from '../data/portfolio';
import { os, useActiveAppId } from '../os/store';
import { useKeyFocus } from './finder/useKeyFocus';
import { Composer, ComposerPhase } from './mail/Composer';
import { DEFAULT_SUBJECT, fullDate, INBOX, listDate, MailboxId, MailMessage, mailStore, SendResult } from './mail/messages';

type NarrowPane = 'mailboxes' | 'list' | 'message';

const MAILBOXES: { id: MailboxId; label: string; icon: React.ReactNode }[] = [
  { id: 'inbox', label: 'Inbox', icon: <Inbox size={16} strokeWidth={1.8} /> },
  { id: 'drafts', label: 'Drafts', icon: <FileText size={16} strokeWidth={1.8} /> },
  { id: 'sent', label: 'Sent', icon: <Send size={15} strokeWidth={1.8} /> },
];

const channels = [
  { label: 'GitHub', handle: '@usmananwar11', href: profile.links.github },
  { label: 'GitHub (Alt)', handle: '@usmananwar12', href: profile.links.githubAlt },
  { label: 'LinkedIn', handle: 'in/musman-anwar', href: profile.links.linkedin },
  { label: 'X / Twitter', handle: '@Usman_Anwar9957', href: profile.links.x },
  { label: 'Telegram', handle: '@usmananwar9957', href: profile.links.telegram },
];

const DRAFT_ID = 'draft';

const setFromName = (fromName: string) => mailStore.set({ fromName, draftTime: Date.now() });
const setFromEmail = (fromEmail: string) => mailStore.set({ fromEmail, draftTime: Date.now() });
const setSubject = (subject: string) => mailStore.set({ subject, draftTime: Date.now() });
const setMessage = (message: string) => mailStore.set({ message, draftTime: Date.now() });

interface MailAppProps {
  /** 'compose' opens a new message. */
  payload?: string;
}

export const MailApp: React.FC<MailAppProps> = ({ payload }) => {
  const fromName = mailStore.use((s) => s.fromName);
  const fromEmail = mailStore.use((s) => s.fromEmail);
  const subject = mailStore.use((s) => s.subject);
  const message = mailStore.use((s) => s.message);
  const draftTime = mailStore.use((s) => s.draftTime);
  const sent = mailStore.use((s) => s.sent);
  const read = mailStore.use((s) => s.read);
  const flagged = mailStore.use((s) => s.flagged);
  const [copied, setCopied] = useState(false);

  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [, setResult] = useState<SendResult | null>(null);

  const [mailbox, setMailbox] = useState<MailboxId>('inbox');
  const [selectedId, setSelectedId] = useState<string | null>('welcome');
  const [query, setQuery] = useState('');
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [composer, setComposer] = useState<ComposerPhase | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [checking, setChecking] = useState(false);
  const [narrowPane, setNarrowPane] = useState<NarrowPane>('list');
  const [menu, setMenu] = useState<{ x: number; y: number; items: MenuEntry[]; label: string } | null>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const copyTimer = useRef(0);
  const checkTimer = useRef(0);

  useKeyFocus(useActiveAppId() === 'mail', listRef);

  /** Toolbar buttons act on the selected message without taking the keyboard from the list. */
  const keepFocusInList = (e: React.MouseEvent) => {
    if ((e.target as HTMLElement).closest('.ml-search')) return;
    e.preventDefault();
    listRef.current?.focus({ preventScroll: true });
  };

  useEffect(
    () => () => {
      window.clearTimeout(copyTimer.current);
      window.clearTimeout(checkTimer.current);
    },
    [],
  );

  const handleCopyEmail = () => {
    navigator.clipboard?.writeText(profile.links.email).catch(() => {});
    setCopied(true);
    window.clearTimeout(copyTimer.current);
    copyTimer.current = window.setTimeout(() => setCopied(false), 2000);
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setResult(null);

    if (!fromEmail.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(fromEmail.trim())) {
      setError('Please enter a valid email address in the "From" field so Usman can reach back out.');
      return;
    }
    if (!message.trim()) {
      setError('Please write a message before sending.');
      return;
    }

    setSending(true);
    try {
      const apiBase = import.meta.env.VITE_MAIL_API_URL || '';
      const res = await fetch(`${apiBase}/api/send-email`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fromName: fromName.trim(),
          fromEmail: fromEmail.trim(),
          subject: subject.trim(),
          message: message.trim(),
        }),
      });

      // A host without the mail service answers with an HTML error page, not JSON.
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.ok) {
        throw new Error(data?.error || 'Could not deliver message. Please try again.');
      }

      setResult(data as SendResult);
      setMessage('');
      handleSent(data as SendResult);
    } catch (err) {
      // fetch rejects with a TypeError ("Failed to fetch") when the server cannot be reached at all.
      setError(err instanceof Error && !(err instanceof TypeError) ? err.message : 'Network error while sending email.');
    } finally {
      setSending(false);
    }
  };

  /** The server accepted the message: file it under Sent and send the sheet on its way. */
  const handleSent = (result: SendResult) => {
    const id = `sent-${Date.now()}`;
    const record: MailMessage = {
      id,
      mailbox: 'sent',
      fromName: fromName.trim() || fromEmail.trim(),
      fromEmail: fromEmail.trim(),
      toName: profile.name,
      subject: subject.trim() || '(No Subject)',
      text: message.trim(),
      time: Date.now(),
      result,
    };
    mailStore.set((s) => ({ sent: [record, ...s.sent], subject: DEFAULT_SUBJECT }));
    setComposer('sent');
    setMailbox('sent');
    setQuery('');
    setUnreadOnly(false);
    setSelectedId(id);
    setNarrowPane('message');
    os.playSound('open');
    os.notify({ app: 'mail', title: 'Message Sent', body: `Delivered to ${result.deliveredTo}.`, action: { app: 'mail' } });
  };

  /* ── What is on screen ─────────────────────────────────────────────── */

  const hasDraft = message.trim() !== '';
  const draft = useMemo<MailMessage | null>(
    () =>
      hasDraft
        ? {
            id: DRAFT_ID,
            mailbox: 'drafts',
            fromName: fromName.trim() || 'You',
            fromEmail: fromEmail.trim(),
            toName: profile.name,
            subject: subject.trim() || '(No Subject)',
            text: message,
            time: draftTime,
          }
        : null,
    [hasDraft, fromName, fromEmail, subject, message, draftTime],
  );

  const unread = useMemo(() => INBOX.filter((m) => !read.includes(m.id)).length, [read]);
  const counts: Record<MailboxId, number> = { inbox: unread, drafts: draft ? 1 : 0, sent: 0 };

  const search = query.trim().toLowerCase();
  const messages = useMemo(() => {
    const all = mailbox === 'inbox' ? INBOX : mailbox === 'sent' ? sent : draft ? [draft] : [];
    return all
      .filter((m) => !unreadOnly || mailbox !== 'inbox' || !read.includes(m.id) || m.id === selectedId)
      .filter((m) => !search || `${m.fromName} ${m.subject} ${m.text}`.toLowerCase().includes(search));
  }, [mailbox, sent, draft, unreadOnly, read, search, selectedId]);

  const selected = messages.find((m) => m.id === selectedId) ?? null;
  const mailboxLabel = MAILBOXES.find((m) => m.id === mailbox)!.label;

  useEffect(() => {
    os.setWindowTitle('mail', mailboxLabel);
  }, [mailboxLabel]);

  /* ── Actions ───────────────────────────────────────────────────────── */

  const select = useCallback((m: MailMessage) => {
    setSelectedId(m.id);
    setNarrowPane('message');
    if (m.mailbox === 'inbox' && !mailStore.get().read.includes(m.id)) mailStore.set((s) => ({ read: [...s.read, m.id] }));
  }, []);

  const chooseMailbox = (id: MailboxId) => {
    setMailbox(id);
    setQuery('');
    setNarrowPane('list');
    const first = id === 'inbox' ? INBOX[0] : id === 'sent' ? sent[0] : draft;
    setSelectedId(first?.id ?? null);
    if (first?.mailbox === 'inbox' && !read.includes(first.id)) mailStore.set((s) => ({ read: [...s.read, first.id] }));
  };

  const compose = (withSubject?: string) => {
    setError(null);
    if (withSubject) setSubject(withSubject);
    setComposer('open');
  };

  useEffect(() => {
    if (payload !== 'compose') return;
    setError(null);
    setComposer('open');
    os.clearPayload('mail');
  }, [payload]);

  const reply = (m: MailMessage, prefix: 'Re' | 'Fwd' = 'Re') =>
    compose(m.mailbox === 'inbox' ? `${prefix}: ${m.subject.replace(/^(Re|Fwd): /, '')}` : undefined);

  const closeComposer = () => {
    if (!sending) setComposer((phase) => (phase === 'open' ? 'closing' : phase));
  };

  const toggleFlag = (m: MailMessage) =>
    mailStore.set((s) => ({ flagged: s.flagged.includes(m.id) ? s.flagged.filter((id) => id !== m.id) : [...s.flagged, m.id] }));

  const canDelete = !!selected && selected.mailbox !== 'inbox';
  const deleteSelected = () => {
    if (!selected || selected.mailbox === 'inbox') return;
    os.playSound('trash');
    if (selected.mailbox === 'drafts') mailStore.set({ message: '', subject: DEFAULT_SUBJECT });
    else mailStore.set((s) => ({ sent: s.sent.filter((m) => m.id !== selected.id) }));
    setSelectedId(null);
    setNarrowPane('list');
  };

  const getMail = () => {
    setChecking(true);
    window.clearTimeout(checkTimer.current);
    checkTimer.current = window.setTimeout(() => setChecking(false), 1100);
  };

  const onListKeyDown = (e: React.KeyboardEvent) => {
    const index = messages.findIndex((m) => m.id === selectedId);
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      const next = messages[Math.max(0, Math.min(messages.length - 1, index + (e.key === 'ArrowDown' ? 1 : -1)))];
      if (next) select(next);
    } else if (e.key === 'Enter' && selected) {
      e.preventDefault();
      if (selected.mailbox === 'drafts') compose();
      else reply(selected);
    } else if ((e.key === 'Backspace' || e.key === 'Delete') && canDelete) {
      e.preventDefault();
      deleteSelected();
    }
  };

  const rowMenu = (e: React.MouseEvent, m: MailMessage) => {
    e.preventDefault();
    select(m);
    const items: MenuEntry[] =
      m.mailbox === 'drafts'
        ? [
            { label: 'Continue Writing', onSelect: () => compose() },
            { type: 'separator' },
            { label: 'Discard Draft', onSelect: deleteSelected },
          ]
        : [
            { label: 'Reply', shortcut: '⌘R', onSelect: () => reply(m) },
            { label: 'Forward', shortcut: '⇧⌘F', onSelect: () => reply(m, 'Fwd') },
            { type: 'separator' },
            { label: flagged.includes(m.id) ? 'Clear Flag' : 'Flag', onSelect: () => toggleFlag(m) },
            {
              label: 'Mark as Unread',
              disabled: m.mailbox !== 'inbox',
              onSelect: () => mailStore.set((s) => ({ read: s.read.filter((id) => id !== m.id) })),
            },
            { type: 'separator' },
            { label: 'Copy Address', onSelect: handleCopyEmail },
          ];
    setMenu({ x: e.clientX, y: e.clientY, items, label: m.subject });
  };

  const channelMenu = (e: React.MouseEvent, channel: (typeof channels)[number]) => {
    e.preventDefault();
    setMenu({
      x: e.clientX,
      y: e.clientY,
      label: channel.label,
      items: [
        { label: 'Open Link', onSelect: () => window.open(channel.href, '_blank', 'noopener,noreferrer') },
        { label: 'Copy Link', onSelect: () => navigator.clipboard?.writeText(channel.href).catch(() => {}) },
      ],
    });
  };

  const subtitle = checking
    ? 'Checking for Mail…'
    : mailbox === 'inbox'
      ? unread
        ? `${INBOX.length} Messages, ${unread} Unread`
        : `${INBOX.length} Messages`
      : `${messages.length} ${mailbox === 'drafts' ? 'Draft' : 'Message'}${messages.length === 1 ? '' : 's'}`;

  return (
    <div className="fk ml-app" data-narrow-pane={narrowPane}>
      <div className="ml-layout" inert={composer === 'open'}>
        <aside className="ml-sidebar">
          <div className="ml-side-top" data-window-drag />
          <nav className="ml-mailboxes" aria-label="Mailboxes">
            <div className="ml-side-head">Favorites</div>
            {MAILBOXES.map((box) => (
              <button
                key={box.id}
                type="button"
                className={`ml-side-row ${mailbox === box.id ? 'is-selected' : ''}`}
                aria-current={mailbox === box.id ? 'true' : undefined}
                onClick={() => chooseMailbox(box.id)}
              >
                <span className="ml-side-icon">{box.icon}</span>
                <span className="ml-side-label">{box.label}</span>
                {counts[box.id] > 0 && <span className="ml-side-count">{counts[box.id]}</span>}
              </button>
            ))}

            <div className="ml-side-head">VIPs</div>
            {channels.map((ch) => (
              <a
                key={ch.label}
                href={ch.href}
                target="_blank"
                rel="noopener noreferrer"
                className="ml-side-row"
                title={`${ch.label} · ${ch.handle}`}
                draggable={false}
                onContextMenu={(e) => channelMenu(e, ch)}
              >
                <span className="ml-side-icon">
                  <Star size={15} strokeWidth={1.8} />
                </span>
                <span className="ml-side-label">{ch.label}</span>
                <span className="ml-side-handle">{ch.handle}</span>
              </a>
            ))}
          </nav>

          <button type="button" className="ml-address" onClick={handleCopyEmail} title="Copy Usman’s email address">
            <span className="ml-address-text">{copied ? 'Copied to Clipboard' : profile.links.email}</span>
            {copied ? <Check size={13} strokeWidth={2.4} /> : <Copy size={12} strokeWidth={2} />}
          </button>
        </aside>

        <div className="ml-main">
          <header className="ml-toolbar" data-window-drag onMouseDown={keepFocusInList}>
            <div className="ml-tb-list">
              <button type="button" className="ml-narrow-back" aria-label="Mailboxes" onClick={() => setNarrowPane('mailboxes')}>
                <ChevronLeft size={20} strokeWidth={2.2} aria-hidden="true" />
              </button>
              <div className="ml-tb-title">
                <strong>{mailboxLabel}</strong>
                <span>{subtitle}</span>
              </div>
              <button
                type="button"
                className={`fk-tb-btn ml-tb-btn ${unreadOnly ? 'is-on' : ''}`}
                aria-label="Filter by Unread"
                aria-pressed={unreadOnly}
                title="Show only unread messages"
                onClick={() => setUnreadOnly((v) => !v)}
              >
                <ListFilter size={16} strokeWidth={1.9} />
              </button>
              <button type="button" className="fk-tb-btn ml-tb-btn ml-narrow-compose" aria-label="New Message" onClick={() => compose()}>
                <SquarePen size={16} strokeWidth={1.8} />
              </button>
            </div>

            <div className="ml-tb-viewer">
              <button type="button" className="ml-narrow-back" onClick={() => setNarrowPane('list')}>
                <ChevronLeft size={20} strokeWidth={2.2} aria-hidden="true" />
                <span>{mailboxLabel}</span>
              </button>
              <button type="button" className="fk-tb-btn ml-tb-btn ml-tb-extra" aria-label="Get Mail" title="Get new messages" onClick={getMail}>
                <Mail size={16} strokeWidth={1.8} />
              </button>
              <button type="button" className="fk-tb-btn ml-tb-btn" aria-label="New Message" title="Compose a new message" onClick={() => compose()}>
                <SquarePen size={16} strokeWidth={1.8} />
              </button>
              <span className="ml-tb-space" />
              <button type="button" className="fk-tb-btn ml-tb-btn" aria-label="Delete" title="Delete the selected message" disabled={!canDelete} onClick={deleteSelected}>
                <Trash2 size={16} strokeWidth={1.8} />
              </button>
              <span className="ml-tb-gap" />
              <button type="button" className="fk-tb-btn ml-tb-btn" aria-label="Reply" title="Reply to Usman" disabled={!selected} onClick={() => selected && (selected.mailbox === 'drafts' ? compose() : reply(selected))}>
                <Reply size={17} strokeWidth={1.8} />
              </button>
              <button type="button" className="fk-tb-btn ml-tb-btn ml-tb-extra" aria-label="Reply All" title="Reply to all" disabled={!selected || selected.mailbox === 'drafts'} onClick={() => selected && reply(selected)}>
                <ReplyAll size={17} strokeWidth={1.8} />
              </button>
              <button type="button" className="fk-tb-btn ml-tb-btn ml-tb-extra" aria-label="Forward" title="Forward" disabled={!selected || selected.mailbox === 'drafts'} onClick={() => selected && reply(selected, 'Fwd')}>
                <Forward size={17} strokeWidth={1.8} />
              </button>
              <span className="ml-tb-gap" />
              <button
                type="button"
                className={`fk-tb-btn ml-tb-btn ${selected && flagged.includes(selected.id) ? 'is-flagged' : ''}`}
                aria-label="Flag"
                title="Flag the selected message"
                disabled={!selected || selected.mailbox === 'drafts'}
                onClick={() => selected && toggleFlag(selected)}
              >
                <Flag size={15} strokeWidth={1.8} />
              </button>
              <span className="ml-tb-space" />
              <label className="fk-search ml-search">
                <Search size={13} strokeWidth={2.2} aria-hidden="true" />
                <input
                  ref={searchRef}
                  type="text"
                  value={query}
                  placeholder="Search"
                  aria-label="Search messages"
                  spellCheck={false}
                  onChange={(e) => setQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key !== 'Escape') return;
                    e.stopPropagation();
                    // Escape clears the search first, then hands the keyboard back to the list.
                    if (query) setQuery('');
                    else listRef.current?.focus({ preventScroll: true });
                  }}
                />
                {query && (
                  <button
                    type="button"
                    className="fk-search-clear"
                    aria-label="Clear search"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => {
                      setQuery('');
                      searchRef.current?.focus();
                    }}
                  >
                    <X size={9} strokeWidth={3.4} />
                  </button>
                )}
              </label>
            </div>
          </header>

          <div className="ml-body">
            <div ref={listRef} className="ml-list" role="listbox" aria-label={mailboxLabel} tabIndex={0} onKeyDown={onListKeyDown}>
              {messages.map((m) => {
                const isUnread = m.mailbox === 'inbox' && !read.includes(m.id);
                return (
                  <div
                    key={m.id}
                    role="option"
                    aria-selected={m.id === selectedId}
                    className={`ml-row ${m.id === selectedId ? 'is-selected' : ''} ${isUnread ? 'is-unread' : ''}`}
                    onClick={() => select(m)}
                    onDoubleClick={() => m.mailbox === 'drafts' && compose()}
                    onContextMenu={(e) => rowMenu(e, m)}
                  >
                    <span className="ml-row-dot" aria-label={isUnread ? 'Unread' : undefined} />
                    <div className="ml-row-top">
                      <span className="ml-row-from">{m.mailbox === 'inbox' ? m.fromName : m.toName}</span>
                      {flagged.includes(m.id) && <Flag className="ml-row-flag" size={11} strokeWidth={2} fill="currentColor" aria-label="Flagged" />}
                      <span className="ml-row-time">{listDate(m.time)}</span>
                    </div>
                    <div className="ml-row-subject">{m.subject}</div>
                    <div className="ml-row-preview">{m.text}</div>
                  </div>
                );
              })}
              {!messages.length && <div className="ml-list-empty">{search ? 'No Results' : 'No Messages'}</div>}
            </div>

            <div className="ml-viewer">
              {selected ? (
                <article key={selected.id} className="ml-message">
                  <header className="ml-message-head">
                    {selected.mailbox === 'inbox' ? (
                      <img className="ml-avatar" src={profile.avatar} alt="" draggable={false} />
                    ) : (
                      <span className="ml-avatar is-initial" aria-hidden="true">
                        {(selected.fromName || 'Y').charAt(0).toUpperCase()}
                      </span>
                    )}
                    <div className="ml-message-meta">
                      <div className="ml-message-line">
                        <strong>{selected.fromName}</strong>
                        <time>{fullDate(selected.time)}</time>
                      </div>
                      <div className="ml-message-subject">{selected.subject}</div>
                      <div className="ml-message-to">
                        To: <span>{selected.toName}</span>
                      </div>
                    </div>
                  </header>

                  {selected.result && (
                    <div className="ml-delivery">
                      <div className="ml-delivery-row">
                        <CheckCircle2 size={16} strokeWidth={2} aria-hidden="true" />
                        <div>
                          <strong>Message sent to {selected.result.deliveredTo}!</strong>
                          <div className="ml-delivery-sub">
                            A confirmation email was also sent to <strong>{selected.result.confirmationTo || selected.fromEmail}</strong>.
                          </div>
                        </div>
                      </div>
                      {selected.result.mode === 'ethereal' && (
                        <div className="ml-delivery-test">
                          <span>
                            Running in local Ethereal test mode (add your Gmail App Password in{' '}
                            <code>macbook-os/.env</code> for live Gmail delivery). Preview sent emails:
                          </span>
                          <div className="ml-delivery-links">
                            {selected.result.previewToUsman && (
                              <a href={selected.result.previewToUsman} target="_blank" rel="noopener noreferrer">
                                Preview Email to Usman ↗
                              </a>
                            )}
                            {selected.result.previewToSender && (
                              <a href={selected.result.previewToSender} target="_blank" rel="noopener noreferrer">
                                Preview Confirmation to Sender ↗
                              </a>
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  <div className="ml-message-body">{selected.body ?? <p className="ml-plain">{selected.text}</p>}</div>

                  <footer className="ml-message-actions">
                    {selected.mailbox === 'drafts' ? (
                      <button type="button" className="fk-push ml-btn is-default" onClick={() => compose()}>
                        Continue Writing
                      </button>
                    ) : (
                      <button type="button" className="fk-push ml-btn is-default" onClick={() => reply(selected)}>
                        {selected.mailbox === 'inbox' ? (
                          <Reply size={14} strokeWidth={2} aria-hidden="true" />
                        ) : (
                          <SquarePen size={13} strokeWidth={2} aria-hidden="true" />
                        )}
                        {selected.mailbox === 'inbox' ? 'Reply to Usman' : 'Write Another'}
                      </button>
                    )}
                    <button type="button" className="fk-push ml-btn" onClick={handleCopyEmail}>
                      {copied ? <Check size={13} strokeWidth={2.4} aria-hidden="true" /> : <Copy size={13} strokeWidth={2} aria-hidden="true" />}
                      {copied ? 'Copied!' : 'Copy Address'}
                    </button>
                  </footer>
                </article>
              ) : (
                <div className="ml-viewer-empty">No Message Selected</div>
              )}
            </div>
          </div>
        </div>
      </div>

      {composer && (
        <Composer
          phase={composer}
          attempt={attempt}
          fromName={fromName}
          fromEmail={fromEmail}
          subject={subject}
          message={message}
          sending={sending}
          error={error}
          setFromName={setFromName}
          setFromEmail={setFromEmail}
          setSubject={setSubject}
          setMessage={setMessage}
          onSubmit={(e) => {
            setAttempt((n) => n + 1);
            void handleSend(e);
          }}
          onClose={closeComposer}
          onGone={() => {
            setComposer(null);
            // The sheet is gone: the keyboard goes back to the message list.
            listRef.current?.focus({ preventScroll: true });
          }}
        />
      )}
      {menu && <Menu x={menu.x} y={menu.y} items={menu.items} label={menu.label} onClose={() => setMenu(null)} />}
    </div>
  );
};
