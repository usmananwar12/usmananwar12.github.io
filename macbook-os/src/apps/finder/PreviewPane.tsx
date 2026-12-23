import React, { useMemo } from 'react';
import { CircleEllipsis, Eye, SquareArrowOutUpRight } from 'lucide-react';
import { describe, Description, NodeAction } from './describe';
import { Hero, InfoRows, Sections, TagList } from './Details';
import { formatSize, FsNode, itemCount, OpenAction } from './fs';
import { ItemIcon } from './icons';

interface PreviewPaneProps {
  /** The selection, or the folder being shown when nothing is selected. */
  nodes: FsNode[];
  /** How to describe an item. Defaults to the portfolio file system's own descriptions. */
  describeNode?: (node: FsNode) => Description;
  onAction: (open: OpenAction) => void;
  onQuickLook: () => void;
  onMore: (e: React.MouseEvent<HTMLElement>) => void;
}

const QuickAction: React.FC<{ label: string; onClick: (e: React.MouseEvent<HTMLElement>) => void; children: React.ReactNode }> = ({
  label,
  onClick,
  children,
}) => (
  <button type="button" className="fd-quick" onClick={onClick}>
    <span className="fd-quick-glyph">{children}</span>
    <span className="fd-quick-label">{label}</span>
  </button>
);

/** Finder's Preview pane: a large picture, the facts, then quick actions along the bottom. */
export const PreviewPane: React.FC<PreviewPaneProps> = ({ nodes, describeNode = describe, onAction, onQuickLook, onMore }) => {
  const single = nodes.length === 1 ? nodes[0] : null;
  const d = useMemo(() => (single ? describeNode(single) : null), [single, describeNode]);

  if (!single || !d) {
    const bytes = nodes.reduce((sum, n) => sum + (n.size ?? 0), 0);
    return (
      <aside className="fd-preview" aria-label="Preview">
        <div className="fd-preview-scroll fk-scroll">
          <div className="fd-preview-hero is-stack">
            {nodes.slice(0, 3).map((n) => (
              <ItemIcon key={n.id} node={n} size={96} />
            ))}
          </div>
          <div className="fd-preview-head">
            <h3>{itemCount(nodes.length)}</h3>
            <p className="fd-preview-summary">{bytes ? formatSize(bytes) : 'Multiple items'}</p>
          </div>
        </div>
      </aside>
    );
  }

  const run = (action: NodeAction) => () => onAction(action.open);

  return (
    <aside className="fd-preview" aria-label="Preview">
      <div className="fd-preview-scroll fk-scroll" key={single.id}>
        <div className="fd-preview-hero">
          <Hero node={single} size={128} />
        </div>
        <div className="fd-preview-head">
          <h3>{d.title}</h3>
          {d.tagline ? <p className="fd-preview-tagline">{d.tagline}</p> : null}
          <p className="fd-preview-summary">{d.summary}</p>
        </div>

        <section className="fd-section">
          <h4>Information</h4>
          <InfoRows rows={d.info} />
        </section>

        <Sections sections={d.sections} />

        {d.tags.length ? (
          <section className="fd-section">
            <h4>Tags</h4>
            <TagList tags={d.tags} />
          </section>
        ) : null}
      </div>

      <div className="fd-preview-actions">
        {d.actions.map((action) => (
          <QuickAction key={action.label} label={action.label} onClick={run(action)}>
            <SquareArrowOutUpRight size={14} strokeWidth={2} />
          </QuickAction>
        ))}
        <QuickAction label="Quick Look" onClick={onQuickLook}>
          <Eye size={15} strokeWidth={2} />
        </QuickAction>
        <QuickAction label="More…" onClick={onMore}>
          <CircleEllipsis size={15} strokeWidth={2} />
        </QuickAction>
      </div>
    </aside>
  );
};
