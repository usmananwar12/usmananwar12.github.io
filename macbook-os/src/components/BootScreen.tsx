import '../styles/power.css';
import React, { useEffect, useRef, useState } from 'react';
import { profile } from '../data/portfolio';
import { wallpapers } from '../data/wallpapers';
import { prefersReducedMotion } from '../os/motion';
import { os } from '../os/store';
import { AppleLogo } from './power/glyphs';

/** Milliseconds from power-on. The progress bar's own rhythm lives in power.css. */
const TIMELINE = {
  chime: 140,
  bar: 400,
  progress: 2600,
  /** The full bar rests for a moment before the screen clears. */
  rest: 180,
  leave: 340,
  /** Leaving because the visitor clicked or pressed a key. */
  skipLeave: 200,
} as const;

interface BootScreenProps {
  /** Called once the logo has faded and the login window can take the screen. */
  onDone: () => void;
}

export const BootScreen: React.FC<BootScreenProps> = ({ onDone }) => {
  const [barShown, setBarShown] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const onDoneRef = useRef(onDone);
  onDoneRef.current = onDone;

  // Start-up is when the machine loads things: fetch what the lock screen shows, so it arrives whole.
  useEffect(() => {
    const wallpaper = wallpapers.find((w) => w.id === os.get().wallpaper);
    [wallpaper?.image, profile.avatar].forEach((src) => {
      if (src) new Image().src = src;
    });
  }, []);

  useEffect(() => {
    // With reduced motion the bar cannot crawl, so there is nothing to wait for.
    const progress = prefersReducedMotion() ? 700 : TIMELINE.progress;
    const full = TIMELINE.bar + progress + TIMELINE.rest;
    let finished = false;
    const timers: number[] = [];
    const after = (ms: number, fn: () => void) => timers.push(window.setTimeout(fn, ms));

    const leave = (ms: number) => {
      if (finished) return;
      finished = true;
      setLeaving(true);
      after(ms, () => onDoneRef.current());
    };

    after(TIMELINE.chime, () => os.playSound('boot'));
    after(TIMELINE.bar, () => setBarShown(true));
    after(full, () => leave(TIMELINE.leave));

    const skip = () => leave(TIMELINE.skipLeave);
    window.addEventListener('keydown', skip);
    window.addEventListener('pointerdown', skip);
    return () => {
      timers.forEach((id) => window.clearTimeout(id));
      window.removeEventListener('keydown', skip);
      window.removeEventListener('pointerdown', skip);
    };
  }, []);

  return (
    <div
      className={`boot-screen ${barShown ? 'has-bar' : ''} ${leaving ? 'is-leaving' : ''}`}
      role="status"
      aria-label="Starting up"
    >
      <div className="boot-stack">
        <AppleLogo size={80} className="boot-logo" />
        <div className="boot-track">
          <div className="boot-fill" />
        </div>
      </div>
    </div>
  );
};
