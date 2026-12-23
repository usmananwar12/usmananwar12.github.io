import '../styles/missioncontrol.css';
import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { APP_IDS, APPS, MOBILE_BREAKPOINT } from '../os/apps';
import { SPRING } from '../os/motion';
import { os, selectActiveAppId, useOS } from '../os/store';
import { Frame, glidePose, Pose, poseCss, samePose } from '../os/windowMotion';
import { AppId } from '../types/os';
import { AppIcon } from './AppIcons';
import { arrangeWindows, barMetrics, LABEL_GAP, Slot } from './missioncontrol/layout';
import { SpacesBar } from './missioncontrol/SpacesBar';
import { getWindowController, restingFrame } from './window/WindowController';

/** How long the pointer rests in the top-left corner of the screen before Mission Control opens. */
const HOT_CORNER_MS = 350;
/** The corner itself, and how far the pointer must back out of it before it can fire again. */
const HOT_CORNER_SIZE = 2;
const HOT_CORNER_REARM = 12;

const toggle = () => os.toggleOverlay('mission-control');
const leave = () => os.setOverlay(null);

function choose(id: AppId) {
  os.focusWindow(id);
  os.setOverlay(null);
}

/** F3 and Control-Up toggle Mission Control; Escape and Control-Down leave it. */
function useMissionControlKeys() {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const state = os.get();
      if (state.power !== 'desktop') return;
      const isOpen = state.overlay === 'mission-control';
      const plainControl = e.ctrlKey && !e.metaKey && !e.altKey && !e.shiftKey;
      const noModifiers = !e.ctrlKey && !e.metaKey && !e.altKey && !e.shiftKey;
      const toggles = (e.key === 'F3' && noModifiers) || (e.key === 'ArrowUp' && plainControl);
      const leaves = isOpen && ((e.key === 'Escape' && noModifiers) || (e.key === 'ArrowDown' && plainControl));
      if (!toggles && !leaves) return;
      e.preventDefault();
      e.stopPropagation();
      if (e.repeat) return;
      if (toggles) toggle();
      else leave();
    };
    // Capture: these belong to the system, whatever app or field has the keyboard.
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, []);
}

/** Hot corner: resting the mouse in the very top-left of the screen toggles Mission Control. */
function useHotCorner() {
  useEffect(() => {
    let timer = 0;
    let armed = true;
    const disarm = () => {
      window.clearTimeout(timer);
      timer = 0;
    };
    const onMove = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return;
      if (e.clientX <= HOT_CORNER_SIZE && e.clientY <= HOT_CORNER_SIZE) {
        // A drag that ends up in the corner (a window being tiled there) is not a request.
        if (!armed || timer || e.buttons !== 0) return;
        timer = window.setTimeout(() => {
          timer = 0;
          armed = false;
          if (os.get().power === 'desktop') toggle();
        }, HOT_CORNER_MS);
        return;
      }
      disarm();
      if (e.clientX > HOT_CORNER_REARM || e.clientY > HOT_CORNER_REARM) armed = true;
    };
    // Passing through the corner on the way out of the page is not resting in it.
    const onLeave = () => {
      disarm();
      armed = true;
    };
    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('pointerdown', disarm, true);
    document.documentElement.addEventListener('mouseleave', onLeave);
    return () => {
      disarm();
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerdown', disarm, true);
      document.documentElement.removeEventListener('mouseleave', onLeave);
    };
  }, []);
}

/** A value that changes whenever the viewport does, so the arrangement is worked out again. */
function useViewport(): string {
  const read = () => `${window.innerWidth}x${window.innerHeight}`;
  const [viewport, setViewport] = useState(read);
  useEffect(() => {
    const update = () => setViewport(read());
    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
  }, []);
  return viewport;
}

const framePose = (frame: Frame): Pose => ({ x: frame.x, y: frame.y, scale: 1 });

/** A title hangs from the middle of the bottom edge of whatever it names. */
const labelPose = (rect: Frame): Pose => ({
  x: rect.x + rect.width / 2,
  y: rect.y + rect.height + LABEL_GAP,
  scale: 1,
});

type Direction = 'ArrowLeft' | 'ArrowRight' | 'ArrowUp' | 'ArrowDown';
const DIRECTIONS: Record<Direction, [number, number]> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
};

const centre = (rect: Frame): [number, number] => [rect.x + rect.width / 2, rect.y + rect.height / 2];

/** The window an arrow key moves the highlight to: the nearest one that lies that way. */
function neighbour(slots: Slot[], from: Slot, [dx, dy]: [number, number]): Slot | null {
  const [fx, fy] = centre(from.rect);
  let best: Slot | null = null;
  let bestCost = Infinity;
  for (const slot of slots) {
    if (slot === from) continue;
    const [cx, cy] = centre(slot.rect);
    const along = (cx - fx) * dx + (cy - fy) * dy;
    if (along <= 1) continue;
    const across = Math.abs((cx - fx) * dy) + Math.abs((cy - fy) * dx);
    const cost = along + across * 2;
    if (cost < bestCost) {
      best = slot;
      bestCost = cost;
    }
  }
  return best;
}

