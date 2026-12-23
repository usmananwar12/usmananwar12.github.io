/**
 * Path helpers for the generated project figures. Everything is emitted as a
 * `<path>` so each stroke can be drawn in with the same dash animation.
 */

/** One drawable stroke: path data, draw order (stagger), optional modifier class. */
export type Stroke = [d: string, order: number, cls?: string];

export const rect = (x: number, y: number, w: number, h: number) => `M${x},${y}h${w}v${h}h${-w}z`;

export const circle = (cx: number, cy: number, r: number) =>
  `M${cx - r},${cy}a${r},${r} 0 1,1 ${2 * r},0a${r},${r} 0 1,1 ${-2 * r},0`;

export const diamond = (cx: number, cy: number, r: number) =>
  `M${cx},${cy - r}l${r},${r}l${-r},${r}l${-r},${-r}z`;

/** Open chevron arrowhead whose tip sits at (x, y). */
export const head = (x: number, y: number, dir: 'r' | 'l' | 'u' | 'd', s = 6) => {
  switch (dir) {
    case 'r':
      return `M${x - s},${y - s}L${x},${y}L${x - s},${y + s}`;
    case 'l':
      return `M${x + s},${y - s}L${x},${y}L${x + s},${y + s}`;
    case 'u':
      return `M${x - s},${y + s}L${x},${y}L${x + s},${y + s}`;
    default:
      return `M${x - s},${y - s}L${x},${y}L${x + s},${y - s}`;
  }
};
