export interface PreprocessOptions {
  /**
   * Whether accents/decorations (\hat, \bar, \vec, \dot, etc.) distinguish symbols.
   * If false, decorators are stripped (e.g. \hat{R} -> R).
   * Default: true.
   */
  accentsMatter?: boolean;

  /**
   * Whether Greek letter variants (\epsilon vs \varepsilon, \phi vs \varphi, \theta vs \vartheta)
   * are unified to a standard variant.
   * Default: true.
   */
  greekVariantsEqual?: boolean;

  /**
   * Known unit names or custom unit recognizer.
   * If specified or matched against default SI/common scientific units,
   * \mathrm{...} or \text{...} wrapping these units will be preserved.
   */
  preservedUnits?: string[];

  /**
   * Keep \times distinct from \cdot (needed for vector cross products).
   * Default: false.
   */
  keepTimes?: boolean;

  /**
   * Treat a comma between two ASCII digits (e.g. `1,5`) as a decimal point
   * unless inside a function argument list such as `f(1,5)`.
   * Default: false.
   */
  decimalComma?: boolean;
}

const DEFAULT_PRESERVED_UNITS = new Set([
  // Base SI & common derived units
  'm', 's', 'kg', 'g', 'mg', 'km', 'cm', 'mm', 'nm', 'pm',
  'J', 'kJ', 'MJ', 'W', 'kW', 'MW',
  'Pa', 'kPa', 'MPa', 'bar', 'atm', 'torr', 'mmHg',
  'mV', 'kV', 'mA', 'C', 'F', 'H', 'Hz', 'kHz', 'MHz', 'GHz',
  'mol', 'kmol', 'mmol',
  'K', 'degC', 'deg', 'rad',
  'L', 'mL', 'dL',
  'cal', 'kcal', 'eV', 'keV', 'MeV', 'GeV',
  'ohm', 'Omega',
]);

const GREEK_COMMAND_NAMES = new Set([
  'alpha', 'beta', 'gamma', 'delta', 'epsilon', 'varepsilon', 'zeta', 'eta', 'theta', 'vartheta',
  'iota', 'kappa', 'lambda', 'mu', 'nu', 'xi', 'pi', 'varpi', 'rho', 'varrho',
  'sigma', 'varsigma', 'tau', 'upsilon', 'phi', 'varphi', 'chi', 'psi', 'omega',
  'Gamma', 'Delta', 'Theta', 'Lambda', 'Xi', 'Pi', 'Sigma', 'Upsilon', 'Phi', 'Psi', 'Omega',
]);

const KNOWN_FUNCTION_NAMES = new Set([
  'sin', 'cos', 'tan', 'sec', 'csc', 'cot',
  'arcsin', 'arccos', 'arctan', 'asin', 'acos', 'atan',
  'sinh', 'cosh', 'tanh', 'coth', 'sech', 'csch',
  'asinh', 'acosh', 'atanh',
  'ln', 'log', 'lg', 'exp', 'sqrt', 'abs',
  'max', 'min', 'sgn', 'sign', 'floor', 'ceil', 'round',
  'mod', 'gcd', 'lcm', 'det', 'dim', 'ker', 'deg', 'tr',
  'lim', 'sup', 'inf', 'arg', 'Re', 'Im', 'Pr', 'hom', 'erf', 'erfc',
]);

function isEscapedAt(str: string, index: number): boolean {
  let backslashes = 0;
  for (let k = index - 1; k >= 0 && str[k] === '\\'; k--) {
    backslashes += 1;
  }
  return backslashes % 2 === 1;
}

function findMatchingBraceStart(str: string, closeIdx: number): number {
  let depth = 0;
  for (let k = closeIdx; k >= 0; k--) {
    if (isEscapedAt(str, k)) continue;
    if (str[k] === '}') depth += 1;
    else if (str[k] === '{') {
      depth -= 1;
      if (depth === 0) return k;
    }
  }
  return -1;
}

function stripSubSupSuffix(str: string): string {
  let s = str.trimEnd();
  for (let pass = 0; pass < 2; pass++) {
    const subSupBrace = /^(.*)(?:_|\^)\s*\{[^{}]*\}\s*$/.exec(s);
    if (subSupBrace) {
      s = subSupBrace[1].trimEnd();
      continue;
    }
    const subSupSimple = /^(.*)(?:_|\^)\s*-?[0-9a-zA-Z]+\s*$/.exec(s);
    if (subSupSimple) {
      s = subSupSimple[1].trimEnd();
      continue;
    }
    break;
  }
  return s;
}

