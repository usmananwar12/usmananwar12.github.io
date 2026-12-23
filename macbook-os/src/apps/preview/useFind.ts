import { RefObject, useCallback, useEffect, useRef, useState } from 'react';

const ALL = 'pv-find';
const CURRENT = 'pv-find-current';

/** The CSS Custom Highlight registry, where the browser has one. Painting matches needs no DOM changes. */
function registry(): Map<string, Highlight> | null {
  if (typeof CSS === 'undefined' || !('highlights' in CSS) || typeof Highlight === 'undefined') return null;
  return CSS.highlights as unknown as Map<string, Highlight>;
}

function findRanges(root: HTMLElement, query: string): Range[] {
  const needle = query.toLowerCase();
  const ranges: Range[] = [];
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let text = walker.nextNode(); text; text = walker.nextNode()) {
    const hay = (text.nodeValue ?? '').toLowerCase();
    for (let at = hay.indexOf(needle); at !== -1; at = hay.indexOf(needle, at + needle.length)) {
      const range = new Range();
      range.setStart(text, at);
      range.setEnd(text, at + needle.length);
      ranges.push(range);
    }
  }
  return ranges;
}

/**
 * Find in the document: every match is highlighted, one is current, and
 * `step` moves to the next or previous match, calling `reveal` with its rect.
 */
export function useFind(root: RefObject<HTMLElement | null>, query: string, reveal: (rect: DOMRect) => void) {
  const ranges = useRef<Range[]>([]);
  const [count, setCount] = useState(0);
  const [current, setCurrent] = useState(0);
  const currentRef = useRef(0);
  const revealRef = useRef(reveal);
  revealRef.current = reveal;

  const show = useCallback((index: number) => {
    const range = ranges.current[index];
    const reg = registry();
    if (!range) {
      reg?.delete(CURRENT);
      return;
    }
    reg?.set(CURRENT, new Highlight(range));
    revealRef.current(range.getBoundingClientRect());
  }, []);

  useEffect(() => {
    const reg = registry();
    const q = query.trim();
    ranges.current = q && root.current ? findRanges(root.current, q) : [];
    setCount(ranges.current.length);
    currentRef.current = 0;
    setCurrent(0);
    if (ranges.current.length) reg?.set(ALL, new Highlight(...ranges.current));
    else reg?.delete(ALL);
    show(0);
    return () => {
      reg?.delete(ALL);
      reg?.delete(CURRENT);
    };
  }, [query, root, show]);

  const step = useCallback(
    (dir: 1 | -1) => {
      const n = ranges.current.length;
      if (!n) return;
      const next = (currentRef.current + dir + n) % n;
      currentRef.current = next;
      setCurrent(next);
      show(next);
    },
    [show],
  );

  return { count, current, step };
}
