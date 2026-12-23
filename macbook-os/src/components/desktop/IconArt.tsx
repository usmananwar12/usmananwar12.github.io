import React, { useId } from 'react';
import { AppIcon, FolderIcon } from '../AppIcons';
import { DesktopItem } from './desktopStore';

/** Desktop icons are drawn at Finder's default 64 pt on the shared 128-unit canvas. */
const SIZE = 64;

const Svg: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <svg width={SIZE} height={SIZE} viewBox="0 0 128 128" fill="none" aria-hidden="true" focusable="false">
    {children}
  </svg>
);

const useSvgId = () => `dk${useId().replace(/[^a-zA-Z0-9]/g, '')}`;

/**
 * Resume.pdf. Finder shows a PDF as a thumbnail of its first page, not as a
 * generic badge, so this is the resume itself in miniature: name, contact row,
 * then three ruled sections of text.
 */
const ResumePdfArt: React.FC = () => {
  const id = useSvgId();
  const text = '#B4B4BB';
  return (
    <Svg>
      <defs>
        <linearGradient id={`${id}-page`} x1="0" y1="10" x2="0" y2="118" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#FFFFFF" />
          <stop offset="1" stopColor="#F4F4F6" />
        </linearGradient>
      </defs>
      {/* Scaled about the centre so the sheet stands as tall as the folder beside it. */}
      <g transform="translate(64 64) scale(1.09) translate(-64 -64)">
        <rect x="26" y="10" width="76" height="108" rx="2.5" fill={`url(#${id}-page)`} />
        <rect x="26.5" y="10.5" width="75" height="107" rx="2" stroke="#000" strokeOpacity="0.22" strokeWidth="0.92" />

        {/* Name, role, contact row */}
        <rect x="34" y="19" width="34" height="5.4" rx="1.4" fill="#1D1D1F" />
        <rect x="34" y="28" width="24" height="2.6" rx="1.3" fill="#8E8E93" />
        <rect x="76" y="19.6" width="18" height="2.2" rx="1.1" fill={text} />
        <rect x="80" y="24.2" width="14" height="2.2" rx="1.1" fill={text} />
        <rect x="78" y="28.8" width="16" height="2.2" rx="1.1" fill="#0A84FF" fillOpacity="0.75" />
        <path d="M34 36.5H94" stroke="#1D1D1F" strokeOpacity="0.8" strokeWidth="1" />

        {/* Experience */}
        <rect x="34" y="42" width="20" height="3" rx="1.5" fill="#0A84FF" />
        <rect x="34" y="49" width="30" height="2.6" rx="1.3" fill="#48484A" />
        <rect x="80" y="49" width="14" height="2.4" rx="1.2" fill={text} />
        <g fill={text}>
          <rect x="37" y="54.4" width="55" height="2.2" rx="1.1" />
          <rect x="37" y="59" width="51" height="2.2" rx="1.1" />
          <rect x="37" y="63.6" width="40" height="2.2" rx="1.1" />
        </g>

        {/* Projects */}
        <rect x="34" y="72" width="16" height="3" rx="1.5" fill="#0A84FF" />
        <rect x="34" y="79" width="24" height="2.6" rx="1.3" fill="#48484A" />
        <g fill={text}>
          <rect x="37" y="84.4" width="53" height="2.2" rx="1.1" />
          <rect x="37" y="89" width="46" height="2.2" rx="1.1" />
        </g>

        {/* Skills */}
        <rect x="34" y="97.4" width="13" height="3" rx="1.5" fill="#0A84FF" />
        <g fill={text}>
          <rect x="34" y="104.2" width="58" height="2.2" rx="1.1" />
          <rect x="34" y="108.8" width="42" height="2.2" rx="1.1" />
        </g>
      </g>
    </Svg>
  );
};

const PAGE = 'M31 8H80L104 32V112C104 116.4 100.4 120 96 120H32C27.6 120 24 116.4 24 112V15C24 11.1 27.1 8 31 8Z';
const FOLD = 'M80 8L104 32H87C83.1 32 80 28.9 80 25Z';

