import React from 'react';
import { SiteIconSpec } from './sites';

interface SiteIconProps {
  icon: SiteIconSpec;
  size: number;
}

const GITHUB =
  'M32 13C21.5 13 13 21.5 13 32C13 40.4 18.4 47.5 26 50C27 50.2 27.3 49.6 27.3 49.1C27.3 48.6 27.3 47.1 27.3 45.4C22 46.5 20.9 43.1 20.9 43.1C20 40.9 18.8 40.3 18.8 40.3C17.1 39.1 18.9 39.1 18.9 39.1C20.8 39.2 21.8 41.1 21.8 41.1C23.5 44 26.2 43.2 27.4 42.7C27.6 41.4 28.1 40.6 28.6 40.1C24.4 39.6 19.9 38 19.9 30.7C19.9 28.6 20.6 26.9 21.9 25.6C21.7 25.1 21 23.1 22.1 20.5C22.1 20.5 23.7 20 27.3 22.4C28.8 22 30.4 21.8 32 21.8C33.6 21.8 35.2 22 36.7 22.4C40.3 20 41.9 20.5 41.9 20.5C43 23.1 42.3 25.1 42.1 25.6C43.4 26.9 44.1 28.6 44.1 30.7C44.1 38 39.6 39.6 35.4 40.1C36.1 40.7 36.7 41.9 36.7 43.7C36.7 46.2 36.7 48.3 36.7 49.1C36.7 49.6 37 50.2 38 50C45.6 47.5 51 40.4 51 32C51 21.5 42.5 13 32 13Z';
const X_MARK =
  'M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z';
const TELEGRAM =
  'M9.78 18.65l.28-4.23 7.68-6.92c.34-.31-.07-.46-.52-.19L7.74 13.3 3.64 12c-.88-.25-.89-.86.2-1.3l15.97-6.16c.73-.33 1.43.18 1.15 1.3l-2.72 12.81c-.19.91-.74 1.13-1.5.71L12.6 16.3l-1.99 1.93c-.23.23-.42.42-.83.42z';
const STAR = 'M32 14.5l5.3 11.2 12.2 1.6-9 8.5 2.3 12.1L32 42l-10.8 5.9 2.3-12.1-9-8.5 12.2-1.6z';

/** Tile colour and artwork for each site, on a 64-unit canvas. */
function art(icon: SiteIconSpec): { fill: string; edge?: boolean; body: React.ReactNode } {
  switch (icon.mark) {
    case 'usman':
      return {
        fill: '#0c0c0d',
        edge: true,
        body: (
          <text
            x="32"
            y="42.5"
            textAnchor="middle"
            fontFamily="-apple-system, 'SF Pro Display', 'Helvetica Neue', sans-serif"
            fontSize="27"
            fontWeight="800"
            letterSpacing="-1.2"
            fill="#ffffff"
          >
            UA
          </text>
        ),
      };
    case 'github':
      return { fill: '#1b1c1f', edge: true, body: <path d={GITHUB} fill="#ffffff" fillRule="evenodd" transform="translate(-7.7 -7.7) scale(1.24)" /> };
    case 'github-light':
      return { fill: '#f4f4f6', body: <path d={GITHUB} fill="#1b1c1f" fillRule="evenodd" transform="translate(-7.7 -7.7) scale(1.24)" /> };
    case 'linkedin':
      return {
        fill: '#0a66c2',
        body: (
          <g fill="#ffffff">
            <circle cx="19.6" cy="19" r="4.5" />
            <rect x="15.7" y="26.4" width="7.8" height="23" rx="0.8" />
            <path d="M28.2 26.4h7.4v3.4c1.4-2.3 4.1-4.1 8-4.1 6.6 0 8.4 4.3 8.4 10.5v13.2h-7.7V36.9c0-3.3-1-5.5-3.9-5.5-3.4 0-4.5 2.4-4.5 5.5v12.5h-7.7z" />
          </g>
        ),
      };
    case 'x':
      return { fill: '#000000', edge: true, body: <path d={X_MARK} fill="#ffffff" transform="translate(14 14) scale(1.5)" /> };
    case 'telegram':
      return { fill: '#2aabee', body: <path d={TELEGRAM} fill="#ffffff" transform="translate(9.5 11) scale(1.78)" /> };
    case 'chainsec':
      return {
        fill: '#0c6b5a',
        body: (
          <g fill="none" strokeLinecap="round" strokeLinejoin="round" transform="scale(0.5)">
            <path d="M75.5 30.64L64 24L29.36 44V84L64 104L98.64 84V70" stroke="#a9f5dc" strokeWidth="11" />
            <path d="M46.5 63.5L60 77L99.5 37.5" stroke="#ffffff" strokeWidth="12" />
          </g>
        ),
      };
    case 'chains':
      return {
        fill: '#2b2c30',
        edge: true,
        body: (
          <g>
            <path d="M32 19.5 20.5 40.5h23z" fill="none" stroke="rgba(255,255,255,0.5)" strokeWidth="2.2" strokeLinejoin="round" />
            <circle cx="32" cy="19.5" r="6" fill="#38bdf8" />
            <circle cx="20.5" cy="40.5" r="6" fill="#a78bfa" />
            <circle cx="43.5" cy="40.5" r="6" fill="#34d399" />
          </g>
        ),
      };
    case 'start':
      return { fill: 'transparent', body: <path d={STAR} fill="currentColor" transform="translate(-6.4 -6.4) scale(1.2)" /> };
    case 'globe':
      return {
        fill: 'transparent',
        body: (
          <g fill="none" stroke="currentColor" strokeWidth="3.6" strokeLinecap="round">
            <circle cx="32" cy="32" r="21" />
            <path d="M11 32h42M32 11c-7.5 6-7.5 36 0 42M32 11c7.5 6 7.5 36 0 42" />
          </g>
        ),
      };
    case 'letter':
      return {
        fill: icon.color ?? '#6a6e75',
        body: (
          <text
            x="32"
            y="43.5"
            textAnchor="middle"
            fontFamily="ui-rounded, 'SF Pro Rounded', -apple-system, 'Helvetica Neue', sans-serif"
            fontSize="32"
            fontWeight="600"
            fill="#ffffff"
          >
            {icon.letter}
          </text>
        ),
      };
  }
}

/** A site's icon: the favicon in a tab at 16px, the tile on the Start Page at 60px. */
export const SiteIcon: React.FC<SiteIconProps> = ({ icon, size }) => {
  const { fill, edge, body } = art(icon);
  return (
    <svg className="saf-site-icon" width={size} height={size} viewBox="0 0 64 64" aria-hidden="true" focusable="false">
      {fill !== 'transparent' ? <rect width="64" height="64" rx="14.3" fill={fill} /> : null}
      {body}
      {/* Dark tiles need a light inner edge or they vanish into a dark page. */}
      {edge ? <rect x="0.75" y="0.75" width="62.5" height="62.5" rx="13.6" fill="none" stroke="rgba(255,255,255,0.14)" strokeWidth="1.5" /> : null}
    </svg>
  );
};
