import { describe, expect, it } from 'vitest';
import { splitAnswerParts } from './answer-parts.js';

describe('splitAnswerParts', () => {
  it('splits comma-separated equations and strips layout spacing', () => {
    const parts = splitAnswerParts(String.raw`E_b = \sigma T^4, \quad \sigma = 5.670374 \times 10^{-8}`);
    expect(parts).toEqual([String.raw`E_b = \sigma T^4`, String.raw`\sigma = 5.670374 \times 10^{-8}`]);
  });

  it('ignores escaped thin-space commas', () => {
    expect(splitAnswerParts(String.raw`a\,b`)).toEqual([String.raw`a\,b`]);
  });

  it('ignores commas inside parentheses and braces', () => {
    expect(splitAnswerParts(String.raw`\max(x, y) = {a, b}, z = 1`)).toEqual([
      String.raw`\max(x, y) = {a, b}`,
      'z = 1',
    ]);
  });
});
