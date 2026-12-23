import React from 'react';
import { AppIcon, DocumentIcon, FolderIcon } from '../../components/AppIcons';
import { FolderEmboss, FsNode, IconSpec, TagId, TAGS } from './fs';

// ── File and folder artwork ───────────────────────────────────────────────────

/** Glyphs pressed into the face of the system folders, on a 24 grid. */
const EMBOSS: Record<FolderEmboss, React.ReactNode> = {
  apps: <path d="M12 4.5 5.5 19.5M12 4.5l6.5 15M7.4 15h9.2M4 19.5h4M16 19.5h4" />,
  users: (
    <>
      <circle cx="9" cy="8.5" r="3.2" />
      <path d="M2.8 19c.5-3.4 3-5.4 6.2-5.4s5.7 2 6.2 5.4" />
      <circle cx="17.2" cy="9.4" r="2.5" />
      <path d="M17.4 13.9c2.2.2 3.7 1.8 4 4.4" />
    </>
  ),
  home: <path d="M3.5 11.5 12 4.5l8.500 7M6 10v9.500h4.300v-5.500h3.400v5.500H18V10" />,
  projects: <path d="m14.500 5.500 4 4M16.500 3.500l4 4-2.600 2.600-4-4ZM13.300 8.300 4.600 17a1.700 1.700 0 0 0 2.400 2.400l8.700-8.700" />,
  experience: (
    <>
      <rect x="3.500" y="8" width="17" height="11" rx="2" />
      <path d="M9 8V6.200c0-.9.700-1.700 1.700-1.700h2.600c1 0 1.700.8 1.700 1.700V8M3.500 13h17" />
    </>
  ),
  audits: <path d="M12 3.800 5 6.400v5.200c0 4.200 2.900 7.300 7 8.600 4.100-1.300 7-4.400 7-8.600V6.400ZM9 12l2.200 2.200L15.200 10" />,
  stack: <path d="m12 4-8.500 4.300L12 12.600l8.500-4.300ZM3.500 12.200 12 16.500l8.500-4.300M3.500 16 12 20.300l8.500-4.300" />,
};

const Emboss: React.FC<{ glyph: FolderEmboss }> = ({ glyph }) => (
  <svg className="fd-emboss" viewBox="0 0 24 24" fill="none" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {EMBOSS[glyph]}
  </svg>
);

/** A Safari-style compass, for .webloc files. */
const LinkBadge: React.FC = () => (
  <svg className="fd-doc-badge" viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <circle cx="12" cy="12" r="9.2" fill="#1E8BF0" />
    <circle cx="12" cy="12" r="9.2" stroke="#000" strokeOpacity="0.14" strokeWidth="0.8" />
    <path d="m16.400 7.600-2.900 5.900-5.900 2.900 2.900-5.900Z" fill="#fff" />
    <path d="m16.400 7.600-2.900 5.900-2.900-3Z" fill="#FF453A" />
  </svg>
);

/** The head-and-shoulders of a contact card, for .vcf files. */
const ContactBadge: React.FC = () => (
  <svg className="fd-doc-badge" viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <circle cx="12" cy="12" r="9.200" fill="#A8A8AE" />
    <circle cx="12" cy="9.600" r="3.300" fill="#fff" />
    <path d="M5.700 18.200c1-3 3.400-4.500 6.300-4.500s5.300 1.500 6.300 4.500A9.150 9.150 0 0 1 12 21.200a9.150 9.150 0 0 1-6.300-3Z" fill="#fff" />
  </svg>
);

