/**
 * Generates static image assets in /public:
 *   og.png (1200x630), apple-touch-icon.png (180x180), favicon.ico (32x32)
 *
 * Run with: npm run og   (re-run after changing the text below)
 *
 * Type is set in the site's own faces. sharp can only rasterise system fonts,
 * so the text is converted to outlines first: the variable woff2 files that
 * @fontsource ships are read with `fontkitten` (installed with Astro) and each
 * glyph is instanced at the wanted weight/width. If that ever fails (fontkitten
 * moved or changed), the script falls back to condensed system fonts and says so.
 * Set OG_SYSTEM_FONTS=1 to force the fallback.
 */
import sharp from 'sharp';
import { readFile, writeFile } from 'node:fs/promises';

const pub = new URL('../public/', import.meta.url);
const fonts = new URL('../node_modules/@fontsource-variable/', import.meta.url);

const INK = '#0b0b0a';
const BONE = '#ece7db';
const ACID = '#d4ff3a';
const PEN = '#e5301a';

const W = 1200;
const H = 630;
const M = 56; // page margin

/* ------------------------------------------------------------------ type */

const round = (n) => Math.round(n * 100) / 100;
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');

/**
 * Load one instance of a variable woff2 as an outline source.
 * Returns null when outlines are unavailable; `setter()` then uses <text>.
 */
async function loadOutlines(file, axes) {
  if (process.env.OG_SYSTEM_FONTS) return null;
  try {
    const { create } = await import('fontkitten');
    const data = await readFile(new URL(file, fonts));
    // `base` holds the default outlines. fontkitten's getVariation() does not
    // support woff2, so a second instance of the same class is built by hand
    // with explicit axis coordinates and used only for its gvar deltas.
    const base = create(data);
    const Font = base.constructor;
    const Stream = base.stream.constructor;
    const coords = base.fvar.axis.map((a) => axes[a.axisTag.trim()] ?? a.defaultValue);
    const vary = new Font(new Stream(data), coords)._variationProcessor;
    base._transformGlyfTable();
    const raw = base._transformedGlyphs;
    const Point = raw.find((g) => g.points?.length).points[0].constructor;
    const upm = base.unitsPerEm;

    const hmtx = base.hmtx;
    const metric = (id) => {
      const n = hmtx.metrics.length;
      const m = hmtx.metrics.get(Math.min(id, n - 1));
      return { advance: m.advance, bearing: id < n ? m.bearing : (hmtx.bearings.get(id - n) ?? 0) };
    };

    // Instance one glyph (and the parts of a composite) in place; returns its
    // varied advance and the shift that puts its origin back at x = 0.
    const byId = new Map();
    const instance = (id) => {
      if (byId.has(id)) return byId.get(id);
      const src = raw[id];
      const { advance, bearing } = metric(id);
      const g = base.getGlyph(id);
      const simple = src.numberOfContours > 0;
      const pts = simple
        ? src.points.map((p) => p.copy())
        : (src.components ?? []).map((c) => new Point(true, true, c.dx, c.dy));
      const origin = simple ? Math.min(...pts.map((p) => p.x)) - bearing : 0;
      // Four phantom points carry the varied side bearings and advance.
      pts.push(
        new Point(false, true, origin, 0),
        new Point(false, true, origin + advance, 0),
        new Point(false, true, 0, 0),
        new Point(false, true, 0, 0),
      );
      vary.transformPoints(id, pts);
      const phantom = pts.splice(-4, 4);
      if (simple) {
        g._decode = () => ({ ...src, points: pts });
      } else if (src.components) {
        const components = src.components.map((c, i) => {
          instance(c.glyphID);
          return Object.assign(Object.create(Object.getPrototypeOf(c)), c, { dx: pts[i].x, dy: pts[i].y });
        });
        g._decode = () => ({ ...src, components });
      }
      const out = { g, adv: phantom[1].x - phantom[0].x, shift: -phantom[0].x };
      byId.set(id, out);
      return out;
    };

    const cache = new Map();
    const glyph = (ch) => {
      if (!cache.has(ch)) {
        const { g, adv, shift } = instance(base.glyphForCodePoint(ch.codePointAt(0)).id);
        cache.set(ch, { d: raw[g.id].numberOfContours ? g.path.toSVG() : '', adv, shift });
      }
      return cache.get(ch);
    };
    glyph('A'); // fail here, not halfway through a line
    return { glyph, upm, capHeight: base.capHeight / upm };
  } catch (err) {
    console.warn(`[og] outlines unavailable for ${file} (${err.message}); using system fonts`);
    return null;
  }
}

/**
 * A typesetter for one face. `set(text, opts)` returns { svg, width } with the
 * text starting at (x, y) on its baseline; `anchor: 'end'` right-aligns to x.
 */
