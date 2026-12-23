/** The web pages Safari can render itself: the Start Page, the GitHub views, the chain overview and Reader articles. */
import React, { useState } from 'react';
import { ArrowUpRight, BookOpen, Compass, Shield } from 'lucide-react';
import { Menu, MenuEntry } from '../../components/ui/Menu';
import { chainEcosystems, profile, projects } from '../../data/portfolio';
import { Destination, destinationUrl, FAVORITES, hostOf, PageId, pageInfo, READING_LIST } from './sites';
import { SiteIcon } from './SiteIcon';

export type Navigate = (page: PageId, options?: { newTab?: boolean }) => void;

interface PageProps {
  onNavigate: Navigate;
}

/** A page's scroll view. Content passes under the toolbar, so the top padding clears it. */
const Doc: React.FC<{ className?: string; children: React.ReactNode }> = ({ className = '', children }) => (
  <div className="saf-scroll">
    <div className={`saf-doc ${className}`} data-saf-flip>
      {children}
    </div>
  </div>
);

const External: React.FC<{ href: string; className?: string; children: React.ReactNode }> = ({ href, className, children }) => (
  <a href={href} target="_blank" rel="noopener noreferrer" className={className}>
    {children}
  </a>
);

// ── Start Page ──────────────────────────────────────────────────────────────

interface DestinationItemProps extends PageProps {
  destination: Destination;
  className: string;
  onMenu?: (e: React.MouseEvent, destination: Destination) => void;
  /** Marks the bookmark for the page the tab is showing. */
  current?: boolean;
  children: React.ReactNode;
}

/** A bookmark is a link out of Safari or a button that navigates the tab; both look the same. */
export const DestinationItem: React.FC<DestinationItemProps> = ({
  destination,
  className,
  onNavigate,
  onMenu,
  current,
  children,
}) => {
  const { page, href } = destination;
  const handleMenu = onMenu ? (e: React.MouseEvent) => onMenu(e, destination) : undefined;
  if (page) {
    return (
      <button
        type="button"
        className={className}
        onClick={(e) => onNavigate(page, { newTab: e.metaKey || e.ctrlKey })}
        onAuxClick={(e) => {
          if (e.button === 1) onNavigate(page, { newTab: true });
        }}
        onContextMenu={handleMenu}
        aria-current={current ? 'page' : undefined}
      >
        {children}
      </button>
    );
  }
  return (
    <a
      className={className}
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      draggable={false}
      onContextMenu={handleMenu}
    >
      {children}
    </a>
  );
};

export const StartPage: React.FC<PageProps> = ({ onNavigate }) => {
  const [menu, setMenu] = useState<{ x: number; y: number; destination: Destination } | null>(null);

  const openMenu = (e: React.MouseEvent, destination: Destination) => {
    e.preventDefault();
    setMenu({ x: e.clientX, y: e.clientY, destination });
  };

  const menuItems = (d: Destination): MenuEntry[] => {
    const url = destinationUrl(d);
    const { page } = d;
    return [
      page
        ? { label: 'Open', onSelect: () => onNavigate(page) }
        : { label: 'Open in Browser', onSelect: () => window.open(url, '_blank', 'noopener,noreferrer') },
      ...(page ? [{ label: 'Open in New Tab', onSelect: () => onNavigate(page, { newTab: true }) }] : []),
      { type: 'separator' },
      { label: 'Copy Link', onSelect: () => void navigator.clipboard?.writeText(url).catch(() => undefined) },
    ];
  };

  return (
    <Doc className="saf-start">
      <section className="saf-start-section">
        <h2>Favorites</h2>
        <div className="saf-fav-grid">
          {FAVORITES.map((d) => (
            <DestinationItem key={d.id} destination={d} className="saf-fav" onNavigate={onNavigate} onMenu={openMenu}>
              <span className="saf-fav-tile">
                <SiteIcon icon={d.icon} size={60} />
              </span>
              <span className="saf-fav-label">{d.label}</span>
            </DestinationItem>
          ))}
        </div>
      </section>

      <section className="saf-start-section">
        <h2>Privacy Report</h2>
        <div className="saf-privacy">
          <Shield size={20} strokeWidth={1.8} aria-hidden="true" />
          <strong>0</strong>
          <p>
            In the last seven days, Safari has prevented 0 trackers from profiling you. This site doesn’t run any.
          </p>
        </div>
      </section>

      <section className="saf-start-section">
        <h2>Reading List</h2>
        <div className="saf-reading-grid">
          {READING_LIST.map((d) => (
            <DestinationItem key={d.id} destination={d} className="saf-reading" onNavigate={onNavigate} onMenu={openMenu}>
              <SiteIcon icon={d.icon} size={44} />
              <span className="saf-reading-text">
                <strong>{d.label}</strong>
                <span className="saf-reading-summary">{d.summary}</span>
                <span className="saf-reading-host">{d.detail}</span>
              </span>
            </DestinationItem>
          ))}
        </div>
      </section>

      {menu ? (
        <Menu items={menuItems(menu.destination)} x={menu.x} y={menu.y} onClose={() => setMenu(null)} label={menu.destination.label} />
      ) : null}
    </Doc>
  );
};

