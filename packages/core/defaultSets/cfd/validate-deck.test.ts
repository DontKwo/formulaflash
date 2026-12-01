import { describe, it, expect } from 'vitest';
import { validateCfdDefaultDeck } from './validate-script.js';
import { CFD_COMPLETE_DECK } from './index.js';
import { CFD_GLOSSARY } from './glossary.js';
import { CFD_BASICS_SPACE_CARDS, CFD_BASICS_GLOSSARY } from '../cfd-basics/index.js';
import { detectFormulaTerms } from '../../math/terms.js';
import { resolveCardTerm } from '../../model/index.js';

describe('CFD Default Deck Automated Validation', () => {
  it('validates all schema, uniqueness, balance, and checker rules', () => {
    const report = validateCfdDefaultDeck();
    if (report.errors.length > 0) {
      console.error('Validation errors found:', report.errors);
    }
    expect(report.errors).toEqual([]);
    expect(report.totalCards).toBe(CFD_COMPLETE_DECK.length);
    expect(report.totalCards).toBeGreaterThanOrEqual(350);
    expect(report.categories.length).toBe(12);
    for (const cat of report.categories) {
      expect(cat.count).toBeGreaterThanOrEqual(5);
    }
  });

  it('validates that every detected term across all CFD cards and CFD Basics resolves cleanly', () => {
    const decks = [
      { cards: CFD_COMPLETE_DECK, glossary: CFD_GLOSSARY },
      { cards: CFD_BASICS_SPACE_CARDS, glossary: CFD_BASICS_GLOSSARY },
    ];
    for (const deck of decks) {
      let totalDetected = 0;
      let totalResolved = 0;
      const missing: { cardId: string; sym: string }[] = [];

      for (const card of deck.cards) {
        const terms = detectFormulaTerms(card.latexAnswer);
        totalDetected += terms.length;
        for (const sym of terms) {
          const resolved = resolveCardTerm(sym, card.terms, deck.glossary);
          if (resolved && resolved.definition && resolved.definition.trim().length > 0) {
            totalResolved++;
          } else {
            missing.push({ cardId: card.id, sym });
          }
        }
      }

      expect(missing).toEqual([]);
      expect(totalDetected).toBeGreaterThan(0);
      expect(totalResolved).toBe(totalDetected);
    }
  });

  it('enforces clean, human-authored glossary metadata without synthetic filler or raw symbols in shortName', () => {
    for (const [key, term] of Object.entries(CFD_GLOSSARY)) {
      const def = term.definition ?? '';
      const shortName = term.shortName ?? '';
      expect(def, `Synthetic phrase in ${key}`).not.toMatch(/evaluated at or associated with|appearing in|Quantity /i);
      expect(shortName, `Unrendered or redundant symbol in shortName for ${key}: "${shortName}"`).not.toMatch(
        /[\\_{}]|\bR_u\b|\bC_L\b|\bT_w\b|\bCd\b|\boverline\b/
      );
      expect(shortName.trim().length, `Empty shortName for ${key}`).toBeGreaterThan(0);
    }
  });
});
