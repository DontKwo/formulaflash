import { loadCfdBasicsDeck, loadCfdCompleteDeck } from './cfd-loader';
import { CFD_GLOSSARY, type FlashcardItem } from './sample-deck';
import { CFD_BASICS_GLOSSARY, type TermDefinition } from '@formulaflash/core';

export interface FlashcardSet {
  id: string;
  name: string;
  category: string;
  discipline?: string;
  cards: FlashcardItem[];
  glossary: Record<string, TermDefinition>;
  isDefault?: boolean;
}

const STORAGE_KEY_SETS = 'formulaflash_sets';
const STORAGE_KEY_SEED_VERSION = 'formulaflash_seed_version';
const STORAGE_KEY_ONBOARDING = 'formulaflash_onboarding';
const CURRENT_SEED_VERSION = 6;

export const CFD_DEFAULT_SET_ID = 'cfd-complete-reference';
export const CFD_BASICS_SET_ID = 'cfd-basics-space';

const REMOVED_STARTER_IDS = new Set<string>([
  'starter-algebra',
  'starter-trigonometry',
  'starter-calculus',
  'starter-linear-algebra',
  'starter-differential-equations',
  'starter-physics',
  'starter-thermodynamics',
  'starter-chemistry',
]);

export function createCfdDefaultSet(): FlashcardSet {
  return {
    id: CFD_DEFAULT_SET_ID,
    name: 'CFD: Complete Reference',
    category: 'Fluid Dynamics',
    discipline: 'Fluid Dynamics / CFD',
    cards: loadCfdCompleteDeck(),
    glossary: structuredClone(CFD_GLOSSARY),
    isDefault: true,
  };
}

export function createCfdBasicsDefaultSet(): FlashcardSet {
  return {
    id: CFD_BASICS_SET_ID,
    name: 'CFD Basics: Space & Propulsion',
    category: 'Aerospace & Propulsion CFD',
    discipline: 'Fluid Dynamics / CFD',
    cards: loadCfdBasicsDeck(),
    glossary: structuredClone(CFD_BASICS_GLOSSARY),
    isDefault: true,
  };
}

function getStorageSets(): FlashcardSet[] {
  const data = localStorage.getItem(STORAGE_KEY_SETS);
  if (!data) return [];
  try {
    const parsed = JSON.parse(data) as unknown;
    if (!Array.isArray(parsed)) return [];
    return (parsed as FlashcardSet[]).map((s): FlashcardSet => ({
      ...s,
      glossary: s.glossary ? { ...s.glossary } : {},
    }));
  } catch {
    return [];
  }
}

export function loadSets(): FlashcardSet[] {
  const rawSets = getStorageSets();
  const seedVersionStr = localStorage.getItem(STORAGE_KEY_SEED_VERSION);
  const seedVersion = seedVersionStr ? parseInt(seedVersionStr, 10) : 0;

  let sets = [...rawSets];

  if (sets.length === 0) {
    sets = [createCfdDefaultSet(), createCfdBasicsDefaultSet()];
    localStorage.setItem(STORAGE_KEY_SETS, JSON.stringify(sets));
    localStorage.setItem(STORAGE_KEY_SEED_VERSION, CURRENT_SEED_VERSION.toString());
    localStorage.removeItem(STORAGE_KEY_ONBOARDING);
    return sets;
  }

  if (seedVersion < CURRENT_SEED_VERSION) {
    sets = sets.filter((s): boolean => !REMOVED_STARTER_IDS.has(s.id));

    const cfdIdx = sets.findIndex((s): boolean => s.id === CFD_DEFAULT_SET_ID);
    const refreshedCfd = createCfdDefaultSet();
    if (cfdIdx >= 0) {
      // Refresh built-in CFD cards and definitions while preserving user-added custom keys.
      sets[cfdIdx] = {
        ...sets[cfdIdx],
        cards: refreshedCfd.cards,
        glossary: { ...(sets[cfdIdx].glossary || {}), ...refreshedCfd.glossary },
        isDefault: true,
      };
    } else {
      sets.unshift(refreshedCfd);
    }

    const basicsIdx = sets.findIndex((s): boolean => s.id === CFD_BASICS_SET_ID);
    const refreshedBasics = createCfdBasicsDefaultSet();
    if (basicsIdx >= 0) {
      sets[basicsIdx] = {
        ...sets[basicsIdx],
        cards: refreshedBasics.cards,
        glossary: { ...(sets[basicsIdx].glossary || {}), ...refreshedBasics.glossary },
        isDefault: true,
      };
    } else {
      const insertAt = sets.findIndex((s): boolean => s.id === CFD_DEFAULT_SET_ID);
      sets.splice(insertAt >= 0 ? insertAt + 1 : 0, 0, refreshedBasics);
    }

    localStorage.setItem(STORAGE_KEY_SETS, JSON.stringify(sets));
    localStorage.setItem(STORAGE_KEY_SEED_VERSION, CURRENT_SEED_VERSION.toString());
    localStorage.removeItem(STORAGE_KEY_ONBOARDING);
  }

  return sets;
}