// ── github.com/usmananwar11/ChainSec ────────────────────────────────────────

export const ChainSecPage: React.FC<PageProps> = ({ onNavigate }) => (
  <Doc className="saf-web">
    <header className="saf-web-head">
      <div className="saf-web-head-text">
        <div className="saf-repo-path">
          <button type="button" className="saf-link" onClick={() => onNavigate('github')}>
            usmananwar11
          </button>
          <span aria-hidden="true">/</span>
          <strong>ChainSec</strong>
        </div>
        <p>Smart contract audit pipeline for AI coding agents (Claude Code).</p>
      </div>
      <External href={`${profile.links.github}/ChainSec`} className="saf-button is-default">
        View on GitHub
        <ArrowUpRight size={13} strokeWidth={2.2} aria-hidden="true" />
      </External>
    </header>

    <article className="saf-readme">
      <div className="saf-readme-bar">
        <BookOpen size={14} strokeWidth={1.8} aria-hidden="true" />
        README.md
      </div>
      <div className="saf-readme-body saf-prose">
        <h1>ChainSec</h1>
        <p>
          ChainSec is an open-source, multi-chain smart contract audit pipeline packaged for AI coding agents. It combines
          compiler-based fact extraction, automated risk scoring, parallel vulnerability detection lenses, and gated
          verification of every candidate finding.
        </p>
        <ul>
          <li>
            <strong>Solidity / EVM</strong>: Production ready — used on the PayMate pre-production review.
          </li>
          <li>
            <strong>Starknet / Cairo</strong>: In active preview.
          </li>
          <li>
            <strong>Stellar / Soroban</strong>: Planned roadmap support.
          </li>
          <li>
            <strong>Benchmarks</strong>: Built-in evaluation harness against official Code4rena audit reports.
          </li>
        </ul>
      </div>
    </article>
  </Doc>
);

// ── github.com/usmananwar11 ─────────────────────────────────────────────────

const ACCOUNTS = [
  {
    handle: 'usmananwar11',
    kind: 'Primary account',
    href: profile.links.github,
    about: 'Open-source Web3 tooling, ChainSec audit pipeline, smart contract repositories.',
    icon: { mark: 'github' } as const,
  },
  {
    handle: 'usmananwar12',
    kind: 'Secondary account',
    href: profile.links.githubAlt,
    about: 'Portfolio infrastructure, experiments, and web deployments.',
    icon: { mark: 'github-light' } as const,
  },
];

export const GitHubPage: React.FC<PageProps> = ({ onNavigate }) => (
  <Doc className="saf-web">
    <header className="saf-web-head">
      <img className="saf-avatar" src={profile.avatar} alt="" width={64} height={64} draggable={false} />
      <div className="saf-web-head-text">
        <h1>{profile.name}</h1>
        <p>Primary &amp; secondary GitHub accounts for Usman Anwar.</p>
      </div>
      <External href={profile.links.github} className="saf-button is-default">
        Open GitHub
        <ArrowUpRight size={13} strokeWidth={2.2} aria-hidden="true" />
      </External>
    </header>

    <ul className="saf-rows">
      {ACCOUNTS.map((account) => (
        <li key={account.handle}>
          <External href={account.href} className="saf-row">
            <SiteIcon icon={account.icon} size={36} />
            <span className="saf-row-text">
              <strong>github.com/{account.handle}</strong>
              <span>{account.about}</span>
            </span>
            <span className="saf-row-meta">{account.kind}</span>
            <ArrowUpRight size={14} strokeWidth={2} aria-hidden="true" />
          </External>
        </li>
      ))}
    </ul>

    <h2 className="saf-web-h2">Pinned</h2>
    <ul className="saf-rows">
      <li>
        <button type="button" className="saf-row" onClick={() => onNavigate('chainsec')}>
          <SiteIcon icon={{ mark: 'chainsec' }} size={36} />
          <span className="saf-row-text">
            <strong>ChainSec</strong>
            <span>{projects.find((p) => p.id === 'chainsec')?.tagline}</span>
          </span>
          <span className="saf-row-meta">Public</span>
        </button>
      </li>
    </ul>
  </Doc>
);

