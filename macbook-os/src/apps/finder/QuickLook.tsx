import './kit.css';
import '../../styles/apps/finder.css';
import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Maximize2, Share, X } from 'lucide-react';
import { EASE, prefersReducedMotion, SPRING } from '../../os/motion';
import { ResumeThumb } from '../preview/ResumeSheet';
import { Description, InfoRow } from './describe';
import { InfoRows, Sections, TagList } from './Details';

export type QuickLookVariant = 'icon' | 'page' | 'paper' | 'resume' | 'info';

export interface QuickLookProps {
  /** The file name, shown in the panel's title bar. */
  name: string;
  variant: QuickLookVariant;
  description: Description;
  /** Artwork for the icon and info variants. */
  hero: React.ReactNode;
  /** A photograph to head the page with, for a contact card. */
  portrait?: string;
  /** Get Info's "General" rows: kind, size, where, modified. */
  general?: InfoRow[];
  /** Set to true to play the zoom back into the item; `onExited` fires when it lands. */
  closing: boolean;
  /** Where the item is on screen right now: the panel zooms out of, and back into, this rect. */
  getOrigin: () => DOMRect | null;
  onRequestClose: () => void;
  onExited: () => void;
  /** "Open with …": omitted when the item has nothing to open. */
  onOpen?: () => void;
}

const EXIT_MS = 190;

function zoomFrames(panel: HTMLElement, origin: DOMRect | null): Keyframe[] {
  const rect = panel.getBoundingClientRect();
  if (!origin || !rect.width) return [{ opacity: 0, transform: 'scale(0.92)' }, { opacity: 1, transform: 'none' }];
  const dx = origin.left + origin.width / 2 - (rect.left + rect.width / 2);
  const dy = origin.top + origin.height / 2 - (rect.top + rect.height / 2);
  const scale = Math.max(0.06, origin.width / rect.width);
  return [
    { opacity: 0, transform: `translate(${dx}px, ${dy}px) scale(${scale})` },
    { opacity: 1, offset: 0.3 },
    { opacity: 1, transform: 'none' },
  ];
}

/**
 * Quick Look: a glass panel that zooms out of the selected item, shows what is
 * inside it, and zooms back when dismissed. It never takes keyboard focus, so
 * the arrow keys keep moving the selection underneath, as in Finder.
 */
