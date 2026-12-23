import React from 'react';
import { profile } from '../../data/portfolio';
import { createStore } from '../../os/createStore';
import { os } from '../../os/store';
import { MenuEntry } from '../ui/Menu';
import { MenuLockGlyph, MenuWifiGlyph } from './glyphs';
import { BatteryInfo } from './hooks';

/* ── Battery ─────────────────────────────────────────────────────────────── */

export function buildBatteryMenu({ level, charging }: BatteryInfo): MenuEntry[] {
  return [
    // A title row, not a command: styled in menubar.css.
    { label: 'Battery', shortcut: `${Math.round(level * 100)}%`, disabled: true },
    { type: 'header', label: `Power Source: ${charging ? 'Power Adapter' : 'Battery'}` },
    { type: 'separator' },
    { label: 'Battery Settings…', onSelect: () => os.openApp('settings') },
  ];
}

/* ── Wi-Fi ───────────────────────────────────────────────────────────────── */

// The home network is the one System Settings and Control Center name too.
const NETWORKS = [`${profile.shortName}’s Wi-Fi`, 'DeFa-Lab-5G', 'InvoiceMate-Guest', 'FAST-NUCES', 'Starknet-Cohort'];

/** Which network the Mac is joined to. Survives the menu closing; shared with anything else that asks. */
export const wifiNetwork = createStore<{ joined: string }>({ joined: NETWORKS[0] });

/* ── Focus ───────────────────────────────────────────────────────────────── */

/** The menu behind the crescent that sits in the bar while a Focus is on. */
export function buildFocusMenu(on: boolean): MenuEntry[] {
  return [
    { type: 'header', label: 'Focus' },
    { label: 'Do Not Disturb', checked: on, onSelect: os.toggleFocusMode },
    { type: 'separator' },
    { label: 'Focus Settings…', onSelect: () => os.openApp('settings', 'focus') },
  ];
}

const WifiSwitchRow: React.FC<{ on: boolean }> = ({ on }) => (
  // Covers its whole menu row and swallows the press, so flipping the switch
  // leaves the menu open, as the real Wi-Fi menu does.
  <span
    className="mb-wifi-switch-hit"
    role="switch"
    aria-checked={on}
    aria-label="Wi-Fi"
    onPointerUp={(e) => {
      e.stopPropagation();
      os.toggleWifi();
    }}
  >
    <span className={`mb-switch ${on ? 'is-on' : ''}`} aria-hidden="true">
      <span className="mb-switch-knob" />
    </span>
  </span>
);

const NetworkIcon: React.FC<{ joined: boolean }> = ({ joined }) => (
  <span className={`mb-net-icon ${joined ? 'is-joined' : ''}`}>
    <MenuWifiGlyph />
  </span>
);

const network = (name: string, joined: boolean): MenuEntry => ({
  label: name,
  icon: (
    <>
      <NetworkIcon joined={joined} />
      <span className="mb-net-lock">
        <MenuLockGlyph />
      </span>
    </>
  ),
  onSelect: () => wifiNetwork.set({ joined: name }),
});

export function buildWifiMenu(on: boolean, joined: string): MenuEntry[] {
  const settings: MenuEntry = { label: 'Wi-Fi Settings…', onSelect: () => os.openApp('settings', 'wifi') };
  const head: MenuEntry = { label: 'Wi-Fi', icon: <WifiSwitchRow on={on} />, onSelect: os.toggleWifi };
  if (!on) return [head, { type: 'separator' }, settings];
  return [
    head,
    { type: 'separator' },
    { type: 'header', label: 'Known Network' },
    network(joined, true),
    { type: 'separator' },
    { type: 'header', label: 'Other Networks' },
    ...NETWORKS.filter((name) => name !== joined).map((name) => network(name, false)),
    { type: 'separator' },
    settings,
  ];
}
