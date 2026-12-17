import { describe, it, expect } from 'vitest';
import { buildDuePriorityOrder, buildStudyOrder, createShuffleSeed } from './deck-order';

describe('buildStudyOrder', () => {
  const sample = ['c1', 'c2', 'c3', 'c4', 'c5', 'c6', 'c7', 'c8'];

  it('preserves exact sequence when shuffle is false', () => {
    const result = buildStudyOrder(sample, false, 42);
    expect(result).toEqual(sample);
    expect(result).not.toBe(sample);
  });

  it('handles 0 and 1 element decks without mutation or errors', () => {
    expect(buildStudyOrder([], true, 123)).toEqual([]);
    expect(buildStudyOrder(['only'], true, 123)).toEqual(['only']);
    expect(buildStudyOrder(['only'], false, 123)).toEqual(['only']);
  });

  it('guarantees non-identity permutation when shuffling >= 2 elements', () => {
    const two = ['first', 'second'];
    for (let seed = 1; seed <= 25; seed++) {
      const twoShuffled = buildStudyOrder(two, true, seed);
      expect(twoShuffled).toEqual(['second', 'first']);
    }

    const multi = buildStudyOrder(sample, true, 99);
    expect(multi.length).toBe(sample.length);
    expect(new Set(multi)).toEqual(new Set(sample));
    expect(multi).not.toEqual(sample);
  });

  it('is deterministic for a fixed seed and produces distinct permutations for different seeds', () => {
    const run1 = buildStudyOrder(sample, true, 12345);
    const run2 = buildStudyOrder(sample, true, 12345);
    const runOther = buildStudyOrder(sample, true, 67890);

    expect(run1).toEqual(run2);
    expect(run1).not.toEqual(runOther);
  });

  it('generates positive 32-bit shuffle seeds', () => {
    const seed = createShuffleSeed();
    expect(Number.isInteger(seed)).toBe(true);
    expect(seed).toBeGreaterThan(0);
  });
});

describe('buildDuePriorityOrder (#33)', () => {
  it('places overdue reviewed cards first by earliest due date, then unseen cards, then future cards', () => {
    const now = new Date(2026, 6, 15, 12, 0, 0).getTime();
    const cards = [
      { id: 'future' },
      { id: 'unseen-1' },
      { id: 'due-later' },
      { id: 'due-earliest' },
      { id: 'unseen-2' },
    ];
    const progress = {
      future: { seen: 3, fsrs: { due: now + 5 * 86_400_000 } },
      'due-later': { seen: 2, fsrs: { due: now - 10_000 } },
      'due-earliest': { seen: 2, fsrs: { due: now - 500_000 } },
    };

    const ordered = buildDuePriorityOrder(cards, progress, false, 1, now);
    expect(ordered.map((c) => c.id)).toEqual([
      'due-earliest',
      'due-later',
      'unseen-1',
      'unseen-2',
      'future',
    ]);
  });
});
