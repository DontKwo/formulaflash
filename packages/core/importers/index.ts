import type { ImporterDef } from '../registry/index.js';
import {
  detectDelimitedOrFlashset,
  parseImportInput,
  type DelimitedImportOptions,
  type ImportParseResult,
} from './delimited-importer.js';

export * from './math-detector.js';
export * from './delimited-importer.js';
export * from './apkg-importer.js';
export * from './sqlite-reader.js';
export * from './zip-reader.js';

export const delimitedImporter: ImporterDef = {
  id: 'delimited',
  name: 'Quizlet / Anki TSV, CSV & Flashset Importer',
  detect: (input: string): boolean => detectDelimitedOrFlashset(input),
  parse: (input: string, options?: unknown): ImportParseResult =>
    parseImportInput(input, options as DelimitedImportOptions | undefined),
};