function endsWithFunctionBase(before: string): boolean {
  const base = stripSubSupSuffix(before);
  if (/\\operatorname\s*\{[^{}]+\}$/.test(base)) return true;
  const wordMatch = /([a-zA-Z]+)$/.exec(base);
  if (!wordMatch) return false;
  return KNOWN_FUNCTION_NAMES.has(wordMatch[1]);
}

/**
 * Inserts explicit `\cdot` before parenthesized factors such as `m(v_2 - v_1)`
 * while leaving function calls like `\sin(x)`, `\sin^2(x)`, or `log_2(x)` untouched.
 */
export function insertImplicitProduct(input: string): string {
  let out = '';
  let last = 0;
  for (let i = 0; i < input.length; i++) {
    if (input[i] !== '(' || isEscapedAt(input, i)) continue;
    const before = input.slice(0, i).trimEnd();
    if (!before || endsWithFunctionBase(before)) continue;
    let insert = false;
    const tailChar = before[before.length - 1];
    if (tailChar === '}') {
      const openIdx = findMatchingBraceStart(before, before.length - 1);
      if (openIdx >= 0) {
        const prefix = before.slice(0, openIdx).trimEnd();
        const isMacroPrefix = /\\(?:operatorname|text|mathrm)$/.test(prefix);
        if (!isMacroPrefix) {
          insert = true;
        }
      }
    } else if (/[0-9]/.test(tailChar)) {
      insert = true;
    } else if (/[a-zA-Z]/.test(tailChar)) {
      const wordMatch = /([a-zA-Z]+)$/.exec(before);
      if (wordMatch) {
        const word = wordMatch[1];
        const wordStart = before.length - word.length;
        const hasBackslash = wordStart > 0 && before[wordStart - 1] === '\\' && !isEscapedAt(before, wordStart - 1);
        insert = hasBackslash ? GREEK_COMMAND_NAMES.has(word) : !KNOWN_FUNCTION_NAMES.has(word);
      }
    }
    if (insert) {
      out += input.slice(last, before.length) + ' \\cdot ';
      last = i;
    }
  }
  return out + input.slice(last);
}

/**
 * Normalizes and preprocesses a LaTeX math string before AST parsing or equality checking.
 */
