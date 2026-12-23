import { AppId } from '../types/os';

export interface AppMeta {
  id: AppId;
  /** The app's name: Dock label, Launchpad label, app switcher. */
  name: string;
  /** The bold name in the menu bar while this app is frontmost. */
  menuName: string;
  /** Default window title. An app can change its own with `os.setWindowTitle`. */
  title: string;
  /** One line for Spotlight and Launchpad search. */
  blurb: string;
  width: number;
  height: number;
  minWidth: number;
  minHeight: number;
  /**
   * How the window frame is drawn.
   * 'titlebar': the frame draws a classic 28px title bar with a centred title above the app.
   * 'unified':  the app fills the whole window and draws its own toolbar. The frame only floats
   *             the traffic lights over the top-left corner. See the contract in WindowFrame.tsx.
   */
  chrome: 'titlebar' | 'unified';
  /** Unified chrome only: height in px of the app's toolbar, so the traffic lights centre on it. */
  toolbarHeight: number;
  /** Nudge from dead centre so freshly opened windows cascade instead of stacking. */
  offsetX: number;
  offsetY: number;
}

export const APPS: Record<AppId, AppMeta> = {
  finder: {
    id: 'finder', name: 'Finder', menuName: 'Finder', title: 'Finder',
    blurb: 'Projects, experience and files',
    width: 1020, height: 620, minWidth: 520, minHeight: 360, chrome: 'unified', toolbarHeight: 52, offsetX: -24, offsetY: 6,
  },
  notes: {
    id: 'notes', name: 'Notes', menuName: 'Notes', title: 'Notes',
    blurb: 'About Usman, principles and experience',
    width: 940, height: 600, minWidth: 560, minHeight: 380, chrome: 'unified', toolbarHeight: 52, offsetX: 36, offsetY: -12,
  },
  vscode: {
    id: 'vscode', name: 'Visual Studio Code', menuName: 'Code', title: 'usman-workspace',
    blurb: 'Tech stack and contract source',
    width: 1020, height: 660, minWidth: 600, minHeight: 400, chrome: 'unified', toolbarHeight: 35, offsetX: 12, offsetY: 16,
  },
  terminal: {
    id: 'terminal', name: 'Terminal', menuName: 'Terminal', title: 'usman — -zsh — 92×28',
    blurb: 'An interactive zsh shell',
    width: 734, height: 484, minWidth: 460, minHeight: 320, chrome: 'titlebar', toolbarHeight: 52, offsetX: 54, offsetY: 28,
  },
  security: {
    id: 'security', name: 'ChainSec', menuName: 'ChainSec', title: 'ChainSec',
    blurb: 'Smart contract audits and findings',
    width: 980, height: 640, minWidth: 560, minHeight: 420, chrome: 'unified', toolbarHeight: 52, offsetX: -10, offsetY: 4,
  },
  safari: {
    id: 'safari', name: 'Safari', menuName: 'Safari', title: 'Safari',
    blurb: 'usmananwar.me, GitHub and more',
    width: 1000, height: 640, minWidth: 540, minHeight: 380, chrome: 'unified', toolbarHeight: 52, offsetX: 16, offsetY: 4,
  },
  spotify: {
    id: 'spotify', name: 'Spotify', menuName: 'Spotify', title: 'Spotify',
    blurb: 'Usman’s rotation',
    width: 1060, height: 690, minWidth: 580, minHeight: 440, chrome: 'unified', toolbarHeight: 64, offsetX: -14, offsetY: 10,
  },
  resume: {
    id: 'resume', name: 'Preview', menuName: 'Preview', title: 'Usman_Anwar_Resume.pdf',
    blurb: 'Resume.pdf',
    width: 900, height: 700, minWidth: 440, minHeight: 380, chrome: 'unified', toolbarHeight: 52, offsetX: 0, offsetY: -4,
  },
  mail: {
    id: 'mail', name: 'Mail', menuName: 'Mail', title: 'Mail',
    blurb: 'Get in touch with Usman',
    width: 980, height: 620, minWidth: 560, minHeight: 400, chrome: 'unified', toolbarHeight: 52, offsetX: -20, offsetY: 18,
  },
  settings: {
    id: 'settings', name: 'System Settings', menuName: 'System Settings', title: 'System Settings',
    blurb: 'Appearance, wallpaper, Dock and sound',
    width: 760, height: 600, minWidth: 600, minHeight: 420, chrome: 'unified', toolbarHeight: 52, offsetX: 18, offsetY: 0,
  },
  trash: {
    id: 'trash', name: 'Trash', menuName: 'Finder', title: 'Trash',
    blurb: 'Things better left deleted',
    width: 880, height: 480, minWidth: 420, minHeight: 300, chrome: 'unified', toolbarHeight: 52, offsetX: 40, offsetY: 20,
  },
};

export const APP_IDS = Object.keys(APPS) as AppId[];

/** Left-to-right order of the apps pinned in the Dock. Trash sits apart, at the far right. */
export const DOCK_APPS: AppId[] = [
  'finder', 'notes', 'vscode', 'terminal', 'security', 'safari', 'spotify', 'resume', 'mail', 'settings',
];

/** Apps shown in Launchpad and the app switcher. */
export const LAUNCHPAD_APPS: AppId[] = [...DOCK_APPS];

/** Height of the menu bar in px. Mirrors `--menubar-h` in tokens.css. */
export const MENUBAR_HEIGHT = 28;
/** Space the Dock takes at the bottom of the screen, in px. Mirrors `--dock-reserve`. */
export const DOCK_RESERVE = 84;
/** At or below this viewport width the desktop becomes a single full-screen app. */
export const MOBILE_BREAKPOINT = 768;
