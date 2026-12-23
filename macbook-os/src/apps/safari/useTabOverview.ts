import { RefObject, useCallback, useEffect, useLayoutEffect, useRef } from 'react';
import { SPRING } from '../../os/motion';
import { os } from '../../os/store';

interface TabOverviewOptions {
  rootRef: RefObject<HTMLDivElement | null>;
  pagesRef: RefObject<HTMLDivElement | null>;
  chromeRef: RefObject<HTMLElement | null>;
  open: boolean;
  tabCount: number;
  /** Whether Safari is the frontmost window: Escape only closes the overview then. */
  isActive: boolean;
  onClose: () => void;
}

const HOSTS = ':scope > .saf-host';
const RESTING_CLIP = 'inset(0px 0px 0px 0px round 0px)';

/**
 * The tab overview. Every tab's page is already mounted, full size and stacked;
 * opening the overview shrinks each one into its place in a grid, so the
 * thumbnails are the live pages themselves. Positions are written straight to
 * the elements (and re-written on resize) and CSS transitions carry the motion.
 */
export function useTabOverview({ rootRef, pagesRef, chromeRef, open, tabCount, isActive, onClose }: TabOverviewOptions) {
  const openRef = useRef(open);
  const settleTimer = useRef(0);
  const mounted = useRef(false);

  const layout = useCallback(() => {
    const pages = pagesRef.current;
    const chrome = chromeRef.current;
    if (!pages || !chrome) return;
    const hosts = Array.from(pages.querySelectorAll<HTMLElement>(HOSTS));
    if (!openRef.current) {
      hosts.forEach((host) => {
        host.style.transform = '';
        // Kept as an inset so the corners can animate back; cleared when the motion ends.
        if (host.style.clipPath) host.style.clipPath = RESTING_CLIP;
      });
      return;
    }

    const cells = Array.from(pages.querySelectorAll<HTMLElement>('.saf-ov-cell'));
    const width = pages.clientWidth;
    const top = chrome.offsetHeight;
    const viewHeight = pages.clientHeight - top;
    const narrow = width < 560;
    const count = hosts.length;
    const cols = Math.min(count, narrow ? 2 : count > 6 ? 4 : 3);
    const rows = Math.ceil(count / cols);
    const gapX = 28;
    const gapY = 14;
    const labelHeight = 34;
    const marginX = narrow ? 20 : 44;
    const marginY = 26;
    const scale = Math.min(
      0.46,
      (width - marginX * 2 - gapX * (cols - 1)) / cols / width,
      (viewHeight - marginY * 2 - rows * labelHeight - gapY * (rows - 1)) / rows / viewHeight,
    );
    const cellW = width * scale;
    const cellH = viewHeight * scale;
    const gridH = rows * (cellH + labelHeight) + gapY * (rows - 1);
    const originY = top + Math.max(marginY, (viewHeight - gridH) * 0.42);

    hosts.forEach((host, index) => {
      const row = Math.floor(index / cols);
      const inRow = row === rows - 1 ? count - row * cols : cols;
      const rowW = inRow * cellW + (inRow - 1) * gapX;
      const x = (width - rowW) / 2 + (index % cols) * (cellW + gapX);
      const y = originY + row * (cellH + labelHeight + gapY);
      // The strip that sits under the toolbar is cropped away, so the thumbnail is just the page.
      host.style.transform = `translate(${x}px, ${y - top * scale}px) scale(${scale})`;
      host.style.clipPath = `inset(${top}px 0px 0px 0px round ${8 / scale}px)`;
      const cell = cells[index];
      if (cell) {
        cell.style.left = `${x}px`;
        cell.style.top = `${y}px`;
        cell.style.width = `${cellW}px`;
        cell.style.height = `${cellH}px`;
      }
    });
  }, [pagesRef, chromeRef]);

  useLayoutEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const changed = openRef.current !== open;
    openRef.current = open;
    if (!mounted.current) {
      mounted.current = true;
      return;
    }
    if (!changed && !open) return;
    // The attribute switches the transitions on for exactly as long as the pages are in flight.
    root.toggleAttribute('data-ov-anim', true);
    layout();
    window.clearTimeout(settleTimer.current);
    settleTimer.current = window.setTimeout(() => {
      root.removeAttribute('data-ov-anim');
      if (openRef.current) return;
      pagesRef.current?.querySelectorAll<HTMLElement>(HOSTS).forEach((host) => {
        host.style.clipPath = '';
      });
    }, SPRING.smooth.duration + 60);
  }, [open, tabCount, layout, rootRef, pagesRef]);

  // Resizing the window with the overview open re-lays the grid without going through React.
  useEffect(() => {
    const pages = pagesRef.current;
    if (!pages) return;
    const observer = new ResizeObserver(() => {
      if (openRef.current) layout();
    });
    observer.observe(pages);
    return () => {
      observer.disconnect();
      window.clearTimeout(settleTimer.current);
    };
  }, [layout, pagesRef]);

  useEffect(() => {
    if (!open || !isActive) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !os.get().overlay) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, isActive, onClose]);
}