interface SceneProps {
  /** The store already says closed: everything is on its way home, and the layer unmounts after. */
  closing: boolean;
  onExited: () => void;
}

/**
 * Everything Mission Control draws while it is on screen. The windows are the
 * live ones, moved by their own controllers; this layer adds, for each, a
 * same-sized transparent button that flies along with it (the hit target and
 * the highlight ring) and the title that hangs beneath it.
 */
const Scene: React.FC<SceneProps> = ({ closing, onExited }) => {
  const windows = useOS((s) => s.windows);
  const viewport = useViewport();
  const [barExpanded, setBarExpanded] = useState(false);
  const [stage, setStage] = useState<Element | null>(null);
  // Whatever had the keyboard gets it back when Mission Control is left without choosing another window.
  const [returnTo] = useState(() =>
    document.activeElement instanceof HTMLElement && document.activeElement !== document.body ? document.activeElement : null,
  );

  const arranged = useMemo(
    () =>
      arrangeWindows(
        APP_IDS.filter((id) => windows[id].isOpen && !windows[id].isMinimized).map((id) => ({
          id,
          frame: restingFrame(windows[id]),
          z: windows[id].zIndex,
        })),
        barExpanded,
      ),
    // `viewport` is not read, but every number in the arrangement comes from it.
    [windows, barExpanded, viewport],
  );
  // On the way out the arrangement is frozen: it is what everything flies home from.
  const frozen = useRef(arranged);
  if (!closing) frozen.current = arranged;
  const slots = frozen.current;

  const proxies = useRef(new Map<AppId, HTMLButtonElement>());
  const labels = useRef(new Map<AppId, HTMLDivElement>());
  /** The pose each window was last sent to, so an unrelated store change does not restart its glide. */
  const sent = useRef(new Map<AppId, Pose>());
  const entered = useRef(false);

  // The desktop dims under the windows, so the film lives inside the stage, beneath them.
  useLayoutEffect(() => setStage(document.querySelector('.desktop-stage')), []);

  useLayoutEffect(() => {
    if (closing) {
      slots.forEach((slot) => {
        const win = os.get().windows[slot.id];
        const home = win.isOpen ? restingFrame(win) : slot.home;
        getWindowController(slot.id)?.release();
        const proxy = proxies.current.get(slot.id);
        const label = labels.current.get(slot.id);
        if (proxy) glidePose(proxy, framePose(home), SPRING.smooth);
        if (label) glidePose(label, labelPose(home), SPRING.smooth);
      });
      sent.current.clear();
      entered.current = false;

      const state = os.get();
      const host = returnTo?.closest<HTMLElement>('.mac-window');
      const focusIsFree = document.activeElement === document.body || !!document.activeElement?.closest('.mc');
      if (returnTo?.isConnected && state.overlay === null && focusIsFree) {
        // Never into a window that is no longer the front one: typing would land behind the one just chosen.
        if (!host || host.dataset.appId === selectActiveAppId(state)) returnTo.focus({ preventScroll: true });
      }

      const timer = window.setTimeout(onExited, SPRING.smooth.duration);
      return () => window.clearTimeout(timer);
    }

    // The way in is the slow, soft spring; a re-flow while open is brisker.
    const spring = entered.current ? SPRING.smooth : SPRING.gentle;
    entered.current = true;
    const present = new Set<AppId>();
    slots.forEach((slot) => {
      present.add(slot.id);
      const last = sent.current.get(slot.id);
      if (last && samePose(last, slot.pose)) return;
      sent.current.set(slot.id, slot.pose);
      getWindowController(slot.id)?.arrange(slot.pose, spring);
      const proxy = proxies.current.get(slot.id);
      const label = labels.current.get(slot.id);
      if (proxy) glidePose(proxy, slot.pose, spring);
      if (label) glidePose(label, labelPose(slot.rect), spring);
    });
    // Closed or minimized while Mission Control was open: it is no longer part of the arrangement.
    sent.current.forEach((_, id) => {
      if (present.has(id)) return;
      sent.current.delete(id);
      getWindowController(id)?.release(true);
    });
  }, [closing, slots, onExited, returnTo]);

  // Torn down while still open (the machine is locking or shutting down): windows go straight home.
  useLayoutEffect(() => {
    const poses = sent.current;
    return () => {
      poses.forEach((_, id) => getWindowController(id)?.release(true));
      poses.clear();
      entered.current = false;
    };
  }, []);

  // Arrow keys move the highlight between windows; Return or Space (the button's own keys) chooses.
  // Tab walks them in reading order and never leaves for the menu bar or the Dock behind.
  useEffect(() => {
    if (closing) return;
    const onKey = (e: KeyboardEvent) => {
      const tab = e.key === 'Tab' && !e.ctrlKey && !e.metaKey && !e.altKey;
      const arrow = e.key in DIRECTIONS && !e.ctrlKey && !e.metaKey && !e.altKey && !e.shiftKey;
      if (!tab && !arrow) return;
      e.preventDefault();
      e.stopPropagation();
      if (!slots.length) return;
      const current = slots.find((slot) => proxies.current.get(slot.id) === document.activeElement);
      const front = selectActiveAppId(os.get());
      let next: Slot | null | undefined;
      if (tab) {
        // Windows in a row share a centre line, give or take the rounding of their tops.
        const order = [...slots].sort((a, b) => {
          const dy = centre(a.rect)[1] - centre(b.rect)[1];
          return Math.abs(dy) > 2 ? dy : a.rect.x - b.rect.x;
        });
        const step = e.shiftKey ? -1 : 1;
        const from = current ? order.indexOf(current) : e.shiftKey ? 0 : -1;
        next = order[(from + step + order.length) % order.length];
      } else {
        next = current
          ? neighbour(slots, current, DIRECTIONS[e.key as Direction])
          : (slots.find((slot) => slot.id === front) ?? slots[0]);
      }
      if (next) proxies.current.get(next.id)?.focus({ preventScroll: true });
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [closing, slots]);

  const expandBar = useCallback(() => {
    // A phone has no pointer to bring to the bar, and no room for it to open.
    if (window.innerWidth > MOBILE_BREAKPOINT) setBarExpanded(true);
  }, []);
  const zOf = useCallback((slot: Slot) => windows[slot.id].zIndex, [windows]);

  const phone = window.innerWidth <= MOBILE_BREAKPOINT;
  const { thumbWidth, thumbHeight, openHeight } = barMetrics();
  const rootStyle = {
    '--mc-thumb-w': `${thumbWidth}px`,
    '--mc-thumb-h': `${thumbHeight}px`,
    '--mc-bar-open-h': `${openHeight}px`,
  } as React.CSSProperties;

  return (
    <>
      {stage && createPortal(<div className={`mc-dim ${closing ? 'is-closing' : ''}`} aria-hidden="true" />, stage)}
      <div
        className={`mc ${closing ? 'is-closing' : ''}`}
        style={rootStyle}
        role="dialog"
        aria-label="Mission Control"
        inert={closing}
        onClick={(e) => {
          if (e.target === e.currentTarget) leave();
        }}
        onContextMenu={(e) => e.preventDefault()}
      >
        <SpacesBar expanded={barExpanded} slots={slots} zOf={zOf} onExpand={expandBar} onChoose={leave} />

        {slots.map((slot) => {
          const win = windows[slot.id];
          return (
            <React.Fragment key={slot.id}>
              <button
                type="button"
                ref={(el) => {
                  if (el) proxies.current.set(slot.id, el);
                  else proxies.current.delete(slot.id);
                }}
                className="mc-win"
                style={
                  {
                    width: slot.home.width,
                    height: slot.home.height,
                    transform: poseCss(framePose(slot.home)),
                    zIndex: win.zIndex,
                    '--mc-s': slot.pose.scale,
                  } as React.CSSProperties
                }
                aria-label={win.title === APPS[slot.id].name ? win.title : `${APPS[slot.id].name}: ${win.title}`}
                onClick={() => choose(slot.id)}
              />
              <div
                ref={(el) => {
                  if (el) labels.current.set(slot.id, el);
                  else labels.current.delete(slot.id);
                }}
                className="mc-label"
                style={{ transform: poseCss(labelPose(slot.home)), zIndex: win.zIndex }}
                aria-hidden="true"
              >
                <div className="mc-label-chip" style={{ maxWidth: slot.labelWidth }} onClick={() => choose(slot.id)}>
                  <AppIcon id={slot.id} size={phone ? 16 : 20} />
                  <span className="mc-label-title">{win.title}</span>
                </div>
              </div>
            </React.Fragment>
          );
        })}
      </div>
    </>
  );
};

/**
 * Mission Control: every open window steps back and spreads out so all of them
 * can be seen at once, under a bar that names the desktop. Mounted for as long
 * as the overlay is open, plus the time it takes everything to fly home.
 */
export const MissionControl: React.FC = () => {
  const open = useOS((s) => s.overlay === 'mission-control');
  const [mounted, setMounted] = useState(open);
  if (open && !mounted) setMounted(true);

  useMissionControlKeys();
  useHotCorner();

  const handleExited = useCallback(() => {
    if (os.get().overlay !== 'mission-control') setMounted(false);
  }, []);

  if (!mounted) return null;
  return <Scene closing={!open} onExited={handleExited} />;
};
