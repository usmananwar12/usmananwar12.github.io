import React from 'react';

interface GlyphProps {
  size?: number;
  className?: string;
}

const Glyph: React.FC<GlyphProps & { d: string; viewBox?: string }> = ({ size = 16, className, d, viewBox = '0 0 16 16' }) => (
  <svg width={size} height={size} viewBox={viewBox} fill="currentColor" aria-hidden="true" className={className}>
    <path d={d} />
  </svg>
);

/* Spotify's transport glyphs are solid shapes, which a stroke icon set cannot give. */
export const PlayGlyph: React.FC<GlyphProps> = (p) => (
  <Glyph {...p} d="M3 1.713a.7.7 0 0 1 1.05-.607l10.89 6.288a.7.7 0 0 1 0 1.212L4.05 14.894A.7.7 0 0 1 3 14.288V1.713z" />
);

export const PauseGlyph: React.FC<GlyphProps> = (p) => (
  <Glyph {...p} d="M2.7 1a.7.7 0 0 0-.7.7v12.6a.7.7 0 0 0 .7.7h2.6a.7.7 0 0 0 .7-.7V1.7a.7.7 0 0 0-.7-.7H2.7zm8 0a.7.7 0 0 0-.7.7v12.6a.7.7 0 0 0 .7.7h2.6a.7.7 0 0 0 .7-.7V1.7a.7.7 0 0 0-.7-.7h-2.6z" />
);

export const PreviousGlyph: React.FC<GlyphProps> = (p) => (
  <Glyph {...p} d="M3.3 1a.7.7 0 0 1 .7.7v5.15l9.95-5.744a.7.7 0 0 1 1.05.606v12.575a.7.7 0 0 1-1.05.607L4 9.149V14.3a.7.7 0 0 1-.7.7H1.7a.7.7 0 0 1-.7-.7V1.7a.7.7 0 0 1 .7-.7h1.6z" />
);

export const NextGlyph: React.FC<GlyphProps> = (p) => (
  <Glyph {...p} d="M12.7 1a.7.7 0 0 0-.7.7v5.15L2.05 1.107A.7.7 0 0 0 1 1.712v12.575a.7.7 0 0 0 1.05.607L12 9.149V14.3a.7.7 0 0 0 .7.7h1.6a.7.7 0 0 0 .7-.7V1.7a.7.7 0 0 0-.7-.7h-1.6z" />
);

export const HomeGlyph: React.FC<GlyphProps & { filled?: boolean }> = ({ size = 24, className, filled }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" className={className} fill={filled ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="2" strokeLinejoin="round">
    <path d="M12.6 3.2a1 1 0 0 0-1.2 0L3.4 9.4a1 1 0 0 0-.4.8V20a1 1 0 0 0 1 1h5v-6.5h6V21h5a1 1 0 0 0 1-1v-9.8a1 1 0 0 0-.4-.8l-8-6.2z" />
  </svg>
);

/** "Your Library": three spines, the last one leaning. */
export const LibraryGlyph: React.FC<GlyphProps> = ({ size = 24, className }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" className={className} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M4 3v18M9.5 3v18M14.5 4.2l5 2.9V21h-5V4.2z" />
  </svg>
);

/** The green "saved" tick. */
export const SavedGlyph: React.FC<GlyphProps> = ({ size = 16, className }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" aria-hidden="true" className={className}>
    <circle cx="8" cy="8" r="8" fill="currentColor" />
    <path d="m4.4 8.3 2.3 2.3 4.9-5" fill="none" stroke="#000" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

/** The animated bars beside the track that is playing. */
export const Equaliser: React.FC<{ paused?: boolean }> = ({ paused }) => (
  <span className={`sp-eq ${paused ? 'is-paused' : ''}`} aria-hidden="true">
    <i />
    <i />
    <i />
    <i />
  </span>
);
