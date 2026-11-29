export interface FavoriteTrack {
  id: string;
  title: string;
  artist: string;
  album: string;
  vibe: string;
  spotifyId: string;
}

export interface SpotifyPlaylist {
  id: string;
  name: string;
  subtitle: string;
  url: string;
  embedId: string;
}

export const spotifyProfileUrl =
  'https://open.spotify.com/user/roe2e07z6342yj0qats47bg6k?si=c64b0a9e122a4db8';

export const favoriteArtists = [
  { name: 'Tame Impala', genre: 'Psychedelic Pop / Synth' },
  { name: 'Billie Eilish', genre: 'Alt-Pop / Dark Indie' },
  { name: 'Lana Del Rey', genre: 'Dream Pop / Baroque' },
  { name: 'Bayaan', genre: 'Pakistani Indie Rock' },
  { name: 'Havi', genre: 'Alt-Pop / Urdu Indie' },
];

export const favoriteTracks: FavoriteTrack[] = [
  {
    id: 'loser',
    title: 'Loser',
    artist: 'Tame Impala',
    album: 'Deadbeat',
    vibe: 'Late-night coding',
    spotifyId: '7bxaFZ1O3cHkgLKMsdC3xR',
  },
  {
    id: 'happier-than-ever',
    title: 'Happier Than Ever',
    artist: 'Billie Eilish',
    album: 'Happier Than Ever',
    vibe: 'Deep focus build',
    spotifyId: '4RVwu0g32PAqgUiJoXsdF8',
  },
  {
    id: 'salvatore',
    title: 'Salvatore',
    artist: 'Lana Del Rey',
    album: 'Honeymoon',
    vibe: 'Midnight audit session',
    spotifyId: '21qg0IBZf8R12qHd9A3AA4',
  },
];

export const favoritePlaylists: SpotifyPlaylist[] = [
  {
    id: 'playlist-1',
    name: "Usman's Playlist I",
    subtitle: 'Curated rotation · Play preview or open in Spotify',
    url: 'https://open.spotify.com/playlist/3Vlb1ly6iq4G0q6KJW2YqM?si=J0ehO88qS06FvsiIPDvCrA',
    embedId: '3Vlb1ly6iq4G0q6KJW2YqM',
  },
  {
    id: 'playlist-2',
    name: "Usman's Playlist II",
    subtitle: 'Late-night & coding tracks · Open in Spotify',
    url: 'https://open.spotify.com/playlist/4dMsF765nK1SG542Nb12f6?si=oQKKQMXCSSCqtLHKUZPHCg',
    embedId: '4dMsF765nK1SG542Nb12f6',
  },
];
