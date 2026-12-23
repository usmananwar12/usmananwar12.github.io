import '../styles/menubar.css';
import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { MENUBAR_HEIGHT } from '../os/apps';
import { os, useActiveAppId, useOS } from '../os/store';
import { AppId } from '../types/os';
import { AboutAppPanel } from './menubar/AboutAppPanel';
import { AppleGlyph, BatteryGlyph, ControlCenterGlyph, FocusGlyph, SpotlightGlyph, WifiGlyph } from './menubar/glyphs';
import { useBattery, useIsPhone, useMinuteClock, useWallpaperTopIsBright } from './menubar/hooks';
import { buildAppleMenu, buildAppMenus } from './menubar/menus';
import { PowerAlert } from './menubar/PowerAlert';
import { buildBatteryMenu, buildFocusMenu, buildWifiMenu, wifiNetwork } from './menubar/statusMenus';
import { Menu, MenuEntry } from './ui/Menu';

interface OpenMenu {
  id: string;
  /** Left edge of the title that owns the menu, in viewport px. */
  x: number;
}

const STATUS_MENU_IDS = ['battery', 'wifi', 'focus'];
/** menubar.css styles the two status menus through these labels. */
const MENU_LABELS: Record<string, string> = { battery: 'Battery', wifi: 'Wi-Fi', focus: 'Focus' };
const MENU_MIN_WIDTHS: Record<string, number> = { battery: 236, wifi: 284, focus: 220 };

/** Pressing any title that owns a menu must switch menus, not dismiss the open one first. */
const isMenuTitle = (target: Element) => target.closest('[data-mb-menu]') !== null;

function useIsFullscreen(): boolean {
  const [fullscreen, setFullscreen] = useState(() => document.fullscreenElement !== null);
  useEffect(() => {
    const onChange = () => setFullscreen(document.fullscreenElement !== null);
    document.addEventListener('fullscreenchange', onChange);
    return () => document.removeEventListener('fullscreenchange', onChange);
  }, []);
  return fullscreen;
}

function formatClock(now: Date): { date: string; time: string } {
  const part = (options: Intl.DateTimeFormatOptions) => now.toLocaleDateString('en-US', options);
  const date = `${part({ weekday: 'short' })} ${part({ month: 'short' })} ${now.getDate()}`;
  const time = now.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }).replace(/\s/g, '\u00a0');
  return { date, time };
}

/** Keeps focus and any text selection where they are: a real menu bar never takes either. */
const keepFocus = (e: React.MouseEvent) => e.preventDefault();

