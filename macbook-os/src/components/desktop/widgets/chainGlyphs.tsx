import React from 'react';

/** Simplified single-colour marks for each chain, drawn on a 24-unit canvas. */
const GLYPHS: Record<string, React.ReactNode> = {
  evm: (
    <>
      <path d="M12 2.6L17.9 12.1L12 15.6L6.1 12.1Z" fill="currentColor" />
      <path d="M12 21.4L17.9 13.6L12 17.1L6.1 13.6Z" fill="currentColor" fillOpacity="0.72" />
    </>
  ),
  starknet: (
    <>
      <path
        d="M11 3.5C11.5 8.6 13.4 10.5 18.5 11C13.4 11.5 11.5 13.4 11 18.5C10.5 13.4 8.6 11.5 3.5 11C8.6 10.5 10.5 8.6 11 3.5Z"
        fill="currentColor"
      />
      <circle cx="18.4" cy="17.9" r="2" fill="currentColor" fillOpacity="0.72" />
    </>
  ),
  stellar: (
    <g stroke="currentColor" strokeWidth="1.9" strokeLinecap="round">
      <path d="M18.2 8.1A7.2 7.2 0 0 0 5 13.6M5.8 15.9A7.2 7.2 0 0 0 19 10.4" />
      <path d="M3 16.2L21 7.8M3 12.4L7.2 10.4M16.8 13.6L21 11.6" />
    </g>
  ),
  xrpl: (
    <g stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
      <path d="M5 4.5L9.3 8.9A3.8 3.8 0 0 0 14.7 8.9L19 4.5" />
      <path d="M5 19.5L9.3 15.1A3.8 3.8 0 0 1 14.7 15.1L19 19.5" />
    </g>
  ),
  solana: (
    <g fill="currentColor">
      <path d="M7.3 4.6H20.4L17.2 7.8H4.1Z" />
      <path d="M4.1 10.4H17.2L20.4 13.6H7.3Z" fillOpacity="0.82" />
      <path d="M7.3 16.2H20.4L17.2 19.4H4.1Z" />
    </g>
  ),
};

export const ChainGlyph: React.FC<{ id: string; name: string }> = ({ id, name }) => {
  const glyph = GLYPHS[id];
  if (!glyph) return <span className="dw-stack-initial">{name.charAt(0)}</span>;
  return (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true" focusable="false">
      {glyph}
    </svg>
  );
};
