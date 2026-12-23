import React from 'react';
import { Music } from 'lucide-react';
import { useArtwork, useTint } from './artwork';
import { Artist, Collection, Track, hueOf } from './catalog';

/** The image behind a collection: a local file, or the playlist's real cover once Spotify answers. */
export function useCollectionArt(collection: Collection): string | undefined {
  const remote = useArtwork('playlist', 'playlistId' in collection.cover ? collection.cover.playlistId : undefined);
  return 'src' in collection.cover ? collection.cover.src : remote;
}

/** The "r, g, b" wash for a collection's header, sampled from its cover. */
export function useCollectionTint(collection: Collection): string {
  return useTint(useCollectionArt(collection), collection.tint);
}

const Placeholder: React.FC = () => (
  <span className="sp-cover-empty">
    <Music size="42%" strokeWidth={1.5} />
  </span>
);

export const CollectionCover: React.FC<{ collection: Collection; className?: string }> = ({ collection, className = '' }) => {
  const art = useCollectionArt(collection);
  return (
    <span className={`sp-cover ${className}`}>{art ? <img src={art} alt="" draggable={false} /> : <Placeholder />}</span>
  );
};

export const TrackCover: React.FC<{ track: Track | null; className?: string }> = ({ track, className = '' }) => {
  const art = useArtwork('track', track?.id);
  return (
    <span className={`sp-cover ${className}`}>{art ? <img src={art} alt="" draggable={false} /> : <Placeholder />}</span>
  );
};

/** Artists have no artwork in the data, so they get their initials on a quiet tone of their own. */
export const ArtistAvatar: React.FC<{ artist: Artist; className?: string }> = ({ artist, className = '' }) => (
  <span
    className={`sp-cover is-round sp-artist-avatar ${className}`}
    style={{ '--sp-hue': hueOf(artist.name) } as React.CSSProperties}
    aria-hidden="true"
  >
    {artist.name
      .split(' ')
      .map((w) => w[0])
      .slice(0, 2)
      .join('')}
  </span>
);
