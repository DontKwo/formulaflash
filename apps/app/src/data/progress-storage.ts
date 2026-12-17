import { defaultSpacedScheduler, type SpacedCardRecord } from '@formulaflash/core';
import { safeSetItem } from './safe-storage.ts';
import type { FlashcardItem } from './sample-deck.ts';

export interface CardLearnRecord {
  level: 0 | 1 | 2 | 3;
  streak: number;
  seen: number;
  right: number;
  wrong: number;
  fsrs?: SpacedCardRecord;
}

export type MasteryBucket = 'new' | 'learning' | 'almost' | 'mastered';

export interface MasteryStats {
  mastered: number;
  proficient: number;
  familiar: number;
  unseen: number;
}

export interface StudyActivity {
  dates: string[];
  totalReviewed: number;
}

export interface DayActivityItem {
  label: string;
  iso: string;
  active: boolean;
}

const PROGRESS_KEY_PREFIX = 'formulaflash_progress_';
const STARRED_KEY_PREFIX = 'formulaflash_starred_';
const ACTIVITY_KEY = 'formulaflash_study_activity';

// Format a local Date into YYYY-MM-DD for streak tracking.
export function toIsoDay(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

// Map a card learn record onto Knowt's 4 mastery stages.
export function getCardMasteryBucket(record?: CardLearnRecord): MasteryBucket {
  const level = record?.level ?? 0;
  if (level >= 3) return 'mastered';
  if (level === 2) return 'almost';
  if (level === 1) return 'learning';
  return 'new';
}

const MS_PER_DAY = 86_400_000;

export function getEndOfLocalDayMs(now: Date = new Date()): number {
  const end = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);
  return end.getTime();
}

export function migrateCardLearnRecord(
  cardId: string,
  record: CardLearnRecord,
  now: number = Date.now()
): CardLearnRecord {
  if (record.fsrs && typeof record.fsrs.due === 'number') {
    return record;
  }
  const base = defaultSpacedScheduler.createInitialCard(cardId, now);
  if (record.seen > 0) {
    if (record.level === 3) {
      base.state = 'review';
      base.stability = 10;
      base.reps = record.right;
      base.due = now + 7 * MS_PER_DAY;
    } else if (record.level === 2) {
      base.state = 'review';
      base.stability = 3;
      base.reps = record.right;
      base.due = now;
    } else if (record.level === 1) {
      base.state = 'learning';
      base.stability = 1;
      base.reps = record.right;
      base.due = now;
    } else {
      base.state = record.wrong > 0 ? 'relearning' : 'new';
      base.lapses = record.wrong;
      base.due = now;
    }
  }
  return { ...record, fsrs: base };
}

export function isCardDueToday(record: CardLearnRecord | undefined, now: number = Date.now()): boolean {
  if (!record || record.seen === 0) return true;
  const due = record.fsrs?.due;
  if (typeof due !== 'number') return true;
  return due <= getEndOfLocalDayMs(new Date(now));
}

export function countDueCards(
  cards: readonly FlashcardItem[],
  progress: Record<string, CardLearnRecord>,
  now: number = Date.now()
): number {
  let due = 0;
  for (const card of cards) {
    if (isCardDueToday(progress[card.id], now)) {
      due++;
    }
  }
  return due;
}

// Load per-card mastery progress for a deck from localStorage and migrate missing FSRS state.
export function loadProgressMap(setId: string, now: number = Date.now()): Record<string, CardLearnRecord> {
  try {
    const raw = localStorage.getItem(`${PROGRESS_KEY_PREFIX}${setId}`);
    if (raw) {
      const parsed = JSON.parse(raw) as Record<string, CardLearnRecord>;
      const migrated: Record<string, CardLearnRecord> = {};
      let changed = false;
      for (const [cardId, rec] of Object.entries(parsed)) {
        const nextRec = migrateCardLearnRecord(cardId, rec, now);
        if (nextRec !== rec) changed = true;
        migrated[cardId] = nextRec;
      }
      if (changed) {
        saveProgressMap(setId, migrated);
      }
      return migrated;
    }
  } catch {
    // Ignore storage read failures.
  }
  return {};
}

// Persist per-card mastery progress for a deck to localStorage.
export function saveProgressMap(setId: string, map: Record<string, CardLearnRecord>): void {
  safeSetItem(`${PROGRESS_KEY_PREFIX}${setId}`, JSON.stringify(map));
}

// Return an updated progress map after recording a correct or missed recall.
export function recordCardOutcome(
  prev: Record<string, CardLearnRecord>,
  cardId: string,
  correct: boolean,
  now: number = Date.now()
): Record<string, CardLearnRecord> {
  const existing = prev[cardId] || { level: 0 as const, streak: 0, seen: 0, right: 0, wrong: 0 };
  const cur = migrateCardLearnRecord(cardId, existing, now);
  const delta = correct ? 1 : -1;
  const nextLevel = Math.max(0, Math.min(3, cur.level + delta)) as 0 | 1 | 2 | 3;
  const baseFsrs = cur.fsrs ?? defaultSpacedScheduler.createInitialCard(cardId, now);
  const nextFsrs = defaultSpacedScheduler.schedule(baseFsrs, correct ? 3 : 1, now);

  return {
    ...prev,
    [cardId]: {
      level: nextLevel,
      streak: correct ? cur.streak + 1 : 0,
      seen: cur.seen + 1,
      right: cur.right + (correct ? 1 : 0),
      wrong: cur.wrong + (correct ? 0 : 1),
      fsrs: nextFsrs,
    },
  };
}

