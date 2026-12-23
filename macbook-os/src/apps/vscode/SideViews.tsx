import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, ChevronRight, Ellipsis, ListCollapse, Play, RefreshCw, Settings } from 'lucide-react';
import { FileTypeIcon, SymbolGlyph } from './icons';
import { OutlineSymbol } from './tokenize';
import { FILE_IDS, FILES, FileId, TreeNode, WORKSPACE_NAME } from './workspace';

export type SideViewId = 'explorer' | 'search' | 'scm' | 'run' | 'extensions';

/** The title strip at the top of every side bar view. */
const ViewTitle: React.FC<{ title: string; children?: React.ReactNode }> = ({ title, children }) => (
  <div className="vsc-view-title">
    <h2>{title}</h2>
    <div className="vsc-view-actions">{children}</div>
  </div>
);

const Twisty: React.FC<{ open: boolean }> = ({ open }) =>
  open ? <ChevronDown size={16} strokeWidth={1.5} className="vsc-twisty" /> : <ChevronRight size={16} strokeWidth={1.5} className="vsc-twisty" />;

/** A collapsible pane inside a view: the workspace tree, Outline, Timeline. */
const Pane: React.FC<{
  title: string;
  open: boolean;
  onToggle: () => void;
  grow?: boolean;
  actions?: React.ReactNode;
  children: React.ReactNode;
}> = ({ title, open, onToggle, grow, actions, children }) => (
  <section className={`vsc-pane ${open ? 'is-open' : ''} ${grow ? 'is-grow' : ''}`}>
    <div className="vsc-pane-head">
      <button type="button" className="vsc-pane-toggle" onClick={onToggle} aria-expanded={open}>
        <Twisty open={open} />
        <span>{title}</span>
      </button>
      {open && actions ? <div className="vsc-pane-actions">{actions}</div> : null}
    </div>
    {open ? <div className="vsc-pane-body">{children}</div> : null}
  </section>
);

// ── Explorer ───────────────────────────────────────────────────────────────

interface ExplorerProps {
  tree: TreeNode[];
  expanded: ReadonlySet<string>;
  activeId: FileId | null;
  /** Files with unsaved edits and files that differ from the last commit. */
  dirty: ReadonlySet<FileId>;
  modified: ReadonlySet<FileId>;
  symbols: OutlineSymbol[];
  onToggleFolder: (key: string) => void;
  onCollapseAll: () => void;
  onOpen: (id: FileId, pin: boolean) => void;
  onReveal: (line: number) => void;
  onFileMenu: (id: FileId, x: number, y: number) => void;
}

interface FlatRow {
  node: TreeNode;
  depth: number;
  key: string;
}

function flatten(nodes: TreeNode[], expanded: ReadonlySet<string>, depth = 0, out: FlatRow[] = []): FlatRow[] {
  nodes.forEach((node) => {
    out.push({ node, depth, key: node.kind === 'folder' ? `d:${node.key}` : `f:${node.id}` });
    if (node.kind === 'folder' && expanded.has(node.key)) flatten(node.children, expanded, depth + 1, out);
  });
  return out;
}

