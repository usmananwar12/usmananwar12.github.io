/**
 * Spotlight's inline calculator. A small recursive-descent parser, so nothing
 * the visitor types is ever handed to eval().
 *
 *   expr   := term (('+' | '-') term)*
 *   term   := factor (('*' | '/' | '%') factor)*
 *   factor := unary ('^' factor)?            (right associative)
 *   unary  := ('-' | '+') unary | postfix
 *   postfix:= primary '%'?                   (12% = 0.12, when not followed by an operand)
 *   primary:= number | constant | fn '(' expr ')' | '(' expr ')'
 */

const FUNCTIONS: Record<string, (x: number) => number> = {
  sqrt: Math.sqrt,
  abs: Math.abs,
  sin: Math.sin,
  cos: Math.cos,
  tan: Math.tan,
  ln: Math.log,
  log: Math.log10,
  round: Math.round,
  floor: Math.floor,
  ceil: Math.ceil,
};

const CONSTANTS: Record<string, number> = {
  pi: Math.PI,
  π: Math.PI,
  e: Math.E,
};

class Parser {
  private pos = 0;
  /** True once the expression used an operator or a function: a bare number is not a sum. */
  hasOperation = false;

  constructor(private readonly src: string) {}

  parse(): number {
    const value = this.expr();
    this.skipSpace();
    if (this.pos < this.src.length) throw new Error('trailing input');
    return value;
  }

  private skipSpace() {
    while (this.src[this.pos] === ' ') this.pos++;
  }

  private peek(): string {
    this.skipSpace();
    return this.src[this.pos] ?? '';
  }

  private take(ch: string): boolean {
    if (this.peek() !== ch) return false;
    this.pos++;
    return true;
  }

  private expr(): number {
    let value = this.term();
    for (;;) {
      if (this.take('+')) value += this.term();
      else if (this.take('-')) value -= this.term();
      else return value;
      this.hasOperation = true;
    }
  }

  private term(): number {
    let value = this.factor();
    for (;;) {
      if (this.take('*')) value *= this.factor();
      else if (this.take('/')) value /= this.factor();
      else if (this.peek() === '%' && this.startsOperand(this.pos + 1)) {
        this.pos++;
        value %= this.factor();
      } else if (this.peek() === '(') {
        // Implicit multiplication: 2(3+4)
        value *= this.factor();
      } else return value;
      this.hasOperation = true;
    }
  }

  private factor(): number {
    const base = this.unary();
    if (this.take('^')) {
      this.hasOperation = true;
      return Math.pow(base, this.factor());
    }
    return base;
  }

  private unary(): number {
    if (this.take('-')) return -this.unary();
    if (this.take('+')) return this.unary();
    return this.postfix();
  }

  private postfix(): number {
    const value = this.primary();
    if (this.peek() === '%' && !this.startsOperand(this.pos + 1)) {
      this.pos++;
      this.hasOperation = true;
      return value / 100;
    }
    return value;
  }

  /** Is there a number, a name or an opening bracket at `index` (after spaces)? */
  private startsOperand(index: number): boolean {
    let i = index;
    while (this.src[i] === ' ') i++;
    return /[\d.(a-zπ]/.test(this.src[i] ?? '');
  }

  private primary(): number {
    this.skipSpace();
    if (this.take('(')) {
      const value = this.expr();
      // A missing closing bracket is forgiven, as Spotlight does while you are still typing.
      this.take(')');
      return value;
    }

    const number = /^(\d+\.?\d*|\.\d+)/.exec(this.src.slice(this.pos));
    if (number) {
      this.pos += number[0].length;
      return Number(number[0]);
    }

    const name = /^[a-zπ]+/.exec(this.src.slice(this.pos));
    if (name) {
      const fn = FUNCTIONS[name[0]];
      if (fn) {
        this.pos += name[0].length;
        if (!this.take('(')) throw new Error('function needs an argument');
        const arg = this.expr();
        this.take(')');
        this.hasOperation = true;
        return fn(arg);
      }
      if (name[0] in CONSTANTS) {
        this.pos += name[0].length;
        return CONSTANTS[name[0]];
      }
    }
    throw new Error('unexpected input');
  }
}

export interface Calculation {
  /** The expression as typed, tidied for display: `12 × 7.5`. */
  expression: string;
  /** The formatted answer: `90`. */
  result: string;
}

function formatResult(value: number): string {
  const abs = Math.abs(value);
  if (abs !== 0 && (abs >= 1e15 || abs < 1e-9)) {
    return value.toExponential(6).replace(/\.?0+e/, 'e').replace('e+', 'e');
  }
  // Ten significant digits hides binary floating-point dust (0.1 + 0.2).
  const rounded = Number(value.toPrecision(10));
  return rounded.toLocaleString('en-US', { maximumFractionDigits: 9 });
}

function formatExpression(src: string): string {
  return src
    .replace(/\s+/g, '')
    .replace(/\*/g, ' × ')
    .replace(/\//g, ' ÷ ')
    .replace(/\+/g, ' + ')
    .replace(/(?<=[\d)%a-zπ])-/g, ' − ')
    .replace(/\^/g, ' ^ ')
    .replace(/^-/, '−')
    .replace(/([(×÷+−^] ?)-/g, '$1−')
    .trim();
}

/** Evaluate what the visitor typed, or return null if it is not arithmetic. */
export function calculate(query: string): Calculation | null {
  const src = query
    .trim()
    .toLowerCase()
    .replace(/[×x](?=\s*[\d.(])/g, '*')
    .replace(/÷/g, '/')
    .replace(/−/g, '-')
    .replace(/,(?=\d{3}\b)/g, '')
    .replace(/=\s*$/, '');
  if (!src || !/\d|pi|π/.test(src)) return null;

  try {
    const parser = new Parser(src);
    const value = parser.parse();
    if (!parser.hasOperation || !Number.isFinite(value)) return null;
    return { expression: formatExpression(src), result: formatResult(value) };
  } catch {
    return null;
  }
}
