import type { DocumentKind } from '../../components/icons';
import { Audit, audits, experience, Project, projects, Role, stack, StackGroup } from '../../data/portfolio';
import { APPS, LAUNCHPAD_APPS } from '../../os/apps';
import { AppId } from '../../types/os';

/**
 * The portfolio as a file system. Every section the old Finder had is a folder
 * here, every card is a file, and the views, the path bar, the preview pane and
 * Quick Look are all driven by this one tree.
 */

export type TagId = 'evm' | 'starknet' | 'stellar' | 'xrpl' | 'solana' | 'core' | 'working';

/** Finder's seven tag colours, one per tag. */
export const TAGS: Record<TagId, { label: string; color: string }> = {
  core: { label: 'Core', color: 'var(--sys-red)' },
  working: { label: 'Working', color: 'var(--sys-orange)' },
  stellar: { label: 'Stellar', color: 'var(--sys-yellow)' },
  solana: { label: 'Solana', color: 'var(--sys-green)' },
  evm: { label: 'EVM', color: 'var(--sys-blue)' },
  starknet: { label: 'Starknet', color: 'var(--sys-purple)' },
  xrpl: { label: 'XRPL', color: 'var(--sys-gray)' },
};

export const TAG_IDS = Object.keys(TAGS) as TagId[];

export type FolderEmboss = 'apps' | 'users' | 'home' | 'projects' | 'experience' | 'audits' | 'stack';

export type IconSpec =
  | { type: 'folder'; emboss?: FolderEmboss }
  | { type: 'doc'; doc: DocumentKind; badge?: 'link' | 'contact' }
  | { type: 'app'; app: AppId; alias?: boolean }
  | { type: 'drive' }
  | { type: 'tag'; tag: TagId };

export type OpenAction = { app: AppId; payload?: string } | { href: string };

export type Detail =
  | { type: 'project'; project: Project }
  | { type: 'readme'; project: Project }
  | { type: 'role'; role: Role }
  | { type: 'program'; role: Role; program: Role['programs'][number] }
  | { type: 'audit'; audit: Audit }
  | { type: 'stack-group'; group: StackGroup }
  | { type: 'stack-item'; group: StackGroup; item: StackGroup['items'][number] }
  | { type: 'profile' }
  | { type: 'contact' }
  | { type: 'resume' }
  | { type: 'workspace' }
  | { type: 'app'; app: AppId }
  | { type: 'link'; href: string };

export interface FsNode {
  id: string;
  name: string;
  /** The Kind column. */
  kind: string;
  icon: IconSpec;
  modified: Date;
  /** Bytes. Folders have none, and show "--". */
  size?: number;
  tags: TagId[];
  /** Present on folders only. */
  children?: FsNode[];
  parent?: FsNode;
  /** What a double-click does to a file. Folders navigate instead. */
  open?: OpenAction;
  detail?: Detail;
}

// ── Dates: relative to today, so "Today" and "Yesterday" are always true ──────
function ago(days: number, hour: number, minute: number): Date {
  const d = new Date();
  d.setDate(d.getDate() - days);
  d.setHours(hour, minute, 0, 0);
  return d;
}

const KB = 1024;
const MB = KB * KB;

interface NodeInit extends Omit<FsNode, 'tags' | 'parent' | 'modified'> {
  tags?: TagId[];
  modified: [days: number, hour: number, minute: number];
}

function node({ modified, tags, ...rest }: NodeInit): FsNode {
  return { ...rest, tags: tags ?? [], modified: ago(...modified) };
}

function folder(
  id: string,
  name: string,
  modified: NodeInit['modified'],
  children: FsNode[],
  extra: Partial<Pick<NodeInit, 'icon' | 'detail' | 'tags'>> = {},
): FsNode {
  return node({ id, name, kind: 'Folder', icon: { type: 'folder' }, modified, children, ...extra });
}

// ── Tags ──────────────────────────────────────────────────────────────────────
const CHAIN_WORDS: [RegExp, TagId][] = [
  [/evm|solidity|^foundry|arbitrum|ethereum/i, 'evm'],
  [/starknet|cairo|scarb/i, 'starknet'],
  [/stellar|soroban/i, 'stellar'],
  [/xrpl/i, 'xrpl'],
  [/solana|colosseum/i, 'solana'],
];

