export interface AnkiHeaderInfo {
  dataStartLine: number;
  separatorOverride?: string;
  columns?: string[];
  tagsColIndex?: number;
  deckName?: string;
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

export function parseAnkiHeaders(lines: string[]): AnkiHeaderInfo {
  let idx = 0;
  let separatorOverride: string | undefined;
  let columns: string[] | undefined;
  let tagsColIndex: number | undefined;
  let deckName: string | undefined;

  while (idx < lines.length) {
    const line = lines[idx].trim();
    if (!line.startsWith('#')) break;

    const sepMatch = line.match(/^#separator\s*:\s*(.+)$/i);
    if (sepMatch) separatorOverride = parseSeparatorToken(sepMatch[1]);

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
    if (deckMatch) deckName = deckMatch[1].trim();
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
      if (row.some((cell: string): boolean => cell.trim().length > 0)) rows.push(row);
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
    if (row.some((cell: string): boolean => cell.trim().length > 0)) rows.push(row);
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
    const validCounts = rows.map((r: string[]): number => r.length).filter((len: number): boolean => len >= 2);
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
