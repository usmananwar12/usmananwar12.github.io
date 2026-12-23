/**
 * Where every window goes in Mission Control.
 *
 * All windows shrink by the same factor and are set out in rows, without
 * overlapping, in the area between the Spaces bar and the Dock. Rows are cut
 * from the windows' top-to-bottom order and each row keeps its left-to-right
 * order, so a window that was top-left ends up top-left. Among the ways of
 * cutting the rows, the one that keeps the windows largest wins; near-ties go
 * to the one that moves them least.
 */
import { DOCK_RESERVE, MENUBAR_HEIGHT, MOBILE_BREAKPOINT } from '../../os/apps';
import { Frame, Pose } from '../../os/windowMotion';
import { AppId } from '../../types/os';

export interface Arrangeable {
  id: AppId;
  /** Where the window rests on the desktop. */
  frame: Frame;
  z: number;
}

export interface Slot {
  id: AppId;
  home: Frame;
  /** The window's pose in the arrangement (its frame is transformed from the top-left corner). */
  pose: Pose;
  /** What that pose covers on screen. */
  rect: Frame;
  /** Room the title beneath it may take before it has to truncate. */
  labelWidth: number;
}

/** Height of the Spaces bar under the menu bar while it only shows names. Mirrors `--mc-bar-h`. */
export const BAR_HEIGHT = 38;
/** Space between a window and the title beneath it. */
export const LABEL_GAP = 10;
/** Height of that title row. Mirrors `.mc-label` in missioncontrol.css. */
const LABEL_HEIGHT = 22;
/** Windows never stay larger than this, so even a lone window visibly steps back. */
const MAX_SCALE = 0.72;

/** Arrangements within this share of the largest scale count as equally good; the calmer one wins. */
const NEAR_TIE = 0.96;

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** The Spaces bar once it has opened to show thumbnails: the picture, its name, and the air around them. */
export function barMetrics() {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const thumbHeight = Math.round(clamp(vh * 0.1, 56, 96));
  const thumbWidth = Math.round(clamp(thumbHeight * (vw / vh), thumbHeight * 0.5, thumbHeight * 2.2));
  return { thumbWidth, thumbHeight, openHeight: thumbHeight + 46 };
}

interface Area {
  x: number;
  y: number;
  width: number;
  height: number;
  gapX: number;
  gapY: number;
}

function arrangementArea(barExpanded: boolean): Area {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const phone = vw <= MOBILE_BREAKPOINT;
  const side = phone ? 14 : clamp(vw * 0.045, 24, 84);
  const top = MENUBAR_HEIGHT + (barExpanded ? barMetrics().openHeight : BAR_HEIGHT) + (phone ? 16 : 24);
  const bottom = vh - DOCK_RESERVE - (phone ? 8 : 14);
  return {
    x: side,
    y: top,
    width: Math.max(120, vw - 2 * side),
    height: Math.max(120, bottom - top),
    gapX: phone ? 14 : clamp(vw * 0.03, 24, 52),
    gapY: phone ? 14 : 22,
  };
}

const centreX = (f: Frame) => f.x + f.width / 2;
const centreY = (f: Frame) => f.y + f.height / 2;

/** Set out rows of windows at the largest scale that fits them all. */
function place(rows: Arrangeable[][], area: Area): { slots: Slot[]; scale: number; travel: number } {
  let scale = MAX_SCALE;
  let stackedHeight = 0;
  for (const row of rows) {
    const width = row.reduce((sum, item) => sum + item.frame.width, 0);
    scale = Math.min(scale, (area.width - area.gapX * (row.length - 1)) / width);
    stackedHeight += Math.max(...row.map((item) => item.frame.height));
  }
  const chrome = rows.length * (LABEL_GAP + LABEL_HEIGHT) + (rows.length - 1) * area.gapY;
  scale = Math.max(0.05, Math.min(scale, (area.height - chrome) / stackedHeight));

  const slots: Slot[] = [];
  let travel = 0;
  let y = area.y + (area.height - (stackedHeight * scale + chrome)) / 2;
  for (const row of rows) {
    const rowHeight = Math.max(...row.map((item) => item.frame.height)) * scale;
    const rowWidth = row.reduce((sum, item) => sum + item.frame.width * scale, 0) + area.gapX * (row.length - 1);
    let x = area.x + (area.width - rowWidth) / 2;
    for (const item of row) {
      const width = item.frame.width * scale;
      const height = item.frame.height * scale;
      const rect = { x: Math.round(x), y: Math.round(y + (rowHeight - height) / 2), width, height };
      slots.push({
        id: item.id,
        home: item.frame,
        pose: { x: rect.x, y: rect.y, scale },
        rect,
        labelWidth: Math.max(72, width + area.gapX - 12),
      });
      travel += (centreX(rect) - centreX(item.frame)) ** 2 + (centreY(rect) - centreY(item.frame)) ** 2;
      x += width + area.gapX;
    }
    y += rowHeight + LABEL_GAP + LABEL_HEIGHT + area.gapY;
  }
  return { slots, scale, travel };
}

export function arrangeWindows(items: Arrangeable[], barExpanded: boolean): Slot[] {
  if (!items.length) return [];
  const area = arrangementArea(barExpanded);
  // Top to bottom; windows stacked on one spot fall back to their front-to-back order.
  const ordered = [...items].sort(
    (a, b) => centreY(a.frame) - centreY(b.frame) || centreX(a.frame) - centreX(b.frame) || b.z - a.z,
  );
  const n = ordered.length;

  const candidates: ReturnType<typeof place>[] = [];
  // Every way of cutting the ordered list into rows: one bit per possible cut. There are at most 11 windows.
  for (let cuts = 0; cuts < 1 << (n - 1); cuts++) {
    const rows: Arrangeable[][] = [[]];
    ordered.forEach((item, i) => {
      rows[rows.length - 1].push(item);
      if (i < n - 1 && cuts & (1 << i)) rows.push([]);
    });
    rows.forEach((row) => row.sort((a, b) => centreX(a.frame) - centreX(b.frame) || a.z - b.z));
    candidates.push(place(rows, area));
  }
  const largest = Math.max(...candidates.map((candidate) => candidate.scale));
  return candidates
    .filter((candidate) => candidate.scale >= largest * NEAR_TIE)
    .reduce((best, candidate) => (candidate.travel < best.travel ? candidate : best)).slots;
}
