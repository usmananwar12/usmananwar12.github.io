import React from 'react';
import { IconProps, Shadow, Tile, useIds } from './Tile';

// The mark's three planes on its native 100-unit grid.
const LOWER = 'M96.46 10.79L75.85 0.87C73.47-0.28 70.61 0.21 68.74 2.08L2.94 62.08C0.37 64.42 0.37 68.47 2.94 70.8L8.32 75.69C10.42 77.6 13.6 77.74 15.86 76.02L90.47 19.41C94.37 16.45 100 19.23 100 24.13V23.89C100 18.29 98.79 11.91 96.46 10.79Z';
const UPPER = 'M96.46 89.21L75.85 99.13C73.47 100.28 70.61 99.79 68.74 97.92L2.94 37.92C0.37 35.58 0.37 31.53 2.94 29.2L8.32 24.31C10.42 22.4 13.6 22.26 15.86 23.98L90.47 80.59C94.37 83.55 100 80.77 100 75.87V76.11C100 81.71 98.79 88.09 96.46 89.21Z';
const BAR = 'M75.85 99.13C73.47 100.28 70.61 99.79 68.74 97.92C72.07 101.25 77.78 98.89 77.78 94.18V5.82C77.78 1.11 72.07-1.25 68.74 2.08C70.61 0.21 73.47-0.28 75.85 0.87L96.46 10.79C98.63 11.83 100 14.02 100 16.42V83.58C100 85.98 98.63 88.17 96.46 89.21L75.85 99.13Z';

export const VSCodeIcon: React.FC<IconProps> = ({ size = 48 }) => {
  const ids = useIds();
  return (
    <Tile
      ids={ids}
      size={size}
      body={['#3C3C41', '#232326', '#151517']}
      highlight={0.3}
      shade={0.3}
      edge="rgba(255,255,255,0.12)"
      defs={
        <>
          <linearGradient id={ids.id('lower')} x1="0" y1="0" x2="0" y2="100" gradientUnits="userSpaceOnUse">
            <stop offset="0" stopColor="#0A74BD" />
            <stop offset="1" stopColor="#005A99" />
          </linearGradient>
          <linearGradient id={ids.id('upper')} x1="0" y1="0" x2="0" y2="100" gradientUnits="userSpaceOnUse">
            <stop offset="0" stopColor="#1B8FE0" />
            <stop offset="1" stopColor="#0070C0" />
          </linearGradient>
          <linearGradient id={ids.id('bar')} x1="0" y1="0" x2="0" y2="100" gradientUnits="userSpaceOnUse">
            <stop offset="0" stopColor="#54BFFF" />
            <stop offset="0.5" stopColor="#25A2F5" />
            <stop offset="1" stopColor="#168CE0" />
          </linearGradient>
          <Shadow id={ids.id('drop')} dy={3} blur={3.5} opacity={0.45} />
          <Shadow id={ids.id('fold')} dx={-2} dy={0} blur={3} color="#00213D" opacity={0.55} />
        </>
      }
    >
      <g transform="translate(22.5 23) scale(0.82)" filter={ids.url('drop')}>
        <path d={LOWER} fill={ids.url('lower')} />
        <path d={UPPER} fill={ids.url('upper')} />
        <path d={BAR} fill={ids.url('bar')} filter={ids.url('fold')} />
      </g>
    </Tile>
  );
};
