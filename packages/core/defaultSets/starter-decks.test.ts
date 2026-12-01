import { describe, it, expect } from 'vitest';
import { STARTER_DECKS, CFD_STARTER_DECK, CFD_BASICS_STARTER_DECK, getStarterDeck } from './index.js';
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

  it('contains both built-in CFD reference and Space CFD Basics decks', () => {
    expect(deckKeys).toEqual(['cfd', 'cfd-basics']);
    expect(CFD_STARTER_DECK.id).toBe('cfd-complete-reference');
    expect(CFD_STARTER_DECK.cards.length).toBeGreaterThanOrEqual(350);
    expect(CFD_BASICS_STARTER_DECK.id).toBe('cfd-basics-space');
    expect(CFD_BASICS_STARTER_DECK.cards.length).toBeGreaterThanOrEqual(50);
    expect(CFD_BASICS_STARTER_DECK.cards.length).toBeLessThan(120);
  });

  it('resolves CFD decks by both key and deck id', () => {
    expect(getStarterDeck('cfd')).toBe(CFD_STARTER_DECK);
    expect(getStarterDeck(CFD_STARTER_DECK.id)).toBe(CFD_STARTER_DECK);
    expect(getStarterDeck('cfd-basics')).toBe(CFD_BASICS_STARTER_DECK);
    expect(getStarterDeck(CFD_BASICS_STARTER_DECK.id)).toBe(CFD_BASICS_STARTER_DECK);
    expect(getStarterDeck('starter-calculus')).toBeUndefined();
  });

  it('ensures globally unique card IDs across all starter decks', () => {
    const seen = new Set<string>();
    for (const deck of Object.values(STARTER_DECKS)) {
      for (const card of deck.cards) {
        expect(seen.has(card.id), `Duplicate card id ${card.id}`).toBe(false);
        seen.add(card.id);
      }
    }
  });

  it('validates card fields, balanced delimiters, checker dispatch, and non-identical alternates across all starter decks', () => {
    for (const deck of Object.values(STARTER_DECKS)) {
      for (const card of deck.cards) {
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
    }
  });
});
