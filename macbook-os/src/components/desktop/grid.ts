import { DOCK_RESERVE } from '../../os/apps';
import { Cell } from './desktopStore';

/**
 * Finder's desktop grid. Cells are anchored to the top-right corner of the
 * desktop, so the first icon sits where macOS puts the first file and the
 * layout survives any window resize without re-measuring.
 * Mirrored by the --desktop-cell-* properties in desktop.css.
 */
export const CELL_W = 104;
export const CELL_H = 112;
const MARGIN_TOP = 10;
const MARGIN_SIDE = 6;

export interface GridSize {
  cols: number;
  rows: number;
}

export const cellKey = (cell: Cell) => `${cell.col}:${cell.row}`;

export function gridSize(width: number, height: number): GridSize {
  return {
    cols: Math.max(1, Math.floor((width - MARGIN_SIDE * 2) / CELL_W)),
    rows: Math.max(1, Math.floor((height - MARGIN_TOP - DOCK_RESERVE) / CELL_H)),
  };
}

/** Where a cell's box sits, as offsets from the desktop's top-right corner. */
export const cellOffset = (cell: Cell) => ({
  right: MARGIN_SIDE + cell.col * CELL_W,
  top: MARGIN_TOP + cell.row * CELL_H,
});

export const clampCell = (cell: Cell, size: GridSize): Cell => ({
  col: Math.max(0, Math.min(size.cols - 1, cell.col)),
  row: Math.max(0, Math.min(size.rows - 1, cell.row)),
});

/** The free cell closest to `want`, preferring the same column (icons fall down their column first). */
export function nearestFree(want: Cell, size: GridSize, taken: ReadonlySet<string>): Cell {
  let best: Cell | null = null;
  let bestScore = Infinity;
  for (let col = 0; col < size.cols; col++) {
    for (let row = 0; row < size.rows; row++) {
      if (taken.has(cellKey({ col, row }))) continue;
      const dc = col - want.col;
      const dr = row - want.row;
      const score = dc * dc * 1.2 + dr * dr;
      if (score < bestScore) {
        bestScore = score;
        best = { col, row };
      }
    }
  }
  // A desktop with no free cell at all: stack on the wanted one rather than lose the icon.
  return best ?? want;
}

/** Fill cells from the top-right corner down each column, skipping blocked ones. */
export function packCells(ids: string[], size: GridSize, blocked: ReadonlySet<string>): Record<string, Cell> {
  const out: Record<string, Cell> = {};
  let col = 0;
  let row = 0;
  const advance = () => {
    row += 1;
    if (row >= size.rows) {
      row = 0;
      col += 1;
    }
  };
  ids.forEach((id) => {
    while (col < size.cols && blocked.has(cellKey({ col, row }))) advance();
    out[id] = col < size.cols ? { col, row } : { col: 0, row: 0 };
    advance();
  });
  return out;
}

/**
 * The cells the icons actually occupy on this screen. A saved cell is kept when it
 * still exists and is free; otherwise the icon is re-flowed.
 */
export function resolveCells(
  ids: string[],
  cells: Record<string, Cell>,
  size: GridSize,
  blocked: ReadonlySet<string>,
): Record<string, Cell> {
  const out: Record<string, Cell> = {};
  const taken = new Set(blocked);
  const homeless: string[] = [];
  ids.forEach((id) => {
    const cell = cells[id];
    const fits = cell && cell.col < size.cols && cell.row < size.rows && cell.col >= 0 && cell.row >= 0;
    if (fits && !taken.has(cellKey(cell))) {
      out[id] = cell;
      taken.add(cellKey(cell));
    } else homeless.push(id);
  });
  // Icons whose cell is gone flow, in order, into the first free cells from the top-right corner.
  return { ...out, ...packCells(homeless, size, taken) };
}

interface Box {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/** Cells covered by `boxes` (in desktop coordinates): icons flow around widgets, as in Sonoma. */
export function blockedCells(boxes: Box[], width: number, size: GridSize): string[] {
  const keys: string[] = [];
  for (let col = 0; col < size.cols; col++) {
    for (let row = 0; row < size.rows; row++) {
      const { right, top } = cellOffset({ col, row });
      const cell: Box = { left: width - right - CELL_W, right: width - right, top, bottom: top + CELL_H };
      const hit = boxes.some((b) => b.left < cell.right && b.right > cell.left && b.top < cell.bottom && b.bottom > cell.top);
      if (hit) keys.push(cellKey({ col, row }));
    }
  }
  return keys;
}
