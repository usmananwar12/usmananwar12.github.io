import '../styles/apps/terminal.css';
import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Menu, MenuEntry } from '../components/ui/Menu';
import { os, useActiveAppId, useOS } from '../os/store';
import { AppId, ThemeMode } from '../types/os';
import { complete, runLine } from './terminal/commands';
import { neofetch } from './terminal/neofetch';
import { columns, Line, line, s } from './terminal/text';
import { HOME, HOST, promptDir, titleDir, USER } from './terminal/vfs';

interface TerminalAppProps {
  onOpenApp: (id: AppId, payload?: string) => void;
  onSetTheme: (theme: ThemeMode) => void;
}

type Entry = { id: number; kind: 'out'; spans: Line } | { id: number; kind: 'cmd'; prompt: string; text: string };

/** Scrollback kept in memory. */
const MAX_ENTRIES = 3000;
/** The size of the grid before the first measurement. Matches the default window. */
const DEFAULT_GRID = { cols: 92, rows: 28 };

/** True on phones and tablets: no hardware keyboard to hand focus to, and no hover. */
const COARSE_POINTER = window.matchMedia('(pointer: coarse)');
const MODIFIER_KEYS = new Set(['Shift', 'Control', 'Alt', 'Meta', 'CapsLock', 'Fn']);

const PROBE_TEXT = 'MMMMMMMMMMMMMMMMMMMM';
let measureCanvas: HTMLCanvasElement | undefined;

let entrySeq = 0;
const outEntries = (lines: Line[]): Entry[] => lines.map((spans) => ({ id: ++entrySeq, kind: 'out', spans }));

const toneClass = (tone: string) =>
  tone
    .split(' ')
    .map((t) => `t-${t}`)
    .join(' ');

const OutputLine: React.FC<{ entry: Entry }> = React.memo(({ entry }) => (
  <div className="term-line">
    {entry.kind === 'cmd'
      ? entry.prompt + entry.text
      : entry.spans.map((span, i) =>
          span.tone ? (
            <span key={i} className={toneClass(span.tone)}>
              {span.text}
            </span>
          ) : (
            span.text
          ),
        )}
  </div>
));

const Scrollback: React.FC<{ entries: Entry[] }> = React.memo(({ entries }) => (
  <>
    {entries.map((entry) => (
      <OutputLine key={entry.id} entry={entry} />
    ))}
  </>
));

