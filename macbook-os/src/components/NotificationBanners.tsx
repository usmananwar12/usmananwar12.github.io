import '../styles/notifications.css';
import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { MOBILE_BREAKPOINT } from '../os/apps';
import { DURATION, EASE, prefersReducedMotion, SPRING } from '../os/motion';
import { os, useOS } from '../os/store';
import { OSNotification } from '../types/os';
import { XGlyph } from './controlcenter/glyphs';
import { useFlip } from './controlcenter/hooks';
import { NotificationContent, runNotificationAction } from './controlcenter/notificationKit';

const MAX_VISIBLE = 3;
const LIFETIME_MS = 5000;
/** On a phone a banner lies over the window's toolbar, so it gets out of the way sooner. */
const LIFETIME_COMPACT_MS = 3500;
/** The visitor gets a few seconds with the desktop before anything slides over it. */
const WELCOME_DELAY_MS = 3500;
/** Let go past this distance, or faster than this, and the banner keeps going. */
const SWIPE_DISTANCE = 110;
const SWIPE_UP_DISTANCE = 30;
const SWIPE_VELOCITY = 0.55; // px per ms
const OFF_RIGHT = 'translate3d(calc(100% + 28px), 0, 0)';
/** Clear of the menu bar, with room for the card's shadow. */
const OFF_TOP = 'translate3d(0, calc(-100% - 64px), 0)';

/** Phone layout: banners are compact, drop in from the top and flick back up, as on iOS. */
const isCompact = () => window.matchMedia(`(max-width: ${MOBILE_BREAKPOINT}px)`).matches;
const isTouchDevice = () => window.matchMedia('(pointer: coarse)').matches;
const at = (x: number, y: number) => `translate3d(${x}px, ${y}px, 0)`;

/** Once per page load, however many times React mounts the component. */
let welcomePosted = false;

function useWelcomeNotification() {
  const power = useOS((s) => s.power);
  useEffect(() => {
    if (power !== 'desktop' || welcomePosted) return;
    welcomePosted = true;
    // Screenshot hook, alongside the store's own: ?welcome=0 keeps the greeting out of the picture.
    if (new URLSearchParams(window.location.search).get('welcome') === '0') return;
    // Deliberately not cancelled on cleanup: StrictMode's rehearsal unmount must not swallow it.
    window.setTimeout(() => {
      if (os.get().power !== 'desktop') {
        welcomePosted = false; // locked again before it fired: greet on the next unlock instead
        return;
      }
      os.notify({
        app: 'system',
        title: 'Welcome to Usman’s Mac',
        // A finger has no ⌘K and no right-click to be told about.
        body: isTouchDevice()
          ? 'Tap any app in the Dock to open it.'
          : 'Open apps from the Dock, press ⌘K for Spotlight, and right-click anything for more.',
        action: { app: 'notes', payload: 'about' },
      });
    }, WELCOME_DELAY_MS);
  }, [power]);
}

interface Entry {
  notification: OSNotification;
  /** The store no longer wants this banner on screen (cleared, pushed out, or the panel opened). */
  leaving: boolean;
}

type Exit = 'slide' | 'fade' | 'swipe';

interface BannerProps {
  entry: Entry;
  onGone: (id: string, clear: boolean) => void;
}

