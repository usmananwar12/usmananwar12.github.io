import React from 'react';
import { squirclePath } from './squircle';
import { IconProps, Tile, useIds } from './Tile';

const PHOTO = squirclePath(7.5, 7.5, 113, 113, 22.5);
const LX = 86;
const LY = 86;

export const PreviewIcon: React.FC<IconProps> = ({ size = 48 }) => {
  const ids = useIds();
  return (
    <Tile
      ids={ids}
      size={size}
      body={['#FFFFFF', '#EDEDEF']}
      highlight={0.8}
      shade={0.14}
      edge="rgba(0,0,0,0.1)"
      defs={
        <>
          <linearGradient id={ids.id('sky')} x1="0" y1="9" x2="0" y2="92" gradientUnits="userSpaceOnUse">
            <stop offset="0" stopColor="#2F8DEE" />
            <stop offset="0.6" stopColor="#8CCBFA" />
            <stop offset="1" stopColor="#E9F5FF" />
          </linearGradient>
          <radialGradient id={ids.id('sun')} cx="40" cy="42" r="22" gradientUnits="userSpaceOnUse">
            <stop offset="0" stopColor="#FFFBE0" />
            <stop offset="0.36" stopColor="#FFF3B0" />
            <stop offset="0.4" stopColor="#FFF3B0" stopOpacity="0.4" />
            <stop offset="1" stopColor="#FFF3B0" stopOpacity="0" />
          </radialGradient>
          <linearGradient id={ids.id('far')} x1="0" y1="50" x2="0" y2="100" gradientUnits="userSpaceOnUse">
            <stop offset="0" stopColor="#7C9CE4" />
            <stop offset="1" stopColor="#4F78CC" />
          </linearGradient>
          <linearGradient id={ids.id('mid')} x1="0" y1="76" x2="0" y2="119" gradientUnits="userSpaceOnUse">
            <stop offset="0" stopColor="#3DB7A0" />
            <stop offset="1" stopColor="#1F8A7A" />
          </linearGradient>
          <linearGradient id={ids.id('near')} x1="0" y1="94" x2="0" y2="119" gradientUnits="userSpaceOnUse">
            <stop offset="0" stopColor="#3FAE5C" />
            <stop offset="1" stopColor="#1F7E45" />
          </linearGradient>
          <g id={ids.id('scene')}>
            <rect width="128" height="128" fill={ids.url('sky')} />
            <circle cx="40" cy="42" r="22" fill={ids.url('sun')} />
            <path d="M0 82L20 63L35 74L58 49L80 72L97 59L128 84V128H0Z" fill={ids.url('far')} />
            <path d="M58 49L66 62L60 60L55 66L50 58Z" fill="#fff" fillOpacity="0.5" />
            <path d="M0 92C20 78 43 81 62 89C85 98 105 83 128 87V128H0Z" fill={ids.url('mid')} />
            <path d="M0 106C28 93 60 99 88 107C104 111 118 109 128 104V128H0Z" fill={ids.url('near')} />
          </g>
          <clipPath id={ids.id('photo')}>
            <path d={PHOTO} />
          </clipPath>
          <clipPath id={ids.id('lens')}>
            <circle cx={LX} cy={LY} r="23.6" />
          </clipPath>
          <radialGradient id={ids.id('cast')} cx={LX + 2} cy={LY + 5} r="39" gradientUnits="userSpaceOnUse">
            <stop offset="0.74" stopColor="#000" stopOpacity="0.45" />
            <stop offset="1" stopColor="#000" stopOpacity="0" />
          </radialGradient>
          <linearGradient id={ids.id('barrel')} x1="0" y1={LY - 32} x2="0" y2={LY + 32} gradientUnits="userSpaceOnUse">
            <stop offset="0" stopColor="#636367" />
            <stop offset="0.45" stopColor="#2E2E31" />
            <stop offset="1" stopColor="#111112" />
          </linearGradient>
          <linearGradient id={ids.id('chrome')} x1="0" y1={LY - 26} x2="0" y2={LY + 26} gradientUnits="userSpaceOnUse">
            <stop offset="0" stopColor="#FFFFFF" />
            <stop offset="0.5" stopColor="#A9A9AF" />
            <stop offset="1" stopColor="#E4E4E8" />
          </linearGradient>
          <radialGradient id={ids.id('glass')} cx={LX - 8} cy={LY - 10} r="34" gradientUnits="userSpaceOnUse">
            <stop offset="0" stopColor="#fff" stopOpacity="0.34" />
            <stop offset="0.6" stopColor="#fff" stopOpacity="0.04" />
            <stop offset="1" stopColor="#001B3D" stopOpacity="0.22" />
          </radialGradient>
        </>
      }
    >
      <g clipPath={ids.url('photo')}>
        <use href={`#${ids.id('scene')}`} />
        <path d={PHOTO} stroke="#000" strokeOpacity="0.22" strokeWidth="2" />
      </g>
      <circle cx={LX + 2} cy={LY + 5} r="39" fill={ids.url('cast')} />
      <circle cx={LX} cy={LY} r="32" fill={ids.url('barrel')} />
      <circle cx={LX} cy={LY} r="31.3" stroke="#fff" strokeOpacity="0.2" strokeWidth="1" />
      <circle cx={LX} cy={LY} r="25.2" stroke={ids.url('chrome')} strokeWidth="2.6" />
      {/* The lens shows the same photograph, enlarged about its own centre. */}
      <g clipPath={ids.url('lens')}>
        <use href={`#${ids.id('scene')}`} transform={`translate(${LX} ${LY}) scale(1.5) translate(-57 -57)`} />
        <circle cx={LX} cy={LY} r="23.6" fill={ids.url('glass')} />
        <circle cx={LX} cy={LY} r="23.6" stroke="#000" strokeOpacity="0.3" strokeWidth="2.4" />
      </g>
      <path d={`M${LX - 16.5} ${LY - 4.5}A17 17 0 0 1 ${LX - 5.5} ${LY - 16}`} stroke="#fff" strokeOpacity="0.75" strokeWidth="3" strokeLinecap="round" />
    </Tile>
  );
};
