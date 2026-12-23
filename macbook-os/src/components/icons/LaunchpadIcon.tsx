import React from 'react';
import { squirclePath } from './squircle';
import { IconProps, Tile, useIds } from './Tile';

const CELL = 27;
const GAP = 7.5;
const ORIGIN = (128 - (CELL * 3 + GAP * 2)) / 2;
const MINI = squirclePath(0, 0, CELL, CELL, 7.6);

// System colours, arranged so no two neighbours are close in hue.
const COLORS = ['#FF453A', '#FF9F0A', '#FFD60A', '#30D158', '#40C8E0', '#0A84FF', '#5E5CE6', '#BF5AF2', '#FF375F'];

export const LaunchpadIcon: React.FC<IconProps> = ({ size = 48 }) => {
  const ids = useIds();
  return (
    <Tile
      ids={ids}
      size={size}
      body={['#FAFAFC', '#DEDEE3', '#BDBDC4']}
      highlight={0.9}
      shade={0.18}
      edge="rgba(0,0,0,0.1)"
      defs={
        <>
          <linearGradient id={ids.id('sheen')} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#fff" stopOpacity="0.42" />
            <stop offset="0.5" stopColor="#fff" stopOpacity="0" />
            <stop offset="1" stopColor="#000" stopOpacity="0.16" />
          </linearGradient>
          <radialGradient id={ids.id('glass')} cx="30" cy="8" r="120" gradientUnits="userSpaceOnUse">
            <stop offset="0" stopColor="#fff" stopOpacity="0.9" />
            <stop offset="0.6" stopColor="#fff" stopOpacity="0" />
          </radialGradient>
        </>
      }
    >
      <rect width="128" height="128" fill={ids.url('glass')} />
      {COLORS.map((color, i) => {
        const x = ORIGIN + (i % 3) * (CELL + GAP);
        const y = ORIGIN + Math.floor(i / 3) * (CELL + GAP);
        return (
          <g key={color} transform={`translate(${x} ${y})`}>
            <path d={MINI} fill="#1C1C1E" fillOpacity="0.1" transform="translate(0 2.4) scale(1.03) translate(-0.4 0)" />
            <path d={MINI} fill="#1C1C1E" fillOpacity="0.16" transform="translate(0 1.1)" />
            <path d={MINI} fill={color} />
            <path d={MINI} fill={ids.url('sheen')} />
            <path d={MINI} stroke="#fff" strokeOpacity="0.28" strokeWidth="0.8" />
          </g>
        );
      })}
    </Tile>
  );
};