export const ExplorerView: React.FC<ExplorerProps> = ({
  tree,
  expanded,
  activeId,
  dirty,
  modified,
  symbols,
  onToggleFolder,
  onCollapseAll,
  onOpen,
  onReveal,
  onFileMenu,
}) => {
  const [panes, setPanes] = useState({ files: true, outline: false, timeline: false });
  const [cursor, setCursor] = useState<string | null>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const rows = useMemo(() => flatten(tree, expanded), [tree, expanded]);
  const selectedKey = cursor ?? (activeId ? `f:${activeId}` : null);

  const activate = (row: FlatRow, pin: boolean) => {
    setCursor(row.key);
    if (row.node.kind === 'folder') onToggleFolder(row.node.key);
    else onOpen(row.node.id, pin);
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    const index = rows.findIndex((r) => r.key === selectedKey);
    const row = rows[index];
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      const next = rows[Math.max(0, Math.min(rows.length - 1, index + (e.key === 'ArrowDown' ? 1 : -1)))];
      if (next) setCursor(next.key);
    } else if (!row) {
      return;
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      activate(row, e.key === 'Enter');
    } else if (e.key === 'ArrowRight' && row.node.kind === 'folder' && !expanded.has(row.node.key)) {
      onToggleFolder(row.node.key);
    } else if (e.key === 'ArrowLeft' && row.node.kind === 'folder' && expanded.has(row.node.key)) {
      onToggleFolder(row.node.key);
    }
  };

  return (
    <>
      <ViewTitle title="Explorer">
        <button type="button" className="vsc-icon-btn" aria-label="Views and More Actions">
          <Ellipsis size={16} strokeWidth={1.5} />
        </button>
      </ViewTitle>

      <Pane
        title={WORKSPACE_NAME}
        open={panes.files}
        onToggle={() => setPanes((p) => ({ ...p, files: !p.files }))}
        grow
        actions={
          <button type="button" className="vsc-icon-btn" aria-label="Collapse Folders in Explorer" onClick={onCollapseAll}>
            <ListCollapse size={15} strokeWidth={1.5} />
          </button>
        }
      >
        <div
          ref={listRef}
          className="vsc-tree"
          role="tree"
          tabIndex={0}
          aria-label="Files Explorer"
          onKeyDown={onKeyDown}
          onBlur={() => setCursor(null)}
        >
          {rows.map((row) => {
            const { node, depth } = row;
            const isFile = node.kind === 'file';
            const file = isFile ? FILES[node.id] : null;
            const isSelected = row.key === selectedKey;
            const isModified = isFile && modified.has(node.id);
            return (
              <div
                key={row.key}
                role="treeitem"
                aria-selected={isSelected}
                aria-expanded={isFile ? undefined : expanded.has(node.key)}
                className={`vsc-row ${isSelected ? 'is-selected' : ''} ${isModified ? 'is-modified' : ''}`}
                style={{ paddingLeft: 8 + depth * 8 }}
                onClick={() => activate(row, false)}
                onDoubleClick={() => isFile && onOpen(node.id, true)}
                onContextMenu={(e) => {
                  if (!isFile) return;
                  e.preventDefault();
                  setCursor(row.key);
                  onFileMenu(node.id, e.clientX, e.clientY);
                }}
              >
                {Array.from({ length: depth }, (_, g) => (
                  <i key={g} className="vsc-row-guide" style={{ left: 16 + g * 8 }} />
                ))}
                {isFile ? <span className="vsc-twisty-gap" /> : <Twisty open={expanded.has(node.key)} />}
                {file ? <FileTypeIcon language={file.language} /> : null}
                <span className="vsc-row-label">{file ? file.name : node.kind === 'folder' ? node.name : ''}</span>
                {isFile && dirty.has(node.id) ? <span className="vsc-row-dot" aria-label="Unsaved changes" /> : null}
                {isModified ? <span className="vsc-row-status">M</span> : null}
              </div>
            );
          })}
        </div>
      </Pane>

      <Pane title="Outline" open={panes.outline} onToggle={() => setPanes((p) => ({ ...p, outline: !p.outline }))}>
        <OutlineList symbols={symbols} onReveal={onReveal} />
      </Pane>
      <Pane title="Timeline" open={panes.timeline} onToggle={() => setPanes((p) => ({ ...p, timeline: !p.timeline }))}>
        <p className="vsc-empty">The active editor cannot provide timeline information.</p>
      </Pane>
    </>
  );
};

export const OutlineList: React.FC<{ symbols: OutlineSymbol[]; onReveal: (line: number) => void }> = ({ symbols, onReveal }) =>
  symbols.length === 0 ? (
    <p className="vsc-empty">The active editor cannot provide outline information.</p>
  ) : (
    <div className="vsc-tree" role="tree" aria-label="Outline">
      {symbols.map((symbol) => (
        <div
          key={`${symbol.line}-${symbol.name}`}
          role="treeitem"
          aria-selected={false}
          className="vsc-row"
          style={{ paddingLeft: 20 + symbol.depth * 12 }}
          onClick={() => onReveal(symbol.line)}
        >
          <SymbolGlyph kind={symbol.kind} />
          <span className="vsc-row-label">{symbol.name}</span>
        </div>
      ))}
    </div>
  );

// ── Search ─────────────────────────────────────────────────────────────────

interface SearchProps {
  contents: Record<FileId, string>;
  /** Changes each time the view is asked for (the activity bar, ⇧⌘F): the field takes the keyboard again. */
  focusRequest: number;
  onOpenMatch: (id: FileId, line: number, column: number, length: number) => void;
}

interface Match {
  line: number;
  column: number;
  text: string;
}

