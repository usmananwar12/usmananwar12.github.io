import React from 'react';
import { audits, profile, projects } from '../../data/portfolio';
import { createStore } from '../../os/createStore';
import { os } from '../../os/store';

export interface SendResult {
  ok: boolean;
  mode: 'smtp' | 'ethereal';
  deliveredTo: string;
  confirmationTo: string;
  previewToUsman?: string;
  previewToSender?: string;
}

export type MailboxId = 'inbox' | 'drafts' | 'sent';

export interface MailMessage {
  id: string;
  mailbox: MailboxId;
  fromName: string;
  fromEmail: string;
  toName: string;
  subject: string;
  /** Plain text: the list preview, and what search and Reply quote from. */
  text: string;
  time: number;
  /** Rich body for the messages Usman wrote. Everything else renders `text`. */
  body?: React.ReactNode;
  /** A message the visitor sent: what the mail server answered. */
  result?: SendResult;
}

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

const usman = { fromName: profile.name, fromEmail: profile.links.email, toName: 'You' };
const audit = audits[0];
const findings = audit.severity.high + audit.severity.medium + audit.severity.low;
const atCompany = ['Zero', 'One', 'Two', 'Three', 'Four', 'Five', 'Six'][projects.filter((p) => p.context === profile.company).length];

const Signature = () => (
  <p className="ml-signature">
    {profile.name}
    <br />
    {profile.role} · {profile.company}
    <br />
    <a href={profile.url} target="_blank" rel="noopener noreferrer">
      {profile.url.replace(/^https?:\/\//, '')}
    </a>
  </p>
);

const AppLink: React.FC<{ onOpen: () => void; children: React.ReactNode }> = ({ onOpen, children }) => (
  <button type="button" className="ml-link" onClick={onOpen}>
    {children}
  </button>
);

function createInbox(): MailMessage[] {
  const now = Date.now();
  return [
    {
      ...usman,
      id: 'welcome',
      mailbox: 'inbox',
      subject: 'Welcome to my Mac',
      time: now - 12 * MINUTE,
      text: `Hi there, thanks for stopping by. I’m ${profile.shortName}, a ${profile.role} at ${profile.company}. ${profile.headline} This whole desktop is my portfolio, so click around. If you want to talk, hit Reply: it lands in my real inbox.`,
      body: (
        <>
          <p>Hi there,</p>
          <p>
            Thanks for stopping by. I’m {profile.shortName}, a {profile.role} at {profile.company}. The short version: {profile.headline}
          </p>
          <p>
            This whole desktop is my portfolio, so click around. <AppLink onOpen={() => os.openApp('notes', 'about')}>Notes</AppLink> has the
            longer introduction, <AppLink onOpen={() => os.openApp('resume')}>Preview</AppLink> has my resume, and the other two messages in
            this inbox point at the projects and the audit work.
          </p>
          <p>
            If you are working on something in DeFi, PayFi, real-world asset financing or smart contract security, or you just want to say
            hello, hit Reply. It is a real form and it lands in my real inbox at {profile.links.email}.
          </p>
          <p>Talk soon,</p>
          <Signature />
        </>
      ),
    },
    {
      ...usman,
      id: 'projects',
      mailbox: 'inbox',
      subject: 'What I’ve been building',
      time: now - DAY - 4 * HOUR,
      text: `A quick tour of the projects on this Mac: ${projects.map((p) => `${p.name}, ${p.tagline.toLowerCase()}`).join('; ')}.`,
      body: (
        <>
          <p>A quick tour of the projects on this Mac:</p>
          <ul className="ml-project-list">
            {projects.map((project) => (
              <li key={project.id}>
                <strong>{project.name}</strong>
                <span> — {project.tagline}</span>
                <em>
                  {project.context} · {project.chains.join(', ')}
                </em>
              </li>
            ))}
          </ul>
          <p>
            {atCompany} of the {projects.length} are my work at {profile.company}. ChainSec is open source, so that one you can read line by
            line on{' '}
            <a href={projects.find((p) => p.id === 'chainsec')?.href} target="_blank" rel="noopener noreferrer">
              GitHub
            </a>
            .
          </p>
          <p>
            The full write-ups, with highlights and status for each, are in{' '}
            <AppLink onOpen={() => os.openApp('finder', 'projects')}>Finder › Projects</AppLink>.
          </p>
          <Signature />
        </>
      ),
    },
    {
      ...usman,
      id: 'audits',
      mailbox: 'inbox',
      subject: `${audit.target} audit: ${findings} findings before production`,
      time: now - 3 * DAY - 6 * HOUR,
      text: `The other half of my work is trying to break what I build. ${audit.target} (${audit.subtitle.toLowerCase()}), ${audit.period}: ${findings} unique findings, ${audit.severity.high} High, ${audit.severity.medium} Medium and ${audit.severity.low} Low.`,
      body: (
        <>
          <p>The other half of my work is trying to break what I build.</p>
          <p>
            The most recent review was <strong>{audit.target}</strong>, a {audit.subtitle.toLowerCase()}. {audit.engagement},{' '}
            {audit.period}.
          </p>
          <p>
            <strong>Scope.</strong> {audit.scope}
          </p>
          <p>
            <strong>Method.</strong> {audit.method.join(', ')}.
          </p>
          <table className="ml-table">
            <tbody>
              <tr>
                <th>High</th>
                <th>Medium</th>
                <th>Low</th>
                <th>Total</th>
              </tr>
              <tr>
                <td>{audit.severity.high}</td>
                <td>{audit.severity.medium}</td>
                <td>{audit.severity.low}</td>
                <td>{findings}</td>
              </tr>
            </tbody>
          </table>
          <p>{audit.note}</p>
          <p>
            The engagement and the areas I focus on are laid out in <AppLink onOpen={() => os.openApp('security')}>ChainSec</AppLink>, and
            the list view is in <AppLink onOpen={() => os.openApp('finder', 'audits')}>Finder › Audits</AppLink>.
          </p>
          <Signature />
        </>
      ),
    },
  ];
}

export const INBOX: MailMessage[] = createInbox();

export const DEFAULT_SUBJECT = 'Hello Usman — Saw your MacBook portfolio!';

interface MailState {
  /** Messages the visitor sent this session, newest first. */
  sent: MailMessage[];
  /** Inbox messages that have been opened. */
  read: string[];
  flagged: string[];
  /** The composer's fields. They outlive the sheet, so a half-written message is a draft. */
  fromName: string;
  fromEmail: string;
  subject: string;
  message: string;
  draftTime: number;
}

/** Module-level, so the Sent mailbox and a draft survive closing the Mail window. */
export const mailStore = createStore<MailState>({
  sent: [],
  read: ['welcome'],
  flagged: [],
  fromName: '',
  fromEmail: '',
  subject: DEFAULT_SUBJECT,
  message: '',
  draftTime: Date.now(),
});

/** The short date in a message row: a time today, then "Yesterday", a weekday, then a date. */
export function listDate(time: number): string {
  const start = (t: number) => new Date(t).setHours(0, 0, 0, 0);
  const age = Math.round((start(Date.now()) - start(time)) / DAY);
  const date = new Date(time);
  if (age <= 0) return date.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
  if (age === 1) return 'Yesterday';
  if (age < 7) return date.toLocaleDateString('en-US', { weekday: 'long' });
  return date.toLocaleDateString('en-US', { year: '2-digit', month: 'numeric', day: 'numeric' });
}

/** The full date in a message header: "December 24, 2026 at 1:11 AM". */
export function fullDate(time: number): string {
  const date = new Date(time);
  const day = date.toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });
  return `${day} at ${date.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}`;
}
