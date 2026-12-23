import { profile } from '../../data/portfolio';
import { APPS } from '../../os/apps';
import { formatDate, formatSize, FsNode, isFolder, itemCount, OpenAction, pathTo, TagId } from './fs';

export interface InfoRow {
  label: string;
  value: string;
  /** Renders the value as a link. */
  href?: string;
}

export type Section =
  | { type: 'text'; title: string; text: string }
  | { type: 'list'; title: string; items: string[] }
  | { type: 'tokens'; title: string; tokens: string[] }
  | { type: 'rows'; title: string; rows: InfoRow[] }
  | { type: 'severity'; title: string; high: number; medium: number; low: number };

export interface NodeAction {
  label: string;
  open: OpenAction;
}

/** Everything the preview pane, Quick Look and Get Info say about an item. */
export interface Description {
  /** The headline: usually the file name, sometimes a friendlier title. */
  title: string;
  /** One line under the title. */
  tagline?: string;
  /** "PDF Document · 1.4 MB" */
  summary: string;
  info: InfoRow[];
  sections: Section[];
  tags: TagId[];
  actions: NodeAction[];
  /** The app a double-click opens, for the "Open with …" button. */
  openWith?: string;
}

export function wherePath(node: FsNode): string {
  const chain = pathTo(node);
  return chain
    .slice(0, -1)
    .map((n) => n.name)
    .join('\u00a0▸ ');
}

function baseInfo(node: FsNode): InfoRow[] {
  const rows: InfoRow[] = [];
  const where = wherePath(node);
  if (where) rows.push({ label: 'Where', value: where });
  rows.push({ label: 'Modified', value: formatDate(node.modified) });
  return rows;
}

export function openLabel(open: OpenAction | undefined): string | undefined {
  if (!open) return undefined;
  if ('href' in open) return 'Browser';
  return APPS[open.app].name;
}

