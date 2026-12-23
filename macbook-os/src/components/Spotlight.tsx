import '../styles/overlays.css';
import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Search } from 'lucide-react';
import { os, useOS } from '../os/store';
import { InlineAnswer, inlineAnswer } from './spotlight/answers';
import { buildCatalog } from './spotlight/catalog';
import { ResultIcon } from './spotlight/ResultIcon';
import { Range, ResultSection, search, SearchHit, toSections } from './spotlight/search';
import { usePresence } from './spotlight/usePresence';

/** Mirrors the exit animation in overlays.css. */
const EXIT_MS = 110;

type Row = { type: 'answer'; id: string; answer: InlineAnswer } | { type: 'hit'; id: string; hit: SearchHit };

interface View {
  answer: InlineAnswer | null;
  sections: ResultSection[];
  rows: Row[];
  /** A query with nothing to show for it. */
  noResults: boolean;
}

const rowIcon = (row: Row) => (row.type === 'answer' ? row.answer.icon : row.hit.entry.icon);

/**
 * Set while a click outside is closing Spotlight. If that same click lands on
 * something that opens Spotlight (the menu bar magnifier), it must read as a
 * toggle and stay closed, as it does on a Mac.
 */
let closedByThisClick = false;
os.subscribe(() => {
  if (closedByThisClick && os.get().overlay === 'spotlight') os.setOverlay(null);
});

/** ⌘K and Ctrl+K summon Spotlight from anywhere on the desktop. */
function useSpotlightShortcut() {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey) || e.altKey || e.shiftKey || e.key.toLowerCase() !== 'k') return;
      if (os.get().power !== 'desktop') return;
      e.preventDefault();
      e.stopPropagation();
      if (!e.repeat) os.toggleOverlay('spotlight');
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, []);
}

const Highlighted: React.FC<{ text: string; ranges: Range[] }> = ({ text, ranges }) => {
  if (!ranges.length) return <>{text}</>;
  const parts: React.ReactNode[] = [];
  let cursor = 0;
  ranges.forEach(([start, end]) => {
    if (start > cursor) parts.push(text.slice(cursor, start));
    parts.push(
      <mark key={start} className="spotlight-match">
        {text.slice(start, end)}
      </mark>,
    );
    cursor = end;
  });
  if (cursor < text.length) parts.push(text.slice(cursor));
  return <>{parts}</>;
};

