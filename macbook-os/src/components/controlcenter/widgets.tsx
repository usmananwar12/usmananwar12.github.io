import React, { useEffect, useMemo, useRef } from 'react';
import { experience, profile, projects } from '../../data/portfolio';
import { prefersReducedMotion } from '../../os/motion';
import { os } from '../../os/store';

/** The widgets that live under the notifications in Notification Center. */

const WEEKDAYS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

export const CalendarWidget: React.FC = () => {
  const { month, cells, today } = useMemo(() => {
    const now = new Date();
    const leading = new Date(now.getFullYear(), now.getMonth(), 1).getDay();
    const days = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
    return {
      month: now.toLocaleString('en-US', { month: 'long' }),
      today: now.getDate(),
      cells: [...Array<null>(leading).fill(null), ...Array.from({ length: days }, (_, i) => i + 1)],
    };
  }, []);

  return (
    <section className="ncw ncw-calendar" data-nc-solid data-flip="widget-calendar" aria-label={`Calendar, ${month} ${today}`}>
      <div className="ncw-calendar__month">{month}</div>
      <div className="ncw-calendar__grid" aria-hidden="true">
        {WEEKDAYS.map((day, i) => (
          <span key={`w${i}`} className={`ncw-calendar__weekday ${i === 0 || i === 6 ? 'is-weekend' : ''}`}>
            {day}
          </span>
        ))}
        {cells.map((day, i) => (
          <span
            key={i}
            className={`ncw-calendar__day ${day === today ? 'is-today' : ''} ${i % 7 === 0 || i % 7 === 6 ? 'is-weekend' : ''}`}
          >
            {day}
          </span>
        ))}
      </div>
    </section>
  );
};

const KARACHI_OFFSET_MIN = 5 * 60; // PKT is UTC+5 all year: Pakistan has no daylight saving.

const DAY_MS = 86_400_000;

const karachiNow = () => Date.now() + KARACHI_OFFSET_MIN * 60_000;

/**
 * "Today, +0HRS", "Tomorrow, +9HRS", "Today, -0:30HRS": which day it is in Karachi and how far
 * its clock is from the visitor's own, the way the World Clock widget words it.
 */
function offsetLabel(): { short: string; spoken: string } {
  const localOffsetMin = -new Date().getTimezoneOffset();
  const diff = KARACHI_OFFSET_MIN - localOffsetMin;
  const sign = diff < 0 ? '-' : '+';
  const hours = Math.floor(Math.abs(diff) / 60);
  const minutes = Math.abs(diff) % 60;
  const amount = minutes ? `${hours}:${String(minutes).padStart(2, '0')}` : String(hours);
  const dayDelta = Math.floor(karachiNow() / DAY_MS) - Math.floor((Date.now() + localOffsetMin * 60_000) / DAY_MS);
  const day = dayDelta > 0 ? 'Tomorrow' : dayDelta < 0 ? 'Yesterday' : 'Today';
  const spoken =
    diff === 0 ? 'the same time as you' : `${amount} hours ${diff > 0 ? 'ahead of' : 'behind'} you`;
  return { short: `${day}, ${sign}${amount}HRS`, spoken };
}

const NUMERALS = Array.from({ length: 12 }, (_, i) => {
  const n = i + 1;
  const angle = (n / 12) * Math.PI * 2;
  return { n, x: 50 + 38.5 * Math.sin(angle), y: 50 - 38.5 * Math.cos(angle) };
});

