import { loadCfdCompleteDeck } from './cfd-loader';
import { CFD_GLOSSARY, type FlashcardItem } from './sample-deck';
import {
  CALCULUS_DECK,
  PHYSICS_DECK,
  STARTER_DECKS,
  type StarterDeck,
  type TermDefinition,
} from '@formulaflash/core';

export interface FlashcardSet {
  id: string;
  name: string;
  category: string;
  discipline?: string;
  cards: FlashcardItem[];
  glossary: Record<string, TermDefinition>;
  isDefault?: boolean;
}

export interface OnboardingState {
  selectedDisciplines: string[];
  dismissed: boolean;
  collapsed: boolean;
}

const STORAGE_KEY_SETS = 'formulaflash_sets';
const STORAGE_KEY_SEED_VERSION = 'formulaflash_seed_version';
const STORAGE_KEY_ONBOARDING = 'formulaflash_onboarding';
const CURRENT_SEED_VERSION = 4;

export const CFD_DEFAULT_SET_ID = 'cfd-complete-reference';

const DEFAULT_ONBOARDING_STATE: OnboardingState = {
  selectedDisciplines: ['calculus', 'physics'],
  dismissed: false,
  collapsed: false,
};

function findStarterDeck(deckId: string): StarterDeck | undefined {
  return STARTER_DECKS[deckId] ?? Object.values(STARTER_DECKS).find((d: StarterDeck): boolean => d.id === deckId);
}

function mapStarterDeckToSet(deck: StarterDeck): FlashcardSet {
  const glossary = deck.glossary
    ? structuredClone(deck.glossary)
    : deck.id === CFD_DEFAULT_SET_ID
    ? structuredClone(CFD_GLOSSARY)
    : {};

  return {
    id: deck.id,
    name: deck.title,
    category: deck.category,
    discipline: deck.discipline,
    cards: deck.cards.map((c): FlashcardItem => ({
      id: c.id,
      category: c.category,
      title: c.title,
      prompt: c.prompt,
      shortPrompt: c.shortPrompt,
      latexAnswer: c.latexAnswer,
      hint: c.hint ?? '',
      cheatSheetNote: c.cheatSheetNote,
      explanation: c.explanation,
      terms: c.terms,
      tags: c.tags ? [...c.tags] : undefined,
      alternates: c.alternates ? [...c.alternates] : undefined,
      checker: c.checker,
      discipline: c.discipline ?? deck.discipline,
    })),
    glossary,
    isDefault: true,
  };
}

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
    sets = [mapStarterDeckToSet(CALCULUS_DECK), mapStarterDeckToSet(PHYSICS_DECK)];
    localStorage.setItem(STORAGE_KEY_SETS, JSON.stringify(sets));
    localStorage.setItem(STORAGE_KEY_SEED_VERSION, CURRENT_SEED_VERSION.toString());
    return sets;
  }

  const cfdIdx = sets.findIndex((s): boolean => s.id === CFD_DEFAULT_SET_ID);
  if (cfdIdx >= 0 && seedVersion < CURRENT_SEED_VERSION) {
    // Refresh built-in CFD cards and glossary while preserving user glossary additions.
    const refreshedCfd = createCfdDefaultSet();
    sets[cfdIdx] = {
      ...sets[cfdIdx],
      cards: refreshedCfd.cards,
      glossary: { ...refreshedCfd.glossary, ...(sets[cfdIdx].glossary || {}) },
    };
    localStorage.setItem(STORAGE_KEY_SETS, JSON.stringify(sets));
  }

  if (seedVersion < CURRENT_SEED_VERSION) {
    localStorage.setItem(STORAGE_KEY_SEED_VERSION, CURRENT_SEED_VERSION.toString());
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
    id: crypto.randomUUID(),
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

export function importStarterDeck(deckId: string): FlashcardSet | null {
  const deck = findStarterDeck(deckId);
  if (!deck) return null;
  const set = mapStarterDeckToSet(deck);
  saveSet(set);
  return set;
}

export function getAvailableStarterDecks(): StarterDeck[] {
  return Object.values(STARTER_DECKS);
}

export function loadOnboardingState(): OnboardingState {
  const raw = localStorage.getItem(STORAGE_KEY_ONBOARDING);
  if (!raw) return { ...DEFAULT_ONBOARDING_STATE };
  try {
    const parsed = JSON.parse(raw) as Partial<OnboardingState>;
    return {
      selectedDisciplines: Array.isArray(parsed.selectedDisciplines)
        ? parsed.selectedDisciplines.filter((x): x is string => typeof x === 'string')
        : [...DEFAULT_ONBOARDING_STATE.selectedDisciplines],
      dismissed: Boolean(parsed.dismissed),
      collapsed: Boolean(parsed.collapsed),
    };
  } catch {
    return { ...DEFAULT_ONBOARDING_STATE };
  }
}

export function saveOnboardingState(state: OnboardingState): void {
  localStorage.setItem(STORAGE_KEY_ONBOARDING, JSON.stringify(state));
}