export const SearchView: React.FC<SearchProps> = ({ contents, focusRequest, onOpenMatch }) => {
  const [query, setQuery] = useState('');
  const [collapsed, setCollapsed] = useState<ReadonlySet<FileId>>(new Set());
  const inputRef = useRef<HTMLInputElement>(null);

  // Opening Search puts the caret in its field, except on a touch screen, where that would raise the keyboard.
  useEffect(() => {
    if (window.matchMedia('(pointer: coarse)').matches) return;
    inputRef.current?.focus({ preventScroll: true });
    inputRef.current?.select();
  }, [focusRequest]);

  const results = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return [];
    return FILE_IDS.map((id) => {
      const matches: Match[] = [];
      contents[id].split('\n').forEach((text, line) => {
        const column = text.toLowerCase().indexOf(needle);
        if (column !== -1) matches.push({ line, column, text });
      });
      return { id, matches };
    }).filter((r) => r.matches.length > 0);
  }, [query, contents]);

  const total = results.reduce((sum, r) => sum + r.matches.length, 0);
  const length = query.trim().length;

  return (
    <>
      <ViewTitle title="Search">
        <button type="button" className="vsc-icon-btn" aria-label="Clear Search Results" onClick={() => setQuery('')}>
          <RefreshCw size={14} strokeWidth={1.5} />
        </button>
      </ViewTitle>
      <div className="vsc-search-box">
        <input
          ref={inputRef}
          className="vsc-input-box"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search"
          aria-label="Search"
          spellCheck={false}
        />
      </div>
      {length === 0 ? null : total === 0 ? (
        <p className="vsc-empty">No results found. Review your settings for configured exclusions and check your gitignore files.</p>
      ) : (
        <>
          <p className="vsc-search-summary">
            {total} result{total === 1 ? '' : 's'} in {results.length} file{results.length === 1 ? '' : 's'}
          </p>
          <div className="vsc-tree vsc-search-results" role="tree" aria-label="Search results">
            {results.map(({ id, matches }) => {
              const open = !collapsed.has(id);
              const file = FILES[id];
              return (
                <React.Fragment key={id}>
                  <div
                    role="treeitem"
                    aria-selected={false}
                    aria-expanded={open}
                    className="vsc-row"
                    style={{ paddingLeft: 8 }}
                    onClick={() =>
                      setCollapsed((prev) => {
                        const next = new Set(prev);
                        if (!next.delete(id)) next.add(id);
                        return next;
                      })
                    }
                  >
                    <Twisty open={open} />
                    <FileTypeIcon language={file.language} />
                    <span className="vsc-row-label">{file.name}</span>
                    <span className="vsc-row-desc">{file.path.join('/')}</span>
                    <span className="vsc-count">{matches.length}</span>
                  </div>
                  {open &&
                    matches.map((m) => (
                      <div
                        key={m.line}
                        role="treeitem"
                        aria-selected={false}
                        className="vsc-row vsc-match"
                        style={{ paddingLeft: 44 }}
                        onClick={() => onOpenMatch(id, m.line, m.column, length)}
                      >
                        <span className="vsc-row-label">
                          {m.text.slice(0, m.column).trimStart()}
                          <mark>{m.text.slice(m.column, m.column + length)}</mark>
                          {m.text.slice(m.column + length)}
                        </span>
                      </div>
                    ))}
                </React.Fragment>
              );
            })}
          </div>
        </>
      )}
    </>
  );
};

// ── Source Control ─────────────────────────────────────────────────────────

interface ScmProps {
  modified: FileId[];
  ahead: number;
  onOpen: (id: FileId) => void;
  onCommit: () => void;
  onSync: () => void;
}

