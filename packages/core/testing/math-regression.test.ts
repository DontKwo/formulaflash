import { describe, expect, it } from 'vitest';
import { MathChecker } from '../checking/math-checker.js';
import { getStarterDeck } from '../defaultSets/index.js';
import { REGRESSION_CASES } from './math-regression-corpus.js';

describe('MathChecker regression corpus', () => {
  for (const item of REGRESSION_CASES) {
    it(`${item.id} (${item.want})`, () => {
      const checker = new MathChecker();
      const verdict = checker.check(item.given, item.expected);
      expect(verdict.correct, `${item.id}: ${JSON.stringify(verdict)}`).toBe(item.want === 'correct');
      if (item.want === 'wrong') {
        expect(verdict.via, `${item.id}: expected definite wrong`).not.toBe('indeterminate');
      } else if (item.want === 'indeterminate') {
        expect(verdict.via, `${item.id}: expected indeterminate`).toBe('indeterminate');
      }
    });
  }

  it('gives the same verdict before and after grading 150 other cards', () => {
    const checker = new MathChecker();
    const given = String.raw`p = \frac{R T}{v - b} - \frac{a}{\sqrt{T} v (v + b)} + 1`;
    const expected = String.raw`p = \frac{R T}{v - b} - \frac{a}{\sqrt{T} v (v + b)}`;
    const cfdCards = getStarterDeck('cfd')?.cards ?? [];
    expect(cfdCards.length).toBeGreaterThanOrEqual(150);
    const before = checker.check(given, expected);
    for (const card of cfdCards.slice(0, 150)) {
      checker.check(`${card.latexAnswer} + 1`, card.latexAnswer);
    }
    expect(checker.check(given, expected)).toEqual(before);
    expect(before.correct).toBe(false);
  }, 600_000);
});
