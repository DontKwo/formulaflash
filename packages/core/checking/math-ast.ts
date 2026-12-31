import type { Expression } from '@cortex-js/compute-engine';
import type { ComputeEngine } from '@cortex-js/compute-engine';

const CALCULUS_VECTOR_RE = /\\(?:partial|nabla|int|oint|iint|iiint|sum|prod|lim|vec)(?![a-zA-Z])/;

/**
 * Reads a balanced `{...}` group starting at optional leading whitespace.
 */
export function readBraceGroup(str: string, startPos: number): { content: string; nextPos: number } | null {
  let idx = startPos;
  while (idx < str.length && /\s/.test(str[idx])) idx++;
  if (str[idx] !== '{') return null;
  let depth = 1;
  let cursor = idx + 1;
  while (cursor < str.length && depth > 0) {
    if (str[cursor] === '\\') {
      cursor += 2;
      continue;
    }
    if (str[cursor] === '{') depth++;
    else if (str[cursor] === '}') depth--;
    cursor++;
  }
  if (depth !== 0) return null;
  return { content: str.slice(idx + 1, cursor - 1).trim(), nextPos: cursor };
}

/**
 * Detects Leibniz derivative fractions such as `\frac{dy}{dx}`.
 */
export function hasDerivativeFraction(latex: string): boolean {
  let pos = 0;
  while (pos < latex.length) {
    const idx = latex.indexOf('\\frac', pos);
    if (idx < 0) break;
    const afterCmd = latex[idx + 5];
    if (afterCmd && /[a-zA-Z]/.test(afterCmd)) {
      pos = idx + 5;
      continue;
    }
    const num = readBraceGroup(latex, idx + 5);
    const den = num ? readBraceGroup(latex, num.nextPos) : null;
    if (num && den) {
      const numOk = /^d(?:\^\d{1,2})?(?:\s{0,2}[a-zA-Z]{1,4}|\\[a-zA-Z]{1,16})?$/.test(num.content);
      const denOk = /^d(?:\s{0,2}[a-zA-Z]{1,4}|\\[a-zA-Z]{1,16})(?:\^\d{1,2})?$/.test(den.content);
      if (numOk && denOk) return true;
    }
    pos = idx + 5;
  }
  return false;
}

export function needsLiteralComparison(given: string, expected: string): boolean {
  return (
    CALCULUS_VECTOR_RE.test(given) ||
    CALCULUS_VECTOR_RE.test(expected) ||
    hasDerivativeFraction(given) ||
    hasDerivativeFraction(expected)
  );
}

export function hasErrorNode(expr: Expression): boolean {
  if (expr.operator === 'Error' || (Array.isArray(expr.json) && expr.json[0] === 'Error')) {
    return true;
  }
  const ops = getOps(expr);
  return ops ? ops.some(hasErrorNode) : false;
}

export function getOps(expr: Expression): readonly Expression[] | undefined {
  return (expr as unknown as { ops?: readonly Expression[] }).ops;
}

export function getNumericValue(expr: Expression): unknown {
  return (expr as unknown as { numericValue?: unknown }).numericValue;
}

export function getSymbols(expr: Expression): readonly string[] | undefined {
  const syms = (expr as unknown as { symbols?: readonly string[] | Record<string, string> }).symbols;
  if (Array.isArray(syms)) return syms;
  return undefined;
}

export function toPrimitiveNumber(expr: Expression): number | null {
  try {
    const evaluated = expr.evaluate();
    const nv = getNumericValue(evaluated) ?? getNumericValue(evaluated.N());
    if (typeof nv === 'number') return Number.isFinite(nv) ? nv : null;
    if (nv !== undefined && nv !== null) {
      const num = Number(nv);
      return Number.isFinite(num) ? num : null;
    }
    const numericJson = Number(evaluated.json);
    return Number.isFinite(numericJson) ? numericJson : null;
  } catch {
    return null;
  }
}

export function isEqualExpr(expr: Expression): boolean {
  if (expr.operator === 'Equal') return true;
  return Array.isArray(expr.json) && expr.json[0] === 'Equal';
}

export function getFreeVariables(expr: Expression): Set<string> {
  const syms = getSymbols(expr);
  return syms ? new Set(syms) : new Set<string>();
}

export function setsEqual(a: Set<string>, b: Set<string>): boolean {
  if (a.size !== b.size) return false;
  for (const item of a) {
    if (!b.has(item)) return false;
  }
  return true;
}

export function isEquationIdentity(ce: ComputeEngine, eqExpr: Expression): boolean {
  const ops = getOps(eqExpr);
  if (!ops || ops.length < 2) return false;
  try {
    const diff = ce.box(['Subtract', ops[0], ops[1]]).simplify();
    if (diff.isSame(ce.box(0)) || toPrimitiveNumber(diff) === 0) {
      return true;
    }
  } catch {
    return false;
  }
  return false;
}