export const ScmView: React.FC<ScmProps> = ({ modified, ahead, onOpen, onCommit, onSync }) => {
  const [message, setMessage] = useState('');
  const canCommit = modified.length > 0 && message.trim().length > 0;
  const commit = () => {
    if (!canCommit) return;
    onCommit();
    setMessage('');
  };
  return (
    <>
      <ViewTitle title="Source Control">
        <button type="button" className="vsc-icon-btn" aria-label="Views and More Actions">
          <Ellipsis size={16} strokeWidth={1.5} />
        </button>
      </ViewTitle>
      <div className="vsc-scm-input">
        <input
          className="vsc-input-box"
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          onKeyDown={(e) => {
            if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') commit();
          }}
          placeholder='Message (⌘Enter to commit on "main")'
          aria-label="Commit message"
          spellCheck={false}
        />
        {modified.length === 0 && ahead > 0 ? (
          <button type="button" className="vsc-btn" onClick={onSync}>
            <RefreshCw size={13} strokeWidth={1.75} />
            <span>Sync Changes {ahead}↑</span>
          </button>
        ) : (
          <button type="button" className="vsc-btn" disabled={!canCommit} onClick={commit}>
            <Check size={14} strokeWidth={1.75} />
            <span>Commit</span>
          </button>
        )}
      </div>
      {modified.length > 0 ? (
        <div className="vsc-tree" role="tree" aria-label="Changes">
          <div className="vsc-row vsc-scm-group" role="treeitem" aria-selected={false} aria-expanded style={{ paddingLeft: 8 }}>
            <Twisty open />
            <span className="vsc-row-label">Changes</span>
            <span className="vsc-count">{modified.length}</span>
          </div>
          {modified.map((id) => (
            <div
              key={id}
              role="treeitem"
              aria-selected={false}
              className="vsc-row is-modified"
              style={{ paddingLeft: 28 }}
              onClick={() => onOpen(id)}
            >
              <FileTypeIcon language={FILES[id].language} />
              <span className="vsc-row-label">{FILES[id].name}</span>
              <span className="vsc-row-desc">{FILES[id].path.join('/')}</span>
              <span className="vsc-row-status">M</span>
            </div>
          ))}
        </div>
      ) : (
        <p className="vsc-empty">There are no changes in the working tree.</p>
      )}
    </>
  );
};

// ── Run and Debug ──────────────────────────────────────────────────────────

export const RunView: React.FC = () => (
  <>
    <ViewTitle title="Run and Debug" />
    <div className="vsc-welcome">
      <button type="button" className="vsc-btn">
        <Play size={13} strokeWidth={1.75} />
        <span>Run and Debug</span>
      </button>
      <p>
        To customize Run and Debug, open a folder and create a <code>launch.json</code> file.
      </p>
      <p>
        Contracts in this workspace are tested with <code>forge test</code> and <code>snforge test</code>.
      </p>
    </div>
  </>
);

// ── Extensions ─────────────────────────────────────────────────────────────

const EXTENSIONS = [
  { name: 'Solidity', publisher: 'Nomic Foundation', desc: 'Solidity and Hardhat support', mark: 'S', tone: 'sol' },
  { name: 'Cairo 1.0', publisher: 'StarkWare Industries', desc: 'Cairo language support', mark: 'C', tone: 'cairo' },
  { name: 'ESLint', publisher: 'Microsoft', desc: 'Integrates ESLint JavaScript into VS Code', mark: 'ES', tone: 'eslint' },
  { name: 'Prettier', publisher: 'Prettier', desc: 'Code formatter using prettier', mark: 'P', tone: 'prettier' },
  { name: 'GitLens', publisher: 'GitKraken', desc: 'Supercharge Git within VS Code', mark: 'GL', tone: 'gitlens' },
];

export const ExtensionsView: React.FC = () => {
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(true);
  const shown = EXTENSIONS.filter((e) => e.name.toLowerCase().includes(query.trim().toLowerCase()));
  return (
    <>
      <ViewTitle title="Extensions">
        <button type="button" className="vsc-icon-btn" aria-label="Views and More Actions">
          <Ellipsis size={16} strokeWidth={1.5} />
        </button>
      </ViewTitle>
      <div className="vsc-search-box">
        <input
          className="vsc-input-box"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search Extensions in Marketplace"
          aria-label="Search Extensions"
          spellCheck={false}
        />
      </div>
      <Pane title="Installed" open={open} onToggle={() => setOpen((v) => !v)} grow>
        {shown.length === 0 ? (
          <p className="vsc-empty">No extensions found.</p>
        ) : (
          <div className="vsc-ext-list">
            {shown.map((ext) => (
              <div key={ext.name} className="vsc-ext">
                <span className={`vsc-ext-icon is-${ext.tone}`} aria-hidden="true">
                  {ext.mark}
                </span>
                <div className="vsc-ext-text">
                  <strong>{ext.name}</strong>
                  <span>{ext.desc}</span>
                  <em>{ext.publisher}</em>
                </div>
                <Settings size={14} strokeWidth={1.5} className="vsc-ext-gear" />
              </div>
            ))}
          </div>
        )}
      </Pane>
    </>
  );
};
