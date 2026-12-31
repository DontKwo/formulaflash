import { describe, expect, it } from 'vitest';
import { MathChecker } from './math-checker.js';

describe('MathChecker star superscripts, decimal commas, and chained equalities', () => {
  const checker = new MathChecker();

  it('treats star superscripts (T^*, p^*, beta^*) as distinct identifiers (#38)', () => {
    expect(checker.check(String.raw`0.09 = \beta^*`, String.raw`\beta^* = 0.09`).correct).toBe(true);
    expect(checker.check(String.raw`\beta^{\ast} = 0.09`, String.raw`\beta^* = 0.09`).correct).toBe(true);
    const wrong = checker.check(String.raw`\beta^* = 0.09 + 1`, String.raw`\beta^* = 0.09`);
    expect(wrong.correct).toBe(false);
    expect(wrong.via).not.toBe('indeterminate');
    expect(checker.check(String.raw`T^* = \frac{T}{\epsilon}`, String.raw`\frac{T}{\epsilon} = T^*`).correct).toBe(true);
  });

  it('supports European decimal commas while leaving function calls untouched (#36)', () => {
    const opts = { decimalComma: true };
    expect(checker.check('1,5 x', '1.5 x', opts).correct).toBe(true);
    expect(checker.check('f(1,5)', 'f(1,5)', opts).correct).toBe(true);
    expect(checker.check('f(1,5)', 'f(1.5)', opts).correct).toBe(false);
    expect(checker.check('x = 1,5, y = 2,5', 'y = 2.5, x = 1.5', opts).correct).toBe(true);
    expect(checker.check('1,5 x', '1.5 x', { decimalComma: false }).correct).toBe(false);
  });

  it('accepts valid links and rearrangements of chained equalities (#37)', () => {
    const chain = 'a = b = c';
    expect(checker.check('a = c', chain).correct).toBe(true);
    expect(checker.check('c = a', chain).correct).toBe(true);
    expect(checker.check('b = c', chain).correct).toBe(true);
    expect(checker.check('c = b = a', chain).correct).toBe(true);
    expect(checker.check('a = c + 1', chain).correct).toBe(false);
    expect(checker.check('a = a', chain).correct).toBe(false);
  });
});