export const QuickLook: React.FC<QuickLookProps> = ({
  name,
  variant,
  description: d,
  hero,
  general = [],
  portrait,
  closing,
  getOrigin,
  onRequestClose,
  onExited,
  onOpen,
}) => {
  const panelRef = useRef<HTMLDivElement>(null);
  const originRef = useRef(getOrigin);
  originRef.current = getOrigin;
  const exitedRef = useRef(onExited);
  exitedRef.current = onExited;

  useLayoutEffect(() => {
    const panel = panelRef.current;
    if (!panel || prefersReducedMotion()) return;
    const zoom = panel.animate(zoomFrames(panel, originRef.current()), {
      duration: SPRING.snappy.duration,
      easing: SPRING.snappy.easing,
    });
    // Cancelled on cleanup so a re-run measures the panel at rest, not mid-flight.
    return () => zoom.cancel();
  }, []);

  useEffect(() => {
    if (!closing) return;
    const panel = panelRef.current;
    if (!panel || prefersReducedMotion()) {
      exitedRef.current();
      return;
    }
    const frames = zoomFrames(panel, originRef.current());
    const animation = panel.animate([frames[frames.length - 1], frames[0]], {
      duration: EXIT_MS,
      easing: EASE.in,
      fill: 'forwards',
    });
    animation.finished.then(
      () => exitedRef.current(),
      () => exitedRef.current(),
    );
  }, [closing]);

  // Space and Escape belong to Quick Look for as long as it is up.
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const typing = (e.target as HTMLElement).closest?.('input, textarea, [contenteditable="true"]');
      if (e.key === 'Escape' || (e.key === ' ' && !typing)) {
        e.preventDefault();
        e.stopPropagation();
        onRequestClose();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [onRequestClose]);

  // Growing to full size: lay out at the new size at once, then play the panel there from its old rect.
  const [expanded, setExpanded] = useState(false);
  const growFrom = useRef<DOMRect | null>(null);
  const toggleExpanded = () => {
    growFrom.current = panelRef.current?.getBoundingClientRect() ?? null;
    setExpanded((on) => !on);
  };
  useLayoutEffect(() => {
    const panel = panelRef.current;
    const before = growFrom.current;
    growFrom.current = null;
    if (!panel || !before || prefersReducedMotion()) return;
    const after = panel.getBoundingClientRect();
    panel.animate(
      [
        {
          transformOrigin: '0 0',
          transform: `translate(${before.left - after.left}px, ${before.top - after.top}px) scale(${before.width / after.width}, ${before.height / after.height})`,
        },
        { transformOrigin: '0 0', transform: 'none' },
      ],
      { duration: SPRING.smooth.duration, easing: SPRING.smooth.easing },
    );
  }, [expanded]);

  const keepFocus = (e: React.MouseEvent) => e.preventDefault();
  const pageWidth = Math.min(expanded ? 816 : 620, window.innerWidth - 56);
  const isInfo = variant === 'info';
  const moreInfo = d.info.filter((row) => row.label !== 'Where' && row.label !== 'Modified');

  const panel = (
    <div className="fk ql-layer">
      <div ref={panelRef} className="ql-panel" data-variant={variant} data-expanded={expanded} role="dialog" aria-label={isInfo ? `${name} Info` : `Quick Look: ${name}`}>
        <header className="ql-bar">
          <div className="ql-bar-side">
            <button type="button" className="ql-round" aria-label="Close Quick Look" onMouseDown={keepFocus} onClick={onRequestClose}>
              <X size={11} strokeWidth={3} />
            </button>
            {isInfo ? null : (
              <button
                type="button"
                className="ql-round"
                aria-label={expanded ? 'Exit full size' : 'Full size'}
                aria-pressed={expanded}
                onMouseDown={keepFocus}
                onClick={toggleExpanded}
              >
                <Maximize2 size={10} strokeWidth={2.8} />
              </button>
            )}
          </div>
          <div className="ql-title">{isInfo ? `${name} Info` : name}</div>
          <div className="ql-bar-side is-end">
            {onOpen && !isInfo ? (
              <button
                type="button"
                className="fk-push"
                onMouseDown={keepFocus}
                onClick={() => {
                  onOpen();
                  onRequestClose();
                }}
              >
                {d.openWith ? `Open with ${d.openWith}` : 'Open'}
              </button>
            ) : null}
            {isInfo ? null : (
              <button type="button" className="fk-tb-btn" aria-label="Share" onMouseDown={keepFocus} tabIndex={-1}>
                <Share size={15} strokeWidth={1.9} />
              </button>
            )}
          </div>
        </header>

        {isInfo ? (
          <div className="ql-body ql-info fk-scroll">
            <div className="ql-info-head">
              <div className="ql-info-icon">{hero}</div>
              <div>
                <strong>{d.title}</strong>
                <span>{d.summary}</span>
              </div>
            </div>
            <section className="fd-section">
              <h4>General</h4>
              <InfoRows rows={general} />
            </section>
            {moreInfo.length ? (
              <section className="fd-section">
                <h4>More Info</h4>
                <InfoRows rows={moreInfo} />
              </section>
            ) : null}
            {d.tagline ? (
              <section className="fd-section">
                <h4>Comments</h4>
                <p>{d.tagline}</p>
              </section>
            ) : null}
            {d.tags.length ? (
              <section className="fd-section">
                <h4>Tags</h4>
                <TagList tags={d.tags} />
              </section>
            ) : null}
            <Sections sections={d.sections} />
          </div>
        ) : null}

        {variant === 'icon' ? (
          <div className="ql-body ql-icon-body">
            <div className="ql-hero">{hero}</div>
            <div className="ql-facts">
              <h2>{d.title}</h2>
              {d.tagline ? <p className="ql-tagline">{d.tagline}</p> : null}
              <p className="ql-summary">{d.summary}</p>
              <InfoRows rows={d.info} />
            </div>
          </div>
        ) : null}

        {variant === 'resume' ? (
          <div className="ql-body ql-canvas fk-scroll">
            <ResumeThumb width={pageWidth} className="ql-resume" />
          </div>
        ) : null}

        {variant === 'page' || variant === 'paper' ? (
          <div className={`ql-body fk-scroll ${variant === 'paper' ? 'ql-canvas' : 'ql-page-body'}`}>
            <article className={variant === 'paper' ? 'ql-paper' : 'ql-page'}>
              <header className="ql-page-head">
                {portrait ? <img src={portrait} alt="" width={64} height={64} draggable={false} /> : null}
                <div>
                  <h1>{d.title}</h1>
                  {d.tagline ? <p className="ql-tagline">{d.tagline}</p> : null}
                </div>
              </header>
              <InfoRows rows={d.info} />
              <Sections sections={d.sections} />
              {d.tags.length ? (
                <section className="fd-section">
                  <h4>Tags</h4>
                  <TagList tags={d.tags} />
                </section>
              ) : null}
            </article>
          </div>
        ) : null}
      </div>
    </div>
  );

  return createPortal(panel, document.querySelector('.macos-desktop-shell') ?? document.body);
};
