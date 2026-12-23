import '../styles/power.css';
import React, { useCallback, useEffect, useLayoutEffect, useState } from 'react';
import { DURATION, prefersReducedMotion } from '../os/motion';
import { os, useOS } from '../os/store';
import { PowerState } from '../types/os';
import { BootScreen } from './BootScreen';
import { LockScreen } from './LockScreen';
import { OffScreen } from './power/OffScreen';

/** Set once this browser session has watched the machine start up. */
const BOOTED_KEY = 'usman-os:booted';

/** Milliseconds. Keep in step with the curtain animations in power.css. */
const CURTAIN_FADE = 400;
const RESTART_HOLD = 900;
const SHUTDOWN_HOLD = 260;

type LockPresence =
  | 'none'
  /** Fading in over the desktop. */
  | 'entering'
  /** On screen, or waiting under the black curtain. */
  | 'present'
  /** Cross-fading out while the desktop settles in beneath. */
  | 'exiting';

type Curtain =
  | 'none'
  | 'solid'
  /** The display going dark over the lock screen: the curtain itself is the fade. */
  | 'falling'
  /**
   * The display going dark over the desktop. The desktop shell fades itself out (shell.css,
   * .is-asleep), so the curtain only takes the pointer, then turns solid once the fade is over.
   * Fading both would darken the screen twice as fast as either.
   */
  | 'closing'
  /** The display coming back: wake, and the end of start-up. */
  | 'lifting';

interface Scene {
  power: PowerState;
  lock: LockPresence;
  /** Changes whenever a new lock screen is needed, so a stale one is never reused. */
  lockKey: number;
  curtain: Curtain;
}

function initialScene(power: PowerState): Scene {
  const locked = power === 'locked';
  return {
    power,
    lock: locked ? 'present' : 'none',
    lockKey: 0,
    // A page that loads straight to the lock screen still wakes from black.
    curtain: locked ? 'lifting' : power === 'desktop' ? 'none' : 'solid',
  };
}

function nextScene(scene: Scene, power: PowerState): Scene {
  const lockMounted = scene.lock !== 'none';
  switch (power) {
    case 'locked': {
      const reuse = scene.lock === 'present' || scene.lock === 'entering';
      const fromDesktop = scene.power === 'desktop';
      return {
        power,
        lock: reuse ? scene.lock : fromDesktop ? 'entering' : 'present',
        lockKey: reuse ? scene.lockKey : scene.lockKey + 1,
        curtain: scene.curtain === 'none' || scene.curtain === 'lifting' ? scene.curtain : 'lifting',
      };
    }
    case 'desktop':
      return {
        ...scene,
        power,
        lock: lockMounted ? 'exiting' : 'none',
        curtain: scene.curtain === 'none' ? 'none' : 'lifting',
      };
    case 'sleeping':
    case 'restarting':
    case 'shutting-down': {
      // The lock screen stays where it is while the curtain falls in front of it.
      const overLock = lockMounted && scene.lock !== 'exiting';
      return {
        ...scene,
        power,
        lock: overLock ? 'present' : 'none',
        // Already dark (asked twice, or asked from a dark screen): stay dark.
        curtain: scene.curtain === 'solid' ? 'solid' : overLock ? 'falling' : 'closing',
      };
    }
    case 'booting':
    case 'off':
      return { ...scene, power, lock: 'none', curtain: 'solid' };
  }
}

function sessionHasBooted() {
  try {
    return window.sessionStorage.getItem(BOOTED_KEY) === '1';
  } catch {
    return false;
  }
}

function rememberBoot() {
  try {
    window.sessionStorage.setItem(BOOTED_KEY, '1');
  } catch {
    /* private mode: the boot simply plays again on the next load */
  }
}

