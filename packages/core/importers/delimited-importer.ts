import { z } from 'zod';
import { importFlashset } from '../format/flashset.js';
import type { RichContent, TermDefinition } from '../model/index.js';
import { stripHtmlAndDecodeEntities } from './html-text-cleaner.js';
import {
  classifyAnswerChecker,
  normalizePromptDelimiters,
  unwrapMathDelimiters,
  type DetectedCheckerKind,
} from './math-detector.js';
import { detectDelimiter, parseAnkiHeaders, parseRfc4180Rows } from './rfc4180.js';

export { detectDelimiter, parseRfc4180Rows, stripHtmlAndDecodeEntities };

export type ImportFormat = 'flashset' | 'apkg' | 'tsv' | 'csv' | 'semicolon' | 'pipe' | 'hyphen' | 'delimited';

export interface ImportedCardDraft {
  id: string;
  title: string;
  prompt: string;
  shortPrompt?: string;
  latexAnswer: string;
  hint: string;
  cheatSheetNote?: string;
  explanation: string;
  category: string;
  tags?: string[];
  terms?: TermDefinition[];
  checker: DetectedCheckerKind;
}

export interface ImportParseResult {
  format: ImportFormat;
  detectedDelimiter: string | null;
  setTitle?: string;
  setCategory?: string;
  glossary?: Record<string, TermDefinition>;
  cards: ImportedCardDraft[];
  warnings: string[];
  skippedRows: number;
}

export interface DelimitedImportOptions {
  delimiter?: string;
  swapFrontBack?: boolean;
  defaultCategory?: string;
  stripHeader?: boolean;
}

const HEADER_FRONT_ALIASES = new Set(['front', 'term', 'question', 'prompt', 'title', 'word']);
const HEADER_BACK_ALIASES = new Set(['back', 'definition', 'answer', 'equation', 'formula', 'meaning']);

function delimiterToFormat(delimiter: string): ImportFormat {
  if (delimiter === '\t') return 'tsv';
  if (delimiter === ',') return 'csv';
  if (delimiter === ';') return 'semicolon';
  if (delimiter === '|') return 'pipe';
  if (delimiter === ' - ') return 'hyphen';
  return 'delimited';
}

