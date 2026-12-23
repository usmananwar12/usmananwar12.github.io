import React from 'react';
import { IconProps, Tile, useIds } from './Tile';

const DOTS = Array.from({ length: 14 }, (_, i) => 9.4 + i * 8.4);

export const NotesIcon: React.FC<IconProps> = ({ size = 48 }) => {
  const ids = useIds();
  return (
    <Tile
      ids={ids}
      size={size}
      body={['#FFFFFF', '#F4F4F2']}
      highlight={0.7}
      shade={0.1}
      edge="rgba(0,0,0,0.1)"
      defs={
        <>
          <linearGradient id={ids.id('head')} x1="0" y1="0" x2="0" y2="37" gradientUnits="userSpaceOnUse">
            <stop offset="0" stopColor="#FFE873" />
            <stop offset="1" stopColor="#FFC80F" />
          </linearGradient>
          <linearGradient id={ids.id('cast')} x1="0" y1="37" x2="0" y2="46" gradientUnits="userSpaceOnUse">
            <stop offset="0" stopColor="#5C4300" stopOpacity="0.16" />
            <stop offset="1" stopColor="#5C4300" stopOpacity="0" />
          </linearGradient>
        </>
      }
    >
      <rect y="37" width="128" height="9" fill={ids.url('cast')} />
      <rect width="128" height="37" fill={ids.url('head')} />
      <rect y="35.6" width="128" height="1.4" fill="#D99A00" fillOpacity="0.55" />
      {DOTS.map((x) => (
        <circle key={x} cx={x} cy="50.5" r="1.9" fill="#C4C4C1" />
      ))}
      <path d="M0 74H128M0 98H128" stroke="#D9D9D6" strokeWidth="2" />
    </Tile>
  );
};