function setter(outlines, fallback) {
  const capHeight = outlines?.capHeight ?? fallback.capHeight;

  const measure = (text, size, tracking = 0, wordSpace = 0) => {
    const chars = [...text];
    const spaces = chars.filter((ch) => ch === ' ').length;
    const gaps = (Math.max(chars.length - 1, 0) * tracking + spaces * wordSpace) * size;
    if (!outlines) return chars.length * fallback.advance * size + gaps;
    return chars.reduce((w, ch) => w + outlines.glyph(ch).adv, 0) * (size / outlines.upm) + gaps;
  };

  const set = (text, opts) => {
    const { x, y, size, fill = BONE, stroke, strokeWidth = 0, tracking = 0, wordSpace = 0, anchor = 'start', rotate = 0 } = opts;
    const width = measure(text, size, tracking, wordSpace);
    const x0 = anchor === 'end' ? x - width : x;
    const paint = stroke ? `fill="${fill}" stroke="${stroke}"` : `fill="${fill}"`;
    const spin = rotate ? ` rotate(${rotate})` : '';

    if (!outlines) {
      const svg =
        `<text transform="translate(${round(x0)} ${round(y)})${spin} scale(${fallback.squeeze} 1)" ` +
        `font-family="${fallback.family}" font-weight="${fallback.weight}" font-size="${size}" ` +
        `letter-spacing="${round(tracking * size)}" word-spacing="${round(wordSpace * size)}" ${paint} stroke-width="${strokeWidth}">${esc(text)}</text>`;
      return { svg, width, x: x0 };
    }

    const s = size / outlines.upm;
    let pen = 0;
    let paths = '';
    for (const ch of text) {
      const g = outlines.glyph(ch);
      if (g.d) paths += `<path transform="translate(${round(pen + (g.shift ?? 0))} 0)" d="${g.d}"/>`;
      pen += g.adv + ((tracking + (ch === ' ' ? wordSpace : 0)) * size) / s;
    }
    const svg =
      `<g transform="translate(${round(x0)} ${round(y)})${spin} scale(${round(s * 1000) / 1000} ${-round(s * 1000) / 1000})" ` +
      `${paint} stroke-width="${round(strokeWidth / s)}" stroke-linejoin="round">${paths}</g>`;
    return { svg, width, x: x0 };
  };

  return { set, measure, capHeight };
}

const poster = setter(await loadOutlines('archivo/files/archivo-latin-wdth-normal.woff2', { wdth: 62, wght: 800 }), {
  family: "'DIN Condensed', 'Arial Narrow', 'Helvetica Neue Condensed Bold', Impact, sans-serif",
  weight: 700,
  squeeze: 0.92,
  advance: 0.4,
  capHeight: 0.7,
});
const mono = setter(await loadOutlines('martian-mono/files/martian-mono-latin-wght-normal.woff2', { wght: 440 }), {
  family: "Menlo, 'SF Mono', monospace",
  weight: 400,
  squeeze: 1,
  advance: 0.62,
  capHeight: 0.72,
});
const hand = setter(await loadOutlines('caveat/files/caveat-latin-wght-normal.woff2', { wght: 640 }), {
  family: "'Bradley Hand', 'Marker Felt', cursive",
  weight: 700,
  squeeze: 0.9,
  advance: 0.42,
  capHeight: 0.62,
});

/* ------------------------------------------------------------------ mark */

const faviconSvg = await readFile(new URL('favicon.svg', pub), 'utf8');
const markInner = faviconSvg.replace(/^[\s\S]*?<svg[^>]*>/, '').replace(/<\/svg>\s*$/, '');
const mark = (x, y, size) =>
  `<svg x="${x}" y="${y}" width="${size}" height="${size}" viewBox="0 0 32 32">${markInner}</svg>`;

/* -------------------------------------------------------------- og card */

// Ruled sheet: twelve faint columns and a baseline rule under every line of type.
const SIZE = 146;
const LEAD = 119;
const LAST = H - M; // baseline of the last headline line
const baselines = [3, 2, 1, 0].map((i) => LAST - i * LEAD);

const colW = (W - M * 2) / 12;
let sheet = '';
for (let i = 0; i <= 12; i++) {
  const x = round(M + i * colW);
  sheet += `<line x1="${x}" y1="0" x2="${x}" y2="${H}" stroke="${BONE}" stroke-opacity="0.055"/>`;
}
for (const y of baselines) {
  sheet += `<line x1="0" y1="${y + 0.5}" x2="${W}" y2="${y + 0.5}" stroke="${BONE}" stroke-opacity="0.09"/>`;
}

const TRACK = -0.008;
const SPACE = 0.07; // open the word spaces a little: there is no kerning here
const l1 = poster.set('BUILDING LIQUIDITY', { x: M, y: baselines[0], size: SIZE, tracking: TRACK, wordSpace: SPACE });
const l2 = poster.set('INFRASTRUCTURE.', { x: M, y: baselines[1], size: SIZE, tracking: TRACK, wordSpace: SPACE });
// Second sentence: hollow letters, then the part the pen cares about in acid.
const l3 = poster.set('THEN TRYING TO', {
  x: M,
  y: baselines[2],
  size: SIZE,
  tracking: TRACK,
  wordSpace: SPACE,
  fill: 'none',
  stroke: BONE,
  strokeWidth: 2.2,
});
const l4 = poster.set('BREAK IT.', { x: M, y: baselines[3], size: SIZE, tracking: TRACK, wordSpace: SPACE, fill: ACID });

