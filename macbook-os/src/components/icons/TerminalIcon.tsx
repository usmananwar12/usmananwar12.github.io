import React from 'react';
import { squirclePath } from './squircle';
import { IconProps, Tile, useIds } from './Tile';

const SCREEN = squirclePath(3.6, 3.6, 120.8, 120.8, 26);

export const TerminalIcon: React.FC<IconProps> = ({ size = 48 }) => {
  const ids = useIds();
  return (
    <Tile
      ids={ids}
      size={size}
      body={['#D4D4D8', '#8E8E93', '#5C5C61']}
      highlight={0.5}
      shade={0.25}
      edge="rgba(0,0,0,0.18)"
      defs={
        <>
          <linearGradient id={ids.id('screen')} x1="0" y1="5" x2="0" y2="123" gradientUnits="userSpaceOnUse">
            <stop offset="0" stopColor="#343437" />
            <stop offset="0.5" stopColor="#19191B" />
            <stop offset="1" stopColor="#0A0A0B" />
          </linearGradient>
          <linearGradient id={ids.id('glare')} x1="0" y1="5" x2="0" y2="60" gradientUnits="userSpaceOnUse">
            <stop offset="0" stopColor="#fff" stopOpacity="0.1" />
            <stop offset="1" stopColor="#fff" stopOpacity="0" />
          </linearGradient>
          <clipPath id={ids.id('clip')}>
            <path d={SCREEN} />
          </clipPath>
        </>
      }
    >
      <path d={SCREEN} fill={ids.url('screen')} />
      <g clipPath={ids.url('clip')}>
        <path d="M0 0H128V44C92 58 40 60 0 50Z" fill={ids.url('glare')} />
        <path d={SCREEN} stroke="#000" strokeOpacity="0.7" strokeWidth="2.4" />
      </g>
      <path d="M27.5 37.5L46.5 51.5L27.5 65.5" stroke="#F5F5F7" strokeWidth="7.4" strokeLinecap="round" strokeLinejoin="round" />
      <rect x="53" y="61.6" width="25" height="7.4" rx="3.7" fill="#F5F5F7" />
    </Tile>
  );
};
