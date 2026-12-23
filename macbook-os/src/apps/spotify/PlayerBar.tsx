import React, { useEffect, useRef } from 'react';
import { ListMusic, Maximize2, Minimize2, Repeat, Repeat1, Shuffle, SquarePlay, Volume1, Volume2, VolumeX } from 'lucide-react';
import { os, useOS } from '../../os/store';
import { TrackCover } from './Cover';
import { formatClock } from './catalog';
import { NextGlyph, PauseGlyph, PlayGlyph, PreviousGlyph, SavedGlyph } from './icons';
import { getPosition, player } from './player';

interface BarProps {
  label: string;
  /** 0..1 */
  value: number;
  /** Text for assistive tech, e.g. "1:02 of 3:43". */
  valueText: string;
  disabled?: boolean;
  /** Called on every pointer move of a drag: write to the DOM here, never to state. */
  onScrub?: (fraction: number) => void;
  onCommit: (fraction: number) => void;
  /** Arrow keys move by this fraction. */
  step: number;
  barRef?: React.RefObject<HTMLDivElement | null>;
}

/**
 * Spotify's thin slider: a 4px track that turns green and grows a knob on hover.
 * The fill is driven by the --p custom property so a drag or a playing track can
 * move it without re-rendering.
 */
const Bar: React.FC<BarProps> = ({ label, value, valueText, disabled, onScrub, onCommit, step, barRef }) => {
  const own = useRef<HTMLDivElement>(null);
  const ref = barRef ?? own;
  const dragging = useRef(false);

  useEffect(() => {
    if (!dragging.current) ref.current?.style.setProperty('--p', String(value));
  }, [value, ref]);

  const fractionAt = (clientX: number) => {
    const rect = ref.current!.getBoundingClientRect();
    return Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
  };

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (disabled || e.button !== 0) return;
    const el = e.currentTarget;
    el.setPointerCapture(e.pointerId);
    el.classList.add('is-dragging');
    dragging.current = true;
    let fraction = fractionAt(e.clientX);
    const apply = () => {
      el.style.setProperty('--p', String(fraction));
      onScrub?.(fraction);
    };
    apply();
    const move = (ev: PointerEvent) => {
      fraction = fractionAt(ev.clientX);
      apply();
    };
    const up = () => {
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerup', up);
      el.removeEventListener('pointercancel', up);
      el.classList.remove('is-dragging');
      dragging.current = false;
      onCommit(fraction);
    };
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
  };

  return (
    <div
      ref={ref}
      className={`sp-slider ${disabled ? 'is-disabled' : ''}`}
      role="slider"
      tabIndex={disabled ? -1 : 0}
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(value * 100)}
      aria-valuetext={valueText}
      aria-disabled={disabled}
      onPointerDown={onPointerDown}
      onKeyDown={(e) => {
        if (disabled) return;
        const current = Number(ref.current?.style.getPropertyValue('--p') || value);
        if (e.key === 'ArrowRight' || e.key === 'ArrowUp') onCommit(Math.min(1, current + step));
        else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') onCommit(Math.max(0, current - step));
        else return;
        e.preventDefault();
      }}
    >
      <div className="sp-slider-track">
        <div className="sp-slider-fill" />
      </div>
      <div className="sp-slider-knob" />
    </div>
  );
};

interface PlayerBarProps {
  nowOpen: boolean;
  onToggleNow: () => void;
  onOpenContext: () => void;
}

