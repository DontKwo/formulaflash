import { describe, expect, it } from 'vitest';
import { STARTER_DECKS } from '../defaultSets/index.js';
import { OPTIONAL_DECKS } from '../defaultSets/optional/index.js';
import { MathChecker } from '../checking/math-checker.js';
import { textChecker } from '../checking/text-checker.js';
import { numericChecker } from '../checking/numeric-checker.js';
import { splitAnswerParts, splitTopLevelEquation } from '../math/answer-parts.js';

const KNOWN_SWAP_REJECTS = new Set<string>([]);

describe('Shipped and optional starter deck gradability audit', () => {
  it('accepts swapped sides on single-equality math cards outside KNOWN_SWAP_REJECTS', () => {
    const checker = new MathChecker();
    const unexpectedRejects: string[] = [];

    for (const deck of Object.values(STARTER_DECKS)) {
      for (const card of deck.cards) {
        if (card.checker === 'text') continue;
        const parts = splitAnswerParts(card.latexAnswer);
        if (parts.length !== 1) continue;
        const sides = splitTopLevelEquation(parts[0]);
        if (!sides) continue;

        const swapped = `${sides[1]} = ${sides[0]}`;
        const verdict = checker.check(swapped, card.latexAnswer);
        const passed = verdict.correct;
        if (KNOWN_SWAP_REJECTS.has(card.id)) {
          expect(passed, `${card.id} is in KNOWN_SWAP_REJECTS but now passes`).toBe(false);
        } else if (!passed) {
          unexpectedRejects.push(`${deck.id}/${card.id}: ${verdict.via} (${verdict.message ?? 'no message'})`);
        }
      }
    }

    expect(unexpectedRejects).toEqual([]);
  }, 600_000);

  it('validates all 8 optional starter library decks pass self-check and reject RHS + 1', () => {
    const math = new MathChecker();
    const selfFailures: string[] = [];
    const falseAccepts: string[] = [];

    const optionalList = Object.values(OPTIONAL_DECKS);
    expect(optionalList).toHaveLength(8);
    let totalCards = 0;

    for (const deck of optionalList) {
      expect(deck.id.startsWith('library-')).toBe(true);
      totalCards += deck.cards.length;
      for (const card of deck.cards) {
        const checker =
          card.checker === 'text' ? textChecker : card.checker === 'numeric' ? numericChecker : math;
        const selfVerdict = checker.check(card.latexAnswer, card.latexAnswer);
        if (!selfVerdict.correct) {
          selfFailures.push(`${deck.id}/${card.id}: self check failed (${selfVerdict.via})`);
        }
        if (card.checker !== 'text' && card.checker !== 'numeric') {
          const bogus = `${card.latexAnswer} + 1`;
          const bogusVerdict = math.check(bogus, card.latexAnswer);
          if (bogusVerdict.correct) {
            falseAccepts.push(`${deck.id}/${card.id}: accepted "${bogus}"`);
          }
        }
      }
    }

    expect(totalCards).toBe(127);
    expect(selfFailures).toEqual([]);
    expect(falseAccepts).toEqual([]);
  }, 600_000);
});
