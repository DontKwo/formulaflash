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
