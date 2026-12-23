import { profile } from '../../data/portfolio';
import { APP_IDS, APPS, DOCK_RESERVE, MENUBAR_HEIGHT } from '../../os/apps';
import { nowPlayingControls } from '../../os/nowPlaying';
import { os } from '../../os/store';
import { AppId, ThemeMode, WindowState } from '../../types/os';
import { AppIcon } from '../AppIcons';
import { MenuEntry } from '../ui/Menu';
import { requestPower } from './powerPrompt';

export interface BarMenu {
  id: string;
  title: string;
  items: MenuEntry[];
}

export interface MenuContext {
  /** The frontmost window's app, or null when the desktop is frontmost. */
  activeId: AppId | null;
  windows: Record<AppId, WindowState>;
  theme: ThemeMode;
  /** Text that was selected on the page when the menu opened. */
  selection: string;
  isFullscreen: boolean;
  showAbout: (id: AppId) => void;
}

type Action = (() => void) | false | null | undefined;

const SEP: MenuEntry = { type: 'separator' };

/** A menu item. Without an action it is drawn disabled, so nothing ever does nothing silently. */
function item(label: string, shortcut?: string, action?: Action): MenuEntry {
  return action ? { label, shortcut, onSelect: action } : { label, shortcut, disabled: true };
}

function submenu(label: string, entries: MenuEntry[]): MenuEntry {
  return { label, submenu: entries };
}

const spotlight = () => os.setOverlay('spotlight');
const external = (url: string) => () => window.open(url, '_blank', 'noopener,noreferrer');
const open = (id: AppId, payload?: string) => () => os.openApp(id, payload);

/**
 * A menu command that an app already offers as a toolbar button: find that button in the app's
 * window by its accessible name and press it. Returns null (a disabled item) while the button is
 * missing or disabled, so the menu and the toolbar always agree. Menus are rebuilt each time one opens.
 */
function press(id: AppId, label: string): Action {
  const buttons = document.querySelectorAll<HTMLButtonElement>(
    `.mac-window[data-app-id="${id}"] button[aria-label="${label}"]:not(:disabled)`,
  );
  // An app may keep a second copy of a button for its narrow layout: only one of them is on screen.
  const button = Array.from(buttons).find((b) => b.offsetParent !== null);
  return button ? () => button.click() : null;
}

/** "New Window" in a world of one window per app: it can only bring that window out. */
function newWindow(id: AppId, ctx: MenuContext): Action {
  const win = ctx.windows[id];
  return win.isOpen && !win.isMinimized && ctx.activeId === id ? null : open(id);
}

function toggleFullscreen() {
  if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined);
  else void document.documentElement.requestFullscreen?.().catch(() => undefined);
}

/** The area a window may fill: below the menu bar, above the Dock. */
function tile(id: AppId, region: 'left' | 'right' | 'top' | 'bottom' | 'center') {
  const win = os.get().windows[id];
  const vw = window.innerWidth;
  const top = MENUBAR_HEIGHT;
  const height = window.innerHeight - MENUBAR_HEIGHT - DOCK_RESERVE;
  os.setMaximized(id, false);
  if (region === 'center') {
    os.updateWindowBounds(id, {
      x: Math.round((vw - win.width) / 2),
      y: Math.round(top + Math.max(0, (height - win.height) / 2)),
    });
    return;
  }
  const halfW = Math.max(win.minWidth, Math.round(vw / 2));
  const halfH = Math.max(win.minHeight, Math.round(height / 2));
  const bounds = {
    left: { x: 0, y: top, width: halfW, height },
    right: { x: vw - halfW, y: top, width: halfW, height },
    top: { x: 0, y: top, width: vw, height: halfH },
    bottom: { x: 0, y: top + height - halfH, width: vw, height: halfH },
  }[region];
  os.updateWindowBounds(id, bounds);
}

function hideOthers(keep: AppId) {
  APP_IDS.forEach((id) => {
    if (id !== keep) os.minimizeWindow(id);
  });
}

/** Bring back every window that was hidden into the Dock, keeping the order they were stacked in. */
function showAll(front: AppId | null) {
  const { windows } = os.get();
  APP_IDS.filter((id) => windows[id].isOpen && windows[id].isMinimized)
    .sort((a, b) => windows[a].zIndex - windows[b].zIndex)
    .forEach(os.focusWindow);
  if (front) os.focusWindow(front);
}

/* ── The Apple menu ──────────────────────────────────────────────────────── */