export const ClockWidget: React.FC = () => {
  const hourRef = useRef<SVGGElement>(null);
  const minuteRef = useRef<SVGGElement>(null);
  const secondRef = useRef<SVGGElement>(null);
  const offset = useMemo(offsetLabel, []);
  // Like the real widget, the dial is white while it is daytime in that city and black at night.
  const isDay = useMemo(() => {
    const hour = new Date(karachiNow()).getUTCHours();
    return hour >= 6 && hour < 18;
  }, []);

  useEffect(() => {
    const draw = () => {
      const ms = karachiNow();
      const seconds = (ms / 1000) % 60;
      const minutes = (ms / 60_000) % 60;
      const hours = (ms / 3_600_000) % 12;
      hourRef.current?.setAttribute('transform', `rotate(${(hours * 30).toFixed(2)} 50 50)`);
      minuteRef.current?.setAttribute('transform', `rotate(${(minutes * 6).toFixed(2)} 50 50)`);
      secondRef.current?.setAttribute('transform', `rotate(${(seconds * 6).toFixed(2)} 50 50)`);
    };
    draw();
    if (prefersReducedMotion()) {
      const timer = window.setInterval(draw, 1000);
      return () => window.clearInterval(timer);
    }
    // The second hand sweeps, so it is drawn every frame. The widget only exists while the panel is open.
    let raf = requestAnimationFrame(function tick() {
      draw();
      raf = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(raf);
  }, []);

  return (
    <section
      className={`ncw ncw-clock ${isDay ? 'is-day' : 'is-night'}`}
      data-nc-solid
      data-flip="widget-clock"
      aria-label={`Clock: Karachi, Pakistan Standard Time, ${offset.spoken}`}
    >
      <svg className="ncw-clock__face" viewBox="0 0 100 100" aria-hidden="true">
        <circle className="ncw-clock__dial" cx="50" cy="50" r="49.5" />
        {NUMERALS.map(({ n, x, y }) => (
          <text key={n} className="ncw-clock__numeral" x={x} y={y}>
            {n}
          </text>
        ))}
        <g ref={hourRef} className="ncw-clock__hand">
          <line x1="50" y1="50" x2="50" y2="43" strokeWidth="1.3" />
          <line x1="50" y1="43.5" x2="50" y2="27" strokeWidth="3.4" />
        </g>
        <g ref={minuteRef} className="ncw-clock__hand">
          <line x1="50" y1="50" x2="50" y2="43" strokeWidth="1.3" />
          <line x1="50" y1="43.5" x2="50" y2="11.5" strokeWidth="3.4" />
        </g>
        <circle className="ncw-clock__hub" cx="50" cy="50" r="2.5" />
        <g ref={secondRef} className="ncw-clock__second">
          <line x1="50" y1="59" x2="50" y2="9.5" />
        </g>
        <circle className="ncw-clock__second-hub" cx="50" cy="50" r="1.7" />
        <circle className="ncw-clock__pin" cx="50" cy="50" r="0.7" />
      </svg>
      {/* The city sits in its own band under the face, where no hand can cover it. */}
      <div className="ncw-clock__caption" aria-hidden="true">
        <span className="ncw-clock__city">Karachi</span>
        <span className="ncw-clock__offset">{offset.short}</span>
      </div>
    </section>
  );
};

/** The colour bar beside each item, the way Calendar tints events. */
const BAR_COLORS = ['var(--sys-green)', 'var(--sys-blue)', 'var(--sys-orange)'];

export const PortfolioWidget: React.FC = () => {
  const role = experience[0];
  const shipping = useMemo(() => projects.filter((p) => p.context === role.company).slice(0, 3), [role.company]);
  const [start, end] = role.period.split(' — ');
  const period = end === 'Present' ? `Since ${start}` : role.period;

  return (
    <button
      type="button"
      className="ncw ncw-portfolio"
      data-nc-solid
      data-flip="widget-portfolio"
      onClick={() => os.openApp('notes', 'experience')}
      aria-label={`${profile.name}, ${role.role} at ${role.company}. Open in Notes.`}
    >
      <span className="ncw-portfolio__now">
        <img className="ncw-portfolio__avatar" src={profile.avatar} alt="" draggable={false} />
        <span className="ncw-portfolio__role">{role.role}</span>
        <span className="ncw-portfolio__company">{role.company}</span>
        <span className="ncw-portfolio__period">{period}</span>
      </span>
      <span className="ncw-portfolio__list">
        <span className="ncw-portfolio__heading">Shipping now</span>
        {shipping.map((project, i) => (
          <span key={project.id} className="ncw-portfolio__item" style={{ '--bar': BAR_COLORS[i % BAR_COLORS.length] } as React.CSSProperties}>
            <span className="ncw-portfolio__name">{project.name}</span>
            <span className="ncw-portfolio__tagline">{project.tagline}</span>
          </span>
        ))}
      </span>
    </button>
  );
};
