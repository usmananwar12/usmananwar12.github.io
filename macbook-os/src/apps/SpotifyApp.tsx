import React, { useState } from 'react';
import { Disc3, ExternalLink, Home, Library, ListMusic, Play } from 'lucide-react';
import {
  favoriteArtists,
  favoritePlaylists,
  favoriteTracks,
  spotifyProfileUrl,
} from '../data/music';
import { profile } from '../data/portfolio';

type SpotifyView = 'on-repeat' | 'playlist-1' | 'playlist-2';

const SpotifyGlyph: React.FC<{ size?: number }> = ({ size = 22 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <circle cx="12" cy="12" r="12" fill="#1DB954" />
    <path
      d="M17.3 10.6C14.1 8.7 8.8 8.5 5.8 9.4C5.3 9.6 4.8 9.3 4.6 8.8C4.5 8.3 4.8 7.8 5.3 7.6C8.8 6.5 14.6 6.8 18.3 9C18.7 9.3 18.9 9.8 18.6 10.3C18.3 10.7 17.8 10.9 17.3 10.6ZM17.1 13.4C16.9 13.8 16.4 13.9 16 13.7C13.3 12 9.2 11.6 6.1 12.5C5.7 12.6 5.2 12.4 5.1 12C5 11.6 5.2 11.1 5.6 11C9.2 9.9 13.8 10.4 16.9 12.3C17.2 12.5 17.4 13 17.1 13.4ZM15.9 16.1C15.7 16.4 15.3 16.5 15 16.3C12.6 14.9 9.6 14.5 6.1 15.3C5.8 15.4 5.4 15.2 5.4 14.8C5.3 14.5 5.5 14.1 5.9 14.1C9.8 13.2 13.1 13.6 15.8 15.2C16.1 15.4 16.1 15.8 15.9 16.1Z"
      fill="#000000"
    />
  </svg>
);

export const SpotifyApp: React.FC = () => {
  const [view, setView] = useState<SpotifyView>('on-repeat');
  const [activeTrackId, setActiveTrackId] = useState<string>(favoriteTracks[0].id);

  const activeTrack =
    favoriteTracks.find((t) => t.id === activeTrackId) ?? favoriteTracks[0];
  const activePlaylist = favoritePlaylists.find((p) => p.id === view);

  return (
    <div className="spotify-app">
      {/* Authentic Spotify Left Sidebar */}
      <aside className="sp-sidebar">
        <div className="sp-brand">
          <SpotifyGlyph size={24} />
          <span>Spotify</span>
        </div>

        <div className="sp-nav-card">
          <button
            type="button"
            className={`sp-nav-btn ${view === 'on-repeat' ? 'is-active' : ''}`}
            onClick={() => setView('on-repeat')}
          >
            <Home size={16} />
            <span>On Repeat</span>
          </button>
          <a
            href={spotifyProfileUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="sp-nav-btn"
          >
            <ExternalLink size={16} />
            <span>Usman&apos;s Profile</span>
          </a>
        </div>

        <div className="sp-library-card">
          <div className="sp-lib-head">
            <Library size={15} />
            <span>Your Library</span>
          </div>

          <div className="sp-lib-list">
            <button
              type="button"
              className={`sp-lib-item ${view === 'on-repeat' ? 'is-active' : ''}`}
              onClick={() => setView('on-repeat')}
            >
              <span className="sp-lib-thumb is-liked">
                <Disc3 size={16} />
              </span>
              <span className="sp-lib-text">
                <strong>Favorite Tracks</strong>
                <span>{favoriteTracks.length} songs · On repeat</span>
              </span>
            </button>

            {favoritePlaylists.map((pl) => (
              <button
                key={pl.id}
                type="button"
                className={`sp-lib-item ${view === pl.id ? 'is-active' : ''}`}
                onClick={() => setView(pl.id as SpotifyView)}
              >
                <span className="sp-lib-thumb">
                  <ListMusic size={16} />
                </span>
                <span className="sp-lib-text">
                  <strong>{pl.name}</strong>
                  <span>Playlist · Usman</span>
                </span>
              </button>
            ))}
          </div>

          <a
            href={spotifyProfileUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="sp-profile-pill"
          >
            <img src={profile.avatar} alt={profile.name} />
            <div>
              <strong>{profile.name}</strong>
              <span>Open Spotify ↗</span>
            </div>
          </a>
        </div>
      </aside>

      {/* Main Content Stage */}
      <div className="sp-main">
        {view === 'on-repeat' ? (
          <div className="sp-scroll">
            {/* Spotify Gradient Hero */}
            <header className="sp-hero">
              <img src={profile.avatar} alt={profile.name} className="sp-hero-cover" />
              <div className="sp-hero-meta">
                <span className="sp-hero-type">PUBLIC ROTATION · WHAT I CODE TO</span>
                <h1>Usman&apos;s On Repeat</h1>
                <p>
                  Music changes depending on what I&apos;m building or auditing — from Tame Impala
                  &amp; Billie Eilish to Lana Del Rey, Bayaan, and Havi.
                </p>
                <div className="sp-hero-actions">
                  <a
                    href={spotifyProfileUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="sp-green-btn"
                  >
                    <span>Follow on Spotify</span>
                    <ExternalLink size={13} />
                  </a>
                  <button
                    type="button"
                    className="sp-outline-btn"
                    onClick={() => setView('playlist-1')}
                  >
                    Open Playlists →
                  </button>
                </div>
              </div>
            </header>

            {/* Live Playable Spotify Track Embed (Inspired by screenshot) */}
            <section className="sp-section">
              <div className="sp-sec-head">
                <h2>Now Playing Preview</h2>
                <a
                  href={`https://open.spotify.com/track/${activeTrack.spotifyId}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="sp-ext-link"
                >
                  Open track on Spotify ↗
                </a>
              </div>

              <div className="sp-embed-shell">
                <iframe
                  key={activeTrack.spotifyId}
                  title={`${activeTrack.title} by ${activeTrack.artist} on Spotify`}
                  src={`https://open.spotify.com/embed/track/${activeTrack.spotifyId}?utm_source=generator&theme=0`}
                  width="100%"
                  height="152"
                  frameBorder="0"
                  allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"
                  loading="lazy"
                />
              </div>
            </section>

            {/* Favorite Tracks List */}
            <section className="sp-section">
              <div className="sp-sec-head">
                <h2>Favorite Tracks</h2>
                <span className="sp-sec-sub">Click any track to load it in the player above</span>
              </div>

              <div className="sp-tracklist">
                {favoriteTracks.map((track, idx) => {
                  const isCurrent = track.id === activeTrack.id;
                  return (
                    <button
                      key={track.id}
                      type="button"
                      className={`sp-track-row ${isCurrent ? 'is-playing' : ''}`}
                      onClick={() => setActiveTrackId(track.id)}
                    >
                      <span className="sp-track-num">
                        {isCurrent ? (
                          <span className="sp-eq" aria-label="Selected">
                            <i />
                            <i />
                            <i />
                          </span>
                        ) : (
                          <>
                            <span className="sp-num-text">{idx + 1}</span>
                            <Play size={12} className="sp-num-play" fill="currentColor" />
                          </>
                        )}
                      </span>
                      <span className="sp-track-info">
                        <strong>{track.title}</strong>
                        <span>{track.artist}</span>
                      </span>
                      <span className="sp-track-album">{track.album}</span>
                      <span className="sp-track-vibe">{track.vibe}</span>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Artists I Love */}
            <section className="sp-section">
              <div className="sp-sec-head">
                <h2>Artists in Rotation</h2>
              </div>
              <div className="sp-artists-row">
                {favoriteArtists.map((artist) => (
                  <div key={artist.name} className="sp-artist-pill">
                    <span className="sp-artist-dot" />
                    <div>
                      <strong>{artist.name}</strong>
                      <span>{artist.genre}</span>
                    </div>
                  </div>
                ))}
              </div>
            </section>

            {/* Playlists I Love */}
            <section className="sp-section">
              <div className="sp-sec-head">
                <h2>Playlists I Love</h2>
                <span className="sp-sec-sub">Click a playlist to play inside UsmanOS or open on Spotify</span>
              </div>
              <div className="sp-playlist-grid">
                {favoritePlaylists.map((pl) => (
                  <div key={pl.id} className="sp-pl-card">
                    <div className="sp-pl-card-top">
                      <span className="sp-pl-icon">
                        <SpotifyGlyph size={28} />
                      </span>
                      <div>
                        <strong>{pl.name}</strong>
                        <p>{pl.subtitle}</p>
                      </div>
                    </div>
                    <div className="sp-pl-card-actions">
                      <button
                        type="button"
                        className="sp-green-btn is-sm"
                        onClick={() => setView(pl.id as SpotifyView)}
                      >
                        <Play size={12} fill="currentColor" />
                        <span>Play Here</span>
                      </button>
                      <a
                        href={pl.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="sp-outline-btn is-sm"
                      >
                        <span>Open in Spotify</span>
                        <ExternalLink size={12} />
                      </a>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          </div>
        ) : (
          activePlaylist && (
            <div className="sp-scroll">
              <div className="sp-pl-view-head">
                <div>
                  <span className="sp-hero-type">USMAN&apos;S SPOTIFY PLAYLIST</span>
                  <h1>{activePlaylist.name}</h1>
                  <p>{activePlaylist.subtitle}</p>
                </div>
                <a
                  href={activePlaylist.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="sp-green-btn"
                >
                  <span>Open in Spotify</span>
                  <ExternalLink size={13} />
                </a>
              </div>

              <div className="sp-embed-shell is-tall">
                <iframe
                  key={activePlaylist.embedId}
                  title={activePlaylist.name}
                  src={`https://open.spotify.com/embed/playlist/${activePlaylist.embedId}?utm_source=generator&theme=0`}
                  width="100%"
                  height="400"
                  frameBorder="0"
                  allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"
                  loading="lazy"
                />
              </div>
            </div>
          )
        )}
      </div>
    </div>
  );
};
