import React, { useEffect, useRef, useState } from 'react';
import { Clock3, Ellipsis } from 'lucide-react';
import { Menu, MenuEntry } from '../../components/ui/Menu';
import { TrackCover } from './Cover';
import { CollectionId, Track, formatClock, trackUrl } from './catalog';
import { Equaliser, PauseGlyph, PlayGlyph } from './icons';
import { player } from './player';

interface TrackTableProps {
  tracks: Track[];
  layout: 'list' | 'compact';
  context: { id: CollectionId | null; name: string };
  /** Shown when there is nothing to list (an empty search). */
  empty?: string;
}

/** Touch screens have no hover and no double-click: one tap plays. */
const tapPlays = () => window.matchMedia('(hover: none)').matches;

/**
 * Spotify's track list. One click selects a row, a double click (or the play
 * glyph that replaces the number on hover) plays it, and the playing row turns
 * green with the equaliser.
 */
export const TrackTable: React.FC<TrackTableProps> = ({ tracks, layout, context, empty }) => {
  const currentId = player.use((s) => s.queue[s.index]?.id);
  const isPlaying = player.use((s) => s.isPlaying);
  const [selected, setSelected] = useState<string | null>(null);
  const [menu, setMenu] = useState<{ x: number; y: number; items: MenuEntry[] } | null>(null);
  const sentinelRef = useRef<HTMLDivElement>(null);
  const headRef = useRef<HTMLDivElement>(null);

  // The column header is see-through over the page's colour wash and gains a surface once it sticks.
  useEffect(() => {
    const sentinel = sentinelRef.current;
    const root = sentinel?.closest('.sp-scroll');
    if (!sentinel || !root) return;
    const observer = new IntersectionObserver(
      ([entry]) => headRef.current?.classList.toggle('is-stuck', !entry.isIntersecting && entry.boundingClientRect.top < (entry.rootBounds?.top ?? 0) + 1),
      { root, threshold: 0 },
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [tracks.length === 0]);

  const play = (index: number) => {
    if (tracks[index].id === currentId) player.toggle();
    else player.play(tracks, index, context);
  };

  const rowMenu = (track: Track, index: number): MenuEntry[] => [
    { label: track.id === currentId && isPlaying ? 'Pause' : 'Play', onSelect: () => play(index) },
    { type: 'separator' },
    { label: 'Open in Spotify', onSelect: () => window.open(trackUrl(track.id), '_blank', 'noopener,noreferrer') },
    { label: 'Copy Song Link', onSelect: () => void navigator.clipboard?.writeText(trackUrl(track.id)).catch(() => undefined) },
  ];

  if (tracks.length === 0) return empty ? <p className="sp-empty">{empty}</p> : null;

  return (
    <div className={`sp-table is-${layout}`} role="grid" aria-rowcount={tracks.length + 1}>
      <div ref={sentinelRef} className="sp-table-sentinel" aria-hidden="true" />
      <div ref={headRef} className="sp-thead" role="row">
        <span role="columnheader" className="sp-col-index">
          #
        </span>
        <span role="columnheader">Title</span>
        {layout === 'list' ? (
          <>
            <span role="columnheader" className="sp-col-album">
              Album
            </span>
            <span role="columnheader" className="sp-col-vibe">
              Vibe
            </span>
          </>
        ) : (
          <span role="columnheader" className="sp-col-album">
            Artist
          </span>
        )}
        <span role="columnheader" className="sp-col-time" aria-label="Duration">
          <Clock3 size={16} strokeWidth={2} />
        </span>
      </div>

      {tracks.map((track, index) => {
        const isCurrent = track.id === currentId;
        return (
          <div
            key={track.id}
            role="row"
            aria-rowindex={index + 2}
            aria-selected={selected === track.id}
            tabIndex={0}
            className={`sp-row ${isCurrent ? 'is-current' : ''} ${selected === track.id ? 'is-selected' : ''}`}
            onClick={() => {
              setSelected(track.id);
              if (tapPlays()) play(index);
            }}
            onDoubleClick={() => play(index)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') play(index);
            }}
            onContextMenu={(e) => {
              e.preventDefault();
              setSelected(track.id);
              setMenu({ x: e.clientX, y: e.clientY, items: rowMenu(track, index) });
            }}
          >
            <span role="gridcell" className="sp-col-index">
              {isCurrent && isPlaying ? <Equaliser /> : <span className="sp-row-num">{index + 1}</span>}
              <button
                type="button"
                className="sp-row-play"
                tabIndex={-1}
                aria-label={isCurrent && isPlaying ? `Pause ${track.title}` : `Play ${track.title} by ${track.artist}`}
                onClick={(e) => {
                  e.stopPropagation();
                  setSelected(track.id);
                  play(index);
                }}
              >
                {isCurrent && isPlaying ? <PauseGlyph size={14} /> : <PlayGlyph size={14} />}
              </button>
            </span>
            <span role="gridcell" className="sp-col-title">
              {layout === 'list' ? <TrackCover track={track} className="sp-row-art" /> : null}
              <span className="sp-row-text">
                <strong>{track.title}</strong>
                <span>{track.artist}</span>
              </span>
            </span>
            {layout === 'list' ? (
              <>
                <span role="gridcell" className="sp-col-album">
                  {track.album}
                </span>
                <span role="gridcell" className="sp-col-vibe">
                  {track.vibe}
                </span>
              </>
            ) : (
              <span role="gridcell" className="sp-col-album">
                {track.artist}
              </span>
            )}
            <span role="gridcell" className="sp-col-time">
              <button
                type="button"
                className="sp-row-more"
                tabIndex={-1}
                aria-label={`More options for ${track.title}`}
                onClick={(e) => {
                  e.stopPropagation();
                  const rect = e.currentTarget.getBoundingClientRect();
                  setSelected(track.id);
                  setMenu({ x: rect.left, y: rect.bottom + 4, items: rowMenu(track, index) });
                }}
              >
                <Ellipsis size={16} strokeWidth={2} />
              </button>
              {formatClock(track.seconds)}
            </span>
          </div>
        );
      })}

      {menu ? <Menu x={menu.x} y={menu.y} items={menu.items} onClose={() => setMenu(null)} /> : null}
    </div>
  );
};
