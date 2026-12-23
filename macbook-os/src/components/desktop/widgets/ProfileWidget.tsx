import React from 'react';
import { profile } from '../../../data/portfolio';
import { os } from '../../../os/store';
import { Tile } from './Tile';

// "BS Computer Science — FAST-NUCES" → "FAST-NUCES"
const school = profile.education.split('—').pop()?.trim() ?? '';

const openAbout = () => os.openApp('notes', 'about');

/** Who this Mac belongs to. Opens the About note. */
export const ProfileWidget: React.FC = () => (
  <Tile size="medium" className="dw-profile" label={`${profile.name}, ${profile.role}. Open About Me`} onOpen={openAbout}>
    <img className="dw-profile-avatar" src={profile.avatar} alt="" draggable={false} />
    <span className="dw-profile-text">
      <span className="dw-profile-name">{profile.name}</span>
      <span className="dw-profile-role">{profile.role}</span>
      <span className="dw-profile-org">
        {profile.company}
        {school ? ` · ${school}` : ''}
      </span>
      <span className="dw-profile-status">
        <span className="dw-profile-presence" aria-hidden="true" />
        Shipping
      </span>
    </span>
  </Tile>
);
