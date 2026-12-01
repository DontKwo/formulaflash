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
  updateSetMetadata,
  deleteSet,
  addCardsToSet,
  createSetWithCards,
  saveSetGlossary,
  CFD_DEFAULT_SET_ID,
  CFD_BASICS_SET_ID,
} from './storage';

describe('Storage and CFD Versioned Seeding', () => {
  beforeEach((): void => {
    fakeLocalStorage.clear();
  });

  it('seeds CFD: Complete Reference and CFD Basics: Space & Propulsion on fresh installs at v6', () => {
    const sets = loadSets();
    expect(sets.length).toBe(2);
    expect(sets[0].id).toBe(CFD_DEFAULT_SET_ID);
    expect(sets[0].name).toBe('CFD: Complete Reference');
    expect(sets[0].cards.length).toBeGreaterThanOrEqual(350);
    expect(sets[0].glossary.k?.name).toBe('TKE / thermal conductivity');
    expect(sets[1].id).toBe(CFD_BASICS_SET_ID);
    expect(sets[1].name).toBe('CFD Basics: Space & Propulsion');
    expect(sets[1].cards.length).toBeGreaterThanOrEqual(50);
    expect(sets[1].cards.length).toBeLessThanOrEqual(80);
    expect(fakeLocalStorage.getItem('formulaflash_seed_version')).toBe('6');
  });

  it('migrates v4 installs by stripping removed non-CFD starter sets while preserving custom sets and CFD glossary', () => {
    const userCustomSet = {
      id: 'my-custom-deck',
      name: 'Aerospace Propulsion 101',
      category: 'Aerospace',
      glossary: { Isp: { symbol: 'I_{sp}', name: 'Specific impulse', definition: 'Thrust per unit propellant weight flow.' } },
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
    const oldStarterCalc = { id: 'starter-calculus', name: 'Calculus I-III', category: 'Mathematics', glossary: {}, cards: [] };
    const oldStarterPhys = { id: 'starter-physics', name: 'Physics: Mechanics & E&M', category: 'Physics', glossary: {}, cards: [] };
    const existingCfd = {
      id: CFD_DEFAULT_SET_ID,
      name: 'CFD: Complete Reference',
      category: 'Fluid Dynamics',
      glossary: {
        customSym: { symbol: 'customSym', name: 'Custom', definition: 'User term' },
        'R_{u}': { symbol: 'R_{u}', name: 'Universal gas constant', shortName: 'Univ gas R_u', definition: 'stale' },
      },
      cards: [],
    };
    fakeLocalStorage.setItem(
      'formulaflash_sets',
      JSON.stringify([oldStarterCalc, oldStarterPhys, existingCfd, userCustomSet])
    );
    fakeLocalStorage.setItem('formulaflash_seed_version', '4');
    fakeLocalStorage.setItem('formulaflash_onboarding', JSON.stringify({ dismissed: false }));

    const sets = loadSets();
    expect(sets.some((s): boolean => s.id === 'starter-calculus')).toBe(false);
    expect(sets.some((s): boolean => s.id === 'starter-physics')).toBe(false);
    expect(sets.length).toBe(3);

    const foundUserSet = sets.find((s): boolean => s.id === 'my-custom-deck');
    expect(foundUserSet?.cards[0].title).toBe('Thrust Equation');

    const foundCfd = sets.find((s): boolean => s.id === CFD_DEFAULT_SET_ID);
    expect(foundCfd).toBeDefined();
    expect(foundCfd?.cards.length).toBeGreaterThanOrEqual(350);
    expect(foundCfd?.glossary.customSym?.name).toBe('Custom');
    expect(foundCfd?.glossary['R_{u}']?.shortName).toBe('Univ gas const');
    expect(sets.some((s): boolean => s.id === CFD_BASICS_SET_ID)).toBe(true);
    expect(fakeLocalStorage.getItem('formulaflash_seed_version')).toBe('6');
    expect(fakeLocalStorage.getItem('formulaflash_onboarding')).toBeNull();
  });

  it('adds CFD sets during migration if user previously only had removed starter sets or custom sets', () => {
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
    const oldChem = { id: 'starter-chemistry', name: 'General Chemistry', category: 'Chemistry', glossary: {}, cards: [] };
    fakeLocalStorage.setItem('formulaflash_sets', JSON.stringify([oldChem, customSet]));
    fakeLocalStorage.setItem('formulaflash_seed_version', '4');

    const sets = loadSets();
    expect(sets.length).toBe(3);
    expect(sets[0].id).toBe(CFD_DEFAULT_SET_ID);
    expect(sets[1].id).toBe(CFD_BASICS_SET_ID);
    expect(sets[2].id).toBe('user-only-set');
    expect(fakeLocalStorage.getItem('formulaflash_seed_version')).toBe('6');
  });

  it('updates set title and category via updateSetMetadata', () => {
    loadSets();
    const created = createSetWithCards('Draft Deck', 'Draft Cat', []);
    const updated = updateSetMetadata(created.id, 'Hypersonic Flow', 'Aerodynamics');
    expect(updated).not.toBeNull();
    expect(updated?.name).toBe('Hypersonic Flow');
    expect(updated?.category).toBe('Aerodynamics');
    expect(loadSets().find((s): boolean => s.id === created.id)?.name).toBe('Hypersonic Flow');
    expect(updateSetMetadata(created.id, '   ', 'Cat')).toBeNull();
    expect(updateSetMetadata('nonexistent', 'Title', 'Cat')).toBeNull();
  });

  it('supports batched addCardsToSet and createSetWithCards without looping', () => {
    loadSets();
    const created = createSetWithCards('Propulsion Batch', 'Aerospace', [
      {
        id: 'b1',
        category: 'Nozzles',
        title: 'Choked Mass Flow',
        prompt: 'Choked flow condition',
        latexAnswer: 'Ma = 1',
        hint: '',
        explanation: '',
        checker: 'math',
      },
      {
        id: 'b2',
        category: 'Nozzles',
        title: 'Rayleigh Pitot',
        prompt: 'Supersonic total pressure loss regime',
        latexAnswer: 'normal shock wave',
        hint: '',
        explanation: '',
        checker: 'text',
      },
    ]);
    expect(created.cards.length).toBe(2);

    const updated = addCardsToSet(created.id, [
      {
        id: 'b2',
        category: 'Nozzles',
        title: 'Rayleigh Pitot Updated',
        prompt: 'Supersonic total pressure loss regime',
        latexAnswer: 'normal shock wave',
        hint: 'Check upstream Mach number',
        explanation: '',
        checker: 'text',
      },
      {
        id: 'b3',
        category: 'Nozzles',
        title: 'Area-Mach',
        prompt: 'Isentropic area ratio',
        latexAnswer: 'A / A^*',
        hint: '',
        explanation: '',
        checker: 'math',
      },
    ]);
    expect(updated?.cards.length).toBe(3);
    expect(updated?.cards.find((c): boolean => c.id === 'b2')?.title).toBe('Rayleigh Pitot Updated');
  });

  it('allows deleting non-last sets cleanly while protecting the final set', () => {
    loadSets();
    const extra = createSetWithCards('Extra Set', 'General', []);
    expect(loadSets().length).toBe(3);

    deleteSet(extra.id);
    expect(loadSets().some((s): boolean => s.id === extra.id)).toBe(false);
    expect(loadSets().length).toBe(2);

    deleteSet(CFD_BASICS_SET_ID);
    expect(loadSets().length).toBe(1);

    // Deleting the last remaining set is prevented cleanly.
    deleteSet(CFD_DEFAULT_SET_ID);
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

    saveSetGlossary('deck-a', {
      k: { symbol: 'k', name: 'Spring constant', definition: 'Hooke stiffness.', units: 'N/m' },
    });

    const setsAfter = loadSets();
    const deckA = setsAfter.find((s): boolean => s.id === 'deck-a');
    const cfd = setsAfter.find((s): boolean => s.id === CFD_DEFAULT_SET_ID);
    expect(deckA?.glossary.k?.name).toBe('Spring constant');
    expect(cfd?.glossary.k?.name).toBe('TKE / thermal conductivity');
  });
});