const icon = (id: AppId) => <AppIcon id={id} size={16} />;

function recentItems(): MenuEntry[] {
  const app = (id: AppId): MenuEntry => ({ label: APPS[id].name, icon: icon(id), onSelect: open(id) });
  const doc = (label: string, id: AppId, payload?: string): MenuEntry => ({
    label,
    icon: icon(id),
    onSelect: open(id, payload),
  });
  return [
    { type: 'header', label: 'Applications' },
    app('notes'),
    app('terminal'),
    app('security'),
    app('vscode'),
    app('safari'),
    app('mail'),
    SEP,
    { type: 'header', label: 'Documents' },
    doc('Usman_Anwar_Resume.pdf', 'resume'),
    doc('About Me — README', 'notes', 'about'),
    doc('Engineering Principles', 'notes', 'principles'),
    doc('Projects', 'finder', 'projects'),
    doc('Security Audits', 'finder', 'audits'),
    doc('PayMatePool.sol', 'vscode', 'paymate'),
    SEP,
    item('Clear Menu'),
  ];
}

export function buildAppleMenu(): BarMenu {
  return {
    id: 'apple',
    title: 'Apple',
    items: [
      item('About This Mac', undefined, () => os.setOverlay('about-mac')),
      SEP,
      item('System Settings…', undefined, open('settings')),
      item('App Store…'),
      SEP,
      submenu('Recent Items', recentItems()),
      SEP,
      item('Force Quit…', '⌥⌘⎋'),
      SEP,
      item('Sleep', undefined, os.sleep),
      item('Restart…', undefined, () => requestPower('restart')),
      item('Shut Down…', undefined, () => requestPower('shut-down')),
      SEP,
      item('Lock Screen', '⌃⌘Q', os.lock),
      item(`Log Out ${profile.name}…`, '⇧⌘Q', () => requestPower('log-out')),
    ],
  };
}

/* ── Menus every app shares ──────────────────────────────────────────────── */

function applicationMenu(appId: AppId, ctx: MenuContext): BarMenu {
  const { name, menuName } = APPS[appId];
  const win = ctx.activeId;
  const isFinder = appId === 'finder';
  const othersOpen = APP_IDS.some((id) => id !== win && ctx.windows[id].isOpen && !ctx.windows[id].isMinimized);
  const anyHidden = APP_IDS.some((id) => ctx.windows[id].isOpen && ctx.windows[id].isMinimized);

  const items: MenuEntry[] = [item(`About ${name}`, undefined, () => ctx.showAbout(appId)), SEP];
  if (appId === 'vscode') items.push(item('Check for Updates…'), SEP);
  if (appId !== 'settings') items.push(item('Settings…', '⌘,'), SEP);
  if (isFinder) items.push(item('Empty Trash…', '⇧⌘⌫'), SEP);
  items.push(
    submenu('Services', [item('No Services Apply')]),
    SEP,
    item(`Hide ${name}`, '⌘H', win && (() => os.minimizeWindow(win))),
    item('Hide Others', '⌥⌘H', othersOpen && (() => (win ? hideOthers(win) : os.minimizeAllWindows()))),
    item('Show All', undefined, anyHidden && (() => showAll(win))),
  );
  // The Finder cannot be quit.
  if (!isFinder) items.push(SEP, item(`Quit ${name}`, '⌘Q', win && (() => os.closeWindow(win))));
  return { id: 'app', title: menuName, items };
}

function editMenu(ctx: MenuContext, extra: MenuEntry[] = []): BarMenu {
  const copy = ctx.selection ? () => void navigator.clipboard?.writeText(ctx.selection).catch(() => undefined) : null;
  return {
    id: 'edit',
    title: 'Edit',
    items: [
      item('Undo', '⌘Z'),
      item('Redo', '⇧⌘Z'),
      SEP,
      item('Cut', '⌘X'),
      item('Copy', '⌘C', copy),
      item('Paste', '⌘V'),
      item('Select All', '⌘A'),
      ...extra,
      SEP,
      item('Start Dictation…'),
      item('Emoji & Symbols', '⌃⌘Space'),
    ],
  };
}

function viewMenu(ctx: MenuContext, head: MenuEntry[]): BarMenu {
  return {
    id: 'view',
    title: 'View',
    items: [
      ...head,
      ...(head.length ? [SEP] : []),
      item(ctx.theme === 'dark' ? 'Use Light Appearance' : 'Use Dark Appearance', undefined, os.toggleTheme),
      SEP,
      item(ctx.isFullscreen ? 'Exit Full Screen' : 'Enter Full Screen', '⌃⌘F', toggleFullscreen),
    ],
  };
}

