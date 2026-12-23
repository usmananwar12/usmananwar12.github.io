import React, { useMemo, useRef, useState } from 'react';
import { ArrowUpRight, Ellipsis, List, Shuffle } from 'lucide-react';
import { Menu, MenuEntry } from '../../components/ui/Menu';
import { spotifyProfileUrl } from '../../data/music';
import { profile } from '../../data/portfolio';
import { animate, DURATION, EASE } from '../../os/motion';
import { ArtistAvatar, CollectionCover, TrackCover, useCollectionTint } from './Cover';
import { useArtwork, useTint } from './artwork';
import { ALL_TRACKS, ARTISTS, Artist, COLLECTIONS, Collection, CollectionId, Track, formatTotal, hueOf, tracksByArtist } from './catalog';
import { PauseGlyph, PlayGlyph, SavedGlyph } from './icons';
import { player } from './player';
import { TrackTable } from './TrackTable';

export type Route =
  | { view: 'home' }
  | { view: 'collection'; id: CollectionId }
  | { view: 'artist'; name: string }
  | { view: 'search' };

type Go = (route: Route) => void;

/** The round green button. `floating` is the small one that rises over a card on hover. */
const GreenPlay: React.FC<{ playing: boolean; label: string; onClick: () => void; className?: string }> = ({
  playing,
  label,
  onClick,
  className = '',
}) => (
  <button
    type="button"
    className={`sp-green ${className}`}
    aria-label={label}
    onClick={(e) => {
      e.stopPropagation();
      onClick();
    }}
  >
    {playing ? <PauseGlyph size={20} /> : <PlayGlyph size={20} />}
  </button>
);

function useIsPlayingCollection(id: CollectionId) {
  const contextId = player.use((s) => s.contextId);
  const isPlaying = player.use((s) => s.isPlaying);
  return contextId === id && isPlaying;
}

// ── Home ───────────────────────────────────────────────────────────────────

const ShortcutTile: React.FC<{ collection: Collection; onOpen: () => void; onHover: (tint: string) => void }> = ({
  collection,
  onOpen,
  onHover,
}) => {
  const playing = useIsPlayingCollection(collection.id);
  const tint = useCollectionTint(collection);
  return (
    <div
      className="sp-shortcut"
      role="button"
      tabIndex={0}
      onClick={onOpen}
      onPointerEnter={() => onHover(tint)}
      onKeyDown={(e) => e.key === 'Enter' && onOpen()}
    >
      <CollectionCover collection={collection} />
      <strong>{collection.name}</strong>
      <GreenPlay
        playing={playing}
        label={`${playing ? 'Pause' : 'Play'} ${collection.name}`}
        className="is-small"
        onClick={() => player.toggleCollection(collection.id)}
      />
    </div>
  );
};

const Card: React.FC<{
  art: React.ReactNode;
  title: string;
  subtitle: string;
  onOpen: () => void;
  play?: { playing: boolean; onClick: () => void };
}> = ({ art, title, subtitle, onOpen, play }) => (
  <div className="sp-card" role="button" tabIndex={0} onClick={onOpen} onKeyDown={(e) => e.key === 'Enter' && onOpen()}>
    <div className="sp-card-art">
      {art}
      {play ? (
        <GreenPlay playing={play.playing} label={`${play.playing ? 'Pause' : 'Play'} ${title}`} className="is-floating" onClick={play.onClick} />
      ) : null}
    </div>
    <strong>{title}</strong>
    <span>{subtitle}</span>
  </div>
);

const CollectionCard: React.FC<{ collection: Collection; go: Go }> = ({ collection, go }) => {
  const playing = useIsPlayingCollection(collection.id);
  return (
    <Card
      art={<CollectionCover collection={collection} />}
      title={collection.name}
      subtitle={collection.id === 'on-repeat' ? `By ${collection.owner}` : collection.description}
      onOpen={() => go({ view: 'collection', id: collection.id })}
      play={{ playing, onClick: () => player.toggleCollection(collection.id) }}
    />
  );
};

