import './finder/kit.css';
import '../styles/apps/resume.css';
import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Circle,
  Highlighter,
  Info,
  MousePointer2,
  PanelLeft,
  PenLine,
  PenTool,
  RotateCcwSquare,
  Search,
  Share,
  Signature,
  Square,
  SquareDashed,
  Type,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { Menu, MenuEntry } from '../components/ui/Menu';
import { MOBILE_BREAKPOINT } from '../os/apps';
import { prefersReducedMotion, SPRING } from '../os/motion';
import { os, useActiveAppId, useOS } from '../os/store';
import { Description } from './finder/describe';
import { QuickLook } from './finder/QuickLook';
import { useKeyFocus } from './finder/useKeyFocus';
import { PAGE_WIDTH, ResumeSheet, ResumeThumb } from './preview/ResumeSheet';
import { useFind } from './preview/useFind';

const FILE_NAME = 'Usman_Anwar_Resume.pdf';
const ZOOM_STEPS = [0.25, 0.33, 0.5, 0.67, 0.75, 0.9, 1, 1.1, 1.25, 1.5, 1.75, 2, 2.5, 3];
const MIN_ZOOM = ZOOM_STEPS[0];
const MAX_ZOOM = ZOOM_STEPS[ZOOM_STEPS.length - 1];
const MAX_FIT = 1.5;
const clampZoom = (z: number) => Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, z));

/** magnifyingglass with a 1 in the lens: Actual Size. */
const ActualSizeGlyph: React.FC = () => (
  <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <circle cx="11" cy="11" r="8" />
    <path d="m21 21-4.300-4.300M9.800 8.700 11.600 7.500V14.500" />
  </svg>
);

const MARKUP_TOOLS: { label: string; icon: React.ReactNode }[] = [
  { label: 'Text Selection', icon: <MousePointer2 size={15} /> },
  { label: 'Rectangular Selection', icon: <SquareDashed size={15} /> },
  { label: 'Sketch', icon: <PenLine size={15} /> },
  { label: 'Draw', icon: <PenTool size={15} /> },
  { label: 'Shapes', icon: <Square size={15} /> },
  { label: 'Text', icon: <Type size={15} /> },
  { label: 'Sign', icon: <Signature size={15} /> },
  { label: 'Border Color', icon: <Circle size={15} /> },
];

const DOCUMENT_INFO: Description = {
  title: FILE_NAME,
  summary: 'PDF Document · 184 KB',
  info: [
    { label: 'Title', value: 'Usman Anwar — Resume' },
    { label: 'Author', value: 'Usman Anwar' },
    { label: 'Content creator', value: 'UsmanOS' },
    { label: 'PDF version', value: '1.7' },
  ],
  sections: [],
  tags: [],
  actions: [],
};

interface View {
  scale: number;
  /** Quarter turns to the left. Never wrapped, so each turn animates the short way. */
  rotation: number;
  /** While true the page follows the window: it always fits the canvas width. */
  fit: boolean;
}

