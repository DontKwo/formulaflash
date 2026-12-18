import { ComputeEngine, solve, type Expression } from '@cortex-js/compute-engine';
import type { AnswerChecker, Verdict } from './types.js';
import { convertGroupingBrackets, preprocessLatex, type PreprocessOptions } from '../math/preprocess.js';
import { splitAnswerParts, splitRelationChain, splitTopLevelEquation, stripConditionNote } from '../math/answer-parts.js';
import { checkDomainCompatibility } from '../math/domain.js';

const CALCULUS_VECTOR_RE = /\\(?:partial|nabla|int|oint|iint|iiint|sum|prod|lim|vec)(?![a-zA-Z])/;

function readBraceGroup(str: string, startPos: number): { content: string; nextPos: number } | null {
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

function hasDerivativeFraction(latex: string): boolean {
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

function needsLiteralComparison(given: string, expected: string): boolean {
  return (
    CALCULUS_VECTOR_RE.test(given) ||
    CALCULUS_VECTOR_RE.test(expected) ||
    hasDerivativeFraction(given) ||
    hasDerivativeFraction(expected)
  );
}

function hasErrorNode(expr: Expression): boolean {
  if (expr.operator === 'Error' || (Array.isArray(expr.json) && expr.json[0] === 'Error')) {
    return true;
  }
  const ops = getOps(expr);
  return ops ? ops.some(hasErrorNode) : false;
}

export interface MathCheckerOptions extends PreprocessOptions {
  allowTier1?: boolean;
  allowTier2?: boolean;
  allowTier3?: boolean;
  allowTier4?: boolean;
  allowSideSwap?: boolean;
  allowNumericFallback?: boolean;
  strictDomains?: boolean;
  sampleCount?: number;
  tolerance?: number;
}

function getOps(expr: Expression): readonly Expression[] | undefined {
  return (expr as unknown as { ops?: readonly Expression[] }).ops;
}

function getNumericValue(expr: Expression): unknown {
  return (expr as unknown as { numericValue?: unknown }).numericValue;
}

function getSymbols(expr: Expression): readonly string[] | undefined {
  const syms = (expr as unknown as { symbols?: readonly string[] | Record<string, string> }).symbols;
  if (Array.isArray(syms)) return syms;
  return undefined;
}

function toPrimitiveNumber(expr: Expression): number | null {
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

let sharedEngine: ComputeEngine | null = null;
const VERDICT_CACHE_MAX = 1024;
const verdictCache = new Map<string, Verdict>();

function getSharedEngine(): ComputeEngine {
  if (!sharedEngine) {
    sharedEngine = new ComputeEngine();
  }
  return sharedEngine;
}

export class MathChecker implements AnswerChecker {
  readonly id = 'math';
  private ce: ComputeEngine;
  private usingSharedEngine: boolean;

  constructor(ce?: ComputeEngine) {
    this.usingSharedEngine = ce === undefined;
    this.ce = ce ?? getSharedEngine();
  }

  check(given: string, expected: string, options?: Record<string, unknown>): Verdict {
    const opts: MathCheckerOptions = {
      allowTier1: true,
      allowTier2: true,
      allowTier3: true,
      allowTier4: true,
      allowSideSwap: true,
      allowNumericFallback: true,
      accentsMatter: true,
      greekVariantsEqual: true,
      strictDomains: false,
      sampleCount: 16,
      tolerance: 1e-7,
      ...options,
    };

    if (!given || !expected) {
      return { correct: false, via: 'normalized', message: 'Empty expression' };
    }

    if (given.length > 4000 || expected.length > 4000) {
      return { correct: false, via: 'normalized', message: 'Expression exceeds length limit' };
    }

    if (given === expected) {
      return { correct: true, via: 'exact' };
    }

    const cacheKey = this.usingSharedEngine
      ? `${given}\0${expected}\0${options === undefined ? 'DEF' : JSON.stringify(opts)}`
      : '';
    if (this.usingSharedEngine) {
      const cached = verdictCache.get(cacheKey);
      if (cached !== undefined) {
        return { ...cached };
      }
    }

    this.ce.pushScope();
    let result: Verdict;
    try {
      const givenParts = splitAnswerParts(given, opts);
      const expectedParts = splitAnswerParts(expected, opts);
      if (givenParts.length > 1 || expectedParts.length > 1) {
        result = this.checkParts(givenParts, expectedParts, opts);
      } else {
        result = this.checkSingle(given, expected, opts);
      }
    } finally {
      this.ce.popScope();
    }
    if (this.usingSharedEngine) {
      if (verdictCache.size >= VERDICT_CACHE_MAX) {
        const oldestKey = verdictCache.keys().next().value;
        if (oldestKey !== undefined) verdictCache.delete(oldestKey);
      }
      verdictCache.set(cacheKey, { ...result });
    }
    return result;
  }

  private checkSingle(given: string, expected: string, opts: MathCheckerOptions): Verdict {
    if (!given || !expected) {
      return { correct: false, via: 'normalized', message: 'Empty expression' };
    }

    if (given === expected) {
      return { correct: true, via: 'exact' };
    }

    const cleanGiven = stripConditionNote(given);
    const cleanExpected = stripConditionNote(expected);
    if (cleanGiven === cleanExpected) {
      return { correct: true, via: 'normalized' };
    }

    const chainVerdict = this.checkRelationChain(cleanGiven, cleanExpected, opts);
    if (chainVerdict !== null) {
      return chainVerdict;
    }

    if (needsLiteralComparison(cleanGiven, cleanExpected)) {
      return this.checkLiteral(cleanGiven, cleanExpected, opts);
    }

    const preprocessedGiven = preprocessLatex(cleanGiven, opts);
    const preprocessedExpected = preprocessLatex(cleanExpected, opts);

    if (/=\s*=/.test(preprocessedGiven) || /=\s*=/.test(preprocessedExpected)) {
      return { correct: false, via: 'indeterminate', message: 'Invalid consecutive equals signs' };
    }

    // Tier 1: Normalized string comparison
    if (opts.allowTier1) {
      const sGiven = preprocessedGiven.replace(/\s+/g, '');
      const sExpected = preprocessedExpected.replace(/\s+/g, '');
      if (sGiven === sExpected) {
        return { correct: true, via: 'normalized' };
      }
    }

    let givenExpr: Expression;
    let expectedExpr: Expression;

    try {
      const parsedGiven = this.ce.parse(convertGroupingBrackets(preprocessedGiven));
      const parsedExpected = this.ce.parse(convertGroupingBrackets(preprocessedExpected));
      givenExpr = parsedGiven.canonical;
      expectedExpr = parsedExpected.canonical;
      if (hasErrorNode(parsedGiven) || hasErrorNode(parsedExpected) || hasErrorNode(givenExpr) || hasErrorNode(expectedExpr)) {
        return { correct: false, via: 'indeterminate', message: 'Unable to parse mathematical expression' };
      }
    } catch {
      return { correct: false, via: 'indeterminate', message: 'Unable to parse mathematical expression' };
    }

    // Check domain constraints if strictDomains is enabled
    if (opts.strictDomains) {
      const domainResult = checkDomainCompatibility(preprocessedGiven, preprocessedExpected);
      if (!domainResult.compatible) {
        return { correct: false, via: 'structural', message: domainResult.notes };
      }
    }

    // Tier 2: Structural AST comparison
    if (opts.allowTier2) {
      if (givenExpr.isSame(expectedExpr)) {
        return { correct: true, via: 'structural' };
      }

      // Equation side-swap: A = B equals B = A
      if (opts.allowSideSwap && this.isEqualExpr(givenExpr) && this.isEqualExpr(expectedExpr)) {
        const gOps = getOps(givenExpr);
        const eOps = getOps(expectedExpr);
        if (gOps && eOps && gOps.length === 2 && eOps.length === 2) {
          if (gOps[0].isSame(eOps[1]) && gOps[1].isSame(eOps[0])) {
            return { correct: true, via: 'structural' };
          }
        }
      }
    }

    const isGivenEq = this.isEqualExpr(givenExpr);
    const isExpectedEq = this.isEqualExpr(expectedExpr);

    // Guard: one is equation and the other is expression
    if (isGivenEq !== isExpectedEq) {
      return { correct: false, via: 'structural', message: 'Equation vs expression mismatch' };
    }

    // Tier 4: Equation equivalence (rearrangements)
    if (opts.allowTier4 && isGivenEq && isExpectedEq) {
      const isGivenIdentity = this.isEquationIdentity(givenExpr);
      const isExpectedIdentity = this.isEquationIdentity(expectedExpr);
      if (isGivenIdentity !== isExpectedIdentity) {
        return { correct: false, via: 'structural', message: 'Trivial identity does not match conditional equation' };
      }
      if (isGivenIdentity && isExpectedIdentity) {
        return { correct: false, via: 'structural', message: 'Distinct identities cannot be matched via equation solving' };
      }
      const eqVerdict = this.checkEquationEquivalence(givenExpr, expectedExpr, opts);
      if (eqVerdict.correct || eqVerdict.via === 'indeterminate' || eqVerdict.via === 'numeric') {
        return eqVerdict;
      }
    }

    // Tier 3: Algebraic equivalence for expressions
    if (opts.allowTier3 && !isGivenEq && !isExpectedEq) {
      const exprVerdict = this.checkExpressionEquivalence(givenExpr, expectedExpr, opts);
      if (exprVerdict.correct || exprVerdict.via === 'indeterminate' || exprVerdict.via === 'numeric') {
        return exprVerdict;
      }
    }

    return { correct: false, via: 'structural' };
  }

  private checkExpressionEquivalence(
    given: Expression,
    expected: Expression,
    opts: MathCheckerOptions
  ): Verdict {
    // 1. Symbolic simplification comparison
    try {
      const givenSimp = given.simplify();
      const expectedSimp = expected.simplify();
      if (givenSimp.isSame(expectedSimp)) {
        return { correct: true, via: 'structural' };
      }

      // 2. Symbolic difference simplification (given - expected === 0)
      const diff = this.ce.box(['Subtract', given, expected]).simplify();
      const diffNum = toPrimitiveNumber(diff);
      if (diff.isSame(this.ce.box(0)) || diffNum === 0) {
        return { correct: true, via: 'structural' };
      }
    } catch {
      // Continue to numeric verification
    }

    // 3. Variable set inspection
    const givenVars = this.getFreeVariables(given);
    const expectedVars = this.getFreeVariables(expected);
    if (!this.setsEqual(givenVars, expectedVars)) {
      return { correct: false, via: 'structural', message: 'Variables do not match' };
    }

    // 4. Numerical sampling / counterexample search
    if (opts.allowNumericFallback) {
      return this.sampleExpressionEquivalence(given, expected, givenVars, opts);
    }

    return { correct: false, via: 'structural' };
  }

  private checkEquationEquivalence(
    given: Expression,
    expected: Expression,
    opts: MathCheckerOptions
  ): Verdict {
    const givenVars = this.getFreeVariables(given);
    const expectedVars = this.getFreeVariables(expected);

    // Guard: variable sets must match
    if (!this.setsEqual(givenVars, expectedVars)) {
      return { correct: false, via: 'structural', message: 'Variables do not match' };
    }

    // Guard: reject trivial tautologies like 0 = 0 unless expected is also tautology
    if (givenVars.size === 0 && expectedVars.size > 0) {
      return { correct: false, via: 'structural', message: 'Degenerate equation' };
    }

    const gOps = getOps(givenExprOrDefault(given));
    const eOps = getOps(expected);
    if (!gOps || !eOps || gOps.length !== 2 || eOps.length !== 2) {
      return { correct: false, via: 'structural' };
    }

    // 1. Check difference equation (A - B) vs (C - D)
    try {
      const diffG = this.ce.box(['Subtract', gOps[0], gOps[1]]).simplify();
      const diffE = this.ce.box(['Subtract', eOps[0], eOps[1]]).simplify();

      if (diffG.isSame(diffE)) {
        return { correct: true, via: 'structural' };
      }

      const diffSum = this.ce.box(['Add', diffG, diffE]).simplify();
      const sumNum = toPrimitiveNumber(diffSum);
      if (diffSum.isSame(this.ce.box(0)) || sumNum === 0) {
        return { correct: true, via: 'structural' };
      }

      const diffDiff = this.ce.box(['Subtract', diffG, diffE]).simplify();
      const diffDiffNum = toPrimitiveNumber(diffDiff);
      if (diffDiff.isSame(this.ce.box(0)) || diffDiffNum === 0) {
        return { correct: true, via: 'structural' };
      }

      const ratio = this.ce.box(['Divide', diffG, diffE]).simplify();
      const ratioNum = toPrimitiveNumber(ratio);
      if (ratioNum !== null && ratioNum !== 0) {
        return { correct: true, via: 'structural' };
      }
    } catch {
      // Continue to solve-based check
    }

    // 2. Symbolic solve & substitution
    try {
      for (const v of givenVars) {
        const solutionsRaw = solve(expected, v);
        if (Array.isArray(solutionsRaw) && solutionsRaw.length > 0) {
          for (const item of solutionsRaw) {
            if (!item || typeof item !== 'object' || !('isSame' in item)) continue;
            const sol = item as unknown as Expression;
            const solSymbols = getSymbols(sol) ?? [];
            if (givenVars.size > 1 && solSymbols.length === 0) {
              continue;
            }
            const sub = given.subs({ [v]: sol });
            const subOps = getOps(sub);
            if (subOps && subOps.length === 2) {
              const leftSimp = subOps[0].simplify();
              const rightSimp = subOps[1].simplify();
              const subDiff = this.ce.box(['Subtract', leftSimp, rightSimp]).simplify();
              const diffNum = toPrimitiveNumber(subDiff);
              if (leftSimp.isSame(rightSimp) || subDiff.isSame(this.ce.box(0)) || diffNum === 0) {
                // Verify reverse direction to ensure bidirectional implication
                const reverseRaw = solve(given, v);
                if (Array.isArray(reverseRaw) && reverseRaw.length > 0) {
                  for (const rItem of reverseRaw) {
                    if (!rItem || typeof rItem !== 'object' || !('isSame' in rItem)) continue;
                    const revSol = rItem as unknown as Expression;
                    const revSymbols = getSymbols(revSol) ?? [];
                    if (givenVars.size > 1 && revSymbols.length === 0) {
                      continue;
                    }
                    const revSub = expected.subs({ [v]: revSol });
                    const revOps = getOps(revSub);
                    if (revOps && revOps.length === 2) {
                      const rLeft = revOps[0].simplify();
                      const rRight = revOps[1].simplify();
                      const rDiff = this.ce.box(['Subtract', rLeft, rRight]).simplify();
                      const rDiffNum = toPrimitiveNumber(rDiff);
                      if (rLeft.isSame(rRight) || rDiff.isSame(this.ce.box(0)) || rDiffNum === 0) {
                        return { correct: true, via: 'structural' };
                      }
                    }
                  }
                }
              }
            }
          }
        }
      }
    } catch {
      // Continue to numerical manifold sampling
    }

    // 3. Numerical solution manifold sampling
    if (opts.allowNumericFallback) {
      return this.sampleEquationEquivalence(given, expected, givenVars, opts);
    }

    return { correct: false, via: 'structural' };
  }

  private sampleExpressionEquivalence(
    given: Expression,
    expected: Expression,
    vars: Set<string>,
    opts: MathCheckerOptions
  ): Verdict {
    const varList = Array.from(vars);
    const count = opts.sampleCount ?? 16;
    const tol = opts.tolerance ?? 1e-7;
    let testedCount = 0;

    for (let i = 0; i < count; i++) {
      const point: Record<string, number> = {};
      // Sample strictly positive numbers away from zero and integer multiples
      for (let j = 0; j < varList.length; j++) {
        point[varList[j]] = 1.35 + (i * 0.47 + j * 0.71) % 4.0;
      }

      try {
        const valG = toPrimitiveNumber(given.subs(point));
        const valE = toPrimitiveNumber(expected.subs(point));

        if (valG !== null && valE !== null) {
          testedCount++;
          const diff = Math.abs(valG - valE);
          const scale = Math.max(1, Math.abs(valG), Math.abs(valE));
          if (diff > tol * scale) {
            return { correct: false, via: 'numeric', message: 'Counterexample found' };
          }
        }
      } catch {
        return { correct: false, via: 'indeterminate', message: 'Unable to evaluate expression numerically' };
      }
    }

    if (testedCount < 3 && varList.length > 0) {
      return { correct: false, via: 'indeterminate', message: 'Insufficient evaluation points' };
    }

    return { correct: true, via: 'numeric' };
  }

  private sampleEquationEquivalence(
    given: Expression,
    expected: Expression,
    vars: Set<string>,
    opts: MathCheckerOptions
  ): Verdict {
    const varList = Array.from(vars);
    if (varList.length === 0) return { correct: false, via: 'structural' };

    const count = opts.sampleCount ?? 16;
    const tol = opts.tolerance ?? 1e-7;

    const gOps = getOps(given);
    const eOps = getOps(expected);
    if (!gOps || !eOps || gOps.length !== 2 || eOps.length !== 2) {
      return { correct: false, via: 'structural' };
    }

    // Try to solve for the first variable in expected
    const solveVar = varList[0];
    let sol: Expression | null = null;
    try {
      const raw = solve(expected, solveVar);
      if (Array.isArray(raw)) {
        for (const item of raw) {
          if (item && typeof item === 'object' && 'isSame' in item) {
            sol = item as unknown as Expression;
            break;
          }
        }
      }
    } catch {
      sol = null;
    }

    if (!sol) {
      return { correct: false, via: 'indeterminate', message: 'Unable to determine equation equivalence' };
    }

    const otherVars = varList.filter((v) => v !== solveVar);
    let testedCount = 0;

    for (let i = 0; i < count; i++) {
      const point: Record<string, number> = {};
      for (let j = 0; j < otherVars.length; j++) {
        point[otherVars[j]] = 1.25 + (i * 0.43 + j * 0.67) % 3.5;
      }

      try {
        const solvedVal = toPrimitiveNumber(sol.subs(point));
        if (solvedVal === null || Math.abs(solvedVal) < 1e-6) {
          continue;
        }
        point[solveVar] = solvedVal;

        const leftVal = toPrimitiveNumber(gOps[0].subs(point));
        const rightVal = toPrimitiveNumber(gOps[1].subs(point));

        if (leftVal !== null && rightVal !== null) {
          testedCount++;
          const diff = Math.abs(leftVal - rightVal);
          const scale = Math.max(1, Math.abs(leftVal), Math.abs(rightVal));
          if (diff > tol * scale) {
            return { correct: false, via: 'numeric', message: 'Counterexample found' };
          }
        }
      } catch {
        return { correct: false, via: 'indeterminate', message: 'Unable to evaluate equation numerically' };
      }
    }

    if (testedCount < 3) {
      return { correct: false, via: 'indeterminate', message: 'Insufficient evaluation points' };
    }

    return { correct: true, via: 'numeric' };
  }

  private isEqualExpr(expr: Expression): boolean {
    if (expr.operator === 'Equal') return true;
    if (Array.isArray(expr.json) && expr.json[0] === 'Equal') return true;
    return false;
  }

  private getFreeVariables(expr: Expression): Set<string> {
    const syms = getSymbols(expr);
    if (syms) {
      return new Set(syms);
    }
    return new Set<string>();
  }

  private setsEqual(a: Set<string>, b: Set<string>): boolean {
    if (a.size !== b.size) return false;
    for (const item of a) {
      if (!b.has(item)) return false;
    }
    return true;
  }

  private isEquationIdentity(eqExpr: Expression): boolean {
    const ops = getOps(eqExpr);
    if (!ops || ops.length < 2) return false;
    try {
      const diff = this.ce.box(['Subtract', ops[0], ops[1]]).simplify();
      if (diff.isSame(this.ce.box(0)) || toPrimitiveNumber(diff) === 0) {
        return true;
      }
    } catch {
      return false;
    }
    return false;
  }

  private checkLiteral(given: string, expected: string, opts: MathCheckerOptions): Verdict {
    const literalOpts: PreprocessOptions = { ...opts, keepTimes: true };
    const normGiven = preprocessLatex(given, literalOpts).replace(/\s+/g, '');
    const normExpected = preprocessLatex(expected, literalOpts).replace(/\s+/g, '');
    if (normGiven === normExpected) {
      return { correct: true, via: 'normalized' };
    }
    if (opts.allowSideSwap) {
      const gSides = splitTopLevelEquation(normGiven);
      const eSides = splitTopLevelEquation(normExpected);
      if (gSides && eSides && gSides[0] === eSides[1] && gSides[1] === eSides[0]) {
        return { correct: true, via: 'structural' };
      }
    }
    return {
      correct: false,
      via: 'indeterminate',
      message: 'Calculus and vector expressions are compared structurally',
    };
  }

  private checkParts(givenParts: string[], expectedParts: string[], opts: MathCheckerOptions): Verdict {
    if (givenParts.length > expectedParts.length) {
      return { correct: false, via: 'structural', message: 'Unexpected extra answer parts' };
    }

    const used = new Array<boolean>(expectedParts.length).fill(false);
    const matchCount = this.maxPartMatches(givenParts, expectedParts, 0, used, opts);

    if (givenParts.length === expectedParts.length && matchCount === expectedParts.length) {
      return { correct: true, via: 'structural' };
    }
    if (givenParts.length < expectedParts.length && matchCount === givenParts.length) {
      return { correct: false, via: 'indeterminate', message: 'Partial answer: missing remaining required parts' };
    }
    return { correct: false, via: 'structural', message: 'Not all parts match expected answer' };
  }

  private checkRelationChain(given: string, expected: string, opts: MathCheckerOptions): Verdict | null {
    const expChain = splitRelationChain(expected);
    if (!expChain || expChain.parts.length < 3) {
      return null;
    }

    const givChain = splitRelationChain(given);
    const isPureEqualityChain = expChain.ops.every((op) => op === '=');
    if (isPureEqualityChain) {
      if (!givChain || !givChain.ops.every((op) => op === '=')) {
        return { correct: false, via: 'structural', message: 'Expected an equality matching the chain' };
      }
      if (givChain.parts.length === 2) {
        const gLhs = givChain.parts[0];
        const gRhs = givChain.parts[1];
        for (let i = 0; i < expChain.parts.length; i++) {
          if (!this.checkSingle(gLhs, expChain.parts[i], opts).correct) continue;
          for (let j = 0; j < expChain.parts.length; j++) {
            if (i === j) continue;
            if (this.checkSingle(gRhs, expChain.parts[j], opts).correct) {
              return { correct: true, via: 'structural' };
            }
          }
        }
        return { correct: false, via: 'structural', message: 'Sides do not match distinct members of equality chain' };
      }
      if (givChain.parts.length !== expChain.parts.length) {
        return { correct: false, via: 'structural', message: 'Chained equality length mismatch' };
      }
      const used = new Array<boolean>(expChain.parts.length).fill(false);
      const count = this.maxPartMatches(givChain.parts, expChain.parts, 0, used, opts);
      if (count === expChain.parts.length) {
        return { correct: true, via: 'structural' };
      }
      return { correct: false, via: 'structural', message: 'Not all segments match expected equality chain' };
    }

    // Mixed relation chains (e.g. A = B < C or A = B <= C) support direct match and side-swap around '='
    if (!givChain) {
      return null;
    }
    const expEq = splitTopLevelEquation(expected);
    const givEq = splitTopLevelEquation(given);
    if (expEq && givEq) {
      const directLhs = this.checkSingle(givEq[0], expEq[0], opts).correct;
      const directRhs = this.compareInequalityClause(givEq[1], expEq[1], opts);
      if (directLhs && directRhs) {
        return { correct: true, via: 'structural' };
      }
      if (opts.allowSideSwap) {
        const swapLhs = this.checkSingle(givEq[0], expEq[1], opts).correct;
        const swapRhs = this.checkSingle(givEq[1], expEq[0], opts).correct;
        if (swapLhs && swapRhs) {
          return { correct: true, via: 'structural' };
        }
        const swapLeftIneq = this.compareInequalityClause(givEq[0], expEq[1], opts);
        const swapRightEq = this.checkSingle(givEq[1], expEq[0], opts).correct;
        if (swapLeftIneq && swapRightEq) {
          return { correct: true, via: 'structural' };
        }
      }
    }

    return { correct: false, via: 'structural', message: 'Mixed relation expression does not match' };
  }

  private compareInequalityClause(given: string, expected: string, opts: MathCheckerOptions): boolean {
    const gChain = splitRelationChain(given);
    const eChain = splitRelationChain(expected);
    if (!gChain || !eChain || gChain.ops.length !== 1 || eChain.ops.length !== 1) {
      return this.checkSingle(given, expected, opts).correct;
    }
    if (gChain.ops[0] === eChain.ops[0]) {
      return (
        this.checkSingle(gChain.parts[0], eChain.parts[0], opts).correct &&
        this.checkSingle(gChain.parts[1], eChain.parts[1], opts).correct
      );
    }
    const flipOp: Record<string, string> = {
      '<': '>',
      '>': '<',
      '\\leq': '\\geq',
      '\\geq': '\\leq',
      '\\ll': '\\gg',
      '\\gg': '\\ll',
    };
    if (flipOp[eChain.ops[0]] === gChain.ops[0]) {
      return (
        this.checkSingle(gChain.parts[0], eChain.parts[1], opts).correct &&
        this.checkSingle(gChain.parts[1], eChain.parts[0], opts).correct
      );
    }
    return false;
  }

  private maxPartMatches(
    givenParts: string[],
    expectedParts: string[],
    gIdx: number,
    used: boolean[],
    opts: MathCheckerOptions
  ): number {
    if (gIdx >= givenParts.length) return 0;
    let best = 0;
    for (let eIdx = 0; eIdx < expectedParts.length; eIdx++) {
      if (used[eIdx]) continue;
      if (!this.checkSingle(givenParts[gIdx], expectedParts[eIdx], opts).correct) continue;
      used[eIdx] = true;
      const candidate = 1 + this.maxPartMatches(givenParts, expectedParts, gIdx + 1, used, opts);
      used[eIdx] = false;
      if (candidate > best) best = candidate;
      if (best === givenParts.length - gIdx) break;
    }
    return best;
  }
}

function givenExprOrDefault(expr: Expression): Expression {
  return expr;
}

export const mathChecker = new MathChecker();