/** The curved arrow macOS puts on the corner of an alias. */
const AliasBadge: React.FC = () => (
  <svg className="fd-alias-badge" viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <rect x="1" y="1" width="22" height="22" rx="5" fill="#fff" />
    <rect x="1" y="1" width="22" height="22" rx="5" stroke="#000" strokeOpacity="0.3" />
    <path d="M6 18c0-5 3-8 8.500-8H17M13.500 6l4 4-4 4" stroke="#1c1c1e" strokeWidth="2.300" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

/** The internal drive: a brushed aluminium slab. */
const DriveIcon: React.FC<{ size: number }> = ({ size }) => (
  <svg width={size} height={size} viewBox="0 0 128 128" fill="none" aria-hidden="true" style={{ display: 'block', flexShrink: 0 }}>
    <defs>
      <linearGradient id="fd-drive-top" x1="0" y1="28" x2="0" y2="92" gradientUnits="userSpaceOnUse">
        <stop offset="0" stopColor="#F4F4F6" />
        <stop offset="1" stopColor="#C9C9CF" />
      </linearGradient>
      <linearGradient id="fd-drive-lip" x1="0" y1="84" x2="0" y2="104" gradientUnits="userSpaceOnUse">
        <stop offset="0" stopColor="#A9A9B0" />
        <stop offset="1" stopColor="#77777E" />
      </linearGradient>
    </defs>
    <path d="M10 84 24 34c1.500-5.300 6.300-9 11.800-9h56.400c5.500 0 10.300 3.700 11.800 9l14 50v8c0 6.600-5.400 12-12 12H22c-6.600 0-12-5.400-12-12Z" fill="url(#fd-drive-lip)" />
    <path d="M10 82 24 34c1.500-5.300 6.300-9 11.800-9h56.400c5.500 0 10.300 3.700 11.800 9l14 48c0 4.400-3.600 8-8 8H18c-4.400 0-8-3.600-8-8Z" fill="url(#fd-drive-top)" />
    <path d="M24.500 34.400c1.400-5 6-8.600 11.300-8.600h56.400c5.300 0 9.900 3.500 11.300 8.600" stroke="#fff" strokeOpacity="0.8" strokeWidth="1.400" />
    <circle cx="104" cy="96.500" r="2.600" fill="#34C759" />
    <path d="M10 84c0 4.400 3.600 8 8 8h92c4.400 0 8-3.600 8-8" stroke="#000" strokeOpacity="0.12" strokeWidth="1" />
  </svg>
);

export const TagDot: React.FC<{ tag: TagId; className?: string }> = ({ tag, className }) => (
  <span className={`fd-tag-dot ${className ?? ''}`} style={{ background: TAGS[tag].color }} aria-hidden="true" />
);

/** Overlapping dots after a name, as Finder shows an item's tags. */
export const TagDots: React.FC<{ tags: TagId[] }> = ({ tags }) =>
  tags.length ? (
    <span className="fd-tag-dots" aria-label={`Tags: ${tags.map((t) => TAGS[t].label).join(', ')}`}>
      {tags.slice(0, 3).map((tag) => (
        <TagDot key={tag} tag={tag} />
      ))}
    </span>
  ) : null;

export const SpecIcon: React.FC<{ spec: IconSpec; size: number }> = ({ spec, size }) => {
  switch (spec.type) {
    case 'folder':
      return (
        <span className="fd-icon" style={{ width: size, height: size }}>
          <FolderIcon size={size} />
          {spec.emboss && size >= 28 ? <Emboss glyph={spec.emboss} /> : null}
        </span>
      );
    case 'doc':
      return (
        <span className="fd-icon" style={{ width: size, height: size }}>
          <DocumentIcon size={size} kind={spec.doc} />
          {spec.badge === 'link' ? <LinkBadge /> : spec.badge === 'contact' ? <ContactBadge /> : null}
        </span>
      );
    case 'app':
      return (
        <span className="fd-icon is-app" style={{ width: size, height: size }}>
          <AppIcon id={spec.app} size={Math.round(size * 0.86)} />
          {spec.alias ? <AliasBadge /> : null}
        </span>
      );
    case 'drive':
      return (
        <span className="fd-icon" style={{ width: size, height: size }}>
          <DriveIcon size={size} />
        </span>
      );
    case 'tag':
      return (
        <span className="fd-icon is-tag" style={{ width: size, height: size }}>
          <TagDot tag={spec.tag} />
        </span>
      );
  }
};

export const ItemIcon: React.FC<{ node: FsNode; size: number }> = ({ node, size }) => (
  <SpecIcon spec={node.icon} size={size} />
);

// ── Toolbar glyphs, drawn to the SF Symbols these controls use ─────────────────
type GlyphProps = { size?: number };

const Glyph: React.FC<GlyphProps & { children: React.ReactNode; filled?: boolean }> = ({ size = 16, filled, children }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 16 16"
    fill={filled ? 'currentColor' : 'none'}
    stroke={filled ? 'none' : 'currentColor'}
    strokeWidth="1.3"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    {children}
  </svg>
);

/** square.grid.2x2 */
export const IconsViewGlyph: React.FC<GlyphProps> = (p) => (
  <Glyph {...p}>
    <rect x="2.400" y="2.400" width="4.600" height="4.600" rx="1.200" />
    <rect x="9" y="2.400" width="4.600" height="4.600" rx="1.200" />
    <rect x="2.400" y="9" width="4.600" height="4.600" rx="1.200" />
    <rect x="9" y="9" width="4.600" height="4.600" rx="1.200" />
  </Glyph>
);

/** list.bullet */
export const ListViewGlyph: React.FC<GlyphProps> = (p) => (
  <Glyph {...p}>
    <path d="M5.800 4h8M5.800 8h8M5.800 12h8" />
    <path d="M2.600 4h.01M2.600 8h.01M2.600 12h.01" strokeWidth="1.900" />
  </Glyph>
);

/** rectangle.split.3x1 */
export const ColumnsViewGlyph: React.FC<GlyphProps> = (p) => (
  <Glyph {...p}>
    <rect x="1.900" y="2.900" width="12.200" height="10.200" rx="2" />
    <path d="M6 3v10M10 3v10" />
  </Glyph>
);

/** squares.below.rectangle */
export const GalleryViewGlyph: React.FC<GlyphProps> = (p) => (
  <Glyph {...p}>
    <rect x="1.900" y="2.400" width="12.200" height="7" rx="1.800" />
    <rect x="1.900" y="11.400" width="2.800" height="2.400" rx="0.800" />
    <rect x="6.600" y="11.400" width="2.800" height="2.400" rx="0.800" />
    <rect x="11.300" y="11.400" width="2.800" height="2.400" rx="0.800" />
  </Glyph>
);

/** square.grid.3x1.below.line.grid.1x2: the Group pop-up */
export const GroupGlyph: React.FC<GlyphProps> = (p) => (
  <Glyph {...p}>
    <path d="M2 3.200h12M2 9.400h12" />
    <rect x="2" y="5.200" width="2.600" height="2.200" rx="0.600" />
    <rect x="6.700" y="5.200" width="2.600" height="2.200" rx="0.600" />
    <rect x="11.400" y="5.200" width="2.600" height="2.200" rx="0.600" />
    <rect x="2" y="11.400" width="2.600" height="2.200" rx="0.600" />
    <rect x="6.700" y="11.400" width="2.600" height="2.200" rx="0.600" />
    <rect x="11.400" y="11.400" width="2.600" height="2.200" rx="0.600" />
  </Glyph>
);

/** The small chevron beside a pop-up toolbar button. */
export const PopupChevron: React.FC = () => (
  <svg width="7" height="5" viewBox="0 0 7 5" fill="none" stroke="currentColor" strokeWidth="1.400" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M1 1l2.500 2.500L6 1" />
  </svg>
);

/** The "A" of the Applications folder, as a sidebar glyph. */
export const ApplicationsGlyph: React.FC<GlyphProps> = ({ size = 16 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.800" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M12 4.500 5.500 19.500M12 4.500l6.500 15M7.500 15h9M3.500 19.500h4M16.500 19.500h4" />
  </svg>
);
