import React from 'react';
import {
  ArrowUpRight,
  Check,
  Headphones,
  Keyboard,
  Lock,
  Play,
  Sun,
  Volume1,
  Volume2,
  Wifi,
} from 'lucide-react';
import { AppIcon } from '../../components/AppIcons';
import { wifiNetwork } from '../../components/menubar/statusMenus';
import { profile } from '../../data/portfolio';
import { accentColors, wallpapers, WallpaperOption } from '../../data/wallpapers';
import { APPS } from '../../os/apps';
import { os, useOS } from '../../os/store';
import { AccentId, AppId, ThemeMode } from '../../types/os';
import { Group, PopUp, PushButton, Row, Segmented, Slider, Switch, Value } from './controls';
import { PaneIcon, prefs, Route, SidebarIconSize } from './registry';

export interface PaneProps {
  /** Push a page inside the current pane, or jump to another pane. */
  go: (route: Route) => void;
}

/* ── Shared pieces ──────────────────────────────────────────────────────── */

/** The lead card of a pane that has one master switch: icon, name, a line of explanation, the switch. */
const MasterSwitch: React.FC<{
  icon: React.ReactNode;
  title: string;
  description: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}> = ({ icon, title, description, checked, onChange }) => (
  <div className="set-group">
    <div className="set-row is-master">
      <span className="set-row-icon">{icon}</span>
      <span className="set-row-text">
        <span className="set-row-label">{title}</span>
        <span className="set-row-sub">{description}</span>
      </span>
      <span className="set-row-control">
        <Switch checked={checked} onChange={onChange} label={title} />
      </span>
    </div>
  </div>
);

const wallpaperName = (wp: WallpaperOption) => wp.name.replace(/\s*\(Live\)$/, '');

/** A miniature of this Mac with the current wallpaper on its screen. */
const MacMiniature: React.FC<{ lid?: boolean }> = ({ lid = true }) => {
  const wallpaperId = useOS((s) => s.wallpaper);
  const wp = wallpapers.find((w) => w.id === wallpaperId) ?? wallpapers[0];
  return (
    <div className={`set-mac ${lid ? '' : 'is-display'}`} aria-hidden="true">
      <div className="set-mac-screen" style={{ background: wp.previewStyle }}>
        <span className="set-mac-notch" />
      </div>
      {lid && <div className="set-mac-base" />}
    </div>
  );
};

/* ── Account ────────────────────────────────────────────────────────────── */

