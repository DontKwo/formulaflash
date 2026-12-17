// Generate a deterministic shuffle PRNG step via Mulberry32.
function nextRand(state: number): { value: number; nextState: number } {
  const t = (state + 0x6d2b79f5) | 0;
  let mixed = Math.imul(t ^ (t >>> 15), 1 | t);
  mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
  const value = ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  return { value, nextState: t >>> 0 };
}

// Create an arbitrary non-zero shuffle seed for study sessions.
export function createShuffleSeed(): number {
  const raw = Math.floor(Math.random() * 0xfffffffe) + 1;
  return raw >>> 0;
}

// Return either a deterministic Fisher-Yates shuffle or the original card order.
export function buildStudyOrder<T>(cards: readonly T[], shuffle: boolean, seed: number): T[] {
  const copy = [...cards];
  if (!shuffle || copy.length <= 1) {
    return copy;
  }

  let rngState = (seed >>> 0) || 1;
  for (let i = copy.length - 1; i > 0; i--) {
    const step = nextRand(rngState);
    rngState = step.nextState;
    const j = Math.floor(step.value * (i + 1));
    const swappedCard = copy[i];
    copy[i] = copy[j];
    copy[j] = swappedCard;
  }

  // Guarantee non-identity order when shuffling at least two cards.
  let sameAsInput = true;
  for (let i = 0; i < copy.length; i++) {
    if (copy[i] !== cards[i]) {
      sameAsInput = false;
      break;
    }
  }
  if (sameAsInput) {
    const first = copy[0];
    copy[0] = copy[1];
    copy[1] = first;
  }

  return copy;
}

export interface DueOrderRecord {
  seen: number;
  fsrs?: { due: number };
}

export function buildDuePriorityOrder<T extends { id: string }>(
  cards: readonly T[],
  progress: Record<string, DueOrderRecord | undefined>,
  shuffle: boolean,
  seed: number,
  now: number = Date.now()
): T[] {
  if (cards.length <= 1) return [...cards];

  const endOfToday = new Date(now);
  endOfToday.setHours(23, 59, 59, 999);
  const cutoffMs = endOfToday.getTime();

  const dueReviewed: Array<{ card: T; due: number }> = [];
  const unseen: T[] = [];
  const future: Array<{ card: T; due: number }> = [];

  for (const card of cards) {
    const rec = progress[card.id];
    if (!rec || rec.seen === 0) {
      unseen.push(card);
    } else {
      const due = rec.fsrs?.due ?? now;
      if (due <= cutoffMs) {
        dueReviewed.push({ card, due });
      } else {
        future.push({ card, due });
      }
    }
  }

  dueReviewed.sort((a, b): number => a.due - b.due);
  future.sort((a, b): number => a.due - b.due);
  const orderedUnseen = buildStudyOrder(unseen, shuffle, seed);

  return [
    ...dueReviewed.map((item): T => item.card),
    ...orderedUnseen,
    ...future.map((item): T => item.card),
  ];
}
