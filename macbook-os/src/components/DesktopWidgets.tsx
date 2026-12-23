import React from 'react';
import { DesktopSurface } from './desktop/DesktopSurface';
import { WidgetLayer } from './desktop/widgets/WidgetLayer';

/**
 * Everything that lives on the desktop, under the windows: the widgets on the
 * left, the files on the right, and the surface that selects them and answers
 * a right-click.
 */
export const DesktopWidgets: React.FC = () => (
  <DesktopSurface>
    <WidgetLayer />
  </DesktopSurface>
);
