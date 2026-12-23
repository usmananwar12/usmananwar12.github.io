import React, { useId } from 'react';

/*
 * Menu bar glyphs, drawn to the proportions of their SF Symbols. Each one fills
 * with currentColor and is sized in CSS px to sit on the bar's 13px text line.
 */

const svgProps = {
  xmlns: 'http://www.w3.org/2000/svg',
  fill: 'currentColor',
  'aria-hidden': true,
  focusable: false,
} as const;

export const AppleGlyph: React.FC = () => (
  <svg {...svgProps} className="mb-glyph mb-glyph-apple" viewBox="2 0 20 24" width="13.5" height="16.2">
    <path d="M12.152 6.896c-.948 0-2.415-1.078-3.96-1.04-2.04.027-3.91 1.183-4.961 3.014-2.117 3.675-.546 9.103 1.519 12.09 1.013 1.454 2.208 3.09 3.792 3.039 1.52-.065 2.09-.987 3.935-.987 1.831 0 2.35.987 3.96.948 1.637-.026 2.676-1.48 3.676-2.948 1.156-1.688 1.636-3.325 1.662-3.415-.039-.013-3.182-1.221-3.22-4.857-.026-3.04 2.48-4.494 2.597-4.559-1.429-2.09-3.623-2.324-4.39-2.376-2-.156-3.675 1.09-4.61 1.09zM15.53 3.83c.843-1.012 1.4-2.427 1.245-3.83-1.207.052-2.662.805-3.532 1.818-.78.896-1.454 2.338-1.273 3.714 1.338.104 2.715-.688 3.559-1.701" />
  </svg>
);

const BOLT = 'M13 .5 8.5 7.15h2.65L10 12.5l4.5-6.65h-2.65z';

/** battery.100 / battery.100.bolt: a hairline body, a nub, and a level fill the bolt is knocked out of. */
export const BatteryGlyph: React.FC<{ level: number; charging: boolean }> = ({ level, charging }) => {
  const maskId = useId();
  const clamped = Math.max(0, Math.min(1, level));
  // Never draw a sliver thinner than the fill's own corner radius.
  const fillWidth = clamped === 0 ? 0 : Math.max(2.4, 19 * clamped);
  const low = !charging && clamped <= 0.1;
  return (
    <svg {...svgProps} className="mb-glyph mb-glyph-battery" viewBox="0 0 26.5 13" width="26.5" height="13">
      {charging && (
        <mask id={maskId} maskUnits="userSpaceOnUse" x="0" y="0" width="26.5" height="13">
          <rect width="26.5" height="13" fill="#fff" />
          <path d={BOLT} fill="#000" stroke="#000" strokeWidth="1.9" strokeLinejoin="round" />
        </mask>
      )}
      <g mask={charging ? `url(#${maskId})` : undefined}>
        <rect x="0.5" y="0.5" width="22" height="12" rx="3.6" fill="none" stroke="currentColor" strokeOpacity="0.42" />
        <rect x="2" y="2" width={fillWidth} height="9" rx="2.1" className={low ? 'mb-battery-low' : undefined} />
        <path d="M24 4.3c.95.35 1.6 1.2 1.6 2.2s-.65 1.85-1.6 2.2z" fillOpacity="0.46" />
      </g>
      {charging && <path d={BOLT} stroke="currentColor" strokeWidth="0.5" strokeLinejoin="round" />}
    </svg>
  );
};

/* The Wi-Fi fan: a 90° sector cut into two bands and a wedge, all centred on the bottom point. */
const FAN = { cx: 8.5, cy: 12.1, spread: Math.PI / 4 };

function fanPoint(r: number, side: -1 | 1): string {
  const x = FAN.cx + side * r * Math.sin(FAN.spread);
  const y = FAN.cy - r * Math.cos(FAN.spread);
  return `${x.toFixed(3)} ${y.toFixed(3)}`;
}

function fanBand(outer: number, inner: number): string {
  return [
    `M${fanPoint(outer, -1)}`,
    `A${outer} ${outer} 0 0 1 ${fanPoint(outer, 1)}`,
    `L${fanPoint(inner, 1)}`,
    `A${inner} ${inner} 0 0 0 ${fanPoint(inner, -1)}`,
    'Z',
  ].join('');
}

