import React, { useEffect } from 'react';
import { Check, ListChecks } from 'lucide-react';
import { APP_IDS } from '../../../os/apps';
import { os } from '../../../os/store';
import { desktop, TourStep, useDesktop } from '../desktopStore';
import { IS_APPLE, IS_TOUCH } from '../platform';
import { Tile } from './Tile';

interface Step {
  id: TourStep;
  label: string;
  /** Shows the visitor the thing itself. Steps without one are simply ticked by hand. */
  show?: () => void;
}

const STEPS: Step[] = [
  { id: 'apps', label: 'Open apps from Dock or Launchpad', show: () => os.setOverlay('launchpad') },
  { id: 'spotlight', label: `Press ${IS_APPLE ? '⌘K' : 'Ctrl K'} to search with Spotlight`, show: () => os.setOverlay('spotlight') },
  { id: 'switcher', label: `Hold ${IS_APPLE ? '⌥' : 'Alt'}, press Tab to switch apps` },
  { id: 'context-menu', label: IS_TOUCH ? 'Touch and hold the desktop for more' : 'Right-click the desktop for more' },
  { id: 'control-center', label: 'Control Center is in the menu bar', show: () => os.setPanel('control-center') },
  { id: 'wallpaper', label: 'Change the wallpaper in Settings', show: () => os.openApp('settings', 'wallpaper') },
];

/** Tick a step off the moment the visitor does it for real, wherever they do it from. */
function useTourProgress() {
  useEffect(() => {
    let prev = os.get();
    return os.subscribe(() => {
      const next = os.get();
      if (next.overlay !== prev.overlay) {
        if (next.overlay === 'launchpad') desktop.completeTourStep('apps');
        if (next.overlay === 'spotlight') desktop.completeTourStep('spotlight');
        if (next.overlay === 'app-switcher') desktop.completeTourStep('switcher');
      }
      if (next.panel === 'control-center' && prev.panel !== 'control-center') desktop.completeTourStep('control-center');
      if (next.wallpaper !== prev.wallpaper) desktop.completeTourStep('wallpaper');
      if (next.windows !== prev.windows && APP_IDS.some((id) => next.windows[id].isOpen && !prev.windows[id].isOpen)) {
        desktop.completeTourStep('apps');
      }
      prev = next;
    });
  }, []);
}

/** Quick Tour, as a Reminders list: each row ticks itself off as the visitor finds that part of the system. */
export const TourWidget: React.FC = () => {
  const tour = useDesktop((s) => s.tour);
  useTourProgress();
  const remaining = STEPS.filter((step) => !tour[step.id]).length;

  return (
    <Tile size="medium" className="dw-tour" label="Quick Tour">
      <span className="dw-tour-head">
        <span className="dw-tour-badge" aria-hidden="true">
          <ListChecks size={15} strokeWidth={2.4} />
        </span>
        <span className="dw-tour-count" aria-label={`${remaining} remaining`}>
          {remaining}
        </span>
        <span className="dw-tour-title">Quick Tour</span>
      </span>

      <span className="dw-tour-list" role="list">
        {STEPS.map((step) => {
          const done = !!tour[step.id];
          return (
            <span role="listitem" key={step.id} className="dw-tour-item">
              <button
                type="button"
                className={`dw-tour-row ${done ? 'is-done' : ''}`}
                aria-pressed={done}
                onClick={() => {
                  if (!done) step.show?.();
                  desktop.completeTourStep(step.id, !done);
                }}
              >
                <span className="dw-tour-check" aria-hidden="true">
                  <Check size={10} strokeWidth={3.6} />
                </span>
                <span className="dw-tour-label">{step.label}</span>
              </button>
            </span>
          );
        })}
      </span>
    </Tile>
  );
};
