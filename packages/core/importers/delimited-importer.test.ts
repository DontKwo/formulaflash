import { describe, it, expect } from 'vitest';
import { registry } from '../registry/index.js';
import { exportFlashset } from '../format/flashset.js';
import type { Card, CardSet } from '../model/index.js';
import {
  classifyAnswerChecker,
  normalizeUnicodeMath,
  unwrapMathDelimiters,
} from './math-detector.js';
import {
  detectDelimitedOrFlashset,
  parseImportInput,
  parseRfc4180Rows,
  stripHtmlAndDecodeEntities,
} from './delimited-importer.js';

describe('Math Detector & Normalization', () => {
  it('unwraps LaTeX delimiters and normalizes Unicode math symbols', () => {
    expect(unwrapMathDelimiters('$$E = mc²$$')).toEqual({ text: 'E = mc^{2}', hadMathDelimiters: true });
    expect(unwrapMathDelimiters('\\[a² + b² = c²\\]')).toEqual({
      text: 'a^{2} + b^{2} = c^{2}',
      hadMathDelimiters: true,
    });
    expect(unwrapMathDelimiters('\\(x ≤ y\\)')).toEqual({ text: 'x \\leq y', hadMathDelimiters: true });
    expect(unwrapMathDelimiters('[latex]\\alpha + \\beta[/latex]')).toEqual({
      text: '\\alpha + \\beta',
      hadMathDelimiters: true,
    });
    expect(normalizeUnicodeMath('\u03B1 \u00B1 \u03B2 \u00D7 \u03B3 \u00B7 \u03B4 \u2192 \u221E')).toBe(
      '\\alpha \\pm \\beta \\times \\gamma \\cdot \\delta \\to \\infty'
    );
    expect(normalizeUnicodeMath('x³ ≠ √y ≥ 0')).toBe('x^{3} \\neq \\sqrt y \\geq 0');
  });

  it('classifies math, numeric, and text answers accurately', () => {
    expect(classifyAnswerChecker('PV = nRT', false)).toBe('math');
    expect(classifyAnswerChecker('\\frac{1}{2}mv^2', false)).toBe('math');
    expect(classifyAnswerChecker('4n + 2', false)).toBe('math');
    expect(classifyAnswerChecker('9.81 m/s^2', false)).toBe('numeric');
    expect(classifyAnswerChecker('101.325 kPa', false)).toBe('numeric');
    expect(classifyAnswerChecker('42', false)).toBe('numeric');
    expect(classifyAnswerChecker('Inversion of configuration', false)).toBe('text');
    expect(classifyAnswerChecker('Aldehyde', false)).toBe('text');
    expect(classifyAnswerChecker('sp2', false)).toBe('text');
    expect(classifyAnswerChecker('acid-base neutralization', false)).toBe('text');
  });
});

