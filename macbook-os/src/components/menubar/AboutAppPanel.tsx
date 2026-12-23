import React, { useCallback, useEffect, useRef, useState } from 'react';
import { profile } from '../../data/portfolio';
import { APPS } from '../../os/apps';
import { DURATION } from '../../os/motion';
import { AppId } from '../../types/os';
import { AppIcon } from '../AppIcons';

interface AboutAppPanelProps {
  appId: AppId;
  onClose: () => void;
}

/** The standard "About <App>" panel: icon, name, version, copyright. */
export const AboutAppPanel: React.FC<AboutAppPanelProps> = ({ appId, onClose }) => {
  const app = APPS[appId];
  const ref = useRef<HTMLDivElement>(null);
  const [closing, setClosing] = useState(false);

  const close = useCallback(() => {
    setClosing(true);
    window.setTimeout(onClose, DURATION.fast);
  }, [onClose]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        close();
      }
    };
    // Like any other window, it gives way as soon as something else is pressed.
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Element;
      if (ref.current?.contains(target) || target.closest('.os-menu, .macos-menubar')) return;
      close();
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('pointerdown', onPointerDown, true);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('pointerdown', onPointerDown, true);
    };
  }, [close]);

  return (
    <div
      ref={ref}
      className={`mb-about ${closing ? 'is-closing' : ''}`}
      role="dialog"
      aria-label={`About ${app.name}`}
    >
      <div className="mb-about-titlebar">
        <button type="button" className="mb-about-close" onClick={close} aria-label="Close" />
        <span className="mb-about-light" />
        <span className="mb-about-light" />
      </div>
      <div className="mb-about-body">
        <AppIcon id={appId} size={72} />
        <div className="mb-about-name">{app.name}</div>
        <div className="mb-about-version">Version 15.2 (UsmanOS)</div>
        <p className="mb-about-blurb">{app.blurb}</p>
        <p className="mb-about-copyright">
          Copyright © {new Date().getFullYear()} {profile.name}.
          <br />
          All rights reserved.
        </p>
      </div>
    </div>
  );
};
