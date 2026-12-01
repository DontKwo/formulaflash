import { describe, it, expect } from 'vitest';
import katex from 'katex';
import {
  CFD_COMPLETE_DECK,
  CFD_BASICS_SPACE_CARDS,
  CFD_GLOSSARY,
  CFD_BASICS_GLOSSARY,
  detectFormulaTerms,
} from '@formulaflash/core';

function extractDollarMath(text?: string): string[] {
  if (!text) return [];
  const matches: string[] = [];
  const regex = /\$([^$]+)\$/g;
  let m: RegExpExecArray | null;
  while ((m = regex.exec(text)) !== null) {
    matches.push(m[1]);
  }
  return matches;
}

describe('CFD KaTeX Rendering Validation', () => {
  it('renders all card formulas, inline math, and detected symbols cleanly in KaTeX', () => {
    const allCards = [...CFD_COMPLETE_DECK, ...CFD_BASICS_SPACE_CARDS];
    for (const card of allCards) {
      expect((): string =>
        katex.renderToString(card.latexAnswer, { displayMode: true, strict: false, throwOnError: true })
      ).not.toThrow();

      for (const sym of detectFormulaTerms(card.latexAnswer)) {
        expect((): string =>
          katex.renderToString(sym, { displayMode: false, strict: false, throwOnError: true })
        ).not.toThrow();
      }

      for (const field of [card.title, card.prompt, card.shortPrompt, card.hint, card.explanation]) {
        for (const expr of extractDollarMath(field)) {
          expect((): string =>
            katex.renderToString(expr, { displayMode: false, strict: false, throwOnError: true })
          ).not.toThrow();
        }
      }
    }
  });

  it('renders every glossary symbol and inline math segment cleanly in KaTeX without fallback errors', () => {
    for (const glossary of [CFD_GLOSSARY, CFD_BASICS_GLOSSARY]) {
      for (const [key, term] of Object.entries(glossary)) {
        expect(
          (): string =>
            katex.renderToString(term.symbol, { displayMode: false, strict: false, throwOnError: true }),
          `KaTeX failed on glossary symbol ${key}`
        ).not.toThrow();

        for (const expr of [...extractDollarMath(term.name), ...extractDollarMath(term.definition)]) {
          expect(
            (): string =>
              katex.renderToString(expr, { displayMode: false, strict: false, throwOnError: true }),
            `KaTeX failed on inline math "${expr}" in ${key}`
          ).not.toThrow();
        }
      }
    }
  });
});
