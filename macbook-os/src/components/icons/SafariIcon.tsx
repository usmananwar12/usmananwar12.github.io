import React from 'react';
import { IconProps, Shadow, Tile, useIds } from './Tile';

const C = 64;
const f = (n: number) => Math.round(n * 100) / 100;

// 72 ticks, every 5 degrees, alternating long and short like the real bezel.
const TICKS = Array.from({ length: 72 }, (_, i) => {
  const a = (i * 5 * Math.PI) / 180;
  const outer = 48;
  const inner = i % 2 === 0 ? 40.5 : 44.2;
  const sin = Math.sin(a);
  const cos = Math.cos(a);
  return `M${f(C + outer * sin)} ${f(C - outer * cos)}L${f(C + inner * sin)} ${f(C - inner * cos)}`;
}).join('');

// Needle along the NE-SW diagonal: tips 43.5 from the centre, 9.8 across at the hub.
const TIP = 43.5 * Math.SQRT1_2;
const HALF = 9.8 * Math.SQRT1_2;
const NE = `${f(C + TIP)} ${f(C - TIP)}`;
const SW = `${f(C - TIP)} ${f(C + TIP)}`;
const UPPER = `${f(C - HALF)} ${f(C - HALF)}`;
const LOWER = `${f(C + HALF)} ${f(C + HALF)}`;

export const SafariIcon: React.FC<IconProps> = ({ size = 48 }) => {
  const ids = useIds();
  return (
    <Tile
      ids={ids}
      size={size}
      body={['#FFFFFF', '#E6E6E9']}
      highlight={0.8}
      shade={0.14}
      edge="rgba(0,0,0,0.1)"
      defs={
        <>
          <linearGradient id={ids.id('dial')} x1="0" y1="12" x2="0" y2="116" gradientUnits="userSpaceOnUse">
            <stop offset="0" stopColor="#25D2FD" />
            <stop offset="0.55" stopColor="#1F97F7" />
            <stop offset="1" stopColor="#1B5FEC" />
          </linearGradient>
          <radialGradient id={ids.id('cast')} cx="64" cy="68.5" r="57" gradientUnits="userSpaceOnUse">
            <stop offset="0.84" stopColor="#1A2A4A" stopOpacity="0.34" />
            <stop offset="1" stopColor="#1A2A4A" stopOpacity="0" />
          </radialGradient>
          <linearGradient id={ids.id('rim')} x1="0" y1="12" x2="0" y2="116" gradientUnits="userSpaceOnUse">
            <stop offset="0" stopColor="#fff" stopOpacity="0.55" />
            <stop offset="0.5" stopColor="#fff" stopOpacity="0.08" />
            <stop offset="1" stopColor="#06245E" stopOpacity="0.35" />
          </linearGradient>
          <Shadow id={ids.id('needle')} dx={0.6} dy={2.2} blur={2.2} color="#062461" opacity={0.42} />
        </>
      }
    >
      <circle cx="64" cy="68.5" r="57" fill={ids.url('cast')} />
      <circle cx={C} cy={C} r="52" fill={ids.url('dial')} />
      <circle cx={C} cy={C} r="51.2" stroke={ids.url('rim')} strokeWidth="1.6" />
      <path d={TICKS} stroke="#fff" strokeWidth="1.25" strokeLinecap="round" />
      <g filter={ids.url('needle')}>
        <path d={`M${NE}L${UPPER}L${C} ${C}Z`} fill="#FF6156" />
        <path d={`M${NE}L${C} ${C}L${LOWER}Z`} fill="#E3372D" />
        <path d={`M${SW}L${UPPER}L${C} ${C}Z`} fill="#FFFFFF" />
        <path d={`M${SW}L${C} ${C}L${LOWER}Z`} fill="#D2D6DD" />
      </g>
    </Tile>
  );
};