// Red pen: one loose loop around "BREAK IT.", drawn on a 0..100 box and
// stretched over the words, so the stroke itself keeps a constant width.
const cap = poster.capHeight * SIZE;
const box = { x: l4.x - l4.width * 0.075, y: baselines[3] - cap * 1.3, w: l4.width * 1.16, h: cap * 1.62 };
const loop = [
  ['M', 10, 60],
  ['C', 3, 24, 32, 5, 60, 7],
  ['C', 90, 9, 101, 34, 95, 60],
  ['C', 89, 88, 56, 98, 30, 93],
  ['C', 7, 88, -2, 62, 8, 38],
  ['C', 16, 20, 36, 10, 57, 11],
]
  .map(([cmd, ...n]) => cmd + n.map((v, i) => round(i % 2 ? box.y + (v / 100) * box.h : box.x + (v / 100) * box.w)).join(' '))
  .join('');

// Handwritten remark with an arrow back to the loop.
const noteX = box.x + box.w + 96;
const noteY = baselines[3] - cap * 0.52;
const note = hand.set('the fun part', { x: noteX, y: noteY, size: 58, fill: PEN, rotate: -5 });
const ax = box.x + box.w + 14;
const ay = noteY - 8;
const arrow =
  `<path d="M${round(noteX - 14)} ${round(ay - 12)}C${round(noteX - 40)} ${round(ay - 22)} ${round(ax + 30)} ${round(ay - 16)} ${round(ax)} ${round(ay)}"/>` +
  `<path d="M${round(ax + 20)} ${round(ay - 22)}L${round(ax)} ${round(ay)}L${round(ax + 26)} ${round(ay + 6)}"/>`;

// Mono labels.
const LABEL = 15.5;
const LTRACK = 0.1;
const topY = M + 6;
const name = mono.set('USMAN ANWAR', { x: M + 46, y: topY, size: LABEL, tracking: LTRACK });
const role = mono.set('FULL-STACK WEB3 ENGINEER', {
  x: W - M,
  y: topY,
  size: LABEL,
  tracking: LTRACK,
  anchor: 'end',
  fill: BONE,
});
const url = mono.set('usmananwar.me', { x: W - M, y: LAST, size: 21, tracking: 0.02, anchor: 'end' });

const og = `
<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
  <rect width="${W}" height="${H}" fill="${INK}"/>
  ${sheet}
  ${mark(M, M - 16, 30)}
  ${name.svg}
  <g opacity="0.6">${role.svg}</g>
  <line x1="${M}" y1="${M + 30.5}" x2="${W - M}" y2="${M + 30.5}" stroke="${BONE}" stroke-opacity="0.36"/>
  ${l1.svg}
  ${l2.svg}
  ${l3.svg}
  ${l4.svg}
  <g fill="none" stroke="${PEN}" stroke-linecap="round" stroke-linejoin="round">
    <path d="${loop}" stroke-width="6"/>
    <g stroke-width="4">${arrow}</g>
  </g>
  ${note.svg}
  <rect x="${round(url.x - 24)}" y="${LAST - 14}" width="11" height="11" fill="${ACID}"/>
  ${url.svg}
</svg>`;

await sharp(Buffer.from(og)).png().toFile(new URL('og.png', pub).pathname);

/* ----------------------------------------------------------------- icons */

// The mark is a full-bleed ink square, so the same artwork serves every size.
const favicon = Buffer.from(faviconSvg);
await sharp(favicon, { density: 600 })
  .resize(180, 180)
  .flatten({ background: INK })
  .png()
  .toFile(new URL('apple-touch-icon.png', pub).pathname);

// favicon.ico containing a single 32x32 PNG
const png = await sharp(favicon, { density: 300 }).resize(32, 32).png().toBuffer();
const header = Buffer.alloc(22);
header.writeUInt16LE(0, 0); // reserved
header.writeUInt16LE(1, 2); // type: icon
header.writeUInt16LE(1, 4); // count
header.writeUInt8(32, 6); // width
header.writeUInt8(32, 7); // height
header.writeUInt8(0, 8); // palette
header.writeUInt8(0, 9); // reserved
header.writeUInt16LE(1, 10); // color planes
header.writeUInt16LE(32, 12); // bpp
header.writeUInt32LE(png.length, 14); // size
header.writeUInt32LE(22, 18); // offset
await writeFile(new URL('favicon.ico', pub), Buffer.concat([header, png]));

console.log('Generated og.png, apple-touch-icon.png, favicon.ico');
