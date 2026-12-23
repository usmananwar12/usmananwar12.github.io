/**
 * The shell: parses a line typed at the prompt and returns what zsh would
 * print. Pure apart from the handful of commands whose whole point is a side
 * effect (open, theme, sudo's incident report).
 */
import { audits, experience, profile, projects, stack } from '../../data/portfolio';
import { APPS, DOCK_APPS } from '../../os/apps';
import { os } from '../../os/store';
import { AppId, ThemeMode } from '../../types/os';
import { neofetch } from './neofetch';
import { blank, columns, Line, line, s, truncate, wrap, wrapIndented } from './text';
import {
  DirNode,
  formatPath,
  HOME,
  HOST,
  nodeAt,
  resolvePath,
  sizeOf,
  sortNames,
  USER,
  VNode,
} from './vfs';

export interface ShellEnv {
  /** Width of the window in character cells. */
  cols: number;
  cwd: string[];
  /** Every command of the session, oldest first, including the one running. */
  history: string[];
  /** When the session started, for `uptime`. */
  startedAt: number;
  openApp: (id: AppId, payload?: string) => void;
  setTheme: (theme: ThemeMode) => void;
}

export interface ShellResult {
  lines: Line[];
  /** The working directory after the command. */
  cwd: string[];
  /** Wipe the screen before printing `lines`. */
  clear: boolean;
  /** Close the window. */
  exit: boolean;
}

interface Effects {
  cwd?: string[];
  clear?: boolean;
  exit?: boolean;
}

type Command = (args: string[], env: ShellEnv, fx: Effects) => Line[];

/** Names `open` accepts, beyond real paths. Kept from the first version of this shell. */
const APP_ALIASES: Record<string, AppId> = {
  finder: 'finder',
  projects: 'finder',
  notes: 'notes',
  about: 'notes',
  vscode: 'vscode',
  code: 'vscode',
  stack: 'vscode',
  terminal: 'terminal',
  security: 'security',
  audits: 'security',
  chainsec: 'security',
  safari: 'safari',
  spotify: 'spotify',
  music: 'spotify',
  resume: 'resume',
  preview: 'resume',
  cv: 'resume',
  mail: 'mail',
  contact: 'mail',
  settings: 'settings',
  trash: 'trash',
};

const OPENABLE = 'finder notes vscode security safari spotify resume mail settings';

const BUILTINS = new Set(['cd', 'echo', 'pwd', 'history', 'exit', 'which']);

const err = (text: string): Line[] => [line(text)];

/** A hint under a command's output, wrapped at words rather than wherever the grid ends. */
const dim = (text: string, cols: number): Line[] => wrap(text, cols).map((l) => line(s(l, 'dim')));

const ENV_VARS = (env: ShellEnv): Record<string, string> => ({
  USER,
  LOGNAME: USER,
  HOME: formatPath(HOME),
  PWD: formatPath(env.cwd),
  SHELL: '/bin/zsh',
  HOST,
  TERM: 'xterm-256color',
  TERM_PROGRAM: 'Apple_Terminal',
  LANG: 'en_US.UTF-8',
  EDITOR: 'code -w',
});

/** Split a line into words: quotes group, a backslash escapes, `$NAME` expands outside single quotes. */
function tokenize(input: string, env: ShellEnv): string[] {
  const vars = ENV_VARS(env);
  const words: string[] = [];
  let current = '';
  let quote: '"' | "'" | null = null;
  let started = false;
  for (let i = 0; i < input.length; i++) {
    const ch = input[i];
    if (quote) {
      if (ch === quote) quote = null;
      else if (ch === '$' && quote === '"') i = expand(i);
      else current += ch;
    } else if (ch === '"' || ch === "'") {
      quote = ch;
      started = true;
    } else if (ch === '\\' && i + 1 < input.length) {
      current += input[++i];
      started = true;
    } else if (ch === '$') {
      i = expand(i);
    } else if (/\s/.test(ch)) {
      if (started || current) words.push(current);
      current = '';
      started = false;
    } else {
      current += ch;
    }
  }
  if (started || current) words.push(current);
  return words;

  function expand(at: number): number {
    const match = /^\$(\w+)/.exec(input.slice(at));
    if (!match) {
      current += '$';
      return at;
    }
    current += vars[match[1]] ?? '';
    started = true;
    return at + match[0].length - 1;
  }
}