const LINKS = [
  { label: 'Website', value: profile.url.replace(/^https?:\/\//, ''), href: profile.url },
  { label: 'GitHub', value: '@usmananwar11', href: profile.links.github },
  { label: 'GitHub (Alt)', value: '@usmananwar12', href: profile.links.githubAlt },
  { label: 'LinkedIn', value: 'in/musman-anwar', href: profile.links.linkedin },
  { label: 'X', value: '@Usman_Anwar9957', href: profile.links.x },
  { label: 'Telegram', value: '@usmananwar9957', href: profile.links.telegram },
];

export const AccountPane: React.FC<PaneProps> = () => (
  <>
    <div className="set-hero">
      <img className="set-hero-avatar" src={profile.avatar} alt="" draggable={false} />
      <h2>{profile.name}</h2>
      <p>{profile.links.email}</p>
    </div>
    <Group>
      <Row label="Role">
        <Value>{profile.role}</Value>
      </Row>
      <Row label="Company">
        <Value>{profile.company}</Value>
      </Row>
      <Row label="Location">
        <Value>{profile.location}</Value>
      </Row>
      <Row label="Education">
        <Value>{profile.education}</Value>
      </Row>
    </Group>
    <Group title="Elsewhere">
      {LINKS.map((link) => (
        <a key={link.label} className="set-row is-link" href={link.href} target="_blank" rel="noopener noreferrer">
          <span className="set-row-text">
            <span className="set-row-label">{link.label}</span>
          </span>
          <span className="set-row-control">
            <Value>{link.value}</Value>
          </span>
          <ArrowUpRight className="set-row-chevron" size={14} strokeWidth={2.2} aria-hidden="true" />
        </a>
      ))}
    </Group>
    <Group>
      <Row label="Contact" sub="Write to Usman from the Mail app.">
        <PushButton onClick={() => os.openApp('mail')}>Open Mail</PushButton>
      </Row>
    </Group>
  </>
);

/* ── Wi-Fi ──────────────────────────────────────────────────────────────── */

export const WifiPane: React.FC<PaneProps> = () => {
  const wifi = useOS((s) => s.wifi);
  const network = wifiNetwork.use((s) => s.joined);
  const askNetworks = prefs.use((p) => p.askToJoinNetworks);
  const askHotspots = prefs.use((p) => p.askToJoinHotspots);
  return (
    <>
      <MasterSwitch
        icon={<PaneIcon id="wifi" size={28} />}
        title="Wi-Fi"
        description="Set up Wi-Fi to wirelessly connect your Mac to the internet. Turn on Wi-Fi, then choose a network to join."
        checked={wifi}
        onChange={os.toggleWifi}
      />
      {wifi && (
        <>
          <Group>
            <Row
              label={network}
              sub={
                <span className="set-status">
                  <i className="set-status-dot" /> Connected
                </span>
              }
            >
              <Lock size={12} strokeWidth={2.4} className="set-muted-glyph" aria-hidden="true" />
              <Wifi size={15} strokeWidth={2.4} className="set-muted-glyph" aria-hidden="true" />
            </Row>
          </Group>
          <Group>
            <Row
              label="Ask to join networks"
              sub="Known networks will be joined automatically. If no known networks are available, you will have to manually select a network."
            >
              <Switch checked={askNetworks} onChange={(v) => prefs.set({ askToJoinNetworks: v })} label="Ask to join networks" />
            </Row>
            <Row
              label="Ask to join hotspots"
              sub="Allow this Mac to automatically discover nearby personal hotspots when no Wi-Fi network is available."
            >
              <Switch checked={askHotspots} onChange={(v) => prefs.set({ askToJoinHotspots: v })} label="Ask to join hotspots" />
            </Row>
          </Group>
        </>
      )}
    </>
  );
};

/* ── Bluetooth ──────────────────────────────────────────────────────────── */

const DEVICES = [
  { name: 'Magic Keyboard', icon: <Keyboard size={18} strokeWidth={1.8} /> },
  { name: `${profile.shortName}’s AirPods Pro`, icon: <Headphones size={18} strokeWidth={1.8} /> },
];

export const BluetoothPane: React.FC<PaneProps> = () => {
  const bluetooth = useOS((s) => s.bluetooth);
  const devices = prefs.use((p) => p.devices);
  return (
    <>
      <section className="set-section">
        <MasterSwitch
          icon={<PaneIcon id="bluetooth" size={28} />}
          title="Bluetooth"
          description="Connect to accessories you can use for activities such as streaming music, typing and gaming."
          checked={bluetooth}
          onChange={os.toggleBluetooth}
        />
        {bluetooth && (
          <p className="set-section-footer">
            This Mac is discoverable as “{profile.hostname}” while Bluetooth Settings is open.
          </p>
        )}
      </section>
      {bluetooth && (
        <Group title="My Devices">
          {DEVICES.map((device) => {
            const connected = !!devices[device.name];
            return (
              <Row key={device.name} icon={device.icon} label={device.name} sub={connected ? 'Connected' : 'Not Connected'}>
                <PushButton onClick={() => prefs.set((p) => ({ devices: { ...p.devices, [device.name]: !connected } }))}>
                  {connected ? 'Disconnect' : 'Connect'}
                </PushButton>
              </Row>
            );
          })}
        </Group>
      )}
    </>
  );
};

/* ── General ────────────────────────────────────────────────────────────── */

export const GeneralPane: React.FC<PaneProps> = ({ go }) => (
  <>
    <div className="set-hero">
      <PaneIcon id="general" size={56} />
      <h2>General</h2>
      <p>
        Manage your overall setup and preferences for Mac, such as software updates, window layout and more.
      </p>
    </div>
    <Group>
      <Row label="About" onOpen={() => go('general/about')} />
      <Row label="Software Update" onOpen={() => go('general/software-update')} />
    </Group>
    <Group>
      <Row label="Window layout" sub="Put every window back to its default size and position.">
        <PushButton onClick={os.resetLayout}>Reset</PushButton>
      </Row>
    </Group>
  </>
);

export const AboutPane: React.FC<PaneProps> = () => {
  const specs = profile.macSpecs;
  const [model, variant] = specs.model.split(' · ');
  return (
    <>
      <div className="set-hero">
        <MacMiniature />
        <h2>{model}</h2>
        {variant && <p>{variant}</p>}
      </div>
      <Group>
        <Row label="Name">
          <Value>{profile.hostname}</Value>
        </Row>
        <Row label="Chip">
          <Value>{specs.chip}</Value>
        </Row>
        <Row label="Memory">
          <Value>{specs.memory}</Value>
        </Row>
        <Row label="Serial number">
          <Value>{specs.serial}</Value>
        </Row>
        <Row label="Education">
          <Value>{specs.education}</Value>
        </Row>
        <Row label="Company">
          <Value>{specs.company}</Value>
        </Row>
      </Group>
      <Group title="macOS">
        <Row icon={<AppIcon id="settings" size={26} />} label={specs.os}>
          <PushButton onClick={() => os.setOverlay('about-mac')}>More Info…</PushButton>
        </Row>
      </Group>
    </>
  );
};

export const SoftwareUpdatePane: React.FC<PaneProps> = () => {
  const checked = new Date().toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
  return (
    <>
      <Group>
        <Row label="Automatic Updates">
          <Value>On</Value>
        </Row>
      </Group>
      <Group>
        <Row
          icon={<AppIcon id="settings" size={34} />}
          label={profile.macSpecs.os}
          sub={`Your Mac is up to date. Last checked: Today at ${checked}`}
        />
      </Group>
    </>
  );
};

/* ── Appearance ─────────────────────────────────────────────────────────── */

const ThemeThumb: React.FC<{ mode: ThemeMode }> = ({ mode }) => {
  const light = mode === 'light';
  return (
    <svg className="set-theme-art" viewBox="0 0 67 44" aria-hidden="true">
      <defs>
        <linearGradient id={`set-th-${mode}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor={light ? '#a9cbf7' : '#243a66'} />
          <stop offset="1" stopColor={light ? '#5f9be6' : '#0c1630'} />
        </linearGradient>
      </defs>
      <rect width="67" height="44" fill={`url(#set-th-${mode})`} />
      <rect x="0" y="0" width="67" height="4.5" fill={light ? 'rgba(255,255,255,0.5)' : 'rgba(0,0,0,0.35)'} />
      <rect x="13" y="10.5" width="60" height="40" rx="3.6" fill={light ? '#f6f6f6' : '#2b2b2d'} />
      <path d="M13 14.1a3.6 3.6 0 0 1 3.6-3.6H30V44H13z" fill={light ? '#e3e3e6' : '#3a3a3d'} />
      <circle cx="17.6" cy="14.8" r="1.35" fill="#ff5f57" />
      <circle cx="21.6" cy="14.8" r="1.35" fill="#febc2e" />
      <circle cx="25.6" cy="14.8" r="1.35" fill="#28c840" />
      <rect x="16" y="20" width="11" height="3" rx="1.5" fill="var(--accent)" />
      <rect x="16" y="25.5" width="9" height="2.2" rx="1.1" fill={light ? 'rgba(0,0,0,0.16)' : 'rgba(255,255,255,0.2)'} />
      <rect x="16" y="30" width="10" height="2.2" rx="1.1" fill={light ? 'rgba(0,0,0,0.16)' : 'rgba(255,255,255,0.2)'} />
      <rect x="34" y="19" width="26" height="3" rx="1.5" fill={light ? 'rgba(0,0,0,0.3)' : 'rgba(255,255,255,0.5)'} />
      <rect x="34" y="25" width="33" height="2.2" rx="1.1" fill={light ? 'rgba(0,0,0,0.12)' : 'rgba(255,255,255,0.16)'} />
      <rect x="34" y="29.6" width="33" height="2.2" rx="1.1" fill={light ? 'rgba(0,0,0,0.12)' : 'rgba(255,255,255,0.16)'} />
      <rect x="34" y="34.2" width="22" height="2.2" rx="1.1" fill={light ? 'rgba(0,0,0,0.12)' : 'rgba(255,255,255,0.16)'} />
    </svg>
  );
};

const THEMES: { id: ThemeMode; label: string }[] = [
  { id: 'light', label: 'Light' },
  { id: 'dark', label: 'Dark' },
];

const ICON_SIZES: { id: SidebarIconSize; label: string }[] = [
  { id: 'small', label: 'Small' },
  { id: 'medium', label: 'Medium' },
  { id: 'large', label: 'Large' },
];

export const AppearancePane: React.FC<PaneProps> = () => {
  const theme = useOS((s) => s.theme);
  const accent = useOS((s) => s.accent);
  const iconSize = prefs.use((p) => p.sidebarIconSize);
  return (
    <>
      <Group>
        <Row label="Appearance">
          <div className="set-themes" role="radiogroup" aria-label="Appearance">
            {THEMES.map((option) => (
              <button
                key={option.id}
                type="button"
                role="radio"
                aria-checked={theme === option.id}
                className={`set-theme ${theme === option.id ? 'is-selected' : ''}`}
                onClick={() => os.setTheme(option.id)}
              >
                <span className="set-theme-frame">
                  <ThemeThumb mode={option.id} />
                </span>
                <span className="set-theme-label">{option.label}</span>
              </button>
            ))}
          </div>
        </Row>
        <Row label="Accent color">
          <div className="set-accents">
            <div className="set-accent-dots" role="radiogroup" aria-label="Accent color">
              {(Object.keys(accentColors) as AccentId[]).map((id) => (
                <button
                  key={id}
                  type="button"
                  role="radio"
                  aria-checked={accent === id}
                  aria-label={accentColors[id].label}
                  title={accentColors[id].label}
                  className={`set-accent ${accent === id ? 'is-selected' : ''}`}
                  style={{ '--dot': accentColors[id].value } as React.CSSProperties}
                  onClick={() => os.setAccent(id)}
                />
              ))}
            </div>
            <span className="set-accent-name">{accentColors[accent].label}</span>
          </div>
        </Row>
        <Row label="Sidebar icon size">
          <Segmented
            label="Sidebar icon size"
            options={ICON_SIZES}
            value={iconSize}
            onChange={(sidebarIconSize) => prefs.set({ sidebarIconSize })}
          />
        </Row>
      </Group>
    </>
  );
};

/* ── Control Center ─────────────────────────────────────────────────────── */

const MODULES: { id: 'wifi' | 'bluetooth' | 'focus' | 'sound' | 'displays'; label: string }[] = [
  { id: 'wifi', label: 'Wi-Fi' },
  { id: 'bluetooth', label: 'Bluetooth' },
  { id: 'focus', label: 'Focus' },
  { id: 'sound', label: 'Sound' },
  { id: 'displays', label: 'Display' },
];

const MODULE_OPTIONS = ['Show in Menu Bar', 'Don’t Show in Menu Bar'];

export const ControlCenterPane: React.FC<PaneProps> = () => {
  const modules = prefs.use((p) => p.menuBarModules);
  return (
    <>
      <Group>
        <Row label="Control Center" sub="Wi-Fi, Bluetooth, Focus, display brightness, sound and what is playing, in one place.">
          <PushButton onClick={() => os.setPanel('control-center')}>Open</PushButton>
        </Row>
      </Group>
      <Group
        title="Control Center Modules"
        footer="These modules are always visible in Control Center. You can choose when they should also show in the menu bar."
      >
        {MODULES.map((module) => (
          <Row key={module.id} icon={<PaneIcon id={module.id} size={24} />} label={module.label}>
            <PopUp
              label={module.label}
              options={MODULE_OPTIONS}
              value={modules[module.id] ?? MODULE_OPTIONS[module.id === 'wifi' ? 0 : 1]}
              onChange={(value) => prefs.set((p) => ({ menuBarModules: { ...p.menuBarModules, [module.id]: value } }))}
            />
          </Row>
        ))}
      </Group>
    </>
  );
};

/* ── Desktop & Dock ─────────────────────────────────────────────────────── */

export const DesktopDockPane: React.FC<PaneProps> = () => {
  const magnification = useOS((s) => s.dockMagnification);
  return (
    <>
      <Group title="Dock">
        <Row label="Magnification" sub="Icons grow under the pointer as it moves along the Dock.">
          <Switch checked={magnification} onChange={os.setDockMagnification} label="Magnification" />
        </Row>
        <Row label="Position on screen">
          <Value>Bottom</Value>
        </Row>
        <Row label="Minimize windows using">
          <Value>Genie Effect</Value>
        </Row>
        <Row label="Double-click a window’s title bar to">
          <Value>Zoom</Value>
        </Row>
      </Group>
      <Group title="Mission Control" footer="Mission Control shows an overview of your open windows, arranged in a unified view.">
        <Row label="Mission Control">
          <span className="set-keycap">F3</span>
          <PushButton onClick={() => os.setOverlay('mission-control')}>Open</PushButton>
        </Row>
        <Row label="Launchpad">
          <span className="set-keycap">F4</span>
          <PushButton onClick={() => os.setOverlay('launchpad')}>Open</PushButton>
        </Row>
      </Group>
    </>
  );
};

/* ── Displays ───────────────────────────────────────────────────────────── */

export const DisplaysPane: React.FC<PaneProps> = () => {
  const brightness = useOS((s) => s.brightness);
  const autoBrightness = prefs.use((p) => p.autoBrightness);
  const trueTone = prefs.use((p) => p.trueTone);
  return (
    <>
      <div className="set-hero is-compact">
        <MacMiniature lid={false} />
        <p>Built-in Display</p>
      </div>
      <Group>
        <Row label="Brightness">
          <div className="set-slider-row">
            <Sun size={12} strokeWidth={2.4} aria-hidden="true" />
            <Slider label="Brightness" value={brightness} min={30} max={100} onChange={os.setBrightness} />
            <Sun size={17} strokeWidth={2.2} aria-hidden="true" />
          </div>
        </Row>
        <Row label="Automatically adjust brightness">
          <Switch checked={autoBrightness} onChange={(v) => prefs.set({ autoBrightness: v })} label="Automatically adjust brightness" />
        </Row>
        <Row
          label="True Tone"
          sub="Automatically adapt display to make colors appear consistent in different ambient lighting conditions."
        >
          <Switch checked={trueTone} onChange={(v) => prefs.set({ trueTone: v })} label="True Tone" />
        </Row>
      </Group>
      <Group>
        <Row label="Color profile">
          <Value>Color LCD</Value>
        </Row>
        <Row label="Refresh rate">
          <Value>ProMotion</Value>
        </Row>
      </Group>
    </>
  );
};

/* ── Wallpaper ──────────────────────────────────────────────────────────── */

const WallpaperGrid: React.FC<{ items: WallpaperOption[]; current: string }> = ({ items, current }) => (
  <div className="set-wp-grid" role="radiogroup">
    {items.map((wp) => (
      <button
        key={wp.id}
        type="button"
        role="radio"
        aria-checked={current === wp.id}
        className={`set-wp ${current === wp.id ? 'is-selected' : ''}`}
        title={wp.subtitle}
        onClick={() => os.setWallpaper(wp.id)}
      >
        <span className="set-wp-thumb" style={{ background: wp.previewStyle }}>
          {wp.kind === 'live' && (
            <span className="set-wp-live" aria-label="Live wallpaper">
              <Play size={8} strokeWidth={0} fill="currentColor" />
            </span>
          )}
        </span>
        <span className="set-wp-name">{wallpaperName(wp)}</span>
      </button>
    ))}
  </div>
);

export const WallpaperPane: React.FC<PaneProps> = () => {
  const currentId = useOS((s) => s.wallpaper);
  const current = wallpapers.find((w) => w.id === currentId) ?? wallpapers[0];
  const pictures = wallpapers.filter((w) => w.kind === 'image');
  const live = wallpapers.filter((w) => w.kind === 'live');
  return (
    <>
      <div className="set-group">
        <div className="set-wp-current">
          <span key={current.id} className="set-wp-preview" style={{ background: current.previewStyle }} />
          <span className="set-row-text">
            <span className="set-wp-current-name">{wallpaperName(current)}</span>
            <span className="set-row-sub">{current.subtitle}</span>
            <span className="set-row-sub">{current.kind === 'live' ? 'Live wallpaper' : 'Picture'}</span>
          </span>
        </div>
      </div>
      <section className="set-section">
        <h3 className="set-section-title">Pictures</h3>
        <WallpaperGrid items={pictures} current={currentId} />
      </section>
      <section className="set-section">
        <h3 className="set-section-title">Live Wallpapers</h3>
        <WallpaperGrid items={live} current={currentId} />
      </section>
    </>
  );
};

/* ── Sound ──────────────────────────────────────────────────────────────── */

export const SoundPane: React.FC<PaneProps> = () => {
  const volume = useOS((s) => s.volume);
  const soundEnabled = useOS((s) => s.soundEnabled);
  const feedback = prefs.use((p) => p.volumeFeedback);
  return (
    <>
      <Group title="Sound Effects">
        <Row label="Play user interface sound effects">
          <Switch checked={soundEnabled} onChange={os.setSoundEnabled} label="Play user interface sound effects" />
        </Row>
        <Row label="Play feedback when volume is changed">
          <Switch checked={feedback} onChange={(v) => prefs.set({ volumeFeedback: v })} label="Play feedback when volume is changed" />
        </Row>
      </Group>
      <Group title="Output">
        <Row label="MacBook Pro Speakers" sub="Built-in">
          <Check size={14} strokeWidth={2.8} className="set-accent-glyph" aria-label="Selected" />
        </Row>
        <Row label="Output volume">
          <div className="set-slider-row">
            <Volume1 size={15} strokeWidth={2.2} aria-hidden="true" />
            <Slider
              label="Output volume"
              value={volume}
              min={0}
              max={100}
              onChange={os.setVolume}
              onCommit={() => {
                if (prefs.get().volumeFeedback) os.playSound('volume');
              }}
            />
            <Volume2 size={16} strokeWidth={2.2} aria-hidden="true" />
          </div>
        </Row>
      </Group>
    </>
  );
};

/* ── Notifications ──────────────────────────────────────────────────────── */

const NOTIFYING_APPS: AppId[] = ['mail', 'notes', 'finder', 'security', 'terminal', 'spotify'];

export const NotificationsPane: React.FC<PaneProps> = ({ go }) => {
  const count = useOS((s) => s.notifications.length);
  const focusMode = useOS((s) => s.focusMode);
  const whenSleeping = prefs.use((p) => p.notifyWhenSleeping);
  const previews = prefs.use((p) => p.showPreviews);
  return (
    <>
      <Group title="Notification Center">
        <Row label="Show previews">
          <PopUp
            label="Show previews"
            options={['Always', 'When Unlocked', 'Never']}
            value={previews}
            onChange={(showPreviews) => prefs.set({ showPreviews })}
          />
        </Row>
        <Row label="Allow notifications when the display is sleeping">
          <Switch checked={whenSleeping} onChange={(v) => prefs.set({ notifyWhenSleeping: v })} label="Allow notifications when the display is sleeping" />
        </Row>
        <Row label="Notification Center" sub={count === 0 ? 'No Notifications' : `${count} notification${count === 1 ? '' : 's'}`}>
          {count > 0 && <PushButton onClick={os.clearAllNotifications}>Clear All</PushButton>}
          <PushButton onClick={() => os.setPanel('notification-center')}>Open</PushButton>
        </Row>
      </Group>
      {focusMode && (
        <Group>
          <Row icon={<PaneIcon id="focus" size={24} />} label="Do Not Disturb is on" sub="Banners and notification sounds are silenced.">
            <PushButton onClick={() => go('focus')}>Focus Settings…</PushButton>
          </Row>
        </Group>
      )}
      <Group title="Application Notifications">
        {NOTIFYING_APPS.map((id) => (
          <Row key={id} icon={<AppIcon id={id} size={26} />} label={APPS[id].name} sub="Banners, Sounds, Badges" />
        ))}
      </Group>
    </>
  );
};

/* ── Focus ──────────────────────────────────────────────────────────────── */

export const FocusPane: React.FC<PaneProps> = () => {
  const focusMode = useOS((s) => s.focusMode);
  const share = prefs.use((p) => p.shareFocus);
  return (
    <>
      <MasterSwitch
        icon={<PaneIcon id="focus" size={28} />}
        title="Do Not Disturb"
        description="Silences notification banners and their sounds. Notifications still collect in Notification Center."
        checked={focusMode}
        onChange={os.toggleFocusMode}
      />
      <Group>
        <Row
          label="Share across devices"
          sub="Turning a Focus on for this device will turn it on for all of your devices."
        >
          <Switch checked={share} onChange={(v) => prefs.set({ shareFocus: v })} label="Share across devices" />
        </Row>
      </Group>
    </>
  );
};
