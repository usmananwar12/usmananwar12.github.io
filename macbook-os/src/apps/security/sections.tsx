import React from 'react';
import { ArrowUpRight, Check, ChevronRight } from 'lucide-react';
import { focusAreas, platforms, profile } from '../../data/portfolio';
import { SeverityLabel } from './controls';
import { SEVERITIES, SectionId, TOTAL_FINDINGS, chainSupport, paymate, pipelineSteps } from './data';

export const CHAINSEC_URL = `${profile.links.github}/ChainSec`;

const PageHeader: React.FC<{ caption: string; title: string; children?: React.ReactNode }> = ({ caption, title, children }) => (
  <header className="cs-page-head">
    <span className="cs-caption">{caption}</span>
    <h1>{title}</h1>
    {children}
  </header>
);

/** A titled block: a label above an inset, hairline-separated group, as in System Settings. */
const Group: React.FC<{ title: string; aside?: React.ReactNode; children: React.ReactNode; plain?: boolean }> = ({
  title,
  aside,
  children,
  plain,
}) => (
  <section className="cs-group">
    <div className="cs-group-head">
      <h2>{title}</h2>
      {aside}
    </div>
    {plain ? children : <div className="cs-box">{children}</div>}
  </section>
);

// ── Overview ───────────────────────────────────────────────────────────────

export const OverviewView: React.FC<{ onOpen: (section: SectionId) => void }> = ({ onOpen }) => {
  const max = Math.max(...SEVERITIES.map((s) => paymate.severity[s.id]));
  return (
    <div className="cs-page">
      <PageHeader caption="Smart Contract Security Research" title="Adversarial Protocol Reviews & ChainSec">
        <p>Breaking lending pools, prefunding protocols, and RWA treasuries before mainnet deployment.</p>
      </PageHeader>

      <Group
        title={`${paymate.target} — ${paymate.subtitle}`}
        aside={
          <span className="cs-group-meta">
            {paymate.engagement} · {paymate.period}
          </span>
        }
      >
        <div className="cs-stats">
          <button type="button" className="cs-stat" onClick={() => onOpen('findings')}>
            <strong>{TOTAL_FINDINGS}</strong>
            <span>
              Unique findings
              <ChevronRight size={12} strokeWidth={2.4} />
            </span>
          </button>
          {SEVERITIES.map((s) => (
            <div key={s.id} className="cs-stat">
              <strong>{paymate.severity[s.id]}</strong>
              <SeverityLabel severity={s.id} />
            </div>
          ))}
        </div>
      </Group>

      <Group title="Severity breakdown">
        <div className="cs-chart" role="img" aria-label={SEVERITIES.map((s) => `${s.label}: ${paymate.severity[s.id]}`).join(', ')}>
          {SEVERITIES.map((s, i) => {
            const value = paymate.severity[s.id];
            return (
              <div key={s.id} className="cs-chart-row">
                <span className="cs-chart-label">{s.label}</span>
                <div className="cs-chart-track">
                  <div
                    className={`cs-chart-bar is-${s.id}`}
                    style={{ width: `${(value / max) * 100}%`, animationDelay: `${i * 70}ms` }}
                  />
                </div>
                <span className="cs-chart-value">
                  {value}
                  <small>{Math.round((value / TOTAL_FINDINGS) * 100)}%</small>
                </span>
              </div>
            );
          })}
        </div>
      </Group>

      <Group title="Scope">
        <p className="cs-prose">{paymate.scope}</p>
      </Group>

      <Group title="Method">
        <ul className="cs-list">
          {paymate.method.map((m) => (
            <li key={m}>
              <Check size={14} strokeWidth={2.4} className="cs-list-check" />
              <span>{m}</span>
            </li>
          ))}
        </ul>
      </Group>

      <p className="cs-footnote">{paymate.note}</p>
    </div>
  );
};

// ── Pipeline ───────────────────────────────────────────────────────────────

export const PipelineView: React.FC = () => (
  <div className="cs-page">
    <PageHeader caption="Open-Source Tooling · Claude Code Plugin" title="ChainSec Multi-Chain Audit Pipeline">
      <a className="cs-push" href={CHAINSEC_URL} target="_blank" rel="noopener noreferrer">
        ChainSec on GitHub
        <ArrowUpRight size={13} strokeWidth={2.2} />
      </a>
    </PageHeader>

    <Group title="Stages" plain>
      <ol className="cs-stepper">
        {pipelineSteps.map((s) => (
          <li key={s.step} className="cs-step">
            <span className="cs-step-node" aria-hidden="true">
              {Number(s.step)}
            </span>
            <div className="cs-step-text">
              <strong>{s.title}</strong>
              <p>{s.desc}</p>
            </div>
          </li>
        ))}
      </ol>
    </Group>

    <Group title="Chain support">
      <ul className="cs-list">
        {chainSupport.map((c) => (
          <li key={c.chain}>
            <span>{c.chain}</span>
            <span className="cs-list-value">{c.status}</span>
          </li>
        ))}
      </ul>
    </Group>
  </div>
);

// ── Focus areas ────────────────────────────────────────────────────────────

export const FocusView: React.FC = () => (
  <div className="cs-page">
    <PageHeader caption="Research" title="Security Focus Areas" />
    <Group title={`${focusAreas.length} areas`}>
      <ul className="cs-list is-detailed">
        {focusAreas.map((f) => (
          <li key={f.title}>
            <strong>{f.title}</strong>
            <span>{f.detail}</span>
          </li>
        ))}
      </ul>
    </Group>
  </div>
);

// ── Platforms ──────────────────────────────────────────────────────────────

export const PlatformsView: React.FC = () => (
  <div className="cs-page">
    <PageHeader caption="Research" title="Target Audit Platforms">
      <p>Actively working toward competitive smart contract security reviews across leading Web3 audit arenas:</p>
    </PageHeader>
    <Group title={`${platforms.length} platforms`}>
      <ul className="cs-list">
        {platforms.map((p) => (
          <li key={p}>
            <span>{p}</span>
            <span className="cs-list-value">Competitive audits</span>
          </li>
        ))}
      </ul>
    </Group>
  </div>
);
