import React from 'react';
import { IconProps, Ids, IconSvg, useIds } from './Tile';

const f = (n: number) => Math.round(n * 100) / 100;
const TOP = { y: 17, rx: 45, ry: 10.5 };
const BASE = { y: 112, rx: 35.5, ry: 9 };

const BODY = `M${64 - TOP.rx} ${TOP.y}L${64 - BASE.rx} ${BASE.y}A${BASE.rx} ${BASE.ry} 0 0 0 ${64 + BASE.rx} ${BASE.y}L${64 + TOP.rx} ${TOP.y}A${TOP.rx} ${TOP.ry} 0 0 1 ${64 - TOP.rx} ${TOP.y}Z`;

// Ribs spaced evenly around the cylinder, so they bunch up toward the sides.
const RIBS = Array.from({ length: 13 }, (_, i) => {
  const a = ((-72 + i * 12) * Math.PI) / 180;
  const sin = Math.sin(a);
  const cos = Math.cos(a);
  return `M${f(64 + TOP.rx * sin)} ${f(TOP.y + TOP.ry * cos + 3)}L${f(64 + BASE.rx * sin)} ${f(BASE.y + BASE.ry * cos - 2.5)}`;
}).join('');

/** A horizontal hoop around the front of the bin at height t (0 = rim, 1 = base). */
function hoop(t: number): string {
  const y = TOP.y + (BASE.y - TOP.y) * t;
  const rx = TOP.rx + (BASE.rx - TOP.rx) * t;
  const ry = TOP.ry + (BASE.ry - TOP.ry) * t;
  return `M${f(64 - rx)} ${f(y)}A${f(rx)} ${f(ry)} 0 0 0 ${f(64 + rx)} ${f(y)}`;
}

/** Half of a rim ellipse: the side facing the viewer, or the far side. */
const rimArc = (rx: number, ry: number, front: boolean) =>
  `M${f(64 - rx)} ${TOP.y}A${f(rx)} ${f(ry)} 0 0 ${front ? 0 : 1} ${f(64 + rx)} ${TOP.y}`;

/** Everything that can be seen over the front lip of the bin: the mouth and the air above it. */
const ABOVE_LIP = `${rimArc(TOP.rx, TOP.ry, true)}V-8H${64 - TOP.rx}Z`;

// ── Crumpled paper ───────────────────────────────────────────────────────────
type Point = readonly [number, number];

interface Wad {
  outline: string;
  facets: { d: string; fill: string }[];
}

const PAPER = ['#B9B9C1', '#CDCDD3', '#DDDDE2', '#EBEBEF', '#F6F6F8', '#FFFFFF'] as const;

/**
 * A ball of crumpled paper: an irregular outline fanned into flat facets around an
 * off-centre fold, each facet lit from the upper left. `grain` nudges facets a shade
 * up or down so neighbours never match, which is what makes it read as creased.
 */
function wad(points: readonly Point[], hub: Point, grain: readonly number[]): Wad {
  const facets = points.map((p, i) => {
    const q = points[(i + 1) % points.length];
    const mx = (p[0] + q[0]) / 2 - hub[0];
    const my = (p[1] + q[1]) / 2 - hub[1];
    const length = Math.hypot(mx, my) || 1;
    // Light from the upper left: -1 (facing away) … 1 (facing it).
    const lit = (mx * -0.55 + my * -0.83) / length;
    const shade = Math.round(2.6 + lit * 2.2) + grain[i % grain.length];
    return {
      d: `M${hub[0]} ${hub[1]}L${p[0]} ${p[1]}L${q[0]} ${q[1]}Z`,
      fill: PAPER[Math.max(0, Math.min(PAPER.length - 1, shade))],
    };
  });
  return { outline: `M${points.map((p) => `${p[0]} ${p[1]}`).join('L')}Z`, facets };
}

/** Back to front. The first three stand above the rim; the last two lie deeper in the bin. */
const WADS: Wad[] = [
  wad([[53, 9], [57, 2], [65, 0.5], [72, 5], [71, 14], [62, 17], [55, 15]], [63, 7], [0, 1, -1, 0, 1, 0, -1]),
  wad([[62, 15], [66, 5], [76, 1.5], [88, 3.5], [95, 11], [93, 21], [85, 28], [72, 28], [64, 23]], [80, 12], [0, -1, 1, 0, 0, -1, 1, 0, 1]),
  wad([[29, 19], [31, 9], [39, 2.5], [51, 1.5], [60, 7], [63, 17], [58, 27], [46, 30], [35, 27]], [44, 13], [1, 0, -1, 0, 1, -1, 0, 1, 0]),
  wad([[34, 44], [41, 33], [54, 31], [64, 38], [63, 52], [52, 60], [39, 56]], [50, 44], [0, 1, 0, -1, 1, 0, -1]),
  wad([[60, 50], [66, 38], [79, 34], [91, 41], [92, 56], [82, 66], [67, 64]], [77, 49], [1, -1, 0, 1, 0, -1, 0]),
];

const WAD_EDGE = { stroke: '#3C3C43', strokeOpacity: 0.34, strokeWidth: 0.9, strokeLinejoin: 'round' } as const;

