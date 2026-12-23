import React from 'react';
import { IconProps, Shadow, Tile, useIds } from './Tile';

const MARK = 'M32 13C21.5 13 13 21.5 13 32C13 40.4 18.4 47.5 26 50C27 50.2 27.3 49.6 27.3 49.1C27.3 48.6 27.3 47.1 27.3 45.4C22 46.5 20.9 43.1 20.9 43.1C20 40.9 18.8 40.3 18.8 40.3C17.1 39.1 18.9 39.1 18.9 39.1C20.8 39.2 21.8 41.1 21.8 41.1C23.5 44 26.2 43.2 27.4 42.7C27.6 41.4 28.1 40.6 28.6 40.1C24.4 39.6 19.9 38 19.9 30.7C19.9 28.6 20.6 26.9 21.9 25.6C21.7 25.1 21 23.1 22.1 20.5C22.1 20.5 23.7 20 27.3 22.4C28.8 22 30.4 21.8 32 21.8C33.6 21.8 35.2 22 36.7 22.4C40.3 20 41.9 20.5 41.9 20.5C43 23.1 42.3 25.1 42.1 25.6C43.4 26.9 44.1 28.6 44.1 30.7C44.1 38 39.6 39.6 35.4 40.1C36.1 40.7 36.7 41.9 36.7 43.7C36.7 46.2 36.7 48.3 36.7 49.1C36.7 49.6 37 50.2 38 50C45.6 47.5 51 40.4 51 32C51 21.5 42.5 13 32 13Z';

export const GitHubIcon: React.FC<IconProps> = ({ size = 48 }) => {
  const ids = useIds();
  return (
    <Tile
      ids={ids}
      size={size}
      body={['#34363A', '#1C1D20', '#0E0F11']}
      highlight={0.3}
      shade={0.3}
      edge="rgba(255,255,255,0.11)"
      defs={
        <>
          <linearGradient id={ids.id('mark')} x1="0" y1="13" x2="0" y2="50" gradientUnits="userSpaceOnUse">
            <stop offset="0" stopColor="#FFFFFF" />
            <stop offset="1" stopColor="#D9D9DE" />
          </linearGradient>
          <Shadow id={ids.id('drop')} dy={1.2} blur={1.5} opacity={0.5} />
        </>
      }
    >
      <g transform="translate(-8.8 -7.6) scale(2.275)">
        <path d={MARK} fill={ids.url('mark')} fillRule="evenodd" clipRule="evenodd" filter={ids.url('drop')} />
      </g>
    </Tile>
  );
};
