import React, { useState } from 'react';
import { X } from 'lucide-react';
import { Menu, MenuEntry } from '../../components/ui/Menu';
import { SiteIcon } from './SiteIcon';
import { PageInfo } from './sites';

export interface TabView {
  id: number;
  info: PageInfo;
}

interface TabBarProps {
  tabs: TabView[];
  activeId: number;
  onSelect: (id: number) => void;
  onClose: (id: number) => void;
  onCloseOthers: (id: number) => void;
  onDuplicate: (id: number) => void;
  onNewTab: () => void;
}

/** Safari's tab bar: equal-width tabs, the title centred with its favicon, a close button on hover. */
export const TabBar: React.FC<TabBarProps> = ({ tabs, activeId, onSelect, onClose, onCloseOthers, onDuplicate, onNewTab }) => {
  const [menu, setMenu] = useState<{ x: number; y: number; id: number } | null>(null);

  const menuItems = (id: number): MenuEntry[] => [
    { label: 'New Tab', onSelect: onNewTab },
    { label: 'Duplicate Tab', onSelect: () => onDuplicate(id) },
    { type: 'separator' },
    { label: 'Close Tab', onSelect: () => onClose(id) },
    { label: 'Close Other Tabs', disabled: tabs.length < 2, onSelect: () => onCloseOthers(id) },
  ];

  return (
    <div className="saf-tabbar" role="tablist" aria-label="Tabs">
      {tabs.map((tab) => {
        const active = tab.id === activeId;
        return (
          <div
            key={tab.id}
            className={`saf-tab ${active ? 'is-active' : ''}`}
            role="tab"
            tabIndex={0}
            aria-selected={active}
            title={tab.info.title}
            data-saf-flip="tab"
            onPointerDown={(e) => {
              if (e.button === 0 && !(e.target as Element).closest('.saf-tab-close')) onSelect(tab.id);
            }}
            onAuxClick={(e) => {
              if (e.button === 1) onClose(tab.id);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onSelect(tab.id);
              }
            }}
            onContextMenu={(e) => {
              e.preventDefault();
              setMenu({ x: e.clientX, y: e.clientY, id: tab.id });
            }}
          >
            <button type="button" className="saf-tab-close" onClick={() => onClose(tab.id)} aria-label={`Close ${tab.info.title}`}>
              <X size={10} strokeWidth={2.6} />
            </button>
            <span className="saf-tab-label">
              <SiteIcon icon={tab.info.icon} size={14} />
              <span className="saf-tab-title">{tab.info.title}</span>
            </span>
          </div>
        );
      })}
      {menu ? <Menu items={menuItems(menu.id)} x={menu.x} y={menu.y} onClose={() => setMenu(null)} label="Tab" /> : null}
    </div>
  );
};
