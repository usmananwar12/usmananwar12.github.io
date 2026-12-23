import '../../styles/power.css';
import React from 'react';
import { PowerGlyph } from './glyphs';

/** The machine is off: a black panel that, after a moment, says how to turn it back on. */
export const OffScreen: React.FC = () => (
  <div className="off-screen" role="status">
    <div className="off-prompt">
      <PowerGlyph size={30} />
      <span className="off-text off-text-keys">Press any key to start up</span>
      <span className="off-text off-text-touch">Tap to start up</span>
    </div>
  </div>
);