function chainTags(...words: string[]): TagId[] {
  const out = new Set<TagId>();
  words.forEach((word) => CHAIN_WORDS.forEach(([re, tag]) => re.test(word) && out.add(tag)));
  return [...out];
}

// ── The tree ──────────────────────────────────────────────────────────────────
function projectFolder(p: Project, index: number): FsNode {
  const days = [0, 3, 9, 21, 1, 64][index] ?? 30 + index;
  const children: FsNode[] = [
    node({
      id: `readme:${p.id}`,
      name: 'README.md',
      kind: 'Markdown Document',
      icon: { type: 'doc', doc: 'text' },
      modified: [days, 16, 12 + index * 7],
      size: 1800 + p.description.length * 9,
      detail: { type: 'readme', project: p },
    }),
  ];
  if (p.href) {
    children.push(
      node({
        id: `link:${p.id}`,
        name: `${p.name} on GitHub.webloc`,
        kind: 'Web Internet Location',
        icon: { type: 'doc', doc: 'generic', badge: 'link' },
        modified: [days + 2, 11, 3],
        size: 262,
        open: { href: p.href },
        detail: { type: 'link', href: p.href },
      }),
    );
  }
  if (p.id === 'paymate') {
    children.push(
      node({
        id: 'alias:paymate-audit',
        name: 'PayMate Audit',
        kind: 'Alias',
        icon: { type: 'app', app: 'security', alias: true },
        modified: [days + 1, 9, 30],
        size: 968,
        open: { app: 'security' },
        detail: { type: 'audit', audit: audits[0] },
      }),
    );
  }
  return folder(`project:${p.id}`, p.name, [days, 17, 40 - index * 5], children, {
    detail: { type: 'project', project: p },
    tags: chainTags(...p.chains),
  });
}

function roleNodes(role: Role, index: number): FsNode[] {
  return [
    node({
      id: `role:${index}`,
      name: `${role.company}.md`,
      kind: 'Markdown Document',
      icon: { type: 'doc', doc: 'text' },
      modified: [2 + index, 10, 24],
      size: 6 * KB + 300,
      tags: chainTags(...role.chains),
      open: { app: 'notes', payload: 'experience' },
      detail: { type: 'role', role },
    }),
    folder(
      `programs:${index}`,
      'Programs & Accelerators',
      [12, 14, 5],
      role.programs.map((program, i) =>
        node({
          id: `program:${index}:${i}`,
          name: program.name,
          kind: 'Ecosystem Program',
          icon: { type: 'doc', doc: 'generic' },
          modified: [12 + i * 19, 14, 5 + i * 11],
          size: 2 * KB + i * 410,
          tags: chainTags(program.ecosystem, program.name),
          detail: { type: 'program', role, program },
        }),
      ),
    ),
  ];
}

function stackFolder(group: StackGroup, index: number): FsNode {
  return folder(
    `stack:${group.label}`,
    group.label,
    [4 + index * 3, 13, 18],
    group.items.map((item, i) =>
      node({
        id: `stack:${group.label}:${item.name}`,
        name: item.name,
        kind: item.tier === 'core' ? 'Core Skill' : item.tier === 'working' ? 'Working Skill' : 'Growing Skill',
        icon: { type: 'doc', doc: 'code' },
        modified: [4 + index * 3 + i, 13 - (i % 5), 18 + i * 3],
        size: (item.tier === 'core' ? 48 : 17) * KB + i * 733,
        tags: [...(item.tier === 'growing' ? [] : [item.tier]), ...chainTags(item.name)],
        open: { app: 'vscode', payload: 'stack' },
        detail: { type: 'stack-item', group, item },
      }),
    ),
    { detail: { type: 'stack-group', group } },
  );
}

