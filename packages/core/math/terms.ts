import { normalizeSymbolKey } from '../model/term-utils.js';
import type { TermDefinition } from '../model/index.js';

// Standard Greek letters in LaTeX
const GREEK_COMMANDS = new Set([
  'alpha', 'beta', 'gamma', 'delta', 'epsilon', 'varepsilon',
  'zeta', 'eta', 'theta', 'vartheta', 'iota', 'kappa', 'varkappa',
  'lambda', 'mu', 'nu', 'xi', 'pi', 'varpi', 'rho', 'varrho',
  'sigma', 'varsigma', 'tau', 'upsilon', 'phi', 'varphi', 'chi',
  'psi', 'omega',
  'Gamma', 'Theta', 'Lambda', 'Xi', 'Pi', 'Sigma',
  'Upsilon', 'Phi', 'Psi', 'Omega',
]);

// Excluded operators, functions, brackets, and structural commands
const EXCLUDED_COMMANDS = new Set([
  // Operators & calculus
  'nabla', 'partial', 'int', 'iint', 'iiint', 'oint', 'sum', 'prod',
  'frac', 'dfrac', 'tfrac', 'sqrt', 'left', 'right',
  'cdot', 'times', 'div', 'pm', 'mp', 'le', 'leq', 'ge', 'geq',
  'approx', 'equiv', 'propto', 'sim', 'cong', 'neq', 'ne',
  'subset', 'subseteq', 'cup', 'cap', 'in', 'notin',
  // Standard functions
  'sin', 'cos', 'tan', 'cot', 'sec', 'csc',
  'arcsin', 'arccos', 'arctan', 'sinh', 'cosh', 'tanh',
  'ln', 'log', 'exp', 'det', 'dim', 'ker', 'lim', 'max', 'min',
  // Sizing & spacing
  'bigl', 'bigr', 'Bigl', 'Bigr', 'biggl', 'biggr', 'Biggl', 'Biggr',
  'quad', 'qquad', ',', ';', '!', ' ',
]);

// Common dimensionless/named quantities in physics and CFD
const NAMED_QUANTITIES = new Set([
  'Re', 'Pr', 'Ma', 'Kn', 'Nu', 'Pe', 'Fr', 'Sc', 'St', 'We', 'Gr', 'Ra', 'Bi', 'Fo',
]);

