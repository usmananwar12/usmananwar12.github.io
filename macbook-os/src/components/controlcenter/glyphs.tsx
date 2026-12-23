import React from 'react';

/**
 * System glyphs for Control Center and notifications, drawn solid like SF Symbols
 * (lucide's outline icons read as "web" at these sizes). All inherit currentColor.
 */
interface GlyphProps {
  size?: number;
}

const svg = (size: number, viewBox = '0 0 24 24') =>
  ({ width: size, height: size, viewBox, 'aria-hidden': true, focusable: false }) as const;

export const WifiGlyph: React.FC<GlyphProps> = ({ size = 16 }) => (
  <svg {...svg(size)} fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
    <path d="M2.9 9.6a13 13 0 0 1 18.2 0" />
    <path d="M6.3 13.1a8.1 8.1 0 0 1 11.4 0" />
    <path d="M12 19.4l-2.5-2.9a3.6 3.6 0 0 1 5 0z" fill="currentColor" strokeWidth="1.2" strokeLinejoin="round" />
  </svg>
);

export const BluetoothGlyph: React.FC<GlyphProps> = ({ size = 16 }) => (
  <svg {...svg(size)} fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
    <path d="M7 7.6l9.6 8.6-4.8 4.5V3.3l4.8 4.5L7 16.4" />
  </svg>
);

export const AirDropGlyph: React.FC<GlyphProps> = ({ size = 16 }) => (
  <svg {...svg(size)} fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round">
    <path d="M5.2 18.3a9.3 9.3 0 1 1 13.6 0" />
    <path d="M8.5 15.4a5 5 0 1 1 7 0" />
    <path d="M12 11.4l3.1 8.4H8.9z" fill="currentColor" strokeWidth="1.4" strokeLinejoin="round" />
  </svg>
);

export const MoonGlyph: React.FC<GlyphProps> = ({ size = 16 }) => (
  <svg {...svg(size)} fill="currentColor">
    <path d="M20.6 14.9a.7.7 0 0 0-.9-.82A7.6 7.6 0 0 1 9.92 4.3a.7.7 0 0 0-.82-.9 9.2 9.2 0 1 0 11.5 11.5z" />
  </svg>
);

/** circle.lefthalf.filled: the Appearance glyph. */
export const AppearanceGlyph: React.FC<GlyphProps> = ({ size = 20 }) => (
  <svg {...svg(size)}>
    <circle cx="12" cy="12" r="8.6" fill="none" stroke="currentColor" strokeWidth="2" />
    <path d="M12 3.4a8.6 8.6 0 0 0 0 17.2z" fill="currentColor" />
  </svg>
);

export const StageManagerGlyph: React.FC<GlyphProps> = ({ size = 20 }) => (
  <svg {...svg(size)} fill="currentColor">
    <rect x="8.6" y="4.6" width="13.4" height="14.8" rx="3" />
    <rect x="2" y="6" width="4.2" height="3.3" rx="1.1" />
    <rect x="2" y="10.35" width="4.2" height="3.3" rx="1.1" />
    <rect x="2" y="14.7" width="4.2" height="3.3" rx="1.1" />
  </svg>
);

export const ScreenMirroringGlyph: React.FC<GlyphProps> = ({ size = 20 }) => (
  <svg {...svg(size)}>
    <path
      d="M6.2 14.6H5A2.6 2.6 0 0 1 2.4 12V6.4A2.6 2.6 0 0 1 5 3.8h9.4A2.6 2.6 0 0 1 17 6.4v.8"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
    />
    <rect x="8.4" y="9.4" width="13.4" height="10.8" rx="2.6" fill="currentColor" />
  </svg>
);

export const SunGlyph: React.FC<GlyphProps> = ({ size = 14 }) => (
  <svg {...svg(size)} fill="currentColor" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
    <circle cx="12" cy="12" r="4.3" stroke="none" />
    <path d="M12 2.6v2.1M12 19.3v2.1M2.6 12h2.1M19.3 12h2.1M5.35 5.35l1.5 1.5M17.15 17.15l1.5 1.5M5.35 18.65l1.5-1.5M17.15 6.85l1.5-1.5" />
  </svg>
);

/**
 * speaker.wave.N.fill. `level` is how many waves are drawn (0-3); the others
 * fade out so the glyph breathes with the slider instead of popping.
 */
