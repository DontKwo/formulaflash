import { ALGEBRA_DECK } from './algebra.js';
import { TRIGONOMETRY_DECK } from './trigonometry.js';
import { CALCULUS_DECK } from './calculus.js';
import { LINEAR_ALGEBRA_DECK } from './linear-algebra.js';
import { DIFFERENTIAL_EQUATIONS_DECK } from './differential-equations.js';
import { PHYSICS_DECK } from './physics.js';
import { THERMODYNAMICS_DECK } from './thermodynamics.js';
import { CHEMISTRY_DECK } from './chemistry.js';
import { CFD_COMPLETE_DECK, CFD_GLOSSARY } from './cfd/index.js';
import type { StarterDeck } from './types.js';

export * from './types.js';
export { ALGEBRA_DECK } from './algebra.js';
export { TRIGONOMETRY_DECK } from './trigonometry.js';
export { CALCULUS_DECK } from './calculus.js';
export { LINEAR_ALGEBRA_DECK } from './linear-algebra.js';
export { DIFFERENTIAL_EQUATIONS_DECK } from './differential-equations.js';
export { PHYSICS_DECK } from './physics.js';
export { THERMODYNAMICS_DECK } from './thermodynamics.js';
export { CHEMISTRY_DECK } from './chemistry.js';
export * from './cfd/index.js';

export const CFD_STARTER_DECK: StarterDeck = {
  id: 'cfd-complete-reference',
  title: 'CFD: Complete Reference',
  description: '1,500 aerodynamics, Navier-Stokes, turbulence, heat transfer, and compressible flow equations.',
  category: 'Fluid Dynamics',
  discipline: 'Fluid Dynamics / CFD',
  glossary: CFD_GLOSSARY,
  cards: CFD_COMPLETE_DECK,
};

export const STARTER_DECKS: Record<string, StarterDeck> = {
  calculus: CALCULUS_DECK,
  physics: PHYSICS_DECK,
  'linear-algebra': LINEAR_ALGEBRA_DECK,
  'differential-equations': DIFFERENTIAL_EQUATIONS_DECK,
  thermodynamics: THERMODYNAMICS_DECK,
  chemistry: CHEMISTRY_DECK,
  algebra: ALGEBRA_DECK,
  trigonometry: TRIGONOMETRY_DECK,
  cfd: CFD_STARTER_DECK,
};

export function getStarterDeck(id: string): StarterDeck | undefined {
  return STARTER_DECKS[id] ?? Object.values(STARTER_DECKS).find((d: StarterDeck): boolean => d.id === id);
}
