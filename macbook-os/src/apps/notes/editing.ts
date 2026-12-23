/**
 * The editing commands the Notes editor needs, on top of contentEditable.
 *
 * `document.execCommand` does the work where the browser still has it (it keeps
 * the native undo stack). It is deprecated, so every command here also has a
 * plain DOM fallback: a browser without it still gets titles, lists, tables,
 * images and paste, just without undo for those steps.
 */

const BLOCK_TAGS = /^(DIV|P|H[1-6]|UL|OL|PRE|TABLE|BLOCKQUOTE)$/;

function nativeExec(command: string, value?: string): boolean {
  try {
    return typeof document.execCommand === 'function' && document.execCommand(command, false, value);
  } catch {
    return false;
  }
}

const currentRange = (root: HTMLElement): Range | null => {
  const selection = window.getSelection();
  if (!selection || selection.rangeCount === 0) return null;
  const range = selection.getRangeAt(0);
  return root.contains(range.commonAncestorContainer) ? range : null;
};

function placeCaret(node: Node, atEnd = true) {
  const range = document.createRange();
  range.selectNodeContents(node);
  range.collapse(!atEnd);
  const selection = window.getSelection();
  selection?.removeAllRanges();
  selection?.addRange(range);
}

/** The child of `root` the caret is in: a paragraph, heading, list or table. */
function topBlock(root: HTMLElement, range: Range | null): HTMLElement | null {
  if (!range) return null;
  const node = range.startContainer;
  // A caret set on the editor itself sits between two blocks: take the one before it.
  if (node === root) {
    const before = root.childNodes[Math.max(0, range.startOffset - 1)];
    return before instanceof HTMLElement ? before : null;
  }
  let el = node instanceof HTMLElement ? node : node.parentElement;
  while (el && el !== root && el.parentElement !== root) el = el.parentElement;
  return el && el !== root && root.contains(el) ? el : null;
}

const isContainer = (el: Element) => /^(UL|OL|TABLE|TBODY|TR)$/.test(el.tagName);

/** Put the caret at the end of the last place text can go inside `node` (the last list item, not the list). */
function placeCaretInside(node: Node) {
  let target = node;
  while (target instanceof Element && isContainer(target) && target.lastElementChild) target = target.lastElementChild;
  placeCaret(target);
}

export function insertHTML(root: HTMLElement, html: string) {
  if (nativeExec('insertHTML', html)) return;
  const range = currentRange(root) ?? (placeCaret(root), currentRange(root));
  if (!range) return;
  range.deleteContents();
  const fragment = range.createContextualFragment(html);
  const last = fragment.lastChild;
  const block = topBlock(root, range);
  const blocks = [...fragment.children].some((child) => BLOCK_TAGS.test(child.tagName));
  if (blocks && block && !isContainer(block)) {
    // Blocks go beside the caret's paragraph, never inside it; an empty paragraph makes way for them.
    if (!block.textContent && !block.querySelector('img')) block.replaceWith(fragment);
    else block.after(fragment);
  } else {
    range.insertNode(fragment);
  }
  if (last) placeCaretInside(last);
}

export function insertText(root: HTMLElement, text: string) {
  if (nativeExec('insertText', text)) return;
  const escape = (line: string) => line.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  insertHTML(root, text.split(/\r?\n/).map(escape).join('<br>'));
}

/** Turn the caret's block into a heading, body text or monostyled text. */
export function formatBlock(root: HTMLElement, tag: 'h1' | 'h2' | 'h3' | 'div' | 'pre') {
  if (nativeExec('formatBlock', tag)) return;
  const block = topBlock(root, currentRange(root));
  const next = document.createElement(tag);
  if (!block) {
    next.append(...root.childNodes);
    root.append(next);
  } else if (block.tagName === 'UL' || block.tagName === 'OL' || block.tagName === 'TABLE') {
    return;
  } else {
    next.append(...block.childNodes);
    block.replaceWith(next);
  }
  if (!next.firstChild) next.append(document.createElement('br'));
  placeCaret(next);
}

/** Make the caret's block a list, or turn the list it is in back into body text. */
export function toggleList(root: HTMLElement, tag: 'ul' | 'ol') {
  if (nativeExec(tag === 'ol' ? 'insertOrderedList' : 'insertUnorderedList')) return;
  const block = topBlock(root, currentRange(root));
  if (block && (block.tagName === 'UL' || block.tagName === 'OL')) {
    const lines = [...block.children].map((item) => {
      const line = document.createElement('div');
      line.append(...item.childNodes);
      if (!line.firstChild) line.append(document.createElement('br'));
      return line;
    });
    block.replaceWith(...lines);
    if (lines.length) placeCaret(lines[lines.length - 1]);
    return;
  }
  const list = document.createElement(tag);
  const item = document.createElement('li');
  list.append(item);
  if (block && block.tagName !== 'TABLE') {
    item.append(...block.childNodes);
    block.replaceWith(list);
  } else {
    root.append(list);
  }
  if (!item.firstChild) item.append(document.createElement('br'));
  placeCaret(item);
}

