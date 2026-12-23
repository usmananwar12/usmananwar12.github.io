import React from 'react';
import { ArrowUpRight, X } from 'lucide-react';
import { TrackCover } from './Cover';
import { ARTISTS, formatClock, trackUrl } from './catalog';
import { player } from './player';

interface NowPlayingProps {
  open: boolean;
  onClose: () => void;
  onOpenArtist: (name: string) => void;
}

/**
 * The Now Playing view on the right. It also hosts Spotify's own embedded
 * player, which is where the sound really comes from, so it stays mounted
 * (only hidden) while closed: closing the panel must not stop the music.
 */
export const NowPlaying: React.FC<NowPlayingProps> = ({ open, onClose, onOpenArtist }) => {
  const track = player.use((s) => s.queue[s.index] ?? null);
  const next = player.use((s) => s.queue[s.index + 1] ?? null);
  const contextName = player.use((s) => s.contextName);
  const engine = player.use((s) => s.engine);
  const live = player.use((s) => s.live);
  const needsGesture = player.use((s) => s.needsGesture);
  const artist = track ? ARTISTS.find((a) => track.artist.toLowerCase().includes(a.name.toLowerCase())) : undefined;

  return (
    <aside className={`sp-now ${open ? 'is-open' : ''}`} aria-label="Now playing view" aria-hidden={!open} inert={!open}>
      <header className="sp-now-head">
        <strong>{contextName || 'Now playing'}</strong>
        <button type="button" className="sp-ctl" aria-label="Close Now playing view" onClick={onClose}>
          <X size={16} strokeWidth={2} />
        </button>
      </header>

      {track ? (
        <div className="sp-now-scroll">
          <TrackCover track={track} className="sp-now-art" />
          <div className="sp-now-title">
            <strong>{track.title}</strong>
            <span>{track.artist}</span>
          </div>

          <section className="sp-now-card">
            <h3>Playing from Spotify</h3>
            <iframe
              ref={player.attach}
              className="sp-embed"
              title={`${track.title} by ${track.artist} on Spotify`}
              src={`https://open.spotify.com/embed/track/${track.id}?utm_source=generator&theme=0`}
              allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"
            />
            <p>
              {needsGesture
                ? 'Your browser needs a click before it plays sound: press play on the Spotify player above.'
                : engine === 'offline'
                  ? 'Spotify could not be reached, so this track is playing silently. Open it in Spotify to listen.'
                  : live
                    ? 'You are hearing Spotify’s 30-second preview. Open the track in Spotify for the whole song.'
                    : 'Sound comes from Spotify’s own player. Without a Spotify login it plays a 30-second preview.'}
            </p>
            <a className="sp-pill-btn" href={trackUrl(track.id)} target="_blank" rel="noopener noreferrer">
              Open track on Spotify
              <ArrowUpRight size={14} strokeWidth={2.2} />
            </a>
          </section>

          {artist ? (
            <section className="sp-now-card">
              <h3>About the artist</h3>
              <button type="button" className="sp-now-artist" onClick={() => onOpenArtist(artist.name)}>
                <strong>{artist.name}</strong>
                <span>{artist.genre}</span>
              </button>
            </section>
          ) : null}

          {next ? (
            <section className="sp-now-card">
              <h3>Next in queue</h3>
              <button type="button" className="sp-now-next" onClick={player.next}>
                <TrackCover track={next} />
                <span className="sp-now-next-text">
                  <strong>{next.title}</strong>
                  <span>{next.artist}</span>
                </span>
                <span className="sp-now-next-time">{formatClock(next.seconds)}</span>
              </button>
            </section>
          ) : null}
        </div>
      ) : (
        <p className="sp-empty">Play something and it will show up here.</p>
      )}
    </aside>
  );
};
