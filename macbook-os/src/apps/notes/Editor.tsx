import React, { useEffect, useImperativeHandle, useLayoutEffect, useRef } from 'react';
import { prefersReducedMotion, SPRING } from '../../os/motion';
import { Note, notesActions } from './data';
import { flattenBlocks, formatBlock, insertHTML, insertText, sanitizePastedHTML, toggleList } from './editing';

export type BlockStyle = 'h1' | 'h2' | 'h3' | 'div' | 'pre' | 'bulleted' | 'dashed' | 'numbered' | 'checklist';

export interface EditorHandle {
  focus: () => void;
  /** The style of the block the caret is in, for the Aa menu's checkmark. */
  currentStyle: () => BlockStyle;
  setStyle: (style: BlockStyle) => void;
  insertTable: () => void;
  insertImage: (src: string) => void;
}

interface EditorProps {
  note: Note;
  editable: boolean;
  /** Put the caret in the note as soon as it appears (a note that was just created). */
  autoFocus: boolean;
  ref?: React.Ref<EditorHandle>;
}

/** ⇧⌘ plus one of these applies a style, as in Notes' Format menu. */
const STYLE_KEYS: Record<string, BlockStyle> = { t: 'h1', h: 'h2', j: 'h3', b: 'div', m: 'pre', l: 'checklist' };

const closestIn = (root: HTMLElement, node: Node | null, selector: string): HTMLElement | null => {
  const el = node instanceof HTMLElement ? node : (node?.parentElement ?? null);
  const hit = el?.closest<HTMLElement>(selector) ?? null;
  return hit && root.contains(hit) && hit !== root ? hit : null;
};

/**
 * A note. The document is plain HTML in a contentEditable: the browser owns the
 * text while it is being edited, and every change is reported to the store, which
 * derives the title and preview the list shows.
 */
