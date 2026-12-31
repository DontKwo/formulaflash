const LATEX_PUNCT = new Set(['_', '^', '{', '}', '(', ')']);

function stripSpaceAroundPunct(input: string): string {
  let out = '';
  let idx = 0;
  while (idx < input.length) {
    const ch = input[idx];
    if (/\s/.test(ch)) {
      let end = idx + 1;
      while (end < input.length && /\s/.test(input[end])) {
        end += 1;
      }
      const prev = out.length > 0 ? out[out.length - 1] : '';
      const next = end < input.length ? input[end] : '';
      if (!LATEX_PUNCT.has(prev) && !LATEX_PUNCT.has(next)) {
        out += input.slice(idx, end);
      }
      idx = end;
      continue;
    }
    out += ch;
    idx += 1;
  }
  return out;
}

/**
 * Normalizes a LaTeX symbol into a canonical storage key.
 * Ensures variants like \nu_t and \nu_{t}, \mathbf{u} and \mathbf {u} match.
 */
export function normalizeSymbolKey(symbol: string): string {
  if (!symbol) return '';
  let s = symbol.trim();

  // Strip leading/trailing $ delimiters without backtracking regex
  while (s.startsWith('$')) s = s.slice(1);
  while (s.endsWith('$')) s = s.slice(0, -1);
  s = stripSpaceAroundPunct(s.trim());

  // Standardize single-letter subscripts/superscripts to uniform _{x} and ^{y} braces.
  s = s.replace(/_([a-zA-Z0-9])/g, '_{$1}');
  s = s.replace(/\^([a-zA-Z0-9])/g, '^{$1}');

  // Eliminate double braces if introduced
  s = s.replace(/_\{\{([^{}]+)\}\}/g, '_{$1}');
  s = s.replace(/\^\{\{([^{}]+)\}\}/g, '^{$1}');

  // Collapse inner multiple whitespace
  s = s.replace(/\s+/g, ' ').trim();

  return s;
}

/**
 * Strips raw HTML tags from input text for safety.
 */
export function sanitizePlainText(text?: string): string | undefined {
  if (text === undefined || text === null) return undefined;
  let cleaned = '';
  let insideTag = false;
  for (let idx = 0; idx < text.length; idx++) {
    const ch = text[idx];
    if (ch === '<') {
      insideTag = true;
      continue;
    }
    if (ch === '>') {
      insideTag = false;
      continue;
    }
    if (!insideTag) {
      cleaned += ch;
    }
  }
  return cleaned.trim();
}
