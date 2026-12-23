import React from 'react';
import { IconProps, Shadow, Tile, useIds } from './Tile';

const FLAP = 'M8 29L57.6 68.2Q64 73.2 70.4 68.2L120 29Z';
const FLAP_EDGE = 'M16 35.4L57.6 68.2Q64 73.2 70.4 68.2L112 35.4';

export const MailIcon: React.FC<IconProps> = ({ size = 48 }) => {
  const ids = useIds();
  return (
    <Tile
      ids={ids}
      size={size}
      body={['#45BCFE', '#1E8DF8', '#1560EA']}
      highlight={0.45}
      shade={0.2}
      edge="rgba(255,255,255,0.18)"
      defs={
        <>
          <linearGradient id={ids.id('paper')} x1="0" y1="34" x2="0" y2="96" gradientUnits="userSpaceOnUse">
            <stop offset="0" stopColor="#FFFFFF" />
            <stop offset="1" stopColor="#E3EBF5" />
          </linearGradient>
          <linearGradient id={ids.id('flap')} x1="0" y1="34" x2="0" y2="72" gradientUnits="userSpaceOnUse">
            <stop offset="0" stopColor="#FFFFFF" />
            <stop offset="1" stopColor="#F3F7FC" />
          </linearGradient>
          <clipPath id={ids.id('clip')}>
            <rect x="16" y="34" width="96" height="62" rx="9.5" />
          </clipPath>
          <Shadow id={ids.id('drop')} dy={3} blur={4} color="#06307F" opacity={0.38} />
        </>
      }
    >
      <rect x="16" y="34" width="96" height="62" rx="9.5" fill={ids.url('paper')} filter={ids.url('drop')} />
      <g clipPath={ids.url('clip')}>
        <path d="M14 98.5L50.5 65.5M114 98.5L77.5 65.5" stroke="#B9C7DA" strokeWidth="2.4" strokeLinecap="round" />
        {/* The flap lies on top of the body and throws a short shadow onto it. */}
        <path d={FLAP} fill="#7C93B4" fillOpacity="0.16" transform="translate(0 4.5)" />
        <path d={FLAP} fill="#7C93B4" fillOpacity="0.2" transform="translate(0 2.2)" />
        <path d={FLAP} fill={ids.url('flap')} />
        <path d={FLAP_EDGE} stroke="#AEBED4" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
      </g>
    </Tile>
  );
};
