import React, { useState } from 'react';
import { chainEcosystems } from '../../../data/portfolio';
import { ChainGlyph } from './chainGlyphs';
import { Tile } from './Tile';

// 'evm' → 'EVM', 'xrpl' → 'XRPL', 'starknet' → 'Starknet'
const shortName = (id: string) => (id.length <= 4 ? id.toUpperCase() : id.charAt(0).toUpperCase() + id.slice(1));

/** The chains Usman builds on. The segmented control switches which one is described. */
export const StackWidget: React.FC = () => {
  const [index, setIndexState] = useState(0);
  const [touched, setTouched] = useState(false);
  const chain = chainEcosystems[index];
  const setIndex = (next: number) => {
    setTouched(true);
    setIndexState(next);
  };
  const count = chainEcosystems.length;

  const onKeyDown = (e: React.KeyboardEvent) => {
    const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    const next = (index + step + count) % count;
    setIndex(next);
    (e.currentTarget.children[next + 1] as HTMLElement | undefined)?.focus();
  };

  return (
    <Tile size="medium" className="dw-stack" label="Multi-chain stack">
      <span className="dw-stack-title">Multi-chain stack</span>

      {/* The swap-in plays only after a choice: at first paint the widget should simply be there. */}
      <span className={`dw-stack-chain ${touched ? 'is-swapping' : ''}`} key={chain.id}>
        <span className="dw-stack-mark" style={{ backgroundColor: chain.color }}>
          <ChainGlyph id={chain.id} name={chain.name} />
        </span>
        <span className="dw-stack-text">
          <span className="dw-stack-name">{chain.name}</span>
          <span className="dw-stack-vm">{chain.vm}</span>
        </span>
      </span>

      <span
        className="dw-segmented"
        role="radiogroup"
        aria-label="Chain"
        style={{ '--dw-seg-count': count, '--dw-seg-index': index } as React.CSSProperties}
        onKeyDown={onKeyDown}
      >
        <span className="dw-segmented-thumb" aria-hidden="true" />
        {chainEcosystems.map((c, i) => (
          <button
            key={c.id}
            type="button"
            role="radio"
            aria-checked={i === index}
            tabIndex={i === index ? 0 : -1}
            className={`dw-segment ${i === index ? 'is-on' : ''} ${i === index || i === index + 1 ? 'no-rule' : ''}`}
            onClick={() => setIndex(i)}
          >
            {shortName(c.id)}
          </button>
        ))}
      </span>
    </Tile>
  );
};
