export interface MathUnwrapResult {
  text: string;
  hadMathDelimiters: boolean;
}

export type DetectedCheckerKind = 'math' | 'numeric' | 'text';

const UNICODE_TO_LATEX: Record<string, string> = {
  '\u03B1': '\\alpha',
  '\u03B2': '\\beta',
  '\u03B3': '\\gamma',
  '\u03B4': '\\delta',
  '\u03B5': '\\epsilon',
  '\u03B6': '\\zeta',
  '\u03B7': '\\eta',
  '\u03B8': '\\theta',
  '\u03B9': '\\iota',
  '\u03BA': '\\kappa',
  '\u03BB': '\\lambda',
  '\u03BC': '\\mu',
  '\u03BD': '\\nu',
  '\u03BE': '\\xi',
  '\u03C0': '\\pi',
  '\u03C1': '\\rho',
  '\u03C3': '\\sigma',
  '\u03C4': '\\tau',
  '\u03C5': '\\upsilon',
  '\u03C6': '\\phi',
  '\u03C7': '\\chi',
  '\u03C8': '\\psi',
  '\u03C9': '\\omega',
  '\u0393': '\\Gamma',
  '\u0394': '\\Delta',
  '\u0398': '\\Theta',
  '\u039B': '\\Lambda',
  '\u039E': '\\Xi',
  '\u03A0': '\\Pi',
  '\u03A3': '\\Sigma',
  '\u03A6': '\\Phi',
  '\u03A8': '\\Psi',
  '\u03A9': '\\Omega',
  '\u00B1': '\\pm',
  '\u00D7': '\\times',
  '\u00B7': '\\cdot',
  '\u00F7': '\\div',
  '\u2264': '\\leq',
  '\u2265': '\\geq',
  '\u2260': '\\neq',
  '\u2248': '\\approx',
  '\u2192': '\\to',
  '\u221E': '\\infty',
  '\u221A': '\\sqrt',
  '\u222B': '\\int',
  '\u2211': '\\sum',
  '\u220F': '\\prod',
  '\u2202': '\\partial',
  '\u2207': '\\nabla',
  '\u2212': '-',
};

const SUPER_DIGITS: Record<string, string> = {
  '\u2070': '0',
  '\u00B9': '1',
  '\u00B2': '2',
  '\u00B3': '3',
  '\u2074': '4',
  '\u2075': '5',
  '\u2076': '6',
  '\u2077': '7',
  '\u2078': '8',
  '\u2079': '9',
};

const SUB_DIGITS: Record<string, string> = {
  '\u2080': '0',
  '\u2081': '1',
  '\u2082': '2',
  '\u2083': '3',
  '\u2084': '4',
  '\u2085': '5',
  '\u2086': '6',
  '\u2087': '7',
  '\u2088': '8',
  '\u2089': '9',
};

const KNOWN_NUMERIC_UNITS = new Set([
  'm', 's', 'kg', 'g', 'mg', 'km', 'cm', 'mm', 'nm',
  'J', 'kJ', 'MJ', 'W', 'kW', 'MW', 'N', 'kN',
  'Pa', 'kPa', 'MPa', 'bar', 'atm', 'torr', 'mmHg',
  'V', 'mV', 'kV', 'A', 'mA', 'C', 'F', 'H', 'Hz', 'kHz', 'MHz', 'GHz',
  'mol', 'kmol', 'mmol', 'K', 'deg', 'rad', 'L', 'mL',
  'cal', 'kcal', 'eV', 'keV', 'MeV', 'GeV', 'ohm', 'Omega', '%',
]);

// Convert Unicode math glyphs, operators, and super/subscripts into LaTeX syntax.
export function normalizeUnicodeMath(input: string): string {
  if (!input) return '';
  let out = '';
  let i = 0;

  while (i < input.length) {
    const ch = input[i];

    if (SUPER_DIGITS[ch]) {
      let digits = '';
      while (i < input.length && SUPER_DIGITS[input[i]]) {
        digits += SUPER_DIGITS[input[i]];
        i++;
      }
      out += `^{${digits}}`;
      continue;
    }

    if (SUB_DIGITS[ch]) {
      let digits = '';
      while (i < input.length && SUB_DIGITS[input[i]]) {
        digits += SUB_DIGITS[input[i]];
        i++;
      }
      out += `_{${digits}}`;
      continue;
    }

    const mapped = UNICODE_TO_LATEX[ch];
    if (mapped) {
      out += mapped;
      const next = input[i + 1];
      if (mapped.startsWith('\\') && next && /[a-zA-Z0-9]/.test(next)) {
        out += ' ';
      }
      i++;
      continue;
    }

    out += ch;
    i++;
  }

  return out.replace(/\s+/g, ' ').trim();
}