const TrackCard: React.FC<{ track: Track; index: number }> = ({ track, index }) => {
  const currentId = player.use((s) => s.queue[s.index]?.id);
  const isPlaying = player.use((s) => s.isPlaying);
  const favourites = COLLECTIONS[0];
  const toggle = () =>
    currentId === track.id ? player.toggle() : player.play(favourites.tracks, index, { id: favourites.id, name: favourites.name });
  return (
    <Card
      art={<TrackCover track={track} />}
      title={track.title}
      subtitle={`${track.artist} · ${track.vibe ?? track.album ?? ''}`}
      onOpen={toggle}
      play={{ playing: currentId === track.id && isPlaying, onClick: toggle }}
    />
  );
};

export const HomeView: React.FC<{ go: Go }> = ({ go }) => {
  const washRef = useRef<HTMLDivElement>(null);
  const baseTint = useCollectionTint(COLLECTIONS[0]);
  const shown = useRef(baseTint);

  /** The top of Home takes the colour of whichever shortcut the pointer is over. */
  const wash = (tint: string) => {
    const el = washRef.current;
    if (!el || shown.current === tint) return;
    shown.current = tint;
    el.style.setProperty('--sp-tint', tint);
    void animate(el, [{ opacity: 0.45 }, { opacity: 1 }], { duration: DURATION.base, easing: EASE.standard });
  };

  return (
    <div className="sp-scroll sp-home">
      <div ref={washRef} className="sp-wash is-home" style={{ '--sp-tint': baseTint } as React.CSSProperties} />
      <div className="sp-home-body">
        <div className="sp-chips" role="tablist" aria-label="Filter">
          <span className="sp-chip is-active" role="tab" aria-selected>
            All
          </span>
          <a className="sp-chip" href={spotifyProfileUrl} target="_blank" rel="noopener noreferrer">
            Follow on Spotify
            <ArrowUpRight size={13} strokeWidth={2.2} />
          </a>
        </div>

        <div className="sp-shortcuts" onPointerLeave={() => wash(baseTint)}>
          {COLLECTIONS.map((c) => (
            <ShortcutTile key={c.id} collection={c} onOpen={() => go({ view: 'collection', id: c.id })} onHover={wash} />
          ))}
        </div>

        <section className="sp-shelf">
          <header>
            <h2>Favorite Tracks</h2>
            <button type="button" className="sp-link" onClick={() => go({ view: 'collection', id: 'on-repeat' })}>
              Show all
            </button>
          </header>
          <div className="sp-shelf-row">
            {COLLECTIONS[0].tracks.map((t, i) => (
              <TrackCard key={t.id} track={t} index={i} />
            ))}
          </div>
        </section>

        <section className="sp-shelf">
          <header>
            <h2>Playlists I Love</h2>
          </header>
          <div className="sp-shelf-row">
            {COLLECTIONS.map((c) => (
              <CollectionCard key={c.id} collection={c} go={go} />
            ))}
          </div>
        </section>

        <section className="sp-shelf">
          <header>
            <h2>Artists in Rotation</h2>
          </header>
          <div className="sp-shelf-row">
            {ARTISTS.map((a) => (
              <Card
                key={a.name}
                art={<ArtistAvatar artist={a} />}
                title={a.name}
                subtitle={a.genre}
                onOpen={() => go({ view: 'artist', name: a.name })}
              />
            ))}
          </div>
        </section>
      </div>
    </div>
  );
};

// ── Playlist ───────────────────────────────────────────────────────────────

/** The header block every "page" shares: art, type, a very large title, a line of meta. */
const Hero: React.FC<{
  tint: string;
  art: React.ReactNode;
  kind: string;
  title: string;
  description?: string;
  meta: React.ReactNode;
}> = ({ tint, art, kind, title, description, meta }) => (
  <header className="sp-hero" style={{ '--sp-tint': tint } as React.CSSProperties}>
    <div className="sp-hero-art">{art}</div>
    <div className="sp-hero-text">
      <span className="sp-hero-kind">{kind}</span>
      <h1 className={title.length > 18 ? 'is-long' : ''}>{title}</h1>
      {description ? <p>{description}</p> : null}
      <div className="sp-hero-meta">{meta}</div>
    </div>
  </header>
);