describe('Delimited & Flashset Importer', () => {
  it('is registered on the core plugin registry', () => {
    const imp = registry.get('importers', 'delimited');
    expect(imp).toBeDefined();
    expect(imp.detect?.('Ideal Gas\tPV = nRT')).toBe(true);
  });

  it('parses RFC 4180 CSV with BOM, CRLF, quoted commas, escaped quotes, and multiline fields', () => {
    const csv =
      '\uFEFFFront,Back,Hint\r\n' +
      '"Newton, ""Second"" Law","F = ma","Force, mass"\r\n' +
      '"Kinetic\nEnergy","$$E_k = \\frac{1}{2}mv²$$","Motion energy"\r\n';

    const rows = parseRfc4180Rows(csv.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n'), ',');
    expect(rows.length).toBe(3);
    expect(rows[1][0]).toBe('Newton, "Second" Law');

    const res = parseImportInput(csv);
    expect(res.format).toBe('csv');
    expect(res.detectedDelimiter).toBe(',');
    expect(res.cards.length).toBe(2);
    expect(res.cards[0].prompt).toBe('Newton, "Second" Law');
    expect(res.cards[0].latexAnswer).toBe('F = ma');
    expect(res.cards[0].checker).toBe('math');
    expect(res.cards[1].prompt).toBe('Kinetic Energy');
    expect(res.cards[1].latexAnswer).toBe('E_k = \\frac{1}{2}mv^{2}');
    expect(res.cards[1].hint).toBe('Motion energy');
  });

  it('parses Anki directives, tags column, and strips XSS HTML safely', () => {
    const ankiTsv = [
      '#separator:tab',
      '#html:true',
      '#deck:Organic Chemistry',
      '#tags column:3',
      '<b>Aldehyde group</b><script>window.__xss=true</script><br>Structure?<script>alert(1)</script>\tAldehyde\torganic functional-groups',
      'What is &alpha; decay mass change?\t4\tnuclear',
      'State [latex]x^2 + y^2 = r^2[/latex]\t\\(x^2 + y^2 = r^2\\)\tgeometry',
    ].join('\n');

    const res = parseImportInput(ankiTsv);
    expect(res.format).toBe('tsv');
    expect(res.setCategory).toBe('Organic Chemistry');
    expect(res.cards.length).toBe(3);

    expect(res.cards[0].prompt).toBe('Aldehyde group Structure?');
    expect(res.cards[0].prompt).not.toContain('<script>');
    expect(res.cards[0].latexAnswer).toBe('Aldehyde');
    expect(res.cards[0].checker).toBe('text');
    expect(res.cards[0].tags).toEqual(['organic', 'functional-groups']);

    expect(res.cards[1].prompt).toContain('\u03B1');
    expect(res.cards[1].latexAnswer).toBe('4');
    expect(res.cards[1].checker).toBe('numeric');

    expect(res.cards[2].prompt).toBe('State $x^2 + y^2 = r^2$');
    expect(res.cards[2].latexAnswer).toBe('x^2 + y^2 = r^2');
    expect(res.cards[2].checker).toBe('math');
  });

  it('decodes HTML entities without re-injecting executable markup', () => {
    const cleaned = stripHtmlAndDecodeEntities('<p>A &times; B &le; C &amp; &lt;tag&gt;</p><style>body{}</style>');
    expect(cleaned).toBe('A \u00D7 B \u2264 C & <tag>');
  });

  it('supports Quizlet custom delimiters and Front/Back swap', () => {
    const input = 'PV = nRT | Ideal gas law\nV = IR | Ohms law';
    const res = parseImportInput(input, { swapFrontBack: true });
    expect(res.format).toBe('pipe');
    expect(res.detectedDelimiter).toBe('|');
    expect(res.cards[0].prompt).toBe('Ideal gas law');
    expect(res.cards[0].latexAnswer).toBe('PV = nRT');
    expect(res.cards[0].checker).toBe('math');
  });

  it('handles hyphen-spaced delimiter and auto-detection', () => {
    const input = 'Carboxylic acid - -COOH group\nEster - -COOR derivative';
    const res = parseImportInput(input);
    expect(res.format).toBe('hyphen');
    expect(res.cards.length).toBe(2);
    expect(res.cards[0].checker).toBe('text');
  });

  it('passes through valid .flashset bundles and reports invalid JSON cleanly', () => {
    const set: CardSet = {
      id: 'fs-1',
      title: 'Physical Chemistry',
      tags: ['Chemistry'],
      createdAt: 1000,
      updatedAt: 1000,
      settings: {},
      defaultCardType: 'equation',
      extra: {},
      glossary: { R: { symbol: 'R', name: 'Gas constant', units: 'J/(mol*K)' } },
    };
    const cards: Card[] = [
      {
        id: 'c-1',
        setId: 'fs-1',
        order: 0,
        type: 'equation',
        front: [{ t: 'text', v: 'Ideal gas equation' }],
        back: [{ t: 'math', latex: 'PV = nRT' }],
        answer: { checker: 'math', accepted: [{ content: [{ t: 'math', latex: 'PV = nRT' }] }], options: {} },
        hints: [[{ t: 'text', v: 'PV equals nRT' }]],
        explanation: [{ t: 'text', v: 'State equation.' }],
        tags: ['gases'],
        starred: false,
        media: [],
        extra: { title: 'Ideal Gas Law' },
        createdAt: 1000,
        updatedAt: 1000,
      },
    ];

    const json = exportFlashset(set, cards);
    expect(detectDelimitedOrFlashset(json)).toBe(true);

    const parsed = parseImportInput(json);
    expect(parsed.format).toBe('flashset');
    expect(parsed.setTitle).toBe('Physical Chemistry');
    expect(parsed.glossary?.R.name).toBe('Gas constant');
    expect(parsed.cards.length).toBe(1);
    expect(parsed.cards[0].title).toBe('Ideal Gas Law');
    expect(parsed.cards[0].latexAnswer).toBe('PV = nRT');
    expect(parsed.cards[0].checker).toBe('math');

    const bad = parseImportInput('{ "broken": true }');
    expect(bad.format).toBe('flashset');
    expect(bad.cards.length).toBe(0);
    expect(bad.warnings.length).toBeGreaterThan(0);
  });
});
