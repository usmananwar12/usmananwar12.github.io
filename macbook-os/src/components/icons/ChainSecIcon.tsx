import React from 'react';
import { IconProps, Shadow, Tile, useIds } from './Tile';

// ChainSec: a hexagonal block wrapped by an open "C", with the audit's verdict
// (a check) passing through the opening. Pointy-top hexagons, centre 64,64.
const BLOCK = 'M64 26L96.9 45V83L64 102L31.1 83V45Z';
const RING = 'M75.5 30.64L64 24L29.36 44V84L64 104L98.64 84V70';
const CHECK = 'M46.5 63.5L60 77L99.5 37.5';

export const ChainSecIcon: React.FC<IconProps> = ({ size = 48 }) => {
  const ids = useIds();
  return (
    <Tile
      ids={ids}
      size={size}
      body={['#16927B', '#0A5F50', '#04342B']}
      highlight={0.4}
      shade={0.28}
      edge="rgba(255,255,255,0.16)"
      defs={
        <>
          <radialGradient id={ids.id('glow')} cx="46" cy="28" r="96" gradientUnits="userSpaceOnUse">
            <stop offset="0" stopColor="#5FE3C0" stopOpacity="0.3" />
            <stop offset="1" stopColor="#5FE3C0" stopOpacity="0" />
          </radialGradient>
          <linearGradient id={ids.id('block')} x1="0" y1="26" x2="0" y2="102" gradientUnits="userSpaceOnUse">
            <stop offset="0" stopColor="#063F35" stopOpacity="0.85" />
            <stop offset="1" stopColor="#032A23" stopOpacity="0.9" />
          </linearGradient>
          <linearGradient id={ids.id('ring')} x1="0" y1="22" x2="0" y2="106" gradientUnits="userSpaceOnUse">
            <stop offset="0" stopColor="#C9FFEA" />
            <stop offset="1" stopColor="#4FE3B1" />
          </linearGradient>
          <linearGradient id={ids.id('check')} x1="0" y1="34" x2="0" y2="80" gradientUnits="userSpaceOnUse">
            <stop offset="0" stopColor="#FFFFFF" />
            <stop offset="1" stopColor="#E9FFF6" />
          </linearGradient>
          <Shadow id={ids.id('drop')} dy={3} blur={3.2} color="#01241D" opacity={0.55} />
        </>
      }
    >
      <rect width="128" height="128" fill={ids.url('glow')} />
      <path d={BLOCK} fill={ids.url('block')} />
      <path d="M31.1 45L64 26L96.9 45" stroke="#fff" strokeOpacity="0.14" strokeWidth="1.2" />
      <g filter={ids.url('drop')} strokeLinecap="round" strokeLinejoin="round">
        <path d={RING} stroke={ids.url('ring')} strokeWidth="11" />
        <path d={CHECK} stroke={ids.url('check')} strokeWidth="12" />
      </g>
    </Tile>
  );
};
