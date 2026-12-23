import '../styles/window.css';
import React, { useCallback, useEffect, useLayoutEffect, useReducer, useRef, useState } from 'react';
import { APPS, MOBILE_BREAKPOINT } from '../os/apps';
import { os } from '../os/store';
import { WindowState } from '../types/os';
import { TileAction } from './window/TilePopover';
import { TrafficLights } from './window/TrafficLights';
import { ResizeDir, restingFrame, WindowController } from './window/WindowController';

interface WindowFrameProps {
  win: WindowState;
  isActive: boolean;
  children: React.ReactNode;
}

const RESIZE_DIRS: ResizeDir[] = ['n', 's', 'e', 'w', 'ne', 'nw', 'se', 'sw'];

const CONTROLS =
  'button, a, input, textarea, select, [role="button"], [contenteditable="true"], [data-no-drag], .win-resize';
const CHROME = '[data-window-drag], .win-traffic-lights, .win-resize';
const TEXT_FIELDS = 'input, textarea, [contenteditable="true"]';

/**
 * The drag contract, for both kinds of chrome: any element marked
 * `data-window-drag` moves the window when pressed and zooms it when
 * double-clicked, unless the press lands on a control or on `data-no-drag`.
 * The classic title bar is marked by the frame; a unified app marks its own
 * toolbar (or any empty strip) and keeps the first `var(--tl-reserve)` px of it
 * clear for the traffic lights, which the frame floats over the top-left corner,
 * centred on `var(--toolbar-h)`.
 */
function isDragPress(e: React.PointerEvent<HTMLElement>, unified: boolean, toolbarHeight: number) {
  const root = e.currentTarget;
  const target = e.target as HTMLElement;
  if (!root.contains(target) || target.closest(CONTROLS)) return false;
  if (target.closest('[data-window-drag]')) return true;
  // Safety net: a unified app that has not marked any drag strip is still movable by its toolbar.
  if (!unified || root.querySelector('[data-window-drag]')) return false;
  return e.clientY - root.getBoundingClientRect().top <= toolbarHeight;
}

/** Re-render when the viewport changes: zoomed, tiled and phone frames all derive from it. */
function useViewportChange() {
  const [, bump] = useReducer((n: number) => n + 1, 0);
  useEffect(() => {
    window.addEventListener('resize', bump);
    return () => window.removeEventListener('resize', bump);
  }, []);
}

/**
 * One window. The store holds the logical state (open, minimized, zoomed,
 * bounds, z-order); WindowController turns every change of it into motion and
 * owns the element's geometry, so nothing here re-renders while a window moves.
 *
 * A minimized window stays mounted (hidden and inert) so its app keeps running.
 * A closed window unmounts, and its app with it, once the close animation ends.
 */
export const WindowFrame: React.FC<WindowFrameProps> = ({ win, isActive, children }) => {
  const [rendered, setRendered] = useState(win.isOpen);
  if (win.isOpen && !rendered) setRendered(true);

  // Closing resets the stored window (zoom, minimize), so the frame keeps showing
  // the last open state while the close animation plays.
  const lastOpen = useRef(win);
  if (win.isOpen) lastOpen.current = win;
  const view = win.isOpen ? win : lastOpen.current;

  // A window on its way out (closing, or mid-genie) keeps the look it left with.
  const live = win.isOpen && !win.isMinimized;
  const lastActive = useRef(isActive);
  if (live) lastActive.current = isActive;
  const looksActive = live ? isActive : lastActive.current;

  const controllerRef = useRef<WindowController | null>(null);
  if (!controllerRef.current) controllerRef.current = new WindowController(win.id);
  const controller = controllerRef.current;

  const elRef = useRef<HTMLElement>(null);
  const previewRef = useRef<HTMLDivElement>(null);
  const pressedHandle = useRef(false);
  const isOpenRef = useRef(win.isOpen);
  isOpenRef.current = win.isOpen;

  useViewportChange();

  const handleClosed = useCallback(() => {
    if (!isOpenRef.current) setRendered(false);
  }, []);

  useLayoutEffect(() => {
    controller.sync(rendered ? elRef.current : null, previewRef.current, view, win.isOpen, handleClosed);
  });
  useLayoutEffect(() => () => controller.dispose(), [controller]);

  // Only the front window has the keyboard. Brought forward from the Dock or the app switcher,
  // another window must not leave typing going into a field of this one.
  useEffect(() => {
    const focused = document.activeElement;
    if (!isActive && focused instanceof HTMLElement && elRef.current?.contains(focused)) focused.blur();
  }, [isActive]);

  const handleTile = useCallback(
    (action: TileAction) => {
      if (action === 'center') controller.center();
      else controller.tileTo(action);
    },
    [controller],
  );

  // The controller owns the geometry, but the element is born at its resting frame so an app
  // that measures itself on mount sees the real size. These values never change afterwards,
  // so React never writes them again.
  const bornAt = useRef<React.CSSProperties | null>(null);
  if (!rendered) {
    bornAt.current = null;
    return null;
  }
  if (!bornAt.current) {
    const frame = restingFrame(view);
    bornAt.current = {
      transform: `translate3d(${frame.x}px, ${frame.y}px, 0)`,
      width: frame.width,
      height: frame.height,
    };
  }

  const id = view.id;
  const meta = APPS[id];
  const unified = meta.chrome === 'unified';
  const lights = <TrafficLights id={id} onTile={handleTile} />;

  const className = [
    'mac-window',
    looksActive ? 'is-active' : 'is-inactive',
    view.isMaximized ? 'is-maximized' : '',
    unified ? 'chrome-unified' : 'chrome-titlebar',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <>
      {/* The edge-tiling preview. Same z-index and earlier in the DOM, so it sits right under its window. */}
      <div ref={previewRef} className="win-tile-preview" style={{ zIndex: view.zIndex }} aria-hidden="true" />
      <section
        ref={elRef}
        data-app-id={id}
        className={className}
        style={{ ...bornAt.current, zIndex: view.zIndex, '--toolbar-h': `${meta.toolbarHeight}px` } as React.CSSProperties}
        aria-label={view.title}
        onPointerDownCapture={(e) => {
          // Closing or minimizing a window in the background does not bring it forward first.
          if (!(e.target as Element).closest('.tl-close, .tl-min')) os.focusWindow(id);
        }}
        onPointerDown={(e) => {
          pressedHandle.current = isDragPress(e, unified, meta.toolbarHeight);
          if (pressedHandle.current) controller.startDrag(e.nativeEvent);
        }}
        onDoubleClick={() => {
          if (pressedHandle.current && window.innerWidth > MOBILE_BREAKPOINT) os.toggleMaximize(id);
        }}
        onContextMenu={(e) => {
          // A window's own chrome has no context menu, and must never show the browser's.
          const target = e.target as Element;
          if (target.closest(CHROME) && !target.closest(TEXT_FIELDS)) e.preventDefault();
        }}
      >
        {unified ? (
          lights
        ) : (
          <header className="win-titlebar" data-window-drag>
            {lights}
            <div className="win-title">{view.title}</div>
          </header>
        )}

        <div className="win-body">{children}</div>

        {RESIZE_DIRS.map((dir) => (
          <div
            key={dir}
            className="win-resize"
            data-dir={dir}
            onPointerDown={(e) => controller.startResize(dir, e.currentTarget, e.nativeEvent)}
          />
        ))}
      </section>
    </>
  );
};
