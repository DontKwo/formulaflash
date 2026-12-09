import type { StarterDeck } from '../types.js';
import { ALGEBRA_DECK } from './algebra.js';
import { CALCULUS_DECK } from './calculus.js';
import { CHEMISTRY_DECK } from './chemistry.js';
import { DIFFERENTIAL_EQUATIONS_DECK } from './differential-equations.js';
import { LINEAR_ALGEBRA_DECK } from './linear-algebra.js';
import { PHYSICS_DECK } from './physics.js';
import { THERMODYNAMICS_DECK } from './thermodynamics.js';
import { TRIGONOMETRY_DECK } from './trigonometry.js';

export { ALGEBRA_DECK } from './algebra.js';
export { CALCULUS_DECK } from './calculus.js';
export { CHEMISTRY_DECK } from './chemistry.js';
export { DIFFERENTIAL_EQUATIONS_DECK } from './differential-equations.js';
export { LINEAR_ALGEBRA_DECK } from './linear-algebra.js';
export { PHYSICS_DECK } from './physics.js';
export { THERMODYNAMICS_DECK } from './thermodynamics.js';
export { TRIGONOMETRY_DECK } from './trigonometry.js';

export const OPTIONAL_DECKS: Record<string, StarterDeck> = {
  algebra: ALGEBRA_DECK,
  calculus: CALCULUS_DECK,
  chemistry: CHEMISTRY_DECK,
  'differential-equations': DIFFERENTIAL_EQUATIONS_DECK,
  'linear-algebra': LINEAR_ALGEBRA_DECK,
  physics: PHYSICS_DECK,
  thermodynamics: THERMODYNAMICS_DECK,
  trigonometry: TRIGONOMETRY_DECK,
};

export function getOptionalDeck(key: string): StarterDeck | undefined {
  return OPTIONAL_DECKS[key] ?? Object.values(OPTIONAL_DECKS).find((deck): boolean => deck.id === key);
}