/** Preview: the resume as a PDF page you can zoom, rotate, search and print. */
export const ResumeApp: React.FC = () => {
  const canvasRef = useRef<HTMLDivElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const sheetRef = useRef<HTMLElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const view = useRef<View>({ scale: 1, rotation: 0, fit: true });
  const boxAnim = useRef<Animation | null>(null);
  const flipFrom = useRef<DOMRect | null>(null);
  const commitTimer = useRef(0);
  const infoRef = useRef<HTMLButtonElement>(null);

  const [scale, setScale] = useState(1);
  const [rotation, setRotation] = useState(0);
  const [sidebar, setSidebar] = useState(() => window.innerWidth > MOBILE_BREAKPOINT);
  const [markup, setMarkup] = useState(false);
  const [highlight, setHighlight] = useState(false);
  const [query, setQuery] = useState('');
  const [menu, setMenu] = useState<{ x: number; y: number; items: MenuEntry[]; share?: boolean } | null>(null);
  const [inspector, setInspector] = useState<{ closing: boolean } | null>(null);
  const isActive = useActiveAppId() === 'resume';
  const isMinimized = useOS((s) => s.windows.resume.isMinimized);

  const closeInspector = useCallback(() => setInspector((i) => (i ? { closing: true } : i)), []);
  const toggleInspector = useCallback(() => setInspector((i) => (i ? { closing: true } : { closing: false })), []);

  const focusCanvas = useCallback(() => canvasRef.current?.focus({ preventScroll: true }), []);
  /** Toolbar buttons act on the document without taking the keyboard from it, as AppKit's do. */
  const keepFocusOnPage = useCallback(
    (e: React.MouseEvent) => {
      if ((e.target as HTMLElement).closest('.fk-search')) return;
      e.preventDefault();
      focusCanvas();
    },
    [focusCanvas],
  );
  useKeyFocus(isActive, canvasRef);

  // The inspector is Preview's own panel: it leaves when Preview stops being frontmost.
  useEffect(() => {
    if (!isActive || isMinimized) closeInspector();
  }, [isActive, isMinimized, closeInspector]);

  // ── Geometry: written straight to the DOM, so zooming never re-renders the page ──
  const layout = useCallback(() => {
    const box = boxRef.current;
    const sheet = sheetRef.current;
    if (!box || !sheet) return;
    const { scale: s, rotation: r } = view.current;
    const w = PAGE_WIDTH;
    const h = sheet.offsetHeight;
    const turned = r % 2 !== 0;
    const bw = (turned ? h : w) * s;
    const bh = (turned ? w : h) * s;
    box.style.width = `${bw}px`;
    box.style.height = `${bh}px`;
    sheet.style.transform = `translate(${bw / 2}px, ${bh / 2}px) rotate(${-90 * r}deg) scale(${s}) translate(${-w / 2}px, ${-h / 2}px)`;
  }, []);

  /** Width the page may use, and the left edge of that space, in viewport px. */
  const stage = useCallback(() => {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    const style = getComputedStyle(canvas);
    const left = parseFloat(style.paddingLeft);
    const right = parseFloat(style.paddingRight);
    return { rect, left: rect.left + left, width: canvas.clientWidth - left - right };
  }, []);

  const fitScale = useCallback(() => {
    const sheet = sheetRef.current;
    if (!sheet) return 1;
    const pageWidth = view.current.rotation % 2 !== 0 ? sheet.offsetHeight : PAGE_WIDTH;
    return Math.min(MAX_FIT, clampZoom(stage().width / pageWidth));
  }, [stage]);

  /** FLIP: the page is already laid out at its new place; play it there from where it was. */
  const playFrom = useCallback((before: DOMRect) => {
    const box = boxRef.current;
    if (!box || prefersReducedMotion()) return;
    const after = box.getBoundingClientRect();
    if (!after.width || !before.width) return;
    boxAnim.current = box.animate(
      [
        { transform: `translate(${before.left - after.left}px, ${before.top - after.top}px) scale(${before.width / after.width})` },
        { transform: 'none' },
      ],
      { duration: SPRING.smooth.duration, easing: SPRING.smooth.easing },
    );
  }, []);

  /**
   * Zoom about a point on screen (the middle of the canvas unless told otherwise):
   * whatever part of the page is under that point stays under it.
   */
  const zoomTo = useCallback(
    (next: number, opts: { animate?: boolean; anchor?: { x: number; y: number }; fit?: boolean } = {}) => {
      const canvas = canvasRef.current;
      const box = boxRef.current;
      if (!canvas || !box) return;
      const target = clampZoom(next);
      const before = box.getBoundingClientRect();
      const { rect, left, width } = stage();
      const ax = opts.anchor?.x ?? left + width / 2;
      const ay = opts.anchor?.y ?? rect.top + rect.height / 2;
      const u = (ax - before.left) / before.width;
      const v = (ay - before.top) / before.height;

      boxAnim.current?.cancel();
      view.current.scale = target;
      view.current.fit = !!opts.fit;
      layout();
      const after = box.getBoundingClientRect();
      canvas.scrollLeft += after.left + u * after.width - ax;
      canvas.scrollTop += after.top + v * after.height - ay;
      if (opts.animate !== false) playFrom(before);

      // Pinching fires many times a second: tell React once it settles.
      window.clearTimeout(commitTimer.current);
      if (opts.animate === false) commitTimer.current = window.setTimeout(() => setScale(target), 120);
      else setScale(target);
    },
    [layout, playFrom, stage],
  );

  const zoomStep = useCallback(
    (dir: 1 | -1) => {
      const s = view.current.scale;
      const next =
        dir === 1 ? ZOOM_STEPS.find((z) => z > s + 0.005) : [...ZOOM_STEPS].reverse().find((z) => z < s - 0.005);
      if (next) zoomTo(next);
    },
    [zoomTo],
  );

  const zoomToFit = useCallback(() => {
    view.current.fit = true;
    zoomTo(fitScale(), { fit: true });
  }, [fitScale, zoomTo]);

  const rotateLeft = useCallback(() => {
    const sheet = sheetRef.current;
    if (!sheet) return;
    const from = sheet.style.transform;
    boxAnim.current?.cancel();
    view.current.rotation += 1;
    if (view.current.fit) view.current.scale = fitScale();
    layout();
    if (!prefersReducedMotion()) {
      sheet.animate([{ transform: from }, { transform: sheet.style.transform }], {
        duration: SPRING.smooth.duration,
        easing: SPRING.smooth.easing,
      });
    }
    setScale(view.current.scale);
    setRotation(view.current.rotation);
  }, [fitScale, layout]);

  // First layout, then keep fitting the window for as long as the visitor has not chosen a zoom.
  useLayoutEffect(() => {
    view.current.scale = fitScale();
    layout();
    setScale(view.current.scale);
    const canvas = canvasRef.current;
    if (!canvas) return;
    const observer = new ResizeObserver(() => {
      if (!view.current.fit) return;
      const next = fitScale();
      if (Math.abs(next - view.current.scale) < 0.0005) return;
      view.current.scale = next;
      layout();
      window.clearTimeout(commitTimer.current);
      commitTimer.current = window.setTimeout(() => setScale(next), 120);
    });
    observer.observe(canvas);
    return () => {
      observer.disconnect();
      window.clearTimeout(commitTimer.current);
    };
  }, [fitScale, layout]);

  // The sidebar and the markup bar change how much room the page has: lay out at once, then glide.
  useLayoutEffect(() => {
    const before = flipFrom.current;
    flipFrom.current = null;
    if (!before) return;
    boxAnim.current?.cancel();
    if (view.current.fit) {
      view.current.scale = fitScale();
      layout();
      setScale(view.current.scale);
    }
    playFrom(before);
  }, [sidebar, markup, fitScale, layout, playFrom]);

  const toggleSidebar = useCallback(() => {
    flipFrom.current = boxRef.current?.getBoundingClientRect() ?? null;
    setSidebar((open) => !open);
  }, []);

  const toggleMarkup = useCallback(() => {
    flipFrom.current = boxRef.current?.getBoundingClientRect() ?? null;
    setMarkup((open) => !open);
  }, []);

  // Trackpad pinch arrives as ctrl+wheel. Zoom under the fingers, not about the centre.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      zoomTo(view.current.scale * Math.exp(-e.deltaY * 0.01), {
        animate: false,
        anchor: { x: e.clientX, y: e.clientY },
      });
    };
    canvas.addEventListener('wheel', onWheel, { passive: false });
    return () => canvas.removeEventListener('wheel', onWheel);
  }, [zoomTo]);

  // ── Find ──────────────────────────────────────────────────────────────────
  const reveal = useCallback((match: DOMRect) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    if (match.top >= rect.top + 16 && match.bottom <= rect.bottom - 16) return;
    canvas.scrollTo({
      top: canvas.scrollTop + match.top - rect.top - rect.height / 3,
      behavior: prefersReducedMotion() ? 'auto' : 'smooth',
    });
  }, []);
  const find = useFind(sheetRef, query, reveal);

  const print = useCallback(() => window.print(), []);

  const shareItems: MenuEntry[] = [
    { label: 'Print…', shortcut: '⌘P', onSelect: print },
    { label: 'Export as PDF…', onSelect: print },
    { type: 'separator' },
    { label: 'Mail', onSelect: () => os.openApp('mail') },
  ];

  const viewItems = (): MenuEntry[] => [
    { label: 'Zoom In', shortcut: '⌘+', disabled: view.current.scale >= MAX_ZOOM, onSelect: () => zoomStep(1) },
    { label: 'Zoom Out', shortcut: '⌘−', disabled: view.current.scale <= MIN_ZOOM, onSelect: () => zoomStep(-1) },
    { label: 'Actual Size', shortcut: '⌘0', onSelect: () => zoomTo(1) },
    { label: 'Zoom to Fit', shortcut: '⌘9', onSelect: zoomToFit },
    { type: 'separator' },
    { label: 'Rotate Left', shortcut: '⌘L', onSelect: rotateLeft },
    { label: sidebar ? 'Hide Thumbnails' : 'Show Thumbnails', onSelect: toggleSidebar },
    { label: inspector ? 'Hide Inspector' : 'Show Inspector', shortcut: '⌘I', onSelect: toggleInspector },
    { type: 'separator' },
    { label: 'Print…', shortcut: '⌘P', onSelect: print },
  ];

  const openShareMenu = (e: React.MouseEvent<HTMLElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    setMenu({ x: rect.left, y: rect.bottom + 6, items: shareItems, share: true });
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (!(e.metaKey || e.ctrlKey)) return;
    const actions: Record<string, () => void> = {
      '=': () => zoomStep(1),
      '+': () => zoomStep(1),
      '-': () => zoomStep(-1),
      '0': () => zoomTo(1),
      '9': zoomToFit,
      l: rotateLeft,
      p: print,
      i: toggleInspector,
      f: () => {
        searchRef.current?.focus();
        searchRef.current?.select();
      },
    };
    const action = actions[e.key.toLowerCase()];
    if (!action) return;
    e.preventDefault();
    action();
  };

  const percent = Math.round(scale * 100);
  const turns = ((rotation % 4) + 4) % 4;

  return (
    <div className="fk pv-app" data-sidebar={sidebar} data-markup={markup} onKeyDown={onKeyDown}>
      <aside className="pv-sidebar" aria-label="Thumbnails" aria-hidden={!sidebar} inert={!sidebar}>
        <div className="pv-sidebar-top" data-window-drag />
        <div className="pv-sidebar-head">{FILE_NAME}</div>
        <div className="pv-thumbs fk-scroll">
          <button
            type="button"
            className="pv-thumb is-selected"
            aria-label="Page 1"
            aria-current="page"
            onClick={() => canvasRef.current?.scrollTo({ top: 0, behavior: prefersReducedMotion() ? 'auto' : 'smooth' })}
          >
            <span className="pv-thumb-page" style={{ transform: `rotate(${-90 * rotation}deg)` }}>
              <ResumeThumb width={turns % 2 ? 84 : 104} />
            </span>
            <span className="pv-thumb-label">1</span>
          </button>
        </div>
      </aside>

      <div className="pv-main">
        <header className="fk-toolbar pv-toolbar" data-window-drag onMouseDown={keepFocusOnPage}>
          <div className="pv-title">
            <strong>{FILE_NAME}</strong>
            <span>Page 1 of 1</span>
          </div>
          <div className="fk-spacer" />

          <button
            ref={infoRef}
            type="button"
            className="fk-tb-btn pv-extra"
            aria-label="Inspector"
            title="Show Inspector"
            aria-pressed={!!inspector && !inspector.closing}
            onClick={toggleInspector}
          >
            <Info size={17} strokeWidth={1.8} />
          </button>
          <div className="fk-nav">
            <button
              type="button"
              className="fk-tb-btn"
              aria-label="Zoom out"
              title="Zoom Out"
              disabled={scale <= MIN_ZOOM + 0.001}
              onClick={() => zoomStep(-1)}
            >
              <ZoomOut size={17} strokeWidth={1.8} />
            </button>
            <button
              type="button"
              className="fk-tb-btn"
              aria-label="Zoom in"
              title="Zoom In"
              disabled={scale >= MAX_ZOOM - 0.001}
              onClick={() => zoomStep(1)}
            >
              <ZoomIn size={17} strokeWidth={1.8} />
            </button>
            <button
              type="button"
              className="fk-tb-btn pv-actual"
              aria-label="Actual size"
              title={`Actual Size (now ${percent}%)`}
              disabled={Math.abs(scale - 1) < 0.001}
              onClick={() => zoomTo(1)}
            >
              <ActualSizeGlyph />
            </button>
          </div>
          <button
            type="button"
            className={`fk-tb-btn ${menu?.share ? 'is-open' : ''}`}
            aria-label="Share, print or export"
            title="Share"
            aria-haspopup="menu"
            onClick={openShareMenu}
          >
            <Share size={17} strokeWidth={1.8} />
          </button>
          <button
            type="button"
            className="fk-tb-btn is-tinted pv-extra"
            aria-label="Highlight"
            title="Highlight"
            aria-pressed={highlight}
            onClick={() => setHighlight((on) => !on)}
          >
            <Highlighter size={16} strokeWidth={1.8} />
          </button>
          <button type="button" className="fk-tb-btn pv-extra" aria-label="Rotate left" title="Rotate Left" onClick={rotateLeft}>
            <RotateCcwSquare size={17} strokeWidth={1.8} />
          </button>
          <button
            type="button"
            className="fk-tb-btn is-tinted pv-extra"
            aria-label="Markup"
            title="Show Markup Toolbar"
            aria-pressed={markup}
            onClick={toggleMarkup}
          >
            <PenLine size={16} strokeWidth={1.8} />
          </button>

          <label className="fk-search pv-search">
            <Search size={13} strokeWidth={2.2} />
            <input
              ref={searchRef}
              type="search"
              placeholder="Search"
              aria-label="Search in document"
              value={query}
              spellCheck={false}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') find.step(e.shiftKey ? -1 : 1);
                else if (e.key === 'Escape') {
                  e.stopPropagation();
                  setQuery('');
                  focusCanvas();
                }
              }}
            />
            {query.trim() ? (
              <>
                <span className="fk-search-meta">{find.count ? `${find.current + 1} of ${find.count}` : 'No results'}</span>
                <button
                  type="button"
                  className="fk-search-clear"
                  aria-label="Clear search"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => {
                    setQuery('');
                    searchRef.current?.focus();
                  }}
                >
                  <X size={9} strokeWidth={3.4} />
                </button>
              </>
            ) : null}
          </label>
        </header>

        <div className="pv-stage">
          <div
            ref={canvasRef}
            className={`pv-canvas fk-scroll ${highlight ? 'is-highlighting' : ''}`}
            tabIndex={0}
            aria-label={`${FILE_NAME}, page 1 of 1, ${percent} percent`}
            onDoubleClick={() => (view.current.fit ? zoomTo(1) : zoomToFit())}
            onContextMenu={(e) => {
              e.preventDefault();
              setMenu({ x: e.clientX, y: e.clientY, items: viewItems() });
            }}
          >
            <div ref={boxRef} className="pv-page">
              <ResumeSheet ref={sheetRef} />
            </div>
          </div>

          <div className="pv-markup" onMouseDown={keepFocusOnPage} data-open={markup} aria-hidden={!markup} inert={!markup} role="toolbar" aria-label="Markup">
            {MARKUP_TOOLS.map((tool) => (
              <button key={tool.label} type="button" className="fk-tb-btn" aria-label={tool.label} title={tool.label}>
                {tool.icon}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="pv-lead" onMouseDown={keepFocusOnPage}>
        <button
          type="button"
          className="fk-tb-btn"
          aria-label={sidebar ? 'Hide thumbnails' : 'Show thumbnails'}
          title={sidebar ? 'Hide Sidebar' : 'Show Sidebar'}
          aria-expanded={sidebar}
          onClick={toggleSidebar}
        >
          <PanelLeft size={17} strokeWidth={1.8} />
        </button>
      </div>

      {menu ? <Menu x={menu.x} y={menu.y} items={menu.items} onClose={() => setMenu(null)} label="Preview" /> : null}

      {inspector ? (
        <QuickLook
          name={FILE_NAME}
          variant="info"
          description={DOCUMENT_INFO}
          general={[
            { label: 'Kind', value: 'PDF Document' },
            { label: 'Size', value: '184 KB' },
            { label: 'Pages', value: '1' },
            { label: 'Page size', value: '8.5 × 11 inches' },
            { label: 'Zoom', value: `${percent}%` },
          ]}
          hero={<ResumeThumb width={44} />}
          closing={inspector.closing}
          getOrigin={() => infoRef.current?.getBoundingClientRect() ?? null}
          onRequestClose={closeInspector}
          onExited={() => setInspector(null)}
        />
      ) : null}

      {/* What the printer gets: the page alone, at its natural size, outside every window. */}
      {createPortal(
        <div className="pv-print-root" aria-hidden="true">
          <ResumeSheet />
        </div>,
        document.body,
      )}
    </div>
  );
};
