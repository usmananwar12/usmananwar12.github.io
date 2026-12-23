import { accentColors, wallpapers } from '../data/wallpapers';
import {
  AccentId,
  AppId,
  OSNotification,
  OverlayId,
  PanelId,
  PowerState,
  ThemeMode,
  WallpaperId,
  WindowBounds,
  WindowState,
} from '../types/os';
import { playSound, SoundName } from '../utils/sound';
import { APP_IDS, APPS, MENUBAR_HEIGHT } from './apps';
import { createStore } from './createStore';

export interface OSState {
  power: PowerState;

  theme: ThemeMode;
  wallpaper: WallpaperId;
  accent: AccentId;
  /** Display brightness, 30–100. */
  brightness: number;
  /** Output volume, 0–100. */
  volume: number;
  soundEnabled: boolean;
  dockMagnification: boolean;
  wifi: boolean;
  bluetooth: boolean;
  focusMode: boolean;

  windows: Record<AppId, WindowState>;
  /** True after a click on the bare desktop: no window is frontmost and the menu bar reads Finder. */
  desktopFocused: boolean;
  overlay: OverlayId | null;
  panel: PanelId | null;
  /** Newest first. */
  notifications: OSNotification[];
}

type Settings = Pick<
  OSState,
  'theme' | 'wallpaper' | 'accent' | 'volume' | 'soundEnabled' | 'dockMagnification'
>;

const SETTINGS_KEY = 'usman-os:settings:v2';
const BASE_Z = 10;

const defaultSettings: Settings = {
  theme: 'dark',
  wallpaper: 'macbook-pro-black',
  accent: 'blue',
  volume: 60,
  soundEnabled: true,
  dockMagnification: true,
};

function loadSettings(): Settings {
  try {
    const raw = window.localStorage.getItem(SETTINGS_KEY);
    if (!raw) return defaultSettings;
    const saved = JSON.parse(raw) as Partial<Settings>;
    const merged = { ...defaultSettings, ...saved };
    if (!wallpapers.some((w) => w.id === merged.wallpaper)) merged.wallpaper = defaultSettings.wallpaper;
    if (!(merged.accent in accentColors)) merged.accent = defaultSettings.accent;
    if (merged.theme !== 'dark' && merged.theme !== 'light') merged.theme = defaultSettings.theme;
    return merged;
  } catch {
    return defaultSettings;
  }
}

function saveSettings(state: OSState) {
  try {
    const settings: Settings = {
      theme: state.theme,
      wallpaper: state.wallpaper,
      accent: state.accent,
      volume: state.volume,
      soundEnabled: state.soundEnabled,
      dockMagnification: state.dockMagnification,
    };
    window.localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    /* private mode or storage full: settings simply do not persist */
  }
}

function createWindows(): Record<AppId, WindowState> {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const windows = {} as Record<AppId, WindowState>;
  APP_IDS.forEach((id) => {
    const app = APPS[id];
    const width = Math.max(Math.min(app.width, vw - 48), Math.min(app.minWidth, vw));
    const height = Math.max(Math.min(app.height, vh - 140), Math.min(app.minHeight, vh));
    windows[id] = {
      id,
      title: app.title,
      isOpen: false,
      isMinimized: false,
      isMaximized: false,
      zIndex: 1,
      x: Math.max(24, Math.round((vw - width) / 2 + app.offsetX)),
      y: Math.max(MENUBAR_HEIGHT + 18, Math.round((vh - height) / 2 - 24 + app.offsetY)),
      width,
      height,
      minWidth: app.minWidth,
      minHeight: app.minHeight,
    };
  });
  return windows;
}

/** Dev and screenshot hooks: ?skip=1&open=finder,notes&theme=light&overlay=launchpad&panel=control-center */
function readUrlOverrides(): Partial<OSState> & { open?: AppId[] } {
  const params = new URLSearchParams(window.location.search);
  const out: Partial<OSState> & { open?: AppId[] } = {};
  if (params.get('skip') === '1') out.power = 'desktop';
  const power = params.get('power');
  if (power) out.power = power as PowerState;
  const theme = params.get('theme');
  if (theme === 'dark' || theme === 'light') out.theme = theme;
  const wallpaper = params.get('wallpaper');
  if (wallpaper && wallpapers.some((w) => w.id === wallpaper)) out.wallpaper = wallpaper as WallpaperId;
  const accent = params.get('accent');
  if (accent && accent in accentColors) out.accent = accent as AccentId;
  const overlay = params.get('overlay');
  if (overlay) out.overlay = overlay as OverlayId;
  const panel = params.get('panel');
  if (panel) out.panel = panel as PanelId;
  const open = params.get('open');
  if (open !== null) out.open = open.split(',').filter((id): id is AppId => id in APPS);
  return out;
}

