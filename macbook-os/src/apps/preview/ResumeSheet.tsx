import '../../styles/apps/resume.css';
import React from 'react';
import { audits, experience, profile, projects, stack } from '../../data/portfolio';

/** US Letter at 96 dpi: the page's natural size at 100% zoom. */
export const PAGE_WIDTH = 816;
export const PAGE_HEIGHT = 1056;

/**
 * The resume page itself. It always lays out at Letter size; Preview, the
 * thumbnail sidebar, Finder and Quick Look all scale this same page.
 */
export const ResumeSheet = React.forwardRef<HTMLElement>((_, ref) => (
  <article ref={ref} className="rs-sheet">
    <header className="rs-header">
      <div>
        <h1>{profile.name}</h1>
        <p className="rs-role">{profile.role} · Smart Contract Security Researcher</p>
      </div>
      <div className="rs-contact">
        <span>{profile.links.email}</span>
        <span>usmananwar.me</span>
        <span>github.com/usmananwar11</span>
        <span>{profile.location}</span>
      </div>
    </header>

    <section className="rs-section">
      <h2>Summary</h2>
      <p>
        {profile.bioLead} {profile.bioParagraphs[0]} {profile.bioParagraphs[1]}
      </p>
    </section>

    <section className="rs-section">
      <h2>Experience</h2>
      {experience.map((role) => (
        <div key={role.company} className="rs-item">
          <div className="rs-item-head">
            <strong>
              {role.role} — {role.company}
            </strong>
            <span>{role.period}</span>
          </div>
          <ul>
            {role.focus.map((f) => (
              <li key={f}>{f}</li>
            ))}
          </ul>
          <p className="rs-meta">
            <strong>Programs:</strong> {role.programs.map((p) => `${p.name} (${p.ecosystem})`).join(' · ')}
          </p>
        </div>
      ))}
    </section>

    <section className="rs-section">
      <h2>Security Audits &amp; Selected Projects</h2>
      {audits.map((a) => (
        <div key={a.target} className="rs-item">
          <div className="rs-item-head">
            <strong>
              {a.target} Security Audit ({a.engagement})
            </strong>
            <span>{a.period}</span>
          </div>
          <p>
            Consolidated {a.severity.high} High, {a.severity.medium} Medium, and {a.severity.low} Low unique findings
            covering {a.scope.toLowerCase()}
          </p>
        </div>
      ))}
      <div className="rs-proj-list">
        {projects.map((p) => (
          <div key={p.id} className="rs-proj-line">
            <strong>{p.name}</strong> ({p.context}): {p.description}
          </div>
        ))}
      </div>
    </section>

    <section className="rs-section">
      <h2>Technical Stack &amp; Education</h2>
      <div className="rs-skills">
        {stack.map((group) => (
          <div key={group.label}>
            <strong>{group.label}:</strong> {group.items.map((i) => i.name).join(', ')}
          </div>
        ))}
        <div>
          <strong>Education:</strong> {profile.education}
        </div>
      </div>
    </section>
  </article>
));
ResumeSheet.displayName = 'ResumeSheet';

/** A live miniature of the page, `width` px wide. Purely a picture: inert and hidden from assistive tech. */
export const ResumeThumb: React.FC<{ width: number; className?: string }> = ({ width, className }) => (
  <div
    className={`rs-thumb ${className ?? ''}`}
    style={{ width, height: (width * PAGE_HEIGHT) / PAGE_WIDTH }}
    aria-hidden="true"
    inert
  >
    <div style={{ transform: `scale(${width / PAGE_WIDTH})` }}>
      <ResumeSheet />
    </div>
  </div>
);
