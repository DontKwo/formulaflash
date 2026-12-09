import { describe, expect, it } from 'vitest';
import { insertImplicitProduct, preprocessLatex } from './preprocess.js';

describe('insertImplicitProduct and bold symbol preprocessing', () => {
  it('inserts explicit \\cdot before parenthesized factors', () => {
    expect(insertImplicitProduct('m(v_2 - v_1)')).toBe(String.raw`m \cdot (v_2 - v_1)`);
    expect(insertImplicitProduct(String.raw`\rho(u + v)`)).toBe(String.raw`\rho \cdot (u + v)`);
    expect(insertImplicitProduct('x^2(y + 1)')).toBe(String.raw`x^2 \cdot (y + 1)`);
  });

  it('keeps function calls intact', () => {
    expect(insertImplicitProduct(String.raw`\sin(x)`)).toBe(String.raw`\sin(x)`);
    expect(insertImplicitProduct(String.raw`\sin^2(x)`)).toBe(String.raw`\sin^2(x)`);
    expect(insertImplicitProduct(String.raw`\ln(x y)`)).toBe(String.raw`\ln(x y)`);
    expect(insertImplicitProduct(String.raw`\log_2(x)`)).toBe(String.raw`\log_2(x)`);
  });

  it('strips \\mathbf wrappers even when letter collides with unit symbol', () => {
    expect(preprocessLatex(String.raw`\mathbf{F} = m \mathbf{a}`)).toBe('F=m a');
    expect(preprocessLatex(String.raw`5\,\mathrm{F}`)).toBe(String.raw`5 \mathrm{F}`);
  });
});