function richContentToString(segments: RichContent | undefined, preserveDollarWrap: boolean): string {
  if (!segments || segments.length === 0) return '';
  return segments
    .map((seg): string => {
      if (seg.t === 'text') return seg.v;
      if (seg.t === 'math') return preserveDollarWrap ? `$${seg.latex}$` : seg.latex;
      return '';
    })
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function buildTitleFromPrompt(prompt: string): string {
  const plain = prompt.replace(/\$/g, '').trim();
  if (plain.length <= 64) return plain;
  return `${plain.slice(0, 61).trimEnd()}...`;
}

function parseTagsValue(rawTags: string): string[] | undefined {
  const cleaned = stripHtmlAndDecodeEntities(rawTags);
  if (!cleaned) return undefined;
  const parts = cleaned.split(/[\s,]+/).map((t: string): string => t.trim()).filter(Boolean);
  return parts.length > 0 ? parts : undefined;
}

function isHeaderRow(row: string[]): boolean {
  if (row.length < 2) return false;
  const col0 = stripHtmlAndDecodeEntities(row[0]).toLowerCase();
  const col1 = stripHtmlAndDecodeEntities(row[1]).toLowerCase();
  return HEADER_FRONT_ALIASES.has(col0) && HEADER_BACK_ALIASES.has(col1);
}

function parseFlashsetInput(trimmed: string): ImportParseResult {
  try {
    const bundle = importFlashset(trimmed);
    const setCategory = bundle.set.tags[0] || 'Imported';
    const cards: ImportedCardDraft[] = bundle.cards.map((card, idx: number): ImportedCardDraft => {
      const extra = (card.extra || {}) as Record<string, unknown>;
      const prompt = richContentToString(card.front, true) || `Card ${idx + 1}`;
      const rawBack = card.answer.accepted[0]?.content
        ? richContentToString(card.answer.accepted[0].content, false)
        : richContentToString(card.back, false);
      const unwrapped = unwrapMathDelimiters(rawBack);
      const explicitChecker = card.answer.checker;
      const checker: DetectedCheckerKind =
        explicitChecker === 'text' || explicitChecker === 'numeric' || explicitChecker === 'math'
          ? explicitChecker
          : classifyAnswerChecker(unwrapped.text, unwrapped.hadMathDelimiters);
      const hintText = card.hints.length > 0 ? richContentToString(card.hints[0], true) : '';
      const explanationText = richContentToString(card.explanation, true);
      const titleFromExtra = typeof extra.title === 'string' && extra.title.trim() ? extra.title.trim() : undefined;
      const categoryFromExtra =
        typeof extra.category === 'string' && extra.category.trim() ? extra.category.trim() : setCategory;
      const shortPrompt = typeof extra.shortPrompt === 'string' ? extra.shortPrompt : buildTitleFromPrompt(prompt);
      const cheatSheetNote = typeof extra.cheatSheetNote === 'string' ? extra.cheatSheetNote : undefined;

      return {
        id: card.id || `imported-${idx + 1}`,
        title: titleFromExtra || buildTitleFromPrompt(prompt),
        prompt,
        shortPrompt,
        latexAnswer: unwrapped.text,
        hint: hintText,
        cheatSheetNote,
        explanation: explanationText,
        category: categoryFromExtra,
        tags: card.tags.length > 0 ? card.tags : undefined,
        terms: card.terms,
        checker,
      };
    });

    return {
      format: 'flashset',
      detectedDelimiter: null,
      setTitle: bundle.set.title,
      setCategory,
      glossary: bundle.set.glossary,
      cards,
      warnings: [],
      skippedRows: 0,
    };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Unable to parse .flashset bundle';
    return { format: 'flashset', detectedDelimiter: null, cards: [], warnings: [msg], skippedRows: 0 };
  }
}

function makeDeterministicCardId(index: number, title: string, answer: string): string {
  let hash = 2166136261;
  const seed = `${index}:${title}:${answer}`;
  for (let i = 0; i < seed.length; i++) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619) >>> 0;
  }
  return `imp-${index + 1}-${hash.toString(16)}`;
}

// Detect whether input looks like a valid .flashset JSON or delimited TSV/CSV study export.
export function detectDelimitedOrFlashset(input: string): boolean {
  const cleaned = input.replace(/^\uFEFF/, '').trim();
  if (!cleaned) return false;
  if (cleaned.startsWith('{')) {
    try {
      const parsed = JSON.parse(cleaned) as Record<string, unknown>;
      return typeof parsed === 'object' && parsed !== null && 'set' in parsed && 'cards' in parsed;
    } catch {
      return false;
    }
  }
  const normalized = cleaned.replace(/\r\n|\r/g, '\n');
  const delim = detectDelimiter(normalized);
  return parseRfc4180Rows(normalized, delim).some((r: string[]): boolean => r.length >= 2);
}