export function preprocessLatex(input: string, options: PreprocessOptions = {}): string {
  const accentsMatter = options.accentsMatter ?? true;
  const greekVariantsEqual = options.greekVariantsEqual ?? true;
  const preservedUnits = new Set([
    ...DEFAULT_PRESERVED_UNITS,
    ...(options.preservedUnits ?? []),
  ]);

  if (!input) return '';

  let s = input;

  // 1. Normalize line endings and strip comments (% to end of line)
  s = s.replace(/\r\n|\r/g, '\n');
  s = s.replace(/(^|[^\\])%.*$/gm, '$1');

  // Convert LaTeX spaces like '\ ', '\;', '\,', '\!' to normal space
  s = s.replace(/\\([,;! ])/g, ' ');

  // 2. Convert \dfrac and \tfrac to \frac
  s = s.replace(/\\(?:dfrac|tfrac)(?![a-zA-Z])/g, '\\frac');

  // 3. Standardize \left and \right delimiters and sizing commands
  // Remove invisible delimiters \left. and \right.
  s = s.replace(/\\left\./g, '');
  s = s.replace(/\\right\./g, '');

  // Normalize delimiters: \left( \right) -> ( ), etc.
  s = s.replace(/\\left\s*([()[\]|]|\\[{}|])/g, '$1');
  s = s.replace(/\\right\s*([()[\]|]|\\[{}|])/g, '$1');

  // Strip sizing commands like \bigl, \bigr, \Big, \bigg, etc.
  s = s.replace(/\\(?:big|Big|bigg|Bigg)[lrm]?\s*([()[\]|]|\\[{}|])/g, '$1');

  // Normalize decimal commas (e.g. 1,5 -> 1.5) outside function calls such as f(1,5)
  if (options.decimalComma) {
    s = replaceDecimalCommas(s);
  }

  // 4. Normalize inequalities
  s = s.replace(/\\le(?![a-zA-Z])/g, '\\leq');
  s = s.replace(/\\ge(?![a-zA-Z])/g, '\\geq');

  // 5. Greek variant unification (\epsilon vs \varepsilon, \phi vs \varphi, \theta vs \vartheta, etc.)
  if (greekVariantsEqual) {
    s = s.replace(/\\varepsilon(?![a-zA-Z])/g, '\\epsilon');
    s = s.replace(/\\varphi(?![a-zA-Z])/g, '\\phi');
    s = s.replace(/\\vartheta(?![a-zA-Z])/g, '\\theta');
    s = s.replace(/\\varpi(?![a-zA-Z])/g, '\\pi');
    s = s.replace(/\\varrho(?![a-zA-Z])/g, '\\rho');
    s = s.replace(/\\varsigma(?![a-zA-Z])/g, '\\sigma');
  }

  // 6. Transform decorated symbols into distinct identifiers (\hat{R} -> R__hat).
  // If accentsMatter is false, strip decorators instead.
  const decoratorMap: Record<string, string> = {
    hat: 'hat',
    widehat: 'hat',
    bar: 'bar',
    overline: 'bar',
    vec: 'vec',
    dot: 'dot',
    ddot: 'ddot',
    tilde: 'tilde',
    widetilde: 'tilde',
    check: 'check',
    widecheck: 'check',
  };

  for (const dec of Object.keys(decoratorMap)) {
    const pattern = new RegExp(`\\\\${dec}\\s*(?:\\{([^{}]+)\\}|(\\\\[a-zA-Z]+|[a-zA-Z0-9]))`, 'g');
    s = s.replace(pattern, (_, braced, single) => {
      const inner = (braced !== undefined ? braced : single).trim();
      if (!accentsMatter) {
        return inner;
      }
      const suffix = decoratorMap[dec];
      const cleanInner = inner.startsWith('\\') ? inner.slice(1) : inner;
      return `${cleanInner}__${suffix}`;
    });
  }

  // 6b. Rewrite star superscripts (T^*, p^*, \beta^*, p_0^*, \Omega^{(2,2)*}) to valid identifiers
  s = rewriteStarSuperscripts(s);

  // 6c. Guard scalar \Gamma variables (e.g. circulation, diffusivity) when not used as \Gamma(...)
  s = s.replace(/\\Gamma(?![a-zA-Z]|\s*\()/g, 'Gamma__sym');

  // 7. Strip \mathrm and \text wrappers around variables while preserving them for upright unit strings
  s = s.replace(/\\(mathrm|text|operatorname|mathbf|mathit)\s*\{([^{}]+)\}/g, (_match, cmd, content) => {
    const trimmed = content.trim();
    const isUprightUnitCmd = cmd === 'mathrm' || cmd === 'text' || cmd === 'operatorname';
    if (isUprightUnitCmd && isUnitString(trimmed, preservedUnits)) {
      return `\\${cmd}{${trimmed}}`;
    }
    return trimmed;
  });

  // 7b. Insert explicit product before '(' for non-function tokens
  s = insertImplicitProduct(s);

  // 8. Unify multiplication symbols (\cdot, \times, explicit vs implicit where safe)
  if (!options.keepTimes) {
    s = s.replace(/\\times(?![a-zA-Z])/g, '\\cdot');
  }
  s = s.replace(/\s*\*\s*/g, ' \\cdot ');

  // 9. Standardize single token sub/superscript braces (e.g. ^2 -> ^{2})
  s = s.replace(/\^([a-zA-Z0-9])(?![a-zA-Z0-9])/g, '^{$1}');
  s = s.replace(/_([a-zA-Z0-9])(?![a-zA-Z0-9])/g, '_{$1}');

  // 10. Normalize spacing around common operators and symbols
  s = s.replace(/\s*([=+\-*/()[\],|])\s*/g, '$1');
  s = s.replace(/\\\{\s*/g, '\\{');
  s = s.replace(/\s*\\\}/g, '\\}');
  s = s.replace(/\s*\\leq\s*/g, '\\leq ');
  s = s.replace(/\s*\\geq\s*/g, '\\geq ');
  s = s.replace(/\s*\\cdot\s*/g, ' \\cdot ');

  // 11. Normalize general whitespace and trim outer spaces
  s = s.replace(/\s+/g, ' ').trim();

  return s;
}

/**
 * Checks whether a given string in \mathrm{...} or \text{...} represents a unit string.
 */
function isUnitString(str: string, preservedUnits: Set<string>): boolean {
  if (preservedUnits.has(str)) return true;

  // Compound units like 'm/s', 'kg*m/s^2', 'N*m', 'N\cdot m', 'g/mol', etc.
  const parts = str.split(/[/·*.\s^0-9+-]+|\\cdot|\\times/).map((p) => p.trim()).filter(Boolean);
  if (parts.length > 0 && parts.every((p) => preservedUnits.has(p))) {
    return true;
  }

  return false;
}

function rewriteStarSuperscripts(input: string): string {
  let out = input.replace(
    /(\\[a-zA-Z]+|[a-zA-Z][a-zA-Z0-9_]*)\s*(_\s*(?:\{[^{}]+\}|[a-zA-Z0-9]))\s*\^\s*(?:\{\s*(?:\*|\\ast)\s*\}|\*|\\ast)(?![a-zA-Z0-9])/g,
    (_m, base: string, sub: string) => {
      const cleanBase = base.startsWith('\\') ? base.slice(1) : base;
      return `${cleanBase}__star${sub}`;
    }
  );
  out = out.replace(
    /(\\[a-zA-Z]+|[a-zA-Z][a-zA-Z0-9_]*)\s*\^\s*(?:\{\s*(?:\*|\\ast)\s*\}|\*|\\ast)(?![a-zA-Z0-9])/g,
    (_m, base: string) => {
      const cleanBase = base.startsWith('\\') ? base.slice(1) : base;
      return `${cleanBase}__star`;
    }
  );
  out = out.replace(
    /(\\[a-zA-Z]+|[a-zA-Z][a-zA-Z0-9_]*)\s*\^\s*\{\s*\(([^{}()*]+)\)\s*(?:\*|\\ast)\s*\}/g,
    (_m, base: string, group: string) => {
      const cleanBase = base.startsWith('\\') ? base.slice(1) : base;
      const tag = group.replace(/[^a-zA-Z0-9]+/g, '_').replace(/^_|_$/g, '');
      return `${cleanBase}__${tag}__star`;
    }
  );
  return out;
}

function isCallParenAt(str: string, parenIdx: number): boolean {
  const before = str.slice(0, parenIdx).trimEnd();
  if (!before) return false;
  if (/\\operatorname\s*\{[^{}]+\}$/.test(before)) return true;
  if (/(?:\\[a-zA-Z]+|[a-zA-Z])(?:\s*(?:_|\^)\s*(?:\{[^{}]*\}|[a-zA-Z0-9]))*$/.test(before)) {
    return true;
  }
  return false;
}

export function convertGroupingBrackets(input: string): string {
  const out = input.split('');
  const stack: Array<{ openIdx: number; hasComma: boolean; isSqrtRoot: boolean }> = [];
  let braceDepth = 0;

  for (let i = 0; i < input.length; i++) {
    const ch = input[i];
    if (ch === '\\') {
      i += 1;
      continue;
    }
    if (ch === '{') {
      braceDepth += 1;
    } else if (ch === '}') {
      braceDepth = Math.max(0, braceDepth - 1);
    } else if (ch === '[') {
      const before = input.slice(0, i).trimEnd();
      const isSqrtRoot = /\\sqrt$/.test(before);
      stack.push({ openIdx: i, hasComma: false, isSqrtRoot });
    } else if (ch === ',' && stack.length > 0 && braceDepth === 0) {
      stack[stack.length - 1].hasComma = true;
    } else if (ch === ']' && stack.length > 0) {
      const top = stack.pop();
      if (top && !top.hasComma && !top.isSqrtRoot && i > top.openIdx + 1) {
        out[top.openIdx] = '(';
        out[i] = ')';
      }
    }
  }

  return out.join('');
}

function replaceDecimalCommas(input: string): string {
  const stack: Array<{ ch: '{' | '(' | '['; isCallParen: boolean; isSubscriptBrace: boolean }> = [];
  let out = '';

  for (let i = 0; i < input.length; i++) {
    const ch = input[i];
    if (ch === '\\') {
      out += input.slice(i, i + 2);
      i += 1;
      continue;
    }

    if (ch === '{') {
      const before = input.slice(0, i).trimEnd();
      stack.push({ ch: '{', isCallParen: false, isSubscriptBrace: before.endsWith('_') });
    } else if (ch === '(') {
      stack.push({ ch: '(', isCallParen: isCallParenAt(input, i), isSubscriptBrace: false });
    } else if (ch === '[') {
      stack.push({ ch: '[', isCallParen: false, isSubscriptBrace: false });
    } else if (ch === '}' || ch === ')' || ch === ']') {
      const open = ch === '}' ? '{' : ch === ')' ? '(' : '[';
      for (let k = stack.length - 1; k >= 0; k--) {
        if (stack[k].ch === open) {
          stack.splice(k);
          break;
        }
      }
    } else if (ch === ',' && /\d/.test(input[i - 1] ?? '') && /\d/.test(input[i + 1] ?? '')) {
      const top = stack[stack.length - 1];
      const inCall = stack.some((entry) => entry.ch === '(' && entry.isCallParen);
      const inSubscript = Boolean(top && top.isSubscriptBrace);
      if (!inCall && !inSubscript) {
        out += '.';
        continue;
      }
    }

    out += ch;
  }

  return out;
}
