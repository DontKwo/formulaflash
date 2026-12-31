import { describe, expect, it } from 'vitest';
import { insertImplicitProduct, preprocessLatex } from './preprocess.js';

describe('insertImplicitProduct and bold symbol preprocessing', () => {
  const productCases: Array<[string, string]> = [
    ['m(v_2 - v_1)', String.raw`m \cdot (v_2 - v_1)`],
    [String.raw`\rho(u + v)`, String.raw`\rho \cdot (u + v)`],
    ['x^2(y + 1)', String.raw`x^2 \cdot (y + 1)`],
    [String.raw`x^{2}(y + 1)`, String.raw`x^{2} \cdot (y + 1)`],
    [String.raw`v_1(a + b)`, String.raw`v_1 \cdot (a + b)`],
    [String.raw`\vec{a}(b + c)`, String.raw`\vec{a} \cdot (b + c)`],
    ['2(x + 1)', String.raw`2 \cdot (x + 1)`],
    [String.raw`\sin(x)`, String.raw`\sin(x)`],
    [String.raw`\sin^2(x)`, String.raw`\sin^2(x)`],
    [String.raw`\cos(x)`, String.raw`\cos(x)`],
    [String.raw`\ln(x y)`, String.raw`\ln(x y)`],
    [String.raw`\log_2(x)`, String.raw`\log_2(x)`],
  ];

  for (const [input, expected] of productCases) {
    it(`normalizes implicit products for "${input}"`, () => {
      expect(insertImplicitProduct(input)).toBe(expected);
    });
  }

  it('normalizes left/right delimiters and unwraps \\mathbf non-unit variables', () => {
    expect(preprocessLatex(String.raw`Q=mc\left(T_2-T_1\right)`)).toBe(String.raw`Q=mc \cdot (T_{2}-T_{1})`);
    expect(preprocessLatex(String.raw`\mathbf{F} = m \mathbf{a}`)).toBe('F=m a');
    expect(preprocessLatex(String.raw`5\,\mathrm{F}`)).toBe(String.raw`5 \mathrm{F}`);
  });
});
