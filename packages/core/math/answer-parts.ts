/**
 * Splits multi-part LaTeX answers on top-level commas (`a = 1, \quad b = 2`)
 * while preserving escaped commas (`\,`) and commas inside delimiters.
 */
export function splitAnswerParts(latex: string): string[] {
  const parts: string[] = [];
  let braceDepth = 0;
  let parenDepth = 0;
  let bracketDepth = 0;
  let start = 0;

  for (let i = 0; i < latex.length; i++) {
    const ch = latex[i];
    if (ch === '\\') {
      if (latex.startsWith('\\left', i) && !/[a-zA-Z]/.test(latex[i + 5] ?? '')) {
        i += 4;
        continue;
      }
      if (latex.startsWith('\\right', i) && !/[a-zA-Z]/.test(latex[i + 6] ?? '')) {
        i += 5;
        continue;
      }
      // Skip the escaped character (including \, \; \: \{ \} \( \) \[ \])
      i += 1;
      continue;
    }

    if (ch === '{') braceDepth += 1;
    else if (ch === '}') braceDepth = Math.max(0, braceDepth - 1);
    else if (ch === '(') parenDepth += 1;
    else if (ch === ')') parenDepth = Math.max(0, parenDepth - 1);
    else if (ch === '[') bracketDepth += 1;
    else if (ch === ']') bracketDepth = Math.max(0, bracketDepth - 1);
    else if (ch === ',' && braceDepth === 0 && parenDepth === 0 && bracketDepth === 0) {
      const part = stripPartSpacing(latex.slice(start, i));
      if (part) parts.push(part);
      start = i + 1;
    }
  }

  if (parts.length === 0) {
    const single = latex.trim();
    return single ? [single] : [];
  }

  const tail = stripPartSpacing(latex.slice(start));
  if (tail) parts.push(tail);
  return parts;
}

function stripPartSpacing(segment: string): string {
  return segment
    .replace(/^(?:\s|\\(?:q?quad|,|;|:)\b|\\[,;:])+/g, '')
    .replace(/(?:\s|\\(?:q?quad|,|;|:)\b|\\[,;:])+$/g, '')
    .trim();
}

/**
 * Splits a single-equality formula into left and right sides at brace depth 0,
 * returning null for bare expressions or chained equalities.
 */
export function splitTopLevelEquation(latex: string): [string, string] | null {
  let braceDepth = 0;
  let eqIndex = -1;
  for (let i = 0; i < latex.length; i++) {
    const ch = latex[i];
    if (ch === '\\') {
      i += 1;
      continue;
    }
    if (ch === '{') braceDepth += 1;
    else if (ch === '}') braceDepth = Math.max(0, braceDepth - 1);
    else if (ch === '=' && braceDepth === 0) {
      if (eqIndex !== -1) return null;
      eqIndex = i;
    }
  }
  if (eqIndex === -1) return null;
  return [latex.slice(0, eqIndex).trim(), latex.slice(eqIndex + 1).trim()];
}