function windowMenu(ctx: MenuContext): BarMenu {
  const win = ctx.activeId;
  const openWindows = APP_IDS.map((id) => ctx.windows[id])
    .filter((w) => w.isOpen)
    .sort((a, b) => a.title.localeCompare(b.title));

  const items: MenuEntry[] = [
    item('Minimize', '⌘M', win && (() => os.minimizeWindow(win))),
    item('Zoom', undefined, win && (() => os.toggleMaximize(win))),
    item('Fill', undefined, win && (() => os.setMaximized(win, true))),
    item('Center', undefined, win && (() => tile(win, 'center'))),
    SEP,
    win
      ? submenu('Move & Resize', [
          { type: 'header', label: 'Halves' },
          item('Left', undefined, () => tile(win, 'left')),
          item('Right', undefined, () => tile(win, 'right')),
          item('Top', undefined, () => tile(win, 'top')),
          item('Bottom', undefined, () => tile(win, 'bottom')),
          SEP,
          item('Return to Previous Size'),
        ])
      : item('Move & Resize'),
    item('Restore Default Layout', undefined, os.resetLayout),
    SEP,
    item('Mission Control', '⌃↑', () => os.toggleOverlay('mission-control')),
    SEP,
    item('Bring All to Front', undefined, win && (() => os.focusWindow(win))),
  ];

  if (openWindows.length) {
    items.push(SEP);
    openWindows.forEach((w) => {
      items.push({ label: w.title, checked: w.id === win, onSelect: () => os.focusWindow(w.id) });
    });
  }
  return { id: 'window', title: 'Window', items };
}

function helpMenu(appId: AppId): BarMenu {
  const helpName = appId === 'finder' ? 'macOS Help' : `${APPS[appId].name} Help`;
  return {
    id: 'help',
    title: 'Help',
    items: [
      item('Search', '⌘K', spotlight),
      SEP,
      item(helpName),
      item('Tips for Your Mac', undefined, open('notes', 'scratchpad')),
      SEP,
      item('Classic Portfolio (usmananwar.me)', undefined, external(profile.url)),
    ],
  };
}

/* ── Per-app menus ───────────────────────────────────────────────────────── */

type Builder = (ctx: MenuContext, close: Action) => BarMenu[];

const menu = (id: string, title: string, items: MenuEntry[]): BarMenu => ({ id, title, items });