/**
 * Browsers nest what they insert inside the paragraph the caret was in
 * (`<div><ul>…</ul><div>next</div></div>`). Lift those blocks back to the top
 * level, so a note stays a flat run of headings, paragraphs, lists and tables.
 */
export function flattenBlocks(root: HTMLElement) {
  const wrappers = [...root.children].filter(
    (child) => child.tagName === 'DIV' && [...child.children].some((c) => BLOCK_TAGS.test(c.tagName)),
  );
  if (!wrappers.length) return;

  // Moving a node resets a caret inside it, so note where it was and put it back.
  const selection = window.getSelection();
  const anchor = selection && selection.rangeCount && root.contains(selection.anchorNode) ? selection.anchorNode : null;
  const offset = selection?.anchorOffset ?? 0;

  wrappers.forEach((wrapper) => {
    const lifted = document.createDocumentFragment();
    let run: HTMLDivElement | null = null;
    [...wrapper.childNodes].forEach((node) => {
      if (node instanceof HTMLElement && BLOCK_TAGS.test(node.tagName)) {
        run = null;
        lifted.append(node);
        return;
      }
      if (!run) {
        // Whitespace between blocks is not a paragraph of its own.
        if (node.nodeType === Node.TEXT_NODE && !node.textContent?.trim()) return;
        run = document.createElement('div');
        lifted.append(run);
      }
      run.append(node);
    });
    wrapper.replaceWith(lifted);
  });

  if (anchor && root.contains(anchor)) {
    try {
      selection?.collapse(anchor, Math.min(offset, anchor.nodeType === Node.TEXT_NODE ? (anchor.textContent?.length ?? 0) : anchor.childNodes.length));
    } catch {
      /* the caret's node no longer takes that offset: leave the caret where the browser put it */
    }
  }
}

// ── Paste ─────────────────────────────────────────────────────────────────────

/** What a pasted element becomes. Anything not listed is unwrapped: its text stays, its tag goes. */
const KEEP: Record<string, string> = {
  H1: 'h1', H2: 'h2', H3: 'h3', H4: 'h3', H5: 'h3', H6: 'h3',
  P: 'div', DIV: 'div', BLOCKQUOTE: 'div', PRE: 'pre',
  UL: 'ul', OL: 'ol', LI: 'li',
  TABLE: 'table', TBODY: 'tbody', THEAD: 'tbody', TFOOT: 'tbody', TR: 'tr', TD: 'td', TH: 'td',
  B: 'b', STRONG: 'b', I: 'i', EM: 'i', U: 'u', S: 's', STRIKE: 's', DEL: 's', CODE: 'code', BR: 'br', A: 'a',
};

/** Dropped with everything inside them. */
const DROP = /^(SCRIPT|STYLE|META|LINK|HEAD|TITLE|IFRAME|OBJECT|EMBED|SVG|MATH|IMG|PICTURE|VIDEO|AUDIO|CANVAS|NOSCRIPT|TEMPLATE|INPUT|BUTTON|SELECT|TEXTAREA)$/;

const SAFE_HREF = /^(https?:|mailto:)/i;

function cleanInto(source: Node, target: Node, doc: Document) {
  source.childNodes.forEach((node) => {
    if (node.nodeType === Node.TEXT_NODE) {
      target.appendChild(doc.createTextNode(node.textContent ?? ''));
      return;
    }
    if (!(node instanceof Element) || DROP.test(node.tagName.toUpperCase())) return;
    const tag = KEEP[node.tagName.toUpperCase()];
    if (!tag) {
      cleanInto(node, target, doc);
      return;
    }
    // A fresh element: no attribute, inline style, class or event handler survives the paste.
    const clean = doc.createElement(tag);
    if (tag === 'a') {
      const href = node.getAttribute('href') ?? '';
      if (!SAFE_HREF.test(href)) {
        cleanInto(node, target, doc);
        return;
      }
      clean.setAttribute('href', href);
      clean.setAttribute('target', '_blank');
      clean.setAttribute('rel', 'noopener noreferrer');
    }
    cleanInto(node, clean, doc);
    target.appendChild(clean);
  });
}

/**
 * Reduce pasted rich text to the structure a note can hold: headings,
 * paragraphs, lists, tables, bold / italic / underline and safe links. Fonts,
 * colours, sizes, scripts, images and every attribute are dropped.
 */
export function sanitizePastedHTML(html: string): string {
  // Parsed into an inert document: nothing in it runs or loads.
  const parsed = new DOMParser().parseFromString(html, 'text/html');
  const out = parsed.createElement('div');
  cleanInto(parsed.body, out, parsed);
  return out.innerHTML.trim();
}