export const CollectionView: React.FC<{ collection: Collection }> = ({ collection }) => {
  const tint = useCollectionTint(collection);
  const playing = useIsPlayingCollection(collection.id);
  const shuffle = player.use((s) => s.shuffle);
  const [layout, setLayout] = useState(collection.layout);
  const [menu, setMenu] = useState<{ x: number; y: number; items: MenuEntry[] } | null>(null);

  const openMenu = (e: React.MouseEvent, items: MenuEntry[]) => {
    const rect = e.currentTarget.getBoundingClientRect();
    setMenu({ x: rect.left, y: rect.bottom + 6, items });
  };

  return (
    <div className="sp-scroll">
      <Hero
        tint={tint}
        art={<CollectionCover collection={collection} />}
        kind="Public Playlist"
        title={collection.name}
        description={collection.description}
        meta={
          <>
            <img className="sp-hero-avatar" src={profile.avatar} alt="" draggable={false} />
            <a href={spotifyProfileUrl} target="_blank" rel="noopener noreferrer">
              {collection.owner}
            </a>
            <span>{formatTotal(collection.tracks)}</span>
          </>
        }
      />
      <div className="sp-page" style={{ '--sp-tint': tint } as React.CSSProperties}>
        <div className="sp-actions">
          <GreenPlay
            playing={playing}
            label={`${playing ? 'Pause' : 'Play'} ${collection.name}`}
            onClick={() => player.toggleCollection(collection.id)}
          />
          <button
            type="button"
            className={`sp-ctl is-large ${shuffle ? 'is-on' : ''}`}
            aria-label={shuffle ? 'Disable shuffle' : 'Enable shuffle'}
            aria-pressed={shuffle}
            onClick={player.toggleShuffle}
          >
            <Shuffle size={28} strokeWidth={2} />
          </button>
          <span className="sp-saved is-large" role="img" aria-label="In Usman's library">
            <SavedGlyph size={30} />
          </span>
          <button
            type="button"
            className="sp-ctl is-large"
            aria-label={`More options for ${collection.name}`}
            onClick={(e) =>
              openMenu(e, [
                { label: 'Open in Spotify', onSelect: () => window.open(collection.url, '_blank', 'noopener,noreferrer') },
                { label: 'Copy Link to Playlist', onSelect: () => void navigator.clipboard?.writeText(collection.url).catch(() => undefined) },
              ])
            }
          >
            <Ellipsis size={28} strokeWidth={2} />
          </button>
          <a className="sp-pill-btn is-outline" href={collection.url} target="_blank" rel="noopener noreferrer">
            Open in Spotify
            <ArrowUpRight size={14} strokeWidth={2.2} />
          </a>
          <button
            type="button"
            className="sp-view-switch"
            onClick={(e) =>
              openMenu(e, [
                { type: 'header', label: 'View as' },
                { label: 'Compact', checked: layout === 'compact', onSelect: () => setLayout('compact') },
                { label: 'List', checked: layout === 'list', onSelect: () => setLayout('list') },
              ])
            }
          >
            <span>{layout === 'list' ? 'List' : 'Compact'}</span>
            <List size={16} strokeWidth={2} />
          </button>
        </div>
        <TrackTable tracks={collection.tracks} layout={layout} context={{ id: collection.id, name: collection.name }} />
        {collection.tracks.length >= 100 ? (
          <p className="sp-footnote">
            Showing the first {collection.tracks.length} tracks of this playlist.{' '}
            <a href={collection.url} target="_blank" rel="noopener noreferrer">
              See it all on Spotify
            </a>
          </p>
        ) : null}
      </div>
      {menu ? <Menu x={menu.x} y={menu.y} items={menu.items} onClose={() => setMenu(null)} /> : null}
    </div>
  );
};

