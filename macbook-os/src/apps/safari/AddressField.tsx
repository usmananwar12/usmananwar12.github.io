import React, { useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import { Lock, RotateCw, Search, X } from 'lucide-react';
import { EASE, prefersReducedMotion } from '../../os/motion';
import { Destination, hostOf, PageId, PageInfo, resolveInput, suggest } from './sites';
import { SiteIcon } from './SiteIcon';

export interface AddressFieldHandle {
  focus: () => void;
  /** Begin the loading bar's sweep. */
  startLoad: () => void;
  /** Run the bar to the end and fade it. Does nothing if no load is showing. */
  finishLoad: () => void;
  /** Drop the bar at once, with no animation. */
  resetLoad: () => void;
}

interface AddressFieldProps {
  info: PageInfo;
  loading: boolean;
  onNavigate: (page: PageId) => void;
  onReload: () => void;
  onStop: () => void;
  ref?: React.Ref<AddressFieldHandle>;
}

type Row = { kind: 'destination'; destination: Destination } | { kind: 'go'; page: PageId; label: string };

/**
 * The address field. At rest it shows the lock and the domain, centred. With
 * the keyboard it becomes a text field holding the whole URL, selected, and
 * offers the built-in destinations underneath.
 */
export const AddressField: React.FC<AddressFieldProps> = ({ info, loading, onNavigate, onReload, onStop, ref }) => {
  const [focused, setFocused] = useState(false);
  const [text, setText] = useState('');
  /** False until the visitor types: an untouched field offers the favorites, not matches for the URL. */
  const [dirty, setDirty] = useState(false);
  const [highlight, setHighlight] = useState(-1);

  const inputRef = useRef<HTMLInputElement>(null);
  const barRef = useRef<HTMLSpanElement>(null);
  const sweep = useRef<Animation | null>(null);

  useImperativeHandle(ref, () => {
    const cancel = () => {
      barRef.current?.getAnimations().forEach((animation) => animation.cancel());
      sweep.current = null;
    };
    return {
      focus: () => inputRef.current?.focus(),
      startLoad: () => {
        const bar = barRef.current;
        cancel();
        if (!bar || prefersReducedMotion()) return;
        // Quick at first, then crawling: the bar never claims more progress than it knows.
        sweep.current = bar.animate(
          [
            { transform: 'scaleX(0)', opacity: 1 },
            { transform: 'scaleX(0.62)', opacity: 1, offset: 0.14 },
            { transform: 'scaleX(0.9)', opacity: 1 },
          ],
          { duration: 6000, easing: EASE.out, fill: 'forwards' },
        );
      },
      finishLoad: () => {
        const bar = barRef.current;
        if (!bar || !sweep.current) return;
        const reached = new DOMMatrixReadOnly(getComputedStyle(bar).transform).a;
        cancel();
        bar.animate(
          [
            { transform: `scaleX(${reached})`, opacity: 1 },
            { transform: 'scaleX(1)', opacity: 1, offset: 0.5 },
            { transform: 'scaleX(1)', opacity: 0 },
          ],
          { duration: 380, easing: 'linear' },
        );
      },
      resetLoad: cancel,
    };
  }, []);

  const isStart = !info.url;

  const { rows, topHit } = useMemo<{ rows: Row[]; topHit: boolean }>(() => {
    const typed = text.trim();
    const searching = dirty && typed !== '';
    // The Start Page already shows the favorites: an empty field there has nothing to add.
    if (!focused || (isStart && !searching)) return { rows: [], topHit: false };
    const found = suggest(searching ? typed : '');
    const list: Row[] = found.list.map((destination) => ({ kind: 'destination', destination }));
    if (!searching) return { rows: list, topHit: false };
    const page = resolveInput(typed);
    if (page?.startsWith('external:')) {
      const isSearch = page.includes('duckduckgo.com/?q=');
      list.push({ kind: 'go', page, label: isSearch ? `Search the web for “${typed}”` : `Go to “${hostOf(page.slice(9))}”` });
    }
    return { rows: list, topHit: found.topHit };
  }, [focused, text, dirty, isStart]);

  // A page change behind an open field (a tab switch, a finished load) closes it.
  useEffect(() => {
    inputRef.current?.blur();
  }, [info.url]);

  const leave = () => inputRef.current?.blur();

  const choose = (row: Row) => {
    leave();
    if (row.kind === 'go') onNavigate(row.page);
    else if (row.destination.page) onNavigate(row.destination.page);
    else if (row.destination.href) window.open(row.destination.href, '_blank', 'noopener,noreferrer');
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      if (rows.length === 0) return;
      e.preventDefault();
      const step = e.key === 'ArrowDown' ? 1 : -1;
      // One past either end is "nothing highlighted": Return then goes to what was typed.
      setHighlight((h) => ((h + 1 + step + rows.length + 1) % (rows.length + 1)) - 1);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (highlight >= 0 && rows[highlight]) {
        choose(rows[highlight]);
        return;
      }
      const page = resolveInput(text);
      leave();
      if (page) onNavigate(page);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      leave();
    }
  };

  return (
    <div className="saf-field-wrap" data-saf-flip>
      <div className={`saf-field ${focused ? 'is-focused' : ''}`}>
        <div className="saf-field-display" aria-hidden="true">
          {isStart ? (
            <>
              <Search size={12} strokeWidth={2.2} />
              <span className="saf-field-placeholder">Search or enter website name</span>
            </>
          ) : (
            <>
              {info.secure ? <Lock size={10} strokeWidth={2.6} /> : null}
              <span>{info.host}</span>
            </>
          )}
        </div>

        <input
          ref={inputRef}
          className="saf-field-input"
          type="text"
          inputMode="url"
          value={focused ? text : ''}
          placeholder={focused ? 'Search or enter website name' : undefined}
          onChange={(e) => {
            setText(e.target.value);
            setDirty(true);
            setHighlight(suggest(e.target.value).topHit && e.target.value.trim() ? 0 : -1);
          }}
          onFocus={(e) => {
            // The whole URL appears selected at once, so the first key typed replaces it.
            e.currentTarget.value = info.url;
            e.currentTarget.select();
            setText(info.url);
            setDirty(false);
            setHighlight(-1);
            setFocused(true);
          }}
          onBlur={() => setFocused(false)}
          onKeyDown={handleKeyDown}
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="off"
          spellCheck={false}
          enterKeyHint="go"
          role="combobox"
          aria-label="Address and search"
          aria-expanded={rows.length > 0}
          aria-controls="saf-suggestions"
          aria-autocomplete="list"
        />

        {!isStart && !focused ? (
          <button
            type="button"
            className="saf-field-reload"
            onClick={loading ? onStop : onReload}
            aria-label={loading ? 'Stop loading this page' : 'Reload this page'}
          >
            {loading ? <X size={13} strokeWidth={2.2} /> : <RotateCw size={12} strokeWidth={2.2} />}
          </button>
        ) : null}

        <span ref={barRef} className="saf-field-progress" aria-hidden="true" />
      </div>

      {rows.length > 0 ? (
        <div
          id="saf-suggestions"
          className="saf-suggest"
          role="listbox"
          aria-label="Suggestions"
          // Keep the keyboard in the field while a row is being clicked.
          onPointerDown={(e) => e.preventDefault()}
        >
          <div className="saf-suggest-header">
            {!dirty || !text.trim() ? 'Favorites' : topHit ? 'Top Hit' : 'Bookmarks and Reading List'}
          </div>
          {rows.map((row, index) => (
            <div
              key={row.kind === 'go' ? 'go' : row.destination.id}
              className={`saf-suggest-row ${index === highlight ? 'is-active' : ''}`}
              role="option"
              aria-selected={index === highlight}
              onPointerEnter={() => setHighlight(index)}
              onClick={() => choose(row)}
            >
              {row.kind === 'go' ? (
                <>
                  <span className="saf-suggest-glyph">
                    <Search size={13} strokeWidth={2.2} />
                  </span>
                  <span className="saf-suggest-label">{row.label}</span>
                </>
              ) : (
                <>
                  <SiteIcon icon={row.destination.icon} size={16} />
                  <span className="saf-suggest-label">{row.destination.label}</span>
                  <span className="saf-suggest-detail">{row.destination.detail}</span>
                </>
              )}
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
};