/** About Me.md: a text document with the folded corner, its first lines visible as a heading, a paragraph and a list. */
const MarkdownArt: React.FC = () => {
  const id = useSvgId();
  const text = '#B9B9BF';
  return (
    <Svg>
      <defs>
        <linearGradient id={`${id}-page`} x1="0" y1="8" x2="0" y2="120" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#FFFFFF" />
          <stop offset="1" stopColor="#EFEFF2" />
        </linearGradient>
        <linearGradient id={`${id}-fold`} x1="80" y1="32" x2="94" y2="18" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#FFFFFF" />
          <stop offset="1" stopColor="#D9D9DE" />
        </linearGradient>
      </defs>
      <g transform="translate(64 64) scale(1.06) translate(-64 -64)">
        <path d={PAGE} fill={`url(#${id}-page)`} />
        <path d={PAGE} stroke="#000" strokeOpacity="0.2" strokeWidth="0.94" />

        {/* "# About Me" */}
        <path d="M36.5 41V51M41.5 41V51M34 44.3H44M34 47.7H44" stroke="#8E8E93" strokeWidth="1.8" strokeLinecap="round" />
        <rect x="49" y="42.6" width="30" height="6.6" rx="2" fill="#1D1D1F" />

        <g fill={text}>
          <rect x="34" y="58" width="58" height="3" rx="1.5" />
          <rect x="34" y="65" width="60" height="3" rx="1.5" />
          <rect x="34" y="72" width="44" height="3" rx="1.5" />
          <rect x="41" y="85" width="46" height="3" rx="1.5" />
          <rect x="41" y="92.6" width="52" height="3" rx="1.5" />
          <rect x="41" y="100.2" width="34" height="3" rx="1.5" />
        </g>
        <g fill="#8E8E93">
          <circle cx="35.8" cy="86.5" r="1.8" />
          <circle cx="35.8" cy="94.1" r="1.8" />
          <circle cx="35.8" cy="101.7" r="1.8" />
        </g>

        <path d={FOLD} fill="#000" fillOpacity="0.12" transform="translate(-1.2 1.6)" />
        <path d={FOLD} fill={`url(#${id}-fold)`} />
        <path d="M80 8V25C80 28.9 83.1 32 87 32H104" stroke="#000" strokeOpacity="0.16" strokeWidth="0.94" />
      </g>
    </Svg>
  );
};

/** Terminal.zsh: macOS's Unix executable, a charcoal slab with "exec" set in the corner. */
const ExecArt: React.FC = () => {
  const id = useSvgId();
  return (
    <Svg>
      <defs>
        <linearGradient id={`${id}-slab`} x1="0" y1="8" x2="0" y2="120" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#48484B" />
          <stop offset="0.5" stopColor="#2B2B2E" />
          <stop offset="1" stopColor="#1C1C1E" />
        </linearGradient>
        <linearGradient id={`${id}-edge`} x1="0" y1="8" x2="0" y2="120" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#fff" stopOpacity="0.34" />
          <stop offset="0.3" stopColor="#fff" stopOpacity="0.08" />
          <stop offset="1" stopColor="#fff" stopOpacity="0.04" />
        </linearGradient>
      </defs>
      <rect x="17" y="8" width="94" height="112" rx="10" fill={`url(#${id}-slab)`} />
      <rect x="17.5" y="8.5" width="93" height="111" rx="9.5" stroke="#000" strokeOpacity="0.55" />
      <rect x="18.6" y="9.6" width="90.8" height="108.8" rx="8.6" stroke={`url(#${id}-edge)`} strokeWidth="1.2" />
      <text
        x="27"
        y="34"
        fill="#F2F2F7"
        fontFamily="ui-monospace, 'SF Mono', Menlo, Monaco, monospace"
        fontSize="17.5"
        fontWeight="500"
        letterSpacing="-0.2"
      >
        exec
      </text>
    </Svg>
  );
};

/** The curved arrow Finder pins to the corner of an alias. */
const AliasBadge: React.FC = () => (
  <svg className="desktop-icon-alias" width="20" height="20" viewBox="0 0 40 40" fill="none" aria-hidden="true" focusable="false">
    <rect x="1" y="1" width="38" height="38" rx="9" fill="#F5F5F7" />
    <rect x="1" y="1" width="38" height="38" rx="9" stroke="#000" strokeOpacity="0.28" strokeWidth="1.4" />
    <path
      d="M11 31C11 19.5 16.5 14.5 28 14.5M21.5 7.5L29 14.5L21.5 21.5"
      stroke="#1D1D1F"
      strokeWidth="4.4"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

/** The 64 pt artwork for one desktop item. */
export const IconArt: React.FC<{ item: DesktopItem }> = React.memo(({ item }) => {
  switch (item.kind) {
    case 'folder':
      return <FolderIcon size={SIZE} />;
    case 'pdf':
      return <ResumePdfArt />;
    case 'markdown':
      return <MarkdownArt />;
    case 'exec':
      return <ExecArt />;
    case 'alias':
      return (
        <>
          {/* App icons carry their own margin inside the 64 pt box, as on the macOS icon grid. */}
          <span className="desktop-icon-app">
            <AppIcon id={item.app} size={54} />
          </span>
          <AliasBadge />
        </>
      );
  }
});
