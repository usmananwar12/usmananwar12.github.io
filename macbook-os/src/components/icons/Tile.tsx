import React, { useId, useMemo } from 'react';
import { SQUIRCLE, VIEW } from './squircle';

export interface IconProps {
  size?: number;
}

/** Per-instance SVG ids: the same icon is on screen several times at once. */
export interface Ids {
  id: (name: string) => string;
  url: (name: string) => string;
}

export function useIds(): Ids {
  const base = `ic${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  return useMemo(
    () => ({
      id: (name: string) => `${base}-${name}`,
      url: (name: string) => `url(#${base}-${name})`,
    }),
    [base],
  );
}

export const IconSvg: React.FC<{ size: number; children: React.ReactNode }> = ({ size, children }) => (
  <svg
    width={size}
    height={size}
    viewBox={`0 0 ${VIEW} ${VIEW}`}
    fill="none"
    aria-hidden="true"
    focusable="false"
    style={{ display: 'block', flexShrink: 0 }}
  >
    {children}
  </svg>
);

/** A light, tightly-bounded drop shadow for glyph layers. */
export const Shadow: React.FC<{
  id: string;
  dx?: number;
  dy?: number;
  blur?: number;
  color?: string;
  opacity?: number;
}> = ({ id, dx = 0, dy = 2, blur = 2.5, color = '#000', opacity = 0.3 }) => (
  <filter id={id} x="-16" y="-16" width="160" height="160" filterUnits="userSpaceOnUse" colorInterpolationFilters="sRGB">
    <feDropShadow dx={dx} dy={dy} stdDeviation={blur} floodColor={color} floodOpacity={opacity} />
  </filter>
);

interface TileProps {
  ids: Ids;
  size: number;
  /** Body gradient, top to bottom (two or three stops). */
  body: readonly string[];
  /** Strength of the inner top highlight (0-1). */
  highlight?: number;
  /** Strength of the inner bottom shade (0-1). */
  shade?: number;
  /** Colour of the 1px inner edge. */
  edge?: string;
  defs?: React.ReactNode;
  children?: React.ReactNode;
}

/**
 * The app-icon body: squircle clip, vertical gradient, then (over the artwork)
 * the soft top highlight, bottom shade and hairline inner edge that make the
 * tile read as a moulded object instead of a flat fill.
 */
export const Tile: React.FC<TileProps> = ({
  ids,
  size,
  body,
  highlight = 0.5,
  shade = 0.22,
  edge = 'rgba(255,255,255,0.14)',
  defs,
  children,
}) => (
  <IconSvg size={size}>
    <defs>
      <clipPath id={ids.id('tile')}>
        <path d={SQUIRCLE} />
      </clipPath>
      <linearGradient id={ids.id('body')} x1="0" y1="0" x2="0" y2={VIEW} gradientUnits="userSpaceOnUse">
        {body.map((color, i) => (
          <stop key={i} offset={i / (body.length - 1)} stopColor={color} />
        ))}
      </linearGradient>
      <linearGradient id={ids.id('hi')} x1="0" y1="0" x2="0" y2={VIEW} gradientUnits="userSpaceOnUse">
        <stop offset="0" stopColor="#fff" stopOpacity={highlight} />
        <stop offset="0.38" stopColor="#fff" stopOpacity="0" />
      </linearGradient>
      <linearGradient id={ids.id('lo')} x1="0" y1="0" x2="0" y2={VIEW} gradientUnits="userSpaceOnUse">
        <stop offset="0.55" stopColor="#000" stopOpacity="0" />
        <stop offset="1" stopColor="#000" stopOpacity={shade} />
      </linearGradient>
      <filter id={ids.id('soft')} x="-16" y="-16" width="160" height="160" filterUnits="userSpaceOnUse">
        <feGaussianBlur stdDeviation="3" />
      </filter>
      {defs}
    </defs>
    <g clipPath={ids.url('tile')}>
      <rect width={VIEW} height={VIEW} fill={ids.url('body')} />
      {children}
      {/* Blurred strokes on the clip edge: a soft inner shade below, a soft inner glow above. */}
      <g filter={ids.url('soft')}>
        <path d={SQUIRCLE} stroke={ids.url('lo')} strokeWidth="9" />
        <path d={SQUIRCLE} stroke={ids.url('hi')} strokeWidth="6" opacity="0.55" />
      </g>
      <path d={SQUIRCLE} stroke={ids.url('hi')} strokeWidth="2.6" />
      <path d={SQUIRCLE} stroke={edge} strokeWidth="2" />
    </g>
  </IconSvg>
);
