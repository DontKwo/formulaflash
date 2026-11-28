import { describe, it, expect, beforeEach } from 'vitest';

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
  loadSets,
  saveSet,
  deleteSet,
  addCardsToSet,
  createSetWithCards,
  saveSetGlossary,
  importStarterDeck,
  loadOnboardingState,
  saveOnboardingState,
  CFD_DEFAULT_SET_ID,
} from './storage';

describe('Storage and Versioned Seeding', () => {
  beforeEach((): void => {
    fakeLocalStorage.clear();
  });

  it('seeds Calculus I-III and Physics: Mechanics & E&M on fresh installs at v4', () => {
    const sets = loadSets();
    expect(sets.length).toBe(2);
    expect(sets[0].id).toBe('starter-calculus');
    expect(sets[0].name).toBe('Calculus I-III');
    expect(sets[0].cards.length).toBeGreaterThanOrEqual(24);
    expect(sets[1].id).toBe('starter-physics');
    expect(sets[1].name).toBe('Physics: Mechanics & E&M');
    expect(fakeLocalStorage.getItem('formulaflash_seed_version')).toBe('4');
  });

  it('non-destructively keeps CFD on v3 installs that already have it while preserving user sets', () => {
    const userCustomSet = {
      id: 'my-custom-deck',
      name: 'Aerospace Propulsion 101',
      category: 'Aerospace',
      glossary: {},
      cards: [
        {
          id: 'custom-01',
          category: 'Aerospace',
          title: 'Thrust Equation',
          prompt: 'Thrust formula:',
          latexAnswer: 'F = \\dot{m} v_e + (p_e - p_0) A_e',
          hint: 'Mass flow times exhaust velocity plus pressure thrust.',
          explanation: 'Standard rocket thrust equation.',
        },
      ],
    };
    const existingCfd = {
      id: CFD_DEFAULT_SET_ID,
      name: 'CFD: Complete Reference',
      category: 'Fluid Dynamics',
      glossary: { customSym: { symbol: 'customSym', name: 'Custom', definition: 'User term' } },
      cards: [],
    };
    fakeLocalStorage.setItem('formulaflash_sets', JSON.stringify([existingCfd, userCustomSet]));
    fakeLocalStorage.setItem('formulaflash_seed_version', '3');

    const sets = loadSets();
    expect(sets.length).toBe(2);
    const foundUserSet = sets.find((s): boolean => s.id === 'my-custom-deck');
    expect(foundUserSet?.cards[0].title).toBe('Thrust Equation');

    const foundCfd = sets.find((s): boolean => s.id === CFD_DEFAULT_SET_ID);
    expect(foundCfd).toBeDefined();
    expect(foundCfd?.cards.length).toBe(1500);
    expect(foundCfd?.glossary.customSym?.name).toBe('Custom');
    expect(fakeLocalStorage.getItem('formulaflash_seed_version')).toBe('4');
  });

  it('upgrades v3 installs without CFD without forcing the 1500-card CFD deck into sets[0]', () => {
    const customSet = {
      id: 'user-only-set',
      name: 'Linear Systems',
      category: 'Math',
      glossary: {},
      cards: [
        {
          id: 'u1',
          category: 'Math',
          title: 'Identity',
          prompt: 'Identity:',
          latexAnswer: 'Ax = b',
          hint: '',
          explanation: 'Linear system.',
        },
      ],
    };
    fakeLocalStorage.setItem('formulaflash_sets', JSON.stringify([customSet]));
    fakeLocalStorage.setItem('formulaflash_seed_version', '3');

    const sets = loadSets();
    expect(sets.length).toBe(1);
    expect(sets[0].id).toBe('user-only-set');
    expect(fakeLocalStorage.getItem('formulaflash_seed_version')).toBe('4');
  });

  it('imports starter decks by both key and id and copies metadata, tags, alternates, checker, and glossary', () => {
    loadSets();
    const algById = importStarterDeck('starter-algebra');
    expect(algById).not.toBeNull();
    expect(algById?.id).toBe('starter-algebra');
    expect(algById?.cards[0].tags).toContain('quadratics');
    expect(algById?.cards[0].alternates?.length).toBeGreaterThan(0);

    const chemById = importStarterDeck('starter-chemistry');
    expect(chemById).not.toBeNull();
    const textCard = chemById?.cards.find((c): boolean => c.checker === 'text');
    expect(textCard).toBeDefined();

    const cfdById = importStarterDeck(CFD_DEFAULT_SET_ID);
    expect(cfdById).not.toBeNull();
    expect(cfdById?.cards.length).toBe(1500);
    expect(cfdById?.glossary.k?.name).toBe('TKE / thermal conductivity');
  });

  it('supports batched addCardsToSet and createSetWithCards without looping', () => {
    loadSets();
    const created = createSetWithCards('Organic Batch', 'Chemistry', [
      {
        id: 'b1',
        category: 'Organic',
        title: 'Alkene',
        prompt: 'C=C hybridization',
        latexAnswer: 'sp2',
        hint: '',
        explanation: '',
        checker: 'text',
      },
      {
        id: 'b2',
        category: 'Organic',
        title: 'Huckel',
        prompt: 'Aromatic pi count',
        latexAnswer: '4n + 2',
        hint: '',
        explanation: '',
        checker: 'math',
      },
    ]);
    expect(created.cards.length).toBe(2);

    const updated = addCardsToSet(created.id, [
      {
        id: 'b2',
        category: 'Organic',
        title: 'Huckel Updated',
        prompt: 'Aromatic pi count',
        latexAnswer: '4n + 2',
        hint: 'n >= 0',
        explanation: '',
        checker: 'math',
      },
      {
        id: 'b3',
        category: 'Organic',
        title: 'Aldehyde',
        prompt: 'R-CHO group',
        latexAnswer: 'Aldehyde',
        hint: '',
        explanation: '',
        checker: 'text',
      },
    ]);
    expect(updated?.cards.length).toBe(3);
    expect(updated?.cards.find((c): boolean => c.id === 'b2')?.title).toBe('Huckel Updated');
  });

  it('allows deleting non-last sets cleanly while protecting the final set', () => {
    loadSets();
    importStarterDeck(CFD_DEFAULT_SET_ID);
    expect(loadSets().length).toBe(3);

    deleteSet(CFD_DEFAULT_SET_ID);
    expect(loadSets().some((s): boolean => s.id === CFD_DEFAULT_SET_ID)).toBe(false);
    expect(loadSets().length).toBe(2);

    deleteSet('starter-physics');
    expect(loadSets().length).toBe(1);

    // Deleting the last remaining set is prevented cleanly.
    deleteSet('starter-calculus');
    expect(loadSets().length).toBe(1);
  });

  it('keeps glossaries strictly per-deck without global pollution', () => {
    loadSets();
    saveSet({
      id: 'deck-a',
      name: 'Deck A',
      category: 'Physics',
      cards: [],
      glossary: {},
    });
    const imported = importStarterDeck('algebra');
    expect(imported).not.toBeNull();
    expect(imported?.glossary).toEqual({});

    saveSetGlossary('deck-a', {
      k: { symbol: 'k', name: 'Spring constant', definition: 'Hooke stiffness.', units: 'N/m' },
    });
    const cfd = importStarterDeck(CFD_DEFAULT_SET_ID);
    expect(cfd?.glossary.k?.name).toBe('TKE / thermal conductivity');

    const setsAfter = loadSets();
    const deckA = setsAfter.find((s): boolean => s.id === 'deck-a');
    const deckB = setsAfter.find((s): boolean => s.id === 'starter-algebra');
    expect(deckA?.glossary.k?.name).toBe('Spring constant');
    expect(deckB?.glossary.k).toBeUndefined();
  });

  it('persists onboarding discipline state under formulaflash_onboarding', () => {
    const initial = loadOnboardingState();
    expect(initial.dismissed).toBe(false);
    saveOnboardingState({
      selectedDisciplines: ['calculus', 'chemistry'],
      dismissed: true,
      collapsed: true,
    });
    const reloaded = loadOnboardingState();
    expect(reloaded).toEqual({
      selectedDisciplines: ['calculus', 'chemistry'],
      dismissed: true,
      collapsed: true,
    });
  });
});
