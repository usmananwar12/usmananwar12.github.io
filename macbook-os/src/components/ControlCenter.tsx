import '../styles/controlcenter.css';
import React, { useLayoutEffect, useRef } from 'react';
import { createStore } from '../os/createStore';
import { nowPlaying, nowPlayingControls } from '../os/nowPlaying';
import { os, useOS } from '../os/store';
import {
  AirDropGlyph,
  AppearanceGlyph,
  BackwardGlyph,
  BluetoothGlyph,
  ForwardGlyph,
  MoonGlyph,
  MusicNoteGlyph,
  PauseGlyph,
  PlayGlyph,
  ScreenMirroringGlyph,
  SpeakerGlyph,
  SpeakerSlashGlyph,
  StageManagerGlyph,
  SunGlyph,
  WifiGlyph,
} from './controlcenter/glyphs';
import { usePanelDismiss, usePresence } from './controlcenter/hooks';
import { wifiNetwork } from './menubar/statusMenus';
import { PillSlider } from './controlcenter/PillSlider';

const EXIT_MS = 140;

/** Switches that exist only in Control Center. Kept outside the panel so they survive it closing. */
const local = createStore({ airdrop: true, stageManager: false, screenMirroring: false });

/** A row in the connectivity module: a round toggle with a name and a status line. */
const ToggleRow: React.FC<{
  label: string;
  status: string;
  on: boolean;
  onToggle: () => void;
  children: React.ReactNode;
}> = ({ label, status, on, onToggle, children }) => (
  <button type="button" className="ctrl-row" role="switch" aria-checked={on} aria-label={label} onClick={onToggle}>
    <span className={`ctrl-round ${on ? 'is-on' : ''}`}>{children}</span>
    <span className="ctrl-row__text">
      <span className="ctrl-row__label">{label}</span>
      <span className="ctrl-row__status">{status}</span>
    </span>
  </button>
);

const Connectivity: React.FC = () => {
  const wifi = useOS((s) => s.wifi);
  const bluetooth = useOS((s) => s.bluetooth);
  // The network chosen from the menu bar's Wi-Fi menu.
  const network = wifiNetwork.use((s) => s.joined);
  const airdropWanted = local.use((s) => s.airdrop);
  // AirDrop needs both radios, exactly as on a Mac.
  const airdrop = airdropWanted && wifi && bluetooth;

  const toggleAirdrop = () => {
    if (airdrop) {
      local.set({ airdrop: false });
      return;
    }
    if (!wifi) os.toggleWifi();
    if (!bluetooth) os.toggleBluetooth();
    local.set({ airdrop: true });
  };

  return (
    <section className="ctrl-tile ctrl-connectivity" aria-label="Connectivity">
      <ToggleRow label="Wi-Fi" status={wifi ? network : 'Off'} on={wifi} onToggle={os.toggleWifi}>
        <WifiGlyph size={15} />
      </ToggleRow>
      <ToggleRow label="Bluetooth" status={bluetooth ? 'On' : 'Off'} on={bluetooth} onToggle={os.toggleBluetooth}>
        <BluetoothGlyph size={15} />
      </ToggleRow>
      <ToggleRow label="AirDrop" status={airdrop ? 'Contacts Only' : 'Off'} on={airdrop} onToggle={toggleAirdrop}>
        <AirDropGlyph size={15} />
      </ToggleRow>
    </section>
  );
};

const Focus: React.FC = () => {
  const focusMode = useOS((s) => s.focusMode);
  return (
    <button
      type="button"
      className="ctrl-tile ctrl-focus"
      role="switch"
      aria-checked={focusMode}
      aria-label="Focus"
      onClick={os.toggleFocusMode}
    >
      <span className={`ctrl-round is-focus ${focusMode ? 'is-on' : ''}`}>
        <MoonGlyph size={15} />
      </span>
      <span className="ctrl-row__text">
        <span className="ctrl-row__label">{focusMode ? 'Do Not Disturb' : 'Focus'}</span>
        {focusMode && <span className="ctrl-row__status">On</span>}
      </span>
    </button>
  );
};

/** The small square tile: a glyph over a two-line name. Lights up when on. */
const SmallTile: React.FC<{
  label: string;
  on: boolean;
  onToggle: () => void;
  className?: string;
  children: React.ReactNode;
}> = ({ label, on, onToggle, className = '', children }) => (
  <button
    type="button"
    className={`ctrl-tile ctrl-small ${on ? 'is-on' : ''} ${className}`}
    role="switch"
    aria-checked={on}
    onClick={onToggle}
  >
    <span className="ctrl-small__glyph">{children}</span>
    <span className="ctrl-small__label">{label}</span>
  </button>
);

const Display: React.FC = () => {
  const brightness = useOS((s) => s.brightness);
  return (
    <section className="ctrl-tile ctrl-module ctrl-display" aria-label="Display">
      <h3 className="ctrl-module__title">Display</h3>
      <PillSlider label="Display brightness" value={brightness} min={30} max={100} onChange={os.setBrightness}>
        <SunGlyph size={14} />
      </PillSlider>
    </section>
  );
};

