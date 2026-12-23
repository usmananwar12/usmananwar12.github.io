import React from 'react';
import { Language } from './workspace';

/** File-type icons in the spirit of VS Code's default Seti set. Colours come from --vsc-ic-* in vscode.css. */
export const FileTypeIcon: React.FC<{ language: Language; size?: number }> = ({ language, size = 16 }) => {
  const common = { width: size, height: size, viewBox: '0 0 16 16', 'aria-hidden': true, className: `vsc-ficon is-${language}` };
  switch (language) {
    case 'solidity':
      return (
        <svg {...common} fill="currentColor">
          <path d="M8 1.2 4.4 7.1 8 9.2l3.6-2.1L8 1.2Z" opacity="0.72" />
          <path d="M8 14.8 4.4 8.9 8 11l3.6-2.1L8 14.8Z" />
        </svg>
      );
    case 'cairo':
      return (
        <svg {...common} fill="currentColor">
          <path d="M8 2 14 13H2L8 2Z" opacity="0.55" />
          <path d="M8 2 10.6 13H2L8 2Z" />
        </svg>
      );
    case 'json':
      return (
        <svg {...common} fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
          <path d="M6 2.5c-1.4 0-2 .6-2 1.8v1.9c0 .9-.5 1.6-1.4 1.8.9.2 1.4.9 1.4 1.8v1.9c0 1.2.6 1.8 2 1.8" />
          <path d="M10 2.5c1.4 0 2 .6 2 1.8v1.9c0 .9.5 1.6 1.4 1.8-.9.2-1.4.9-1.4 1.8v1.9c0 1.2-.6 1.8-2 1.8" />
        </svg>
      );
    case 'markdown':
      return (
        <svg {...common} fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
          <path d="M1.8 11.5v-7l2.7 3.4 2.7-3.4v7" />
          <path d="M12 4.5v6.6M9.6 8.9 12 11.4l2.4-2.5" />
        </svg>
      );
  }
};

/** The "open preview" glyph on a Markdown preview tab. */
export const PreviewGlyph: React.FC<{ size?: number }> = ({ size = 16 }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.1" aria-hidden="true" className="vsc-ficon is-preview">
    <path d="M2.5 2.5h7v4M2.5 2.5v10h4" strokeLinejoin="round" />
    <circle cx="10.3" cy="10" r="2.6" />
    <path d="m12.2 12 2 2" strokeLinecap="round" />
    <path d="M4.5 5h3M4.5 7.2h2" strokeLinecap="round" />
  </svg>
);

/** The VS Code mark, drawn flat for the empty-editor watermark. */
export const CodeWatermark: React.FC = () => (
  <svg className="vsc-watermark-logo" viewBox="0 0 100 100" aria-hidden="true">
    <path
      fill="currentColor"
      d="M70.9 3.3a6.2 6.2 0 0 1 4.3.3l20.6 9.9A6.2 6.2 0 0 1 99.3 19v62a6.2 6.2 0 0 1-3.5 5.6l-20.6 9.9a6.2 6.2 0 0 1-7.1-1.2L28.7 59.4 11.5 72.4a4.2 4.2 0 0 1-5.3-.2L.7 67.2a4.2 4.2 0 0 1 0-6.2L15.6 47.4.7 33.8a4.2 4.2 0 0 1 0-6.2l5.5-5a4.2 4.2 0 0 1 5.3-.2l17.2 13L68.1 4.6a6.2 6.2 0 0 1 2.8-1.3ZM75 27.3 45.1 50 75 72.7V27.3Z"
    />
  </svg>
);

/** The remote indicator at the far left of the status bar. */
export const RemoteGlyph: React.FC = () => (
  <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="m2.5 5 3 3-3 3M13.5 5l-3 3 3 3" transform="translate(0 0)" />
  </svg>
);

/** Outline symbol kinds, coloured like VS Code's symbol icons. */
export const SymbolGlyph: React.FC<{ kind: 'class' | 'function' | 'event' | 'field' | 'key' }> = ({ kind }) => (
  <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true" className={`vsc-symbol is-${kind}`} fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinejoin="round">
    {kind === 'class' ? (
      <path d="M5.5 4.5 2.5 7.5l3 3 3-3-3-3ZM8.5 7.5h5M11 5v5.5h2.5" />
    ) : kind === 'function' ? (
      <path d="M8 2 13 5v6l-5 3-5-3V5l5-3ZM3 5l5 3 5-3M8 8v6" />
    ) : kind === 'event' ? (
      <path d="M9.5 1.5 4 9h3.5l-1 5.5L12 7H8.5l1-5.5Z" />
    ) : kind === 'field' ? (
      <path d="M8 3 13 5.5v5L8 13l-5-2.5v-5L8 3ZM3 5.5 8 8l5-2.5M8 8v5" />
    ) : (
      <path d="M3 4.5h10M3 8h10M3 11.5h6" strokeLinecap="round" />
    )}
  </svg>
);
