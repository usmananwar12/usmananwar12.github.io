import React from 'react';
import { wallpapers } from '../../data/wallpapers';
import { useOS } from '../../os/store';
import { barMetrics, Slot } from './layout';

interface SpacesBarProps {
  /** False while it only names the desktop; true once it has opened to show the thumbnail. */
  expanded: boolean;
  slots: Slot[];
  zOf: (slot: Slot) => number;
  onExpand: () => void;
  /** The one desktop is the current space: choosing it leaves Mission Control. */
  onChoose: () => void;
}

/**
 * The Spaces bar. It drops in under the menu bar showing only the desktop's
 * name, and opens to a thumbnail when the pointer reaches it. Like the real
 * one, it then stays open until Mission Control is left.
 */
export const SpacesBar: React.FC<SpacesBarProps> = ({ expanded, slots, zOf, onExpand, onChoose }) => {
  const wallpaperId = useOS((s) => s.wallpaper);
  const wallpaper = wallpapers.find((w) => w.id === wallpaperId) ?? wallpapers[0];
  const { thumbWidth, thumbHeight } = barMetrics();
  const kx = thumbWidth / window.innerWidth;
  const ky = thumbHeight / window.innerHeight;

  return (
    <div className={`mc-bar ${expanded ? 'is-expanded' : ''}`}>
      <div
        className="mc-bar-sheet"
        onPointerEnter={(e) => {
          if (e.pointerType === 'mouse') onExpand();
        }}
      >
        <button type="button" className="mc-space" aria-label="Desktop, current space" onClick={onChoose} onFocus={onExpand}>
          <span className="mc-space-thumb" style={{ background: wallpaper.previewStyle }} aria-hidden="true">
            <span className="mc-space-windows">
              {slots.map((slot) => (
                <span
                  key={slot.id}
                  className="mc-space-window"
                  style={{
                    left: slot.home.x * kx,
                    top: slot.home.y * ky,
                    width: slot.home.width * kx,
                    height: slot.home.height * ky,
                    zIndex: zOf(slot),
                  }}
                />
              ))}
            </span>
            <span className="mc-space-dock" />
          </span>
          <span className="mc-space-name">Desktop</span>
        </button>
      </div>
    </div>
  );
};