const Sound: React.FC = () => {
  const volume = useOS((s) => s.volume);
  const soundEnabled = useOS((s) => s.soundEnabled);
  const level = volume === 0 ? 0 : volume < 34 ? 1 : volume < 67 ? 2 : 3;

  return (
    <section className={`ctrl-tile ctrl-module ctrl-sound ${soundEnabled ? '' : 'is-muted'}`} aria-label="Sound">
      <h3 className="ctrl-module__title">Sound</h3>
      <div className="ctrl-module__row">
        <PillSlider
          label="Sound volume"
          value={volume}
          min={0}
          max={100}
          onChange={os.setVolume}
          // Touching the volume un-mutes, and letting go plays the level you chose.
          onBegin={() => os.setSoundEnabled(true)}
          onCommit={() => os.playSound('volume')}
        >
          <SpeakerGlyph size={13} level={level} muted={!soundEnabled} />
        </PillSlider>
        <button
          type="button"
          className={`ctrl-round ctrl-round--button ${soundEnabled ? '' : 'is-lit'}`}
          role="switch"
          aria-checked={!soundEnabled}
          aria-label="Mute"
          onClick={os.toggleSound}
        >
          {/* The button shows what the speakers are doing now, not what pressing it would do. */}
          {soundEnabled ? <SpeakerGlyph size={12} level={3} /> : <SpeakerSlashGlyph size={15} />}
        </button>
      </div>
    </section>
  );
};

const NowPlaying: React.FC = () => {
  const track = nowPlaying.use((s) => s.track);
  const isPlaying = nowPlaying.use((s) => s.isPlaying);
  const openMusic = () => os.openApp('spotify');

  // The transport sits inside a clickable module: its buttons must not also open the app.
  const transport = (action: (() => void) | undefined) => (e: React.MouseEvent) => {
    e.stopPropagation();
    if (action) action();
    else openMusic();
  };

  return (
    <section className="ctrl-tile ctrl-nowplaying" aria-label="Now Playing" onClick={openMusic}>
      <button type="button" className="ctrl-nowplaying__open" aria-label={track ? `${track.title}, open Spotify` : 'Open Spotify'}>
        <span
          className={`ctrl-artwork ${track ? '' : 'is-empty'}`}
          style={track && !track.artwork && track.tint ? { background: track.tint } : undefined}
        >
          {track?.artwork ? <img src={track.artwork} alt="" draggable={false} /> : <MusicNoteGlyph size={18} />}
        </span>
        <span className="ctrl-nowplaying__text">
          <span className={`ctrl-nowplaying__title ${track ? '' : 'is-empty'}`}>{track ? track.title : 'Not Playing'}</span>
          {track && <span className="ctrl-nowplaying__artist">{track.artist}</span>}
        </span>
      </button>
      <span className="ctrl-transport">
        <button
          type="button"
          className="ctrl-transport__btn"
          aria-label="Previous"
          disabled={!track}
          onClick={transport(nowPlayingControls.previous)}
        >
          <BackwardGlyph size={17} />
        </button>
        <button
          type="button"
          className="ctrl-transport__btn is-primary"
          aria-label={isPlaying ? 'Pause' : 'Play'}
          onClick={transport(nowPlayingControls.toggle)}
        >
          {isPlaying ? <PauseGlyph size={20} /> : <PlayGlyph size={20} />}
        </button>
        <button
          type="button"
          className="ctrl-transport__btn"
          aria-label="Next"
          disabled={!track}
          onClick={transport(nowPlayingControls.next)}
        >
          <ForwardGlyph size={17} />
        </button>
      </span>
    </section>
  );
};

const Panel: React.FC<{ closing: boolean }> = ({ closing }) => {
  const ref = useRef<HTMLDivElement>(null);
  const theme = useOS((s) => s.theme);
  const stageManager = local.use((s) => s.stageManager);
  const screenMirroring = local.use((s) => s.screenMirroring);

  usePanelDismiss(!closing, (target) => !!ref.current?.contains(target));

  // Grow out of the menu bar item that opened the panel, wherever the menu bar has put it.
  useLayoutEffect(() => {
    const panel = ref.current;
    const toggle = document.querySelector('[data-panel-toggle="control-center"]');
    if (!panel || !toggle) return;
    const from = toggle.getBoundingClientRect();
    const originX = from.left + from.width / 2 - panel.offsetLeft;
    panel.style.transformOrigin = `${Math.max(0, Math.min(panel.offsetWidth, originX))}px -8px`;
  }, []);

  return (
    <div
      ref={ref}
      className={`ctrl ${closing ? 'is-closing' : ''}`}
      role="dialog"
      aria-label="Control Center"
    >
      <div className="ctrl__grid">
        <Connectivity />
        <Focus />
        <SmallTile
          label="Stage Manager"
          on={stageManager}
          onToggle={() => local.set({ stageManager: !stageManager })}
        >
          <StageManagerGlyph size={21} />
        </SmallTile>
        <SmallTile
          label="Screen Mirroring"
          on={screenMirroring}
          onToggle={() => local.set({ screenMirroring: !screenMirroring })}
        >
          <ScreenMirroringGlyph size={21} />
        </SmallTile>
        <Display />
        <SmallTile label="Dark Mode" on={theme === 'dark'} onToggle={os.toggleTheme}>
          <AppearanceGlyph size={21} />
        </SmallTile>
        <Sound />
        <NowPlaying />
      </div>
    </div>
  );
};

export const ControlCenter: React.FC = () => {
  const open = useOS((s) => s.panel === 'control-center');
  const { mounted, closing } = usePresence(open, EXIT_MS);
  return mounted ? <Panel closing={closing} /> : null;
};