const SpotlightPanel: React.FC<{ closing: boolean }> = ({ closing }) => {
  const theme = useOS((s) => s.theme);
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState(0);

  const panelRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const ghostRef = useRef<HTMLDivElement>(null);
  const clipRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  /** Only a keyboard move scrolls the list: a click never should. */
  const scrollToSelection = useRef(false);

  const catalog = useMemo(() => buildCatalog(theme), [theme]);

  const view = useMemo<View>(() => {
    const answer = inlineAnswer(query);
    const sections = toSections(search(catalog, query), answer !== null);
    const rows: Row[] = [];
    if (answer) rows.push({ type: 'answer', id: `answer-${answer.id}`, answer });
    sections.forEach((section) => section.hits.forEach((hit) => rows.push({ type: 'hit', id: hit.entry.id, hit })));
    return { answer, sections, rows, noResults: query.trim() !== '' && rows.length === 0 };
  }, [catalog, query]);

  const hasContent = view.rows.length > 0 || view.noResults;
  // While the panel collapses back to the bare field, keep drawing what was there, so it is clipped away, not blanked.
  const lastView = useRef(view);
  if (hasContent) lastView.current = view;
  const shown = hasContent ? view : lastView.current;

  const selectedIndex = Math.min(selected, Math.max(0, view.rows.length - 1));
  const selectedRow: Row | undefined = view.rows[selectedIndex];
  const topRow: Row | undefined = view.rows[0];

  // ── What the field shows after the caret: the rest of the top hit, then what it is ──
  let completion = '';
  let hint = '';
  if (topRow && selectedIndex === 0 && query !== '') {
    if (topRow.type === 'answer') {
      hint = topRow.answer.fieldHint;
    } else {
      const { title, kindLabel } = topRow.hit.entry;
      if (title.toLowerCase().startsWith(query.toLowerCase())) {
        completion = title.slice(query.length);
        hint = ` — ${kindLabel}`;
      } else {
        hint = ` — ${title}`;
      }
    }
  }

  const close = () => os.setOverlay(null);

  const activate = (row: Row) => {
    close();
    if (row.type === 'hit') {
      row.hit.entry.run();
    } else if (row.answer.copyText && navigator.clipboard) {
      navigator.clipboard.writeText(row.answer.copyText).catch(() => undefined);
    }
  };

  const changeQuery = (value: string) => {
    setQuery(value);
    setSelected(0);
    if (listRef.current) listRef.current.scrollTop = 0;
  };

  const move = (delta: number) => {
    if (!view.rows.length) return;
    scrollToSelection.current = true;
    setSelected(Math.max(0, Math.min(view.rows.length - 1, selectedIndex + delta)));
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    switch (e.key) {
      case 'ArrowDown':
        e.preventDefault();
        move(1);
        break;
      case 'ArrowUp':
        e.preventDefault();
        move(-1);
        break;
      case 'Enter':
        e.preventDefault();
        if (selectedRow) activate(selectedRow);
        break;
      case 'Tab':
        // Tab never leaves the field: it accepts the top hit's name.
        e.preventDefault();
        if (topRow?.type === 'hit' && completion) changeQuery(topRow.hit.entry.title);
        break;
      case 'Escape':
        // The first Escape empties the field; with nothing typed it puts Spotlight away.
        e.preventDefault();
        e.stopPropagation();
        if (query) changeQuery('');
        else close();
        break;
    }
  };

  // Focus the field on open, and hand focus back to whatever had it on close.
  useLayoutEffect(() => {
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const input = inputRef.current;
    input?.focus({ preventScroll: true });
    return () => {
      // StrictMode rehearses this cleanup while Spotlight is still open: only hand focus back for real.
      if (os.get().overlay === 'spotlight') return;
      // Unless the visitor has already put focus somewhere else (a click outside).
      const active = document.activeElement;
      if (previous?.isConnected && (!active || active === document.body || active === input)) {
        previous.focus({ preventScroll: true });
      }
    };
  }, []);

  // While Spotlight is up, the field owns the keyboard. An app that focuses itself as it finishes
  // loading behind the panel (or any other script) gets the focus taken straight back.
  useEffect(() => {
    if (closing) return;
    const onFocusIn = (e: FocusEvent) => {
      const input = inputRef.current;
      const target = e.target;
      if (!input || !(target instanceof Node) || panelRef.current?.contains(target)) return;
      // A press outside has already closed Spotlight by the time focus follows it: leave that alone.
      if (os.get().overlay !== 'spotlight') return;
      input.focus({ preventScroll: true });
    };
    document.addEventListener('focusin', onFocusIn);
    return () => document.removeEventListener('focusin', onFocusIn);
  }, [closing]);

  // Grow and shrink the panel to fit the results. The height itself is animated in CSS.
  useLayoutEffect(() => {
    const clip = clipRef.current;
    const list = listRef.current;
    if (!clip || !list) return;
    const viewport = window.visualViewport;
    const fit = () => {
      // On a phone the keyboard covers the bottom of the screen: size the list to what is left.
      if (viewport) list.style.setProperty('--spotlight-viewport-h', `${viewport.height}px`);
      clip.style.height = `${hasContent ? list.offsetHeight : 0}px`;
    };
    fit();
    window.addEventListener('resize', fit);
    viewport?.addEventListener('resize', fit);
    return () => {
      window.removeEventListener('resize', fit);
      viewport?.removeEventListener('resize', fit);
    };
  }, [hasContent, shown]);

  // The completion is drawn behind the input, so it only lines up while the text is not scrolled.
  useLayoutEffect(() => {
    const input = inputRef.current;
    const ghost = ghostRef.current;
    if (input && ghost) ghost.hidden = input.scrollWidth > input.clientWidth + 1;
  }, [query]);

  useLayoutEffect(() => {
    if (!scrollToSelection.current) return;
    scrollToSelection.current = false;
    const list = listRef.current;
    const row = list?.querySelector<HTMLElement>('.spotlight-row.is-selected');
    if (!list || !row) return;
    if (selectedIndex === 0) {
      list.scrollTop = 0;
      return;
    }
    const margin = 6;
    const top = row.offsetTop - margin;
    const bottom = row.offsetTop + row.offsetHeight + margin;
    if (top < list.scrollTop) list.scrollTop = top;
    else if (bottom > list.scrollTop + list.clientHeight) list.scrollTop = bottom - list.clientHeight;
  }, [selectedIndex]);

  // No backdrop: a press anywhere else dismisses Spotlight and still reaches what was pressed.
  useEffect(() => {
    if (closing) return;
    let resetTimer = 0;
    const reset = () => {
      window.clearTimeout(resetTimer);
      window.removeEventListener('click', onClick, true);
      closedByThisClick = false;
    };
    // The click's own handlers run after this capture listener, so let them finish first.
    const onClick = () => window.setTimeout(reset, 0);
    const onPointerDown = (e: PointerEvent) => {
      if (panelRef.current?.contains(e.target as Node)) return;
      closedByThisClick = true;
      window.addEventListener('click', onClick, true);
      resetTimer = window.setTimeout(reset, 700);
      close();
    };
    const onWindowKeyDown = (e: KeyboardEvent) => {
      // Reached only if the field lost focus; the field handles Escape itself.
      if (e.key === 'Escape') close();
    };
    // A press inside an embedded page (Safari) never reaches this document: all we see is focus leaving for the frame.
    const onBlur = () => {
      if (document.activeElement instanceof HTMLIFrameElement) close();
    };
    window.addEventListener('pointerdown', onPointerDown, true);
    window.addEventListener('keydown', onWindowKeyDown);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown, true);
      window.removeEventListener('keydown', onWindowKeyDown);
      window.removeEventListener('blur', onBlur);
    };
  }, [closing]);

  let rowIndex = 0;
  const renderRow = (row: Row, isTop: boolean) => {
    const index = rowIndex++;
    const isSelected = index === selectedIndex;
    const common = {
      id: `spotlight-option-${index}`,
      role: 'option' as const,
      'aria-selected': isSelected,
      onPointerDown: () => setSelected(index),
      onClick: () => activate(row),
    };

    if (row.type === 'answer') {
      return (
        <div key={row.id} {...common} className={`spotlight-row spotlight-row--answer ${isSelected ? 'is-selected' : ''}`}>
          <span className="spotlight-row-icon">
            <ResultIcon icon={row.answer.icon} size={36} />
          </span>
          <span className="spotlight-row-text">
            <span className="spotlight-answer-detail">{row.answer.detail}</span>
            <span className="spotlight-answer-headline">{row.answer.headline}</span>
          </span>
          <span className="spotlight-row-kind">{row.answer.kindLabel}</span>
        </div>
      );
    }

    const { entry, ranges } = row.hit;
    return (
      <div key={row.id} {...common} className={`spotlight-row ${isTop ? 'spotlight-row--top' : ''} ${isSelected ? 'is-selected' : ''}`}>
        <span className="spotlight-row-icon">
          <ResultIcon icon={entry.icon} size={isTop ? 36 : 28} />
        </span>
        <span className="spotlight-row-text">
          <span className="spotlight-row-title">
            <Highlighted text={entry.title} ranges={ranges} />
          </span>
          <span className="spotlight-row-subtitle">{entry.subtitle}</span>
        </span>
        <span className="spotlight-row-kind">{entry.kindLabel}</span>
      </div>
    );
  };

  return (
    <div className={`spotlight ${closing ? 'is-closing' : ''}`}>
      <div
        ref={panelRef}
        className={`spotlight-panel ${hasContent ? 'has-results' : ''}`}
        role="dialog"
        aria-label="Spotlight"
        onMouseDown={(e) => {
          // Clicking a result or the glass must not take focus from the field.
          if (e.target !== inputRef.current) e.preventDefault();
        }}
      >
        <div className="spotlight-field">
          <Search className="spotlight-glyph" size={24} strokeWidth={2.25} aria-hidden="true" />
          <div className="spotlight-input-wrap">
            <div ref={ghostRef} className="spotlight-ghost" aria-hidden="true">
              <span className="spotlight-ghost-typed">{query}</span>
              <span className="spotlight-ghost-completion">{completion}</span>
              <span className="spotlight-ghost-hint">{hint}</span>
            </div>
            <input
              ref={inputRef}
              className="spotlight-input"
              type="text"
              value={query}
              onChange={(e) => changeQuery(e.target.value)}
              onKeyDown={onKeyDown}
              placeholder="Spotlight Search"
              spellCheck={false}
              autoComplete="off"
              autoCorrect="off"
              autoCapitalize="off"
              enterKeyHint="go"
              role="combobox"
              aria-label="Spotlight Search"
              aria-expanded={view.rows.length > 0}
              aria-controls="spotlight-results"
              aria-autocomplete="list"
              aria-activedescendant={selectedRow ? `spotlight-option-${selectedIndex}` : undefined}
            />
          </div>
          {selectedRow && (
            <span key={selectedRow.id} className="spotlight-field-icon" aria-hidden="true">
              <ResultIcon icon={rowIcon(selectedRow)} size={32} />
            </span>
          )}
        </div>

        <div ref={clipRef} className="spotlight-clip" inert={!hasContent}>
          <div ref={listRef} id="spotlight-results" className="spotlight-results" role="listbox" aria-label="Results">
            {shown.noResults && <div className="spotlight-empty">No Results</div>}
            {shown.answer && (
              <div className="spotlight-section" role="group" aria-label="Top Hit">
                <div className="spotlight-section-title">Top Hit</div>
                {renderRow(shown.rows[0], true)}
              </div>
            )}
            {shown.sections.map((section) => (
              <div key={section.id} className="spotlight-section" role="group" aria-label={section.title}>
                <div className="spotlight-section-title">{section.title}</div>
                {section.hits.map((hit) => renderRow({ type: 'hit', id: hit.entry.id, hit }, section.id === 'top'))}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};

export const Spotlight: React.FC = () => {
  const isOpen = useOS((s) => s.overlay === 'spotlight');
  const { mounted, closing, generation } = usePresence(isOpen, EXIT_MS);
  useSpotlightShortcut();

  if (!mounted) return null;
  return <SpotlightPanel key={generation} closing={closing} />;
};
