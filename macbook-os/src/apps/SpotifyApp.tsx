import '../styles/apps/spotify.css';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Pin, Search, X } from 'lucide-react';
import { Menu, MenuEntry } from '../components/ui/Menu';
import { spotifyProfileUrl } from '../data/music';
import { profile } from '../data/portfolio';
import { nowPlaying, nowPlayingControls } from '../os/nowPlaying';
import { os, useActiveAppId } from '../os/store';
import { ArtistAvatar, CollectionCover } from './spotify/Cover';
import { NowPlaying } from './spotify/NowPlaying';
import { PlayerBar } from './spotify/PlayerBar';
import { useArtwork } from './spotify/artwork';
import { ARTISTS, COLLECTIONS, collectionById } from './spotify/catalog';
import { Equaliser, HomeGlyph, LibraryGlyph } from './spotify/icons';
import { player } from './spotify/player';
import { ArtistView, CollectionView, HomeView, Route, SearchView } from './spotify/views';

type LibraryFilter = 'all' | 'playlists' | 'artists';

const sameRoute = (a: Route, b: Route) => JSON.stringify(a) === JSON.stringify(b);

/** Keep Control Center and the window title in step with the player, and hand over the transport. */
function useSystemNowPlaying() {
  const track = player.use((s) => s.queue[s.index] ?? null);
  const isPlaying = player.use((s) => s.isPlaying);
  const artwork = useArtwork('track', track?.id);

  useEffect(() => {
    nowPlaying.set({
      track: track ? { title: track.title, artist: track.artist, artwork, tint: 'linear-gradient(135deg, #1ed760, #0b3d1f)' } : null,
      isPlaying,
    });
    os.setWindowTitle('spotify', track && isPlaying ? `${track.title} · ${track.artist}` : 'Spotify');
  }, [track, isPlaying, artwork]);

  useEffect(() => {
    nowPlayingControls.toggle = player.toggle;
    nowPlayingControls.next = player.next;
    nowPlayingControls.previous = player.previous;
    return () => {
      // Quitting Spotify stops the music and takes it out of Control Center.
      nowPlayingControls.toggle = nowPlayingControls.next = nowPlayingControls.previous = undefined;
      player.reset();
      nowPlaying.set({ track: null, isPlaying: false });
      os.setWindowTitle('spotify', 'Spotify');
    };
  }, []);
}

