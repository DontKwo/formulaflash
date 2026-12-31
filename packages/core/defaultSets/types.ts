import type { TermDefinition } from '../model/index.js';

export type StarterCheckerKind = 'math' | 'text' | 'numeric' | 'cloze';

export interface StarterCardItem {
  id: string;
  category: string;
  title: string;
  prompt: string;
  shortPrompt?: string;
  latexAnswer: string;
  hint?: string;
  cheatSheetNote?: string;
  explanation: string;
  terms?: TermDefinition[];
  tags?: string[];
  alternates?: string[];
  checker?: StarterCheckerKind;
  discipline?: string;
}

export interface StarterDeck {
  id: string;
  title: string;
  description: string;
  category: string;
  discipline?: string;
  glossary?: Record<string, TermDefinition>;
  cards: StarterCardItem[];
}
