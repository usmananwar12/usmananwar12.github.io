import '../styles/overlays.css';
import React, { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { profile } from '../data/portfolio';
import { wallpapers } from '../data/wallpapers';
import { DOCK_RESERVE, MENUBAR_HEIGHT } from '../os/apps';
import { createStore } from '../os/createStore';
import { os, useOS } from '../os/store';
import { usePresence } from './spotlight/usePresence';

/** Mirrors the exit animation in overlays.css. */
const EXIT_MS = 140;

/**
 * About This Mac is a window, not a full-screen layer: it stays up while apps open, Spotlight
 * comes and goes and other windows are used. So `os.setOverlay('about-mac')` is taken as a
 * request to show it, and the overlay slot is handed straight back for the real layers.
 */
const aboutMac = createStore({ open: false, /** Bumped on every request, so an open window comes forward again. */ summons: 0 });

function adoptRequest() {
  if (os.get().overlay !== 'about-mac') return;
  aboutMac.set((s) => ({ open: true, summons: s.summons + 1 }));
  os.setOverlay(null);
}

os.subscribe(() => {
  adoptRequest();
  // It survives the lock screen and sleep like any window, but not a restart.
  const { power } = os.get();
  if (aboutMac.get().open && power !== 'desktop' && power !== 'locked' && power !== 'sleeping') {
    aboutMac.set({ open: false });
  }
});
adoptRequest();

const close = () => aboutMac.set({ open: false });

/** A rounded rectangle path with its own radius per corner (top-left, top-right, bottom-right, bottom-left). */
function roundedRect(x: number, y: number, w: number, h: number, tl: number, tr: number, br: number, bl: number): string {
  return [
    `M${x + tl} ${y}`,
    `H${x + w - tr}`,
    `A${tr} ${tr} 0 0 1 ${x + w} ${y + tr}`,
    `V${y + h - br}`,
    `A${br} ${br} 0 0 1 ${x + w - br} ${y + h}`,
    `H${x + bl}`,
    `A${bl} ${bl} 0 0 1 ${x} ${y + h - bl}`,
    `V${y + tl}`,
    `A${tl} ${tl} 0 0 1 ${x + tl} ${y}`,
    'Z',
  ].join('');
}

// The drawing's own coordinate space. The CSS positions the wallpaper under SCREEN by percentage.
const ART = { w: 240, h: 146 };
const LID = { x: 29, y: 4, w: 182, h: 123 };
const SCREEN = { x: 33.5, y: 8.5, w: 173, h: 113 };
const BASE = { x: 5, y: 127, w: 230, h: 7.5 };

const pct = (value: number, of: number) => `${((value / of) * 100).toFixed(3)}%`;

/** A Space Black MacBook Pro, seen from the front, showing whatever wallpaper the desktop has. */
const MacBookArt: React.FC = () => {
  const uid = useId();
  const wallpaperId = useOS((s) => s.wallpaper);
  const wallpaper = wallpapers.find((w) => w.id === wallpaperId) ?? wallpapers[0];
  const notch = { w: 25, h: 5.2 };
  const notchX = ART.w / 2 - notch.w / 2;
  const scoop = { w: 36, h: 2.6 };
  const screenPath = roundedRect(SCREEN.x, SCREEN.y, SCREEN.w, SCREEN.h, 4.6, 4.6, 0.8, 0.8);

  return (
    <div className="about-mac-art" aria-hidden="true">
      <div
        className="about-mac-art-screen"
        style={{
          left: pct(SCREEN.x - 0.5, ART.w),
          top: pct(SCREEN.y - 0.5, ART.h),
          width: pct(SCREEN.w + 1, ART.w),
          height: pct(SCREEN.h + 1, ART.h),
          background: wallpaper.previewStyle,
        }}
      />
      <svg viewBox={`0 0 ${ART.w} ${ART.h}`} fill="none">
        <defs>
          <linearGradient id={`${uid}-lid`} x1="0" y1={LID.y} x2="0" y2={LID.y + LID.h} gradientUnits="userSpaceOnUse">
            <stop offset="0" stopColor="#8a8a90" />
            <stop offset="0.03" stopColor="#56565b" />
            <stop offset="1" stopColor="#3c3c40" />
          </linearGradient>
          <linearGradient id={`${uid}-base`} x1="0" y1={BASE.y} x2="0" y2={BASE.y + BASE.h} gradientUnits="userSpaceOnUse">
            <stop offset="0" stopColor="#a2a2a8" />
            <stop offset="0.14" stopColor="#68686e" />
            <stop offset="0.55" stopColor="#4a4a4f" />
            <stop offset="1" stopColor="#252528" />
          </linearGradient>
          <linearGradient id={`${uid}-scoop`} x1="0" y1={BASE.y} x2="0" y2={BASE.y + scoop.h} gradientUnits="userSpaceOnUse">
            <stop offset="0" stopColor="#141416" />
            <stop offset="1" stopColor="#2c2c30" />
          </linearGradient>
          <linearGradient id={`${uid}-sheen`} x1={SCREEN.x} y1={SCREEN.y} x2={SCREEN.x + SCREEN.w * 0.7} y2={SCREEN.y + SCREEN.h} gradientUnits="userSpaceOnUse">
            <stop offset="0" stopColor="#ffffff" stopOpacity="0.1" />
            <stop offset="0.45" stopColor="#ffffff" stopOpacity="0" />
          </linearGradient>
          <radialGradient id={`${uid}-ground`} cx="0.5" cy="0.5" r="0.5">
            <stop offset="0" stopColor="#000000" stopOpacity="0.5" />
            <stop offset="1" stopColor="#000000" stopOpacity="0" />
          </radialGradient>
        </defs>

        <ellipse cx={ART.w / 2} cy={BASE.y + BASE.h + 2.5} rx={BASE.w / 2 - 4} ry="5" fill={`url(#${uid}-ground)`} />

        {/* Aluminium lid edge, then the black glass, each with a window cut out for the display. */}
        <path fillRule="evenodd" d={roundedRect(LID.x, LID.y, LID.w, LID.h, 8.5, 8.5, 2, 2) + screenPath} fill={`url(#${uid}-lid)`} />
        <path
          fillRule="evenodd"
          d={roundedRect(LID.x + 0.9, LID.y + 0.9, LID.w - 1.8, LID.h - 1.4, 7.7, 7.7, 1.4, 1.4) + screenPath}
          fill="#060607"
        />
        <path d={screenPath} fill={`url(#${uid}-sheen)`} />
        <path d={roundedRect(notchX, SCREEN.y - 0.5, notch.w, notch.h + 0.5, 0, 0, 2.1, 2.1)} fill="#060607" />
        <circle cx={ART.w / 2} cy={SCREEN.y + 1.9} r="0.75" fill="#1c1d24" />

        {/* The base: top deck catching the light, thumb scoop, curved underside. */}
        <path d={roundedRect(BASE.x, BASE.y, BASE.w, BASE.h, 1.2, 1.2, 6, 6)} fill={`url(#${uid}-base)`} />
        <path d={roundedRect(ART.w / 2 - scoop.w / 2, BASE.y, scoop.w, scoop.h, 0, 0, 2.4, 2.4)} fill={`url(#${uid}-scoop)`} />
        <rect x={LID.x} y={BASE.y - 0.35} width={LID.w} height="0.7" fill="#000000" fillOpacity="0.55" />
      </svg>
    </div>
  );
};

const [modelName, ...modelRest] = profile.macSpecs.model.split(' · ');
const modelLine = modelRest.join(' · ');

const SPECS: { label: string; value: string; mono?: boolean }[] = [
  { label: 'Chip', value: profile.macSpecs.chip },
  { label: 'Memory', value: profile.macSpecs.memory },
  { label: 'Owner', value: profile.name },
  { label: 'Role', value: `${profile.role} · ${profile.company}` },
  { label: 'Education', value: profile.macSpecs.education },
  { label: 'Location', value: profile.location },
  { label: 'Serial number', value: profile.macSpecs.serial, mono: true },
  { label: 'macOS', value: profile.macSpecs.os },
];

const AboutMacWindow: React.FC<{ closing: boolean }> = ({ closing }) => {
  const moverRef = useRef<HTMLDivElement>(null);
  const windowRef = useRef<HTMLDivElement>(null);
  const offset = useRef({ x: 0, y: 0 });
  const summons = aboutMac.use((s) => s.summons);
  const [isActive, setIsActive] = useState(true);

  // Asked for again while already open (Apple menu, Spotlight): come forward.
  useEffect(() => {
    setIsActive(true);
    windowRef.current?.focus({ preventScroll: true });
  }, [summons]);

  // Take keyboard focus like any new window, and give it back on close.
  useLayoutEffect(() => {
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const node = windowRef.current;
    node?.focus({ preventScroll: true });
    return () => {
      // StrictMode rehearses this cleanup while the window is still open: only hand focus back for real.
      if (aboutMac.get().open) return;
      const active = document.activeElement;
      if (previous?.isConnected && (!active || active === document.body || node?.contains(active))) {
        previous.focus({ preventScroll: true });
      }
    };
  }, []);

  useEffect(() => {
    if (closing) return;
    const onKeyDown = (e: KeyboardEvent) => {
      // Escape belongs to this window only while it is the one in front; an open menu or layer owns it first.
      if (e.key !== 'Escape' || !isActive || os.get().overlay || os.get().panel) return;
      if (!document.querySelector('.os-menu')) close();
    };
    // Pressing anything else on the desktop leaves this window open but no longer frontmost.
    const onPointerDown = (e: PointerEvent) => setIsActive(Boolean(windowRef.current?.contains(e.target as Node)));
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('pointerdown', onPointerDown, true);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('pointerdown', onPointerDown, true);
    };
  }, [closing, isActive]);

  // Keep the window reachable when the viewport changes under it.
  useLayoutEffect(() => {
    const mover = moverRef.current;
    const win = windowRef.current;
    if (!mover || !win) return;
    const settle = () => {
      win.classList.toggle('is-scrollable', win.scrollHeight > win.clientHeight + 1);
      const rect = win.getBoundingClientRect();
      const lost = rect.right < 72 || rect.left > window.innerWidth - 72 || rect.top > window.innerHeight - 72;
      if (lost) {
        offset.current = { x: 0, y: 0 };
        mover.style.transform = '';
      }
    };
    settle();
    window.addEventListener('resize', settle);
    return () => window.removeEventListener('resize', settle);
  }, []);

  // Drag by the body. Position is written straight to the element; React never re-renders for it.
  const startDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 || (e.target as HTMLElement).closest('button, a')) return;
    const mover = moverRef.current;
    const win = windowRef.current;
    if (!mover || !win) return;
    if (e.pointerType === 'touch' && win.classList.contains('is-scrollable')) return;

    const rect = win.getBoundingClientRect();
    const start = { x: e.clientX, y: e.clientY, ox: offset.current.x, oy: offset.current.y };
    // Keep the window under the menu bar and always leave a strip of it on screen to grab.
    const keep = 72;
    const minDx = keep - rect.right;
    const maxDx = window.innerWidth - keep - rect.left;
    const minDy = MENUBAR_HEIGHT - rect.top;
    // It is drawn above the Dock, so it must never slide over it: a real window would pass behind.
    const maxDy = Math.max(0, window.innerHeight - DOCK_RESERVE - rect.bottom);
    let frame = 0;

    const onMove = (ev: PointerEvent) => {
      const dx = Math.max(minDx, Math.min(maxDx, ev.clientX - start.x));
      const dy = Math.max(minDy, Math.min(maxDy, ev.clientY - start.y));
      offset.current = { x: start.ox + dx, y: start.oy + dy };
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        mover.style.transform = `translate3d(${offset.current.x}px, ${offset.current.y}px, 0)`;
      });
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      document.body.classList.remove('is-window-interacting');
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    // Shared with WindowFrame: stops embedded pages swallowing the pointer mid-drag.
    document.body.classList.add('is-window-interacting');
  };

  return (
    <div className={`about-mac ${closing ? 'is-closing' : ''}`}>
      <div ref={moverRef} className="about-mac-mover">
        <div
          ref={windowRef}
          className={`about-mac-window ${isActive ? '' : 'is-inactive'}`}
          role="dialog"
          aria-label="About This Mac"
          tabIndex={-1}
          onPointerDown={startDrag}
        >
          <div className="about-mac-lights" role="group" aria-label="Window controls">
            <button type="button" className="about-mac-light about-mac-light--close" onClick={close} aria-label="Close">
              <svg viewBox="0 0 12 12" aria-hidden="true">
                <path d="M3.6 3.6l4.8 4.8M8.4 3.6l-4.8 4.8" />
              </svg>
            </button>
            <span className="about-mac-light" aria-hidden="true" />
            <span className="about-mac-light" aria-hidden="true" />
          </div>

          <MacBookArt />

          <h2 className="about-mac-name">{modelName}</h2>
          <p className="about-mac-model">{modelLine}</p>

          <dl className="about-mac-specs">
            {SPECS.map((spec) => (
              <React.Fragment key={spec.label}>
                <dt>{spec.label}</dt>
                <dd className={spec.mono ? 'is-mono' : undefined}>{spec.value}</dd>
              </React.Fragment>
            ))}
          </dl>

          <button
            type="button"
            className="about-mac-button"
            onClick={() => {
              // The resume opens in front; this window stays where it is, behind it.
              setIsActive(false);
              os.openApp('resume');
            }}
          >
            More Info…
          </button>

          <p className="about-mac-legal">
            <a href={profile.url} target="_blank" rel="noopener noreferrer">
              {profile.url.replace(/^https?:\/\//, '')}
            </a>
            <span>
              ™ and © {new Date().getFullYear()} {profile.name}.
            </span>
            <span>All Rights Reserved.</span>
          </p>
        </div>
      </div>
    </div>
  );
};

export const AboutMacModal: React.FC = () => {
  const isOpen = aboutMac.use((s) => s.open);
  const { mounted, closing, generation } = usePresence(isOpen, EXIT_MS);

  if (!mounted) return null;
  return <AboutMacWindow key={generation} closing={closing} />;
};
