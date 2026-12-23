import { experience, profile } from '../../data/portfolio';
import { createStore } from '../../os/createStore';

export type NoteKind = 'portfolio' | 'scratchpad' | 'user';

export interface Note {
  id: string;
  /** portfolio: written by Usman, read-only. scratchpad: the visitor's, permanent. user: created by the visitor. */
  kind: NoteKind;
  folder: string;
  /** The note itself. The first block is its title, as in Notes. */
  html: string;
  /** `Date.now()` of the last edit. */
  modified: number;
  locked?: boolean;
  pinned?: boolean;
  /** Derived from `html` whenever it changes. */
  title: string;
  preview: string;
  text: string;
}

export const ALL_FOLDER = 'All iCloud';
export const DEFAULT_FOLDER = 'Notes';

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** Title, one-line preview and full text of a note, read from its rendered blocks. */
export function summarize(root: HTMLElement): Pick<Note, 'title' | 'preview' | 'text'> {
  const lines: string[] = [];
  const walk = (node: Node) => {
    node.childNodes.forEach((child) => {
      if (child.nodeType === Node.TEXT_NODE) {
        const text = child.textContent?.trim();
        if (text) lines.push(text);
        return;
      }
      if (!(child instanceof HTMLElement)) return;
      if (child.matches('ul, ol, table, tbody, tr, blockquote') || child.querySelector('div, p, h1, h2, h3, ul, ol, table')) {
        walk(child);
        return;
      }
      const text = child.textContent?.replace(/\s+/g, ' ').trim();
      if (text) lines.push(text);
    });
  };
  walk(root);
  return { title: lines[0] ?? '', preview: lines[1] ?? '', text: lines.join('\n') };
}

function withSummary(note: Omit<Note, 'title' | 'preview' | 'text'>): Note {
  const root = document.createElement('div');
  root.innerHTML = note.html;
  return { ...note, ...summarize(root) };
}

/* ── The notes Usman wrote: built from the portfolio data ───────────────── */

const aboutHtml = [
  '<h1>About Me — README</h1>',
  `<h2>Hi, I’m ${esc(profile.name)}</h2>`,
  `<p><b>${esc(profile.bioLead)}</b></p>`,
  ...profile.bioParagraphs.map((para) => `<p>${esc(para)}</p>`),
  '<h2>Current Focus</h2>',
  `<p>${esc(profile.role)} at <b>${esc(profile.company)}</b> — shipping PayFi, DeFi &amp; RWA liquidity infrastructure across EVM, Starknet, Stellar, XRPL &amp; Solana, while building open-source smart contract security tooling (<b>ChainSec</b>).</p>`,
  '<h2>Areas of Interest</h2>',
  `<ul>${profile.interests.map((interest) => `<li>${esc(interest)}</li>`).join('')}</ul>`,
].join('');

const principlesHtml = [
  '<h1>Engineering Principles</h1>',
  '<p>An engineer who works where code meets capital. Three rules I build and audit by:</p>',
  ...profile.principles.map(
    (p, i) => `<h2>${esc(p.title)}</h2><p><code>${esc(p.tag)}</code> <span class="nt-dim">0${i + 1}</span></p><p>${esc(p.body)}</p>`,
  ),
].join('');

const experienceHtml = experience
  .map((role) =>
    [
      `<h1>${esc(role.company)}</h1>`,
      `<p><b>${esc(role.role)}</b></p>`,
      `<p class="nt-dim">${esc(role.period)} · ${esc(role.location)}</p>`,
      `<p>${esc(role.summary)}</p>`,
      '<h2>What I Build &amp; Own</h2>',
      `<ul>${role.focus.map((item) => `<li>${esc(item)}</li>`).join('')}</ul>`,
      '<h2>Ecosystems &amp; Programs</h2>',
      `<table><tbody><tr><td><b>Program</b></td><td><b>Ecosystem</b></td></tr>${role.programs
        .map((prog) => `<tr><td>${esc(prog.name)}</td><td>${esc(prog.ecosystem)}</td></tr>`)
        .join('')}</tbody></table>`,
    ].join(''),
  )
  .join('');

const scratchpadHtml = [
  '<h1>Visitor Scratchpad</h1>',
  '<div>Feel free to jot down notes while exploring Usman’s Mac!</div>',
  '<div><br></div>',
  '<div>Try opening:</div>',
  '<ul class="nt-checklist">',
  '<li data-checked="false">Terminal (type <code>help</code> or <code>neofetch</code>)</li>',
  '<li data-checked="false">ChainSec Audit Lab (PayMate 16 findings)</li>',
  '<li data-checked="false">VS Code (Solidity &amp; Cairo stack)</li>',
  '<li data-checked="false">Spotlight Search (⌘K)</li>',
  '</ul>',
].join('');

const STORAGE_KEY = 'usman-os:notes:v1';

type SavedNote = Pick<Note, 'id' | 'kind' | 'folder' | 'html' | 'modified' | 'locked' | 'pinned'>;