const builders: Record<Exclude<AppId, 'trash'>, Builder> = {
  finder: (ctx, close) => [
    menu('file', 'File', [
      item('New Finder Window', '⌘N', newWindow('finder', ctx)),
      item('New Folder', '⇧⌘N'),
      item('New Smart Folder'),
      item('New Tab', '⌘T'),
      item('Open', '⌘O'),
      item('Close Window', '⌘W', close),
      item('Close All', '⌥⌘W', os.closeAllWindows),
      SEP,
      item('Get Info', '⌘I'),
      item('Rename'),
      item('Quick Look', '⌘Y'),
      SEP,
      item('New Terminal at Folder', undefined, open('terminal')),
      SEP,
      item('Find', '⌘F', spotlight),
    ]),
    editMenu(ctx, [SEP, item('Show Clipboard')]),
    viewMenu(ctx, [
      { label: 'as Icons', shortcut: '⌘1', checked: true, disabled: true },
      { label: 'as List', shortcut: '⌘2', checked: false, disabled: true },
      { label: 'as Columns', shortcut: '⌘3', checked: false, disabled: true },
      { label: 'as Gallery', shortcut: '⌘4', checked: false, disabled: true },
      SEP,
      item('Show Path Bar', '⌥⌘P'),
      item('Show Status Bar', '⌘/'),
    ]),
    menu('go', 'Go', [
      item('Back', '⌘['),
      item('Forward', '⌘]'),
      item('Enclosing Folder', '⌘↑'),
      SEP,
      item('Usman’s Home', '⇧⌘H', open('finder', 'overview')),
      item('Projects', '⇧⌘P', open('finder', 'projects')),
      item('Experience', '⇧⌘E', open('finder', 'experience')),
      item('Security Audits', '⇧⌘U', open('finder', 'audits')),
      item('Tech Stack', '⇧⌘S', open('finder', 'stack')),
      SEP,
      item('Applications', '⇧⌘A', () => os.setOverlay('launchpad')),
      item('Trash', undefined, open('trash')),
      SEP,
      item('Go to Folder…', '⇧⌘G'),
      item('Connect to Server…'),
    ]),
  ],

  safari: (ctx, close) => [
    menu('file', 'File', [
      item('New Window', '⌘N', newWindow('safari', ctx)),
      item('New Private Window', '⇧⌘N'),
      item('New Tab', '⌘T', press('safari', 'New tab')),
      item('Open Location…', '⌘L'),
      SEP,
      item('Close Window', '⇧⌘W', close),
      item('Close Tab', '⌘W', close),
      item('Save As…', '⌘S'),
      SEP,
      item('Print…', '⌘P'),
    ]),
    editMenu(ctx, [SEP, item('Find…', '⌘F')]),
    viewMenu(ctx, [
      item('Show Reader', '⇧⌘R'),
      item('Reload Page', '⌘R'),
      SEP,
      item('Actual Size', '⌘0'),
      item('Zoom In', '⌘+'),
      item('Zoom Out', '⌘−'),
    ]),
    menu('history', 'History', [
      item('Show All History', '⌘Y'),
      SEP,
      item('Back', '⌘[', press('safari', 'Back')),
      item('Forward', '⌘]', press('safari', 'Forward')),
      item('Home', '⇧⌘H'),
      SEP,
      item('Reopen Last Closed Tab', '⇧⌘T'),
      SEP,
      item('Clear History…'),
    ]),
    menu('bookmarks', 'Bookmarks', [
      item('Show Bookmarks', '⌃⌘1'),
      item('Add Bookmark…', '⌘D'),
      SEP,
      { type: 'header', label: 'Favorites' },
      item('usmananwar.me', undefined, external(profile.url)),
      item('GitHub', undefined, external(profile.links.github)),
      item('LinkedIn', undefined, external(profile.links.linkedin)),
      item('X', undefined, external(profile.links.x)),
    ]),
  ],

  terminal: (ctx, close) => [
    menu('shell', 'Shell', [
      item('New Window', '⌘N', newWindow('terminal', ctx)),
      item('New Tab', '⌘T'),
      item('New Command…', '⇧⌘N'),
      item('New Remote Connection…', '⇧⌘K'),
      SEP,
      item('Close Window', '⇧⌘W', close),
      SEP,
      item('Export Text As…', '⌘S'),
      SEP,
      item('Show Inspector', '⌘I'),
      item('Print…', '⌘P'),
    ]),
    editMenu(ctx, [SEP, item('Clear to Start', '⌘K'), item('Find…', '⌘F')]),
    viewMenu(ctx, [item('Show Tab Bar', '⇧⌘T'), SEP, item('Default Font Size', '⌘0'), item('Bigger', '⌘+'), item('Smaller', '⌘−')]),
  ],

  notes: (ctx, close) => [
    menu('file', 'File', [
      item('New Note', '⌘N'),
      item('New Folder', '⇧⌘N'),
      SEP,
      item('Close', '⌘W', close),
      SEP,
      item('Import to Notes…'),
      item('Export as PDF…'),
      SEP,
      item('Pin Note'),
      item('Lock Note'),
      SEP,
      item('Print…', '⌘P'),
    ]),
    editMenu(ctx, [SEP, item('Find…', '⌘F')]),
    menu('format', 'Format', [
      item('Title', '⇧⌘T'),
      item('Heading', '⇧⌘H'),
      item('Subheading', '⇧⌘J'),
      item('Body', '⇧⌘B'),
      SEP,
      item('Checklist', '⇧⌘L'),
      item('Bulleted List', '⇧⌘7'),
      item('Numbered List', '⇧⌘9'),
      SEP,
      item('Table', '⌥⌘T'),
    ]),
    viewMenu(ctx, [item('as List', '⌘1'), item('as Gallery', '⌘2'), SEP, item('Hide Folders', '⌥⌘S')]),
  ],

  mail: (ctx, close) => [
    menu('file', 'File', [
      item('New Message', '⌘N', press('mail', 'New Message')),
      item('New Viewer Window', '⌥⌘N', newWindow('mail', ctx)),
      item('Open Message', '⌘O'),
      SEP,
      item('Close Window', '⌘W', close),
      item('Save As…', '⇧⌘S'),
      SEP,
      item('Print…', '⌘P'),
    ]),
    editMenu(ctx, [SEP, item('Find…', '⌘F')]),
    viewMenu(ctx, [item('Sort By'), item('Show Mailbox List', '⌃⌘S'), item('Show Bcc Address Field', '⌥⌘B')]),
    menu('mailbox', 'Mailbox', [
      item('Get All New Mail', '⇧⌘N', press('mail', 'Get Mail')),
      item('Take All Accounts Offline'),
      SEP,
      item('New Mailbox…'),
      item('New Smart Mailbox…'),
      SEP,
      item('Erase Junk Mail', '⌥⌘J'),
    ]),
    menu('message', 'Message', [
      item('Send', '⇧⌘D'),
      item('Reply', '⌘R', press('mail', 'Reply')),
      item('Reply All', '⇧⌘R', press('mail', 'Reply All')),
      item('Forward', '⇧⌘F', press('mail', 'Forward')),
      SEP,
      item('Flag', '⇧⌘L', press('mail', 'Flag')),
      item('Archive', '⌃⌘A'),
    ]),
    menu('format', 'Format', [
      item('Show Fonts', '⌘T'),
      item('Show Colors', '⇧⌘C'),
      SEP,
      item('Make Plain Text', '⇧⌘T'),
      item('Increase Quote Level', '⌘’'),
    ]),
  ],

  resume: (ctx, close) => [
    menu('file', 'File', [
      item('New from Clipboard', '⌘N'),
      item('Open…', '⌘O'),
      submenu('Open Recent', [item('Usman_Anwar_Resume.pdf', undefined, open('resume')), SEP, item('Clear Menu')]),
      SEP,
      item('Close Window', '⌘W', close),
      item('Save', '⌘S'),
      item('Duplicate', '⇧⌘S'),
      item('Export…'),
      item('Export as PDF…'),
      SEP,
      item('Print…', '⌘P'),
    ]),
    editMenu(ctx, [SEP, item('Find…', '⌘F')]),
    viewMenu(ctx, [
      item('Content Only', '⌥⌘1'),
      item('Thumbnails', '⌥⌘2'),
      SEP,
      item('Actual Size', '⌘0'),
      item('Zoom to Fit', '⌘9'),
      item('Zoom In', '⌘+'),
      item('Zoom Out', '⌘−'),
    ]),
    menu('go', 'Go', [
      item('Up', '↑'),
      item('Down', '↓'),
      SEP,
      item('Previous Item', '⌥↑'),
      item('Next Item', '⌥↓'),
      SEP,
      item('Go to Page…', '⌥⌘G'),
    ]),
    menu('tools', 'Tools', [
      item('Show Inspector', '⌘I'),
      item('Show Magnifier'),
      SEP,
      item('Text Selection'),
      item('Rectangular Selection'),
      item('Annotate'),
      SEP,
      item('Rotate Left', '⌘L'),
      item('Rotate Right', '⌘R'),
    ]),
  ],

  settings: (ctx, close) => [
    menu('file', 'File', [item('Close Window', '⌘W', close)]),
    editMenu(ctx),
    viewMenu(ctx, [item('Back', '⌘['), item('Forward', '⌘]'), SEP, item('Search', '⌘F', spotlight)]),
  ],

  vscode: (ctx, close) => {
    const files: MenuEntry[] = [
      item('stack.overview.tsx', undefined, open('vscode', 'stack')),
      item('PayMatePool.sol', undefined, open('vscode', 'paymate')),
      item('cred_mate.cairo', undefined, open('vscode', 'cairo')),
      item('chainsec.config.json', undefined, open('vscode', 'chainsec')),
    ];
    return [
      menu('file', 'File', [
        item('New Text File', '⌘N'),
        item('New Window', '⇧⌘N', newWindow('vscode', ctx)),
        SEP,
        item('Open…', '⌘O'),
        submenu('Open Recent', files),
        SEP,
        item('Save', '⌘S'),
        item('Save As…', '⇧⌘S'),
        SEP,
        item('Close Editor', '⌘W'),
        item('Close Window', '⇧⌘W', close),
      ]),
      editMenu(ctx, [SEP, item('Find', '⌘F'), item('Replace', '⌥⌘F'), item('Toggle Line Comment', '⌘/')]),
      menu('selection', 'Selection', [
        item('Select All', '⌘A'),
        item('Expand Selection', '⌃⇧⌘→'),
        item('Shrink Selection', '⌃⇧⌘←'),
        SEP,
        item('Copy Line Up', '⌥⇧↑'),
        item('Copy Line Down', '⌥⇧↓'),
        item('Move Line Up', '⌥↑'),
        item('Move Line Down', '⌥↓'),
        SEP,
        item('Add Cursor Above', '⌥⌘↑'),
        item('Add Cursor Below', '⌥⌘↓'),
      ]),
      viewMenu(ctx, [
        item('Command Palette…', '⇧⌘P', spotlight),
        SEP,
        item('Explorer', '⇧⌘E'),
        item('Search', '⇧⌘F'),
        item('Source Control', '⌃⇧G'),
        item('Problems', '⇧⌘M'),
      ]),
      menu('go', 'Go', [
        item('Back', '⌃−'),
        item('Forward', '⌃⇧−'),
        SEP,
        item('Go to File…', '⌘P', spotlight),
        item('Go to Symbol in Workspace…', '⌘T'),
        item('Go to Line/Column…', '⌃G'),
        SEP,
        { type: 'header', label: 'Switch Editor' },
        ...files,
      ]),
      menu('run', 'Run', [
        item('Start Debugging', 'F5'),
        item('Run Without Debugging', '⌃F5'),
        item('Stop Debugging', '⇧F5'),
        SEP,
        item('Toggle Breakpoint', 'F9'),
        item('Add Configuration…'),
      ]),
      menu('terminal', 'Terminal', [
        item('New Terminal', '⌃⇧`', open('terminal')),
        item('Split Terminal', '⌘\\'),
        SEP,
        item('Run Task…'),
        item('Run Build Task…', '⇧⌘B'),
      ]),
    ];
  },

  spotify: (ctx, close) => {
    const volume = (delta: number) => () => os.setVolume(os.get().volume + delta);
    return [
      menu('file', 'File', [
        item('New Playlist', '⌘N'),
        item('New Playlist Folder', '⇧⌘N'),
        SEP,
        item('Private Session'),
        SEP,
        item('Close Window', '⌘W', close),
      ]),
      editMenu(ctx, [SEP, item('Search', '⌘L'), item('Filter', '⌘F')]),
      viewMenu(ctx, [item('Zoom In', '⌘+'), item('Zoom Out', '⌘−'), item('Reset Zoom', '⌘0'), SEP, item('Friend Activity')]),
      menu('playback', 'Playback', [
        item('Play/Pause', 'Space', () => nowPlayingControls.toggle?.()),
        SEP,
        item('Next', '⌘→', () => nowPlayingControls.next?.()),
        item('Previous', '⌘←', () => nowPlayingControls.previous?.()),
        item('Seek Forward', '⇧⌘→'),
        item('Seek Backward', '⇧⌘←'),
        SEP,
        item('Shuffle', '⌘S'),
        item('Repeat', '⌘R'),
        SEP,
        item('Volume Up', '⌘↑', volume(10)),
        item('Volume Down', '⌘↓', volume(-10)),
      ]),
    ];
  },

  security: (ctx, close) => [
    menu('file', 'File', [
      item('New Audit…', '⌘N'),
      item('Open Report…', '⌘O'),
      SEP,
      item('Close Window', '⌘W', close),
      SEP,
      item('Export Findings…', '⇧⌘E'),
      item('Print…', '⌘P'),
    ]),
    editMenu(ctx, [SEP, item('Find…', '⌘F')]),
    viewMenu(ctx, [item('Findings by Severity', '⌘1'), item('Findings by Contract', '⌘2')]),
    menu('audit', 'Audit', [
      item('Run ChainSec Scan', '⌘R'),
      item('Stop Scan', '⌘.'),
      SEP,
      item('Show Config in Code', undefined, open('vscode', 'chainsec')),
      item('Show Audits in Finder', undefined, open('finder', 'audits')),
      item('Show ChainSec Project', undefined, open('finder', 'project:chainsec')),
    ]),
  ],
};

/** Menus are named for the app; Trash is a Finder window. */
export function menuAppId(activeId: AppId | null): Exclude<AppId, 'trash'> {
  return !activeId || activeId === 'trash' ? 'finder' : activeId;
}

/** Everything to the right of the Apple menu, for the frontmost app. */
export function buildAppMenus(ctx: MenuContext): BarMenu[] {
  const appId = menuAppId(ctx.activeId);
  const close: Action = ctx.activeId ? () => os.closeWindow(ctx.activeId as AppId) : null;
  return [applicationMenu(appId, ctx), ...builders[appId](ctx, close), windowMenu(ctx), helpMenu(appId)];
}
