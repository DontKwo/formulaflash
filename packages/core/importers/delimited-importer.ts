import { z } from 'zod';
import { importFlashset } from '../format/flashset.js';
import type { RichContent, TermDefinition } from '../model/index.js';
import {
  classifyAnswerChecker,
  normalizePromptDelimiters,
  unwrapMathDelimiters,
  type DetectedCheckerKind,
} from './math-detector.js';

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

interface AnkiHeaderInfo {
  dataStartLine: number;
  separatorOverride?: string;
  columns?: string[];
  tagsColIndex?: number;
  deckName?: string;
}

const NAMED_ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  times: '\u00D7',
  divide: '\u00F7',
  plusmn: '\u00B1',
  le: '\u2264',
  ge: '\u2265',
  ne: '\u2260',
  approx: '\u2248',
  rarr: '\u2192',
  infin: '\u221E',
  radic: '\u221A',
  alpha: '\u03B1',
  beta: '\u03B2',
  gamma: '\u03B3',
  delta: '\u03B4',
  epsilon: '\u03B5',
  theta: '\u03B8',
  lambda: '\u03BB',
  mu: '\u03BC',
  pi: '\u03C0',
  rho: '\u03C1',
  sigma: '\u03C3',
  omega: '\u03C9',
  Delta: '\u0394',
  Sigma: '\u03A3',
  Omega: '\u03A9',
};

const HEADER_FRONT_ALIASES = new Set(['front', 'term', 'question', 'prompt', 'title', 'word']);
const HEADER_BACK_ALIASES = new Set(['back', 'definition', 'answer', 'equation', 'formula', 'meaning']);

function stripBlockedTagBlock(input: string, tagName: string): string {
  const openToken = `<${tagName}`;
  const closeToken = `</${tagName}`;
  let out = input;
  for (;;) {
    const lower = out.toLowerCase();
    const startIdx = lower.indexOf(openToken);
    if (startIdx < 0) break;
    const endStart = lower.indexOf(closeToken, startIdx);
    if (endStart < 0) {
      out = out.slice(0, startIdx);
      break;
    }
    const closeEnd = lower.indexOf('>', endStart);
    if (closeEnd < 0) {
      out = out.slice(0, startIdx);
      break;
    }
    out = out.slice(0, startIdx) + out.slice(closeEnd + 1);
  }
  return out;
}