const Banner: React.FC<BannerProps> = ({ entry, onGone }) => {
  const { notification, leaving } = entry;
  const cardRef = useRef<HTMLDivElement>(null);
  const [compact] = useState(isCompact);
  const life = useRef({
    timer: 0,
    remaining: compact ? LIFETIME_COMPACT_MS : LIFETIME_MS,
    startedAt: 0,
    gone: false,
    hovered: false,
  });
  const drag = useRef({
    active: false,
    moved: false,
    /** Which way this drag goes: off to the right, or (touch and phones) back up where it came from. */
    axis: 'x' as 'x' | 'y',
    allowUp: false,
    startX: 0,
    startY: 0,
    x: 0,
    y: 0,
    last: 0,
    lastT: 0,
    /** px per ms toward the exit: rightward, or upward. */
    velocity: 0,
    raf: 0,
  });

  const leave = useCallback(
    (how: Exit, clear = false) => {
      const card = cardRef.current;
      const state = life.current;
      if (state.gone || !card) return;
      state.gone = true;
      window.clearTimeout(state.timer);
      card.style.pointerEvents = 'none';

      const done = () => onGone(notification.id, clear);
      if (prefersReducedMotion()) {
        done();
        return;
      }
      const d = drag.current;
      const from = at(d.x, d.y);
      let animation: Animation;
      if (how === 'fade') {
        animation = card.animate(
          [
            { opacity: 1, transform: `${from} scale(1)` },
            { opacity: 0, transform: `${from} scale(0.96)` },
          ],
          { duration: DURATION.fast, easing: EASE.standard, fill: 'forwards' },
        );
      } else if (how === 'swipe') {
        // Carry on at the speed the finger was moving, so the throw feels continuous.
        const up = d.axis === 'y';
        const distance = up ? card.offsetHeight + 64 + d.y : card.offsetWidth + 28 - d.x;
        const speed = Math.max(d.velocity, up ? 0.9 : 1.4);
        animation = card.animate([{ transform: from }, { transform: up ? OFF_TOP : OFF_RIGHT }], {
          duration: Math.max(110, Math.min(260, distance / speed)),
          easing: EASE.out,
          fill: 'forwards',
        });
      } else {
        // Its time is up: back out the way it came in.
        animation = card.animate([{ transform: at(0, 0) }, { transform: compact ? OFF_TOP : OFF_RIGHT }], {
          duration: DURATION.base + 40,
          easing: EASE.in,
          fill: 'forwards',
        });
      }
      animation.finished.then(done, done);
    },
    [notification.id, onGone, compact],
  );

  const startTimer = useCallback(() => {
    const state = life.current;
    if (state.gone || state.hovered || drag.current.active) return;
    window.clearTimeout(state.timer);
    state.startedAt = performance.now();
    state.timer = window.setTimeout(() => leave('slide'), state.remaining);
  }, [leave]);

  const pauseTimer = () => {
    const state = life.current;
    if (!state.timer) return; // already paused
    window.clearTimeout(state.timer);
    state.timer = 0;
    // Once it has had attention it only needs a beat more after the pointer moves away.
    state.remaining = Math.max(1200, Math.min(2200, state.remaining - (performance.now() - state.startedAt)));
  };

  // Entrance: in from beyond the right edge on a spring, or down from under the menu bar on a phone.
  useLayoutEffect(() => {
    const card = cardRef.current;
    if (!card || prefersReducedMotion()) return;
    const animation = card.animate([{ transform: compact ? OFF_TOP : OFF_RIGHT }, { transform: at(0, 0) }], {
      duration: SPRING.snappy.duration,
      easing: SPRING.snappy.easing,
    });
    return () => animation.cancel();
  }, [compact]);

  useEffect(() => {
    startTimer();
    const state = life.current;
    return () => window.clearTimeout(state.timer);
  }, [startTimer]);

  useEffect(() => {
    if (leaving) leave('fade');
  }, [leaving, leave]);

  const activate = () => {
    const actionable = notification.action || notification.app !== 'system';
    if (notification.action) runNotificationAction(notification);
    else if (notification.app !== 'system') os.openApp(notification.app);
    // A notification you acted on is handled: it does not linger in Notification Center.
    leave('fade', !!actionable);
  };

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 || life.current.gone) return;
    if ((e.target as Element).closest('.notif__close')) return;
    const card = e.currentTarget;
    const d = drag.current;
    // Take over from wherever an entrance or spring-back animation has it right now.
    const matrix = new DOMMatrixReadOnly(getComputedStyle(card).transform);
    card.getAnimations().forEach((a) => a.cancel());
    d.active = true;
    d.moved = false;
    d.axis = 'x';
    // A mouse on a Mac only ever throws a banner off to the right.
    d.allowUp = e.pointerType !== 'mouse' || compact;
    d.x = matrix.m41;
    d.y = matrix.m42;
    d.startX = e.clientX - d.x;
    d.startY = e.clientY - d.y;
    d.lastT = e.timeStamp;
    d.velocity = 0;
    card.style.transform = at(d.x, d.y);
    card.setPointerCapture(e.pointerId);
    pauseTimer();
  };

  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d.active) return;
    const rawX = e.clientX - d.startX;
    const rawY = e.clientY - d.startY;
    if (!d.moved) {
      if (Math.max(Math.abs(rawX), Math.abs(rawY)) < 4) return;
      d.moved = true;
      // The first few pixels decide the direction, and the drag keeps to it.
      d.axis = d.allowUp && Math.abs(rawY) > Math.abs(rawX) ? 'y' : 'x';
      d.last = d.axis === 'y' ? -e.clientY : e.clientX;
      d.lastT = e.timeStamp;
    }
    // It only leaves one way; pulled the other way it resists, like a sheet at its limit.
    if (d.axis === 'y') {
      d.x = 0;
      d.y = rawY <= 0 ? rawY : rawY * 0.18;
    } else {
      d.x = rawX >= 0 ? rawX : rawX * 0.18;
      d.y = 0;
    }
    const toward = d.axis === 'y' ? -e.clientY : e.clientX;
    const dt = e.timeStamp - d.lastT;
    if (dt > 0) {
      d.velocity = 0.7 * ((toward - d.last) / dt) + 0.3 * d.velocity;
      d.last = toward;
      d.lastT = e.timeStamp;
    }
    if (!d.raf) {
      d.raf = requestAnimationFrame(() => {
        d.raf = 0;
        if (d.active && cardRef.current) cardRef.current.style.transform = at(d.x, d.y);
      });
    }
  };

  const onPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    const card = cardRef.current;
    if (!d.active || !card) return;
    d.active = false;
    cancelAnimationFrame(d.raf);
    d.raf = 0;

    if (!d.moved) {
      if (e.type === 'pointerup') activate();
      else startTimer();
      return;
    }
    // A finger that stopped before lifting is not a throw.
    const velocity = e.timeStamp - d.lastT > 90 ? 0 : d.velocity;
    d.velocity = velocity;
    const travelled = d.axis === 'y' ? -d.y : d.x;
    const far = travelled > (d.axis === 'y' ? SWIPE_UP_DISTANCE : SWIPE_DISTANCE);
    if (e.type === 'pointerup' && (far || (velocity > SWIPE_VELOCITY && travelled > 12))) {
      card.style.transform = at(d.x, d.y);
      leave('swipe');
      return;
    }
    const from = at(d.x, d.y);
    d.x = 0;
    d.y = 0;
    card.style.transform = '';
    if (!prefersReducedMotion()) {
      card.animate([{ transform: from }, { transform: at(0, 0) }], {
        duration: SPRING.snappy.duration,
        easing: SPRING.snappy.easing,
      });
    }
    startTimer();
  };

  return (
    <div className="nbanner" data-flip={notification.id}>
      <div
        ref={cardRef}
        className="nbanner__card notif notif-surface"
        role="button"
        tabIndex={0}
        aria-label={`${notification.title}. ${notification.body ?? ''}`}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onPointerEnter={(e) => {
          // A finger resting on the banner is handled by the drag itself; only a real pointer hovers.
          if (e.pointerType !== 'mouse') return;
          life.current.hovered = true;
          if (!drag.current.active) pauseTimer();
        }}
        onPointerLeave={(e) => {
          if (e.pointerType !== 'mouse') return;
          life.current.hovered = false;
          startTimer();
        }}
        onKeyDown={(e) => {
          if (e.target !== e.currentTarget) return;
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            activate();
          }
        }}
        onDragStart={(e) => e.preventDefault()}
      >
        <NotificationContent notification={notification} time="now" iconSize={compact ? 30 : 36} />
        <button type="button" className="notif__close" aria-label="Clear" onClick={() => leave('fade', true)}>
          <XGlyph size={8} />
        </button>
      </div>
    </div>
  );
};

