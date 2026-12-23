const NAMED_ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  times: '\u00D7',
  divide: '\u00F7',
  plusmn: '\u00B1',
  le: '\u2264',
  ge: '\u2265',
  ne: '\u2260',
  approx: '\u2248',
  rarr: '\u2192',
  infin: '\u221E',
  radic: '\u221A',
  alpha: '\u03B1',
  beta: '\u03B2',
  gamma: '\u03B3',
  delta: '\u03B4',
  epsilon: '\u03B5',
  theta: '\u03B8',
  lambda: '\u03BB',
  mu: '\u03BC',
  pi: '\u03C0',
  rho: '\u03C1',
  sigma: '\u03C3',
  omega: '\u03C9',
  Delta: '\u0394',
  Sigma: '\u03A3',
  Omega: '\u03A9',
};

function stripBlockedTagBlock(input: string, tagName: string): string {
  const openToken = `<${tagName}`;
  const closeToken = `</${tagName}`;
  let out = input;
  for (;;) {
    const lower = out.toLowerCase();
    const startIdx = lower.indexOf(openToken);
    if (startIdx < 0) break;
    const endStart = lower.indexOf(closeToken, startIdx);
    if (endStart < 0) {
      out = out.slice(0, startIdx);
      break;
    }
    const closeEnd = lower.indexOf('>', endStart);
    if (closeEnd < 0) {
      out = out.slice(0, startIdx);
      break;
    }
    out = out.slice(0, startIdx) + out.slice(closeEnd + 1);
  }
  return out;
}

// Strip HTML tags and scripts cleanly in O(n) without regex backtracking and decode entities.
export function stripHtmlAndDecodeEntities(raw: string): string {
  if (!raw) return '';
  let s = stripBlockedTagBlock(stripBlockedTagBlock(raw, 'script'), 'style');
  s = s.replace(/<\s{0,4}br\s{0,4}\/?>/gi, ' ');
  s = s.replace(/<\/(?:p|div|li|tr|h[1-6])>/gi, ' ');

  let stripped = '';
  let inTag = false;
  for (let idx = 0; idx < s.length; idx++) {
    const ch = s[idx];
    if (ch === '<') {
      inTag = true;
      continue;
    }
    if (ch === '>') {
      inTag = false;
      continue;
    }
    if (!inTag) stripped += ch;
  }
  s = stripped;

  s = s.replace(/&([a-zA-Z]+|#\d+|#x[0-9a-fA-F]+);/g, (_full: string, entity: string): string => {
    if (entity.startsWith('#x') || entity.startsWith('#X')) {
      const code = parseInt(entity.slice(2), 16);
      return Number.isFinite(code) ? String.fromCodePoint(code) : '';
    }
    if (entity.startsWith('#')) {
      const code = parseInt(entity.slice(1), 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : '';
    }
    return NAMED_ENTITIES[entity] ?? _full;
  });

  return s.replace(/\s+/g, ' ').trim();
}
