/**
 * The Terminal's file system: a small read-only tree under /Users/usman that
 * mirrors the portfolio, so `ls`, `cd` and `cat` have something real to show.
 */
import { audits, experience, profile, projects, stack } from '../../data/portfolio';
import { APPS, DOCK_APPS } from '../../os/apps';
import { AppId } from '../../types/os';

export interface FileNode {
  kind: 'file';
  /** Plain text. Paragraphs are single lines; `cat` wraps them to the window. */
  content: string;
  /** What `open` does with it. */
  opens?: { app: AppId; payload?: string };
  /** `cat` refuses to print it. */
  binary?: boolean;
  /** Size in bytes for `ls -l`, when it is not just the length of the text. */
  size?: number;
  modified: string;
}

export interface DirNode {
  kind: 'dir';
  children: Record<string, VNode>;
  /** An application bundle: a directory to `ls`, an app to `open`. */
  opens?: { app: AppId; payload?: string };
  modified: string;
}

export type VNode = FileNode | DirNode;

export const USER = 'usman';
export const HOST = 'Usmans-MacBook-Pro';
export const HOME: string[] = ['Users', USER];

const file = (content: string, modified: string, extra: Partial<FileNode> = {}): FileNode => ({
  kind: 'file',
  content,
  modified,
  ...extra,
});

const dir = (children: Record<string, VNode>, modified: string, extra: Partial<DirNode> = {}): DirNode => ({
  kind: 'dir',
  children,
  modified,
  ...extra,
});

const bullets = (items: string[]) => items.map((item) => `  - ${item}`).join('\n');

const projectFiles: Record<string, VNode> = Object.fromEntries(
  projects.map((p, index) => [
    `${p.id}.md`,
    file(
      [
        `# ${p.name}`,
        p.tagline,
        '',
        p.description,
        '',
        `Context:  ${p.context}`,
        `Status:   ${p.status}`,
        `Chains:   ${p.chains.join(', ')}`,
        `Tags:     ${p.tags.join(', ')}`,
        ...(p.href ? [`Link:     ${p.href}`] : []),
        '',
        '## Highlights',
        bullets(p.highlights),
      ].join('\n'),
      `Dec ${String(18 - index * 2).padStart(2, ' ')} 21:${String(14 + index * 7).padStart(2, '0')}`,
      { opens: { app: 'finder' } },
    ),
  ]),
);

const experienceFiles: Record<string, VNode> = Object.fromEntries(
  experience.map((role) => [
    `${role.company.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.md`,
    file(
      [
        `# ${role.role}`,
        `${role.company} · ${role.period} · ${role.location}`,
        '',
        role.summary,
        '',
        '## Focus',
        bullets(role.focus),
        '',
        `Chains:   ${role.chains.join(', ')}`,
        `Stack:    ${role.stack.join(', ')}`,
        '',
        '## Programs',
        bullets(role.programs.map((p) => `${p.name} (${p.ecosystem})`)),
      ].join('\n'),
      'Dec 20 10:02',
      { opens: { app: 'notes' } },
    ),
  ]),
);

const auditFiles: Record<string, VNode> = Object.fromEntries(
  audits.map((a) => [
    `${a.target.toLowerCase()}-audit.md`,
    file(
      [
        `# ${a.target} — ${a.subtitle}`,
        `${a.engagement} · ${a.period}`,
        '',
        `Findings: ${a.severity.high} High, ${a.severity.medium} Medium, ${a.severity.low} Low`,
        '',
        '## Scope',
        a.scope,
        '',
        '## Method',
        bullets(a.method),
        '',
        a.note,
      ].join('\n'),
      'Sep 28 18:45',
      { opens: { app: 'security' } },
    ),
  ]),
);

const readme = [
  `# ${profile.name}`,
  `${profile.role} @ ${profile.company}`,
  '',
  profile.headline,
  '',
  profile.bioLead,
  ...profile.bioParagraphs.flatMap((p) => ['', p]),
  '',
  '## Around here',
  '  projects/     what I have shipped',
  '  experience/   where I work',
  '  audits/       what I have tried to break',
  '  stack.md      what I write it in',
  '  contact.txt   how to reach me',
].join('\n');

