import { readSqliteTableRows, type SqlValue } from './sqlite-reader.js';
import { readZipEntries } from './zip-reader.js';
import { classifyAnswerChecker, normalizePromptDelimiters, unwrapMathDelimiters } from './math-detector.js';
import { stripHtmlAndDecodeEntities, type ImportedCardDraft, type ImportParseResult } from './delimited-importer.js';

export interface ApkgImportOptions {
  defaultCategory?: string;
}

function buildTitle(prompt: string): string {
  const plain = prompt.replace(/\$/g, '').replace(/\s+/g, ' ').trim();
  return plain.length <= 64 ? plain : `${plain.slice(0, 61)}...`;
}

function makeApkgCardId(index: number, rawTitle: string, answer: string): string {
  let hash = 2166136261;
  const sig = `${rawTitle}|${answer}`;
  for (let i = 0; i < sig.length; i++) {
    hash ^= sig.charCodeAt(i);
    hash = Math.imul(hash, 16777619) >>> 0;
  }
  return `apkg-${index + 1}-${hash.toString(36)}`;
}

function extractApkgDeckTitle(colRows: SqlValue[][]): string | undefined {
  for (const row of colRows) {
    for (const cell of row) {
      if (typeof cell !== 'string' || !cell.includes('"name"')) continue;
      try {
        const parsed = JSON.parse(cell) as Record<string, unknown>;
        const names = Object.values(parsed)
          .map((d) => (d && typeof d === 'object' ? (d as { name?: unknown }).name : undefined))
          .filter((name): name is string => typeof name === 'string' && name.trim().length > 0 && name !== 'Default');
        if (names.length > 0) return names[0];
      } catch {
        // Ignore non-JSON metadata cells.
      }
    }
  }
  return undefined;
}

function convertFieldText(rawHtml: string): string {
  const withLineBreaks = rawHtml.replace(/<(?:br|div|p)\s*\/?>/gi, ' ');
  return stripHtmlAndDecodeEntities(withLineBreaks);
}

export async function parseApkgBytes(
  bytes: Uint8Array,
  options: ApkgImportOptions = {}
): Promise<ImportParseResult> {
  const categoryDefault = options.defaultCategory?.trim() || 'Imported';
  const entries = await readZipEntries(bytes);

  const dbBytes = entries.get('collection.anki21') ?? entries.get('collection.anki2');
  if (!dbBytes) {
    if (entries.has('collection.anki21b')) {
      throw new Error(
        'This .apkg uses Anki 23+ compressed (zstd) collection.anki21b. Re-export in Anki with "Support older Anki versions" checked.'
      );
    }
    throw new Error('Invalid .apkg archive: missing collection.anki2 / collection.anki21 database');
  }

  const colRows = readSqliteTableRows(dbBytes, 'col');
  const noteRows = readSqliteTableRows(dbBytes, 'notes');
  const deckTitle = extractApkgDeckTitle(colRows);

  const cards: ImportedCardDraft[] = [];
  let skippedRows = 0;
  const warnings: string[] = [];

  for (const row of noteRows) {
    const tagsStr = typeof row[5] === 'string' ? row[5].trim() : '';
    const fldsStr = typeof row[6] === 'string' ? row[6] : '';
    if (!fldsStr) {
      skippedRows++;
      continue;
    }

    const fields = fldsStr.split('\x1f');
    if (fields.length < 2) {
      skippedRows++;
      continue;
    }

    const rawFront = convertFieldText(fields[0]);
    const rawBack = convertFieldText(fields[1]);
    if (!rawFront || !rawBack) {
      skippedRows++;
      continue;
    }

    const prompt = normalizePromptDelimiters(rawFront);
    const unwrapped = unwrapMathDelimiters(rawBack);
    if (!unwrapped.text) {
      skippedRows++;
      continue;
    }

    const title = buildTitle(prompt);
    const checker = classifyAnswerChecker(unwrapped.text, unwrapped.hadMathDelimiters);
    const tags = tagsStr ? tagsStr.split(/\s+/).filter(Boolean) : undefined;
    const hint = fields[2] ? convertFieldText(fields[2]) : '';
    const explanation = fields[3] ? convertFieldText(fields[3]) : '';

    cards.push({
      id: makeApkgCardId(cards.length, title, unwrapped.text),
      title,
      prompt,
      shortPrompt: title,
      latexAnswer: unwrapped.text,
      hint,
      cheatSheetNote: hint || undefined,
      explanation,
      category: categoryDefault,
      tags,
      checker,
    });
  }

  if (skippedRows > 0) {
    warnings.push(`Skipped ${skippedRows} note${skippedRows === 1 ? '' : 's'} with empty front or back fields.`);
  }

  return {
    format: 'apkg',
    detectedDelimiter: null,
    setTitle: deckTitle,
    setCategory: categoryDefault,
    cards,
    warnings,
    skippedRows,
  };
}
