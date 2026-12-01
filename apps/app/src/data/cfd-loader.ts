import { CFD_COMPLETE_DECK, CFD_BASICS_SPACE_CARDS, CFD_TOPIC_CATEGORIES, type CfdFlashcardItem, type CfdTopicCategory } from '@formulaflash/core';
import type { FlashcardItem } from './sample-deck.ts';

let cfdDeckCache: FlashcardItem[] | null = null;
let cfdBasicsDeckCache: FlashcardItem[] | null = null;

function mapCfdCards(items: CfdFlashcardItem[]): FlashcardItem[] {
  return items.map((card: CfdFlashcardItem): FlashcardItem => ({
    id: card.id,
    category: card.category,
    title: card.title,
    prompt: card.prompt,
    shortPrompt: card.shortPrompt,
    latexAnswer: card.latexAnswer,
    hint: card.hint,
    cheatSheetNote: card.cheatSheetNote,
    explanation: card.explanation,
    terms: card.terms,
  }));
}

export function loadCfdCompleteDeck(): FlashcardItem[] {
  if (!cfdDeckCache) {
    cfdDeckCache = mapCfdCards(CFD_COMPLETE_DECK);
  }
  return cfdDeckCache;
}

export function loadCfdBasicsDeck(): FlashcardItem[] {
  if (!cfdBasicsDeckCache) {
    cfdBasicsDeckCache = mapCfdCards(CFD_BASICS_SPACE_CARDS);
  }
  return cfdBasicsDeckCache;
}

export function getCfdTopicCategories(): CfdTopicCategory[] {
  return CFD_TOPIC_CATEGORIES;
}
