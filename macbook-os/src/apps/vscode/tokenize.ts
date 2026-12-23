import { Language } from './workspace';

/** Token classes map one-to-one onto the Dark+ / Light+ scopes styled in vscode.css. */
export type TokenType =
  | 'plain'
  | 'comment'
  | 'doctag'
  | 'string'
  | 'escape'
  | 'number'
  | 'keyword'
  | 'control'
  | 'type'
  | 'function'
  | 'variable'
  | 'constant'
  | 'property'
  | 'heading'
  | 'bold'
  | 'quote'
  | 'marker'
  | 'b0'
  | 'b1'
  | 'b2';

export interface Token {
  type: TokenType;
  text: string;
}

/** What carries from one line to the next. */
interface LineState {
  inBlockComment: boolean;
  /** Bracket nesting depth, for bracket pair colourisation. */
  depth: number;
}

interface CodeGrammar {
  control: Set<string>;
  keyword: Set<string>;
  primitive: RegExp;
  /** Words after which the next identifier names a type (contract Foo, struct Bar). */
  typeIntro: Set<string>;
  /** Words after which the next identifier names a function. */
  fnIntro: Set<string>;
  blockComments: boolean;
  /** Identifiers followed by `::` are namespaces (Cairo paths). */
  paths: boolean;
}

const words = (list: string) => new Set(list.split(' '));

const SOLIDITY: CodeGrammar = {
  control: words(
    'if else for while do break continue return try catch revert emit throw import from as using new delete assembly unchecked pragma',
  ),
  keyword: words(
    'contract interface library abstract function modifier event error struct enum mapping constructor fallback receive ' +
      'public private internal external pure view payable constant immutable virtual override memory storage calldata ' +
      'indexed anonymous returns solidity is true false this super type',
  ),
  primitive: /^(?:u?int(?:\d{1,3})?|bytes(?:\d{1,2})?|u?fixed|address|bool|string|byte)$/,
  typeIntro: words('contract interface library struct enum error event is new'),
  fnIntro: words('function modifier'),
  blockComments: true,
  paths: false,
};

const CAIRO: CodeGrammar = {
  control: words('if else match loop while for in break continue return'),
  keyword: words(
    'fn mod trait impl struct enum use pub let mut ref const self super crate of type extern nopanic implicits as true false',
  ),
  primitive: /^(?:felt252|u8|u16|u32|u64|u128|u256|usize|i8|i16|i32|i64|i128|bool|bytes31|ByteArray)$/,
  typeIntro: words('trait impl struct enum mod'),
  fnIntro: words('fn'),
  blockComments: false,
  paths: true,
};

const BRACKETS: Record<string, 1 | -1> = { '(': 1, '[': 1, '{': 1, ')': -1, ']': -1, '}': -1 };
const bracketType = (depth: number) => `b${((depth % 3) + 3) % 3}` as TokenType;

/** Split a comment into prose and NatSpec / doc tags (`@notice`, `@dev`). */
function pushComment(out: Token[], text: string) {
  const parts = text.split(/(@[A-Za-z]+)/);
  parts.forEach((part, i) => {
    if (part) out.push({ type: i % 2 ? 'doctag' : 'comment', text: part });
  });
}

function tokenizeCodeLine(line: string, g: CodeGrammar, state: LineState): Token[] {
  const out: Token[] = [];
  let i = 0;
  /** The last word seen, to classify the identifier that follows it. */
  let prevWord = '';
  const push = (type: TokenType, text: string) => {
    const last = out[out.length - 1];
    if (last && last.type === type && type === 'plain') last.text += text;
    else out.push({ type, text });
  };

  while (i < line.length) {
    if (state.inBlockComment) {
      const end = line.indexOf('*/', i);
      const stop = end === -1 ? line.length : end + 2;
      pushComment(out, line.slice(i, stop));
      state.inBlockComment = end === -1;
      i = stop;
      continue;
    }
    const ch = line[i];
    const rest = line.slice(i);

    if (ch === ' ' || ch === '\t') {
      const m = /^[ \t]+/.exec(rest)!;
      push('plain', m[0]);
      i += m[0].length;
      continue;
    }
    if (rest.startsWith('//')) {
      pushComment(out, rest);
      break;
    }
    if (g.blockComments && rest.startsWith('/*')) {
      const end = line.indexOf('*/', i + 2);
      const stop = end === -1 ? line.length : end + 2;
      pushComment(out, line.slice(i, stop));
      state.inBlockComment = end === -1;
      i = stop;
      continue;
    }
    if (ch === '"' || ch === "'") {
      let j = i + 1;
      while (j < line.length && line[j] !== ch) j += line[j] === '\\' ? 2 : 1;
      push('string', line.slice(i, Math.min(j + 1, line.length)));
      i = Math.min(j + 1, line.length);
      prevWord = '';
      continue;
    }
    const num = /^(?:0x[0-9a-fA-F_]+|\d[\d_]*(?:\.\d+)*(?:e\d+)?)/.exec(rest);
    if (num && !/[A-Za-z_$]/.test(line[i - 1] ?? '')) {
      push('number', num[0]);
      i += num[0].length;
      prevWord = '';
      continue;
    }
    const ident = /^[A-Za-z_$][\w$]*/.exec(rest);
    if (ident) {
      const word = ident[0];
      const after = line.slice(i + word.length);
      let type: TokenType;
      if (g.control.has(word)) type = 'control';
      else if (g.keyword.has(word)) type = 'keyword';
      else if (g.primitive.test(word)) type = g === SOLIDITY ? 'keyword' : 'type';
      else if (g.fnIntro.has(prevWord)) type = 'function';
      else if (g.typeIntro.has(prevWord)) type = 'type';
      else if (g.paths && after.startsWith('::')) type = 'type';
      else if (/^\s*\(/.test(after)) type = /^[A-Z]/.test(word) ? 'type' : 'function';
      else if (/^[A-Z][A-Z0-9_]*$/.test(word) && word.length > 1) type = 'constant';
      else if (/^[A-Z]/.test(word)) type = 'type';
      else type = 'variable';
      push(type, word);
      prevWord = word;
      i += word.length;
      continue;
    }
    if (ch in BRACKETS) {
      if (BRACKETS[ch] === 1) push(bracketType(state.depth++), ch);
      else push(bracketType(--state.depth), ch);
      i += 1;
      continue;
    }
    push('plain', ch);
    i += 1;
  }
  return out;
}

function tokenizeJsonLine(line: string, state: LineState): Token[] {
  const out: Token[] = [];
  const re = /("(?:[^"\\]|\\.)*"?)(\s*:)?|(-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)|\b(true|false|null)\b|([{}[\]])|(\s+)|(.)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(line))) {
    if (m[1]) {
      out.push({ type: m[2] ? 'property' : 'string', text: m[1] });
      if (m[2]) out.push({ type: 'plain', text: m[2] });
    } else if (m[3]) out.push({ type: 'number', text: m[3] });
    else if (m[4]) out.push({ type: 'keyword', text: m[4] });
    else if (m[5]) {
      if (BRACKETS[m[5]] === 1) out.push({ type: bracketType(state.depth++), text: m[5] });
      else out.push({ type: bracketType(--state.depth), text: m[5] });
    } else out.push({ type: 'plain', text: m[6] ?? m[7] });
  }
  return out;
}