export const SpotifyApp: React.FC = () => {
  const isFrontmost = useActiveAppId() === 'spotify';
  const [history, setHistory] = useState<{ stack: Route[]; index: number }>({ stack: [{ view: 'home' }], index: 0 });
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<LibraryFilter>('all');
  const [railCollapsed, setRailCollapsed] = useState(false);
  const [nowOpen, setNowOpen] = useState(false);
  const [menu, setMenu] = useState<{ x: number; y: number; items: MenuEntry[] } | null>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  const route = history.stack[history.index];
  const contextId = player.use((s) => s.contextId);
  const isPlaying = player.use((s) => s.isPlaying);
  const needsGesture = player.use((s) => s.needsGesture);

  useSystemNowPlaying();

  const go = useCallback((next: Route) => {
    setHistory((h) => {
      if (sameRoute(h.stack[h.index], next)) return h;
      const stack = [...h.stack.slice(0, h.index + 1), next];
      return { stack, index: stack.length - 1 };
    });
  }, []);

  const step = (dir: 1 | -1) =>
    setHistory((h) => (h.stack[h.index + dir] ? { ...h, index: h.index + dir } : h));

  // The browser wants a click inside Spotify's player: bring it into view.
  useEffect(() => {
    if (needsGesture) setNowOpen(true);
  }, [needsGesture]);

  // Space plays and pauses, as in the real client.
  useEffect(() => {
    if (!isFrontmost) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== ' ' || e.metaKey || e.ctrlKey || e.altKey) return;
      const state = os.get();
      if (state.overlay || state.panel || state.power !== 'desktop') return;
      // A text field types the space and a real button is pressed by it; anywhere else it is the transport.
      if ((e.target as HTMLElement).closest?.('input, textarea, select, button, [contenteditable="true"]')) return;
      e.preventDefault();
      player.toggle();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isFrontmost]);

  const onSearch = (value: string) => {
    setQuery(value);
    if (route.view !== 'search') go({ view: 'search' });
  };

  const openContext = () => {
    if (contextId) go({ view: 'collection', id: contextId });
  };

  const profileMenu: MenuEntry[] = [
    { type: 'header', label: profile.name },
    { label: 'Profile', onSelect: () => window.open(spotifyProfileUrl, '_blank', 'noopener,noreferrer') },
    { label: 'Follow on Spotify', onSelect: () => window.open(spotifyProfileUrl, '_blank', 'noopener,noreferrer') },
    { type: 'separator' },
    { label: 'Quit Spotify', shortcut: '⌘Q', onSelect: () => os.closeWindow('spotify') },
  ];

  const showPlaylists = filter !== 'artists';
  const showArtists = filter !== 'playlists';

  return (
    <div className={`sp ${nowOpen ? 'has-now' : ''} ${railCollapsed ? 'is-rail-collapsed' : ''}`}>
      {/* Global nav: the window's drag area. */}
      <header className="sp-top" data-window-drag>
        <div className="sp-top-nav">
          <button type="button" className="sp-nav-btn" aria-label="Go back" disabled={history.index === 0} onClick={() => step(-1)}>
            <ChevronLeft size={22} strokeWidth={2} />
          </button>
          <button
            type="button"
            className="sp-nav-btn"
            aria-label="Go forward"
            disabled={history.index >= history.stack.length - 1}
            onClick={() => step(1)}
          >
            <ChevronRight size={22} strokeWidth={2} />
          </button>
        </div>

        <div className="sp-top-center">
          <button
            type="button"
            className={`sp-home-btn ${route.view === 'home' ? 'is-active' : ''}`}
            aria-label="Home"
            onClick={() => go({ view: 'home' })}
          >
            <HomeGlyph filled={route.view === 'home'} />
          </button>
          <label className="sp-search">
            <Search size={22} strokeWidth={2} />
            <input
              ref={searchRef}
              value={query}
              onChange={(e) => onSearch(e.target.value)}
              onFocus={() => route.view !== 'search' && query && go({ view: 'search' })}
              onKeyDown={(e) => {
                if (e.key === 'Escape') {
                  setQuery('');
                  e.currentTarget.blur();
                }
              }}
              placeholder="What do you want to play?"
              aria-label="What do you want to play?"
              spellCheck={false}
            />
            {query ? (
              <button
                type="button"
                className="sp-search-clear"
                aria-label="Clear search field"
                onClick={() => {
                  setQuery('');
                  searchRef.current?.focus();
                }}
              >
                <X size={20} strokeWidth={2} />
              </button>
            ) : null}
          </label>
        </div>

        <div className="sp-top-user">
          <button
            type="button"
            className="sp-avatar-btn"
            aria-label={profile.name}
            onClick={(e) => {
              const rect = e.currentTarget.getBoundingClientRect();
              setMenu({ x: rect.right - 200, y: rect.bottom + 6, items: profileMenu });
            }}
          >
            <img src={profile.avatar} alt="" draggable={false} />
          </button>
        </div>
      </header>

      <div className="sp-body">
        <nav className="sp-rail" aria-label="Your Library">
          <div className="sp-rail-head" data-window-drag>
            <button
              type="button"
              className="sp-rail-title"
              aria-label={railCollapsed ? 'Expand Your Library' : 'Collapse Your Library'}
              aria-expanded={!railCollapsed}
              onClick={() => setRailCollapsed((v) => !v)}
            >
              <LibraryGlyph />
              <span>Your Library</span>
            </button>
          </div>
          <div className="sp-chips sp-rail-chips" role="tablist" aria-label="Library filter">
            {(['playlists', 'artists'] as const).map((id) => (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={filter === id}
                className={`sp-chip ${filter === id ? 'is-active' : ''}`}
                onClick={() => setFilter((f) => (f === id ? 'all' : id))}
              >
                {id === 'playlists' ? 'Playlists' : 'Artists'}
              </button>
            ))}
          </div>

          <div className="sp-rail-list">
            {showPlaylists &&
              COLLECTIONS.map((c, i) => {
                const isOpen = route.view === 'collection' && route.id === c.id;
                const isSource = contextId === c.id;
                return (
                  <button
                    key={c.id}
                    type="button"
                    className={`sp-lib ${isOpen ? 'is-open' : ''} ${isSource ? 'is-source' : ''}`}
                    aria-current={isOpen ? 'page' : undefined}
                    onClick={() => go({ view: 'collection', id: c.id })}
                    onDoubleClick={() => player.toggleCollection(c.id)}
                  >
                    <CollectionCover collection={c} />
                    <span className="sp-lib-text">
                      <strong>{c.name}</strong>
                      <span>
                        {i === 0 ? <Pin size={12} strokeWidth={2.4} className="sp-pin" /> : null}
                        Playlist • {c.tracks.length} songs
                      </span>
                    </span>
                    {isSource ? <Equaliser paused={!isPlaying} /> : null}
                  </button>
                );
              })}
            {showArtists &&
              ARTISTS.map((a) => {
                const isOpen = route.view === 'artist' && route.name === a.name;
                return (
                  <button
                    key={a.name}
                    type="button"
                    className={`sp-lib ${isOpen ? 'is-open' : ''}`}
                    aria-current={isOpen ? 'page' : undefined}
                    onClick={() => go({ view: 'artist', name: a.name })}
                  >
                    <ArtistAvatar artist={a} />
                    <span className="sp-lib-text">
                      <strong>{a.name}</strong>
                      <span>Artist</span>
                    </span>
                  </button>
                );
              })}
          </div>
        </nav>

        <main className="sp-main">
          {route.view === 'home' ? (
            <HomeView go={go} />
          ) : route.view === 'collection' ? (
            <CollectionView key={route.id} collection={collectionById(route.id)} />
          ) : route.view === 'artist' ? (
            <ArtistView key={route.name} artist={ARTISTS.find((a) => a.name === route.name) ?? ARTISTS[0]} />
          ) : (
            <SearchView query={query} go={go} />
          )}
        </main>

        <NowPlaying open={nowOpen} onClose={() => setNowOpen(false)} onOpenArtist={(name) => go({ view: 'artist', name })} />
      </div>

      <PlayerBar nowOpen={nowOpen} onToggleNow={() => setNowOpen((v) => !v)} onOpenContext={openContext} />

      {menu ? <Menu x={menu.x} y={menu.y} items={menu.items} onClose={() => setMenu(null)} minWidth={200} /> : null}
    </div>
  );
};