export function describe(node: FsNode): Description {
  const summary = isFolder(node)
    ? `${node.kind} · ${itemCount(node.children.length)}`
    : `${node.kind} · ${formatSize(node.size)}`;

  const d: Description = {
    title: node.name,
    summary,
    info: [],
    sections: [],
    tags: node.tags,
    actions: [],
    openWith: openLabel(node.open),
  };
  const detail = node.detail;

  switch (detail?.type) {
    case 'project': {
      const p = detail.project;
      d.tagline = p.tagline;
      d.info = [
        { label: 'Context', value: p.context },
        { label: 'Status', value: p.status },
        { label: 'Chains', value: p.chains.join(', ') },
        ...baseInfo(node),
      ];
      d.sections = [
        { type: 'text', title: 'About', text: p.description },
        { type: 'list', title: 'Key Highlights', items: p.highlights },
        { type: 'tokens', title: 'Topics', tokens: p.tags },
      ];
      if (p.href) d.actions.push({ label: 'Open on GitHub', open: { href: p.href } });
      if (p.id === 'paymate') d.actions.push({ label: 'View PayMate Audit', open: { app: 'security' } });
      break;
    }
    case 'readme': {
      const p = detail.project;
      d.title = p.name;
      d.tagline = p.tagline;
      d.info = [{ label: 'Status', value: p.status }, ...baseInfo(node)];
      d.sections = [
        { type: 'text', title: 'About', text: p.description },
        { type: 'list', title: 'Key Highlights', items: p.highlights },
      ];
      break;
    }
    case 'role': {
      const r = detail.role;
      d.title = r.role;
      d.tagline = r.company;
      d.info = [
        { label: 'Period', value: r.period },
        { label: 'Location', value: r.location },
        { label: 'Chains', value: r.chains.join(', ') },
        ...baseInfo(node),
      ];
      d.sections = [
        { type: 'text', title: 'About', text: r.summary },
        { type: 'list', title: 'Focus', items: r.focus },
        { type: 'tokens', title: 'Stack', tokens: r.stack },
        {
          type: 'list',
          title: 'Ecosystem Programs & Accelerators',
          items: r.programs.map((p) => `${p.name} · ${p.ecosystem}`),
        },
      ];
      d.actions.push({ label: 'Open in Notes', open: { app: 'notes', payload: 'experience' } });
      break;
    }
    case 'program': {
      d.tagline = `${detail.program.ecosystem} ecosystem`;
      d.info = [
        { label: 'Ecosystem', value: detail.program.ecosystem },
        { label: 'With', value: detail.role.company },
        { label: 'Role', value: detail.role.role },
        ...baseInfo(node),
      ];
      break;
    }
    case 'audit': {
      const a = detail.audit;
      const total = a.severity.high + a.severity.medium + a.severity.low;
      d.title = `${a.target} — ${a.subtitle}`;
      d.tagline = a.engagement;
      d.info = [
        { label: 'Period', value: a.period },
        { label: 'Findings', value: `${total} unique` },
        ...baseInfo(node),
      ];
      d.sections = [
        { type: 'severity', title: 'Severity', ...a.severity },
        { type: 'text', title: 'Scope', text: a.scope },
        { type: 'list', title: 'Method', items: a.method },
        { type: 'text', title: 'Note', text: a.note },
      ];
      d.actions.push({ label: 'Open Full Report in ChainSec', open: { app: 'security' } });
      break;
    }
    case 'stack-group': {
      const g = detail.group;
      const tier = (t: string) => g.items.filter((i) => i.tier === t).map((i) => i.name);
      d.tagline = g.note;
      d.info = baseInfo(node);
      d.sections = (
        [
          ['Core', tier('core')],
          ['Working', tier('working')],
          ['Growing', tier('growing')],
        ] as const
      )
        .filter(([, names]) => names.length)
        .map(([title, tokens]) => ({ type: 'tokens' as const, title, tokens: [...tokens] }));
      break;
    }
    case 'stack-item': {
      d.tagline = `${detail.group.label} · ${detail.group.note}`;
      d.info = [
        { label: 'Group', value: detail.group.label },
        { label: 'Level', value: detail.item.tier === 'core' ? 'Core' : detail.item.tier === 'working' ? 'Working' : 'Growing' },
        ...baseInfo(node),
      ];
      d.actions.push({ label: 'Open in VS Code', open: { app: 'vscode', payload: 'stack' } });
      break;
    }
    case 'profile':
    case 'contact': {
      d.title = detail.type === 'contact' || node.id === 'about' ? profile.name : node.name;
      d.tagline = detail.type === 'contact' ? profile.role : profile.headline;
      d.info = [
        { label: 'Name', value: profile.name },
        { label: 'Handle', value: profile.handle },
        { label: 'Role', value: profile.role },
        { label: 'Company', value: profile.company },
        { label: 'Location', value: profile.location },
        { label: 'Education', value: profile.education },
      ];
      const links: InfoRow[] = [
        { label: 'Email', value: profile.links.email, href: `mailto:${profile.links.email}` },
        { label: 'Website', value: 'usmananwar.me', href: profile.url },
        { label: 'GitHub', value: 'usmananwar11', href: profile.links.github },
        { label: 'LinkedIn', value: 'musman-anwar', href: profile.links.linkedin },
        { label: 'X', value: '@Usman_Anwar9957', href: profile.links.x },
        { label: 'Telegram', value: '@usmananwar9957', href: profile.links.telegram },
      ];
      if (detail.type === 'contact') {
        d.sections = [{ type: 'rows', title: 'Contact & Links', rows: links }];
        d.actions.push({ label: 'Write in Mail', open: { app: 'mail' } });
      } else {
        d.sections = [
          { type: 'text', title: 'About', text: `${profile.bioLead} ${profile.bioParagraphs[0]}` },
          { type: 'tokens', title: 'Interests', tokens: profile.interests },
          { type: 'rows', title: 'Contact & Links', rows: links },
        ];
        if (node.id === 'about') d.actions.push({ label: 'Open in Notes', open: { app: 'notes', payload: 'about' } });
      }
      break;
    }
    case 'resume': {
      d.tagline = `${profile.name} · ${profile.role}`;
      d.info = [{ label: 'Pages', value: '1' }, { label: 'Page size', value: '8.5 × 11 in' }, ...baseInfo(node)];
      d.actions.push({ label: 'Open in Preview', open: { app: 'resume' } });
      break;
    }
    case 'workspace': {
      d.tagline = '5 ecosystems: EVM, Starknet, Stellar, XRPL, Solana';
      d.info = [{ label: 'Folders', value: 'contracts, cairo, services, web' }, ...baseInfo(node)];
      d.actions.push({ label: 'Open in VS Code', open: { app: 'vscode' } });
      break;
    }
    case 'app': {
      const app = APPS[detail.app];
      // An application opens itself: the button just says "Open".
      if (node.icon.type === 'app' && !node.icon.alias) d.openWith = undefined;
      d.tagline = app.blurb;
      d.info = [{ label: 'Version', value: '15.2' }, ...baseInfo(node)];
      d.actions.push({ label: `Open ${app.name}`, open: { app: detail.app } });
      break;
    }
    case 'link': {
      d.info = [{ label: 'URL', value: detail.href.replace(/^https?:\/\//, ''), href: detail.href }, ...baseInfo(node)];
      d.actions.push({ label: 'Open in Browser', open: { href: detail.href } });
      break;
    }
    default:
      d.info = baseInfo(node);
  }
  return d;
}
