import React from 'react';
import { IconProps, Shadow, Tile, useIds } from './Tile';

export const LinkedInIcon: React.FC<IconProps> = ({ size = 48 }) => {
  const ids = useIds();
  return (
    <Tile
      ids={ids}
      size={size}
      body={['#2E8FE6', '#0A66C2', '#07509B']}
      highlight={0.4}
      shade={0.22}
      edge="rgba(255,255,255,0.16)"
      defs={
        <>
          <linearGradient id={ids.id('glyph')} x1="0" y1="28" x2="0" y2="98" gradientUnits="userSpaceOnUse">
            <stop offset="0" stopColor="#FFFFFF" />
            <stop offset="1" stopColor="#E3EEF9" />
          </linearGradient>
          <Shadow id={ids.id('drop')} dy={2} blur={2.4} color="#032B57" opacity={0.4} />
        </>
      }
    >
      <g fill={ids.url('glyph')} filter={ids.url('drop')}>
        <circle cx="38.5" cy="37" r="8.3" />
        <rect x="31.2" y="51" width="14.6" height="46" rx="1.6" />
        <path d="M55 51H68.8V57.6C71.4 53.2 76.6 49.6 84 49.6C96.4 49.6 99.8 57.8 99.8 69.6V97H85.4V72.6C85.4 66.2 83.6 62 78 62C71.6 62 69.6 66.6 69.6 72.6V97H55Z" />
      </g>
    </Tile>
  );
};