/**
 * Bring the banners on screen in line with the store, keeping departing ones until they have
 * animated out. While Control Center is open (`hold`) banners step aside rather than sit on
 * top of it; they stay pending in the store and come back when it closes.
 */
function reconcile(previous: Entry[], live: OSNotification[], hold: boolean): Entry[] {
  const liveIds = new Set(live.map((n) => n.id));
  const known = new Set(previous.map((e) => e.notification.id));
  const added = hold ? [] : live.filter((n) => !known.has(n.id)).map((n) => ({ notification: n, leaving: false }));
  let changed = added.length > 0;
  let visible = 0;
  const next = [...added, ...previous].map((entry) => {
    if (entry.leaving) return entry;
    const stays = !hold && liveIds.has(entry.notification.id) && ++visible <= MAX_VISIBLE;
    if (stays) return entry;
    changed = true;
    return { ...entry, leaving: true };
  });
  return changed ? next : previous;
}

const liveBanners = () => os.get().notifications.filter((n) => n.banner);
const isHeld = () => os.get().panel === 'control-center';

export const NotificationBanners: React.FC = () => {
  const notifications = useOS((s) => s.notifications);
  const panel = useOS((s) => s.panel);
  const stackRef = useRef<HTMLDivElement>(null);
  const [entries, setEntries] = useState<Entry[]>([]);

  useWelcomeNotification();
  useFlip(stackRef);

  useEffect(() => {
    const live = notifications.filter((n) => n.banner);
    if (panel === 'notification-center' && live.length) {
      // The same notifications are now at the top of the open panel: no need to show them twice.
      live.forEach((n) => os.dismissBanner(n.id));
      return; // the store update re-runs this effect with nothing live
    }
    setEntries((previous) => reconcile(previous, live, panel === 'control-center'));
  }, [notifications, panel]);

  const onGone = useCallback((id: string, clear: boolean) => {
    if (clear) os.clearNotification(id);
    // A banner that only stepped aside for Control Center is still owed its time on screen.
    else if (!isHeld() && liveBanners().some((n) => n.id === id)) os.dismissBanner(id);
    // Reconcile again: a held banner whose exit finished after Control Center closed comes straight back.
    setEntries((previous) => reconcile(previous.filter((e) => e.notification.id !== id), liveBanners(), isHeld()));
  }, []);

  return (
    <div className="nbanner-stack" ref={stackRef} role="status" aria-live="polite">
      {entries.map((entry) => (
        <Banner key={entry.notification.id} entry={entry} onGone={onGone} />
      ))}
    </div>
  );
};
