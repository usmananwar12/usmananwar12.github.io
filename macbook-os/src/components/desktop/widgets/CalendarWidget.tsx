import React, { useEffect, useState } from 'react';
import { Tile } from './Tile';

const WEEKDAYS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

/** Today, re-read when the day rolls over or the tab is seen again. */
function useToday(): Date {
  const [today, setToday] = useState(() => new Date());
  useEffect(() => {
    let timer = 0;
    const schedule = () => {
      const now = new Date();
      const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
      timer = window.setTimeout(refresh, midnight.getTime() - now.getTime() + 500);
    };
    const refresh = () => {
      setToday((prev) => {
        const now = new Date();
        return prev.toDateString() === now.toDateString() ? prev : now;
      });
      window.clearTimeout(timer);
      schedule();
    };
    const onVisible = () => {
      if (!document.hidden) refresh();
    };
    schedule();
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, []);
  return today;
}

/** The Calendar month widget: this month at a glance, today circled in red. */
export const CalendarWidget: React.FC = () => {
  const today = useToday();
  const year = today.getFullYear();
  const month = today.getMonth();
  const leading = new Date(year, month, 1).getDay();
  const days = new Date(year, month + 1, 0).getDate();
  const monthName = today.toLocaleDateString('en-US', { month: 'long' });
  const cells: (number | null)[] = [...Array<null>(leading).fill(null), ...Array.from({ length: days }, (_, i) => i + 1)];

  return (
    <Tile
      size="small"
      className="dw-calendar"
      label={today.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })}
    >
      <span className="dw-calendar-month">{monthName}</span>
      <span className="dw-calendar-grid" aria-hidden="true">
        {WEEKDAYS.map((d, i) => (
          <span key={`w${i}`} className={`dw-calendar-weekday ${i === 0 || i === 6 ? 'is-weekend' : ''}`}>
            {d}
          </span>
        ))}
        {cells.map((day, i) => (
          <span
            key={i}
            className={`dw-calendar-day ${day === today.getDate() ? 'is-today' : ''} ${i % 7 === 0 || i % 7 === 6 ? 'is-weekend' : ''}`}
          >
            {day}
          </span>
        ))}
      </span>
    </Tile>
  );
};
