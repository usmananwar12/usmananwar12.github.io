import React, { useEffect, useRef, useState } from 'react';
import { WifiOff } from 'lucide-react';
import { hostOf, LiveLocation, PORTFOLIO_EMBED_URL, PORTFOLIO_ORIGIN } from './sites';

const PORTFOLIO_HOST = hostOf(PORTFOLIO_ORIGIN);

interface PortfolioPageProps {
  /** True while this is the page the visitor is looking at, in the frontmost window. */
  isFront: boolean;
  /** Bring the Safari window forward: a click inside an iframe never reaches the window frame. */
  onFocusWindow?: () => void;
  onLoaded: () => void;
  onLocation: (location: LiveLocation) => void;
}

/** After this long without a load event the page is treated as unreachable. */
const GIVE_UP_MS = 20000;
/** After this long the blank page admits it is still waiting. */
const SLOW_MS = 4000;

/** usmananwar.me itself, live, in an iframe. */
export const PortfolioPage: React.FC<PortfolioPageProps> = ({ isFront, onFocusWindow, onLoaded, onLocation }) => {
  // 'refused': the browser could not connect at all. 'failed': it connected and nothing came back in time.
  const [status, setStatus] = useState<'loading' | 'slow' | 'ready' | 'refused' | 'failed'>(() =>
    navigator.onLine === false ? 'refused' : 'loading',
  );
  const [attempt, setAttempt] = useState(0);
  const frameRef = useRef<HTMLIFrameElement>(null);
  const callbacks = useRef({ onLoaded, onLocation });
  callbacks.current = { onLoaded, onLocation };

  // An iframe fires `load` even when the browser could not reach the site and drew its own error
  // page inside it. So a load only counts once the site is known to answer: either it has spoken
  // (it posts its route as it starts), or a plain request to it got through.
  const probe = useRef({ loaded: false, reachable: false });
  const settle = () => {
    if (probe.current.loaded && probe.current.reachable) setStatus('ready');
  };

  useEffect(() => {
    probe.current = { loaded: false, reachable: false };
    if (navigator.onLine === false) return;
    const controller = new AbortController();
    fetch(PORTFOLIO_EMBED_URL, { method: 'HEAD', mode: 'no-cors', signal: controller.signal }).then(
      () => {
        probe.current.reachable = true;
        settle();
      },
      () => {
        // Refused, unresolved or blocked: unless the page has spoken in the meantime, it is not there.
        if (!controller.signal.aborted && !probe.current.reachable) setStatus('refused');
      },
    );
    return () => controller.abort();
  }, [attempt]);

  // The site posts its route and title as the visitor moves around it.
  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.origin !== PORTFOLIO_ORIGIN || event.source !== frameRef.current?.contentWindow) return;
      probe.current.reachable = true;
      settle();
      const data = event.data;
      if (!data || typeof data !== 'object' || data.type !== 'usman-site-nav') return;
      callbacks.current.onLocation({
        path: typeof data.path === 'string' && data.path !== '/' ? data.path : '',
        title: typeof data.title === 'string' ? data.title.trim() : '',
      });
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, []);

  useEffect(() => {
    if (status !== 'loading' && status !== 'slow') callbacks.current.onLoaded();
    if (status !== 'loading' && status !== 'slow') return;
    const timer = window.setTimeout(
      () => setStatus(status === 'loading' ? 'slow' : 'failed'),
      status === 'loading' ? SLOW_MS : GIVE_UP_MS - SLOW_MS,
    );
    return () => window.clearTimeout(timer);
  }, [status]);

  if (status === 'failed' || status === 'refused') {
    const offline = navigator.onLine === false;
    return (
      <div className="saf-scroll">
        <div className="saf-doc saf-notice" data-saf-flip>
          <WifiOff size={44} strokeWidth={1.2} aria-hidden="true" />
          <h1>{offline ? 'You Are Not Connected to the Internet' : 'Safari Can’t Open the Page'}</h1>
          <p>
            {offline
              ? 'This page can’t be displayed because your computer is currently offline.'
              : status === 'refused'
                ? `Safari can’t open the page “${PORTFOLIO_HOST}” because Safari can’t connect to the server “${PORTFOLIO_HOST}”.`
                : `Safari can’t open the page “${PORTFOLIO_HOST}” because the server where this page is located isn’t responding.`}
          </p>
          <div className="saf-notice-actions">
            <button
              type="button"
              className="saf-button"
              onClick={() => {
                setAttempt((n) => n + 1);
                setStatus('loading');
              }}
            >
              Try Again
            </button>
            <a href={PORTFOLIO_ORIGIN} target="_blank" rel="noopener noreferrer" className="saf-button is-default">
              Open in Browser
            </a>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="saf-frame" data-saf-flip="y">
      <iframe
        key={attempt}
        ref={frameRef}
        src={PORTFOLIO_EMBED_URL}
        title="Usman Anwar — usmananwar.me"
        className={`saf-iframe ${status === 'ready' ? '' : 'is-pending'}`}
        onLoad={() => {
          probe.current.loaded = true;
          settle();
        }}
        allow="clipboard-write"
      />

      {status === 'slow' ? (
        <div className="saf-frame-waiting" aria-live="polite">
          <span>Still loading usmananwar.me…</span>
          <a href={PORTFOLIO_ORIGIN} target="_blank" rel="noopener noreferrer" className="saf-link">
            Open in Browser
          </a>
        </div>
      ) : null}

      {/* An inactive window must come forward on the first click, even over the iframe. */}
      {!isFront ? <div className="saf-frame-shield" onPointerDown={() => onFocusWindow?.()} aria-hidden="true" /> : null}
    </div>
  );
};