/** Call `wake` on the next key press or click, once `armDelay` has passed. */
function useWakeOnInput(active: boolean, armDelay: number, wake: () => void) {
  useEffect(() => {
    if (!active) return;
    let armed = false;
    // Not armed at once: the click or key press that put the display to sleep must not wake it.
    const timer = window.setTimeout(() => (armed = true), armDelay);
    const onInput = (e: Event) => {
      if (!armed) return;
      // Swallow the key that wakes the display, so it is not also typed into the lock screen.
      // Browser shortcuts (reload, close tab) are left alone.
      const shortcut = e instanceof KeyboardEvent && (e.metaKey || e.ctrlKey || e.altKey);
      if (!shortcut) e.preventDefault();
      wake();
    };
    window.addEventListener('keydown', onInput);
    window.addEventListener('pointerdown', onInput);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('keydown', onInput);
      window.removeEventListener('pointerdown', onInput);
    };
  }, [active, armDelay, wake]);
}

const wakeToLock = () => os.setPower('locked');
const startUp = () => os.setPower('booting');

/**
 * Everything that is not the desktop: start-up, the lock screen, sleep, restart
 * and shut down. Mounted above the desktop; decides what to show from `power`.
 */
export const PowerLayer: React.FC = () => {
  const power = useOS((s) => s.power);

  // The scene is derived from each change of `power` and the scene before it,
  // during render, so the first frame of every transition is already correct.
  const [stored, setScene] = useState(() => initialScene(power));
  const scene = stored.power === power ? stored : nextScene(stored, power);
  if (scene !== stored) setScene(scene);

  // Start-up plays once per browser session. A reload goes straight to the lock
  // screen, unless the address asks for the boot by name (?power=booting).
  useLayoutEffect(() => {
    const asked = new URLSearchParams(window.location.search).get('power') === 'booting';
    if (os.get().power === 'booting' && sessionHasBooted() && !asked) os.setPower('locked');
  }, []);

  const finishBoot = useCallback(() => {
    rememberBoot();
    os.setPower('locked');
  }, []);

  // Restart and shut down: wait for the curtain, hold on black, then move on.
  useEffect(() => {
    if (power !== 'restarting' && power !== 'shutting-down') return;
    const hold = power === 'restarting' ? RESTART_HOLD : SHUTDOWN_HOLD;
    const timer = window.setTimeout(() => os.setPower(power === 'restarting' ? 'booting' : 'off'), CURTAIN_FADE + hold);
    return () => window.clearTimeout(timer);
  }, [power]);

  useWakeOnInput(power === 'sleeping', CURTAIN_FADE, wakeToLock);
  useWakeOnInput(power === 'off', 0, startUp);

  // The lock screen stays mounted for its exit, then goes.
  useEffect(() => {
    if (scene.lock !== 'exiting') return;
    const ms = prefersReducedMotion() ? 0 : DURATION.scene + 60;
    const timer = window.setTimeout(() => setScene((s) => (s.lock === 'exiting' ? { ...s, lock: 'none' } : s)), ms);
    return () => window.clearTimeout(timer);
  }, [scene.lock]);

  const onCurtainAnimationEnd = (e: React.AnimationEvent<HTMLDivElement>) => {
    if (e.target !== e.currentTarget) return;
    setScene((s) => {
      if (s.curtain === 'lifting') return { ...s, curtain: 'none' };
      if (s.curtain === 'falling' || s.curtain === 'closing') return { ...s, curtain: 'solid' };
      return s;
    });
  };

  return (
    <>
      {/* The panel itself: whatever fades, it fades to black, never to the page behind. */}
      <div className="power-panel" aria-hidden="true" />

      {scene.lock !== 'none' && (
        <LockScreen key={scene.lockKey} fadeIn={scene.lock === 'entering'} exiting={scene.lock === 'exiting'} />
      )}

      {scene.curtain !== 'none' && (
        <div
          className={`power-curtain is-${scene.curtain}`}
          onAnimationEnd={onCurtainAnimationEnd}
          aria-hidden="true"
        />
      )}

      {power === 'booting' && <BootScreen onDone={finishBoot} />}
      {power === 'off' && <OffScreen />}
    </>
  );
};