/** `Last login: Thu Dec 24 01:02:41 on ttys000`, as login(1) prints it. */
function lastLogin(): string {
  const now = new Date(Date.now() - 4 * 60 * 1000);
  const part = (options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('en-US', options).format(now);
  const time = [now.getHours(), now.getMinutes(), now.getSeconds()].map((n) => String(n).padStart(2, '0')).join(':');
  return `Last login: ${part({ weekday: 'short' })} ${part({ month: 'short' })} ${String(now.getDate()).padStart(2, ' ')} ${time} on ttys000`;
}

export const TerminalApp: React.FC<TerminalAppProps> = ({ onOpenApp, onSetTheme }) => {
  const isActive = useActiveAppId() === 'terminal';
  const overlay = useOS((state) => state.overlay);
  const panel = useOS((state) => state.panel);
  const power = useOS((state) => state.power);

  const [entries, setEntries] = useState<Entry[]>([]);
  const [input, setInput] = useState('');
  const [caret, setCaret] = useState(0);
  const [cwd, setCwd] = useState<string[]>(HOME);
  const [focused, setFocused] = useState(false);
  const [menu, setMenu] = useState<{ x: number; y: number; selection: string } | null>(null);

  const rootRef = useRef<HTMLDivElement>(null);
  const scrollerRef = useRef<HTMLDivElement>(null);
  const outputRef = useRef<HTMLDivElement>(null);
  const probeRef = useRef<HTMLSpanElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const cursorRef = useRef<HTMLSpanElement>(null);

  const grid = useRef(DEFAULT_GRID);
  const cwdRef = useRef(cwd);
  cwdRef.current = cwd;
  const caretRef = useRef(caret);
  caretRef.current = caret;
  const history = useRef<string[]>([]);
  /** Position in `history` while recalling with the arrows; `history.length` means the line being typed. */
  const historyAt = useRef(0);
  const draft = useRef('');
  const pendingCaret = useRef<number | null>(null);
  /** The text whose completions are already listed above the prompt. */
  const listedFor = useRef<string | null>(null);
  /** True while the view is at the bottom: output and resizes keep it there. */
  const pinned = useRef(true);
  const startedAt = useRef(Date.now());

  const prompt = `${USER}@${HOST} ${promptDir(cwd)} % `;

  // ── The character grid, and the window title that reports it ─────────────
  const measure = useCallback(() => {
    const scroller = scrollerRef.current;
    const probe = probeRef.current;
    if (!scroller || !probe) return;
    // The window may be mid-flight (opening, zooming, leaving the Dock), when every rect on the
    // page carries its transform. A canvas measures the font itself, whatever the window is doing.
    const probeStyle = getComputedStyle(probe);
    const context = (measureCanvas ??= document.createElement('canvas')).getContext('2d');
    if (!context) return;
    context.font = `${probeStyle.fontStyle} ${probeStyle.fontWeight} ${probeStyle.fontSize} ${probeStyle.fontFamily}`;
    const cellWidth = context.measureText(PROBE_TEXT).width / PROBE_TEXT.length;
    const cellHeight = parseFloat(probeStyle.lineHeight);
    if (!cellWidth || !cellHeight) return;
    const style = getComputedStyle(scroller);
    const padX = parseFloat(style.paddingLeft) + parseFloat(style.paddingRight);
    const padY = parseFloat(style.paddingTop) + parseFloat(style.paddingBottom);
    grid.current = {
      cols: Math.max(20, Math.floor((scroller.clientWidth - padX) / cellWidth)),
      rows: Math.max(4, Math.floor((scroller.clientHeight - padY) / cellHeight)),
    };
  }, []);

  const publishTitle = useCallback(() => {
    os.setWindowTitle('terminal', `${titleDir(cwdRef.current)} — -zsh — ${grid.current.cols}×${grid.current.rows}`);
  }, []);

  useLayoutEffect(() => {
    measure();
    publishTitle();
    setEntries(
      outEntries([
        line(lastLogin()),
        ...neofetch(grid.current.cols, startedAt.current),
        line(s('Type "help" to see what this shell can do.', 'dim')),
      ]),
    );

    const scroller = scrollerRef.current;
    if (!scroller) return;
    const onScroll = () => {
      pinned.current = scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight < 4;
    };
    scroller.addEventListener('scroll', onScroll, { passive: true });
    // A resize reports many sizes a second: the view stays pinned on every one of them,
    // the title follows at most a dozen times a second.
    let timer = 0;
    const observer = new ResizeObserver(() => {
      measure();
      if (pinned.current) scroller.scrollTop = scroller.scrollHeight;
      if (!timer) {
        timer = window.setTimeout(() => {
          timer = 0;
          publishTitle();
        }, 80);
      }
    });
    observer.observe(scroller);
    return () => {
      scroller.removeEventListener('scroll', onScroll);
      observer.disconnect();
      window.clearTimeout(timer);
    };
  }, [measure, publishTitle]);

  useEffect(publishTitle, [cwd, publishTitle]);

  // ── Scrolling and focus ───────────────────────────────────────────────────
  useLayoutEffect(() => {
    const scroller = scrollerRef.current;
    if (!scroller) return;
    scroller.scrollTop = scroller.scrollHeight;
    pinned.current = true;
  }, [entries, input]);

  useLayoutEffect(() => {
    if (pendingCaret.current === null) return;
    inputRef.current?.setSelectionRange(pendingCaret.current, pendingCaret.current);
    pendingCaret.current = null;
  });

  const focusInput = useCallback(() => inputRef.current?.focus({ preventScroll: true }), []);

  // Becoming the key window takes the keyboard (again after Spotlight, a panel or the lock screen),
  // except on touch screens, where that would raise the on-screen keyboard uninvited.
  const hasKeyboard = isActive && !overlay && !panel && power === 'desktop';
  useEffect(() => {
    if (hasKeyboard && !COARSE_POINTER.matches) focusInput();
  }, [hasKeyboard, focusInput]);

  // A press on the title bar or a resize edge takes focus off the field: hand it back on release.
  useEffect(() => {
    const frame = rootRef.current?.closest('.mac-window');
    if (!frame) return;
    const onPointerUp = () => {
      if (COARSE_POINTER.matches || window.getSelection()?.type === 'Range') return;
      const target = document.activeElement;
      if (!target || target === document.body) focusInput();
    };
    frame.addEventListener('pointerup', onPointerUp);
    return () => frame.removeEventListener('pointerup', onPointerUp);
  }, [focusInput]);

  // The on-screen keyboard covers the bottom of the screen without resizing the page:
  // lift the bottom of the terminal above it so the prompt stays in view.
  useEffect(() => {
    const viewport = window.visualViewport;
    const root = rootRef.current;
    if (!viewport || !root || !focused || !COARSE_POINTER.matches) return;
    const update = () => {
      const covered = root.getBoundingClientRect().bottom - (viewport.offsetTop + viewport.height);
      root.style.setProperty('--term-keyboard', `${Math.max(0, Math.round(covered))}px`);
    };
    update();
    viewport.addEventListener('resize', update);
    viewport.addEventListener('scroll', update);
    return () => {
      viewport.removeEventListener('resize', update);
      viewport.removeEventListener('scroll', update);
      root.style.removeProperty('--term-keyboard');
    };
  }, [focused]);

  /** The block holds still while you type and resumes blinking a beat later. */
  const restartBlink = () => {
    cursorRef.current?.getAnimations({ subtree: true }).forEach((animation) => {
      animation.currentTime = 0;
    });
  };

  const setLineText = (text: string, at = text.length) => {
    if (text !== input) listedFor.current = null;
    setInput(text);
    setCaret(at);
    // The field only takes the new caret once React has written the new text into it.
    if (text === input) inputRef.current?.setSelectionRange(at, at);
    else pendingCaret.current = at;
    restartBlink();
  };

  const syncCaret = () => {
    const el = inputRef.current;
    // Only while it has the keyboard: selecting output text must not move the prompt's cursor.
    if (!el || document.activeElement !== el) return;
    setCaret(el.selectionStart ?? el.value.length);
    restartBlink();
  };

  const promptFor = (dir: string[]) => `${USER}@${HOST} ${promptDir(dir)} % `;
  const append = (next: Entry[]) => setEntries((prev) => [...prev, ...next].slice(-MAX_ENTRIES));
  const echoed = (): Entry => ({ id: ++entrySeq, kind: 'cmd', prompt, text: input });

  // ── Running lines ─────────────────────────────────────────────────────────
  /** Run each line as if Return had been pressed after it, then leave `rest` at the prompt. */
  const runLines = (lines: string[], rest = '') => {
    let dir = cwd;
    let cleared = false;
    let out: Entry[] = [];
    for (const text of lines) {
      const echo: Entry = { id: ++entrySeq, kind: 'cmd', prompt: promptFor(dir), text };
      const typed = text.trim();
      if (!typed) {
        out.push(echo);
        continue;
      }
      if (history.current[history.current.length - 1] !== typed) history.current.push(typed);
      const result = runLine(typed, {
        cols: grid.current.cols,
        cwd: dir,
        history: history.current,
        startedAt: startedAt.current,
        openApp: onOpenApp,
        setTheme: onSetTheme,
      });
      if (result.exit) {
        os.closeWindow('terminal');
        return;
      }
      if (result.clear) {
        cleared = true;
        out = outEntries(result.lines);
      } else out.push(echo, ...outEntries(result.lines));
      dir = result.cwd;
    }
    historyAt.current = history.current.length;
    draft.current = '';
    setEntries((prev) => (cleared ? out : [...prev, ...out].slice(-MAX_ENTRIES)));
    setCwd(dir);
    setLineText(rest);
  };

  /** Insert text at the caret. Every line break in it is a Return, as in a real terminal. */
  const pasteText = (text: string) => {
    const el = inputRef.current;
    const at = el && document.activeElement === el ? (el.selectionStart ?? caret) : caret;
    const end = el && document.activeElement === el ? (el.selectionEnd ?? at) : at;
    const pieces = text.replace(/\t/g, ' ').split(/\r\n|\r|\n/);
    const first = input.slice(0, at) + pieces[0];
    if (pieces.length === 1) {
      setLineText(first + input.slice(end), first.length);
      return;
    }
    runLines([first, ...pieces.slice(1, -1)], pieces[pieces.length - 1] + input.slice(end));
  };

  const selectAllOutput = () => {
    if (outputRef.current) window.getSelection()?.selectAllChildren(outputRef.current);
  };

  const recall = (step: -1 | 1) => {
    const list = history.current;
    if (list.length === 0) return;
    if (historyAt.current === list.length) draft.current = input;
    const next = Math.max(0, Math.min(list.length, historyAt.current + step));
    if (next === historyAt.current) return;
    historyAt.current = next;
    setLineText(next === list.length ? draft.current : list[next]);
  };

  const tabComplete = () => {
    const result = complete(input, caret, cwd);
    if (!result) return;
    if (result.options.length === 0) {
      setLineText(result.input, result.caret);
      return;
    }
    // A second Tab on the same text does not print the list again.
    if (listedFor.current === input) return;
    listedFor.current = input;
    const rows = columns(result.options, grid.current.cols).map((row) =>
      row.flatMap((cell) => {
        const name = cell.trimEnd();
        return name.endsWith('/') ? [s(name, 'b cyan'), s(cell.slice(name.length))] : [s(cell)];
      }),
    );
    append([echoed(), ...outEntries(rows)]);
  };

  /** Every key the shell acts on. The field calls it; so does the window when the field has lost focus. */
  const handleKey = (e: KeyboardEvent | React.KeyboardEvent) => {
    const el = inputRef.current;
    if (!el) return;
    const at = el.selectionStart ?? input.length;

    if (e.metaKey) {
      // ⌘A is Terminal's Select All: the whole scrollback, not the hidden field.
      if (e.key.toLowerCase() === 'a' && !e.ctrlKey && !e.altKey) {
        e.preventDefault();
        selectAllOutput();
      }
      return;
    }

    if (e.ctrlKey && !e.altKey) {
      const key = e.key.toLowerCase();
      const edits: Record<string, () => void> = {
        c: () => {
          append([echoed()]);
          historyAt.current = history.current.length;
          setLineText('');
        },
        l: () => setEntries([]),
        a: () => setLineText(input, 0),
        e: () => setLineText(input),
        u: () => setLineText(input.slice(at), 0),
        k: () => setLineText(input.slice(0, at)),
        w: () => {
          const kept = input.slice(0, at).replace(/\S+\s*$/, '');
          setLineText(kept + input.slice(at), kept.length);
        },
        d: () => {
          if (!input) os.closeWindow('terminal');
        },
      };
      if (edits[key]) {
        e.preventDefault();
        edits[key]();
      }
      return;
    }

    switch (e.key) {
      case 'Enter':
        e.preventDefault();
        runLines([input]);
        break;
      case 'ArrowUp':
        e.preventDefault();
        recall(-1);
        break;
      case 'ArrowDown':
        e.preventDefault();
        recall(1);
        break;
      case 'Tab':
        e.preventDefault();
        tabComplete();
        break;
      default:
        // Arrow keys, Home and End move the native caret: mirror it once the browser has.
        requestAnimationFrame(syncCaret);
    }
  };
  const handleKeyRef = useRef(handleKey);
  handleKeyRef.current = handleKey;

  // Keys pressed while the field does not have focus (after selecting output, dragging the window
  // by its title bar, choosing from a menu) still belong to the shell, as in Terminal.
  useEffect(() => {
    if (!hasKeyboard) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const el = inputRef.current;
      if (!el || e.defaultPrevented || MODIFIER_KEYS.has(e.key)) return;
      const target = document.activeElement;
      const selectionElsewhere = window.getSelection()?.type === 'Range';
      if (target === el) {
        // The field has focus but the selection is out in the scrollback: typing must not vanish.
        if (selectionElsewhere && !e.metaKey && e.key.length === 1) el.setSelectionRange(caretRef.current, caretRef.current);
        return;
      }
      if (target && target !== document.body && !rootRef.current?.contains(target)) return;
      // ⌘C and friends act on the selection where it is.
      if (e.metaKey && e.key.toLowerCase() !== 'a') return;
      if (!e.metaKey) {
        focusInput();
        el.setSelectionRange(caretRef.current, caretRef.current);
      }
      handleKeyRef.current(e);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [hasKeyboard, focusInput]);

  // ── Pointer ───────────────────────────────────────────────────────────────
  const handleClick = () => {
    // A click focuses the prompt; a drag that selected output keeps its selection.
    if (window.getSelection()?.isCollapsed !== false) focusInput();
  };

  const menuItems: MenuEntry[] = menu
    ? [
        {
          label: 'Copy',
          shortcut: '⌘C',
          disabled: !menu.selection,
          onSelect: () => void navigator.clipboard?.writeText(menu.selection).catch(() => undefined),
        },
        {
          label: 'Paste',
          shortcut: '⌘V',
          onSelect: () => {
            focusInput();
            void navigator.clipboard
              ?.readText()
              .then((text) => pasteRef.current(text))
              .catch(() => undefined);
          },
        },
        { label: 'Select All', shortcut: '⌘A', onSelect: selectAllOutput },
        { type: 'separator' },
        { label: 'Clear to Start', shortcut: '⌃L', onSelect: () => setEntries([]) },
      ]
    : [];
  const pasteRef = useRef(pasteText);
  pasteRef.current = pasteText;

  const before = input.slice(0, caret);
  const under = input.slice(caret, caret + 1);
  const after = input.slice(caret + 1);
  // On a touch screen the shell only has the keyboard while the field is focused.
  const hollow = !hasKeyboard || (COARSE_POINTER.matches && !focused);

  return (
    <div
      ref={rootRef}
      className={`term-app ${isActive ? 'is-active' : 'is-inactive'}`}
      onClick={handleClick}
      onContextMenu={(e) => {
        e.preventDefault();
        setMenu({ x: e.clientX, y: e.clientY, selection: window.getSelection()?.toString() ?? '' });
      }}
    >
      <div ref={scrollerRef} className="term-scroller">
        <div ref={outputRef} className="term-output" role="log" aria-label="Terminal output">
          <Scrollback entries={entries} />
          <div className="term-line term-active">
            {prompt}
            {before}
            <span ref={cursorRef} className={`term-cursor ${hollow ? 'is-hollow' : ''}`} data-char={under || '\u00a0'}>
              {under || '\u00a0'}
            </span>
            {after}
            <input
              ref={inputRef}
              className="term-input"
              type="text"
              value={input}
              onChange={(e) => {
                listedFor.current = null;
                setInput(e.target.value);
                setCaret(e.target.selectionStart ?? e.target.value.length);
                historyAt.current = history.current.length;
                restartBlink();
              }}
              onKeyDown={handleKey}
              onPaste={(e) => {
                const text = e.clipboardData.getData('text/plain');
                // A single line is the browser's to insert; line breaks have to run.
                if (!/[\r\n]/.test(text)) return;
                e.preventDefault();
                pasteText(text);
              }}
              onSelect={syncCaret}
              onFocus={(e) => {
                e.currentTarget.setSelectionRange(caret, caret);
                setFocused(true);
              }}
              onBlur={() => setFocused(false)}
              autoComplete="off"
              autoCorrect="off"
              autoCapitalize="off"
              spellCheck={false}
              enterKeyHint="go"
              aria-label="Terminal command input"
            />
          </div>
        </div>
        <span ref={probeRef} className="term-probe" aria-hidden="true">
          {PROBE_TEXT}
        </span>
      </div>

      {menu ? <Menu items={menuItems} x={menu.x} y={menu.y} onClose={() => setMenu(null)} label="Terminal" /> : null}
    </div>
  );
};
