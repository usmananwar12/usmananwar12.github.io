import React, { useId } from 'react';
import {
  Bell,
  Blocks,
  Bluetooth,
  BriefcaseBusiness,
  Calculator,
  Clock,
  Contrast,
  Dock,
  Flag,
  Globe,
  Image,
  Laptop,
  Lock,
  LucideIcon,
  Moon,
  PanelsTopLeft,
  Power,
  RotateCw,
  Send,
  Server,
  ShieldCheck,
  Settings,
  SlidersHorizontal,
  Sun,
  Volume2,
  Wifi,
  Wrench,
} from 'lucide-react';
import { AppIcon } from '../AppIcons';
import { GlyphId, SpotlightIcon } from './catalog';

const GLYPHS: Partial<Record<GlyphId, LucideIcon>> = {
  appearance: Contrast,
  lock: Lock,
  sleep: Moon,
  about: Laptop,
  'control-center': SlidersHorizontal,
  notifications: Bell,
  restart: RotateCw,
  power: Power,
  wallpaper: Image,
  dock: Dock,
  sound: Volume2,
  wifi: Wifi,
  bluetooth: Bluetooth,
  display: Sun,
  general: Settings,
  briefcase: BriefcaseBusiness,
  program: Flag,
  shield: ShieldCheck,
  chain: Blocks,
  frontend: PanelsTopLeft,
  backend: Server,
  tooling: Wrench,
  globe: Globe,
  telegram: Send,
  calculator: Calculator,
  clock: Clock,
};

/** Glyphs lucide does not carry, drawn on the same 24px grid. */
const CustomGlyph: React.FC<{ glyph: GlyphId; size: number }> = ({ glyph, size }) => {
  if (glyph === 'x') {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
        <path d="M17.53 3.5h2.94l-6.43 7.35L21.6 20.5h-5.92l-4.64-6.06-5.3 6.06H2.8l6.87-7.86L2.4 3.5h6.07l4.19 5.54L17.53 3.5Zm-1.03 15.3h1.63L7.6 5.11H5.85L16.5 18.8Z" />
      </svg>
    );
  }
  // Mission Control: one window in front, two behind.
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" aria-hidden="true">
      <rect x="3" y="4" width="7.5" height="5.5" rx="1.4" />
      <rect x="13.5" y="4" width="7.5" height="5.5" rx="1.4" />
      <rect x="5" y="12.5" width="14" height="7.5" rx="1.6" fill="currentColor" fillOpacity="0.28" />
    </svg>
  );
};

/** The macOS folder, small. Projects live in Finder, so they look like folders. */
const FolderIcon: React.FC<{ size: number }> = ({ size }) => {
  const uid = useId();
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" aria-hidden="true">
      <defs>
        <linearGradient id={`${uid}-back`} x1="0" y1="5" x2="0" y2="27" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#3da5f2" />
          <stop offset="1" stopColor="#1f84dc" />
        </linearGradient>
        <linearGradient id={`${uid}-front`} x1="0" y1="10" x2="0" y2="27" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#7bcbff" />
          <stop offset="1" stopColor="#3aa3f5" />
        </linearGradient>
      </defs>
      <path
        d="M2.5 8.2c0-1.6 1.3-2.9 2.9-2.9h6.1c.8 0 1.5.3 2 .8l1.3 1.3c.4.4.9.6 1.4.6h10.4c1.6 0 2.9 1.3 2.9 2.9v13c0 1.6-1.3 2.9-2.9 2.9H5.4c-1.6 0-2.9-1.3-2.9-2.9V8.2Z"
        fill={`url(#${uid}-back)`}
      />
      <path
        d="M2.5 13.1c0-1.6 1.3-2.9 2.9-2.9h21.2c1.6 0 2.9 1.3 2.9 2.9v10.8c0 1.6-1.3 2.9-2.9 2.9H5.4c-1.6 0-2.9-1.3-2.9-2.9V13.1Z"
        fill={`url(#${uid}-front)`}
      />
      <path d="M5.4 10.7h21.2c1.3 0 2.4 1.1 2.4 2.4" stroke="#ffffff" strokeOpacity="0.5" strokeWidth="0.8" strokeLinecap="round" />
    </svg>
  );
};

/** The icon at the left of a result row: an app icon, a folder, or a System Settings style tile. */
export const ResultIcon: React.FC<{ icon: SpotlightIcon; size?: number }> = ({ icon, size = 28 }) => {
  if (icon.type === 'app') return <AppIcon id={icon.id} size={size} />;
  if (icon.type === 'folder') return <FolderIcon size={size} />;

  const Glyph = GLYPHS[icon.glyph];
  const glyphSize = Math.round(size * 0.6);
  return (
    <span className={`spotlight-tile spotlight-tile--${icon.tone}`} style={{ width: size, height: size }} aria-hidden="true">
      {Glyph ? <Glyph size={glyphSize} strokeWidth={2} /> : <CustomGlyph glyph={icon.glyph} size={glyphSize} />}
    </span>
  );
};
