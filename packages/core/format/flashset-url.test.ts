import { describe, expect, it } from 'vitest';
import { exportFlashsetToUrlFragment, importFlashsetFromUrlFragment, MAX_SHARE_URL_LENGTH } from './flashset.js';
import type { Card, CardSet } from '../model/index.js';

function makeIncompressibleText(index: number): string {
  let state = (index + 1) * 2654435761;
  const alphabet = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  let token = '';
  for (let k = 0; k < 220; k++) {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    token += alphabet[state % alphabet.length];
  }
  return token;
}

function makeSampleSet(cardCount: number): { set: CardSet; cards: Card[] } {
  const set: CardSet = {
    id: 'set-share-test',
    title: 'Thermodynamics Quick Share',
    tags: ['thermo'],
    createdAt: 1700000000000,
    updatedAt: 1700000000000,
    settings: {},
    defaultCardType: 'formula',
    extra: { category: 'Thermodynamics' },
  };
  const cards: Card[] = [];
  for (let i = 0; i < cardCount; i++) {
    const filler = i > 3 ? ` ${makeIncompressibleText(i)}` : '';
    cards.push({
      id: `card-${i}`,
      setId: set.id,
      order: i,
      type: 'formula',
      front: [{ t: 'text', v: `Formula ${i}: relate state variables${filler}` }],
      back: [{ t: 'math', latex: `P V = n R T + ${i}`, display: true }],
      answer: {
        checker: 'math',
        accepted: [{ content: [{ t: 'math', latex: `P V = n R T + ${i}` }] }],
        options: {},
      },
      hints: [],
      tags: ['thermo'],
      starred: false,
      media: [],
      extra: {},
      createdAt: 1700000000000,
      updatedAt: 1700000000000,
    });
  }
  return { set, cards };
}

describe('Flashset URL fragment sharing (#35)', () => {
  it('compresses and round-trips a small deck through #deck= fragment', async () => {
    const { set, cards } = makeSampleSet(3);
    const fragment = await exportFlashsetToUrlFragment(set, cards, 40);
    expect(fragment.startsWith('#deck=')).toBe(true);
    expect(fragment.length + 40).toBeLessThanOrEqual(MAX_SHARE_URL_LENGTH);

    const decoded = await importFlashsetFromUrlFragment(`https://example.test/app${fragment}`);
    expect(decoded.set.title).toBe('Thermodynamics Quick Share');
    expect(decoded.cards).toHaveLength(3);
    expect(decoded.cards[0].answer.accepted[0].content[0]).toEqual({
      t: 'math',
      latex: 'P V = n R T + 0',
    });
  });

  it('rejects decks that exceed the 8192-character URL length limit', async () => {
    const { set, cards } = makeSampleSet(60);
    await expect(exportFlashsetToUrlFragment(set, cards, 60)).rejects.toThrow(/8192/);
  });
});