/** Split on `;` and `&&` that are not inside quotes. */
function splitChain(input: string): string[] {
  const parts: string[] = [];
  let current = '';
  let quote: string | null = null;
  for (let i = 0; i < input.length; i++) {
    const ch = input[i];
    if (quote) {
      if (ch === quote) quote = null;
      current += ch;
    } else if (ch === '"' || ch === "'") {
      quote = ch;
      current += ch;
    } else if (ch === ';' || (ch === '&' && input[i + 1] === '&')) {
      parts.push(current);
      current = '';
      if (ch === '&') i++;
    } else current += ch;
  }
  parts.push(current);
  return parts.map((p) => p.trim()).filter(Boolean);
}

// ── Files ───────────────────────────────────────────────────────────────────

const nameSpan = (name: string, node: VNode) => (node.kind === 'dir' ? s(name, 'b cyan') : s(name));

function listDir(node: DirNode, flags: { all: boolean; long: boolean; one: boolean }, cols: number): Line[] {
  const names = sortNames(Object.keys(node.children)).filter((n) => flags.all || !n.startsWith('.'));
  if (flags.long) {
    const entries: [string, VNode][] = [
      ...(flags.all ? ([['.', node], ['..', node]] as [string, VNode][]) : []),
      ...names.map((n): [string, VNode] => [n, node.children[n]]),
    ];
    const sizeWidth = Math.max(...entries.map(([, n]) => String(sizeOf(n)).length), 1);
    return [
      line(`total ${entries.reduce((sum, [, n]) => sum + Math.ceil(sizeOf(n) / 512), 0)}`),
      ...entries.map(([name, n]) =>
        line(
          `${n.kind === 'dir' ? 'drwxr-xr-x' : '-rw-r--r--'}  ${String(n.kind === 'dir' ? Object.keys(n.children).length + 2 : 1).padStart(2)} ${USER}  staff  ${String(sizeOf(n)).padStart(sizeWidth)} ${n.modified} `,
          nameSpan(name, n),
        ),
      ),
    ];
  }
  const shown = flags.all ? ['.', '..', ...names] : names;
  const spanFor = (cell: string) => {
    const name = cell.trimEnd();
    const child = name === '.' || name === '..' ? node : node.children[name];
    return child.kind === 'dir' ? [s(name, 'b cyan'), s(cell.slice(name.length))] : [s(cell)];
  };
  if (flags.one) return shown.map((n) => spanFor(n));
  return columns(shown, cols).map((row) => row.flatMap(spanFor));
}

const ls: Command = (args, env) => {
  const flags = { all: false, long: false, one: false };
  const paths: string[] = [];
  for (const arg of args) {
    if (arg.startsWith('-') && arg.length > 1) {
      for (const flag of arg.slice(1)) {
        if (flag === 'a' || flag === 'A') flags.all = true;
        else if (flag === 'l') flags.long = true;
        else if (flag === '1') flags.one = true;
        else if (!'GhFt'.includes(flag)) {
          return [line(`ls: invalid option -- ${flag}`), line('usage: ls [-1Aal] [file ...]')];
        }
      }
    } else paths.push(arg);
  }
  const out: Line[] = [];
  const targets = paths.length ? paths : ['.'];
  targets.forEach((target, index) => {
    const node = nodeAt(resolvePath(env.cwd, target));
    if (!node) out.push(line(`ls: ${target}: No such file or directory`));
    else if (node.kind === 'file') out.push(line(target));
    else {
      if (targets.length > 1) out.push(...(index ? [blank()] : []), line(`${target}:`));
      out.push(...listDir(node, flags, env.cols));
    }
  });
  return out;
};

const cd: Command = (args, env, fx) => {
  const target = args[0] ?? '~';
  const path = resolvePath(env.cwd, target);
  const node = nodeAt(path);
  if (!node) return err(`cd: no such file or directory: ${target}`);
  if (node.kind !== 'dir') return err(`cd: not a directory: ${target}`);
  fx.cwd = path;
  return [];
};