export const MenuBar: React.FC = () => {
  const activeId = useActiveAppId();
  const windows = useOS((s) => s.windows);
  const theme = useOS((s) => s.theme);
  const wallpaper = useOS((s) => s.wallpaper);
  const wifi = useOS((s) => s.wifi);
  const focusMode = useOS((s) => s.focusMode);
  const panel = useOS((s) => s.panel);
  const overlay = useOS((s) => s.overlay);
  const power = useOS((s) => s.power);
  const joinedNetwork = wifiNetwork.use((s) => s.joined);
  const battery = useBattery();
  const now = useMinuteClock();
  const isPhone = useIsPhone();
  const isFullscreen = useIsFullscreen();
  const brightBackdrop = useWallpaperTopIsBright(wallpaper);

  const [open, setOpen] = useState<OpenMenu | null>(null);
  const [selection, setSelection] = useState('');
  /** Counts menu openings: menus are rebuilt each time, so items that mirror an app's toolbar are current. */
  const [openings, setOpenings] = useState(0);
  const [aboutApp, setAboutApp] = useState<AppId | null>(null);
  const titleRefs = useRef(new Map<string, HTMLButtonElement>());
  const barRef = useRef<HTMLElement>(null);
  const leftRef = useRef<HTMLElement>(null);
  const closeAbout = useCallback(() => setAboutApp(null), []);

  const appMenus = useMemo(() => {
    const menus = [
      buildAppleMenu(),
      ...buildAppMenus({ activeId, windows, theme, selection, isFullscreen, showAbout: setAboutApp }),
    ];
    // Phones have room for the Apple menu and the app's own menu only.
    return isPhone ? menus.slice(0, 2) : menus;
    // `openings` is listed only to trigger the rebuild.
  }, [activeId, windows, theme, selection, isFullscreen, isPhone, openings]);

  const statusMenus = useMemo<Record<string, MenuEntry[]>>(
    () => ({
      battery: buildBatteryMenu(battery),
      wifi: buildWifiMenu(wifi, joinedNetwork),
      ...(focusMode ? { focus: buildFocusMenu(focusMode) } : null),
    }),
    [battery, wifi, joinedNetwork, focusMode],
  );

  const openId = open?.id ?? null;
  const openItems = openId ? (appMenus.find((m) => m.id === openId)?.items ?? statusMenus[openId]) : undefined;

  const openMenu = useCallback((id: string) => {
    const title = titleRefs.current.get(id);
    if (!title) return;
    setSelection(window.getSelection()?.toString() ?? '');
    setOpenings((n) => n + 1);
    setOpen({ id, x: Math.round(title.getBoundingClientRect().left) });
    if (os.get().panel) os.setPanel(null);
  }, []);

  // A menu that finishes fading must not close the one opened after it.
  const closeMenu = useMemo(() => {
    const id = openId;
    return () => setOpen((current) => (current?.id === id ? null : current));
  }, [openId]);

  // The frontmost app changed under an open menu (or the bar went to phone width): its title is gone.
  useEffect(() => {
    if (openId && !openItems) setOpen(null);
  }, [openId, openItems]);

  // Menus live in a portal above everything, so they must not outlast the desktop
  // (lock, sleep) or sit on top of a layer that opened from the keyboard.
  useEffect(() => {
    if (power !== 'desktop' || overlay || panel) setOpen(null);
    if (power !== 'desktop') setAboutApp(null);
  }, [power, overlay, panel]);

  // An app's menus always win the space: when the titles do not all fit, the status side gives way
  // a step at a time (the date, then the battery, then Wi-Fi), as a narrow Mac display does.
  useLayoutEffect(() => {
    const bar = barRef.current;
    const left = leftRef.current;
    if (!bar || !left) return;
    const fit = () => {
      let step = 0;
      bar.dataset.squeeze = '0';
      while (step < 3 && left.scrollWidth > left.clientWidth + 0.5) bar.dataset.squeeze = String(++step);
    };
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(bar);
    return () => observer.disconnect();
  }, [appMenus, focusMode, isPhone]);

  /** Left and Right walk along the titles while a menu is open. */
  const walkTitles = (dir: 1 | -1) => {
    if (!openId) return;
    const ids = STATUS_MENU_IDS.includes(openId) ? STATUS_MENU_IDS : appMenus.map((m) => m.id);
    const group = ids.filter((id) => titleRefs.current.has(id));
    openMenu(group[(group.indexOf(openId) + dir + group.length) % group.length]);
  };

  /** Props for a title that owns a menu: opens on press, scrubs on hover, toggles from the keyboard. */
  const menuTitle = (id: string) => ({
    ref: (el: HTMLButtonElement | null) => {
      if (el) titleRefs.current.set(id, el);
      else titleRefs.current.delete(id);
    },
    type: 'button' as const,
    'data-mb-menu': id,
    'aria-haspopup': 'menu' as const,
    'aria-expanded': openId === id,
    onMouseDown: keepFocus,
    onPointerDown: (e: React.PointerEvent) => {
      if (e.button !== 0) return;
      if (openId === id) setOpen(null);
      else openMenu(id);
    },
    onPointerEnter: (e: React.PointerEvent) => {
      if (openId && openId !== id && e.pointerType === 'mouse') openMenu(id);
    },
    onClick: (e: React.MouseEvent) => {
      // detail 0: the click came from the keyboard, which never sends a pointerdown.
      if (e.detail !== 0) return;
      if (openId === id) setOpen(null);
      else openMenu(id);
    },
    onKeyDown: (e: React.KeyboardEvent) => {
      if (e.key === 'ArrowDown' && openId !== id) {
        e.preventDefault();
        openMenu(id);
      }
    },
  });

  const itemClass = (base: string, isOpen: boolean) => `mb-item ${base} ${isOpen ? 'is-open' : ''}`;
  const clock = formatClock(now);
  const batteryPercent = Math.round(battery.level * 100);
  // Dark appearance always draws a dark bar; light appearance follows the wallpaper.
  const tone = theme === 'light' && brightBackdrop ? 'on-light' : 'on-dark';

  return (
    <>
      <header ref={barRef} className="macos-menubar" data-tone={tone}>
        <nav ref={leftRef} className="mb-left" aria-label="Menu bar">
          {appMenus.map((m) =>
            m.id === 'apple' ? (
              <button key="apple" {...menuTitle('apple')} className={itemClass('mb-apple', openId === 'apple')} aria-label="Apple menu">
                <AppleGlyph />
              </button>
            ) : (
              <button
                key={m.id}
                {...menuTitle(m.id)}
                className={itemClass(m.id === 'app' ? 'mb-title mb-app-name' : 'mb-title', openId === m.id)}
              >
                {m.title}
              </button>
            ),
          )}
        </nav>

        <div className="mb-right">
          {!isPhone && (
            <>
              <button
                {...menuTitle('battery')}
                className={itemClass('mb-status mb-battery', openId === 'battery')}
                aria-label={`Battery, ${batteryPercent}%${battery.charging ? ', charging' : ''}`}
              >
                <BatteryGlyph level={battery.level} charging={battery.charging} />
              </button>
              <button
                {...menuTitle('wifi')}
                className={itemClass('mb-status mb-wifi', openId === 'wifi')}
                aria-label={wifi ? `Wi-Fi, connected to ${joinedNetwork}` : 'Wi-Fi, off'}
              >
                <WifiGlyph on={wifi} />
              </button>
            </>
          )}
          {/* Spotlight stays on a phone's bar: with no keyboard shortcut, this is the only way in. */}
          <button
            type="button"
            className={itemClass('mb-status mb-spotlight', overlay === 'spotlight')}
            aria-label="Spotlight Search"
            onMouseDown={keepFocus}
            onClick={() => os.toggleOverlay('spotlight')}
          >
            <SpotlightGlyph />
          </button>
          {focusMode && (
            <button {...menuTitle('focus')} className={itemClass('mb-status mb-focus', openId === 'focus')} aria-label="Focus, Do Not Disturb is on">
              <FocusGlyph />
            </button>
          )}
          <button
            type="button"
            className={itemClass('mb-status', panel === 'control-center')}
            data-panel-toggle="control-center"
            aria-label="Control Center"
            aria-expanded={panel === 'control-center'}
            onMouseDown={keepFocus}
            onClick={() => os.togglePanel('control-center')}
          >
            <ControlCenterGlyph />
          </button>
          <button
            type="button"
            className={itemClass('mb-clock', panel === 'notification-center')}
            data-panel-toggle="notification-center"
            aria-label={`${clock.date}, ${clock.time}. Notification Center`}
            aria-expanded={panel === 'notification-center'}
            onMouseDown={keepFocus}
            onClick={() => os.togglePanel('notification-center')}
          >
            <span className="mb-clock-date">{clock.date}</span>
            <span className="mb-clock-time">{clock.time}</span>
          </button>
        </div>
      </header>

      {open && openItems && (
        <Menu
          key={open.id}
          items={openItems}
          x={open.x}
          y={MENUBAR_HEIGHT}
          onClose={closeMenu}
          ignoreOutside={isMenuTitle}
          onSideways={walkTitles}
          label={MENU_LABELS[open.id] ?? appMenus.find((m) => m.id === open.id)?.title}
          minWidth={MENU_MIN_WIDTHS[open.id]}
        />
      )}

      {aboutApp && <AboutAppPanel key={aboutApp} appId={aboutApp} onClose={closeAbout} />}
      <PowerAlert />
    </>
  );
};
