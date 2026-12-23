import { solve, type ComputeEngine, type Expression } from '@cortex-js/compute-engine';
import type { Verdict } from './types.js';
import type { MathCheckerOptions } from './math-checker.js';
import {
  getFreeVariables,
  getOps,
  getSymbols,
  setsEqual,
  toPrimitiveNumber,
} from './math-ast.js';

/**
 * Evaluates numeric equivalence across positive non-zero sample points for expressions.
 */
export function sampleExpressionEquivalence(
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
    for (let j = 0; j < varList.length; j++) {
      point[varList[j]] = 1.35 + ((i * 0.47 + j * 0.71) % 4.0);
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

/**
 * Evaluates manifold equivalence between two equations via symbolic solving plus sampling.
 */
export function sampleEquationEquivalence(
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
      point[otherVars[j]] = 1.25 + ((i * 0.43 + j * 0.67) % 3.5);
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

/**
 * Checks symbolic and numeric equivalence for non-equality expressions.
 */
export function checkExpressionEquivalence(
  ce: ComputeEngine,
  given: Expression,
  expected: Expression,
  opts: MathCheckerOptions
): Verdict {
  try {
    const givenSimp = given.simplify();
    const expectedSimp = expected.simplify();
    if (givenSimp.isSame(expectedSimp)) {
      return { correct: true, via: 'structural' };
    }
    const diff = ce.box(['Subtract', given, expected]).simplify();
    const diffNum = toPrimitiveNumber(diff);
    if (diff.isSame(ce.box(0)) || diffNum === 0) {
      return { correct: true, via: 'structural' };
    }
  } catch {
    // Continue to numeric verification
  }

  const givenVars = getFreeVariables(given);
  const expectedVars = getFreeVariables(expected);
  if (!setsEqual(givenVars, expectedVars)) {
    return { correct: false, via: 'structural', message: 'Variables do not match' };
  }

  if (opts.allowNumericFallback) {
    return sampleExpressionEquivalence(given, expected, givenVars, opts);
  }

  return { correct: false, via: 'structural' };
}

/**
 * Checks symbolic and bidirectional solve equivalence for two equations.
 */
export function checkEquationEquivalence(
  ce: ComputeEngine,
  given: Expression,
  expected: Expression,
  opts: MathCheckerOptions
): Verdict {
  const givenVars = getFreeVariables(given);
  const expectedVars = getFreeVariables(expected);
  if (!setsEqual(givenVars, expectedVars)) {
    return { correct: false, via: 'structural', message: 'Variables do not match' };
  }
  if (givenVars.size === 0 && expectedVars.size > 0) {
    return { correct: false, via: 'structural', message: 'Degenerate equation' };
  }

  const gOps = getOps(given);
  const eOps = getOps(expected);
  if (!gOps || !eOps || gOps.length !== 2 || eOps.length !== 2) {
    return { correct: false, via: 'structural' };
  }

  try {
    const diffG = ce.box(['Subtract', gOps[0], gOps[1]]).simplify();
    const diffE = ce.box(['Subtract', eOps[0], eOps[1]]).simplify();
    if (diffG.isSame(diffE)) {
      return { correct: true, via: 'structural' };
    }
    const diffSum = ce.box(['Add', diffG, diffE]).simplify();
    if (diffSum.isSame(ce.box(0)) || toPrimitiveNumber(diffSum) === 0) {
      return { correct: true, via: 'structural' };
    }
    const diffDiff = ce.box(['Subtract', diffG, diffE]).simplify();
    if (diffDiff.isSame(ce.box(0)) || toPrimitiveNumber(diffDiff) === 0) {
      return { correct: true, via: 'structural' };
    }
    const ratio = ce.box(['Divide', diffG, diffE]).simplify();
    const ratioNum = toPrimitiveNumber(ratio);
    if (ratioNum !== null && ratioNum !== 0) {
      return { correct: true, via: 'structural' };
    }
  } catch {
    // Continue to solve-based check
  }

  try {
    for (const v of givenVars) {
      const solutionsRaw = solve(expected, v);
      if (!Array.isArray(solutionsRaw) || solutionsRaw.length === 0) continue;
      for (const item of solutionsRaw) {
        if (!item || typeof item !== 'object' || !('isSame' in item)) continue;
        const sol = item as unknown as Expression;
        if (givenVars.size > 1 && (getSymbols(sol) ?? []).length === 0) continue;
        const subOps = getOps(given.subs({ [v]: sol }));
        if (!subOps || subOps.length !== 2) continue;
        const leftSimp = subOps[0].simplify();
        const rightSimp = subOps[1].simplify();
        const subDiff = ce.box(['Subtract', leftSimp, rightSimp]).simplify();
        if (!leftSimp.isSame(rightSimp) && !subDiff.isSame(ce.box(0)) && toPrimitiveNumber(subDiff) !== 0) continue;

        const reverseRaw = solve(given, v);
        if (!Array.isArray(reverseRaw) || reverseRaw.length === 0) continue;
        for (const rItem of reverseRaw) {
          if (!rItem || typeof rItem !== 'object' || !('isSame' in rItem)) continue;
          const revSol = rItem as unknown as Expression;
          if (givenVars.size > 1 && (getSymbols(revSol) ?? []).length === 0) continue;
          const revOps = getOps(expected.subs({ [v]: revSol }));
          if (!revOps || revOps.length !== 2) continue;
          const rLeft = revOps[0].simplify();
          const rRight = revOps[1].simplify();
          const rDiff = ce.box(['Subtract', rLeft, rRight]).simplify();
          if (rLeft.isSame(rRight) || rDiff.isSame(ce.box(0)) || toPrimitiveNumber(rDiff) === 0) {
            return { correct: true, via: 'structural' };
          }
        }
      }
    }
  } catch {
    // Continue to numeric manifold sampling
  }

  if (opts.allowNumericFallback) {
    return sampleEquationEquivalence(given, expected, givenVars, opts);
  }
  return { correct: false, via: 'structural' };
}