const Paper: React.FC<{ wads: Wad[] }> = ({ wads }) => (
  <>
    {wads.map((w, i) => (
      <g key={i}>
        {w.facets.map((facet, j) => (
          // Each facet is stroked in its own colour, so no hairline of background shows between two of them.
          <path key={j} d={facet.d} fill={facet.fill} stroke={facet.fill} strokeWidth="0.5" strokeLinejoin="round" />
        ))}
        <path d={w.outline} {...WAD_EDGE} />
      </g>
    ))}
  </>
);

/** The rolled lip of the bin: a bright band between two hairlines. */
const Rim: React.FC<{ ids: Ids; side?: 'front' | 'back' }> = ({ ids, side }) => {
  const bands = [
    { rx: TOP.rx - 1.6, ry: TOP.ry - 1.4, stroke: ids.url('rim'), strokeWidth: 3.6 },
    { rx: TOP.rx + 0.2, ry: TOP.ry + 0.4, stroke: '#3C3C43', strokeOpacity: 0.38, strokeWidth: 0.9 },
    { rx: TOP.rx - 3.6, ry: TOP.ry - 3.2, stroke: '#3C3C43', strokeOpacity: 0.25, strokeWidth: 0.9 },
  ];
  return (
    <>
      {bands.map(({ rx, ry, ...stroke }, i) =>
        side ? (
          <path key={i} d={rimArc(rx, ry, side === 'front')} {...stroke} />
        ) : (
          <ellipse key={i} cx="64" cy={TOP.y} rx={rx} ry={ry} {...stroke} />
        ),
      )}
    </>
  );
};

export interface TrashIconProps extends IconProps {
  /** Something is in the Trash: crumpled paper shows over the rim and through the wall. */
  full?: boolean;
}

/** Free-standing translucent bin: the Dock shows through it, so it has no tile. */
export const TrashIcon: React.FC<TrashIconProps> = ({ size = 48, full = false }) => {
  const ids = useIds();
  return (
    <IconSvg size={size}>
      <defs>
        <linearGradient id={ids.id('wall')} x1="19" y1="0" x2="109" y2="0" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#F2F2F5" stopOpacity="0.62" />
          <stop offset="0.2" stopColor="#FFFFFF" stopOpacity="0.9" />
          <stop offset="0.5" stopColor="#F4F4F7" stopOpacity="0.72" />
          <stop offset="0.82" stopColor="#D2D2D8" stopOpacity="0.66" />
          <stop offset="1" stopColor="#A6A6AE" stopOpacity="0.7" />
        </linearGradient>
        <linearGradient id={ids.id('fall')} x1="0" y1="17" x2="0" y2="122" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#fff" stopOpacity="0.12" />
          <stop offset="0.55" stopColor="#3A3A40" stopOpacity="0" />
          <stop offset="1" stopColor="#3A3A40" stopOpacity="0.22" />
        </linearGradient>
        <linearGradient id={ids.id('mouth')} x1="0" y1="6" x2="0" y2="28" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#4B4B52" stopOpacity="0.62" />
          <stop offset="1" stopColor="#A2A2A9" stopOpacity="0.4" />
        </linearGradient>
        <linearGradient id={ids.id('rim')} x1="19" y1="0" x2="109" y2="0" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#E6E6EA" />
          <stop offset="0.25" stopColor="#FFFFFF" />
          <stop offset="1" stopColor="#CFCFD5" />
        </linearGradient>
        <clipPath id={ids.id('clip')}>
          <path d={BODY} />
        </clipPath>
        {full && (
          <clipPath id={ids.id('lip')}>
            <path d={ABOVE_LIP} />
          </clipPath>
        )}
      </defs>
      <ellipse cx="64" cy={TOP.y} rx={TOP.rx} ry={TOP.ry} fill={ids.url('mouth')} />
      <path d={BODY} fill={ids.url('wall')} />
      <g clipPath={ids.url('clip')}>
        {full && (
          // Seen through the frosted wall: the same paper, washed out.
          <g opacity="0.5">
            <Paper wads={WADS} />
          </g>
        )}
        <path d={RIBS} stroke="#55555C" strokeOpacity="0.27" strokeWidth="1.5" />
        <path d={RIBS} stroke="#fff" strokeOpacity="0.55" strokeWidth="1.1" transform="translate(1.5 0)" />
        <path d={hoop(0.1)} stroke="#55555C" strokeOpacity="0.16" strokeWidth="1.4" />
        <path d={hoop(0.1)} stroke="#fff" strokeOpacity="0.6" strokeWidth="1.2" transform="translate(0 1.4)" />
        <path d={hoop(0.93)} stroke="#55555C" strokeOpacity="0.2" strokeWidth="1.4" />
        <path d={hoop(0.93)} stroke="#fff" strokeOpacity="0.5" strokeWidth="1.2" transform="translate(0 1.4)" />
        <path d={BODY} fill={ids.url('fall')} />
      </g>
      <path d={BODY} stroke="#3C3C43" strokeOpacity="0.4" strokeWidth="1" />
      {full ? (
        <>
          {/* The paper stands in front of the far side of the rim and behind the near side. */}
          <Rim ids={ids} side="back" />
          <g clipPath={ids.url('lip')}>
            <Paper wads={WADS.slice(0, 3)} />
          </g>
          <Rim ids={ids} side="front" />
        </>
      ) : (
        <Rim ids={ids} />
      )}
    </IconSvg>
  );
};
