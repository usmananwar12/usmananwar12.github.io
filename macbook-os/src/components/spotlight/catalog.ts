import { audits, experience, profile, projects, stack, Tier } from '../../data/portfolio';
import { APP_IDS, APPS } from '../../os/apps';
import { os } from '../../os/store';
import { requestPower } from '../menubar/powerPrompt';
import { AppId, IconId, ThemeMode } from '../../types/os';

export type ResultKind = 'app' | 'document' | 'project' | 'experience' | 'audit' | 'skill' | 'system' | 'website';

export type GlyphId =
  | 'appearance'
  | 'lock'
  | 'sleep'
  | 'mission-control'
  | 'about'
  | 'control-center'
  | 'notifications'
  | 'restart'
  | 'power'
  | 'wallpaper'
  | 'dock'
  | 'sound'
  | 'wifi'
  | 'bluetooth'
  | 'display'
  | 'general'
  | 'briefcase'
  | 'program'
  | 'shield'
  | 'chain'
  | 'frontend'
  | 'backend'
  | 'tooling'
  | 'globe'
  | 'x'
  | 'telegram'
  | 'calculator'
  | 'clock';

export type TileTone = 'graphite' | 'gray' | 'blue' | 'indigo' | 'purple' | 'green' | 'teal' | 'orange' | 'red' | 'pink' | 'black';

export type SpotlightIcon =
  | { type: 'app'; id: IconId }
  | { type: 'folder' }
  | { type: 'tile'; glyph: GlyphId; tone: TileTone };

export interface SpotlightEntry {
  id: string;
  kind: ResultKind;
  title: string;
  subtitle: string;
  /** The quiet label at the right edge of the row. */
  kindLabel: string;
  icon: SpotlightIcon;
  /** Other names this result answers to. They rank like the title does. */
  aliases?: string[];
  /** Extra searchable text. Ranks below any title match. */
  keywords?: string;
  /** Runs after Spotlight has closed. */
  run: () => void;
}

/** Section order, top to bottom, and the tie-break order: apps come before content. */
export const KIND_ORDER: ResultKind[] = ['app', 'document', 'project', 'experience', 'audit', 'skill', 'system', 'website'];

export const SECTION_TITLES: Record<ResultKind, string> = {
  app: 'Applications',
  document: 'Documents',
  project: 'Projects',
  experience: 'Experience',
  audit: 'Audits',
  skill: 'Skills',
  system: 'System',
  website: 'Websites',
};

/** How many rows a section may show under the Top Hit. */
export const SECTION_LIMITS: Record<ResultKind, number> = {
  app: 6,
  document: 4,
  project: 6,
  experience: 4,
  audit: 3,
  skill: 6,
  system: 6,
  website: 6,
};

const APP_SEARCH: Record<AppId, { aliases?: string[]; keywords: string }> = {
  finder: { keywords: 'browse projects experience files folders' },
  notes: { aliases: ['About Usman'], keywords: 'bio readme principles DeFa experience scratchpad' },
  vscode: { aliases: ['VS Code', 'Code'], keywords: 'vscode editor tech stack Solidity Cairo source' },
  terminal: { aliases: ['zsh', 'Shell'], keywords: 'cli command line whoami projects audits neofetch' },
  security: { aliases: ['ChainSec Audit Lab', 'Audit Lab'], keywords: 'smart contract security PayMate audit findings' },
  safari: { aliases: ['Browser'], keywords: 'web usmananwar.me GitHub ecosystems' },
  spotify: { aliases: ['Music'], keywords: 'Tame Impala Billie Eilish Lana Del Rey Bayaan Havi playlists songs' },
  resume: { aliases: ['PDF Viewer'], keywords: 'Usman Anwar resume curriculum vitae print pdf' },
  mail: { aliases: ['Contact Usman', 'Email'], keywords: `${profile.links.email} get in touch socials hire` },
  settings: { aliases: ['Settings', 'Preferences', 'System Preferences'], keywords: 'wallpapers theme accent About This Mac' },
  trash: { aliases: ['Bin'], keywords: 'deleted files' },
};

