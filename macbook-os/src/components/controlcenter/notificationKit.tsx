import React from 'react';
import { APPS } from '../../os/apps';
import { os } from '../../os/store';
import { OSNotification } from '../../types/os';
import { AppIcon } from '../AppIcons';

/** What both the banner and the Notification Center card show for a notification. */

export function notificationAppName(app: OSNotification['app']): string {
  return app === 'system' ? 'UsmanOS' : APPS[app].name;
}

/** "now", "4m ago", "2h ago", "Yesterday", "3d ago": the way Notification Center words it. */
export function relativeTime(time: number, now: number): string {
  const seconds = Math.max(0, Math.round((now - time) / 1000));
  if (seconds < 60) return 'now';
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  return days === 1 ? 'Yesterday' : `${days}d ago`;
}

/** Do what clicking the notification promises. Opening an app also closes any open panel. */
export function runNotificationAction(notification: OSNotification) {
  if (notification.action) os.openApp(notification.action.app, notification.action.payload);
}

export const NotificationContent: React.FC<{ notification: OSNotification; time: string; iconSize?: number }> = ({
  notification,
  time,
  iconSize = 36,
}) => (
  <>
    <span className="notif__icon" style={{ width: iconSize, height: iconSize }}>
      {/* System notifications carry the System Settings gear, as they do on a Mac. */}
      <AppIcon id={notification.app === 'system' ? 'settings' : notification.app} size={iconSize} />
    </span>
    <span className="notif__text">
      <span className="notif__head">
        <span className="notif__app">{notificationAppName(notification.app)}</span>
        <span className="notif__time">{time}</span>
      </span>
      <span className="notif__title">{notification.title}</span>
      {notification.body && <span className="notif__body">{notification.body}</span>}
    </span>
  </>
);
