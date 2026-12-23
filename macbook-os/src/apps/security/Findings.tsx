import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, ChevronUp, Lock } from 'lucide-react';
import { Menu, MenuEntry } from '../../components/ui/Menu';
import { Segmented, SeverityLabel } from './controls';
import { FINDINGS, Finding, SEVERITIES, Severity, TOTAL_FINDINGS, paymate, severityMeta } from './data';

type Filter = 'all' | Severity;
type SortKey = 'id' | 'severity';

interface FindingsProps {
  query: string;
}

const FILTERS: { id: Filter; label: string }[] = [
  { id: 'all', label: `All ${TOTAL_FINDINGS}` },
  ...SEVERITIES.map((s) => ({ id: s.id as Filter, label: `${s.label} ${paymate.severity[s.id]}` })),
];

const bySeverity = (a: Finding, b: Finding) =>
  severityMeta(b.severity).rank - severityMeta(a.severity).rank || a.number - b.number;

/** The findings list with its inspector, in the manner of Xcode's issue navigator. */
export const FindingsView: React.FC<FindingsProps> = ({ query }) => {
  const [filter, setFilter] = useState<Filter>('all');
  const [sort, setSort] = useState<{ key: SortKey; ascending: boolean }>({ key: 'severity', ascending: false });
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [menu, setMenu] = useState<{ x: number; y: number; items: MenuEntry[] } | null>(null);
  const bodyRef = useRef<HTMLDivElement>(null);

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = FINDINGS.filter(
      (f) =>
        (filter === 'all' || f.severity === filter) &&
        (!q || `${f.id} ${severityMeta(f.severity).label} ${f.status}`.toLowerCase().includes(q)),
    );
    list.sort(sort.key === 'severity' ? bySeverity : (a, b) => a.id.localeCompare(b.id));
    if (sort.key === 'severity' ? sort.ascending : !sort.ascending) list.reverse();
    return list;
  }, [filter, query, sort]);

  const selected = rows.find((f) => f.id === selectedId) ?? null;

  // Keep the selected row in view when the keyboard moves it.
  useEffect(() => {
    bodyRef.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' });
  }, [selectedId]);

  const toggleSort = (key: SortKey) =>
    setSort((s) => (s.key === key ? { key, ascending: !s.ascending } : { key, ascending: key === 'id' }));

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    e.preventDefault();
    if (rows.length === 0) return;
    const at = rows.findIndex((f) => f.id === selectedId);
    const next = at === -1 ? 0 : Math.max(0, Math.min(rows.length - 1, at + (e.key === 'ArrowDown' ? 1 : -1)));
    setSelectedId(rows[next].id);
  };

  const sortGlyph = (key: SortKey) =>
    sort.key !== key ? null : sort.ascending ? <ChevronUp size={12} strokeWidth={2.4} /> : <ChevronDown size={12} strokeWidth={2.4} />;

  const ariaSort = (key: SortKey) => (sort.key !== key ? 'none' : sort.ascending ? 'ascending' : 'descending');

  return (
    <div className="cs-findings">
      <div className="cs-scope">
        <Segmented label="Severity" options={FILTERS} value={filter} onChange={setFilter} />
        <span className="cs-scope-count">
          {rows.length === TOTAL_FINDINGS ? `${TOTAL_FINDINGS} findings` : `${rows.length} of ${TOTAL_FINDINGS} findings`}
        </span>
      </div>

      <div className="cs-split">
        <div className="cs-table" role="grid" aria-label="Findings" aria-rowcount={rows.length + 1} tabIndex={0} onKeyDown={onKeyDown}>
          <div className="cs-thead" role="row">
            <button type="button" role="columnheader" aria-sort={ariaSort('id')} className="cs-th" onClick={() => toggleSort('id')}>
              <span>ID</span>
              {sortGlyph('id')}
            </button>
            <button
              type="button"
              role="columnheader"
              aria-sort={ariaSort('severity')}
              className="cs-th"
              onClick={() => toggleSort('severity')}
            >
              <span>Severity</span>
              {sortGlyph('severity')}
            </button>
            <span role="columnheader" className="cs-th">
              Status
            </span>
            <span role="columnheader" className="cs-th cs-col-optional">
              Disclosure
            </span>
          </div>

          <div ref={bodyRef} className="cs-tbody" onClick={(e) => e.target === e.currentTarget && setSelectedId(null)}>
            {rows.length === 0 ? (
              <div className="cs-none">
                <strong>No Results</strong>
                <span>{query.trim() ? `No findings match “${query.trim()}”.` : 'No findings at this severity.'}</span>
              </div>
            ) : (
              rows.map((finding) => (
                <div
                  key={finding.id}
                  role="row"
                  aria-selected={finding.id === selectedId}
                  className={`cs-tr ${finding.id === selectedId ? 'is-selected' : ''}`}
                  onPointerDown={() => setSelectedId(finding.id)}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    setSelectedId(finding.id);
                    setMenu({
                      x: e.clientX,
                      y: e.clientY,
                      items: [
                        { label: 'Copy Finding ID', shortcut: '⌘C', onSelect: () => void navigator.clipboard?.writeText(finding.id).catch(() => undefined) },
                        { type: 'separator' },
                        { label: `Show Only ${severityMeta(finding.severity).label}`, onSelect: () => setFilter(finding.severity) },
                        { label: 'Show All Findings', disabled: filter === 'all', onSelect: () => setFilter('all') },
                      ],
                    });
                  }}
                >
                  <span role="gridcell" className="cs-td cs-id">
                    {finding.id}
                  </span>
                  <span role="gridcell" className="cs-td">
                    <SeverityLabel severity={finding.severity} />
                  </span>
                  <span role="gridcell" className="cs-td cs-status">
                    <Check size={13} strokeWidth={2.4} />
                    {finding.status}
                  </span>
                  <span role="gridcell" className="cs-td cs-col-optional cs-private">
                    <Lock size={12} strokeWidth={2} />
                    Private
                  </span>
                </div>
              ))
            )}
          </div>
        </div>

        <aside className="cs-inspector" aria-label="Finding details">
          {selected ? (
            <div key={selected.id} className="cs-inspector-body">
              <header>
                <h3>{selected.id}</h3>
                <SeverityLabel severity={selected.severity}>
                  {severityMeta(selected.severity).label} severity · {selected.number} of {paymate.severity[selected.severity]}
                </SeverityLabel>
              </header>

              <dl className="cs-facts">
                <dt>Audit</dt>
                <dd>
                  {paymate.target} — {paymate.subtitle}
                </dd>
                <dt>Engagement</dt>
                <dd>{paymate.engagement}</dd>
                <dt>Period</dt>
                <dd>{paymate.period}</dd>
                <dt>Status</dt>
                <dd>{selected.status}</dd>
              </dl>

              <section>
                <h4>Severity scale</h4>
                <p>{severityMeta(selected.severity).scale}</p>
              </section>

              <section>
                <h4>Review methods</h4>
                <ul>
                  {paymate.method.map((m) => (
                    <li key={m}>{m}</li>
                  ))}
                </ul>
              </section>

              <p className="cs-inspector-note">
                <Lock size={12} strokeWidth={2} />
                <span>This was a private engagement, so the write-up stays with the client. {paymate.note}</span>
              </p>
            </div>
          ) : (
            <div className="cs-none">
              <strong>No Selection</strong>
              <span>Select a finding to see its details.</span>
            </div>
          )}
        </aside>
      </div>

      {menu ? <Menu x={menu.x} y={menu.y} items={menu.items} onClose={() => setMenu(null)} /> : null}
    </div>
  );
};