const home = folder(
  'home',
  'usman',
  [0, 1, 2],
  [
    folder('projects', 'Projects', [0, 17, 40], projects.map(projectFolder), { icon: { type: 'folder', emboss: 'projects' } }),
    folder('experience', 'Experience', [2, 10, 24], experience.flatMap(roleNodes), {
      icon: { type: 'folder', emboss: 'experience' },
    }),
    folder(
      'audits',
      'Security Audits',
      [96, 18, 2],
      audits.map((audit, i) =>
        node({
          id: `audit:${i}`,
          name: `${audit.target} Audit Report.pdf`,
          kind: 'PDF Document',
          icon: { type: 'doc', doc: 'pdf' },
          modified: [96, 18, 2],
          size: 1.4 * MB,
          tags: ['evm'],
          open: { app: 'security' },
          detail: { type: 'audit', audit },
        }),
      ),
      { icon: { type: 'folder', emboss: 'audits' } },
    ),
    folder('stack', 'Tech Stack', [4, 13, 18], stack.map(stackFolder), { icon: { type: 'folder', emboss: 'stack' } }),
    node({
      id: 'resume',
      name: 'Resume.pdf',
      kind: 'PDF Document',
      icon: { type: 'doc', doc: 'pdf' },
      modified: [1, 21, 36],
      size: 184 * KB,
      open: { app: 'resume' },
      detail: { type: 'resume' },
    }),
    node({
      id: 'about',
      name: 'About Me.md',
      kind: 'Markdown Document',
      icon: { type: 'doc', doc: 'text' },
      modified: [0, 14, 15],
      size: 3 * KB + 120,
      open: { app: 'notes', payload: 'about' },
      detail: { type: 'profile' },
    }),
    node({
      id: 'contact',
      name: 'Usman Anwar.vcf',
      kind: 'vCard',
      icon: { type: 'doc', doc: 'generic', badge: 'contact' },
      modified: [30, 12, 0],
      size: 1 * KB + 90,
      open: { app: 'mail' },
      detail: { type: 'contact' },
    }),
    node({
      id: 'workspace',
      name: 'usman.code-workspace',
      kind: 'VS Code Workspace',
      icon: { type: 'doc', doc: 'code' },
      modified: [1, 23, 48],
      size: 412,
      tags: ['evm', 'starknet', 'stellar', 'xrpl', 'solana'],
      open: { app: 'vscode' },
      detail: { type: 'workspace' },
    }),
  ],
  { icon: { type: 'folder', emboss: 'home' }, detail: { type: 'profile' } },
);

const APP_SIZES: Partial<Record<AppId, number>> = {
  finder: 49.8 * MB, notes: 28.1 * MB, vscode: 612.4 * MB, terminal: 9.9 * MB, security: 84.2 * MB,
  safari: 15.6 * MB, spotify: 311.7 * MB, resume: 10.6 * MB, mail: 26.9 * MB, settings: 8.2 * MB,
};

const applications = folder(
  'applications',
  'Applications',
  [6, 9, 12],
  LAUNCHPAD_APPS.map((id, i) =>
    node({
      id: `app:${id}`,
      name: APPS[id].name,
      kind: 'Application',
      icon: { type: 'app', app: id },
      modified: [6 + i * 5, 9 + (i % 7), 12 + i * 4],
      size: APP_SIZES[id] ?? 20 * MB,
      open: { app: id },
      detail: { type: 'app', app: id },
    }),
  ),
  { icon: { type: 'folder', emboss: 'apps' } },
);

export const ROOT: FsNode = node({
  id: 'hd',
  name: 'Macintosh HD',
  kind: 'Volume',
  icon: { type: 'drive' },
  modified: [0, 1, 2],
  children: [
    applications,
    folder('users', 'Users', [200, 8, 0], [home], { icon: { type: 'folder', emboss: 'users' } }),
  ],
});

// ── Index, parents, tag folders ───────────────────────────────────────────────
const index = new Map<string, FsNode>();

(function link(n: FsNode, parent?: FsNode) {
  n.parent = parent;
  index.set(n.id, n);
  n.children?.forEach((child) => link(child, n));
})(ROOT);

/** A tag in the sidebar is a smart folder: everything carrying that tag, wherever it lives. */
TAG_IDS.forEach((tag) => {
  const tagged = [...index.values()].filter((n) => n.tags.includes(tag));
  index.set(`tag:${tag}`, {
    id: `tag:${tag}`,
    name: TAGS[tag].label,
    kind: 'Tag',
    icon: { type: 'tag', tag },
    modified: ago(0, 1, 2),
    tags: [],
    children: tagged,
  });
});

export const HOME_ID = 'home';

export function getNode(id: string): FsNode | undefined {
  return index.get(id);
}

