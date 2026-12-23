import React from 'react';
import { Briefcase, FileText, Folder, HardDrive, House, Layers, ShieldCheck, SquareTerminal } from 'lucide-react';
import { AppId } from '../../types/os';
import { TAG_IDS, TAGS } from './fs';
import { ApplicationsGlyph, TagDot } from './icons';

interface SidebarProps {
  /** Id of the folder being shown, to light its row. */
  location: string;
  onNavigate: (id: string) => void;
  onOpenApp: (id: AppId) => void;
  /** Lets the window keep keyboard focus in the file browser when the sidebar is clicked. */
  onMouseDown?: (e: React.MouseEvent) => void;
}

const GLYPH = { size: 16, strokeWidth: 1.8 } as const;

const FAVORITES: { id: string; label: string; glyph: React.ReactNode }[] = [
  { id: 'applications', label: 'Applications', glyph: <ApplicationsGlyph /> },
  { id: 'home', label: 'usman', glyph: <House {...GLYPH} /> },
  { id: 'projects', label: 'Projects', glyph: <Folder {...GLYPH} /> },
  { id: 'experience', label: 'Experience', glyph: <Briefcase {...GLYPH} /> },
  { id: 'audits', label: 'Security Audits', glyph: <ShieldCheck {...GLYPH} /> },
  { id: 'stack', label: 'Tech Stack', glyph: <Layers {...GLYPH} /> },
];

/** Files and apps dragged into Favorites: one click opens them. */
const SHORTCUTS: { app: AppId; label: string; glyph: React.ReactNode }[] = [
  { app: 'resume', label: 'Resume.pdf', glyph: <FileText {...GLYPH} /> },
  { app: 'terminal', label: 'Terminal', glyph: <SquareTerminal {...GLYPH} /> },
];

export const Sidebar: React.FC<SidebarProps> = ({ location, onNavigate, onOpenApp, onMouseDown }) => {
  const row = (id: string, label: string, glyph: React.ReactNode) => (
    <button
      key={id}
      type="button"
      className={`fd-side-row ${location === id ? 'is-active' : ''}`}
      aria-current={location === id ? 'true' : undefined}
      onClick={() => onNavigate(id)}
    >
      <span className="fd-side-glyph">{glyph}</span>
      <span className="fd-side-label">{label}</span>
    </button>
  );

  return (
    <nav className="fd-sidebar" aria-label="Sidebar" onMouseDown={onMouseDown}>
      <div className="fd-sidebar-top" data-window-drag />
      <div className="fd-sidebar-scroll fk-scroll">
        <h6>Favorites</h6>
        {FAVORITES.map((f) => row(f.id, f.label, f.glyph))}
        {SHORTCUTS.map((s) => (
          <button key={s.app} type="button" className="fd-side-row" onClick={() => onOpenApp(s.app)}>
            <span className="fd-side-glyph">{s.glyph}</span>
            <span className="fd-side-label">{s.label}</span>
          </button>
        ))}

        <h6>Locations</h6>
        {row('hd', 'Macintosh HD', <HardDrive {...GLYPH} />)}

        <h6>Tags</h6>
        {TAG_IDS.map((tag) => row(`tag:${tag}`, TAGS[tag].label, <TagDot tag={tag} />))}
      </div>
    </nav>
  );
};
