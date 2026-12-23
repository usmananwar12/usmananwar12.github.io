import React from 'react';

/**
 * Glyphs for the boot, lock and off screens, drawn to match the system symbols
 * (lucide's stroked icons read as a web page here). All use currentColor.
 */

interface GlyphProps {
  size?: number;
  className?: string;
}

export const AppleLogo: React.FC<GlyphProps> = ({ size = 80, className }) => (
  <svg viewBox="0 0 24 24" width={size} height={size} fill="currentColor" className={className} aria-hidden="true">
    <path d="M12.152 6.896c-.948 0-2.415-1.078-3.96-1.04-2.04.027-3.91 1.183-4.961 3.014-2.117 3.675-.546 9.103 1.519 12.09 1.013 1.454 2.208 3.09 3.792 3.039 1.52-.065 2.09-.987 3.935-.987 1.831 0 2.35.987 3.96.948 1.637-.026 2.676-1.48 3.676-2.948 1.156-1.688 1.636-3.325 1.662-3.415-.039-.013-3.182-1.221-3.22-4.857-.026-3.04 2.48-4.494 2.597-4.559-1.429-2.09-3.623-2.324-4.39-2.376-2-.156-3.675 1.09-4.61 1.09zM15.53 3.83c.843-1.012 1.4-2.427 1.245-3.83-1.207.052-2.662.805-3.532 1.818-.78.896-1.454 2.338-1.273 3.714 1.338.104 2.715-.688 3.559-1.701" />
  </svg>
);

/** The Wi-Fi fan: two bands and a wedge, cut along the radius like the system symbol. */
export const WifiGlyph: React.FC<GlyphProps & { off?: boolean }> = ({ size = 17, className, off = false }) => (
  <svg
    viewBox="0 0 18 13"
    width={size}
    height={(size * 13) / 18}
    fill="none"
    className={className}
    aria-hidden="true"
    opacity={off ? 0.4 : 1}
  >
    <path d="M1.93 5.13A10 10 0 0 1 16.07 5.13" stroke="currentColor" strokeWidth="2.3" />
    <path d="M4.69 7.89A6.1 6.1 0 0 1 13.31 7.89" stroke="currentColor" strokeWidth="2.3" />
    <path d="M9 12.6 6.7 10.3a3.25 3.25 0 0 1 4.6 0Z" fill="currentColor" />
  </svg>
);

export const BatteryGlyph: React.FC<GlyphProps> = ({ size = 26, className }) => (
  <svg viewBox="0 0 27 13" width={size} height={(size * 13) / 27} fill="none" className={className} aria-hidden="true">
    <rect x="0.5" y="1" width="22.5" height="11" rx="3.4" stroke="currentColor" strokeOpacity="0.45" />
    <rect x="2.25" y="2.75" width="19" height="7.5" rx="1.9" fill="currentColor" />
    <path d="M24.5 4.6c.95.33 1.6 1.06 1.6 1.9s-.65 1.57-1.6 1.9Z" fill="currentColor" fillOpacity="0.45" />
  </svg>
);

export const PowerGlyph: React.FC<GlyphProps> = ({ size = 28, className }) => (
  <svg
    viewBox="0 0 24 24"
    width={size}
    height={size}
    fill="none"
    stroke="currentColor"
    strokeWidth="1.5"
    strokeLinecap="round"
    className={className}
    aria-hidden="true"
  >
    <path d="M7.4 6.45a8 8 0 1 0 9.2 0" />
    <path d="M12 3v8.5" />
  </svg>
);

/** The arrow-in-a-circle that submits the password field. */
export const GoGlyph: React.FC<GlyphProps> = ({ size = 20, className }) => (
  <svg
    viewBox="0 0 20 20"
    width={size}
    height={size}
    fill="none"
    stroke="currentColor"
    strokeWidth="1.35"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    aria-hidden="true"
  >
    <circle cx="10" cy="10" r="8.6" />
    <path d="M6 10h7.6M10.6 6.8 13.8 10l-3.2 3.2" />
  </svg>
);

export const CapsLockGlyph: React.FC<GlyphProps> = ({ size = 14, className }) => (
  <svg
    viewBox="0 0 16 16"
    width={size}
    height={size}
    fill="none"
    stroke="currentColor"
    strokeWidth="1.25"
    strokeLinejoin="round"
    className={className}
    aria-hidden="true"
  >
    <path d="M8 1.9 2.6 7.6h2.9v3.1h5V7.6h2.9Z" />
    <rect x="5.5" y="12.4" width="5" height="1.8" rx="0.5" />
  </svg>
);