// ── Artist ─────────────────────────────────────────────────────────────────

export const ArtistView: React.FC<{ artist: Artist }> = ({ artist }) => {
  const tracks = useMemo(() => tracksByArtist(artist.name), [artist.name]);
  const art = useArtwork('track', tracks[0]?.id);
  const tint = useTint(art, `${90 + (hueOf(artist.name) % 40)}, 72, 96`);
  const currentId = player.use((s) => s.queue[s.index]?.id);
  const isPlaying = player.use((s) => s.isPlaying);
  const playing = isPlaying && tracks.some((t) => t.id === currentId);
  const context = { id: null, name: artist.name };

  return (
    <div className="sp-scroll">
      <Hero
        tint={tint}
        art={<ArtistAvatar artist={artist} />}
        kind="Artist"
        title={artist.name}
        meta={<span>{artist.genre}</span>}
      />
      <div className="sp-page" style={{ '--sp-tint': tint } as React.CSSProperties}>
        <div className="sp-actions">
          {tracks.length > 0 ? (
            <GreenPlay
              playing={playing}
              label={`${playing ? 'Pause' : 'Play'} ${artist.name}`}
              onClick={() => (tracks.some((t) => t.id === currentId) ? player.toggle() : player.play(tracks, 0, context))}
            />
          ) : null}
          <a className="sp-pill-btn is-outline" href={artist.url} target="_blank" rel="noopener noreferrer">
            Find on Spotify
            <ArrowUpRight size={14} strokeWidth={2.2} />
          </a>
        </div>
        <h2 className="sp-section-title">In Usman’s rotation</h2>
        <TrackTable
          tracks={tracks}
          layout="compact"
          context={context}
          empty={`${artist.name} is in the rotation, but none of the listed playlists carries a track yet.`}
        />
      </div>
    </div>
  );
};

// ── Search ─────────────────────────────────────────────────────────────────

export const SearchView: React.FC<{ query: string; go: Go }> = ({ query, go }) => {
  const q = query.trim().toLowerCase();
  const tracks = useMemo(
    () => (q ? ALL_TRACKS.filter((t) => `${t.title} ${t.artist} ${t.album ?? ''}`.toLowerCase().includes(q)).slice(0, 50) : []),
    [q],
  );
  const collections = COLLECTIONS.filter((c) => q && c.name.toLowerCase().includes(q));
  const artists = ARTISTS.filter((a) => q && a.name.toLowerCase().includes(q));

  if (!q) {
    return (
      <div className="sp-scroll">
        <div className="sp-page is-plain">
          <h2 className="sp-section-title">Browse all</h2>
          <div className="sp-shelf-row">
            {COLLECTIONS.map((c) => (
              <CollectionCard key={c.id} collection={c} go={go} />
            ))}
          </div>
        </div>
      </div>
    );
  }

  const nothing = tracks.length + collections.length + artists.length === 0;
  return (
    <div className="sp-scroll">
      <div className="sp-page is-plain">
        {nothing ? (
          <div className="sp-no-results">
            <strong>No results found for “{query.trim()}”</strong>
            <span>Please make sure your words are spelled correctly, or use fewer or different keywords.</span>
          </div>
        ) : null}
        {collections.length + artists.length > 0 ? (
          <>
            <h2 className="sp-section-title">Playlists and artists</h2>
            <div className="sp-shelf-row">
              {collections.map((c) => (
                <CollectionCard key={c.id} collection={c} go={go} />
              ))}
              {artists.map((a) => (
                <Card
                  key={a.name}
                  art={<ArtistAvatar artist={a} />}
                  title={a.name}
                  subtitle="Artist"
                  onOpen={() => go({ view: 'artist', name: a.name })}
                />
              ))}
            </div>
          </>
        ) : null}
        {tracks.length > 0 ? (
          <>
            <h2 className="sp-section-title">Songs</h2>
            <TrackTable tracks={tracks} layout="compact" context={{ id: null, name: 'Search' }} />
          </>
        ) : null}
      </div>
    </div>
  );
};