export const Editor: React.FC<EditorProps> = ({ note, editable, autoFocus, ref }) => {
  const elRef = useRef<HTMLDivElement>(null);
  const savedRange = useRef<Range | null>(null);
  const noteId = note.id;

  // Load the document when a different note is shown; never while it is being typed in.
  useLayoutEffect(() => {
    const el = elRef.current;
    if (!el) return;
    el.innerHTML = note.html;
    savedRange.current = null;
    if (autoFocus && editable) {
      el.focus({ preventScroll: true });
      const range = document.createRange();
      range.selectNodeContents(el.firstChild ?? el);
      range.collapse(false);
      const selection = window.getSelection();
      selection?.removeAllRanges();
      selection?.addRange(range);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [noteId]);

  // Remember the caret, so a toolbar button or menu can act on it after focus has left.
  useEffect(() => {
    const onSelectionChange = () => {
      const el = elRef.current;
      const selection = window.getSelection();
      if (!el || !selection || selection.rangeCount === 0) return;
      const range = selection.getRangeAt(0);
      if (el.contains(range.commonAncestorContainer)) savedRange.current = range.cloneRange();
    };
    document.addEventListener('selectionchange', onSelectionChange);
    return () => document.removeEventListener('selectionchange', onSelectionChange);
  }, []);

  const commit = () => {
    const el = elRef.current;
    if (!el) return;
    flattenBlocks(el);
    notesActions.edit(noteId, el);
  };

  /** Give the editor back its focus and caret, then run an editing command. */
  const withCaret = (run: (el: HTMLDivElement) => void) => {
    const el = elRef.current;
    if (!el || !editable) return;
    el.focus({ preventScroll: true });
    const selection = window.getSelection();
    if (selection && savedRange.current) {
      selection.removeAllRanges();
      selection.addRange(savedRange.current);
    }
    run(el);
    commit();
  };

  const caretNode = () => window.getSelection()?.anchorNode ?? null;

  const api: EditorHandle = {
    focus: () => elRef.current?.focus({ preventScroll: true }),

    currentStyle: () => {
      const el = elRef.current;
      const node = savedRange.current?.startContainer ?? null;
      if (!el || !node) return 'div';
      const list = closestIn(el, node, 'ul, ol');
      if (list) {
        if (list.tagName === 'OL') return 'numbered';
        if (list.classList.contains('nt-checklist')) return 'checklist';
        return list.classList.contains('nt-dashed') ? 'dashed' : 'bulleted';
      }
      const block = closestIn(el, node, 'h1, h2, h3, pre');
      return block ? (block.tagName.toLowerCase() as BlockStyle) : 'div';
    },

    setStyle: (style) =>
      withCaret((el) => {
        const list = closestIn(el, caretNode(), 'ul, ol');
        const listKind = list ? (list.tagName === 'OL' ? 'numbered' : 'bulleted') : null;
        const leaveList = () => {
          if (list) toggleList(el, list.tagName === 'OL' ? 'ol' : 'ul');
        };

        if (style === 'numbered') {
          if (listKind !== 'numbered') toggleList(el, 'ol');
          return;
        }
        if (style === 'bulleted' || style === 'dashed' || style === 'checklist') {
          const className = style === 'bulleted' ? '' : `nt-${style}`;
          // Choosing the style a list already has turns the list off, as the toolbar button does in Notes.
          if (list && list.tagName === 'UL' && list.className === className) {
            leaveList();
            return;
          }
          if (listKind !== 'bulleted') toggleList(el, 'ul');
          const ul = closestIn(el, caretNode(), 'ul');
          if (!ul) return;
          ul.className = className;
          ul.querySelectorAll('li').forEach((li) => {
            if (style === 'checklist') li.dataset.checked ??= 'false';
            else delete li.dataset.checked;
          });
          return;
        }
        leaveList();
        formatBlock(el, style);
      }),

    insertTable: () =>
      withCaret((el) => {
        const row = '<tr><td><br></td><td><br></td></tr>';
        insertHTML(el, `<table data-new><tbody>${row}${row}</tbody></table><div><br></div>`);
        // The caret goes into the first cell, ready to type, as it does in Notes.
        const table = el.querySelector<HTMLElement>('table[data-new]');
        table?.removeAttribute('data-new');
        const cell = table?.querySelector('td');
        if (cell) window.getSelection()?.collapse(cell, 0);
      }),

    insertImage: (src) =>
      withCaret((el) => {
        insertHTML(el, `<img src="${src.replace(/"/g, '&quot;')}" alt=""><div><br></div>`);
      }),
  };
  useImperativeHandle(ref, () => api);

  const onInput = (e: React.FormEvent<HTMLDivElement>) => {
    const el = e.currentTarget;
    const inputType = (e.nativeEvent as InputEvent).inputType;

    // Whatever is typed first is the title: keep the first block a heading.
    if (!el.firstElementChild || el.firstChild?.nodeType === Node.TEXT_NODE) {
      if (!el.textContent) {
        el.innerHTML = '<h1><br></h1>';
        window.getSelection()?.collapse(el.firstChild, 0);
      } else formatBlock(el, 'h1');
    }

    if (inputType === 'insertParagraph') {
      const node = caretNode();
      // Return after a heading starts body text, not another heading.
      const heading = closestIn(el, node, 'h1, h2, h3');
      if (heading && !heading.textContent && heading.previousElementSibling?.matches('h1, h2, h3')) {
        formatBlock(el, 'div');
      }
      // A new checklist item starts unchecked, whatever the one above it was.
      const item = closestIn(el, node, '.nt-checklist > li');
      if (item) item.dataset.checked = 'false';
    }
    commit();
  };

  const onPaste = (e: React.ClipboardEvent<HTMLDivElement>) => {
    // Rich text keeps its structure (headings, lists, bold) and nothing else; see sanitizePastedHTML.
    e.preventDefault();
    const el = e.currentTarget;
    const html = e.clipboardData.getData('text/html');
    const clean = html ? sanitizePastedHTML(html) : '';
    if (clean) insertHTML(el, clean);
    else insertText(el, e.clipboardData.getData('text/plain'));
    commit();
  };

  /** Notes' own style shortcuts. The browser keeps some of them for itself; the Aa menu always works. */
  const onKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (!editable || !e.metaKey || !e.shiftKey || e.altKey) return;
    const style = STYLE_KEYS[e.key.toLowerCase()];
    if (!style) return;
    e.preventDefault();
    api.setStyle(style);
  };

  const onMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    const item = (e.target as HTMLElement).closest<HTMLElement>('.nt-checklist > li');
    if (!item || !editable) return;
    // The checkbox is drawn in the item's leading gutter.
    if (e.clientX - item.getBoundingClientRect().left > 26) return;
    e.preventDefault();
    item.dataset.checked = item.dataset.checked === 'true' ? 'false' : 'true';
    if (!prefersReducedMotion()) {
      item.animate([{ transform: 'scale(0.8)' }, { transform: 'none' }], {
        pseudoElement: '::before',
        duration: SPRING.bouncy.duration,
        easing: SPRING.bouncy.easing,
      });
    }
    commit();
  };

  return (
    <div
      ref={elRef}
      className="nt-doc"
      contentEditable={editable}
      suppressContentEditableWarning
      role="textbox"
      aria-multiline="true"
      aria-label={note.title || 'New Note'}
      aria-readonly={!editable}
      spellCheck={false}
      onInput={onInput}
      onKeyDown={onKeyDown}
      onPaste={onPaste}
      onMouseDown={onMouseDown}
    />
  );
};
