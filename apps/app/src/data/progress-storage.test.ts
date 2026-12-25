import { describe, it, expect, beforeEach, vi } from 'vitest';
import type { FlashcardItem } from './sample-deck.ts';

const mockStorage = new Map<string, string>();
const fakeLocalStorage = {
  getItem: (key: string): string | null => mockStorage.get(key) ?? null,
  setItem: (key: string, val: string): void => {
    mockStorage.set(key, val);
  },
  removeItem: (key: string): void => {
    mockStorage.delete(key);
  },
  clear: (): void => {
    mockStorage.clear();
  },
};

(globalThis as unknown as { localStorage: typeof fakeLocalStorage }).localStorage = fakeLocalStorage;

import {
  getCardMasteryBucket,
  loadProgressMap,
  saveProgressMap,
  recordCardOutcome,
  overrideLastOutcome,
  computeMasteryStats,
  countDueCards,
  migrateCardLearnRecord,
  loadStarredIds,
  toggleStarredId,
  loadStudyActivity,
  recordStudyActivityDay,
  computeStreakDays,
  getLastSevenDayActivity,
} from './progress-storage.ts';

describe('progress-storage helpers', () => {
  beforeEach((): void => {
    fakeLocalStorage.clear();
  });

  it('maps card levels accurately onto Knowt mastery stages', () => {
    expect(getCardMasteryBucket(undefined)).toBe('new');
    expect(getCardMasteryBucket({ level: 0, streak: 0, seen: 1, right: 0, wrong: 1 })).toBe('new');
    expect(getCardMasteryBucket({ level: 1, streak: 1, seen: 1, right: 1, wrong: 0 })).toBe('learning');
    expect(getCardMasteryBucket({ level: 2, streak: 2, seen: 2, right: 2, wrong: 0 })).toBe('almost');
    expect(getCardMasteryBucket({ level: 3, streak: 3, seen: 3, right: 3, wrong: 0 })).toBe('mastered');
  });

  it('clamps card outcome transitions cleanly between level 0 and 3 and persists maps', () => {
    let progress = loadProgressMap('set-1');
    expect(progress).toEqual({});

    progress = recordCardOutcome(progress, 'card-a', true);
    progress = recordCardOutcome(progress, 'card-a', true);
    progress = recordCardOutcome(progress, 'card-a', true);
    progress = recordCardOutcome(progress, 'card-a', true);
    expect(progress['card-a'].level).toBe(3);
    expect(progress['card-a'].streak).toBe(4);
    expect(progress['card-a'].right).toBe(4);

    progress = recordCardOutcome(progress, 'card-a', false);
    expect(progress['card-a'].level).toBe(2);
    expect(progress['card-a'].streak).toBe(0);
    expect(progress['card-a'].wrong).toBe(1);

    progress = recordCardOutcome(progress, 'card-b', false);
    expect(progress['card-b'].level).toBe(0);

    saveProgressMap('set-1', progress);
    expect(loadProgressMap('set-1')).toEqual(progress);
  });

  it('computes aggregate mastery statistics across all cards', () => {
    const cards: FlashcardItem[] = [
      { id: 'c0', category: 'CFD', title: 'A', prompt: 'A', latexAnswer: 'a', hint: '', explanation: '' },
      { id: 'c1', category: 'CFD', title: 'B', prompt: 'B', latexAnswer: 'b', hint: '', explanation: '' },
      { id: 'c2', category: 'CFD', title: 'C', prompt: 'C', latexAnswer: 'c', hint: '', explanation: '' },
      { id: 'c3', category: 'CFD', title: 'D', prompt: 'D', latexAnswer: 'd', hint: '', explanation: '' },
    ];
    const progress = {
      c1: { level: 1 as const, streak: 1, seen: 1, right: 1, wrong: 0 },
      c2: { level: 2 as const, streak: 2, seen: 2, right: 2, wrong: 0 },
      c3: { level: 3 as const, streak: 3, seen: 3, right: 3, wrong: 0 },
    };
    expect(computeMasteryStats(cards, progress)).toEqual({
      unseen: 1,
      familiar: 1,
      proficient: 1,
      mastered: 1,
    });
  });

  it('toggles and persists starred card IDs per set', () => {
    expect(loadStarredIds('deck-x')).toEqual([]);
    expect(toggleStarredId('deck-x', 'c1')).toEqual(['c1']);
    expect(toggleStarredId('deck-x', 'c2')).toEqual(['c1', 'c2']);
    expect(toggleStarredId('deck-x', 'c1')).toEqual(['c2']);
    expect(loadStarredIds('deck-x')).toEqual(['c2']);
  });

  it('records daily study activity and calculates consecutive streak days', () => {
    expect(loadStudyActivity()).toEqual({ dates: [], totalReviewed: 0 });
    const d1 = new Date(2026, 10, 29, 10, 0, 0);
    recordStudyActivityDay(d1);
    const after = recordStudyActivityDay(d1);
    expect(after.dates).toEqual(['2026-11-29']);
    expect(after.totalReviewed).toBe(2);

    expect(computeStreakDays(['2026-11-27', '2026-11-28', '2026-11-29'], '2026-11-29')).toBe(3);
    expect(computeStreakDays(['2026-11-26', '2026-11-28'], '2026-11-29')).toBe(1);
    expect(computeStreakDays(['2026-11-25'], '2026-11-29')).toBe(0);

    const seven = getLastSevenDayActivity(['2026-11-27', '2026-11-29'], '2026-11-29');
    expect(seven.length).toBe(7);
    expect(seven[4].active).toBe(true);
    expect(seven[5].active).toBe(false);
    expect(seven[6].active).toBe(true);
  });

  it('overrides a wrong outcome to match a single correct outcome from before', () => {
    vi.useFakeTimers();
    vi.setSystemTime(1_750_000_000_000);
    try {
      const before = recordCardOutcome({}, 'c1', true)['c1'];
      const initial = { c1: before };
      const afterWrong = recordCardOutcome(initial, 'c1', false);
      const afterOverride = overrideLastOutcome(afterWrong, 'c1', before);
      expect(afterOverride).toEqual(recordCardOutcome(initial, 'c1', true));

      // Card with no prior record
      const freshWrong = recordCardOutcome({}, 'c2', false);
      const freshOverride = overrideLastOutcome(freshWrong, 'c2', undefined);
      expect(freshOverride).toEqual(recordCardOutcome({}, 'c2', true));

      // Repeated override with the same prior snapshot is idempotent
      expect(overrideLastOutcome(freshOverride, 'c2', undefined)).toEqual(freshOverride);
    } finally {
      vi.useRealTimers();
    }
  });

  it('migrates legacy mastery records to include FSRS due dates while keeping levels (#33)', () => {
    const fixedNow = 1_750_000_000_000;
    const legacyMap = {
      c1: { level: 1 as const, streak: 1, seen: 2, right: 1, wrong: 1 },
      c2: { level: 3 as const, streak: 4, seen: 4, right: 4, wrong: 0 },
    };
    fakeLocalStorage.setItem('formulaflash_progress_legacy', JSON.stringify(legacyMap));

    const loaded = loadProgressMap('legacy', fixedNow);
    expect(loaded.c1.level).toBe(1);
    expect(loaded.c1.seen).toBe(2);
    expect(loaded.c1.fsrs?.due).toBeLessThanOrEqual(fixedNow);
    expect(loaded.c2.level).toBe(3);
    expect(loaded.c2.fsrs?.due).toBeGreaterThan(fixedNow);

    const cards: FlashcardItem[] = [
      { id: 'c1', category: 'CFD', title: 'A', prompt: 'A', latexAnswer: 'a', hint: '', explanation: '' },
      { id: 'c2', category: 'CFD', title: 'B', prompt: 'B', latexAnswer: 'b', hint: '', explanation: '' },
      { id: 'c3', category: 'CFD', title: 'C', prompt: 'C', latexAnswer: 'c', hint: '', explanation: '' },
    ];
    expect(countDueCards(cards, loaded, fixedNow)).toBe(2);
    const idempotent = migrateCardLearnRecord('c1', loaded.c1, fixedNow + 99999);
    expect(idempotent).toBe(loaded.c1);
  });
});