/** Root-first chain of folders down to (and including) this node. */
export function pathTo(n: FsNode): FsNode[] {
  const out: FsNode[] = [];
  for (let cur: FsNode | undefined = n; cur; cur = cur.parent) out.unshift(cur);
  return out;
}

export function isFolder(n: FsNode): n is FsNode & { children: FsNode[] } {
  return !!n.children;
}

/** Old deep links (`projects`, `overview`, `project:paymate` …) to a folder and a selection. */
export function resolvePayload(payload: string | undefined): { folder: string; select?: string } | null {
  if (!payload) return null;
  if (payload.startsWith('project:')) return index.has(payload) ? { folder: 'projects', select: payload } : null;
  if (payload === 'overview') return { folder: HOME_ID };
  if (payload === 'projects' || payload === 'experience' || payload === 'audits' || payload === 'stack') {
    return { folder: payload };
  }
  return null;
}

// ── Formatting ────────────────────────────────────────────────────────────────
const sameDay = (a: Date, b: Date) =>
  a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();

const timeFormat = new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit' });
const dayFormat = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
const longDayFormat = new Intl.DateTimeFormat('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });

/** Finder's list-view date: "Today at 9:41 AM", "Yesterday at 6:02 PM", "Sep 14, 2026 at 3:20 PM". */
export function formatDate(date: Date, long = false): string {
  const now = new Date();
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  const time = timeFormat.format(date);
  if (sameDay(date, now)) return `Today at ${time}`;
  if (sameDay(date, yesterday)) return `Yesterday at ${time}`;
  return `${(long ? longDayFormat : dayFormat).format(date)} at ${time}`;
}

export function formatSize(bytes: number | undefined): string {
  if (bytes === undefined) return '--';
  if (bytes === 0) return 'Zero bytes';
  if (bytes < KB) return `${Math.round(bytes)} bytes`;
  if (bytes < MB) return `${Math.round(bytes / KB)} KB`;
  const mb = bytes / MB;
  return `${mb >= 100 ? Math.round(mb) : mb.toFixed(1)} MB`;
}

export const itemCount = (n: number) => (n === 1 ? '1 item' : `${n} items`);

// ── Sorting and grouping ──────────────────────────────────────────────────────
export type SortKey = 'name' | 'modified' | 'size' | 'kind';
export interface Sort {
  key: SortKey;
  ascending: boolean;
}

const collator = new Intl.Collator('en', { numeric: true, sensitivity: 'base' });

export function sortNodes(nodes: FsNode[], { key, ascending }: Sort): FsNode[] {
  const dir = ascending ? 1 : -1;
  return [...nodes].sort((a, b) => {
    let d = 0;
    if (key === 'modified') d = a.modified.getTime() - b.modified.getTime();
    else if (key === 'size') d = (a.size ?? -1) - (b.size ?? -1);
    else if (key === 'kind') d = collator.compare(a.kind, b.kind);
    return (d || collator.compare(a.name, b.name)) * dir;
  });
}

export type GroupKey = 'none' | 'kind' | 'tags';

export interface NodeGroup {
  label: string | null;
  items: FsNode[];
}

export function groupNodes(nodes: FsNode[], by: GroupKey): NodeGroup[] {
  if (by === 'none') return [{ label: null, items: nodes }];
  const groups = new Map<string, FsNode[]>();
  const push = (label: string, n: FsNode) => {
    const list = groups.get(label);
    if (list) list.push(n);
    else groups.set(label, [n]);
  };
  nodes.forEach((n) => {
    if (by === 'kind') push(n.kind === 'Folder' ? 'Folders' : n.kind, n);
    else push(n.tags.length ? TAGS[n.tags[0]].label : 'No Tags', n);
  });
  // Finder keeps its groups in a fixed order whatever the sort: folders first, then kinds A to Z; tags in sidebar order.
  const rank = (label: string) => {
    if (by === 'kind') return label === 'Folders' ? -1 : 0;
    const at = TAG_IDS.findIndex((t) => TAGS[t].label === label);
    return at === -1 ? TAG_IDS.length : at;
  };
  return [...groups.entries()]
    .map(([label, items]) => ({ label, items }))
    .sort((a, b) => rank(a.label) - rank(b.label) || collator.compare(a.label, b.label));
}