function createInitialState(): OSState {
  const { open, ...overrides } = readUrlOverrides();
  const windows = createWindows();
  // A first-time visitor lands on Notes ("About Usman"), like the original desktop.
  (open ?? ['notes']).forEach((id, index) => {
    windows[id] = { ...windows[id], isOpen: true, zIndex: BASE_Z + index };
  });
  return {
    power: 'booting',
    ...loadSettings(),
    brightness: 100,
    wifi: true,
    bluetooth: true,
    focusMode: false,
    windows,
    desktopFocused: false,
    overlay: null,
    panel: null,
    notifications: [],
    ...overrides,
  };
}

const store = createStore<OSState>(createInitialState());
let topZ = BASE_Z + APP_IDS.length;
let notificationSeq = 0;

store.subscribe(() => saveSettings(store.get()));

const sound = (name: SoundName) => playSound(name, store.get().soundEnabled, store.get().volume);

function patchWindow(id: AppId, patch: Partial<WindowState>) {
  store.set((s) => ({ windows: { ...s.windows, [id]: { ...s.windows[id], ...patch } } }));
}

/** The frontmost visible window's app, or null when the desktop itself is frontmost. */
export function selectActiveAppId(state: OSState): AppId | null {
  if (state.desktopFocused) return null;
  let best: WindowState | null = null;
  for (const id of APP_IDS) {
    const w = state.windows[id];
    if (w.isOpen && !w.isMinimized && (!best || w.zIndex > best.zIndex)) best = w;
  }
  return best ? best.id : null;
}

/**
 * Subscribe a component to a slice of OS state: `const theme = useOS((s) => s.theme)`.
 * The selector must return a primitive or an object already in the state.
 */
export const useOS = store.use;

/** The frontmost app, or null. */
export const useActiveAppId = () => store.use(selectActiveAppId);

/**
 * Every action the OS supports. Call these from anywhere: `os.openApp('finder')`.
 * They are plain functions, stable forever, and safe to use outside React.
 */
