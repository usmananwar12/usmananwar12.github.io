import React, { useCallback, useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef } from 'react';
import { useOS } from '../../os/store';
import { Token, tokenize } from './tokenize';
import { Language } from './workspace';

const LINE_HEIGHT = 18;
const TAB = '    ';
/** Minimap geometry: one source line is MM_PITCH px tall, one character MM_CHAR px wide. */
const MM_PITCH = 3;
const MM_CHAR = 1.1;
const MM_WIDTH = 68;

export type LineChange = 'added' | 'modified' | null;

/** Classify each line of `next` against `base` with a line-level LCS, as the dirty-diff gutter does. */
export function diffLines(base: string, next: string): LineChange[] {
  const a = base.split('\n');
  const b = next.split('\n');
  if (base === next) return b.map(() => null);
  const lcs = Array.from({ length: a.length + 1 }, () => new Uint16Array(b.length + 1));
  for (let i = a.length - 1; i >= 0; i--) {
    for (let j = b.length - 1; j >= 0; j--) {
      lcs[i][j] = a[i] === b[j] ? lcs[i + 1][j + 1] + 1 : Math.max(lcs[i + 1][j], lcs[i][j + 1]);
    }
  }
  const out: LineChange[] = b.map(() => null);
  let i = 0;
  let j = 0;
  /** Removed lines not yet paired with an added one: a pair reads as a modification. */
  let removed = 0;
  while (j < b.length) {
    if (i < a.length && a[i] === b[j]) {
      i++;
      j++;
      removed = 0;
    } else if (i < a.length && lcs[i + 1][j] >= lcs[i][j + 1]) {
      i++;
      removed++;
    } else {
      out[j++] = removed > 0 ? 'modified' : 'added';
      removed = Math.max(0, removed - 1);
    }
  }
  return out;
}

export interface EditorHandle {
  /** Put the caret at the start of a line (0-based), scroll it into view and focus the editor. */
  reveal: (line: number, column?: number, length?: number) => void;
  focus: () => void;
}

interface EditorProps {
  ref?: React.Ref<EditorHandle>;
  /** Changes when a different document is shown, so scroll and caret reset. */
  docKey: string;
  language: Language;
  content: string;
  minimap: boolean;
  /** Per line: how it differs from the last commit, for the gutter's change bars. */
  diff: LineChange[];
  onChange: (content: string) => void;
  onSave: () => void;
  /** Called on every caret move. Must not set React state: it runs while a selection is dragged. */
  onCursor: (line: number, column: number, selected: number) => void;
}

/** Leading indent of each line in tab stops; blank lines inherit from their neighbours so guides run unbroken. */
function indentLevels(lines: string[]): number[] {
  const own = lines.map((l) => (l.trim() ? Math.floor(/^ */.exec(l)![0].length / TAB.length) : -1));
  return own.map((level, i) => {
    if (level !== -1) return level;
    let before = 0;
    let after = 0;
    for (let j = i - 1; j >= 0; j--) if (own[j] !== -1) { before = own[j]; break; }
    for (let j = i + 1; j < own.length; j++) if (own[j] !== -1) { after = own[j]; break; }
    return Math.min(before, after);
  });
}

const Line: React.FC<{ tokens: Token[]; guides: number }> = React.memo(({ tokens, guides }) => (
  <div className="vsc-line">
    {guides > 0 &&
      Array.from({ length: guides }, (_, g) => (
        <i key={g} className="vsc-guide" style={{ left: `${g * TAB.length}ch` }} />
      ))}
    {tokens.length === 0
      ? '\u200b'
      : tokens.map((tok, i) =>
          tok.type === 'plain' ? tok.text : (
            <span key={i} className={`tk-${tok.type}`}>
              {tok.text}
            </span>
          ),
        )}
  </div>
));

/**
 * A real, editable code editor: a transparent textarea carries the caret and
 * the selection, and the tokenized text is painted over it in the same metrics.
 * Caret tracking, the current-line box and the minimap slider are written
 * straight to the DOM, so dragging a selection never re-renders React.
 */
