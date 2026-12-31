/**
 * Splits multi-part LaTeX answers on top-level commas (`a = 1, \quad b = 2`)
 * while preserving escaped commas (`\,`) and commas inside delimiters.
 */
export function splitAnswerParts(latex: string, options?: { decimalComma?: boolean }): string[] {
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
      if (options?.decimalComma && /\d/.test(latex[i - 1] ?? '') && /\d/.test(latex[i + 1] ?? '')) {
        continue;
      }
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

export interface RelationChain {
  parts: string[];
  ops: string[];
}

/**
 * Strips trailing parenthetical condition annotations such as `\quad (\text{for } |\tau| > \tau_0)`.
 */
export function stripConditionNote(latex: string): string {
  let out = '';
  let braceDepth = 0;
  let i = 0;

  while (i < latex.length) {
    if (latex[i] === '\\') {
      if (braceDepth === 0 && (latex.startsWith('\\qquad', i) || latex.startsWith('\\quad', i))) {
        const cmdLen = latex.startsWith('\\qquad', i) ? 6 : 5;
        let j = i + cmdLen;
        while (j < latex.length && /\s/.test(latex[j])) j++;
        if (latex[j] === '(') {
          let pDepth = 0;
          let k = j;
          for (; k < latex.length; k++) {
            if (latex[k] === '\\') {
              k++;
              continue;
            }
            if (latex[k] === '(') pDepth++;
            else if (latex[k] === ')') {
              pDepth--;
              if (pDepth === 0) break;
            }
          }
          if (pDepth === 0) {
            let after = k + 1;
            while (after < latex.length && /\s/.test(latex[after])) after++;
            if (after === latex.length || latex[after] === '=') {
              out = out.trimEnd();
              i = after;
              continue;
            }
          }
        }
      }
      out += latex.slice(i, i + 2);
      i += 2;
      continue;
    }

    if (latex[i] === '{') braceDepth++;
    else if (latex[i] === '}') braceDepth = Math.max(0, braceDepth - 1);
    out += latex[i];
    i++;
  }

  return out.trim();
}

/**
 * Splits a formula at top-level relational operators (`=`, `\leq`, `\geq`, `<`, `>`, `\ll`, `\gg`).
 */
export function splitRelationChain(latex: string): RelationChain | null {
  const parts: string[] = [];
  const ops: string[] = [];
  let braceDepth = 0;
  let parenDepth = 0;
  let bracketDepth = 0;
  let start = 0;

  const matchOpAt = (idx: number): { op: string; len: number } | null => {
    const rest = latex.slice(idx);
    const cmdMatch = /^\\(leq|le|geq|ge|ll|gg)(?![a-zA-Z])/.exec(rest);
    if (cmdMatch) {
      const raw = cmdMatch[1];
      const norm = raw === 'le' ? '\\leq' : raw === 'ge' ? '\\geq' : `\\${raw}`;
      return { op: norm, len: cmdMatch[0].length };
    }
    const ch = latex[idx];
    if (ch === '=' || ch === '<' || ch === '>') {
      return { op: ch, len: 1 };
    }
    return null;
  };

  for (let i = 0; i < latex.length; i++) {
    const ch = latex[i];
    if (ch === '\\') {
      if (braceDepth === 0 && parenDepth === 0 && bracketDepth === 0) {
        const opHit = matchOpAt(i);
        if (opHit) {
          parts.push(stripPartSpacing(latex.slice(start, i)));
          ops.push(opHit.op);
          start = i + opHit.len;
          i += opHit.len - 1;
          continue;
        }
      }
      if (latex.startsWith('\\left', i) && !/[a-zA-Z]/.test(latex[i + 5] ?? '')) {
        i += 4;
        continue;
      }
      if (latex.startsWith('\\right', i) && !/[a-zA-Z]/.test(latex[i + 6] ?? '')) {
        i += 5;
        continue;
      }
      i += 1;
      continue;
    }

    if (ch === '{') braceDepth += 1;
    else if (ch === '}') braceDepth = Math.max(0, braceDepth - 1);
    else if (ch === '(') parenDepth += 1;
    else if (ch === ')') parenDepth = Math.max(0, parenDepth - 1);
    else if (ch === '[') bracketDepth += 1;
    else if (ch === ']') bracketDepth = Math.max(0, bracketDepth - 1);
    else if (braceDepth === 0 && parenDepth === 0 && bracketDepth === 0) {
      const opHit = matchOpAt(i);
      if (opHit) {
        parts.push(stripPartSpacing(latex.slice(start, i)));
        ops.push(opHit.op);
        start = i + opHit.len;
      }
    }
  }

  if (ops.length === 0) return null;
  parts.push(stripPartSpacing(latex.slice(start)));
  if (parts.some((p) => !p)) return null;
  return { parts, ops };
}
