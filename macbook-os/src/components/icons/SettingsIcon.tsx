import React from 'react';
import { IconProps, Tile, useIds } from './Tile';

const C = 64;
const TAU = Math.PI * 2;
const f = (n: number) => Math.round(n * 100) / 100;
/** Polar point, angle measured clockwise from 12 o'clock. */
const pt = (r: number, a: number) => `${f(C + r * Math.sin(a))} ${f(C - r * Math.cos(a))}`;
const ring = (r: number) => `M${C} ${C - r}a${r} ${r} 0 1 0 0 ${2 * r}a${r} ${r} 0 1 0 0 ${-2 * r}Z`;

function gear(teeth: number, tip: number, root: number, tipFrac: number, rootFrac: number, phase = 0): string {
  const step = TAU / teeth;
  const tipHalf = (step * tipFrac) / 2;
  const rootHalf = (step * rootFrac) / 2;
  let d = `M${pt(root, phase - rootHalf)}`;
  for (let i = 0; i < teeth; i++) {
    const a = phase + i * step;
    d += `L${pt(tip, a - tipHalf)}A${tip} ${tip} 0 0 1 ${pt(tip, a + tipHalf)}`;
    d += `L${pt(root, a + rootHalf)}A${root} ${root} 0 0 1 ${pt(root, a + step - rootHalf)}`;
  }
  return `${d}Z`;
}

/** Three windows between parallel-sided spokes. */
function spokeWindows(inner: number, outer: number, halfSpoke: number): string {
  const dIn = Math.asin(halfSpoke / inner);
  const dOut = Math.asin(halfSpoke / outer);
  const third = TAU / 3;
  let d = '';
  for (let i = 0; i < 3; i++) {
    const s = i * third;
    d += `M${pt(outer, s + dOut)}A${outer} ${outer} 0 0 1 ${pt(outer, s + third - dOut)}`;
    d += `L${pt(inner, s + third - dIn)}A${inner} ${inner} 0 0 0 ${pt(inner, s + dIn)}Z`;
  }
  return d;
}

const RIM = gear(18, 51.5, 46, 0.44, 0.64);
const OUTER = `${RIM}${ring(38.5)}`;
const INNER = `${gear(12, 33.5, 28.8, 0.44, 0.66, TAU / 24)}${spokeWindows(9.5, 22.5, 3.3)}`;

export const SettingsIcon: React.FC<IconProps> = ({ size = 48 }) => {
  const ids = useIds();
  return (
    <Tile
      ids={ids}
      size={size}
      body={['#E4E4E8', '#B9B9BE', '#8B8B91']}
      highlight={0.7}
      shade={0.22}
      edge="rgba(0,0,0,0.12)"
      defs={
        <>
          <linearGradient id={ids.id('metal')} x1="0" y1="12" x2="0" y2="116" gradientUnits="userSpaceOnUse">
            <stop offset="0" stopColor="#6A6A6F" />
            <stop offset="0.5" stopColor="#434346" />
            <stop offset="1" stopColor="#252527" />
          </linearGradient>
          <linearGradient id={ids.id('well')} x1="0" y1="27" x2="0" y2="101" gradientUnits="userSpaceOnUse">
            <stop offset="0" stopColor="#77777C" />
            <stop offset="0.35" stopColor="#A5A5AA" />
            <stop offset="1" stopColor="#D6D6DA" />
          </linearGradient>
          <radialGradient id={ids.id('cast')} cx="64" cy="67" r="56" gradientUnits="userSpaceOnUse">
            <stop offset="0.82" stopColor="#000" stopOpacity="0.3" />
            <stop offset="1" stopColor="#000" stopOpacity="0" />
          </radialGradient>
        </>
      }
    >
      <circle cx="64" cy="67" r="56" fill={ids.url('cast')} />
      {/* Recessed well the inner gear turns in: darker at the top, like a shadowed bore. */}
      <circle cx={C} cy={C} r="40" fill={ids.url('well')} />
      <path d={OUTER} fill={ids.url('metal')} fillRule="evenodd" stroke={ids.url('metal')} strokeWidth="1.6" strokeLinejoin="round" />
      <path d={RIM} stroke="#fff" strokeOpacity="0.16" strokeWidth="1" strokeLinejoin="round" transform="translate(0 0.8)" />
      <circle cx={C} cy={C} r="38.5" stroke="#000" strokeOpacity="0.35" strokeWidth="1.4" />
      <g transform="translate(0 1.6)" opacity="0.28">
        <path d={INNER} fill="#000" fillRule="evenodd" />
      </g>
      <path d={INNER} fill={ids.url('metal')} fillRule="evenodd" stroke={ids.url('metal')} strokeWidth="1.4" strokeLinejoin="round" />
      <circle cx={C} cy={C} r="4.2" fill="#9A9AA0" />
      <circle cx={C} cy={C} r="4.2" stroke="#000" strokeOpacity="0.4" strokeWidth="1" />
    </Tile>
  );
};
