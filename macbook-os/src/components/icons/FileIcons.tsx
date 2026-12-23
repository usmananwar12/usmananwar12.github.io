import React from 'react';
import { IconProps, IconSvg, useIds } from './Tile';

/** The macOS blue folder. Free-standing artwork on the shared 128 canvas. */
export const FolderIcon: React.FC<IconProps> = ({ size = 48 }) => {
  const ids = useIds();
  const back = 'M6 30C6 23.4 11.4 18 18 18H43.5C47 18 50.3 19.5 52.6 22.1L55.4 25.3C57.1 27.2 59.5 28.3 62 28.3H110C116.6 28.3 122 33.7 122 40.3V96C122 102.6 116.6 108 110 108H18C11.4 108 6 102.6 6 96Z';
  const front = 'M6 48C6 42.5 10.5 38 16 38H112C117.5 38 122 42.5 122 48V97C122 103.1 117.1 108 111 108H17C10.9 108 6 103.1 6 97Z';
  return (
    <IconSvg size={size}>
      <defs>
        <linearGradient id={ids.id('back')} x1="0" y1="18" x2="0" y2="60" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#3DA5F2" />
          <stop offset="1" stopColor="#2187DE" />
        </linearGradient>
        <linearGradient id={ids.id('front')} x1="0" y1="38" x2="0" y2="108" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#7FD0FC" />
          <stop offset="1" stopColor="#3FA4F2" />
        </linearGradient>
        <linearGradient id={ids.id('cast')} x1="0" y1="30" x2="0" y2="39" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#0B4E96" stopOpacity="0" />
          <stop offset="1" stopColor="#0B4E96" stopOpacity="0.3" />
        </linearGradient>
        <clipPath id={ids.id('clip')}>
          <path d={back} />
        </clipPath>
      </defs>
      <path d={back} fill={ids.url('back')} />
      <rect x="6" y="30" width="116" height="9" fill={ids.url('cast')} clipPath={ids.url('clip')} />
      <path d={front} fill={ids.url('front')} />
      <path d="M16 38.8H112C117 38.8 121.2 43 121.2 48" stroke="#fff" strokeOpacity="0.55" strokeWidth="1.5" strokeLinecap="round" />
      <path d="M6.8 48C6.8 43 11 38.8 16 38.8" stroke="#fff" strokeOpacity="0.55" strokeWidth="1.5" strokeLinecap="round" />
      <path d="M6.6 96V97C6.6 102.7 11.3 107.4 17 107.4H111C116.7 107.4 121.4 102.7 121.4 97V96" stroke="#0B4E96" strokeOpacity="0.28" strokeWidth="1.2" />
    </IconSvg>
  );
};

export type DocumentKind = 'generic' | 'text' | 'pdf' | 'image' | 'code';

const PAGE = 'M31 8H80L104 32V112C104 116.4 100.4 120 96 120H32C27.6 120 24 116.4 24 112V15C24 11.1 27.1 8 31 8Z';
const FOLD = 'M80 8L104 32H87C83.1 32 80 28.9 80 25Z';

const DocumentBody: React.FC<{ kind: DocumentKind; sky: string }> = ({ kind, sky }) => {
  switch (kind) {
    case 'text':
      return (
        <path d="M36 46H92M36 57H92M36 68H92M36 79H92M36 90H92M36 101H70" stroke="#B9B9BF" strokeWidth="3.2" strokeLinecap="round" />
      );
    case 'pdf':
      return (
        <>
          <path d="M36 44H92M36 54H92M36 64H76" stroke="#C4C4CA" strokeWidth="3.2" strokeLinecap="round" />
          <rect x="33" y="80" width="62" height="26" rx="6" fill="#FF3B30" />
          <rect x="33" y="80" width="62" height="13" rx="6" fill="#fff" fillOpacity="0.14" />
          <path
            d="M44 100V86H49.6C52.6 86 54.6 87.9 54.6 90.7C54.6 93.5 52.6 95.4 49.6 95.4H47.4V100ZM47.4 92.6H49.1C50.4 92.6 51.2 91.9 51.2 90.7C51.2 89.5 50.4 88.8 49.1 88.8H47.4ZM57.4 100V86H62.4C66.8 86 69.6 88.7 69.6 93C69.6 97.3 66.8 100 62.4 100ZM60.8 97.1H62.2C64.7 97.1 66.1 95.6 66.1 93C66.1 90.4 64.7 88.9 62.2 88.9H60.8ZM72.6 100V86H82.4V88.9H76V91.9H81.8V94.7H76V100Z"
            fill="#fff"
          />
        </>
      );
    case 'image':
      return (
        <>
          <rect x="34" y="46" width="60" height="52" rx="5" fill={sky} />
          <circle cx="48" cy="60" r="5.5" fill="#FFF3B0" />
          <path d="M34 90L50 73L62 85L74 68L94 90V93C94 95.8 91.8 98 89 98H39C36.2 98 34 95.8 34 93Z" fill="#2F9E7E" />
          <rect x="34.6" y="46.6" width="58.8" height="50.8" rx="4.4" stroke="#000" strokeOpacity="0.14" strokeWidth="1.2" />
        </>
      );
    case 'code':
      return (
        <g strokeWidth="3.2" strokeLinecap="round">
          <path d="M36 46H58" stroke="#BF5AF2" />
          <path d="M64 46H86" stroke="#0A84FF" />
          <path d="M44 57H72" stroke="#B9B9BF" />
          <path d="M44 68H60" stroke="#FF9F0A" />
          <path d="M66 68H90" stroke="#B9B9BF" />
          <path d="M44 79H82" stroke="#30B0A0" />
          <path d="M36 90H50" stroke="#BF5AF2" />
          <path d="M36 101H64" stroke="#B9B9BF" />
        </g>
      );
    default:
      return null;
  }
};

/** A document page with the folded corner: generic, text, PDF, image or source code. */
export const DocumentIcon: React.FC<IconProps & { kind?: DocumentKind }> = ({ size = 48, kind = 'generic' }) => {
  const ids = useIds();
  return (
    <IconSvg size={size}>
      <defs>
        <linearGradient id={ids.id('page')} x1="0" y1="8" x2="0" y2="120" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#FFFFFF" />
          <stop offset="1" stopColor="#EFEFF2" />
        </linearGradient>
        <linearGradient id={ids.id('fold')} x1="80" y1="32" x2="94" y2="18" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#FFFFFF" />
          <stop offset="1" stopColor="#D9D9DE" />
        </linearGradient>
        <linearGradient id={ids.id('sky')} x1="0" y1="46" x2="0" y2="98" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#4BA3F5" />
          <stop offset="1" stopColor="#CFE9FF" />
        </linearGradient>
      </defs>
      <path d={PAGE} fill="#000" fillOpacity="0.1" transform="translate(0 1.6)" />
      <path d={PAGE} fill={ids.url('page')} />
      <path d={PAGE} stroke="#000" strokeOpacity="0.2" strokeWidth="1" />
      <DocumentBody kind={kind} sky={ids.url('sky')} />
      <path d={FOLD} fill="#000" fillOpacity="0.12" transform="translate(-1.2 1.6)" />
      <path d={FOLD} fill={ids.url('fold')} />
      <path d="M80 8V25C80 28.9 83.1 32 87 32H104" stroke="#000" strokeOpacity="0.16" strokeWidth="1" />
    </IconSvg>
  );
};