export const SpeakerGlyph: React.FC<GlyphProps & { level: number; muted?: boolean }> = ({
  size = 14,
  level,
  muted = false,
}) => {
  const wave = (n: number) => ({
    opacity: !muted && level >= n ? 1 : 0,
    transition: 'opacity var(--duration-fast) var(--ease-standard)',
  });
  return (
    <svg width={(size * 30) / 24} height={size} viewBox="0 0 30 24" aria-hidden focusable={false}>
      <path
        d="M2.9 8.6h3.3l5-4.2a.9.9 0 0 1 1.5.7v13.8a.9.9 0 0 1-1.5.7l-5-4.2H2.9a1.2 1.2 0 0 1-1.2-1.2V9.8a1.2 1.2 0 0 1 1.2-1.2z"
        fill="currentColor"
      />
      <g fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round">
        <path d="M16.6 8.7a4.6 4.6 0 0 1 0 6.6" style={wave(1)} />
        <path d="M20.3 5.9a8.6 8.6 0 0 1 0 12.2" style={wave(2)} />
        <path d="M24 3.1a12.6 12.6 0 0 1 0 17.8" style={wave(3)} />
        <path
          d="M17.4 9l6 6M23.4 9l-6 6"
          style={{ opacity: muted ? 1 : 0, transition: 'opacity var(--duration-fast) var(--ease-standard)' }}
        />
      </g>
    </svg>
  );
};

export const SpeakerSlashGlyph: React.FC<GlyphProps> = ({ size = 14 }) => (
  <svg {...svg(size)}>
    <path
      d="M4.2 8.9h3.1l4.6-3.9a.85.85 0 0 1 1.4.65v12.7a.85.85 0 0 1-1.4.65l-4.6-3.9H4.2a1.1 1.1 0 0 1-1.1-1.1V10a1.1 1.1 0 0 1 1.1-1.1z"
      fill="currentColor"
    />
    <path d="M16.6 9.4a4 4 0 0 1 0 5.2" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    <path d="M3.4 3.6l17.4 17" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" />
  </svg>
);

export const PlayGlyph: React.FC<GlyphProps> = ({ size = 18 }) => (
  <svg {...svg(size)} fill="currentColor">
    <path d="M7.2 4.9v14.2a1.1 1.1 0 0 0 1.67.94l11.7-7.1a1.1 1.1 0 0 0 0-1.88l-11.7-7.1a1.1 1.1 0 0 0-1.67.94z" />
  </svg>
);

export const PauseGlyph: React.FC<GlyphProps> = ({ size = 18 }) => (
  <svg {...svg(size)} fill="currentColor">
    <rect x="5.6" y="4.4" width="4.6" height="15.2" rx="1.3" />
    <rect x="13.8" y="4.4" width="4.6" height="15.2" rx="1.3" />
  </svg>
);

const SKIP_PATH =
  'M2.2 6.6v10.8a.9.9 0 0 0 1.38.76l8.02-5.1v4.34a.9.9 0 0 0 1.38.76l8.5-5.4a.9.9 0 0 0 0-1.52l-8.5-5.4a.9.9 0 0 0-1.38.76v4.34L3.58 5.84a.9.9 0 0 0-1.38.76z';

export const ForwardGlyph: React.FC<GlyphProps> = ({ size = 18 }) => (
  <svg {...svg(size)} fill="currentColor">
    <path d={SKIP_PATH} />
  </svg>
);

export const BackwardGlyph: React.FC<GlyphProps> = ({ size = 18 }) => (
  <svg {...svg(size)} fill="currentColor">
    <path d={SKIP_PATH} transform="matrix(-1 0 0 1 24 0)" />
  </svg>
);

export const MusicNoteGlyph: React.FC<GlyphProps> = ({ size = 18 }) => (
  <svg {...svg(size)} fill="currentColor">
    <path d="M19.4 3.5v11.3a3 3 0 1 1-1.9-2.8V7.4l-7.4 1.6v8.3a3 3 0 1 1-1.9-2.8V5.5a1 1 0 0 1 .79-.98l9.2-2a1 1 0 0 1 1.21.98z" />
  </svg>
);

export const XGlyph: React.FC<GlyphProps> = ({ size = 10 }) => (
  <svg {...svg(size, '0 0 10 10')} fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round">
    <path d="M2.2 2.2l5.6 5.6M7.8 2.2L2.2 7.8" />
  </svg>
);
