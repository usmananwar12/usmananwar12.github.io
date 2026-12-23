import '../styles/lockscreen.css';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { profile } from '../data/portfolio';
import { prefersReducedMotion } from '../os/motion';
import { os, useOS } from '../os/store';
import { BatteryGlyph, CapsLockGlyph, GoGlyph, WifiGlyph } from './power/glyphs';
import { Wallpaper } from './Wallpaper';

/** The lock screen starts to dissolve this long before the desktop is asked to arrive. */
const UNLOCK_LEAD = 120;

interface LockScreenProps {
  /** Fade in over the desktop (locking). Otherwise it is simply there, under the black curtain. */
  fadeIn: boolean;
  /** The machine is unlocked: cross-fade away while the desktop settles in underneath. */
  exiting: boolean;
}

/** The current time, refreshed on each minute boundary rather than every second. */
function useMinuteClock() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    let timer = 0;
    const tick = () => {
      const date = new Date();
      setNow(date);
      timer = window.setTimeout(tick, 60_000 - (date.getSeconds() * 1000 + date.getMilliseconds()) + 30);
    };
    tick();
    // A sleeping tab throttles timers, so catch up the moment it is looked at again.
    const onVisible = () => {
      if (document.visibilityState === 'visible') setNow(new Date());
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, []);
  return now;
}

const dateFormat = new Intl.DateTimeFormat('en-US', { weekday: 'long', month: 'long', day: 'numeric' });

export const LockScreen: React.FC<LockScreenProps> = ({ fadeIn, exiting }) => {
  const now = useMinuteClock();
  const wifi = useOS((s) => s.wifi);
  const [password, setPassword] = useState('');
  const [capsLock, setCapsLock] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const leavingRef = useRef(false);
  const unlockTimer = useRef(0);

  // Anything unlocks: this is a portfolio, and nobody may get stuck at the door.
  const unlock = useCallback(() => {
    if (leavingRef.current) return;
    leavingRef.current = true;
    setLeaving(true);
    inputRef.current?.blur();
    unlockTimer.current = window.setTimeout(os.unlock, prefersReducedMotion() ? 0 : UNLOCK_LEAD);
  }, []);

  useEffect(() => () => window.clearTimeout(unlockTimer.current), []);

  useEffect(() => {
    // On a phone, focusing the field would throw the keyboard over the screen uninvited.
    if (window.matchMedia('(hover: hover) and (pointer: fine)').matches) {
      inputRef.current?.focus({ preventScroll: true });
    }
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      setCapsLock(e.getModifierState('CapsLock'));
      if (e.key === 'Enter') {
        e.preventDefault();
        unlock();
        return;
      }
      if (e.key === 'Escape') {
        setPassword('');
        return;
      }
      // Typing anywhere lands in the password field, as it does on a real lock screen.
      const input = inputRef.current;
      if (input && document.activeElement !== input && e.key.length === 1 && !e.metaKey && !e.ctrlKey && !e.altKey) {
        input.focus({ preventScroll: true });
      }
    };
    const onKeyUp = (e: KeyboardEvent) => setCapsLock(e.getModifierState('CapsLock'));
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [unlock]);

  const hours = now.getHours() % 12 || 12;
  const minutes = String(now.getMinutes()).padStart(2, '0');
  const gone = leaving || exiting;

  const className = [
    'lock-screen',
    fadeIn && !gone ? 'is-entering' : '',
    gone ? 'is-leaving' : '',
    exiting ? 'is-exiting' : '',
    password ? 'has-input' : '',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <div className={className} role="dialog" aria-modal="true" aria-label="Lock screen">
      <Wallpaper />
      <div className="lock-dim" />

      <div className="lock-status" aria-hidden="true">
        <WifiGlyph off={!wifi} />
        <BatteryGlyph />
      </div>

      <div className="lock-clock">
        <div className="lock-date">{dateFormat.format(now)}</div>
        <time className="lock-time" dateTime={now.toISOString()}>
          {hours}:{minutes}
        </time>
      </div>

      <div className="lock-user">
        <div className="lock-identity">
          <button type="button" className="lock-avatar" onClick={unlock} aria-label={`Unlock as ${profile.name}`}>
            <img src={profile.avatar} alt="" draggable={false} />
          </button>
          <div className="lock-name">{profile.name}</div>
          <div className="lock-role">
            {profile.role} · {profile.company}
          </div>
        </div>

        <form
          className="lock-field"
          onSubmit={(e) => {
            e.preventDefault();
            unlock();
          }}
        >
          {/* Not type="password": nothing here should wake a password manager. The dots are CSS. */}
          <input
            ref={inputRef}
            className="lock-input"
            type="text"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Enter Password"
            aria-label="Password. Any password works, or leave it empty."
            autoComplete="off"
            autoCorrect="off"
            autoCapitalize="off"
            spellCheck={false}
            enterKeyHint="go"
            disabled={gone}
          />
          {capsLock && <CapsLockGlyph className="lock-caps" />}
          <button type="submit" className="lock-go" aria-label="Unlock" tabIndex={password ? 0 : -1} disabled={gone}>
            <GoGlyph />
          </button>
        </form>

        <button type="button" className="lock-hint" onClick={unlock} disabled={gone}>
          <span className="lock-hint-keys">Click or press Enter to unlock</span>
          <span className="lock-hint-touch">Tap to unlock</span>
        </button>
      </div>
    </div>
  );
};
