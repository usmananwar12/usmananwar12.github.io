import { favoriteArtists, favoritePlaylists, favoriteTracks, spotifyProfileUrl } from '../../data/music';
import { profile } from '../../data/portfolio';
import { PLAYLIST_ROWS } from './playlistTracks';

export interface Track {
  /** The Spotify track id: unique across the whole app. */
  id: string;
  title: string;
  artist: string;
  album?: string;
  /** Usman's note on when he plays it. */
  vibe?: string;
  /** Full track length in seconds. */
  seconds: number;
}

export type CollectionId = 'on-repeat' | 'playlist-1' | 'playlist-2';

export interface Collection {
  id: CollectionId;
  name: string;
  description: string;
  owner: string;
  /** Open this collection in the real Spotify. */
  url: string;
  /** A local image, or a Spotify playlist whose cover is looked up at runtime. */
  cover: { src: string } | { playlistId: string };
  /** "r, g, b" used for the header wash until the real cover has been sampled. */
  tint: string;
  /** Rich rows with art, album and vibe, or the compact title / artist list. */
  layout: 'list' | 'compact';
  tracks: Track[];
}

/** Track lengths for the favourites, which the data file does not carry. Read from Spotify's own pages. */
const FAVORITE_SECONDS: Record<string, number> = {
  loser: 223,
  'happier-than-ever': 299,
  salvatore: 281,
};

const favorites: Track[] = favoriteTracks.map((t) => ({
  id: t.spotifyId,
  title: t.title,
  artist: t.artist,
  album: t.album,
  vibe: t.vibe,
  seconds: FAVORITE_SECONDS[t.id] ?? 210,
}));

const FALLBACK_TINTS = ['83, 83, 83', '72, 56, 96', '32, 88, 104'];

export const COLLECTIONS: Collection[] = [
  {
    id: 'on-repeat',
    name: `${profile.shortName}’s On Repeat`,
    description:
      'Music changes depending on what I’m building or auditing — from Tame Impala & Billie Eilish to Lana Del Rey, Bayaan, and Havi.',
    owner: profile.name,
    url: spotifyProfileUrl,
    cover: { src: profile.avatar },
    tint: FALLBACK_TINTS[0],
    layout: 'list',
    tracks: favorites,
  },
  ...favoritePlaylists.map(
    (pl, i): Collection => ({
      id: pl.id as CollectionId,
      name: pl.name,
      description: pl.subtitle,
      owner: profile.name,
      url: pl.url,
      cover: { playlistId: pl.embedId },
      tint: FALLBACK_TINTS[(i + 1) % FALLBACK_TINTS.length],
      layout: 'compact',
      tracks: (PLAYLIST_ROWS[pl.id] ?? []).map(([id, title, artist, seconds]) => ({ id, title, artist, seconds })),
    }),
  ),
];

export const collectionById = (id: CollectionId) => COLLECTIONS.find((c) => c.id === id)!;

export interface Artist {
  name: string;
  genre: string;
  url: string;
}

export const ARTISTS: Artist[] = favoriteArtists.map((a) => ({
  ...a,
  url: `https://open.spotify.com/search/${encodeURIComponent(a.name)}/artists`,
}));

/** Every track the app knows, each once, favourites first. */
export const ALL_TRACKS: Track[] = (() => {
  const seen = new Set<string>();
  return COLLECTIONS.flatMap((c) => c.tracks).filter((t) => (seen.has(t.id) ? false : (seen.add(t.id), true)));
})();

export const tracksByArtist = (name: string) =>
  ALL_TRACKS.filter((t) => t.artist.toLowerCase().split(/,\s*/).includes(name.toLowerCase()));

export const trackUrl = (id: string) => `https://open.spotify.com/track/${id}`;

export function formatClock(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/** "3 songs, 13 min 23 sec" or "100 songs, about 6 hr". */
export function formatTotal(tracks: Track[]): string {
  const total = tracks.reduce((sum, t) => sum + t.seconds, 0);
  const songs = `${tracks.length} song${tracks.length === 1 ? '' : 's'}`;
  if (total >= 3600) {
    const hours = Math.floor(total / 3600);
    const minutes = Math.round((total % 3600) / 60);
    return `${songs}, about ${hours} hr${minutes ? ` ${minutes} min` : ''}`;
  }
  return `${songs}, ${Math.floor(total / 60)} min ${total % 60} sec`;
}

/** A stable hue for things with no artwork (artists). */
export function hueOf(text: string): number {
  let hash = 0;
  for (const ch of text) hash = (hash * 31 + ch.charCodeAt(0)) % 360;
  return hash;
}
