import { describe, expect, it } from 'vitest';
import { STARTER_DECKS } from '../defaultSets/index.js';
import { MathChecker } from '../checking/math-checker.js';
import { splitAnswerParts, splitTopLevelEquation } from '../math/answer-parts.js';

const KNOWN_SWAP_REJECTS = new Set<string>([
  // Mixed relations / parenthetical conditions or superscript '*' (tracked for follow-up B10)
  'cfd-found-001',
  'cfd-found-036',
  'cfd-found-037',
  'cfd-found-119',
  'cfd-gov-102',
  'cfd-thermo-023',
  'cfd-thermo-024',
  'cfd-thermo-025',
  'cfd-dim-026',
  'cfd-sol-012',
  'cfd-sol-017',
  'cfd-sol-019',
  'cfd-turb-010',
  'cfd-num-001',
  'cfd-num-002',
  'cfd-num-003',
  'cfd-num-004',
  'cfd-num-005',
  'cfd-comp-005',
  'cfd-comp-006',
  'cfd-basic-001',
  'cfd-basic-014',
  'cfd-basic-023',
  'cfd-basic-052',
]);

describe('Shipped starter deck gradability audit', () => {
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
});
