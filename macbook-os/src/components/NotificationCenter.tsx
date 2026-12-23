import '../styles/notifications.css';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { os, useOS } from '../os/store';
import { OSNotification } from '../types/os';
import { XGlyph } from './controlcenter/glyphs';
import { useFlip, useNow, usePanelDismiss, usePresence } from './controlcenter/hooks';
import {
  NotificationContent,
  notificationAppName,
  relativeTime,
  runNotificationAction,
} from './controlcenter/notificationKit';
import { CalendarWidget, ClockWidget, PortfolioWidget } from './controlcenter/widgets';

const EXIT_MS = 220;

interface Group {
  app: OSNotification['app'];
  /** Newest first. */
  items: OSNotification[];
}

/** One group per app, ordered by each app's newest notification. */
function groupByApp(notifications: OSNotification[]): Group[] {
  const groups = new Map<OSNotification['app'], Group>();
  for (const n of notifications) {
    const group = groups.get(n.app);
    if (group) group.items.push(n);
    else groups.set(n.app, { app: n.app, items: [n] });
  }
  return [...groups.values()];
}

interface CardProps {
  notification: OSNotification;
  now: number;
  /** How many more notifications sit under this one in a collapsed stack. */
  stacked?: number;
  /** Position inside an expanded group, for the unfurl animation. */
  index?: number;
  /** True once the panel has finished its first render: cards mounted after that are new arrivals. */
  settled: React.RefObject<boolean>;
  leaving: boolean;
  onActivate: () => void;
  onClear: () => void;
  onCleared: () => void;
}

const Card: React.FC<CardProps> = ({
  notification,
  now,
  stacked = 0,
  index = 0,
  settled,
  leaving,
  onActivate,
  onClear,
  onCleared,
}) => {
  const appName = notificationAppName(notification.app);
  // A notification posted while the panel is open slides in like a banner would have.
  const [arriving] = useState(() => settled.current && index === 0);
  return (
    <div
      className={`ncenter-item ${stacked ? `is-stack is-stack-${Math.min(stacked, 2)}` : ''} ${arriving ? 'is-arriving' : ''} ${leaving ? 'is-leaving' : ''}`}
      data-flip={notification.id}
      data-nc-solid
      style={{ '--i': index } as React.CSSProperties}
      onAnimationEnd={(e) => {
        if (leaving && e.target === e.currentTarget) onCleared();
      }}
    >
      {stacked >= 2 && <span className="ncenter-plate is-second notif-surface" aria-hidden="true" />}
      {stacked >= 1 && <span className="ncenter-plate notif-surface" aria-hidden="true" />}
      <button
        type="button"
        className="ncenter-card notif notif-surface"
        onClick={onActivate}
        aria-label={
          stacked
            ? `${appName}, ${stacked + 1} notifications. ${notification.title}. Show all.`
            : `${appName}. ${notification.title}. ${notification.body ?? ''}`
        }
      >
        <NotificationContent notification={notification} time={relativeTime(notification.time, now)} />
      </button>
      <button
        type="button"
        className="notif__close"
        aria-label={stacked ? `Clear all ${appName} notifications` : 'Clear'}
        onClick={onClear}
      >
        <XGlyph size={8} />
      </button>
    </div>
  );
};

const Panel: React.FC<{ closing: boolean }> = ({ closing }) => {
  const notifications = useOS((s) => s.notifications);
  const now = useNow(30_000);
  const scrollRef = useRef<HTMLDivElement>(null);
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(() => new Set());
  // Card id -> the notification ids to delete once that card has finished sliding away.
  const [leaving, setLeaving] = useState<ReadonlyMap<string, string[]>>(() => new Map());
  const groups = useMemo(() => groupByApp(notifications), [notifications]);
  const settled = useRef(false);
  useEffect(() => {
    settled.current = true;
  }, []);

  usePanelDismiss(!closing, (target) => !!target.closest('[data-nc-solid]'));
  useFlip(scrollRef);

  const clear = (batches: [cardId: string, ids: string[]][]) =>
    setLeaving((prev) => new Map([...prev, ...batches]));

  const finishClear = (cardId: string) => {
    leaving.get(cardId)?.forEach(os.clearNotification);
    setLeaving((prev) => {
      const next = new Map(prev);
      next.delete(cardId);
      return next;
    });
  };

  const toggleGroup = (app: string, open: boolean) =>
    setExpanded((prev) => {
      const next = new Set(prev);
      if (open) next.add(app);
      else next.delete(app);
      return next;
    });

  const activate = (n: OSNotification) => {
    // Clicking a notification handles it: the app opens (which closes this panel) and it is gone.
    if (!n.action && n.app === 'system') return;
    if (n.action) runNotificationAction(n);
    else if (n.app !== 'system') os.openApp(n.app);
    os.clearNotification(n.id);
  };

  /** One entry per card currently drawn, so Clear All can sweep them away in order. */
  const visibleCards: [string, string[]][] = [];
  const cardFor = (n: OSNotification, extra: Partial<CardProps> & { ids?: string[] }) => {
    const ids = extra.ids ?? [n.id];
    visibleCards.push([n.id, ids]);
    return (
      <Card
        key={n.id}
        notification={n}
        now={now}
        settled={settled}
        leaving={leaving.has(n.id)}
        onActivate={() => activate(n)}
        onClear={() => clear([[n.id, ids]])}
        onCleared={() => finishClear(n.id)}
        {...extra}
      />
    );
  };

  const list = groups.map((group) => {
    const [top, ...rest] = group.items;
    if (rest.length === 0) return cardFor(top, {});
    if (!expanded.has(group.app)) {
      return cardFor(top, {
        stacked: rest.length,
        ids: group.items.map((n) => n.id),
        onActivate: () => toggleGroup(group.app, true),
      });
    }
    return (
      <React.Fragment key={`group-${group.app}`}>
        <div className="ncenter-group" data-flip={`head-${group.app}`} data-nc-solid>
          <span className="ncenter-group__name">{notificationAppName(group.app)}</span>
          <button type="button" className="ncenter-pill" onClick={() => toggleGroup(group.app, false)}>
            Show less
          </button>
          <button
            type="button"
            className="ncenter-pill is-round"
            aria-label={`Clear all ${notificationAppName(group.app)} notifications`}
            onClick={() => clear(group.items.map((n) => [n.id, [n.id]]))}
          >
            <XGlyph size={8} />
          </button>
        </div>
        {group.items.map((n, index) => cardFor(n, { index }))}
      </React.Fragment>
    );
  });

  return (
    <aside className={`ncenter ${closing ? 'is-closing' : ''}`} aria-label="Notification Center">
      <div className="ncenter__scroll" ref={scrollRef}>
        {notifications.length === 0 ? (
          <p className="ncenter-empty" data-flip="empty">
            No Notifications
          </p>
        ) : (
          notifications.length >= 2 && (
            <div className="ncenter-toolbar" data-flip="toolbar">
              <button type="button" className="ncenter-pill" data-nc-solid onClick={() => clear(visibleCards)}>
                Clear All
              </button>
            </div>
          )
        )}
        {list}
        <div className="ncenter-widgets">
          <CalendarWidget />
          <ClockWidget />
          <PortfolioWidget />
        </div>
      </div>
    </aside>
  );
};

export const NotificationCenter: React.FC = () => {
  const open = useOS((s) => s.panel === 'notification-center');
  const { mounted, closing } = usePresence(open, EXIT_MS);
  return mounted ? <Panel closing={closing} /> : null;
};
