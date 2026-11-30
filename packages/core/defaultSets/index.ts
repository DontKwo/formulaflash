import { CFD_COMPLETE_DECK, CFD_GLOSSARY } from './cfd/index.js';
import type { StarterDeck } from './types.js';

export * from './types.js';
export * from './cfd/index.js';

export const CFD_STARTER_DECK: StarterDeck = {
  id: 'cfd-complete-reference',
  title: 'CFD: Complete Reference',
  description: 'Comprehensive aerodynamics, Navier-Stokes, turbulence, heat transfer, and compressible flow reference.',
  category: 'Fluid Dynamics',
  discipline: 'Fluid Dynamics / CFD',
  glossary: CFD_GLOSSARY,
  cards: CFD_COMPLETE_DECK,
};

export const STARTER_DECKS: Record<string, StarterDeck> = {
  cfd: CFD_STARTER_DECK,
};

export function getStarterDeck(id: string): StarterDeck | undefined {
  return STARTER_DECKS[id] ?? Object.values(STARTER_DECKS).find((d: StarterDeck): boolean => d.id === id);
}
