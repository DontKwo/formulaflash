import { describe, expect, it } from 'vitest';
import { splitAnswerParts } from './answer-parts.js';

describe('splitAnswerParts', () => {
  const partCases: Array<[string, string[]]> = [
    [
      String.raw`E_b = \sigma T^4, \quad \sigma = 5.670374 \times 10^{-8}`,
      [String.raw`E_b = \sigma T^4`, String.raw`\sigma = 5.670374 \times 10^{-8}`],
    ],
    [String.raw`a\,b`, [String.raw`a\,b`]],
    [String.raw`\max(x, y) = {a, b}, z = 1`, [String.raw`\max(x, y) = {a, b}`, 'z = 1']],
    ['', []],
    ['   ', []],
    ['[a, b], c = 2', ['[a, b]', 'c = 2']],
    [String.raw`x = 1, \; y = 2`, ['x = 1', 'y = 2']],
    [String.raw`a\left(b, c\right), d = 0`, [String.raw`a\left(b, c\right)`, 'd = 0']],
    ['F = m a', ['F = m a']],
  ];

  for (const [input, expected] of partCases) {
    it(`splits "${input || '<empty>'}" accurately`, () => {
      expect(splitAnswerParts(input)).toEqual(expected);
    });
  }
});