export const Editor: React.FC<EditorProps> = ({ ref, docKey, language, content, minimap, diff, onChange, onSave, onCursor }) => {
  const theme = useOS((s) => s.theme);
  const rootRef = useRef<HTMLDivElement>(null);
  const scrollerRef = useRef<HTMLDivElement>(null);
  const areaRef = useRef<HTMLTextAreaElement>(null);
  const gutterRef = useRef<HTMLDivElement>(null);
  const lineBoxRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const sliderRef = useRef<HTMLDivElement>(null);
  const activeLine = useRef(-1);
  const shownDoc = useRef<string | null>(null);
  const onCursorRef = useRef(onCursor);
  onCursorRef.current = onCursor;

  const lines = useMemo(() => content.split('\n'), [content]);
  const tokens = useMemo(() => tokenize(content, language), [content, language]);
  const guides = useMemo(() => indentLevels(lines), [lines]);
  const longest = useMemo(() => lines.reduce((max, l) => Math.max(max, l.length), 0), [lines]);

  const syncCaret = useCallback(() => {
    const area = areaRef.current;
    if (!area) return;
    const head = area.selectionDirection === 'backward' ? area.selectionStart : area.selectionEnd;
    const before = area.value.slice(0, head);
    const line = before.split('\n').length - 1;
    const column = head - (before.lastIndexOf('\n') + 1);
    const selected = area.selectionEnd - area.selectionStart;

    const box = lineBoxRef.current;
    if (box) {
      box.style.transform = `translateY(${line * LINE_HEIGHT}px)`;
      box.style.opacity = selected === 0 ? '1' : '0';
    }
    if (line !== activeLine.current) {
      const numbers = gutterRef.current?.children;
      numbers?.[activeLine.current]?.classList.remove('is-active');
      numbers?.[line]?.classList.add('is-active');
      activeLine.current = line;
    }
    onCursorRef.current(line, column, selected);
  }, []);

  const syncSlider = useCallback(() => {
    const scroller = scrollerRef.current;
    const slider = sliderRef.current;
    if (!scroller || !slider) return;
    const scale = MM_PITCH / LINE_HEIGHT;
    slider.style.height = `${Math.max(12, scroller.clientHeight * scale)}px`;
    slider.style.transform = `translateY(${scroller.scrollTop * scale}px)`;
  }, []);

  const clearActiveLine = () => {
    activeLine.current = -1;
    gutterRef.current?.querySelector('.is-active')?.classList.remove('is-active');
  };

  // A new document starts at the top with the caret on line 1. The guard keeps a
  // re-run of this effect (React re-mounting it) from undoing a jump to a line.
  useLayoutEffect(() => {
    const area = areaRef.current;
    const scroller = scrollerRef.current;
    if (!area || !scroller || shownDoc.current === docKey) return;
    shownDoc.current = docKey;
    area.setSelectionRange(0, 0);
    scroller.scrollTop = 0;
    scroller.scrollLeft = 0;
    clearActiveLine();
    syncCaret();
    syncSlider();
  }, [docKey, syncCaret, syncSlider]);

  // An edit that adds or removes lines shifts which number is the current one.
  useLayoutEffect(() => {
    clearActiveLine();
    syncCaret();
  }, [lines.length, syncCaret]);

  useEffect(() => {
    const onSelection = () => {
      if (document.activeElement === areaRef.current) syncCaret();
    };
    document.addEventListener('selectionchange', onSelection);
    return () => document.removeEventListener('selectionchange', onSelection);
  }, [syncCaret]);

  useEffect(() => {
    const scroller = scrollerRef.current;
    if (!scroller) return;
    const observer = new ResizeObserver(syncSlider);
    observer.observe(scroller);
    return () => observer.disconnect();
  }, [syncSlider]);

  // Paint the minimap: every token becomes a small block in its own colour.
  useEffect(() => {
    const canvas = canvasRef.current;
    const root = rootRef.current;
    if (!canvas || !root || !minimap) return;
    const dpr = window.devicePixelRatio || 1;
    const height = Math.max(1, tokens.length * MM_PITCH);
    canvas.width = MM_WIDTH * dpr;
    canvas.height = height * dpr;
    canvas.style.height = `${height}px`;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, MM_WIDTH, height);
    const style = getComputedStyle(root);
    const colours = new Map<string, string>();
    const colourOf = (type: string) => {
      let c = colours.get(type);
      if (!c) {
        c = style.getPropertyValue(`--vsc-tok-${type}`).trim() || style.getPropertyValue('--vsc-editor-fg').trim();
        colours.set(type, c);
      }
      return c;
    };
    ctx.globalAlpha = 0.62;
    tokens.forEach((line, row) => {
      let col = 0;
      line.forEach((tok) => {
        const lead = tok.type === 'plain' ? /^\s*/.exec(tok.text)![0].length : 0;
        const body = tok.text.trimEnd().length - lead;
        if (body > 0) {
          ctx.fillStyle = colourOf(tok.type);
          ctx.fillRect(4 + (col + lead) * MM_CHAR, row * MM_PITCH, body * MM_CHAR, MM_PITCH - 1);
        }
        col += tok.text.length;
      });
    });
    syncSlider();
  }, [tokens, minimap, theme, syncSlider]);

  const reveal = useCallback(
    (line: number, column = 0, length = 0) => {
      const area = areaRef.current;
      const scroller = scrollerRef.current;
      if (!area || !scroller) return;
      const all = area.value.split('\n');
      const target = Math.max(0, Math.min(line, all.length - 1));
      const offset = all.slice(0, target).reduce((sum, l) => sum + l.length + 1, 0) + column;
      area.focus({ preventScroll: true });
      area.setSelectionRange(offset, offset + length);
      const top = target * LINE_HEIGHT;
      if (top < scroller.scrollTop || top > scroller.scrollTop + scroller.clientHeight - LINE_HEIGHT * 2) {
        scroller.scrollTop = Math.max(0, top - scroller.clientHeight / 3);
      }
      syncCaret();
    },
    [syncCaret],
  );

  useImperativeHandle(ref, () => ({ reveal, focus: () => areaRef.current?.focus({ preventScroll: true }) }), [reveal]);

  const insert = (text: string) => {
    const area = areaRef.current;
    if (!area) return;
    // execCommand keeps the edit on the native undo stack; setRangeText is the fallback.
    if (!document.execCommand('insertText', false, text)) {
      area.setRangeText(text, area.selectionStart, area.selectionEnd, 'end');
      onChange(area.value);
    }
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    const area = e.currentTarget;
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') {
      e.preventDefault();
      onSave();
    } else if (e.key === 'Tab' && !e.metaKey && !e.ctrlKey && !e.altKey) {
      e.preventDefault();
      insert(TAB);
    } else if (e.key === 'Enter' && !e.metaKey && !e.ctrlKey) {
      e.preventDefault();
      const before = area.value.slice(0, area.selectionStart);
      const current = before.slice(before.lastIndexOf('\n') + 1);
      const indent = /^ */.exec(current)![0];
      insert('\n' + indent + (/[{([]\s*$/.test(current) ? TAB : ''));
    } else if (e.key === 'Escape') {
      area.blur();
    }
  };

  /** Clicking or dragging on the minimap scrolls the editor so that line sits mid-view. */
  const onMinimapPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const scroller = scrollerRef.current;
    if (!scroller) return;
    const strip = e.currentTarget;
    strip.setPointerCapture(e.pointerId);
    const top = strip.getBoundingClientRect().top;
    const scrollTo = (clientY: number) => {
      const line = (clientY - top) / MM_PITCH;
      scroller.scrollTop = line * LINE_HEIGHT - scroller.clientHeight / 2;
    };
    scrollTo(e.clientY);
    const move = (ev: PointerEvent) => scrollTo(ev.clientY);
    const up = () => {
      strip.removeEventListener('pointermove', move);
      strip.removeEventListener('pointerup', up);
      strip.removeEventListener('pointercancel', up);
    };
    strip.addEventListener('pointermove', move);
    strip.addEventListener('pointerup', up);
    strip.addEventListener('pointercancel', up);
  };

  return (
    <div ref={rootRef} className="vsc-editor">
      <div ref={scrollerRef} className="vsc-scroller" onScroll={syncSlider}>
        <div className="vsc-code" style={{ height: (lines.length + 3) * LINE_HEIGHT }}>
          <div ref={gutterRef} className="vsc-gutter" aria-hidden="true">
            {lines.map((_, i) => (
              <div key={i} className="vsc-ln" data-change={diff[i] ?? undefined}>
                {i + 1}
              </div>
            ))}
          </div>
          <div className="vsc-text" style={{ minWidth: `calc(${longest}ch + 48px)` }}>
            <div ref={lineBoxRef} className="vsc-line-box" />
            <textarea
              ref={areaRef}
              className="vsc-input"
              value={content}
              onChange={(e) => onChange(e.target.value)}
              onKeyDown={onKeyDown}
              onFocus={syncCaret}
              onClick={syncCaret}
              onKeyUp={syncCaret}
              spellCheck={false}
              autoCapitalize="off"
              autoCorrect="off"
              autoComplete="off"
              wrap="off"
              aria-label="Editor content"
            />
            <div className="vsc-lines" aria-hidden="true">
              {tokens.map((line, i) => (
                <Line key={i} tokens={line} guides={guides[i]} />
              ))}
            </div>
          </div>
        </div>
      </div>
      {minimap && (
        <div className="vsc-minimap" onPointerDown={onMinimapPointerDown} aria-hidden="true">
          <canvas ref={canvasRef} style={{ width: MM_WIDTH }} />
          <div ref={sliderRef} className="vsc-minimap-slider" />
        </div>
      )}
    </div>
  );
};
