import { profile } from '../../data/portfolio';
import { blank, Line, line, s, Span } from './text';
import { HOST, USER } from './vfs';

/** neofetch's macOS logo, with its six colour bands. */
const LOGO: [string, string][] = [
  ["                    'c.", 'green'],
  ['                 ,xNMM.', 'green'],
  ['               .OMMMMo', 'green'],
  ['               OMMM0,', 'green'],
  ["     .;loddo:' loolloddol;.", 'green'],
  ['   cKMMMMMMMMMMNWMMMMMMMMMM0:', 'green'],
  [' .KMMMMMMMMMMMMMMMMMMMMMMMWd.', 'yellow'],
  [' XMMMMMMMMMMMMMMMMMMMMMMMX.', 'yellow'],
  [';MMMMMMMMMMMMMMMMMMMMMMMM:', 'red'],
  [':MMMMMMMMMMMMMMMMMMMMMMMM:', 'red'],
  ['.MMMMMMMMMMMMMMMMMMMMMMMMX.', 'red'],
  [' kMMMMMMMMMMMMMMMMMMMMMMMMWd.', 'red'],
  [' .XMMMMMMMMMMMMMMMMMMMMMMMMMMk', 'magenta'],
  ['  .XMMMMMMMMMMMMMMMMMMMMMMMMK.', 'magenta'],
  ['    kMMMMMMMMMMMMMMMMMMMMMMd', 'blue'],
  ['     ;KMMMMMMMWXXWMMMMMMMk.', 'blue'],
  ['       .cooc,.    .,coo:.', 'blue'],
];
const LOGO_WIDTH = 30;

/** neofetch's `mac_small`. */
const LOGO_SMALL: [string, string][] = [
  ['       .:\'', 'green'],
  ['    _ :\'_', 'green'],
  [' .\'`_`-\'_``.', 'yellow'],
  [':________.-\'', 'red'],
  [':_______:', 'red'],
  [' :_______`-;', 'magenta'],
  ['  `._.-._.\'', 'blue'],
];
const LOGO_SMALL_WIDTH = 13;

const GAP = 3;

function uptime(startedAt: number): string {
  const mins = Math.max(1, Math.round((Date.now() - startedAt) / 60000));
  if (mins < 60) return `${mins} min${mins === 1 ? '' : 's'}`;
  const hours = Math.floor(mins / 60);
  return `${hours} hour${hours === 1 ? '' : 's'}, ${mins % 60} mins`;
}

const swatches = (from: number): Span[] => Array.from({ length: 8 }, (_, i) => s('   ', `bg${from + i}`));

function info(startedAt: number): Line[] {
  const title = `${USER}@${HOST}`;
  const row = (label: string, value: string): Line => line(s(label, 'b yellow'), `: ${value}`);
  return [
    line(s(USER, 'b green'), '@', s(HOST, 'b green')),
    line('-'.repeat(title.length)),
    row('OS', `${profile.macSpecs.os.replace('(Sequoia)', '(macOS Sequoia)')} arm64`),
    row('Host', 'MacBook Pro (16-inch, Web3 Edition)'),
    row('Kernel', '24.2.0'),
    row('Uptime', uptime(startedAt)),
    row('Shell', 'zsh 5.9'),
    row('Resolution', `${window.screen.width}x${window.screen.height}`),
    row('Terminal', 'Apple_Terminal'),
    row('Role', profile.role),
    row('Company', profile.company),
    row('Edu', 'BS Computer Science · FAST-NUCES'),
    row('Chains', 'EVM · Starknet · Stellar · XRPL · Solana'),
    row('Writes', 'Solidity · Cairo · Rust · TypeScript'),
    row('Security', 'PayMate Audit (16 findings) · ChainSec'),
    row('Location', 'Pakistan (UTC+5)'),
    blank(),
    swatches(0),
    swatches(8),
  ];
}

function beside(logo: [string, string][], logoWidth: number, rows: Line[]): Line[] {
  const height = Math.max(logo.length, rows.length);
  const out: Line[] = [];
  for (let i = 0; i < height; i++) {
    const [art, tone] = logo[i] ?? ['', ''];
    out.push([s(art.padEnd(logoWidth + GAP), tone), ...(rows[i] ?? [])]);
  }
  return out;
}

/** The system banner. Narrow windows get the small logo, phones just the facts. */
export function neofetch(cols: number, startedAt: number): Line[] {
  const rows = info(startedAt);
  const widest = Math.max(...rows.map((r) => r.reduce((n, span) => n + span.text.length, 0)));
  if (cols >= LOGO_WIDTH + GAP + widest) return beside(LOGO, LOGO_WIDTH, rows);
  if (cols >= LOGO_SMALL_WIDTH + GAP + widest) return beside(LOGO_SMALL, LOGO_SMALL_WIDTH, rows);
  return rows;
}
