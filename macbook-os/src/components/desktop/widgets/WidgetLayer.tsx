import '../../../styles/desktop-widgets.css';
import React from 'react';
import { useActiveAppId, useOS } from '../../../os/store';
import { CalendarWidget } from './CalendarWidget';
import { ClockWidget } from './ClockWidget';
import { ProfileWidget } from './ProfileWidget';
import { StackWidget } from './StackWidget';
import { TourWidget } from './TourWidget';

/**
 * Desktop widgets, on Sonoma's invisible grid down the left edge. While a window
 * is frontmost they drain to translucent monochrome so they never compete with
 * it; a click on the desktop brings their colour back. Mission Control spreads
 * the windows over them, so they step back entirely while it is open.
 */
export const WidgetLayer: React.FC = () => {
  // Null when the desktop was clicked or no window is open.
  const faded = useActiveAppId() !== null;
  const missionControl = useOS((s) => s.overlay === 'mission-control');

  return (
    <div className={`dw-layer ${faded ? 'is-faded' : ''} ${missionControl ? 'is-hidden' : ''}`}>
      <ProfileWidget />
      <div className="dw-pair">
        <ClockWidget />
        <CalendarWidget />
      </div>
      <StackWidget />
      <TourWidget />
    </div>
  );
};