// Strip HTML tags and scripts cleanly in O(n) without regex backtracking and decode entities.
export function stripHtmlAndDecodeEntities(raw: string): string {
  if (!raw) return '';
  let s = stripBlockedTagBlock(stripBlockedTagBlock(raw, 'script'), 'style');
  s = s.replace(/<\s{0,4}br\s{0,4}\/?>/gi, ' ');
  s = s.replace(/<\/(?:p|div|li|tr|h[1-6])>/gi, ' ');

  let stripped = '';
  let inTag = false;
  for (let idx = 0; idx < s.length; idx++) {
    const ch = s[idx];
    if (ch === '<') {
      inTag = true;
      continue;
    }
    if (ch === '>') {
      inTag = false;
      continue;
    }
    if (!inTag) {
      stripped += ch;
    }
  }
  s = stripped;

  s = s.replace(/&([a-zA-Z]+|#\d+|#x[0-9a-fA-F]+);/g, (_full: string, entity: string): string => {
    if (entity.startsWith('#x') || entity.startsWith('#X')) {
      const code = parseInt(entity.slice(2), 16);
      return Number.isFinite(code) ? String.fromCodePoint(code) : '';
    }
    if (entity.startsWith('#')) {
      const code = parseInt(entity.slice(1), 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : '';
    }
    return NAMED_ENTITIES[entity] ?? _full;
  });

  return s.replace(/\s+/g, ' ').trim();
}

function delimiterToFormat(delimiter: string): ImportFormat {
  if (delimiter === '\t') return 'tsv';
  if (delimiter === ',') return 'csv';
  if (delimiter === ';') return 'semicolon';
  if (delimiter === '|') return 'pipe';
  if (delimiter === ' - ') return 'hyphen';
  return 'delimited';
}

function parseSeparatorToken(token: string): string | undefined {
  const lower = token.trim().toLowerCase();
  if (lower === 'tab' || lower === '\\t' || token === '\t') return '\t';
  if (lower === 'comma' || lower === ',') return ',';
  if (lower === 'semicolon' || lower === ';') return ';';
  if (lower === 'pipe' || lower === '|') return '|';
  if (lower === 'space') return ' ';
  if (lower === 'colon' || lower === ':') return ':';
  return token.trim() || undefined;
}

function parseAnkiHeaders(lines: string[]): AnkiHeaderInfo {
  let idx = 0;
  let separatorOverride: string | undefined;
  let columns: string[] | undefined;
  let tagsColIndex: number | undefined;
  let deckName: string | undefined;

  while (idx < lines.length) {
    const line = lines[idx].trim();
    if (!line.startsWith('#')) break;

    const sepMatch = line.match(/^#separator\s*:\s*(.+)$/i);
    if (sepMatch) {
      separatorOverride = parseSeparatorToken(sepMatch[1]);
    }
    const colsMatch = line.match(/^#columns\s*:\s*(.+)$/i);
    if (colsMatch) {
      columns = colsMatch[1].split(/[,\t;]/).map((c: string): string => c.trim().toLowerCase());
    }
    const tagsMatch = line.match(/^#tags\s+column\s*:\s*(\d+)$/i);
    if (tagsMatch) {
      const parsed = parseInt(tagsMatch[1], 10);
      if (parsed >= 1) tagsColIndex = parsed - 1;
    }
    const deckMatch = line.match(/^#deck\s*:\s*(.+)$/i);
    if (deckMatch) {
      deckName = deckMatch[1].trim();
    }
    idx++;
  }

  return { dataStartLine: idx, separatorOverride, columns, tagsColIndex, deckName };
}

// Parse RFC 4180 CSV/TSV or delimited text supporting quotes, escaped quotes, and multiline fields.
export function parseRfc4180Rows(text: string, delimiter: string): string[][] {
  if (!text) return [];
  if (delimiter === ' - ') {
    return text
      .split('\n')
      .map((line: string): string => line.trim())
      .filter((line: string): boolean => line.length > 0 && !line.startsWith('#'))
      .map((line: string): string[] => line.split(' - '));
  }

  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;
  let i = 0;

  while (i < text.length) {
    const ch = text[i];

    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i += 2;
          continue;
        }
        inQuotes = false;
        i++;
        continue;
      }
      field += ch;
      i++;
      continue;
    }

    if (ch === '"' && field.length === 0) {
      inQuotes = true;
      i++;
      continue;
    }

    if (text.startsWith(delimiter, i)) {
      row.push(field);
      field = '';
      i += delimiter.length;
      continue;
    }

    if (ch === '\n') {
      row.push(field);
      if (row.some((cell: string): boolean => cell.trim().length > 0)) {
        rows.push(row);
      }
      row = [];
      field = '';
      i++;
      continue;
    }

    field += ch;
    i++;
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field);
    if (row.some((cell: string): boolean => cell.trim().length > 0)) {
      rows.push(row);
    }
  }

  return rows;
}

// Detect the most consistent column delimiter across non-comment sample lines.
export function detectDelimiter(bodyText: string): string {
  const candidates = ['\t', ',', ';', '|', ' - '];
  const sampleLines = bodyText
    .split('\n')
    .map((l: string): string => l.trimEnd())
    .filter((l: string): boolean => l.trim().length > 0 && !l.trimStart().startsWith('#'))
    .slice(0, 25);

  if (sampleLines.length === 0) return '\t';

  let bestDelim = '\t';
  let bestScore = -1;

  for (const delim of candidates) {
    const rows = parseRfc4180Rows(sampleLines.join('\n'), delim);
    const validCounts = rows
      .map((r: string[]): number => r.length)
      .filter((len: number): boolean => len >= 2);
    if (validCounts.length === 0) continue;

    const firstLen = validCounts[0];
    const consistentCount = validCounts.filter((len: number): boolean => len === firstLen).length;
    const priorityBonus = delim === '\t' ? 2 : delim === ',' ? 1 : 0;
    const score = validCounts.length * 10 + consistentCount * 5 + priorityBonus;
    if (score > bestScore) {
      bestScore = score;
      bestDelim = delim;
    }
  }

  return bestDelim;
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
      const rawBack =
        card.answer.accepted[0]?.content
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
    return {
      format: 'flashset',
      detectedDelimiter: null,
      cards: [],
      warnings: [msg],
      skippedRows: 0,
    };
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
  const rows = parseRfc4180Rows(normalized, delim);
  return rows.some((r: string[]): boolean => r.length >= 2);
}

// Parse Quizlet/Anki TSV/CSV/delimited text or .flashset JSON into normalized card drafts.
export function parseImportInput(rawInput: string, options: DelimitedImportOptions = {}): ImportParseResult {
  const cleanedRaw = rawInput.replace(/^\uFEFF/, '').replace(/\r\n|\r/g, '\n');
  const trimmed = cleanedRaw.trim();
  if (!trimmed) {
    return { format: 'delimited', detectedDelimiter: null, cards: [], warnings: [], skippedRows: 0 };
  }

  if (trimmed.startsWith('{')) {
    return parseFlashsetInput(trimmed);
  }

  const lines = cleanedRaw.split('\n');
  const headerInfo = parseAnkiHeaders(lines);
  const bodyText = lines.slice(headerInfo.dataStartLine).join('\n');

  const requestedDelim = options.delimiter && options.delimiter !== 'auto' ? options.delimiter : undefined;
  const delimiter = requestedDelim ?? headerInfo.separatorOverride ?? detectDelimiter(bodyText);
  const rows = parseRfc4180Rows(bodyText, delimiter);

  const warnings: string[] = [];
  let skippedRows = 0;
  let startIdx = 0;

  if (rows.length > 0 && options.stripHeader !== false && isHeaderRow(rows[0])) {
    startIdx = 1;
  }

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
    let tags: string[] | undefined;

    if (headerInfo.tagsColIndex !== undefined && row[headerInfo.tagsColIndex]) {
      tags = parseTagsValue(row[headerInfo.tagsColIndex]);
    }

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
      if (headerInfo.tagsColIndex !== 2 && row[2]) {
        hint = stripHtmlAndDecodeEntities(row[2]);
      }
      if (headerInfo.tagsColIndex !== 3 && row[3]) {
        explanation = stripHtmlAndDecodeEntities(row[3]);
      }
      if (headerInfo.tagsColIndex !== 4 && row[4]) {
        cheatSheetNote = stripHtmlAndDecodeEntities(row[4]);
      }
      if (!tags && row[5]) {
        tags = parseTagsValue(row[5]);
      }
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