export const PlayerBar: React.FC<PlayerBarProps> = ({ nowOpen, onToggleNow, onOpenContext }) => {
  const track = player.use((s) => s.queue[s.index] ?? null);
  const isPlaying = player.use((s) => s.isPlaying);
  const duration = player.use((s) => s.duration);
  const shuffle = player.use((s) => s.shuffle);
  const repeat = player.use((s) => s.repeat);
  const live = player.use((s) => s.live);
  const offline = player.use((s) => s.engine === 'offline' && s.index !== -1);
  const seekSeq = player.use((s) => s.seekSeq);
  const volume = useOS((s) => s.volume);
  const isZoomed = useOS((s) => s.windows.spotify.isMaximized);

  const progressRef = useRef<HTMLDivElement>(null);
  const elapsedRef = useRef<HTMLSpanElement>(null);
  const scrubbing = useRef(false);
  const lastVolume = useRef(60);
  if (volume > 0) lastVolume.current = volume;

  // The playhead: one rAF loop writes the fill and the clock while music plays.
  useEffect(() => {
    let raf = 0;
    let shown = -1;
    const paint = () => {
      const position = getPosition();
      if (!scrubbing.current) {
        progressRef.current?.style.setProperty('--p', String(duration > 0 ? position / duration : 0));
        const second = Math.floor(position);
        if (second !== shown && elapsedRef.current) {
          elapsedRef.current.textContent = formatClock(second);
          shown = second;
        }
      }
      if (isPlaying) raf = requestAnimationFrame(paint);
    };
    paint();
    return () => cancelAnimationFrame(raf);
  }, [isPlaying, duration, seekSeq, track]);

  const VolumeIcon = volume === 0 ? VolumeX : volume < 50 ? Volume1 : Volume2;
  const RepeatIcon = repeat === 'one' ? Repeat1 : Repeat;

  return (
    <footer className="sp-bar" aria-label="Now playing bar">
      <div className="sp-bar-track">
        {track ? (
          <>
            <button type="button" className="sp-bar-art" onClick={onToggleNow} aria-label="Now playing view">
              <TrackCover track={track} />
            </button>
            <div className="sp-bar-text">
              <button type="button" className="sp-bar-title" onClick={onOpenContext}>
                {track.title}
              </button>
              <span className="sp-bar-artist">{track.artist}</span>
            </div>
            <span className="sp-bar-saved" role="img" aria-label="In Usman's library">
              <SavedGlyph />
            </span>
          </>
        ) : null}
      </div>

      <div className="sp-bar-center">
        <div className="sp-transport">
          <button
            type="button"
            className={`sp-ctl ${shuffle ? 'is-on' : ''}`}
            aria-label={shuffle ? 'Disable shuffle' : 'Enable shuffle'}
            aria-pressed={shuffle}
            onClick={player.toggleShuffle}
          >
            <Shuffle size={16} strokeWidth={2} />
          </button>
          <button type="button" className="sp-ctl" aria-label="Previous" disabled={!track} onClick={player.previous}>
            <PreviousGlyph />
          </button>
          <button type="button" className="sp-play" aria-label={isPlaying ? 'Pause' : 'Play'} onClick={player.toggle}>
            {isPlaying ? <PauseGlyph /> : <PlayGlyph />}
          </button>
          <button type="button" className="sp-ctl" aria-label="Next" disabled={!track} onClick={player.next}>
            <NextGlyph />
          </button>
          <button
            type="button"
            className={`sp-ctl ${repeat !== 'off' ? 'is-on' : ''}`}
            aria-label={repeat === 'off' ? 'Enable repeat' : repeat === 'all' ? 'Enable repeat one' : 'Disable repeat'}
            aria-pressed={repeat !== 'off'}
            onClick={player.cycleRepeat}
          >
            <RepeatIcon size={16} strokeWidth={2} />
          </button>
        </div>
        <div className="sp-progress">
          <span ref={elapsedRef} className="sp-time">
            {track ? '0:00' : '-:--'}
          </span>
          <Bar
            barRef={progressRef}
            label="Seek"
            value={0}
            valueText={track ? `${formatClock(getPosition())} of ${formatClock(duration)}` : 'Nothing playing'}
            disabled={!track}
            step={duration > 0 ? 5 / duration : 0.05}
            onScrub={(fraction) => {
              scrubbing.current = true;
              if (elapsedRef.current) elapsedRef.current.textContent = formatClock(fraction * duration);
            }}
            onCommit={(fraction) => {
              scrubbing.current = false;
              player.seek(fraction * duration);
            }}
          />
          <span className="sp-time">{track ? formatClock(duration) : '-:--'}</span>
        </div>
      </div>

      <div className="sp-bar-extra">
        {live ? (
          <span className="sp-preview-tag">Preview</span>
        ) : offline ? (
          <span className="sp-preview-tag" title="Spotify could not be reached: the track is playing without sound.">
            Offline
          </span>
        ) : null}
        <button
          type="button"
          className={`sp-ctl ${nowOpen ? 'is-on' : ''}`}
          aria-label="Now playing view"
          aria-pressed={nowOpen}
          onClick={onToggleNow}
        >
          <SquarePlay size={16} strokeWidth={2} />
        </button>
        <button type="button" className="sp-ctl is-optional" aria-label="Queue" onClick={onToggleNow}>
          <ListMusic size={16} strokeWidth={2} />
        </button>
        <button
          type="button"
          className="sp-ctl"
          aria-label={volume === 0 ? 'Unmute' : 'Mute'}
          onClick={() => os.setVolume(volume === 0 ? lastVolume.current : 0)}
        >
          <VolumeIcon size={16} strokeWidth={2} />
        </button>
        <div className="sp-volume">
          <Bar
            label="Volume"
            value={volume / 100}
            valueText={`${volume}%`}
            step={0.05}
            onCommit={(fraction) => os.setVolume(fraction * 100)}
          />
        </div>
        <button
          type="button"
          className="sp-ctl is-optional"
          aria-label={isZoomed ? 'Exit full screen' : 'Enter full screen'}
          onClick={() => os.toggleMaximize('spotify')}
        >
          {isZoomed ? <Minimize2 size={16} strokeWidth={2} /> : <Maximize2 size={16} strokeWidth={2} />}
        </button>
      </div>
    </footer>
  );
};
