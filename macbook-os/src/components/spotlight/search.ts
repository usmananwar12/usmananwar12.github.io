import { KIND_ORDER, ResultKind, SECTION_LIMITS, SECTION_TITLES, SpotlightEntry } from './catalog';

/** A half-open `[start, end)` slice of the title that matched the query. */
export type Range = [number, number];

export interface SearchHit {
  entry: SpotlightEntry;
  /** Lower is better: 0 prefix, 1 word start, 2 substring, then looser matches. */
  rank: number;
  ranges: Range[];
}

export interface ResultSection {
  id: 'top' | ResultKind;
  title: string;
  hits: SearchHit[];
}

const isWordChar = (ch: string | undefined) => ch !== undefined && /[a-z0-9]/i.test(ch);

/**
 * Does a word begin right after `before`? A single typed letter is held to a stricter rule: only
 * white space starts a word for it, so "c" does not find every address through its ".com".
 */
function startsWord(before: string | undefined, needle: string): boolean {
  if (before === undefined) return true;
  return needle.length === 1 ? /\s/.test(before) : !isWordChar(before);
}

/** Where `needle` sits in `text`: 0 at the very start, 1 at the start of a word, 2 anywhere else. */
function locate(lower: string, needle: string): { tier: 0 | 1 | 2; at: number } | null {
  if (lower.startsWith(needle)) return { tier: 0, at: 0 };
  const first = lower.indexOf(needle);
  for (let at = first; at !== -1; at = lower.indexOf(needle, at + 1)) {
    if (startsWord(lower[at - 1], needle)) return { tier: 1, at };
  }
  return first === -1 ? null : { tier: 2, at: first };
}

function mergeRanges(ranges: Range[]): Range[] {
  const sorted = [...ranges].sort((a, b) => a[0] - b[0]);
  const merged: Range[] = [];
  for (const range of sorted) {
    const last = merged[merged.length - 1];
    if (last && range[0] <= last[1]) last[1] = Math.max(last[1], range[1]);
    else merged.push([range[0], range[1]]);
  }
  return merged;
}

function score(entry: SpotlightEntry, query: string, tokens: string[]): Omit<SearchHit, 'entry'> | null {
  const title = entry.title.toLowerCase();

  // 1. The whole query inside the title.
  const inTitle = locate(title, query);
  // A single letter only counts where a word begins, or everything would match.
  if (inTitle && (query.length > 1 || inTitle.tier < 2)) {
    return { rank: inTitle.tier, ranges: [[inTitle.at, inTitle.at + query.length]] };
  }

  // 2. Another name for the same thing ("vs code", "resume", "dark mode").
  // One letter is too little to go on: it only ever matches the names people can see.
  let aliasTier: number | null = null;
  for (const alias of query.length > 1 ? (entry.aliases ?? []) : []) {
    const hit = locate(alias.toLowerCase(), query);
    if (hit && (aliasTier === null || hit.tier < aliasTier)) aliasTier = hit.tier;
  }
  if (aliasTier !== null) return { rank: aliasTier + 0.5, ranges: [] };

  // 3. Every word of the query somewhere in the title ("paymate audit").
  if (tokens.length > 1) {
    const found = tokens.map((token) => locate(title, token));
    if (found.every(Boolean)) {
      return {
        rank: 3,
        ranges: mergeRanges(found.map((hit, i) => [hit!.at, hit!.at + tokens[i].length] as Range)),
      };
    }
  }

  if (query.length < 2) return null;

  // 4. The supporting text: subtitle and keywords, at a word start only.
  const support = `${entry.subtitle} ${entry.keywords ?? ''}`.toLowerCase();
  const inSupport = locate(support, query);
  if (inSupport && inSupport.tier < 2) return { rank: 4, ranges: [] };

  // 5. Every word of the query somewhere across everything we know about the entry.
  if (tokens.length > 1) {
    const everything = `${title} ${(entry.aliases ?? []).join(' ').toLowerCase()} ${support}`;
    const titleRanges: Range[] = [];
    const all = tokens.every((token) => {
      const inTitleToken = locate(title, token);
      if (inTitleToken) titleRanges.push([inTitleToken.at, inTitleToken.at + token.length]);
      const hit = inTitleToken ?? locate(everything, token);
      return hit !== null && hit.tier < 2;
    });
    if (all) return { rank: 5, ranges: mergeRanges(titleRanges) };
  }

  return null;
}

/** Rank the catalog against a query: best first, apps before content on ties. */
export function search(catalog: SpotlightEntry[], rawQuery: string): SearchHit[] {
  const query = rawQuery.trim().toLowerCase().replace(/\s+/g, ' ');
  if (!query) return [];
  const tokens = query.split(' ');

  const hits: (SearchHit & { order: number })[] = [];
  catalog.forEach((entry, order) => {
    const result = score(entry, query, tokens);
    if (result) hits.push({ entry, order, ...result });
  });

  hits.sort(
    (a, b) =>
      a.rank - b.rank ||
      KIND_ORDER.indexOf(a.entry.kind) - KIND_ORDER.indexOf(b.entry.kind) ||
      a.entry.title.length - b.entry.title.length ||
      a.order - b.order,
  );
  return hits;
}

/** Lay ranked hits out as Spotlight does: the Top Hit, then one section per kind. */
export function toSections(hits: SearchHit[], hasAnswer: boolean): ResultSection[] {
  const sections: ResultSection[] = [];
  // An inline answer (a sum, the time) takes the Top Hit slot itself.
  const rest = hasAnswer ? hits : hits.slice(1);
  if (!hasAnswer && hits.length) sections.push({ id: 'top', title: 'Top Hit', hits: [hits[0]] });

  KIND_ORDER.forEach((kind) => {
    const ofKind = rest.filter((hit) => hit.entry.kind === kind).slice(0, SECTION_LIMITS[kind]);
    if (ofKind.length) sections.push({ id: kind, title: SECTION_TITLES[kind], hits: ofKind });
  });
  return sections;
}
