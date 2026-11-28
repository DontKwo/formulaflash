import { describe, it, expect } from 'vitest';
import { STARTER_DECKS, getStarterDeck } from './index.js';
import { mathChecker } from '../checking/math-checker.js';
import { textChecker } from '../checking/text-checker.js';

function checkBalancedDelimiters(text: string): boolean {
  let braces = 0;
  let brackets = 0;
  for (const ch of text) {
    if (ch === '{') braces++;
    else if (ch === '}') braces--;
    else if (ch === '[') brackets++;
    else if (ch === ']') brackets--;
    if (braces < 0 || brackets < 0) return false;
  }
  return braces === 0 && brackets === 0;
}

describe('Starter Decks Validation', () => {
  const deckKeys = Object.keys(STARTER_DECKS);

  it('contains curated undergraduate STEM decks plus CFD discovery entry', () => {
    expect(deckKeys).toContain('algebra');
    expect(deckKeys).toContain('trigonometry');
    expect(deckKeys).toContain('calculus');
    expect(deckKeys).toContain('linear-algebra');
    expect(deckKeys).toContain('differential-equations');
    expect(deckKeys).toContain('physics');
    expect(deckKeys).toContain('thermodynamics');
    expect(deckKeys).toContain('chemistry');
    expect(deckKeys).toContain('cfd');
  });

  it('resolves decks by both key and deck id', () => {
    for (const key of deckKeys) {
      const byKey = getStarterDeck(key);
      expect(byKey).toBeDefined();
      const byId = getStarterDeck(byKey!.id);
      expect(byId).toBe(byKey);
    }
  });

  it('ensures globally unique card IDs across all starter decks', () => {
    const seen = new Set<string>();
    for (const key of deckKeys) {
      const deck = getStarterDeck(key)!;
      for (const card of deck.cards) {
        expect(seen.has(card.id), `Duplicate card id ${card.id}`).toBe(false);
        seen.add(card.id);
      }
    }
  });

  for (const key of deckKeys) {
    const deck = getStarterDeck(key);

    describe(`Deck: ${key}`, () => {
      it('has valid deck metadata', () => {
        expect(deck).toBeDefined();
        expect(deck!.id).toBeTruthy();
        expect(deck!.title).toBeTruthy();
        expect(deck!.description).toBeTruthy();
        expect(deck!.cards.length).toBeGreaterThan(0);
      });

      it('validates card fields, balanced delimiters, checker dispatch, and non-identical alternates', () => {
        for (const card of deck!.cards) {
          expect(card.id).toBeTruthy();
          expect(card.title).toBeTruthy();
          expect(card.prompt).toBeTruthy();
          expect(card.shortPrompt).toBeTruthy();
          expect(card.cheatSheetNote).toBeTruthy();
          expect(card.latexAnswer).toBeTruthy();
          expect(card.explanation).toBeTruthy();
          expect(checkBalancedDelimiters(card.latexAnswer)).toBe(true);

          if (card.checker === 'text') {
            const textVerdict = textChecker.check(card.latexAnswer, card.latexAnswer);
            expect(textVerdict.correct).toBe(true);
            for (const alt of card.alternates ?? []) {
              if (alt !== card.latexAnswer && alt.toLowerCase() !== card.latexAnswer.toLowerCase()) {
                expect(alt.trim().length).toBeGreaterThan(0);
              } else {
                const altTextVerdict = textChecker.check(alt, card.latexAnswer);
                expect(altTextVerdict.correct).toBe(true);
              }
            }
          } else {
            const verdict = mathChecker.check(card.latexAnswer, card.latexAnswer);
            expect(verdict.correct).toBe(true);
            for (const alt of card.alternates ?? []) {
              expect(alt).not.toBe(card.latexAnswer);
              const altVerdict = mathChecker.check(alt, card.latexAnswer);
              expect(altVerdict.correct, `Alternate "${alt}" failed for ${card.id}`).toBe(true);
            }
          }
        }
      });
    });
  }
});