const TIER_LABEL: Record<Tier, string> = { core: 'Core', working: 'Working', growing: 'Growing' };

const SKILL_GLYPH: Record<string, { glyph: GlyphId; tone: TileTone }> = {
  Blockchain: { glyph: 'chain', tone: 'purple' },
  Frontend: { glyph: 'frontend', tone: 'blue' },
  Backend: { glyph: 'backend', tone: 'green' },
  Tooling: { glyph: 'tooling', tone: 'gray' },
};

const openExternal = (url: string) => () => {
  window.open(url, '_blank', 'noopener,noreferrer');
};

const bare = (url: string) => url.replace(/^https?:\/\/(www\.)?/, '').replace(/\?.*$/, '');

/** Everything Spotlight can find. Rebuilt when the appearance changes, because one title depends on it. */
export function buildCatalog(theme: ThemeMode): SpotlightEntry[] {
  const entries: SpotlightEntry[] = [];

  APP_IDS.forEach((id) => {
    const app = APPS[id];
    entries.push({
      id: `app-${id}`,
      kind: 'app',
      title: app.name,
      subtitle: app.blurb,
      kindLabel: 'Application',
      icon: { type: 'app', id },
      aliases: APP_SEARCH[id].aliases,
      keywords: APP_SEARCH[id].keywords,
      run: () => os.openApp(id),
    });
  });

  // The files on the desktop, by the names their icons carry.
  const document = (id: string, title: string, kindLabel: string, app: AppId, payload: string | undefined, aliases: string[]) =>
    entries.push({
      id: `document-${id}`,
      kind: 'document',
      title,
      subtitle: `Opens in ${APPS[app].name}`,
      kindLabel,
      icon: { type: 'app', id: app },
      aliases,
      run: () => os.openApp(app, payload),
    });
  document('resume', 'Resume.pdf', 'PDF Document', 'resume', undefined, ['Usman_Anwar_Resume.pdf', 'CV', 'Curriculum Vitae']);
  document('about', 'About Me.md', 'Markdown Document', 'notes', 'about', ['README', 'Bio']);

  // The Finder folders that hold each kind of content answer to their own names too.
  const folder = (kind: ResultKind, id: string, title: string, subtitle: string, aliases?: string[]) =>
    entries.push({
      id: `folder-${id}`,
      kind,
      title,
      subtitle,
      kindLabel: 'Folder',
      icon: { type: 'folder' },
      aliases,
      run: () => os.openApp('finder', id),
    });

  folder('project', 'projects', 'Projects', `${projects.length} projects in Finder`, ['Work', 'Portfolio']);
  projects.forEach((p) => {
    entries.push({
      id: `project-${p.id}`,
      kind: 'project',
      title: p.name,
      subtitle: p.tagline,
      kindLabel: 'Project',
      icon: { type: 'folder' },
      keywords: [p.context, p.status, ...p.tags, ...p.chains].join(' '),
      run: () => os.openApp('finder', `project:${p.id}`),
    });
  });

  folder('experience', 'experience', 'Experience', 'Roles and ecosystem programs in Finder');
  experience.forEach((e) => {
    entries.push({
      id: `experience-${e.company}`,
      kind: 'experience',
      title: `${e.role} at ${e.company}`,
      subtitle: `${e.period} · ${e.chains.join(', ')}`,
      kindLabel: 'Experience',
      icon: { type: 'tile', glyph: 'briefcase', tone: 'orange' },
      aliases: [e.company, 'Work', 'Job', 'Career'],
      keywords: [e.location, ...e.stack].join(' '),
      run: () => os.openApp('notes', 'experience'),
    });
    e.programs.forEach((program) => {
      entries.push({
        id: `program-${program.name}`,
        kind: 'experience',
        title: program.name,
        subtitle: `${program.ecosystem} ecosystem program · ${e.company}`,
        kindLabel: 'Program',
        icon: { type: 'tile', glyph: 'program', tone: 'indigo' },
        keywords: 'accelerator cohort hackathon',
        run: () => os.openApp('notes', 'experience'),
      });
    });
  });

  folder('audit', 'audits', 'Security Audits', 'Audit reports in Finder');
  audits.forEach((a) => {
    entries.push({
      id: `audit-${a.target}`,
      kind: 'audit',
      title: `${a.target} Security Audit`,
      subtitle: `${a.severity.high} High · ${a.severity.medium} Medium · ${a.severity.low} Low`,
      kindLabel: 'Audit',
      icon: { type: 'tile', glyph: 'shield', tone: 'green' },
      aliases: ['Audit', 'Findings'],
      keywords: [a.subtitle, a.engagement, a.period, ...a.method].join(' '),
      run: () => os.openApp('security'),
    });
  });

  folder('skill', 'stack', 'Tech Stack', 'Languages, chains and tooling in Finder', ['Skills', 'Stack']);
  stack.forEach((group) => {
    group.items.forEach((skill) => {
      entries.push({
        id: `skill-${skill.name}`,
        kind: 'skill',
        title: skill.name,
        subtitle: `${group.label} · ${TIER_LABEL[skill.tier]}`,
        kindLabel: 'Skill',
        icon: { type: 'tile', ...(SKILL_GLYPH[group.label] ?? SKILL_GLYPH.Tooling) },
        keywords: `${group.note} stack skill`,
        run: () => os.openApp('vscode', 'stack'),
      });
    });
  });

  const system = (
    id: string,
    title: string,
    subtitle: string,
    icon: SpotlightIcon,
    run: () => void,
    aliases?: string[],
    kindLabel = 'System',
  ) => entries.push({ id: `system-${id}`, kind: 'system', title, subtitle, kindLabel, icon, run, aliases });

  system(
    'appearance',
    theme === 'dark' ? 'Switch to Light Appearance' : 'Switch to Dark Appearance',
    'Change how the whole desktop looks',
    { type: 'tile', glyph: 'appearance', tone: 'graphite' },
    os.toggleTheme,
    ['Dark Mode', 'Light Mode', 'Toggle Dark / Light Mode', 'Theme'],
  );
  system('lock', 'Lock Screen', 'Return to the login window', { type: 'tile', glyph: 'lock', tone: 'gray' }, os.lock);
  system('sleep', 'Sleep', 'Put the display to sleep', { type: 'tile', glyph: 'sleep', tone: 'indigo' }, os.sleep);
  system(
    'launchpad',
    'Launchpad',
    'See every app at once',
    { type: 'app', id: 'launchpad' },
    () => os.setOverlay('launchpad'),
    ['Apps'],
  );
  system(
    'mission-control',
    'Mission Control',
    'See every open window',
    { type: 'tile', glyph: 'mission-control', tone: 'graphite' },
    () => os.setOverlay('mission-control'),
    ['Windows', 'Exposé'],
  );
  system(
    'about',
    'About This Mac',
    profile.macSpecs.model,
    { type: 'tile', glyph: 'about', tone: 'gray' },
    () => os.setOverlay('about-mac'),
    ['Specs'],
  );
  system(
    'control-center',
    'Control Center',
    'Wi-Fi, sound, display and Focus',
    { type: 'tile', glyph: 'control-center', tone: 'gray' },
    () => os.setPanel('control-center'),
  );
  system(
    'notification-center',
    'Notification Center',
    'Notifications and widgets',
    { type: 'tile', glyph: 'notifications', tone: 'red' },
    () => os.setPanel('notification-center'),
    ['Notifications'],
  );
  // Both ask first, with the same alert the Apple menu puts up.
  system('restart', 'Restart', 'Restart this Mac', { type: 'tile', glyph: 'restart', tone: 'gray' }, () => requestPower('restart'), ['Reboot']);
  system('shut-down', 'Shut Down', 'Turn this Mac off', { type: 'tile', glyph: 'power', tone: 'gray' }, () => requestPower('shut-down'), ['Power Off']);

  // System Settings panes. `id` is the pane's own id in Settings, which opens straight to it.
  const pane = (id: string, title: string, subtitle: string, glyph: GlyphId, tone: TileTone, aliases?: string[]) =>
    system(`pane-${id}`, title, subtitle, { type: 'tile', glyph, tone }, () => os.openApp('settings', id), aliases, 'System Settings');
  pane('wifi', 'Wi-Fi', 'Networks and connection', 'wifi', 'blue', ['WiFi', 'Network', 'Internet', 'Wireless']);
  pane('bluetooth', 'Bluetooth', 'Nearby devices', 'bluetooth', 'blue');
  pane('general', 'General', 'About, Software Update and more', 'general', 'gray', ['Software Update']);
  pane('appearance', 'Appearance', 'Light or dark, and the accent color', 'appearance', 'black', ['Accent Color']);
  pane('desktop-dock', 'Desktop & Dock', 'Dock magnification', 'dock', 'black', ['Dock', 'Magnification']);
  pane('displays', 'Displays', 'Brightness', 'display', 'blue', ['Brightness', 'Screen']);
  pane('wallpaper', 'Wallpaper', 'Choose the desktop picture', 'wallpaper', 'teal', ['Desktop Picture', 'Background']);
  pane('notifications', 'Notifications', 'Banners and Notification Center', 'notifications', 'red', ['Alerts', 'Banners']);
  pane('sound', 'Sound', 'System sound effects', 'sound', 'pink', ['Volume', 'Sound Effects', 'Mute']);
  pane('focus', 'Focus', 'Do Not Disturb', 'sleep', 'indigo', ['Do Not Disturb', 'DND']);

  const website = (id: string, title: string, url: string, icon: SpotlightIcon, aliases?: string[], run = openExternal(url)) =>
    entries.push({
      id: `website-${id}`,
      kind: 'website',
      title,
      subtitle: bare(url),
      kindLabel: 'Website',
      icon,
      aliases,
      keywords: `${profile.name} link profile social`,
      run,
    });

  website('portfolio', bare(profile.url), profile.url, { type: 'tile', glyph: 'globe', tone: 'blue' }, ['Portfolio', 'Website', 'Home Page']);
  website('github', 'GitHub', profile.links.github, { type: 'app', id: 'github' }, ['Git', 'Repositories', 'Source']);
  website('github-alt', 'GitHub (usmananwar12)', profile.links.githubAlt, { type: 'app', id: 'github' }, ['Repositories']);
  const chainsec = projects.find((p) => p.id === 'chainsec');
  if (chainsec?.href) website('chainsec', 'ChainSec on GitHub', chainsec.href, { type: 'app', id: 'github' }, ['Repository']);
  website('linkedin', 'LinkedIn', profile.links.linkedin, { type: 'app', id: 'linkedin' });
  website('x', 'X', profile.links.x, { type: 'tile', glyph: 'x', tone: 'black' }, ['Twitter']);
  website('telegram', 'Telegram', profile.links.telegram, { type: 'tile', glyph: 'telegram', tone: 'teal' }, ['Message', 'Chat']);
  website('spotify', 'Spotify Profile', profile.links.spotify, { type: 'app', id: 'spotify' });
  entries.push({
    id: 'website-email',
    kind: 'website',
    title: profile.links.email,
    subtitle: 'Write to Usman in Mail',
    kindLabel: 'Contact',
    icon: { type: 'app', id: 'mail' },
    aliases: ['Email', 'Contact'],
    run: () => os.openApp('mail', 'compose'),
  });

  return entries;
}