const stackFile = stack
  .map((group) => [`## ${group.label} — ${group.note}`, bullets(group.items.map((i) => `${i.name} (${i.tier})`))].join('\n'))
  .join('\n\n');

const contactFile = [
  `Email:     ${profile.links.email}`,
  `GitHub:    ${profile.links.github}`,
  `           ${profile.links.githubAlt}`,
  `LinkedIn:  ${profile.links.linkedin}`,
  `X:         ${profile.links.x}`,
  `Telegram:  ${profile.links.telegram}`,
  `Web:       ${profile.url}`,
].join('\n');

const zshrc = [
  '# ~/.zshrc',
  'export EDITOR="code -w"',
  'export PATH="$HOME/.foundry/bin:$HOME/.cargo/bin:$PATH"',
  '',
  'alias gs="git status"',
  'alias ft="forge test -vvv"',
  'alias audit="open security"',
  '',
  'neofetch',
].join('\n');

const applications: Record<string, VNode> = Object.fromEntries(
  DOCK_APPS.map((id) => [`${APPS[id].name}.app`, dir({}, 'Dec  6 19:01', { opens: { app: id } })]),
);

const root: DirNode = dir(
  {
    Applications: dir(applications, 'Dec  6 19:01'),
    Users: dir(
      {
        [USER]: dir(
          {
            '.zshrc': file(zshrc, 'Nov 30 23:12'),
            'README.md': file(readme, 'Dec 22 16:40', { opens: { app: 'notes' } }),
            'Resume.pdf': file('', 'Dec 19 09:31', { binary: true, size: 184_320, opens: { app: 'resume' } }),
            audits: dir(auditFiles, 'Sep 28 18:45', { opens: { app: 'security' } }),
            'contact.txt': file(contactFile, 'Dec 14 12:08', { opens: { app: 'mail' } }),
            experience: dir(experienceFiles, 'Dec 20 10:02', { opens: { app: 'notes' } }),
            projects: dir(projectFiles, 'Dec 18 21:14', { opens: { app: 'finder' } }),
            'stack.md': file(stackFile, 'Dec 11 14:27', { opens: { app: 'vscode' } }),
          },
          'Dec 22 16:40',
          { opens: { app: 'finder' } },
        ),
      },
      'Dec  6 19:01',
    ),
  },
  'Dec  6 19:01',
);

/** Resolve a path typed at the prompt against the working directory. The result may not exist. */
export function resolvePath(cwd: string[], input: string): string[] {
  let parts: string[];
  if (input === '~' || input.startsWith('~/')) parts = [...HOME, ...input.slice(1).split('/')];
  else if (input.startsWith('/')) parts = input.split('/');
  else parts = [...cwd, ...input.split('/')];
  const out: string[] = [];
  for (const part of parts) {
    if (!part || part === '.') continue;
    if (part === '..') out.pop();
    else out.push(part);
  }
  return out;
}

export function nodeAt(path: string[]): VNode | null {
  let node: VNode = root;
  for (const part of path) {
    if (node.kind !== 'dir') return null;
    const next: VNode | undefined = node.children[part];
    if (!next) return null;
    node = next;
  }
  return node;
}

export const isHome = (path: string[]) => path.length === HOME.length && path.every((p, i) => p === HOME[i]);

export const formatPath = (path: string[]) => `/${path.join('/')}`;

/** What zsh's `%1~` prints: `~` at home, `/` at the root, otherwise the last component. */
export const promptDir = (path: string[]) => (isHome(path) ? '~' : path.length === 0 ? '/' : path[path.length - 1]);

/** The folder name Terminal puts in its window title. */
export const titleDir = (path: string[]) => (path.length === 0 ? '/' : path[path.length - 1]);

/** BSD `ls` order: plain byte order, so capitals and dotfiles sort first. */
export const sortNames = (names: string[]) => [...names].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));

export const sizeOf = (node: VNode) =>
  node.kind === 'dir' ? (Object.keys(node.children).length + 2) * 32 : (node.size ?? new Blob([node.content]).size);
