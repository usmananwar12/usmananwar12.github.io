/**
 * Terminal output is a list of lines, each a list of styled spans: the same
 * model a real terminal has after it has interpreted the ANSI escapes.
 */

/** Space-separated style names. See the `.t-*` rules in terminal.css. */
export type Tone = string;

export interface Span {
  text: string;
  tone?: Tone;
}

export type Line = Span[];

export const s = (text: string, tone?: Tone): Span => ({ text, tone });

/** Build a line from plain strings and styled spans. */
export const line = (...parts: (string | Span)[]): Line =>
  parts.map((part) => (typeof part === 'string' ? { text: part } : part));

export const blank = (): Line => [];

export const textOf = (l: Line): string => l.map((span) => span.text).join('');

/** Greedy word wrap, like `fold -s`. Never returns an empty array. */
export function wrap(text: string, width: number): string[] {
  const max = Math.max(16, width);
  const out: string[] = [];
  for (const paragraph of text.split('\n')) {
    let current = '';
    for (const word of paragraph.split(' ')) {
      if (!current) current = word;
      else if (current.length + 1 + word.length <= max) current += ` ${word}`;
      else {
        out.push(current);
        current = word;
      }
    }
    out.push(current);
  }
  return out;
}

/** Wrap prose and hang every line after the first under `indent` spaces. */
export function wrapIndented(text: string, width: number, indent: number, firstPrefix = ''): string[] {
  const pad = ' '.repeat(indent);
  return wrap(text, width - indent).map((l, i) => (i === 0 ? firstPrefix.padEnd(indent) : pad) + l);
}

export const truncate = (text: string, width: number): string =>
  text.length <= width ? text : `${text.slice(0, Math.max(0, width - 1))}…`;

/** Lay names out the way BSD `ls` does: down the columns, in tab-stop-wide cells. */
export function columns(names: string[], width: number): string[][] {
  if (names.length === 0) return [];
  const cell = Math.ceil((Math.max(...names.map((n) => n.length)) + 1) / 8) * 8;
  const perRow = Math.max(1, Math.floor(width / cell));
  const rows = Math.ceil(names.length / perRow);
  const grid: string[][] = [];
  for (let r = 0; r < rows; r++) {
    const row: string[] = [];
    for (let c = 0; c < perRow; c++) {
      const name = names[c * rows + r];
      if (name === undefined) break;
      row.push(name.padEnd(cell));
    }
    grid.push(row);
  }
  return grid;
}
