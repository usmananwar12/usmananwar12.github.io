import React, { useEffect, useMemo, useRef, useState } from 'react';
import { profile } from '../../../data/portfolio';
import { prefersReducedMotion } from '../../../os/motion';
import { Tile } from './Tile';

// "Pakistan · PKT (UTC+5)" → zone 'PKT', offset +300 min
const ZONE = profile.location.match(/\b([A-Z]{2,5})\b\s*\(/)?.[1] ?? 'PKT';
const OFFSET_MIN = (() => {
  const m = profile.location.match(/UTC\s*([+-]\d{1,2})(?::(\d{2}))?/);
  if (!m) return 300;
  const hours = Number(m[1]);
  return hours * 60 + Math.sign(hours || 1) * Number(m[2] ?? 0);
})();

const C = 79; // centre of the 158-unit tile

function readTime() {
  const zoned = new Date(Date.now() + OFFSET_MIN * 60_000);
  const s = zoned.getUTCSeconds() + zoned.getUTCMilliseconds() / 1000;
  const m = zoned.getUTCMinutes() + s / 60;
  const h = zoned.getUTCHours() + m / 60;
  return { hour: (h % 12) * 30, minute: m * 6, second: s * 6, isDay: h >= 6 && h < 18 };
}

const TICKS = Array.from({ length: 60 }, (_, i) => i);
const NUMERALS = Array.from({ length: 12 }, (_, i) => i + 1);

const hand = (angle: number, period: number) =>
  ({ '--dw-angle': `${angle.toFixed(3)}deg`, '--dw-period': `${period}s` }) as React.CSSProperties;

/**
 * Usman's local time on an analog face. The hands are set once and then swept by
 * the compositor (one CSS rotation each), so the clock costs nothing per frame.
 */
export const ClockWidget: React.FC = React.memo(() => {
  // Bumping the epoch re-reads the time and restarts the sweep from it. The time must not be
  // re-read on any other render: the running sweep already accounts for the seconds since.
  const [epoch, setEpoch] = useState(0);
  const faceRef = useRef<SVGSVGElement>(null);
  const time = useMemo(readTime, [epoch]);

  useEffect(() => {
    const resync = () => setEpoch((n) => n + 1);
    // A laptop that slept, or a throttled background tab, comes back with a stale sweep.
    const onVisible = () => {
      if (!document.hidden) resync();
    };
    document.addEventListener('visibilitychange', onVisible);
    // So does a widget that was hidden (a narrow window) and is shown again: CSS restarts the
    // sweep from the angle it was given, which by then is in the past.
    let hidden = false;
    const observer = new ResizeObserver(([entry]) => {
      const nowHidden = entry.contentRect.width === 0;
      if (hidden && !nowHidden) resync();
      hidden = nowHidden;
    });
    if (faceRef.current) observer.observe(faceRef.current);
    // With reduced motion nothing sweeps: the hands step once a second instead. Otherwise a slow
    // heartbeat is enough to notice day turning to night.
    const timer = window.setInterval(resync, prefersReducedMotion() ? 1000 : 60_000);
    return () => {
      document.removeEventListener('visibilitychange', onVisible);
      observer.disconnect();
      window.clearInterval(timer);
    };
  }, []);

  return (
    <Tile size="small" className={`dw-clock ${time.isDay ? 'is-day' : 'is-night'}`} label={`${profile.shortName}'s local time, ${ZONE}`}>
      <svg ref={faceRef} className="dw-clock-face" viewBox="0 0 158 158" aria-hidden="true" focusable="false">
        <circle className="dw-clock-dial" cx={C} cy={C} r="68" />
        <g className="dw-clock-ticks">
          {TICKS.map((i) =>
            i % 5 === 0 ? null : (
              <line key={i} x1={C} y1={C - 64.5} x2={C} y2={C - 61} transform={`rotate(${i * 6} ${C} ${C})`} />
            ),
          )}
        </g>
        <g className="dw-clock-numerals">
          {NUMERALS.map((n) => {
            const a = (n * 30 * Math.PI) / 180;
            return (
              <text key={n} x={C + Math.sin(a) * 54.5} y={C - Math.cos(a) * 54.5} textAnchor="middle" dominantBaseline="central">
                {n}
              </text>
            );
          })}
        </g>
        <text className="dw-clock-zone" x={C} y={C + 27} textAnchor="middle" dominantBaseline="central">
          {ZONE}
        </text>

        <g key={epoch}>
          <g className="dw-clock-hand dw-clock-hand--hour" style={hand(time.hour, 43_200)}>
            <line className="dw-clock-stem" x1={C} y1={C} x2={C} y2={C - 12} />
            <line className="dw-clock-bar" x1={C} y1={C - 11} x2={C} y2={C - 34} />
          </g>
          <g className="dw-clock-hand dw-clock-hand--minute" style={hand(time.minute, 3600)}>
            <line className="dw-clock-stem" x1={C} y1={C} x2={C} y2={C - 12} />
            <line className="dw-clock-bar" x1={C} y1={C - 11} x2={C} y2={C - 56} />
          </g>
          <circle className="dw-clock-hub" cx={C} cy={C} r="3.6" />
          <g className="dw-clock-hand dw-clock-hand--second" style={hand(time.second, 60)}>
            <line x1={C} y1={C + 13} x2={C} y2={C - 62} />
            <circle cx={C} cy={C} r="2.6" />
          </g>
          <circle className="dw-clock-pin" cx={C} cy={C} r="1.1" />
        </g>
      </svg>
    </Tile>
  );
});