// ── usmananwar.me/stack ─────────────────────────────────────────────────────

export const EcosystemsPage: React.FC = () => (
  <Doc className="saf-web">
    <header className="saf-web-title">
      <h1>Multi-Chain Ecosystems</h1>
      <p>Chains and execution environments Usman builds production applications across.</p>
    </header>
    <ul className="saf-rows">
      {chainEcosystems.map((eco) => (
        <li key={eco.id}>
          <div className="saf-row is-static">
            <SiteIcon icon={{ mark: 'letter', letter: eco.name[0], color: eco.color }} size={36} />
            <span className="saf-row-text">
              <strong>{eco.name}</strong>
            </span>
            <span className="saf-row-meta">{eco.vm}</span>
          </div>
        </li>
      ))}
    </ul>
  </Doc>
);

// ── usmananwar.me/work/<id>, shown the way Reader would ─────────────────────

export const ProjectPage: React.FC<{ id: string } & PageProps> = ({ id, onNavigate }) => {
  const project = projects.find((p) => p.id === id);
  if (!project) return <NotFoundPage page={`project:${id}`} onNavigate={onNavigate} />;
  return (
    <Doc className="saf-reader">
      <p className="saf-reader-site">{hostOf(profile.url)}</p>
      <h1>{project.name}</h1>
      <p className="saf-reader-lead">{project.tagline}</p>
      <p className="saf-reader-meta">
        {project.context} · {project.status}
      </p>
      <div className="saf-prose">
        <p>{project.description}</p>
        <h2>Highlights</h2>
        <ul>
          {project.highlights.map((h) => (
            <li key={h}>{h}</li>
          ))}
        </ul>
        <h2>Built on</h2>
        <p>
          {project.chains.join(', ')}. {project.tags.join(', ')}.
        </p>
        {project.href ? (
          <p>
            <External href={project.href} className="saf-link">
              {project.href.replace(/^https?:\/\//, '')}
            </External>
          </p>
        ) : null}
      </div>
    </Doc>
  );
};

// ── Pages Safari cannot show ────────────────────────────────────────────────

/** Any address that is not one of the built-in pages: this Safari hands it to the visitor's real browser. */
export const ExternalPage: React.FC<{ url: string }> = ({ url }) => {
  const isSearch = url.startsWith('https://duckduckgo.com/?q=');
  const query = isSearch ? decodeURIComponent(url.split('?q=')[1] ?? '') : '';
  return (
    <Doc className="saf-notice">
      <Compass size={44} strokeWidth={1.2} aria-hidden="true" />
      <h1>{isSearch ? `Search the web for “${query}”` : `Open “${hostOf(url)}” in your browser`}</h1>
      <p>Safari on this Mac shows Usman’s own pages. Everything else opens in a new tab of the browser you are using.</p>
      <External href={url} className="saf-button is-default">
        {isSearch ? 'Search with DuckDuckGo' : 'Open Link'}
      </External>
    </Doc>
  );
};

export const NotFoundPage: React.FC<{ page: PageId } & PageProps> = ({ page, onNavigate }) => (
  <Doc className="saf-notice">
    <Compass size={44} strokeWidth={1.2} aria-hidden="true" />
    <h1>Safari Can’t Find the Page</h1>
    <p>“{pageInfo(page).url}” is not on this Mac.</p>
    <button type="button" className="saf-button" onClick={() => onNavigate('start')}>
      Show Start Page
    </button>
  </Doc>
);
