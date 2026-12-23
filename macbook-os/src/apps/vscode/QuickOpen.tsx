import React, { useEffect, useMemo, useRef, useState } from 'react';
import { FileTypeIcon } from './icons';
import { FILES, FileId } from './workspace';

interface QuickOpenProps {
  /** Most recently used first. */
  recent: FileId[];
  onPick: (id: FileId) => void;
  /** `byKeyboard` is true for Escape: focus should go back where it was. A click elsewhere takes it itself. */
  onClose: (byKeyboard: boolean) => void;
}

/** Characters of the query must appear in order: "pmp" finds PayMatePool.sol. */
function fuzzy(name: string, query: string): boolean {
  let i = 0;
  const lower = name.toLowerCase();
  for (const ch of query) {
    i = lower.indexOf(ch, i);
    if (i === -1) return false;
    i += 1;
  }
  return true;
}

/** Go to File (⌘P): the quick input that drops from the command centre. */
export const QuickOpen: React.FC<QuickOpenProps> = ({ recent, onPick, onClose }) => {
  const [query, setQuery] = useState('');
  const [index, setIndex] = useState(0);
  const ref = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    return recent.filter((id) => fuzzy(FILES[id].name, q));
  }, [recent, query]);

  useEffect(() => {
    inputRef.current?.focus();
    const onPointerDown = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) onClose(false);
    };
    window.addEventListener('pointerdown', onPointerDown, true);
    return () => window.removeEventListener('pointerdown', onPointerDown, true);
  }, [onClose]);

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      const step = e.key === 'ArrowDown' ? 1 : -1;
      setIndex((i) => (results.length ? (i + step + results.length) % results.length : 0));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (results[index]) onPick(results[index]);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      onClose(true);
    }
  };

  return (
    <div ref={ref} className="vsc-quick" role="dialog" aria-label="Go to File" onKeyDown={onKeyDown}>
      <input
        ref={inputRef}
        className="vsc-input-box"
        value={query}
        onChange={(e) => {
          setQuery(e.target.value);
          setIndex(0);
        }}
        placeholder="Search files by name"
        aria-label="Search files by name"
        spellCheck={false}
      />
      <div className="vsc-quick-list" role="listbox">
        {results.length === 0 ? (
          <div className="vsc-quick-empty">No matching results</div>
        ) : (
          results.map((id, i) => (
            <div
              key={id}
              role="option"
              aria-selected={i === index}
              className={`vsc-quick-row ${i === index ? 'is-active' : ''}`}
              onPointerEnter={() => setIndex(i)}
              onClick={() => onPick(id)}
            >
              <FileTypeIcon language={FILES[id].language} />
              <span className="vsc-quick-name">{FILES[id].name}</span>
              <span className="vsc-quick-path">{FILES[id].path.join('/')}</span>
              {i === 0 && !query ? <span className="vsc-quick-tag">recently opened</span> : null}
            </div>
          ))
        )}
      </div>
    </div>
  );
};