export const os = {
  get: store.get,
  subscribe: store.subscribe,

  // ── Windows ────────────────────────────────────────────────────────────
  /** Launch an app, or bring it back if it is already running or minimized. */
  openApp(id: AppId, payload?: string) {
    const win = store.get().windows[id];
    if (!win.isOpen) sound('open');
    else if (win.isMinimized) sound('restore');
    patchWindow(id, {
      isOpen: true,
      isMinimized: false,
      zIndex: ++topZ,
      payload: payload ?? win.payload,
    });
    store.set({ overlay: null, panel: null, desktopFocused: false });
  },
  /** Bring a window to the front (and out of the Dock if it was minimized). */
  focusWindow(id: AppId) {
    const win = store.get().windows[id];
    if (!win.isMinimized && selectActiveAppId(store.get()) === id) return;
    patchWindow(id, { zIndex: ++topZ, isMinimized: false });
    if (store.get().desktopFocused) store.set({ desktopFocused: false });
  },
  /** Close the window, which also quits the app: its state is discarded. */
  closeWindow(id: AppId) {
    if (!store.get().windows[id].isOpen) return;
    sound('close');
    // A deep link belongs to one launch: the next launch from the Dock starts at the app's default view.
    patchWindow(id, { isOpen: false, isMinimized: false, isMaximized: false, payload: undefined });
  },
  /** Forget a one-shot deep link once the app has acted on it, so the same link works again. */
  clearPayload(id: AppId) {
    if (store.get().windows[id].payload !== undefined) patchWindow(id, { payload: undefined });
  },
  minimizeWindow(id: AppId) {
    const win = store.get().windows[id];
    if (!win.isOpen || win.isMinimized) return;
    sound('minimize');
    patchWindow(id, { isMinimized: true });
  },
  /** Zoom the window to fill the screen, or back to the size it had before. */
  toggleMaximize(id: AppId) {
    patchWindow(id, { isMaximized: !store.get().windows[id].isMaximized });
  },
  setMaximized(id: AppId, isMaximized: boolean) {
    patchWindow(id, { isMaximized });
  },
  /** Move or resize a window. Commit once when a drag ends; do not call per pointer move. */
  updateWindowBounds(id: AppId, bounds: Partial<WindowBounds>) {
    patchWindow(id, bounds);
  },
  setWindowTitle(id: AppId, title: string) {
    if (store.get().windows[id].title !== title) patchWindow(id, { title });
  },
  /** Make the desktop itself frontmost (a click on the wallpaper), or hand focus back to the windows. */
  setDesktopFocused(desktopFocused: boolean) {
    if (store.get().desktopFocused !== desktopFocused) store.set({ desktopFocused });
  },
  /** Close every window. */
  closeAllWindows() {
    store.set((s) => {
      const windows = { ...s.windows };
      APP_IDS.forEach((id) => {
        windows[id] = { ...windows[id], isOpen: false, isMinimized: false, isMaximized: false };
      });
      return { windows };
    });
  },
  /** Minimize every open window, revealing the desktop. */
  minimizeAllWindows() {
    store.set((s) => {
      const windows = { ...s.windows };
      APP_IDS.forEach((id) => {
        if (windows[id].isOpen) windows[id] = { ...windows[id], isMinimized: true };
      });
      return { windows };
    });
  },
  /** Put every window back to its default size and position, keeping which apps are open. */
  resetLayout() {
    const fresh = createWindows();
    store.set((s) => {
      const windows = { ...s.windows };
      APP_IDS.forEach((id) => {
        const { x, y, width, height } = fresh[id];
        windows[id] = { ...windows[id], x, y, width, height, isMaximized: false };
      });
      return { windows };
    });
  },

  // ── Layers ─────────────────────────────────────────────────────────────
  /** Open a full-screen layer, or pass null to close whichever is open. */
  setOverlay(overlay: OverlayId | null) {
    store.set({ overlay, panel: null });
  },
  toggleOverlay(overlay: OverlayId) {
    store.set((s) => ({ overlay: s.overlay === overlay ? null : overlay, panel: null }));
  },
  setPanel(panel: PanelId | null) {
    store.set({ panel });
  },
  togglePanel(panel: PanelId) {
    store.set((s) => ({ panel: s.panel === panel ? null : panel }));
  },

  // ── Appearance and settings ────────────────────────────────────────────
  setTheme(theme: ThemeMode) {
    store.set({ theme });
  },
  toggleTheme() {
    store.set((s) => ({ theme: s.theme === 'dark' ? 'light' : 'dark' }));
  },
  setWallpaper(wallpaper: WallpaperId) {
    store.set({ wallpaper });
  },
  setAccent(accent: AccentId) {
    store.set({ accent });
  },
  setBrightness(brightness: number) {
    store.set({ brightness: Math.max(30, Math.min(100, Math.round(brightness))) });
  },
  setVolume(volume: number) {
    store.set({ volume: Math.max(0, Math.min(100, Math.round(volume))) });
  },
  setSoundEnabled(soundEnabled: boolean) {
    store.set({ soundEnabled });
  },
  toggleSound() {
    store.set((s) => ({ soundEnabled: !s.soundEnabled }));
  },
  setDockMagnification(dockMagnification: boolean) {
    store.set({ dockMagnification });
  },
  toggleDockMagnification() {
    store.set((s) => ({ dockMagnification: !s.dockMagnification }));
  },
  toggleWifi() {
    store.set((s) => ({ wifi: !s.wifi }));
  },
  toggleBluetooth() {
    store.set((s) => ({ bluetooth: !s.bluetooth }));
  },
  toggleFocusMode() {
    store.set((s) => ({ focusMode: !s.focusMode }));
  },

  // ── Power ──────────────────────────────────────────────────────────────
  setPower(power: PowerState) {
    store.set({ power, overlay: null, panel: null });
  },
  lock() {
    sound('lock');
    os.setPower('locked');
  },
  unlock() {
    sound('unlock');
    os.setPower('desktop');
  },
  sleep() {
    os.setPower('sleeping');
  },
  restart() {
    os.closeAllWindows();
    os.setPower('restarting');
  },
  shutDown() {
    os.closeAllWindows();
    os.setPower('shutting-down');
  },

  // ── Notifications ──────────────────────────────────────────────────────
  /** Post a notification: it slides in as a banner, then stays in Notification Center. */
  notify(notification: Pick<OSNotification, 'app' | 'title' | 'body' | 'action'>): string {
    const id = `n${++notificationSeq}`;
    const { focusMode } = store.get();
    if (!focusMode) sound('notification');
    store.set((s) => ({
      notifications: [{ ...notification, id, time: Date.now(), banner: !focusMode }, ...s.notifications],
    }));
    return id;
  },
  /** Take a banner off screen. The notification stays in Notification Center. */
  dismissBanner(id: string) {
    store.set((s) => ({
      notifications: s.notifications.map((n) => (n.id === id ? { ...n, banner: false } : n)),
    }));
  },
  /** Remove a notification entirely. */
  clearNotification(id: string) {
    store.set((s) => ({ notifications: s.notifications.filter((n) => n.id !== id) }));
  },
  clearAllNotifications() {
    store.set({ notifications: [] });
  },

  /** Play a system sound, respecting the mute switch and volume. */
  playSound: sound,
};

declare global {
  interface Window {
    /** Exposed for the console and for screenshot scripts. */
    __os: typeof os;
  }
}

if (typeof window !== 'undefined') window.__os = os;
