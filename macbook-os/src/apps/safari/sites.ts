/**
 * Everything Safari can show: the pages built into this Mac, the bookmarks on
 * the Start Page, and how text typed into the address field maps onto them.
 */
import { profile, projects } from '../../data/portfolio';

/**
 * A page id is what a tab's history stores:
 *   'start' | 'portfolio' | 'chainsec' | 'github' | 'ecosystems'
 *   'project:<id>'      a write-up of one project, in Reader
 *   'external:<url>'    a site this Safari cannot display; it offers to open it in the real browser
 */
export type PageId = string;

export type SiteMark =
  | 'usman'
  | 'github'
  | 'github-light'
  | 'linkedin'
  | 'x'
  | 'telegram'
  | 'chainsec'
  | 'chains'
  | 'start'
  | 'globe'
  | 'letter';

export interface SiteIconSpec {
  mark: SiteMark;
  /** For `letter`: the initial and the tile colour. */
  letter?: string;
  color?: string;
}

export interface PageInfo {
  title: string;
  /** Full URL for the address field. Empty for the Start Page. */
  url: string;
  /** What the address field shows at rest: just the domain, as Safari does. */
  host: string;
  /** The real address to hand to the visitor's own browser. */
  href: string;
  icon: SiteIconSpec;
  secure: boolean;
}

/** What the embedded site reports about itself as the visitor moves around it. */
export interface LiveLocation {
  path: string;
  title: string;
}

/** A bookmark: it either navigates inside Safari (`page`) or opens the visitor's browser (`href`). */
export interface Destination {
  id: string;
  label: string;
  /** Second line: a domain or a handle. */
  detail: string;
  summary?: string;
  icon: SiteIconSpec;
  page?: PageId;
  href?: string;
}

