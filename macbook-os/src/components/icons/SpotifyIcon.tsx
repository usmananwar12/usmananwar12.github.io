import React from 'react';
import { IconProps, Tile, useIds } from './Tile';

const INK = '#0C0C0D';

export const SpotifyIcon: React.FC<IconProps> = ({ size = 48 }) => {
  const ids = useIds();
  return (
    <Tile
      ids={ids}
      size={size}
      body={['#2A2A2C', '#121213', '#050505']}
      highlight={0.28}
      shade={0.3}
      edge="rgba(255,255,255,0.1)"
      defs={
        <>
          <linearGradient id={ids.id('disc')} x1="0" y1="17" x2="0" y2="111" gradientUnits="userSpaceOnUse">
            <stop offset="0" stopColor="#3BE477" />
            <stop offset="0.5" stopColor="#1ED760" />
            <stop offset="1" stopColor="#17B44C" />
          </linearGradient>
          <linearGradient id={ids.id('rim')} x1="0" y1="17" x2="0" y2="111" gradientUnits="userSpaceOnUse">
            <stop offset="0" stopColor="#fff" stopOpacity="0.5" />
            <stop offset="0.4" stopColor="#fff" stopOpacity="0" />
            <stop offset="1" stopColor="#003D14" stopOpacity="0.4" />
          </linearGradient>
        </>
      }
    >
      <circle cx="64" cy="64" r="47" fill={ids.url('disc')} />
      <circle cx="64" cy="64" r="46.2" stroke={ids.url('rim')} strokeWidth="1.6" />
      <path d="M33.5 50.5C53.5 44 80 46 97 56.2" stroke={INK} strokeWidth="9.4" strokeLinecap="round" />
      <path d="M36.5 67.2C54 62 76 63.8 90.8 72.4" stroke={INK} strokeWidth="7.8" strokeLinecap="round" />
      <path d="M39.6 82.6C54.5 78.4 72 79.8 84.4 87.2" stroke={INK} strokeWidth="6.4" strokeLinecap="round" />
    </Tile>
  );
};