/** Print a text file: `#` headings in bold, prose wrapped to the window, bullets with a hanging indent. */
function renderText(content: string, cols: number): Line[] {
  const out: Line[] = [];
  for (const raw of content.split('\n')) {
    if (/^#{1,3} /.test(raw)) out.push(line(s(raw, 'b')));
    else if (!raw.trim()) out.push(blank());
    else {
      const indent = raw.length - raw.trimStart().length;
      const hang = /^\s*- /.test(raw) ? indent + 2 : indent;
      wrap(raw.trimStart(), cols - hang).forEach((text, i) => out.push(line(' '.repeat(i ? hang : indent) + text)));
    }
  }
  return out;
}

const cat: Command = (args, env) => {
  if (args.length === 0) return err('usage: cat [file ...]');
  return args.flatMap((target) => {
    const node = nodeAt(resolvePath(env.cwd, target));
    if (!node) return err(`cat: ${target}: No such file or directory`);
    if (node.kind === 'dir') return err(`cat: ${target}: Is a directory`);
    if (node.binary) return err(`cat: ${target}: binary file. Try: open ${target}`);
    return renderText(node.content, env.cols);
  });
};

const readOnly =
  (name: string): Command =>
  (args) => {
    const target = args.find((a) => !a.startsWith('-'));
    return err(target ? `${name}: ${target}: Read-only file system` : `usage: ${name} file ...`);
  };

// ── Portfolio ───────────────────────────────────────────────────────────────

const help: Command = (_args, env) => {
  // The description hangs under itself when the window is too narrow for one line.
  const nameWidth = env.cols >= 64 ? 20 : 17;
  const row = (name: string, about: string): Line[] =>
    wrap(about, env.cols - nameWidth - 2).map((text, i) =>
      i === 0 ? line('  ', s(name.padEnd(nameWidth), 'b'), text) : line(' '.repeat(nameWidth + 2) + text),
    );
  return [
    line(s('Portfolio', 'b')),
    ...row('whoami', 'who is at the keyboard'),
    ...row('about', 'bio and engineering principles'),
    ...row('projects', 'Web3 and security projects'),
    ...row('experience', 'work experience and ecosystem cohorts'),
    ...row('skills', 'full-stack and blockchain tech stack'),
    ...row('audits', 'smart contract security audit summary'),
    ...row('socials', 'GitHub, LinkedIn, X, Telegram, email'),
    ...row('neofetch', 'the UsmanOS system banner'),
    blank(),
    line(s('Files', 'b')),
    ...row('ls [-la] [path]', 'list a directory'),
    ...row('cd [dir]', 'change directory'),
    ...row('pwd', 'print the working directory'),
    ...row('cat <file>', 'print a file'),
    ...row('open <app|file>', OPENABLE),
    blank(),
    line(s('Shell', 'b')),
    ...row('theme dark|light', 'switch the system appearance'),
    ...row('man usman', 'read the manual'),
    ...row('history', 'commands run in this session'),
    ...row('date echo uname', 'the usual'),
    ...row('clear', 'clear the screen'),
    ...row('exit', 'close this window'),
    blank(),
    ...dim('Tab completes, ↑ ↓ recall history, ⌃C cancels, ⌃L clears, ⌃A ⌃E jump to the ends of the line.', env.cols),
  ];
};

const whoami: Command = () => [
  line(s(profile.name, 'b'), ` (${profile.handle})`),
  line(`${profile.role} @ ${profile.company}`),
  line(`${profile.education} | ${profile.location}`),
];

const about: Command = (_args, env) => {
  const width = Math.min(env.cols, 96);
  return [
    ...wrap(profile.bioLead, width).map((l) => line(s(l, 'b'))),
    ...profile.bioParagraphs.flatMap((p) => [blank(), ...wrap(p, width).map((l) => line(l))]),
    blank(),
    line(s('Principles', 'b')),
    ...profile.principles.flatMap((p) => [
      line('  ', s(p.title, 'b')),
      ...wrapIndented(p.body, width, 4).map((l) => line(l)),
    ]),
  ];
};

const projectsCmd: Command = (_args, env) => {
  const nameW = Math.max(...projects.map((p) => p.name.length)) + 2;
  const chainW = Math.max(...projects.map((p) => p.chains.join(', ').length)) + 2;
  const showChains = env.cols >= nameW + chainW + 24;
  const tagW = Math.max(8, env.cols - nameW - (showChains ? chainW : 0));
  return [
    line(s(`${'NAME'.padEnd(nameW)}${showChains ? 'CHAINS'.padEnd(chainW) : ''}WHAT`, 'dim')),
    ...projects.map((p) =>
      line(
        s(p.name.padEnd(nameW), 'b'),
        showChains ? s(p.chains.join(', ').padEnd(chainW), 'cyan') : '',
        truncate(p.tagline, tagW),
      ),
    ),
    blank(),
    ...dim('Read one with "cat projects/paymate.md", or run "open finder" for the full details.', env.cols),
  ];
};

const experienceCmd: Command = (_args, env) => {
  const width = Math.min(env.cols, 96);
  return experience.flatMap((role) => [
    line(s(role.role, 'b'), ' @ ', s(role.company, 'b'), s(`  ${role.period}`, 'dim')),
    ...role.focus.flatMap((f) => wrapIndented(f, width, 4, '  -').map((l) => line(l))),
    blank(),
    ...wrapIndented(role.chains.join(', '), width, 10, 'Chains').map((l) => line(l)),
    ...wrapIndented(role.stack.join(', '), width, 10, 'Stack').map((l) => line(l)),
    ...wrapIndented(role.programs.map((p) => p.name).join(', '), width, 10, 'Programs').map((l) => line(l)),
  ]);
};

const skills: Command = (_args, env) => {
  const width = Math.min(env.cols, 96);
  const labelW = Math.max(...stack.map((g) => g.label.length)) + 2;
  return stack.flatMap((group) =>
    wrapIndented(group.items.map((i) => i.name).join(', '), width, labelW).map((text, i) =>
      i === 0 ? line(s(group.label.padEnd(labelW), 'b'), text.slice(labelW)) : line(text),
    ),
  );
};

const auditsCmd: Command = (_args, env) => {
  const width = Math.min(env.cols, 96);
  return [
    ...audits.flatMap((a) => {
      const total = a.severity.high + a.severity.medium + a.severity.low;
      return [
        line(s(a.target, 'b'), ` — ${a.subtitle}`, s(`  ${a.period}`, 'dim')),
        line(a.engagement),
        blank(),
        line(
          'Findings  ',
          s(`${a.severity.high} High`, 'b red'),
          '  ',
          s(`${a.severity.medium} Medium`, 'b yellow'),
          '  ',
          s(`${a.severity.low} Low`, 'b cyan'),
          s(`  (${total} unique)`, 'dim'),
        ),
        ...wrapIndented(a.scope, width, 10, 'Scope').map((l) => line(l)),
        ...wrapIndented(a.method.join(', '), width, 10, 'Method').map((l) => line(l)),
      ];
    }),
    blank(),
    ...dim('Run "open security" to view the ChainSec Audit Lab.', env.cols),
  ];
};

const socials: Command = () => {
  const row = (label: string, value: string, extra?: string): Line =>
    line(s(label.padEnd(10), 'b'), value, extra ? s(`  ${extra}`, 'dim') : '');
  return [
    row('Email', profile.links.email),
    row('GitHub', profile.links.github, `alt: ${profile.links.githubAlt}`),
    row('LinkedIn', profile.links.linkedin),
    row('X', profile.links.x),
    row('Telegram', profile.links.telegram),
  ];
};

// ── System ──────────────────────────────────────────────────────────────────

const open: Command = (args, env) => {
  const usage = [
    line('Usage: open [-a <application>] <app | file | url>'),
    line(`Apps:  ${OPENABLE}`),
  ];
  const byName = args[0] === '-a';
  const target = (byName ? args.slice(1) : args).join(' ');
  if (!target) return usage;

  if (/^https?:\/\//.test(target)) {
    window.open(target, '_blank', 'noopener,noreferrer');
    return [];
  }

  const key = target.toLowerCase().replace(/\.app$/, '');
  const named =
    APP_ALIASES[key] ?? DOCK_APPS.find((id) => APPS[id].name.toLowerCase() === key || APPS[id].menuName.toLowerCase() === key);

  if (!byName) {
    const node = nodeAt(resolvePath(env.cwd, target));
    // A bare word that names an app wins over a folder of the same name, as it always has here.
    if (node?.opens && !(named && !target.includes('/') && !target.includes('.'))) {
      env.openApp(node.opens.app, node.opens.payload);
      return [];
    }
  }
  if (named) {
    env.openApp(named);
    return [];
  }
  if (byName) return err(`Unable to find application named '${target}'`);
  return [line(`The file ${formatPath(resolvePath(env.cwd, target))} does not exist.`), line(`Apps: ${OPENABLE}`)];
};

const theme: Command = (args, env) => {
  const mode = args[0]?.toLowerCase();
  if (mode === 'dark' || mode === 'light') {
    env.setTheme(mode);
    return [line(`Appearance set to ${mode === 'dark' ? 'Dark' : 'Light'}.`)];
  }
  if (mode === 'toggle') {
    const next = os.get().theme === 'dark' ? 'light' : 'dark';
    env.setTheme(next);
    return [line(`Appearance set to ${next === 'dark' ? 'Dark' : 'Light'}.`)];
  }
  return [line('Usage: theme dark | theme light'), line(s(`Current appearance: ${os.get().theme}`, 'dim'))];
};

/** Zones whose abbreviation no browser locale carries, as the tz database (and so `date`) names them. */
const ZONE_ABBREVIATIONS: Record<string, string> = {
  'Asia/Karachi': 'PKT',
  'Asia/Kolkata': 'IST',
  'Asia/Calcutta': 'IST',
  'Asia/Tokyo': 'JST',
  'Asia/Seoul': 'KST',
  'Asia/Shanghai': 'CST',
  'Asia/Hong_Kong': 'HKT',
  'Asia/Jakarta': 'WIB',
  'Asia/Manila': 'PST',
  'Africa/Lagos': 'WAT',
  'Africa/Nairobi': 'EAT',
  'Africa/Johannesburg': 'SAST',
};

/** `PKT`, `PST`, `CEST`: what date(1) prints. Falls back to the tz database's numeric form, `+04`. */
function zoneAbbreviation(now: Date): string {
  const zone = new Intl.DateTimeFormat().resolvedOptions().timeZone;
  if (ZONE_ABBREVIATIONS[zone]) return ZONE_ABBREVIATIONS[zone];
  // Each locale only abbreviates the zones its own readers use.
  for (const locale of ['en-US', 'en-GB', 'en-AU', 'en-CA', 'en-NZ']) {
    const name = new Intl.DateTimeFormat(locale, { timeZoneName: 'short' })
      .formatToParts(now)
      .find((p) => p.type === 'timeZoneName')?.value;
    if (name && /^[A-Z]{2,5}$/.test(name) && name !== 'GMT') return name;
    if (name === 'GMT' || name === 'UTC') return zone === 'UTC' || zone === 'Etc/UTC' ? 'UTC' : 'GMT';
  }
  const offset = -now.getTimezoneOffset();
  const hours = String(Math.floor(Math.abs(offset) / 60)).padStart(2, '0');
  const minutes = Math.abs(offset) % 60;
  return `${offset < 0 ? '-' : '+'}${hours}${minutes ? String(minutes).padStart(2, '0') : ''}`;
}

function unixDate(now = new Date()): string {
  const part = (options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('en-US', options).format(now);
  const zone = zoneAbbreviation(now);
  const time = [now.getHours(), now.getMinutes(), now.getSeconds()].map((n) => String(n).padStart(2, '0')).join(':');
  return `${part({ weekday: 'short' })} ${part({ month: 'short' })} ${String(now.getDate()).padStart(2, ' ')} ${time} ${zone} ${now.getFullYear()}`;
}

const KERNEL = 'Darwin Kernel Version 24.2.0: Fri Dec  6 19:01:59 PST 2024; root:xnu-11215.61.5~2/RELEASE_ARM64_T6041';

const uname: Command = (args) => {
  const flags = args.join('').replace(/-/g, '');
  if (!flags || flags === 's') return [line('Darwin')];
  if (flags.includes('a')) return [line(`Darwin ${HOST}.local 24.2.0 ${KERNEL} arm64`)];
  const parts: string[] = [];
  for (const flag of flags) {
    if (flag === 's') parts.push('Darwin');
    else if (flag === 'n') parts.push(`${HOST}.local`);
    else if (flag === 'r') parts.push('24.2.0');
    else if (flag === 'v') parts.push(KERNEL);
    else if (flag === 'm' || flag === 'p') parts.push('arm64');
    else return [line(`uname: illegal option -- ${flag}`), line('usage: uname [-amnprsv]')];
  }
  return [line(parts.join(' '))];
};

const man: Command = (args, env) => {
  if (args.length === 0) return err('What manual page do you want?');
  if (args[0].toLowerCase() !== 'usman') return err(`No manual entry for ${args[0]}`);
  const width = Math.min(env.cols, 80);
  const between = (left: string, centre: string, right: string) => {
    const space = width - left.length - centre.length - right.length;
    if (space < 2) return `${left}  ${right}`;
    return left + ' '.repeat(Math.floor(space / 2)) + centre + ' '.repeat(Math.ceil(space / 2)) + right;
  };
  const head = (text: string) => line(s(text, 'b'));
  const body = (text: string, indent = 5) => wrapIndented(text, width, indent).map((l) => line(l));
  const year = new Date().getFullYear();
  return [
    line(between('USMAN(1)', 'General Commands Manual', 'USMAN(1)')),
    blank(),
    head('NAME'),
    ...wrapIndented(`usman – ${profile.role.toLowerCase()}`, width, 5).map((l, i) =>
      i === 0 ? line('     ', s('usman', 'b'), l.slice(10)) : line(l),
    ),
    blank(),
    head('SYNOPSIS'),
    line('     ', s('usman', 'b'), ' [', s('--build', 'b'), ' | ', s('--break', 'b'), '] [', s('--chain', 'b'), ' ', s('name', 'u'), '] [', s('protocol', 'u'), ' ...]'),
    blank(),
    head('DESCRIPTION'),
    ...body(profile.headline),
    blank(),
    ...body(profile.bioLead),
    ...profile.bioParagraphs.flatMap((p) => [blank(), ...body(p)]),
    blank(),
    head('OPTIONS'),
    line('     ', s('--build', 'b')),
    ...body('Solidity and Cairo on-chain, Node.js services in the middle, React and Next.js at the edge.', 13),
    line('     ', s('--break', 'b')),
    ...body('Adversarial review before anything ships: invariants, fuzzing and proof-of-concept exploits.', 13),
    line('     ', s('--chain', 'b'), ' ', s('name', 'u')),
    ...body(`One of ${experience[0].chains.join(', ')}.`, 13),
    blank(),
    head('PRINCIPLES'),
    ...profile.principles.flatMap((p) => [line('     ', s(p.title, 'b')), ...body(p.body, 13)]),
    blank(),
    head('FILES'),
    line('     ~/projects/      what has shipped'),
    line('     ~/experience/    where the work happens'),
    line('     ~/audits/        what was tried and broken'),
    line('     ~/README.md      start here'),
    blank(),
    head('SEE ALSO'),
    line('     projects(1), audits(1), skills(1), neofetch(1), open(1)'),
    blank(),
    head('BUGS'),
    ...body(
      `${audits[0].severity.high + audits[0].severity.medium + audits[0].severity.low} found in ${audits[0].target} before it shipped. Report new ones to ${profile.links.email}.`,
    ),
    blank(),
    line(between('UsmanOS 15.2', `December ${year}`, 'UsmanOS 15.2')),
  ];
};

const sudo: Command = (args) => {
  if (args.join(' ').toLowerCase() === 'make me a sandwich') return [line('Okay.')];
  os.notify({
    app: 'terminal',
    title: 'sudo',
    body: `${USER} tried to run “sudo ${truncate(args.join(' ') || '-s', 40)}”. This incident has been reported.`,
  });
  return [line(`${USER} is not in the sudoers file.  This incident will be reported.`)];
};

const which: Command = (args) =>
  args.map((name) => {
    if (BUILTINS.has(name)) return line(`${name}: shell built-in command`);
    return line(name in COMMAND_TABLE ? `/usr/bin/${name}` : `${name} not found`);
  });

const COMMAND_TABLE: Record<string, Command> = {
  help,
  whoami,
  about,
  projects: projectsCmd,
  experience: experienceCmd,
  skills,
  audits: auditsCmd,
  socials,
  contact: socials,
  neofetch: (_args, env) => neofetch(env.cols, env.startedAt),
  ls,
  cd,
  pwd: (_args, env) => [line(formatPath(env.cwd))],
  cat,
  open,
  code: (_args, env) => {
    env.openApp('vscode');
    return [];
  },
  theme,
  date: () => [line(unixDate())],
  echo: (args) => [line(args.join(' '))],
  uname,
  hostname: () => [line(`${HOST}.local`)],
  man,
  sudo,
  which,
  history: (_args, env) => env.history.map((entry, i) => line(`${String(i + 1).padStart(5)}  ${entry}`)),
  rm: readOnly('rm'),
  mkdir: readOnly('mkdir'),
  touch: readOnly('touch'),
  clear: (_args, _env, fx) => {
    fx.clear = true;
    return [];
  },
  exit: (_args, _env, fx) => {
    fx.exit = true;
    return [];
  },
};

export const COMMANDS = Object.keys(COMMAND_TABLE).sort();

/** Run one line typed at the prompt. */
export function runLine(input: string, env: ShellEnv): ShellResult {
  const result: ShellResult = { lines: [], cwd: env.cwd, clear: false, exit: false };
  for (const part of splitChain(input)) {
    const [name, ...args] = tokenize(part, { ...env, cwd: result.cwd });
    if (!name) continue;
    const command = COMMAND_TABLE[name] ?? COMMAND_TABLE[name.toLowerCase()];
    if (!command) {
      result.lines.push(line(`zsh: command not found: ${name}`));
      continue;
    }
    const fx: Effects = {};
    const lines = command(args, { ...env, cwd: result.cwd }, fx);
    if (fx.clear) {
      result.clear = true;
      result.lines = [];
    }
    result.lines.push(...lines);
    if (fx.cwd) result.cwd = fx.cwd;
    if (fx.exit) {
      result.exit = true;
      break;
    }
  }
  return result;
}

// ── Tab completion ──────────────────────────────────────────────────────────

export interface Completion {
  input: string;
  caret: number;
  /** More than one match and nothing further to fill in: zsh lists them under the prompt. */
  options: string[];
}

interface Candidate {
  name: string;
  suffix: string;
}

const escapeWord = (word: string) => word.replace(/([\s'"\\$;&])/g, '\\$1');
const unescapeWord = (word: string) => word.replace(/\\(.)/g, '$1');

function pathCandidates(cwd: string[], word: string, dirsOnly: boolean): { prefix: string; base: string; found: Candidate[] } {
  const slash = word.lastIndexOf('/');
  const prefix = word.slice(0, slash + 1);
  const base = word.slice(slash + 1);
  const node = nodeAt(resolvePath(cwd, prefix || '.'));
  if (!node || node.kind !== 'dir') return { prefix, base, found: [] };
  const found = sortNames(Object.keys(node.children))
    .filter((name) => name.startsWith(base) && (base.startsWith('.') || !name.startsWith('.')))
    .filter((name) => !dirsOnly || node.children[name].kind === 'dir')
    .map((name) => ({ name, suffix: node.children[name].kind === 'dir' ? '/' : ' ' }));
  return { prefix, base, found };
}

function commonPrefix(names: string[]): string {
  let prefix = names[0] ?? '';
  for (const name of names) {
    while (!name.startsWith(prefix)) prefix = prefix.slice(0, -1);
  }
  return prefix;
}

/** What Tab does with the text before the caret. Null when there is nothing to complete. */
export function complete(input: string, caret: number, cwd: string[]): Completion | null {
  const head = input.slice(0, caret);
  const tail = input.slice(caret);

  // The word under the caret starts after the last space that is not escaped.
  let start = head.length;
  while (start > 0 && !(head[start - 1] === ' ' && head[start - 2] !== '\\')) start--;
  const before = head.slice(0, start);
  const word = unescapeWord(head.slice(start));
  const segment = before.split(/;|&&/).pop() ?? '';
  const previous = segment.trim().split(/\s+/).filter(Boolean);

  let prefix = '';
  let base = word;
  let found: Candidate[];
  const from = (names: string[]) => names.filter((n) => n.startsWith(word)).map((name) => ({ name, suffix: ' ' }));

  if (previous.length === 0) found = from(COMMANDS);
  else {
    const command = previous[0];
    if (command === 'theme') found = from(['dark', 'light']);
    else if (command === 'man') found = from(['usman']);
    else if (command === 'which') found = from(COMMANDS);
    else {
      const paths = pathCandidates(cwd, word, command === 'cd');
      prefix = paths.prefix;
      base = paths.base;
      found = paths.found;
      if (command === 'open' && !word.includes('/')) {
        const taken = new Set(found.map((c) => c.name));
        found = [...found, ...from(Object.keys(APP_ALIASES).sort()).filter((c) => !taken.has(c.name))];
      }
    }
  }

  if (found.length === 0) return null;
  const apply = (text: string) => {
    const next = before + escapeWord(prefix) + text;
    return { input: next + tail, caret: next.length };
  };
  if (found.length === 1) return { ...apply(escapeWord(found[0].name) + found[0].suffix), options: [] };
  const shared = commonPrefix(found.map((c) => c.name));
  if (shared.length > base.length) return { ...apply(escapeWord(shared)), options: [] };
  return { input, caret, options: found.map((c) => c.name + (c.suffix === '/' ? '/' : '')) };
}