export function saveSet(set: FlashcardSet): void {
  const sets = loadSets();
  const normalizedSet: FlashcardSet = {
    ...set,
    glossary: set.glossary ? { ...set.glossary } : {},
  };
  const index = sets.findIndex((s): boolean => s.id === normalizedSet.id);
  if (index >= 0) {
    sets[index] = normalizedSet;
  } else {
    sets.push(normalizedSet);
  }
  localStorage.setItem(STORAGE_KEY_SETS, JSON.stringify(sets));
}

export function updateSetMetadata(setId: string, name: string, category: string): FlashcardSet | null {
  const trimmedName = name.trim();
  if (!trimmedName) return null;
  const sets = loadSets();
  const idx = sets.findIndex((s): boolean => s.id === setId);
  if (idx < 0) return null;
  const updated: FlashcardSet = {
    ...sets[idx],
    name: trimmedName,
    category: category.trim() || 'General',
  };
  sets[idx] = updated;
  localStorage.setItem(STORAGE_KEY_SETS, JSON.stringify(sets));
  return updated;
}

export function deleteSet(setId: string): void {
  const sets = loadSets();
  if (sets.length <= 1) return;
  const remaining = sets.filter((s): boolean => s.id !== setId);
  if (remaining.length === 0) return;
  localStorage.setItem(STORAGE_KEY_SETS, JSON.stringify(remaining));
}

export function saveCard(setId: string, card: FlashcardItem): void {
  const sets = loadSets();
  const setIndex = sets.findIndex((s): boolean => s.id === setId);
  if (setIndex >= 0) {
    const cardIndex = sets[setIndex].cards.findIndex((c): boolean => c.id === card.id);
    if (cardIndex >= 0) {
      sets[setIndex].cards[cardIndex] = card;
    } else {
      sets[setIndex].cards.push(card);
    }
    localStorage.setItem(STORAGE_KEY_SETS, JSON.stringify(sets));
  }
}

export function addCardsToSet(setId: string, cards: FlashcardItem[]): FlashcardSet | null {
  if (cards.length === 0) {
    return loadSets().find((s): boolean => s.id === setId) ?? null;
  }
  const sets = loadSets();
  const setIndex = sets.findIndex((s): boolean => s.id === setId);
  if (setIndex < 0) return null;

  const target = sets[setIndex];
  const cardIdxById = new Map<string, number>();
  target.cards.forEach((c, idx): void => {
    cardIdxById.set(c.id, idx);
  });

  for (const card of cards) {
    const existingIdx = cardIdxById.get(card.id);
    if (existingIdx !== undefined) {
      target.cards[existingIdx] = card;
    } else {
      cardIdxById.set(card.id, target.cards.length);
      target.cards.push(card);
    }
  }

  localStorage.setItem(STORAGE_KEY_SETS, JSON.stringify(sets));
  return target;
}

export function createSetWithCards(
  name: string,
  category: string,
  cards: FlashcardItem[],
  glossary?: Record<string, TermDefinition>
): FlashcardSet {
  const sets = loadSets();
  const created: FlashcardSet = {
    id:
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : 'set-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 9),
    name: name.trim(),
    category: category.trim() || 'General',
    cards: [...cards],
    glossary: glossary ? structuredClone(glossary) : {},
  };
  sets.push(created);
  localStorage.setItem(STORAGE_KEY_SETS, JSON.stringify(sets));
  return created;
}

export function deleteCard(setId: string, cardId: string): void {
  const sets = loadSets();
  const setIndex = sets.findIndex((s): boolean => s.id === setId);
  if (setIndex >= 0) {
    sets[setIndex].cards = sets[setIndex].cards.filter((c): boolean => c.id !== cardId);
    localStorage.setItem(STORAGE_KEY_SETS, JSON.stringify(sets));
  }
}

export function saveSetGlossary(setId: string, glossary: Record<string, TermDefinition>): void {
  const sets = loadSets();
  const setIndex = sets.findIndex((s): boolean => s.id === setId);
  if (setIndex >= 0) {
    sets[setIndex].glossary = { ...glossary };
    localStorage.setItem(STORAGE_KEY_SETS, JSON.stringify(sets));
  }
}
