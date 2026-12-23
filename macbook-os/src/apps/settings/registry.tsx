import React from 'react';
import { Bell, Bluetooth, Moon, Settings, Sun, Volume2, Wifi } from 'lucide-react';
import { createStore } from '../../os/createStore';

export type PaneId =
  | 'account'
  | 'wifi'
  | 'bluetooth'
  | 'general'
  | 'appearance'
  | 'control-center'
  | 'desktop-dock'
  | 'displays'
  | 'wallpaper'
  | 'notifications'
  | 'sound'
  | 'focus';

/** A pane, or a page pushed inside one. */
export type Route = PaneId | 'general/about' | 'general/software-update';

export const rootOf = (route: Route) => route.split('/')[0] as PaneId;
export const depthOf = (route: Route) => route.split('/').length;

type Tone = 'blue' | 'gray' | 'black' | 'cyan' | 'red' | 'pink' | 'indigo';

interface PaneMeta {
  id: Exclude<PaneId, 'account'>;
  label: string;
  tone: Tone;
  /** Extra words the search field matches. */
  keywords: string;
}

/** Sidebar order, in the groups System Settings uses. */
export const PANE_GROUPS: PaneMeta[][] = [
  [
    { id: 'wifi', label: 'Wi-Fi', tone: 'blue', keywords: 'network internet wireless' },
    { id: 'bluetooth', label: 'Bluetooth', tone: 'blue', keywords: 'devices airpods keyboard' },
  ],
  [
    { id: 'general', label: 'General', tone: 'gray', keywords: 'about software update serial chip memory specs reset' },
    { id: 'appearance', label: 'Appearance', tone: 'black', keywords: 'dark light mode theme accent color colour sidebar' },
    { id: 'control-center', label: 'Control Center', tone: 'gray', keywords: 'menu bar modules' },
    { id: 'desktop-dock', label: 'Desktop & Dock', tone: 'black', keywords: 'magnification mission control launchpad windows' },
    { id: 'displays', label: 'Displays', tone: 'blue', keywords: 'brightness resolution true tone screen' },
    { id: 'wallpaper', label: 'Wallpaper', tone: 'cyan', keywords: 'background desktop picture live' },
  ],
  [
    { id: 'notifications', label: 'Notifications', tone: 'red', keywords: 'banners alerts notification center' },
    { id: 'sound', label: 'Sound', tone: 'pink', keywords: 'volume output effects mute speakers' },
    { id: 'focus', label: 'Focus', tone: 'indigo', keywords: 'do not disturb dnd silence' },
  ],
];

export const PANES: PaneMeta[] = PANE_GROUPS.flat();

export const ROUTE_TITLES: Record<Route, string> = {
  account: 'Usman Anwar',
  wifi: 'Wi-Fi',
  bluetooth: 'Bluetooth',
  general: 'General',
  'general/about': 'About',
  'general/software-update': 'Software Update',
  appearance: 'Appearance',
  'control-center': 'Control Center',
  'desktop-dock': 'Desktop & Dock',
  displays: 'Displays',
  wallpaper: 'Wallpaper',
  notifications: 'Notifications',
  sound: 'Sound',
  focus: 'Focus',
};

const AppearanceGlyph = () => (
  <svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true">
    <circle cx="8" cy="8" r="6.1" fill="none" stroke="currentColor" strokeWidth="1.5" />
    <path d="M8 1.9a6.1 6.1 0 0 0 0 12.2z" fill="currentColor" />
  </svg>
);

const ControlCenterGlyph = () => (
  <svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.4">
    <rect x="1.7" y="2.6" width="12.6" height="4.6" rx="2.3" />
    <circle cx="11.9" cy="4.9" r="1.2" fill="currentColor" stroke="none" />
    <rect x="1.7" y="8.8" width="12.6" height="4.6" rx="2.3" />
    <circle cx="4.1" cy="11.1" r="1.2" fill="currentColor" stroke="none" />
  </svg>
);

const DockGlyph = () => (
  <svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true">
    <rect x="1.6" y="2.6" width="12.8" height="10.8" rx="2.4" fill="none" stroke="currentColor" strokeWidth="1.4" />
    <rect x="3.9" y="9.6" width="8.2" height="2" rx="1" fill="currentColor" />
  </svg>
);

const WallpaperGlyph = () => (
  <svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true" fill="currentColor">
    {[0, 60, 120, 180, 240, 300].map((angle) => (
      <ellipse key={angle} cx="8" cy="4.3" rx="2" ry="3" transform={`rotate(${angle} 8 8)`} opacity="0.92" />
    ))}
  </svg>
);

const GLYPHS: Record<PaneMeta['id'], React.ReactNode> = {
  wifi: <Wifi size={13} strokeWidth={2.6} />,
  bluetooth: <Bluetooth size={13} strokeWidth={2.4} />,
  general: <Settings size={13} strokeWidth={2.2} />,
  appearance: <AppearanceGlyph />,
  'control-center': <ControlCenterGlyph />,
  'desktop-dock': <DockGlyph />,
  displays: <Sun size={13} strokeWidth={2.4} />,
  wallpaper: <WallpaperGlyph />,
  notifications: <Bell size={12} strokeWidth={2.2} fill="currentColor" />,
  sound: <Volume2 size={13} strokeWidth={2.4} fill="currentColor" />,
  focus: <Moon size={12} strokeWidth={2.2} fill="currentColor" />,
};

/** The small coloured rounded square that leads every pane. Without `size` it follows the sidebar's icon size. */
export const PaneIcon: React.FC<{ id: PaneMeta['id']; size?: number }> = ({ id, size }) => {
  const meta = PANES.find((pane) => pane.id === id)!;
  const style = size ? ({ '--s': `${size}px` } as React.CSSProperties) : undefined;
  return (
    <span className={`set-icon tone-${meta.tone}`} style={style} aria-hidden="true">
      {GLYPHS[id]}
    </span>
  );
};

/* ── Preferences that only System Settings itself knows about ───────────── */

export type SidebarIconSize = 'small' | 'medium' | 'large';

interface SettingsPrefs {
  sidebarIconSize: SidebarIconSize;
  askToJoinNetworks: boolean;
  askToJoinHotspots: boolean;
  autoBrightness: boolean;
  trueTone: boolean;
  volumeFeedback: boolean;
  notifyWhenSleeping: boolean;
  showPreviews: string;
  shareFocus: boolean;
  menuBarModules: Record<string, string>;
  /** Bluetooth devices by name: true while connected. */
  devices: Record<string, boolean>;
}

/** Module-level so a choice survives leaving a pane, and closing the window. */
export const prefs = createStore<SettingsPrefs>({
  sidebarIconSize: 'medium',
  askToJoinNetworks: true,
  askToJoinHotspots: false,
  autoBrightness: true,
  trueTone: true,
  volumeFeedback: true,
  notifyWhenSleeping: false,
  showPreviews: 'Always',
  shareFocus: true,
  menuBarModules: {},
  devices: { 'Magic Keyboard': true },
});
