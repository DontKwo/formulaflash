import { ComputeEngine, type Expression } from '@cortex-js/compute-engine';
import type { AnswerChecker, Verdict } from './types.js';
import { convertGroupingBrackets, preprocessLatex, type PreprocessOptions } from '../math/preprocess.js';
import { splitAnswerParts, splitRelationChain, splitTopLevelEquation, stripConditionNote } from '../math/answer-parts.js';
import { checkDomainCompatibility } from '../math/domain.js';
import {
  getOps,
  hasErrorNode,
  isEqualExpr,
  isEquationIdentity,
  needsLiteralComparison,
} from './math-ast.js';
import { checkEquationEquivalence, checkExpressionEquivalence } from './math-equivalence.js';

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

let sharedEngine: ComputeEngine | null = null;
const VERDICT_CACHE_MAX = 1024;
const verdictCache = new Map<string, Verdict>();

function getSharedEngine(): ComputeEngine {
  if (!sharedEngine) {
    sharedEngine = new ComputeEngine();
  }
  return sharedEngine;
}

/**
 * Multi-tier symbolic, structural, and numeric LaTeX equivalence checker.
 */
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
      result =
        givenParts.length > 1 || expectedParts.length > 1
          ? this.checkParts(givenParts, expectedParts, opts)
          : this.checkSingle(given, expected, opts);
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

    if (opts.allowTier1) {
      if (preprocessedGiven.replace(/\s+/g, '') === preprocessedExpected.replace(/\s+/g, '')) {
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

    if (opts.strictDomains) {
      const domainResult = checkDomainCompatibility(preprocessedGiven, preprocessedExpected);
      if (!domainResult.compatible) {
        return { correct: false, via: 'structural', message: domainResult.notes };
      }
    }

    if (opts.allowTier2) {
      if (givenExpr.isSame(expectedExpr)) {
        return { correct: true, via: 'structural' };
      }
      if (opts.allowSideSwap && isEqualExpr(givenExpr) && isEqualExpr(expectedExpr)) {
        const gOps = getOps(givenExpr);
        const eOps = getOps(expectedExpr);
        if (gOps && eOps && gOps.length === 2 && eOps.length === 2) {
          if (gOps[0].isSame(eOps[1]) && gOps[1].isSame(eOps[0])) {
            return { correct: true, via: 'structural' };
          }
        }
      }
    }

    const isGivenEq = isEqualExpr(givenExpr);
    const isExpectedEq = isEqualExpr(expectedExpr);
    if (isGivenEq !== isExpectedEq) {
      return { correct: false, via: 'structural', message: 'Equation vs expression mismatch' };
    }

    if (opts.allowTier4 && isGivenEq && isExpectedEq) {
      const isGivenIdentity = isEquationIdentity(this.ce, givenExpr);
      const isExpectedIdentity = isEquationIdentity(this.ce, expectedExpr);
      if (isGivenIdentity !== isExpectedIdentity) {
        return { correct: false, via: 'structural', message: 'Trivial identity does not match conditional equation' };
      }
      if (isGivenIdentity && isExpectedIdentity) {
        return { correct: false, via: 'structural', message: 'Distinct identities cannot be matched via equation solving' };
      }
      const eqVerdict = checkEquationEquivalence(this.ce, givenExpr, expectedExpr, opts);
      if (eqVerdict.correct || eqVerdict.via === 'indeterminate' || eqVerdict.via === 'numeric') {
        return eqVerdict;
      }
    }

    if (opts.allowTier3 && !isGivenEq && !isExpectedEq) {
      const exprVerdict = checkExpressionEquivalence(this.ce, givenExpr, expectedExpr, opts);
      if (exprVerdict.correct || exprVerdict.via === 'indeterminate' || exprVerdict.via === 'numeric') {
        return exprVerdict;
      }
    }

    return { correct: false, via: 'structural' };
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
    if (!expChain || expChain.parts.length < 3) return null;

    const givChain = splitRelationChain(given);
    if (expChain.ops.every((op) => op === '=')) {
      if (!givChain || !givChain.ops.every((op) => op === '=')) {
        return { correct: false, via: 'structural', message: 'Expected an equality matching the chain' };
      }
      if (givChain.parts.length === 2) {
        const [gLhs, gRhs] = givChain.parts;
        for (let i = 0; i < expChain.parts.length; i++) {
          if (!this.checkSingle(gLhs, expChain.parts[i], opts).correct) continue;
          for (let j = 0; j < expChain.parts.length; j++) {
            if (i !== j && this.checkSingle(gRhs, expChain.parts[j], opts).correct) {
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
      return count === expChain.parts.length
        ? { correct: true, via: 'structural' }
        : { correct: false, via: 'structural', message: 'Not all segments match expected equality chain' };
    }

    if (!givChain) return null;
    const expEq = splitTopLevelEquation(expected);
    const givEq = splitTopLevelEquation(given);
    if (expEq && givEq) {
      if (this.checkSingle(givEq[0], expEq[0], opts).correct && this.compareInequalityClause(givEq[1], expEq[1], opts)) {
        return { correct: true, via: 'structural' };
      }
      if (opts.allowSideSwap) {
        if (this.checkSingle(givEq[0], expEq[1], opts).correct && this.checkSingle(givEq[1], expEq[0], opts).correct) {
          return { correct: true, via: 'structural' };
        }
        if (this.compareInequalityClause(givEq[0], expEq[1], opts) && this.checkSingle(givEq[1], expEq[0], opts).correct) {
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
      '<': '>', '>': '<', '\\leq': '\\geq', '\\geq': '\\leq', '\\ll': '\\gg', '\\gg': '\\ll',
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
      if (used[eIdx] || !this.checkSingle(givenParts[gIdx], expectedParts[eIdx], opts).correct) continue;
      used[eIdx] = true;
      const candidate = 1 + this.maxPartMatches(givenParts, expectedParts, gIdx + 1, used, opts);
      used[eIdx] = false;
      if (candidate > best) best = candidate;
      if (best === givenParts.length - gIdx) break;
    }
    return best;
  }
}

export const mathChecker = new MathChecker();
