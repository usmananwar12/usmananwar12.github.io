/**
 * Apple's continuous-corner rounded rectangle (the "squircle"), as three cubic
 * segments per corner. A plain rx/ry rect reads as a web button next to it,
 * because its curvature starts abruptly where the straight edge ends.
 * `r` must stay below ~0.32 of the shorter side.
 */
export function squirclePath(x: number, y: number, w: number, h: number, r: number): string {
  const f = (n: number) => Math.round(n * 100) / 100;
  const a = 1.52866483;
  const b = 1.08849296;
  const c = 0.86840694;
  const d = 0.63149379;
  const e = 0.07491139;
  const g = 0.37282383;
  const k = 0.16905956;
  const tl = (px: number, py: number) => `${f(x + px * r)} ${f(y + py * r)}`;
  const tr = (px: number, py: number) => `${f(x + w - px * r)} ${f(y + py * r)}`;
  const br = (px: number, py: number) => `${f(x + w - px * r)} ${f(y + h - py * r)}`;
  const bl = (px: number, py: number) => `${f(x + px * r)} ${f(y + h - py * r)}`;
  return [
    `M${tl(a, 0)}`,
    `L${tr(a, 0)}`,
    `C${tr(b, 0)} ${tr(c, 0)} ${tr(d, e)}`,
    `C${tr(g, k)} ${tr(k, g)} ${tr(e, d)}`,
    `C${tr(0, c)} ${tr(0, b)} ${tr(0, a)}`,
    `L${br(0, a)}`,
    `C${br(0, b)} ${br(0, c)} ${br(e, d)}`,
    `C${br(k, g)} ${br(g, k)} ${br(d, e)}`,
    `C${br(c, 0)} ${br(b, 0)} ${br(a, 0)}`,
    `L${bl(a, 0)}`,
    `C${bl(b, 0)} ${bl(c, 0)} ${bl(d, e)}`,
    `C${bl(g, k)} ${bl(k, g)} ${bl(e, d)}`,
    `C${bl(0, c)} ${bl(0, b)} ${bl(0, a)}`,
    `L${tl(0, a)}`,
    `C${tl(0, b)} ${tl(0, c)} ${tl(e, d)}`,
    `C${tl(k, g)} ${tl(g, k)} ${tl(d, e)}`,
    `C${tl(c, 0)} ${tl(b, 0)} ${tl(a, 0)}`,
    'Z',
  ].join('');
}

/** Every icon is drawn on a 128 x 128 canvas. */
export const VIEW = 128;

/** The full-bleed app tile: corner radius 22.5% of the side, as on the macOS icon grid. */
export const SQUIRCLE = squirclePath(0, 0, VIEW, VIEW, 28.8);
