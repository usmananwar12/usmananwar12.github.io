export type AppId =
  | 'finder'
  | 'notes'
  | 'vscode'
  | 'terminal'
  | 'security'
  | 'safari'
  | 'spotify'
  | 'resume'
  | 'mail'
  | 'settings'
  | 'trash';

/** Everything `<AppIcon />` can draw: every app, plus system and link icons. */
export type IconId = AppId | 'github' | 'linkedin' | 'launchpad';

export type ThemeMode = 'dark' | 'light';

export type AccentId = 'blue' | 'cyan' | 'purple' | 'emerald' | 'orange';

export type WallpaperId =
  | 'macbook-pro-black'
  | 'max-verstappen'
  | 'event-horizon'
  | 'obsidian-topo'
  | 'midnight-tokyo'
  | 'protocol-mesh'
  | 'cipher-rain';

export interface WindowState {
  id: AppId;
  title: string;
  isOpen: boolean;
  isMinimized: boolean;
  isMaximized: boolean;
  zIndex: number;
  x: number;
  y: number;
  width: number;
  height: number;
  minWidth: number;
  minHeight: number;
  /** Optional deep-link context passed when opening an app (e.g. a specific Finder section or Note) */
  payload?: string;
}

export type WindowBounds = Pick<WindowState, 'x' | 'y' | 'width' | 'height'>;

/**
 * What the machine is doing. The desktop is mounted for `locked`, `desktop` and
 * `sleeping`, so locking or sleeping never loses window or app state.
 */
export type PowerState = 'booting' | 'locked' | 'desktop' | 'sleeping' | 'restarting' | 'shutting-down' | 'off';

/** Full-screen layers. At most one is open at a time. */
export type OverlayId = 'spotlight' | 'launchpad' | 'mission-control' | 'app-switcher' | 'about-mac';

/** Panels that drop from the right side of the menu bar. At most one is open at a time. */
export type PanelId = 'control-center' | 'notification-center';

export interface OSNotification {
  id: string;
  /** Which app's icon and name the notification carries. */
  app: AppId | 'system';
  title: string;
  body?: string;
  /** `Date.now()` when it was posted. */
  time: number;
  /** True while it is still on screen as a banner; false once it only lives in Notification Center. */
  banner: boolean;
  /** Clicking the notification opens this app. */
  action?: { app: AppId; payload?: string };
}

export interface DesktopContextMenuState {
  x: number;
  y: number;
}