// Parse Quizlet/Anki TSV/CSV/delimited text or .flashset JSON into normalized card drafts.
export function parseImportInput(rawInput: string, options: DelimitedImportOptions = {}): ImportParseResult {
  const cleanedRaw = rawInput.replace(/^\uFEFF/, '').replace(/\r\n|\r/g, '\n');
  const trimmed = cleanedRaw.trim();
  if (!trimmed) {
    return { format: 'delimited', detectedDelimiter: null, cards: [], warnings: [], skippedRows: 0 };
  }
  if (trimmed.startsWith('{')) return parseFlashsetInput(trimmed);

  const lines = cleanedRaw.split('\n');
  const headerInfo = parseAnkiHeaders(lines);
  const bodyText = lines.slice(headerInfo.dataStartLine).join('\n');

  const requestedDelim = options.delimiter && options.delimiter !== 'auto' ? options.delimiter : undefined;
  const delimiter = requestedDelim ?? headerInfo.separatorOverride ?? detectDelimiter(bodyText);
  const rows = parseRfc4180Rows(bodyText, delimiter);

  const warnings: string[] = [];
  let skippedRows = 0;
  const startIdx = rows.length > 0 && options.stripHeader !== false && isHeaderRow(rows[0]) ? 1 : 0;
  const categoryDefault = options.defaultCategory?.trim() || headerInfo.deckName || 'Imported';
  const cards: ImportedCardDraft[] = [];

  for (let r = startIdx; r < rows.length; r++) {
    const row = rows[r];
    if (row.length < 2) {
      skippedRows++;
      continue;
    }

    const col0 = stripHtmlAndDecodeEntities(row[0] ?? '');
    const col1 = stripHtmlAndDecodeEntities(row[1] ?? '');
    if (!col0 || !col1) {
      skippedRows++;
      continue;
    }

    const rawFront = options.swapFrontBack ? col1 : col0;
    const rawBack = options.swapFrontBack ? col0 : col1;
    const prompt = normalizePromptDelimiters(rawFront);
    const unwrappedBack = unwrapMathDelimiters(rawBack);
    const checker = classifyAnswerChecker(unwrappedBack.text, unwrappedBack.hadMathDelimiters);

    let hint = '';
    let explanation = '';
    let cheatSheetNote: string | undefined;
    let tags = headerInfo.tagsColIndex !== undefined && row[headerInfo.tagsColIndex]
      ? parseTagsValue(row[headerInfo.tagsColIndex])
      : undefined;

    if (headerInfo.columns && headerInfo.columns.length > 2) {
      for (let c = 2; c < row.length; c++) {
        const colName = headerInfo.columns[c] || '';
        const cellText = stripHtmlAndDecodeEntities(row[c] ?? '');
        if (!cellText) continue;
        if (colName.includes('tag')) tags = parseTagsValue(cellText);
        else if (colName.includes('hint')) hint = cellText;
        else if (colName.includes('note')) cheatSheetNote = cellText;
        else if (colName.includes('exp')) explanation = cellText;
      }
    } else {
      if (headerInfo.tagsColIndex !== 2 && row[2]) hint = stripHtmlAndDecodeEntities(row[2]);
      if (headerInfo.tagsColIndex !== 3 && row[3]) explanation = stripHtmlAndDecodeEntities(row[3]);
      if (headerInfo.tagsColIndex !== 4 && row[4]) cheatSheetNote = stripHtmlAndDecodeEntities(row[4]);
      if (!tags && row[5]) tags = parseTagsValue(row[5]);
    }

    const title = buildTitleFromPrompt(prompt);
    cards.push({
      id: makeDeterministicCardId(cards.length, title, unwrappedBack.text),
      title,
      prompt,
      shortPrompt: title,
      latexAnswer: unwrappedBack.text,
      hint,
      cheatSheetNote: cheatSheetNote || (hint ? hint : undefined),
      explanation,
      category: categoryDefault,
      tags,
      checker,
    });
  }

  if (skippedRows > 0) {
    warnings.push(`Skipped ${skippedRows} incomplete row${skippedRows === 1 ? '' : 's'} with fewer than 2 columns.`);
  }

  return {
    format: delimiterToFormat(delimiter),
    detectedDelimiter: delimiter,
    setTitle: headerInfo.deckName,
    setCategory: categoryDefault,
    cards,
    warnings,
    skippedRows,
  };
}

export const DelimitedImportOptionsSchema = z.object({
  delimiter: z.string().optional(),
  swapFrontBack: z.boolean().optional(),
  defaultCategory: z.string().optional(),
  stripHeader: z.boolean().optional(),
});