function tokenizeMarkdownLine(line: string): Token[] {
  if (/^#{1,6}\s/.test(line)) return [{ type: 'heading', text: line }];
  if (/^>\s?/.test(line)) return [{ type: 'quote', text: line }];
  const out: Token[] = [];
  const list = /^(\s*)([-*+]|\d+\.)(\s)/.exec(line);
  let rest = line;
  if (list) {
    out.push({ type: 'plain', text: list[1] }, { type: 'marker', text: list[2] }, { type: 'plain', text: list[3] });
    rest = line.slice(list[0].length);
  }
  rest.split(/(\*\*[^*]+\*\*)/).forEach((part, i) => {
    if (part) out.push({ type: i % 2 ? 'bold' : 'plain', text: part });
  });
  return out;
}

/** Tokenize a whole document, one token list per line. */
export function tokenize(content: string, language: Language): Token[][] {
  const state: LineState = { inBlockComment: false, depth: 0 };
  return content.split('\n').map((line) => {
    switch (language) {
      case 'solidity':
        return tokenizeCodeLine(line, SOLIDITY, state);
      case 'cairo':
        return tokenizeCodeLine(line, CAIRO, state);
      case 'json':
        return tokenizeJsonLine(line, state);
      case 'markdown':
        return tokenizeMarkdownLine(line);
    }
  });
}

export interface OutlineSymbol {
  name: string;
  kind: 'class' | 'function' | 'event' | 'field' | 'key';
  line: number;
  depth: number;
}

/** A small symbol outline: the declarations a reader would jump between. */
export function outline(content: string, language: Language): OutlineSymbol[] {
  const symbols: OutlineSymbol[] = [];
  content.split('\n').forEach((line, index) => {
    const indent = /^\s*/.exec(line)![0].length;
    let m: RegExpExecArray | null;
    if (language === 'solidity' || language === 'cairo') {
      if ((m = /^\s*(?:pub\s+)?(?:abstract\s+)?(contract|interface|library|trait|mod|struct|enum|impl)\s+([A-Za-z_]\w*)/.exec(line)))
        symbols.push({ name: m[2], kind: 'class', line: index, depth: indent ? 1 : 0 });
      else if ((m = /^\s*(?:function|fn)\s+([A-Za-z_]\w*)/.exec(line)))
        symbols.push({ name: m[1], kind: 'function', line: index, depth: 1 });
      else if ((m = /^\s*(?:error|event)\s+([A-Za-z_]\w*)/.exec(line)))
        symbols.push({ name: m[1], kind: 'event', line: index, depth: 1 });
      else if (language === 'solidity' && (m = /^\s{4}[\w.[\]]+\s+(?:(?:public|private|internal|constant|immutable)\s+)+([A-Za-z_]\w*)/.exec(line)))
        symbols.push({ name: m[1], kind: 'field', line: index, depth: 1 });
    } else if (language === 'json') {
      if ((m = /^(\s*)"([^"]+)"\s*:/.exec(line)) && m[1].length <= 2)
        symbols.push({ name: m[2], kind: 'key', line: index, depth: 0 });
    } else if ((m = /^(#{1,6})\s+(.*)$/.exec(line))) {
      symbols.push({ name: m[2], kind: 'key', line: index, depth: m[1].length - 1 });
    }
  });
  return symbols;
}