export const PORTFOLIO_ORIGIN = profile.url;
export const PORTFOLIO_EMBED_URL = `${profile.url}/?embed=mac`;
const PORTFOLIO_HOST = profile.url.replace(/^https?:\/\//, '');
const CHAINSEC_URL = `${profile.links.github}/ChainSec`;

const LETTER_COLORS: Record<string, string> = {
  paymate: '#3d6fa8',
  credmate: '#7460a8',
  'defa-marketplace': '#2e8468',
  'private-rwa': '#6a6e75',
  dekyc: '#a8653a',
};

const projectIcon = (id: string, name: string): SiteIconSpec =>
  id === 'chainsec' ? { mark: 'chainsec' } : { mark: 'letter', letter: name[0], color: LETTER_COLORS[id] ?? '#6a6e75' };

/** ChainSec has a page of its own; every other project opens as a Reader article. */
const projectPage = (id: string): PageId => (id === 'chainsec' ? 'chainsec' : `project:${id}`);

export const hostOf = (url: string) => {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
};

export function pageInfo(page: PageId, live?: LiveLocation): PageInfo {
  if (page === 'start') {
    return { title: 'Start Page', url: '', host: '', href: profile.url, icon: { mark: 'start' }, secure: false };
  }
  if (page === 'portfolio') {
    const path = live?.path ?? '';
    return {
      title: live?.title || `${profile.name} — ${profile.role}`,
      url: `${profile.url}${path}`,
      host: PORTFOLIO_HOST,
      href: `${profile.url}${path}`,
      icon: { mark: 'usman' },
      secure: true,
    };
  }
  if (page === 'chainsec') {
    return {
      title: 'usmananwar11/ChainSec: Smart contract audit pipeline for AI agents',
      url: CHAINSEC_URL,
      host: 'github.com',
      href: CHAINSEC_URL,
      icon: { mark: 'github' },
      secure: true,
    };
  }
  if (page === 'github') {
    return {
      title: `usmananwar11 (${profile.name}) · GitHub`,
      url: profile.links.github,
      host: 'github.com',
      href: profile.links.github,
      icon: { mark: 'github' },
      secure: true,
    };
  }
  if (page === 'ecosystems') {
    return {
      title: `Multi-Chain Stack — ${profile.name}`,
      url: `${profile.url}/stack`,
      host: PORTFOLIO_HOST,
      href: profile.url,
      icon: { mark: 'chains' },
      secure: true,
    };
  }
  if (page.startsWith('project:')) {
    const project = projects.find((p) => p.id === page.slice(8));
    return {
      title: project ? `${project.name} — ${profile.name}` : profile.name,
      url: `${profile.url}/work/${page.slice(8)}`,
      host: PORTFOLIO_HOST,
      href: project?.href ?? profile.url,
      icon: project ? projectIcon(project.id, project.name) : { mark: 'usman' },
      secure: true,
    };
  }
  const url = page.replace(/^external:/, '');
  return { title: hostOf(url), url, host: hostOf(url), href: url, icon: { mark: 'globe' }, secure: url.startsWith('https:') };
}

const featured = ['paymate', 'credmate', 'defa-marketplace', 'dekyc']
  .map((id) => projects.find((p) => p.id === id))
  .filter((p) => p !== undefined);

/** The Start Page's Favorites, in order. */
export const FAVORITES: Destination[] = [
  { id: 'portfolio', label: 'Portfolio', detail: PORTFOLIO_HOST, icon: { mark: 'usman' }, page: 'portfolio' },
  { id: 'github', label: 'GitHub', detail: '@usmananwar11', icon: { mark: 'github' }, page: 'github' },
  { id: 'github-alt', label: 'GitHub (alt)', detail: '@usmananwar12', icon: { mark: 'github-light' }, href: profile.links.githubAlt },
  { id: 'linkedin', label: 'LinkedIn', detail: 'musman-anwar', icon: { mark: 'linkedin' }, href: profile.links.linkedin },
  { id: 'x', label: 'X', detail: '@Usman_Anwar9957', icon: { mark: 'x' }, href: profile.links.x },
  { id: 'telegram', label: 'Telegram', detail: '@usmananwar9957', icon: { mark: 'telegram' }, href: profile.links.telegram },
  { id: 'chainsec', label: 'ChainSec', detail: 'github.com', icon: { mark: 'chainsec' }, page: 'chainsec' },
  { id: 'ecosystems', label: 'Multi-Chain', detail: PORTFOLIO_HOST, icon: { mark: 'chains' }, page: 'ecosystems' },
  ...featured.map(
    (p): Destination => ({
      id: `fav-${p.id}`,
      label: p.name,
      detail: PORTFOLIO_HOST,
      icon: projectIcon(p.id, p.name),
      page: projectPage(p.id),
    }),
  ),
];

/** The Reading List: one entry per project. */
export const READING_LIST: Destination[] = projects.map((p) => ({
  id: `read-${p.id}`,
  label: p.name,
  detail: p.id === 'chainsec' ? 'github.com' : PORTFOLIO_HOST,
  summary: p.tagline,
  icon: projectIcon(p.id, p.name),
  page: projectPage(p.id),
}));

const START: Destination = { id: 'start', label: 'Start Page', detail: 'Favorites', icon: { mark: 'start' }, page: 'start' };

/** The sidebar's bookmarks: the Favorites that are not also in the Reading List below them. */
export const BOOKMARKS: Destination[] = FAVORITES.filter((d) => !d.id.startsWith('fav-'));

/** Everything the address field can suggest, each page or link once. */
const ALL: Destination[] = [...BOOKMARKS, ...READING_LIST, START].filter(
  (d, index, list) => list.findIndex((other) => (other.page ?? other.href) === (d.page ?? d.href)) === index,
);

export const destinationUrl = (d: Destination) => (d.page ? pageInfo(d.page).url : (d.href ?? ''));

const bare = (text: string) =>
  text
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .replace(/^www\./, '')
    .replace(/\/+$/, '');

export interface Suggestions {
  list: Destination[];
  /** True when the first entry begins with what was typed: Return goes to it, as Safari's Top Hit does. */
  topHit: boolean;
}

/** Destinations that match what has been typed, best first. An empty field offers everything. */
export function suggest(text: string, limit = 7): Suggestions {
  const query = bare(text);
  if (!query) return { list: ALL.slice(0, limit), topHit: false };
  const score = (d: Destination) => {
    const url = bare(destinationUrl(d));
    const label = d.label.toLowerCase();
    if (url === query) return 0;
    if (label.startsWith(query)) return 1;
    if (url.startsWith(query)) return 2;
    if (label.includes(query) || url.includes(query) || d.detail.toLowerCase().includes(query)) return 3;
    return d.summary?.toLowerCase().includes(query) ? 4 : -1;
  };
  const ranked = ALL.map((d) => ({ d, rank: score(d) }))
    .filter((entry) => entry.rank >= 0)
    .sort((a, b) => a.rank - b.rank);
  return { list: ranked.map((entry) => entry.d).slice(0, limit), topHit: ranked.length > 0 && ranked[0].rank <= 2 };
}

/** Where pressing Return on free text goes: a built-in page if the address is one, otherwise the wider web. */
export function resolveInput(text: string): PageId | null {
  const typed = text.trim();
  if (!typed) return null;
  const query = bare(typed);
  if (query === PORTFOLIO_HOST) return 'portfolio';
  const exact = ALL.find((d) => d.page && bare(destinationUrl(d)) === query);
  if (exact?.page) return exact.page;
  const looksLikeAddress = /^https?:\/\//i.test(typed) || (/^[^\s]+\.[a-z]{2,}(\/\S*)?$/i.test(typed) && !typed.includes(' '));
  if (looksLikeAddress) return `external:${/^https?:\/\//i.test(typed) ? typed : `https://${typed}`}`;
  return `external:https://duckduckgo.com/?q=${encodeURIComponent(typed)}`;
}

/**
 * What another part of the system may ask Safari to open (`os.openApp('safari', payload)`):
 * a page id ('start', 'portfolio', 'chainsec', 'github', 'ecosystems', 'project:<id>') or an
 * address ('usmananwar.me', 'https://github.com/usmananwar11/ChainSec', any other URL).
 */
export function pageForPayload(payload: string): PageId | null {
  const value = payload.trim();
  if (!value) return null;
  if (['start', 'portfolio', 'chainsec', 'github', 'ecosystems'].includes(value)) return value;
  if (value.startsWith('project:')) return projects.some((p) => p.id === value.slice(8)) ? projectPage(value.slice(8)) : null;
  if (value.startsWith('external:')) return value;
  const page = resolveInput(value);
  // Only addresses are accepted here: a stray word is not turned into a web search.
  return page && !page.startsWith('external:https://duckduckgo.com/?q=') ? page : null;
}