const FAN_PATH = [
  fanBand(12, 9.85),
  fanBand(8.05, 5.9),
  `M${fanPoint(4.1, -1)}A4.1 4.1 0 0 1 ${fanPoint(4.1, 1)}L${FAN.cx} ${FAN.cy}Z`,
].join('');

/** wifi / wifi.slash */
export const WifiGlyph: React.FC<{ on: boolean }> = ({ on }) => {
  const maskId = useId();
  return (
    <svg {...svgProps} className="mb-glyph mb-glyph-wifi" viewBox="0 0 17 12.6" width="17" height="12.6">
      {!on && (
        <mask id={maskId} maskUnits="userSpaceOnUse" x="0" y="0" width="17" height="12.6">
          <rect width="17" height="12.6" fill="#fff" />
          <path d="M2.6.3 14.6 12.3" stroke="#000" strokeWidth="3.5" strokeLinecap="round" />
        </mask>
      )}
      <path
        d={FAN_PATH}
        stroke="currentColor"
        strokeWidth="0.5"
        strokeLinejoin="round"
        mask={on ? undefined : `url(#${maskId})`}
      />
      {!on && <path d="M2.9.75 14.3 11.95" fill="none" stroke="currentColor" strokeWidth="1.45" strokeLinecap="round" />}
    </svg>
  );
};

/** moon.fill: shown while a Focus is on. */
export const FocusGlyph: React.FC = () => (
  <svg {...svgProps} className="mb-glyph mb-glyph-focus" viewBox="2.6 2.6 18.8 18.8" width="14.5" height="14.5">
    <path d="M20.6 14.9a.7.7 0 0 0-.9-.82A7.6 7.6 0 0 1 9.92 4.3a.7.7 0 0 0-.82-.9 9.2 9.2 0 1 0 11.5 11.5z" />
  </svg>
);

/** magnifyingglass */
export const SpotlightGlyph: React.FC = () => (
  <svg {...svgProps} className="mb-glyph mb-glyph-spotlight" viewBox="0 0 14 14" width="14" height="14" fill="none">
    <circle cx="5.8" cy="5.8" r="4.75" stroke="currentColor" strokeWidth="1.5" />
    <path d="M9.45 9.45 13 13" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" />
  </svg>
);

/** switch.2: an "on" switch above an "off" one. */
export const ControlCenterGlyph: React.FC = () => (
  <svg {...svgProps} className="mb-glyph mb-glyph-cc" viewBox="0 0 15.6 13.2" width="14.6" height="12.35">
    <path
      fillRule="evenodd"
      d="M3.05 0h9.5a3.05 3.05 0 0 1 0 6.1h-9.5a3.05 3.05 0 0 1 0-6.1zm0 1.3a1.75 1.75 0 1 0 0 3.5 1.75 1.75 0 0 0 0-3.5z"
    />
    <rect x="0.6" y="7.7" width="14.4" height="4.9" rx="2.45" fill="none" stroke="currentColor" strokeWidth="1.2" />
    <circle cx="12.55" cy="10.15" r="1.75" />
  </svg>
);

/** A small magnifier for the Help menu's Search row. */
export const MenuSearchGlyph: React.FC = () => (
  <svg {...svgProps} viewBox="0 0 14 14" width="12" height="12" fill="none">
    <circle cx="5.8" cy="5.8" r="4.6" stroke="currentColor" strokeWidth="1.5" />
    <path d="M9.4 9.4 12.8 12.8" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
  </svg>
);

/** The fan again, at menu-row size, for the network list. */
export const MenuWifiGlyph: React.FC = () => (
  <svg {...svgProps} viewBox="0 0 17 12.6" width="15" height="11.1">
    <path d={FAN_PATH} stroke="currentColor" strokeWidth="0.5" strokeLinejoin="round" />
  </svg>
);

/** lock.fill, for secured networks. */
export const MenuLockGlyph: React.FC = () => (
  <svg {...svgProps} viewBox="0 0 10 13" width="9" height="11.7">
    <path
      fillRule="evenodd"
      d="M2 5V3.6a3 3 0 0 1 6 0V5h.3C9.24 5 10 5.76 10 6.7v4.6c0 .94-.76 1.7-1.7 1.7H1.7C.76 13 0 12.24 0 11.3V6.7C0 5.76.76 5 1.7 5zm1.3 0h3.4V3.6a1.7 1.7 0 0 0-3.4 0z"
    />
  </svg>
);