function replaceDelimitedTag(
  input: string,
  openDelim: string,
  closeDelim: string,
  transform: (inner: string) => string,
  ignoreCase: boolean = false,
): { text: string; replaced: boolean } {
  let cursor = 0;
  let out = '';
  let replaced = false;
  const srcSearch = ignoreCase ? input.toLowerCase() : input;
  const openSearch = ignoreCase ? openDelim.toLowerCase() : openDelim;
  const closeSearch = ignoreCase ? closeDelim.toLowerCase() : closeDelim;

  while (cursor < input.length) {
    const start = srcSearch.indexOf(openSearch, cursor);
    if (start < 0) {
      out += input.slice(cursor);
      break;
    }
    const contentStart = start + openDelim.length;
    const end = srcSearch.indexOf(closeSearch, contentStart);
    if (end < 0) {
      out += input.slice(cursor);
      break;
    }
    replaced = true;
    out += input.slice(cursor, start) + transform(input.slice(contentStart, end).trim());
    cursor = end + closeDelim.length;
  }
  return { text: out, replaced };
}

// Strip outer math delimiters from an answer string while preserving inner LaTeX.
export function unwrapMathDelimiters(raw: string): MathUnwrapResult {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { text: '', hadMathDelimiters: false };
  }

  const wholePatterns: RegExp[] = [
    /^\$\$([\s\S]+)\$\$$/,
    /^\$([^$]+)\$$/,
    /^\\\[([\s\S]+)\\\]$/,
    /^\\\(([\s\S]+)\\\)$/,
    /^\[latex\]([\s\S]+)\[\/latex\]$/i,
    /^\[\$\$\]([\s\S]+)\[\/\$\$\]$/i,
    /^\[\$\]([\s\S]+)\[\/\$\]$/i,
  ];

  for (const pat of wholePatterns) {
    const match = trimmed.match(pat);
    if (match) {
      return {
        text: normalizeUnicodeMath(match[1].trim()),
        hadMathDelimiters: true,
      };
    }
  }

  const r1 = replaceDelimitedTag(trimmed, '[latex]', '[/latex]', (inner: string): string => inner, true);
  let hadInline = r1.replaced;
  const r1b = replaceDelimitedTag(r1.text, '[$$]', '[/$$]', (inner: string): string => inner, true);
  hadInline = hadInline || r1b.replaced;
  const r1c = replaceDelimitedTag(r1b.text, '[$]', '[/$]', (inner: string): string => inner, true);
  hadInline = hadInline || r1c.replaced;
  const r2 = replaceDelimitedTag(r1c.text, '\\(', '\\)', (inner: string): string => inner);
  hadInline = hadInline || r2.replaced;
  const r3 = replaceDelimitedTag(r2.text, '\\[', '\\]', (inner: string): string => inner);
  hadInline = hadInline || r3.replaced;
  const cleaned = r3.text;

  const normalized = normalizeUnicodeMath(cleaned);
  const changedByUnicode = normalized !== cleaned && /[\u03B1-\u03C9\u0393-\u03A9\u00B1\u00D7\u00B7\u00F7\u2264\u2265\u2260\u2248\u2192\u221E\u221A\u222B\u2211\u220F\u2202\u2207\u2070\u00B9\u00B2\u00B3\u2074-\u2079\u2080-\u2089]/u.test(trimmed);

  return {
    text: normalized,
    hadMathDelimiters: hadInline || changedByUnicode,
  };
}

// Normalize prompt delimiters so Anki tags and \[...\] render inline via MathText.
export function normalizePromptDelimiters(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';

  const wrapMath = (inner: string): string => `$${normalizeUnicodeMath(inner)}$`;
  let out = replaceDelimitedTag(trimmed, '[latex]', '[/latex]', wrapMath, true).text;
  out = replaceDelimitedTag(out, '[$$]', '[/$$]', wrapMath, true).text;
  out = replaceDelimitedTag(out, '[$]', '[/$]', wrapMath, true).text;
  out = replaceDelimitedTag(out, '\\[', '\\]', wrapMath).text;
  out = replaceDelimitedTag(out, '\\(', '\\)', wrapMath).text;
  out = replaceDelimitedTag(out, '$$', '$$', wrapMath).text;
  return out.replace(/\s+/g, ' ').trim();
}

