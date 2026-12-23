import React from 'react';
import { IconProps, Tile, useIds } from './Tile';

// The profile that splits the face: forehead and nose, the step under the nose, then the chin.
const PROFILE = 'M69.5 0C65 24 57 49 55 73.5H66.5C67 92 69.5 111 73.5 128';
const FACE = `${PROFILE}H128V0Z`;
const INK = '#16243C';

export const FinderIcon: React.FC<IconProps> = ({ size = 48 }) => {
  const ids = useIds();
  return (
    <Tile
      ids={ids}
      size={size}
      body={['#3CC0FE', '#1E8BF6', '#1466EA']}
      highlight={0.45}
      shade={0.2}
      edge="rgba(255,255,255,0.18)"
      defs={
        <>
          <linearGradient id={ids.id('face')} x1="0" y1="0" x2="0" y2="128" gradientUnits="userSpaceOnUse">
            <stop offset="0" stopColor="#FFFFFF" />
            <stop offset="1" stopColor="#D5E3F3" />
          </linearGradient>
          <filter id={ids.id('cast')} x="20" y="-16" width="80" height="160" filterUnits="userSpaceOnUse">
            <feGaussianBlur stdDeviation="3.5" />
          </filter>
        </>
      }
    >
      {/* The pale half sits a layer above the blue one and shades it slightly. */}
      <path d={PROFILE} stroke="#0A2F7A" strokeOpacity="0.3" strokeWidth="9" transform="translate(-2.5 0)" filter={ids.url('cast')} />
      <path d={FACE} fill={ids.url('face')} />
      <path d={PROFILE} stroke={INK} strokeWidth="5" strokeLinecap="square" strokeLinejoin="round" />
      <path d="M36.5 34.5V51.5M92 34.5V51.5" stroke={INK} strokeWidth="6.2" strokeLinecap="round" />
      <path d="M24.5 84C43 104.5 86 104.5 104 84" stroke={INK} strokeWidth="5.2" strokeLinecap="round" />
    </Tile>
  );
};