const STYLED_CMD_START_REGEX = /\\(mathbf|boldsymbol|vec|hat|bar|dot|ddot|tilde|widecheck|widehat|widetilde|overline)\s*\{/g;
const SUBSCRIPT_TAIL_REGEX = /^(?:_\{|_([a-zA-Z0-9+\-*]+))/;
const SINGLE_SYMBOL_BODY_REGEX = /^\s*(?:[a-zA-Z]|\\[a-zA-Z]+)(?:_[a-zA-Z0-9]|_\{[^{}]+\})?\s*$/;

function findClosingBrace(input: string, openIdx: number): number {
  let depth = 0;
  for (let i = openIdx; i < input.length; i++) {
    const ch = input[i];
    if (ch === '{') depth++;
    else if (ch === '}') {
      depth--;
      if (depth === 0) return i;
    }
  }
  return -1;
}

function readSubscriptsEnd(input: string, startIdx: number): number {
  let pos = startIdx;
  while (pos < input.length && input[pos] === '_') {
    if (input[pos + 1] === '{') {
      const closeSub = findClosingBrace(input, pos + 1);
      if (closeSub === -1) break;
      pos = closeSub + 1;
      continue;
    }
    const tailMatch = SUBSCRIPT_TAIL_REGEX.exec(input.slice(pos));
    if (tailMatch && tailMatch[1]) {
      pos += 1 + tailMatch[1].length;
    } else {
      break;
    }
  }
  return pos;
}

function markRange(mask: Uint8Array, start: number, end: number): void {
  const hi = Math.min(mask.length, end);
  for (let idx = Math.max(0, start); idx < hi; idx++) {
    mask[idx] = 1;
  }
}

function hasConsumedRange(mask: Uint8Array, start: number, end: number): boolean {
  const hi = Math.min(mask.length, end);
  for (let idx = Math.max(0, start); idx < hi; idx++) {
    if (mask[idx] === 1) return true;
  }
  return false;
}

/**
 * Extracts distinct non-overlapping symbol tokens from a mathematical LaTeX formula.
 * Masks decorated wrappers and subscripts so inner letters (e.g. `u` inside `\vec{u}`) never collide.
 */
export function detectFormulaTerms(latex: string): string[] {
  if (!latex || typeof latex !== 'string') return [];

  const input = latex.length > 10000 ? latex.slice(0, 10000) : latex;
  const consumed = new Uint8Array(input.length);
  const detected: string[] = [];
  const seenNormalized = new Set<string>();

  const addTerm = (raw: string): void => {
    const trimmed = raw.trim();
    if (!trimmed) return;
    const key = normalizeSymbolKey(trimmed);
    if (!key || seenNormalized.has(key)) return;
    seenNormalized.add(key);
    detected.push(trimmed);
  };

  // 1. Detect named quantities (e.g. \mathrm{Re}, \text{Re}, or standalone upright Re)
  const namedRegex = /\\(?:mathrm|text|operatorname)\{([A-Z][a-z]+)\}|(?:\b|^)([A-Z][a-z]+)(?:\b|$)/g;
  let match: RegExpExecArray | null;
  while ((match = namedRegex.exec(input)) !== null) {
    const name = match[1] || match[2];
    if (NAMED_QUANTITIES.has(name)) {
      addTerm(name);
      markRange(consumed, match.index, match.index + match[0].length);
    }
  }

  // 2. Tokenize styled / decorated constructs with balanced braces (e.g. \vec{u}_b, \overline{...}_f)
  STYLED_CMD_START_REGEX.lastIndex = 0;
  while ((match = STYLED_CMD_START_REGEX.exec(input)) !== null) {
    const startIdx = match.index;
    const openBraceIdx = startIdx + match[0].length - 1;
    const closeBraceIdx = findClosingBrace(input, openBraceIdx);
    if (closeBraceIdx === -1) continue;
    const endIdx = readSubscriptsEnd(input, closeBraceIdx + 1);
    if (!hasConsumedRange(consumed, startIdx, endIdx)) {
      addTerm(input.slice(startIdx, endIdx));
      const innerBody = input.slice(openBraceIdx + 1, closeBraceIdx);
      if (SINGLE_SYMBOL_BODY_REGEX.test(innerBody)) {
        markRange(consumed, startIdx, endIdx);
      } else {
        // Mask decorator macro prefix, closing brace, and subscript tail while preserving compound sub-terms.
        markRange(consumed, startIdx, openBraceIdx + 1);
        markRange(consumed, closeBraceIdx, endIdx);
      }
    }
    STYLED_CMD_START_REGEX.lastIndex = endIdx;
  }

  // 3. Difference delta quantities: \Delta G, \Delta H, \Delta S
  const deltaRegex = /\\Delta\s*([a-zA-Z])/g;
  while ((match = deltaRegex.exec(input)) !== null) {
    const startIdx = match.index;
    const endIdx = startIdx + match[0].length;
    if (!hasConsumedRange(consumed, startIdx, endIdx)) {
      addTerm(`\\Delta ${match[1]}`);
      markRange(consumed, startIdx, endIdx);
    }
  }

  // 4. Greek letters with optional subscripts: \nu_t, \nu_{t}, \rho, \Phi
  const greekRegex = /\\([a-zA-Z]+)(?:_\{[^{}]+\}|_[a-zA-Z0-9+\-*]+)*(?![a-zA-Z])/g;
  while ((match = greekRegex.exec(input)) !== null) {
    const cmd = match[1];
    const startIdx = match.index;
    const endIdx = startIdx + match[0].length;
    if (GREEK_COMMANDS.has(cmd) && !hasConsumedRange(consumed, startIdx, endIdx)) {
      addTerm(match[0]);
      markRange(consumed, startIdx, endIdx);
    }
  }

  // 5. Standalone unconsumed Latin letter variables with optional subscripts
  const latinVarRegex = /(?<!\\|[a-zA-Z])([a-zA-Z])(?:_\{[^{}]+\}|_[a-zA-Z0-9+\-*]+)*(?![a-zA-Z])/g;
  while ((match = latinVarRegex.exec(input)) !== null) {
    const startIdx = match.index;
    const endIdx = startIdx + match[0].length;
    if (hasConsumedRange(consumed, startIdx, endIdx)) {
      continue;
    }
    const full = match[0].trim();
    const base = match[1];
    if (full.length > 0 && !EXCLUDED_COMMANDS.has(base)) {
      const preceding = input.slice(Math.max(0, startIdx - 8), startIdx);
      if (!/\\Delta\s*$/.test(preceding)) {
        addTerm(full);
        markRange(consumed, startIdx, endIdx);
      }
    }
  }

  return detected;
}

export interface TermDiffResult {
  current: string[];
  stale: TermDefinition[];
  missing: string[];
}

/**
 * Compares detected symbols in a formula with an existing list of term definitions.
 * Flags symbols absent from the formula (stale) and detected symbols lacking definitions.
 */
export function diffTerms(formula: string, existingTerms: TermDefinition[] = []): TermDiffResult {
  const currentDetected = detectFormulaTerms(formula);
  const currentKeys = new Set(currentDetected.map(normalizeSymbolKey));

  const existingMap = new Map<string, TermDefinition>();
  for (const t of existingTerms) {
    existingMap.set(normalizeSymbolKey(t.symbol), t);
  }

  // Stale terms: defined on card, absent from formula
  const stale: TermDefinition[] = [];
  for (const t of existingTerms) {
    const k = normalizeSymbolKey(t.symbol);
    if (!currentKeys.has(k)) {
      stale.push(t);
    }
  }

  // Missing terms: detected in formula, but not defined on card
  const missing: string[] = [];
  for (const sym of currentDetected) {
    const k = normalizeSymbolKey(sym);
    if (!existingMap.has(k) || !existingMap.get(k)?.definition?.trim()) {
      missing.push(sym);
    }
  }

  return {
    current: currentDetected,
    stale,
    missing,
  };
}
