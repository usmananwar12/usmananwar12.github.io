import React from 'react';
import { profile } from '../../data/portfolio';
import { ResumeThumb } from '../preview/ResumeSheet';
import { InfoRow, Section } from './describe';
import { FsNode, TagId, TAGS } from './fs';
import { ItemIcon, TagDot } from './icons';

/** Label on the left, value on the right, a hairline between rows: Finder's "Information". */
export const InfoRows: React.FC<{ rows: InfoRow[] }> = ({ rows }) => (
  <dl className="fd-info">
    {rows.map((row) => (
      <div key={row.label} className="fd-info-row">
        <dt>{row.label}</dt>
        <dd>
          {row.href ? (
            <a href={row.href} target="_blank" rel="noopener noreferrer">
              {row.value}
            </a>
          ) : (
            row.value
          )}
        </dd>
      </div>
    ))}
  </dl>
);

/** Audit findings as one proportional bar with a legend, like a storage bar. */
const Severity: React.FC<{ high: number; medium: number; low: number }> = ({ high, medium, low }) => {
  const parts = [
    { label: 'High', count: high, color: 'var(--sys-red)' },
    { label: 'Medium', count: medium, color: 'var(--sys-orange)' },
    { label: 'Low', count: low, color: 'var(--sys-blue)' },
  ];
  return (
    <div className="fd-severity">
      <div className="fd-severity-bar" role="img" aria-label={parts.map((p) => `${p.count} ${p.label}`).join(', ')}>
        {parts.map((p) => (
          <span key={p.label} style={{ flexGrow: p.count, background: p.color }} />
        ))}
      </div>
      <div className="fd-severity-legend">
        {parts.map((p) => (
          <span key={p.label}>
            <i style={{ background: p.color }} />
            {p.count} {p.label}
          </span>
        ))}
      </div>
    </div>
  );
};

export const Sections: React.FC<{ sections: Section[] }> = ({ sections }) => (
  <>
    {sections.map((section) => (
      <section key={section.title} className="fd-section">
        <h4>{section.title}</h4>
        {section.type === 'text' ? <p>{section.text}</p> : null}
        {section.type === 'list' ? (
          <ul>
            {section.items.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        ) : null}
        {section.type === 'tokens' ? (
          <div className="fd-tokens">
            {section.tokens.map((token) => (
              <span key={token} className="fd-token">
                {token}
              </span>
            ))}
          </div>
        ) : null}
        {section.type === 'rows' ? <InfoRows rows={section.rows} /> : null}
        {section.type === 'severity' ? <Severity high={section.high} medium={section.medium} low={section.low} /> : null}
      </section>
    ))}
  </>
);

/** Finder tags: a colour dot and a name. */
export const TagList: React.FC<{ tags: TagId[] }> = ({ tags }) => (
  <div className="fd-tokens">
    {tags.map((tag) => (
      <span key={tag} className="fd-token has-dot">
        <TagDot tag={tag} />
        {TAGS[tag].label}
      </span>
    ))}
  </div>
);

/** The big picture of an item: the real page for the resume, a portrait for the contact card, else its icon. */
export const Hero: React.FC<{ node: FsNode; size: number }> = ({ node, size }) => {
  if (node.detail?.type === 'resume') return <ResumeThumb width={Math.round(size * 0.82)} className="fd-hero-page" />;
  if (node.detail?.type === 'contact') {
    return <img className="fd-hero-portrait" src={profile.avatar} alt="" width={size * 0.8} height={size * 0.8} draggable={false} />;
  }
  return <ItemIcon node={node} size={size} />;
};