/**
 * Reverts a wrong verdict back to `before` and records a single correct outcome.
 */
export function overrideLastOutcome(
  prev: Record<string, CardLearnRecord>,
  cardId: string,
  before: CardLearnRecord | undefined
): Record<string, CardLearnRecord> {
  const restored = { ...prev };
  if (before) {
    restored[cardId] = before;
  } else {
    delete restored[cardId];
  }
  return recordCardOutcome(restored, cardId, true);
}

// Summarize card counts across New, Familiar, Proficient, and Mastered stages.
export function computeMasteryStats(
  cards: readonly FlashcardItem[],
  progress: Record<string, CardLearnRecord>
): MasteryStats {
  let mastered = 0;
  let proficient = 0;
  let familiar = 0;
  let unseen = 0;
  for (const card of cards) {
    const lvl = progress[card.id]?.level ?? 0;
    if (lvl === 3) mastered++;
    else if (lvl === 2) proficient++;
    else if (lvl === 1) familiar++;
    else unseen++;
  }
  return { mastered, proficient, familiar, unseen };
}

// Load starred card IDs for a given set.
export function loadStarredIds(setId: string): string[] {
  try {
    const raw = localStorage.getItem(`${STARRED_KEY_PREFIX}${setId}`);
    if (raw) {
      const parsed = JSON.parse(raw) as unknown;
      if (Array.isArray(parsed)) {
        return parsed.filter((item): item is string => typeof item === 'string');
      }
    }
  } catch {
    // Ignore storage read failures.
  }
  return [];
}

// Toggle whether a card ID is starred in a set and persist the new list.
export function toggleStarredId(setId: string, cardId: string): string[] {
  const current = loadStarredIds(setId);
  const next = current.includes(cardId)
    ? current.filter((id): boolean => id !== cardId)
    : [...current, cardId];
  safeSetItem(`${STARRED_KEY_PREFIX}${setId}`, JSON.stringify(next));
  return next;
}

// Load cumulative study activity dates and review counts.
export function loadStudyActivity(): StudyActivity {
  try {
    const raw = localStorage.getItem(ACTIVITY_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<StudyActivity>;
      return {
        dates: Array.isArray(parsed.dates)
          ? parsed.dates.filter((d): d is string => typeof d === 'string')
          : [],
        totalReviewed: typeof parsed.totalReviewed === 'number' ? parsed.totalReviewed : 0,
      };
    }
  } catch {
    // Ignore storage read failures.
  }
  return { dates: [], totalReviewed: 0 };
}

// Increment total reviews and mark today's ISO date active for streak tracking.
export function recordStudyActivityDay(now: Date = new Date()): StudyActivity {
  const current = loadStudyActivity();
  const todayIso = toIsoDay(now);
  const dates = current.dates.includes(todayIso) ? current.dates : [...current.dates, todayIso];
  const updated: StudyActivity = {
    dates,
    totalReviewed: current.totalReviewed + 1,
  };
  safeSetItem(ACTIVITY_KEY, JSON.stringify(updated));
  return updated;
}

function stepIsoDay(iso: string, deltaDays: number): string {
  const [y, m, d] = iso.split('-').map((n): number => parseInt(n, 10));
  const dt = new Date(y, (m || 1) - 1, d || 1);
  dt.setDate(dt.getDate() + deltaDays);
  return toIsoDay(dt);
}

// Count consecutive active study days ending today (or yesterday if not yet studied today).
export function computeStreakDays(dates: readonly string[], todayIso: string = toIsoDay(new Date())): number {
  if (dates.length === 0) return 0;
  const dateSet = new Set(dates);
  let cursor = dateSet.has(todayIso) ? todayIso : stepIsoDay(todayIso, -1);
  if (!dateSet.has(cursor)) return 0;

  let streak = 0;
  while (dateSet.has(cursor)) {
    streak += 1;
    cursor = stepIsoDay(cursor, -1);
  }
  return streak;
}

// Build a 7-day strip ending at todayIso for the Quizlet-style streak bar.
export function getLastSevenDayActivity(
  dates: readonly string[],
  todayIso: string = toIsoDay(new Date())
): DayActivityItem[] {
  const dateSet = new Set(dates);
  const weekdayLetters = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
  const items: DayActivityItem[] = [];

  for (let offset = -6; offset <= 0; offset++) {
    const iso = stepIsoDay(todayIso, offset);
    const [y, m, d] = iso.split('-').map((n): number => parseInt(n, 10));
    const dt = new Date(y, (m || 1) - 1, d || 1);
    items.push({
      label: weekdayLetters[dt.getDay()] || 'D',
      iso,
      active: dateSet.has(iso),
    });
  }

  return items;
}