function loadSaved(): SavedNote[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    const saved = raw ? (JSON.parse(raw) as SavedNote[]) : [];
    return Array.isArray(saved) ? saved.filter((n) => n && typeof n.html === 'string' && n.kind !== 'portfolio') : [];
  } catch {
    return [];
  }
}

function createInitialNotes(): Note[] {
  const now = Date.now();
  const saved = loadSaved();
  const notes: Note[] = [
    withSummary({ id: 'about', kind: 'portfolio', folder: 'Profile', html: aboutHtml, modified: now - 35 * MINUTE }),
    withSummary({ id: 'principles', kind: 'portfolio', folder: 'Profile', html: principlesHtml, modified: now - 3 * DAY - 2 * HOUR }),
    withSummary({ id: 'experience', kind: 'portfolio', folder: 'Career', html: experienceHtml, modified: now - 16 * DAY }),
  ];
  if (!saved.some((n) => n.id === 'scratchpad')) {
    notes.push(
      withSummary({ id: 'scratchpad', kind: 'scratchpad', folder: 'Scratchpad', html: scratchpadHtml, modified: now - DAY - 3 * HOUR }),
    );
  }
  saved.forEach((n) => notes.push(withSummary(n)));
  return notes;
}

/** Module-level, so what a visitor wrote survives closing the Notes window. */
export const notesStore = createStore<{ notes: Note[] }>({ notes: createInitialNotes() });

function saveNotes() {
  try {
    const mine: SavedNote[] = notesStore
      .get()
      .notes.filter((n) => n.kind !== 'portfolio')
      .map(({ id, kind, folder, html, modified, locked, pinned }) => ({ id, kind, folder, html, modified, locked, pinned }));
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(mine));
  } catch {
    /* private mode, or a pasted image too large for storage: the note simply does not persist */
  }
}

// Every keystroke changes the store. Writing storage is synchronous (and a note can hold a
// photo), so the save waits for a pause in typing, and is forced when the page is left.
const SAVE_DELAY_MS = 400;
let saveTimer = 0;

notesStore.subscribe(() => {
  window.clearTimeout(saveTimer);
  saveTimer = window.setTimeout(() => {
    saveTimer = 0;
    saveNotes();
  }, SAVE_DELAY_MS);
});

if (typeof window !== 'undefined') {
  const flush = () => {
    if (!saveTimer) return;
    window.clearTimeout(saveTimer);
    saveTimer = 0;
    saveNotes();
  };
  window.addEventListener('pagehide', flush);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') flush();
  });
}

export const notesActions = {
  create(folder: string): string {
    const id = `note-${Date.now()}`;
    const note = withSummary({ id, kind: 'user', folder, html: '<h1><br></h1>', modified: Date.now() });
    notesStore.set((s) => ({ notes: [note, ...s.notes] }));
    return id;
  },
  /** Called by the editor with its live DOM after every edit. */
  edit(id: string, root: HTMLElement) {
    const patch = { html: root.innerHTML, modified: Date.now(), ...summarize(root) };
    notesStore.set((s) => ({ notes: s.notes.map((n) => (n.id === id ? { ...n, ...patch } : n)) }));
  },
  patch(id: string, patch: Partial<Pick<Note, 'locked' | 'pinned'>>) {
    notesStore.set((s) => ({ notes: s.notes.map((n) => (n.id === id ? { ...n, ...patch } : n)) }));
  },
  remove(id: string) {
    notesStore.set((s) => ({ notes: s.notes.filter((n) => n.id !== id) }));
  },
};

/* ── Dates, the way Notes writes them ───────────────────────────────────── */

const startOfDay = (time: number) => {
  const d = new Date(time);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
};

/** Whole days between `time` and today: 0 is today, 1 yesterday. */
const daysAgo = (time: number) => Math.round((startOfDay(Date.now()) - startOfDay(time)) / DAY);

/** The short date in a list row: a time today, then "Yesterday", a weekday, then a date. */
export function listDate(time: number): string {
  const age = daysAgo(time);
  const date = new Date(time);
  if (age <= 0) return date.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
  if (age === 1) return 'Yesterday';
  if (age < 7) return date.toLocaleDateString('en-US', { weekday: 'long' });
  return date.toLocaleDateString('en-US', { year: '2-digit', month: 'numeric', day: 'numeric' });
}

/** The centred line above a note: "December 24, 2026 at 2:15 PM". */
export function editorDate(time: number): string {
  const date = new Date(time);
  const day = date.toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });
  return `${day} at ${date.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}`;
}

/** The section a note falls under in the list. */
export function dateSection(time: number): string {
  const age = daysAgo(time);
  if (age <= 0) return 'Today';
  if (age === 1) return 'Yesterday';
  if (age <= 7) return 'Previous 7 Days';
  if (age <= 30) return 'Previous 30 Days';
  const date = new Date(time);
  if (date.getFullYear() === new Date().getFullYear()) return date.toLocaleDateString('en-US', { month: 'long' });
  return String(date.getFullYear());
}
