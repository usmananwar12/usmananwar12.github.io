import React from 'react';
import { PanelLeft } from 'lucide-react';
import { DestinationItem, Navigate } from './pages';
import { BOOKMARKS, PageId, READING_LIST } from './sites';
import { SiteIcon } from './SiteIcon';

interface SidebarProps {
  open: boolean;
  currentPage: PageId;
  onNavigate: Navigate;
  onToggle: () => void;
}

/** Safari's sidebar: bookmarks, then the Reading List. It sits on the window's own translucent material. */
export const Sidebar: React.FC<SidebarProps> = ({ open, currentPage, onNavigate, onToggle }) => (
  <aside className="saf-sidebar" inert={!open} aria-label="Sidebar">
    <div className="saf-sidebar-top" data-window-drag>
      <button type="button" className="saf-tb-btn" onClick={onToggle} aria-label="Hide sidebar">
        <PanelLeft size={17} strokeWidth={1.7} />
      </button>
    </div>
    <div className="saf-sidebar-scroll">
      <div className="saf-side-header">Bookmarks</div>
      {BOOKMARKS.map((d) => (
        <DestinationItem
          key={d.id}
          destination={d}
          className="saf-side-row"
          onNavigate={onNavigate}
          current={d.page === currentPage}
        >
          <SiteIcon icon={d.icon} size={16} />
          <span className="saf-side-label">{d.label}</span>
        </DestinationItem>
      ))}

      <div className="saf-side-header">Reading List</div>
      {READING_LIST.map((d) => (
        <DestinationItem
          key={d.id}
          destination={d}
          className="saf-side-row is-tall"
          onNavigate={onNavigate}
          current={d.page === currentPage}
        >
          <SiteIcon icon={d.icon} size={28} />
          <span className="saf-side-text">
            <span className="saf-side-label">{d.label}</span>
            <span className="saf-side-detail">{d.summary}</span>
          </span>
        </DestinationItem>
      ))}
    </div>
  </aside>
);
