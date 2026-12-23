import React from 'react';
import { trashStore } from '../apps/finder/trashStore';
import { IconId } from '../types/os';
import { ChainSecIcon } from './icons/ChainSecIcon';
import { FinderIcon } from './icons/FinderIcon';
import { GitHubIcon } from './icons/GitHubIcon';
import { LaunchpadIcon } from './icons/LaunchpadIcon';
import { LinkedInIcon } from './icons/LinkedInIcon';
import { MailIcon } from './icons/MailIcon';
import { NotesIcon } from './icons/NotesIcon';
import { PreviewIcon } from './icons/PreviewIcon';
import { SafariIcon } from './icons/SafariIcon';
import { SettingsIcon } from './icons/SettingsIcon';
import { SpotifyIcon } from './icons/SpotifyIcon';
import { TerminalIcon } from './icons/TerminalIcon';
import { IconProps } from './icons/Tile';
import { TrashIcon } from './icons/TrashIcon';
import { VSCodeIcon } from './icons/VSCodeIcon';

export { DocumentIcon, FolderIcon } from './icons/FileIcons';
export type { DocumentKind } from './icons/FileIcons';

/** The Trash wherever it is drawn: full while anything is in it, empty once it has been emptied. */
function LiveTrashIcon({ size }: IconProps) {
  const full = trashStore.use((s) => s.items.length > 0);
  return <TrashIcon size={size} full={full} />;
}

const ICONS: Record<IconId, React.FC<IconProps>> = {
  finder: FinderIcon,
  notes: NotesIcon,
  vscode: VSCodeIcon,
  terminal: TerminalIcon,
  security: ChainSecIcon,
  safari: SafariIcon,
  spotify: SpotifyIcon,
  resume: PreviewIcon,
  mail: MailIcon,
  settings: SettingsIcon,
  trash: LiveTrashIcon,
  github: GitHubIcon,
  linkedin: LinkedInIcon,
  launchpad: LaunchpadIcon,
};

interface AppIconProps {
  id: IconId;
  size?: number;
}

/**
 * Every app icon in the system, hand-drawn as SVG on a 128-unit canvas.
 * The artwork fills its box edge to edge (the Dock, Launchpad and the other
 * surfaces add their own shadow and spacing).
 */
export const AppIcon: React.FC<AppIconProps> = ({ id, size = 48 }) => {
  const Icon = ICONS[id];
  return <Icon size={size} />;
};