function isNumericUnitToken(unit: string): boolean {
  if (!unit) return true;
  if (KNOWN_NUMERIC_UNITS.has(unit)) return true;
  const parts = unit.split(/[/·*.\s^0-9+-]+/).filter(Boolean);
  return parts.length > 0 && parts.every((part: string): boolean => KNOWN_NUMERIC_UNITS.has(part));
}

function extractNumericUnit(trimmed: string): { isNumeric: boolean; unit: string } {
  if (trimmed.length > 96) return { isNumeric: false, unit: '' };
  let idx = 0;
  if (trimmed[idx] === '+' || trimmed[idx] === '-') idx++;
  let intDigits = 0;
  while (idx < trimmed.length && trimmed[idx] >= '0' && trimmed[idx] <= '9') {
    intDigits++;
    idx++;
  }
  let fracDigits = 0;
  if (trimmed[idx] === '.') {
    idx++;
    while (idx < trimmed.length && trimmed[idx] >= '0' && trimmed[idx] <= '9') {
      fracDigits++;
      idx++;
    }
  }
  if (intDigits === 0 && fracDigits === 0) return { isNumeric: false, unit: '' };

  // Optional scientific notation: e[+-]?d+ or * 10^{?[+-]?d+}?
  if (trimmed[idx] === 'e' || trimmed[idx] === 'E') {
    const expMatch = /^[eE][+-]?\d{1,4}/.exec(trimmed.slice(idx));
    if (!expMatch) return { isNumeric: false, unit: '' };
    idx += expMatch[0].length;
  } else {
    const tenPow = /^\s{0,4}\*\s{0,4}10\^\{?[+-]?\d{1,4}\}?/.exec(trimmed.slice(idx));
    if (tenPow) idx += tenPow[0].length;
  }

  const rest = trimmed.slice(idx);
  if (!rest) return { isNumeric: true, unit: '' };
  if (!/^\s{1,4}[a-zA-Z%°/^*0-9·.-]{1,16}$/.test(rest)) {
    return { isNumeric: false, unit: '' };
  }
  return { isNumeric: true, unit: rest.trim() };
}

// Classify an answer string into numeric, math equation/expression, or plain text.
export function classifyAnswerChecker(answer: string, hadMathDelimiters: boolean = false): DetectedCheckerKind {
  const trimmed = answer.trim();
  if (!trimmed) return 'text';

  const parsedNum = extractNumericUnit(trimmed);
  if (parsedNum.isNumeric && (!parsedNum.unit || isNumericUnitToken(parsedNum.unit))) {
    return 'numeric';
  }

  if (hadMathDelimiters) return 'math';
  if (/\\[a-zA-Z]+/.test(trimmed)) return 'math';
  if (/[=^_{}]/.test(trimmed)) return 'math';
  if (/[\u2264\u2265\u2260\u2248\u00B1\u00D7\u00B7\u00F7\u2192\u221E\u221A\u222B\u2211\u220F\u2202\u2207]/u.test(trimmed)) return 'math';
  if (/[<>]/.test(trimmed) && /[0-9a-zA-Z]/.test(trimmed)) return 'math';
  if (/[+*]/.test(trimmed)) return 'math';

  // Single alphanumeric science tokens like "sp2" or "H2O" or words are plain text.
  const words = trimmed.split(/\s+/).filter(Boolean);
  if (words.length === 1 && /^[a-zA-Z0-9-]{2,}$/.test(words[0])) {
    return 'text';
  }

  // Short algebraic division/subtraction like "a/b" or "ad - bc" vs English prose.
  if (words.length <= 3 && /^(?:[a-zA-Z0-9]{1,3}|[()]+)(?:\s*[-/]\s*(?:[a-zA-Z0-9]{1,3}|[()]+))+$/.test(trimmed)) {
    return 'math';
  }

  if (/^[a-zA-Z][a-zA-Z0-9()'.,:;!? -]*$/.test(trimmed)) {
    return 'text';
  }

  return 'text';
}
