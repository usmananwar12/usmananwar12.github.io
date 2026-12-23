import './styles/shell.css';
import React, { lazy, Suspense, useEffect } from 'react';
import { AboutMacModal } from './components/AboutMacModal';
import { AppSwitcher } from './components/AppSwitcher';
import { ControlCenter } from './components/ControlCenter';
import { DesktopWidgets } from './components/DesktopWidgets';
import { Dock } from './components/Dock';
import { Launchpad } from './components/Launchpad';
import { MenuBar } from './components/MenuBar';
import { MissionControl } from './components/MissionControl';
import { NotificationBanners } from './components/NotificationBanners';
import { NotificationCenter } from './components/NotificationCenter';
import { PowerLayer } from './components/PowerLayer';
import { Spotlight } from './components/Spotlight';
import { Wallpaper } from './components/Wallpaper';
import { WindowFrame } from './components/WindowFrame';
import { accentColors } from './data/wallpapers';
import { APP_IDS } from './os/apps';
import { os, useActiveAppId, useOS } from './os/store';
import { AppId, WindowState } from './types/os';

// Each app is its own chunk: the lock screen paints without waiting for VS Code's tokenizer.
const loaders = {
  finder: () => import('./apps/FinderApp').then((m) => ({ default: m.FinderApp })),
  notes: () => import('./apps/NotesApp').then((m) => ({ default: m.NotesApp })),
  vscode: () => import('./apps/VSCodeApp').then((m) => ({ default: m.VSCodeApp })),
  terminal: () => import('./apps/TerminalApp').then((m) => ({ default: m.TerminalApp })),
  security: () => import('./apps/SecurityApp').then((m) => ({ default: m.SecurityApp })),
  safari: () => import('./apps/SafariApp').then((m) => ({ default: m.SafariApp })),
  spotify: () => import('./apps/SpotifyApp').then((m) => ({ default: m.SpotifyApp })),
  resume: () => import('./apps/ResumeApp').then((m) => ({ default: m.ResumeApp })),
  mail: () => import('./apps/MailApp').then((m) => ({ default: m.MailApp })),
  settings: () => import('./apps/SettingsApp').then((m) => ({ default: m.SettingsApp })),
  trash: () => import('./apps/TrashApp').then((m) => ({ default: m.TrashApp })),
};

const FinderApp = lazy(loaders.finder);
const NotesApp = lazy(loaders.notes);
const VSCodeApp = lazy(loaders.vscode);
const TerminalApp = lazy(loaders.terminal);
const SecurityApp = lazy(loaders.security);
const SafariApp = lazy(loaders.safari);
const SpotifyApp = lazy(loaders.spotify);
const ResumeApp = lazy(loaders.resume);
const MailApp = lazy(loaders.mail);
const SettingsApp = lazy(loaders.settings);
const TrashApp = lazy(loaders.trash);

/** Fetch every app while the visitor is still on the lock screen, so a launch never waits on the network. */
function preloadApps() {
  const run = () => APP_IDS.forEach((id) => void loaders[id]());
  if ('requestIdleCallback' in window) window.requestIdleCallback(run, { timeout: 2500 });
  else setTimeout(run, 1200);
}

const focusSafari = () => os.focusWindow('safari');

/** The contents of each app's window. Props here are a fixed contract with the apps. */
function renderApp(win: WindowState, isActive: boolean): React.ReactNode {
  switch (win.id) {
    case 'finder':
      return <FinderApp payload={win.payload} onOpenApp={os.openApp} />;
    case 'notes':
      return <NotesApp payload={win.payload} />;
    case 'vscode':
      return <VSCodeApp payload={win.payload} />;
    case 'terminal':
      return <TerminalApp onOpenApp={os.openApp} onSetTheme={os.setTheme} />;
    case 'security':
      return <SecurityApp />;
    case 'safari':
      return <SafariApp isActive={isActive} onFocus={focusSafari} />;
    case 'spotify':
      return <SpotifyApp />;
    case 'resume':
      return <ResumeApp />;
    case 'mail':
      return <MailApp payload={win.payload} />;
    case 'settings':
      return <SettingsApp />;
    case 'trash':
      return <TrashApp />;
  }
}

const AppWindow: React.FC<{ id: AppId; isActive: boolean }> = React.memo(({ id, isActive }) => {
  const win = useOS((s) => s.windows[id]);
  return (
    <WindowFrame win={win} isActive={isActive}>
      <Suspense fallback={null}>{renderApp(win, isActive)}</Suspense>
    </WindowFrame>
  );
});

const WindowLayer: React.FC = () => {
  const activeAppId = useActiveAppId();
  return (
    <>
      {APP_IDS.map((id) => (
        <AppWindow key={id} id={id} isActive={activeAppId === id} />
      ))}
    </>
  );
};

const Desktop: React.FC<{ interactive: boolean; asleep: boolean }> = React.memo(({ interactive, asleep }) => {
  // Lets shell.css choreograph across areas: e.g. the menu bar steps aside for Launchpad.
  const overlay = useOS((s) => s.overlay);
  return (
    <div
      className={`macos-desktop-shell ${interactive ? '' : 'is-behind-lock'} ${asleep ? 'is-asleep' : ''}`}
      data-overlay={overlay ?? undefined}
      inert={!interactive}
    >
      <Wallpaper />
      <MenuBar />

      <main className="desktop-stage">
        <DesktopWidgets />
        <WindowLayer />
      </main>

      <Dock />

      <ControlCenter />
      <NotificationCenter />
      <NotificationBanners />

      <MissionControl />
      <Launchpad />
      <AppSwitcher />
      <Spotlight />
      <AboutMacModal />
    </div>
  );
});

/** Display brightness: a dimming film over everything, so no filter breaks backdrop blur. */
const BrightnessFilm: React.FC = () => {
  const brightness = useOS((s) => s.brightness);
  return <div className="os-brightness" style={{ opacity: ((100 - brightness) / 100) * 0.82 }} aria-hidden="true" />;
};

export function App() {
  const power = useOS((s) => s.power);
  const theme = useOS((s) => s.theme);
  const accent = useOS((s) => s.accent);

  useEffect(preloadApps, []);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);

  useEffect(() => {
    const a = accentColors[accent];
    document.documentElement.style.setProperty('--accent', a.value);
    document.documentElement.style.setProperty('--accent-rgb', a.rgb);
  }, [accent]);

  // The desktop stays mounted behind the lock screen and through sleep, so
  // locking never loses a window, a Terminal session or the song that is playing.
  // Restart and shut down keep it until the display has faded to black.
  const desktopMounted = power !== 'booting' && power !== 'off';
  const displayDark = power === 'sleeping' || power === 'restarting' || power === 'shutting-down';

  return (
    <>
      {desktopMounted && <Desktop interactive={power === 'desktop'} asleep={displayDark} />}
      <PowerLayer />
      <BrightnessFilm />
    </>
  );
}

export default App;
