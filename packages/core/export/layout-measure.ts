import type {
  ExportOptions,
  TextRun,
  FormulaBlock,
  CardOverride,
} from './types.js';
import {
  wrapText,
  measureTextWidth,
  getColorPalette,
  formatLatexForPdfText,
} from './geometry.js';
import { resolveCardTerm, type TermDefinition } from '../model/index.js';
import { detectFormulaTerms } from '../math/terms.js';
import { CATEGORY_ACCENT_COLORS } from './theme.js';

export interface CardSourceData {
  id: string;
  category: string;
  title: string;
  prompt?: string;
  shortPrompt?: string;
  latexAnswer: string;
  hint?: string;
  cheatSheetNote?: string;
  explanation?: string;
  terms?: TermDefinition[];
  checker?: string;
  order?: number;
  difficulty?: number;
  mastery?: number;
}

export interface SetSourceData {
  id: string;
  name: string;
  category?: string;
  cards: CardSourceData[];
  glossary?: Record<string, TermDefinition>;
}

export interface MeasuredCardLayout {
  height: number;
  runs: TextRun[];
  formulas: FormulaBlock[];
  warning?: string;
}

export interface SizedCardBox {
  id: string;
  type: 'card';
  card: CardSourceData;
  override?: CardOverride;
  measured: MeasuredCardLayout;
  desiredHeight: number;
  spanAllColumns: boolean;
  pageBreakBefore: boolean;
  keepTogether: boolean;
  categoryColor: string;
}

export interface SizedCategoryBox {
  id: string;
  type: 'category-header';
  title: string;
  desiredHeight: number;
  spanAllColumns: boolean;
  pageBreakBefore: boolean;
  keepTogether: boolean;
}

export type SizedItem = SizedCardBox | SizedCategoryBox;

/**
 * Picks a deterministic palette accent color for a deck category header.
 */
export function getCategoryColor(category: string): string {
  let hash = 0;
  for (let i = 0; i < category.length; i++) {
    hash = (hash << 5) - hash + category.charCodeAt(i);
    hash |= 0;
  }
  return CATEGORY_ACCENT_COLORS[Math.abs(hash) % CATEGORY_ACCENT_COLORS.length];
}

/**
 * Estimates formula bounding height in points based on LaTeX structure and box width.
 */
export function estimateFormulaHeight(latex: string, fontSize: number, maxWidth: number): number {
  if (!latex) return 0;
  const lineBreaks = (latex.match(/\\\\/g) || []).length;
  let rowMult = 1.85;
  if (latex.includes('\\frac') || latex.includes('\\dfrac') || latex.includes('\\tfrac')) {
    rowMult += 0.9;
  }
  if (latex.includes('\\sum') || latex.includes('\\int') || latex.includes('\\prod') || latex.includes('\\oint')) {
    rowMult += 0.75;
  }
  if (latex.includes('\\begin{')) {
    rowMult += 0.6 + lineBreaks * 1.15;
  }
  if (latex.includes('\\sqrt')) {
    rowMult += 0.35;
  }
  const approxCleanLen = formatLatexForPdfText(latex).length;
  const approxNaturalW = approxCleanLen * fontSize * 0.55;
  const wrappedLines = maxWidth > 0 ? Math.max(1, Math.ceil(approxNaturalW / maxWidth)) : 1;
  return Math.max(fontSize * rowMult, wrappedLines * fontSize * 1.35, 22);
}

/**
 * Resolves term definitions for a card using card overrides or formula token fallback.
 */
export function resolveCardTermsForExport(
  card: CardSourceData,
  formulaText: string,
  setGlossary?: Record<string, TermDefinition>
): TermDefinition[] {
  if (card.terms && card.terms.length > 0) {
    if (!setGlossary) return card.terms;
    return card.terms.map((t) => resolveCardTerm(t.symbol, [t], setGlossary) || t);
  }
  if (!setGlossary || !formulaText) return [];
  const detected = detectFormulaTerms(formulaText);
  const resolved: TermDefinition[] = [];
  for (const sym of detected) {
    const found = resolveCardTerm(sym, undefined, setGlossary);
    if (found && (found.name || found.shortName || found.definition || found.shortDefinition)) {
      resolved.push(found);
    }
  }
  return resolved;
}

function appendWrappedRuns(
  runs: TextRun[],
  text: string,
  x: number,
  startY: number,
  maxWidth: number,
  fontSize: number,
  lineSpacing: number,
  fontFamily: ExportOptions['fontFamily'],
  style: TextRun['style'],
  color: string
): number {
  let y = startY;
  const lineH = fontSize * lineSpacing;
  for (const line of wrapText(text, maxWidth, fontSize, fontFamily, style === 'bold')) {
    runs.push({
      type: 'text',
      text: line,
      x,
      y,
      width: measureTextWidth(line, fontSize, fontFamily, style === 'bold'),
      height: lineH,
      fontSize,
      fontFamily,
      style,
      color,
    });
    y += lineH;
  }
  return y;
}

/**
 * Computes layout runs, formulas, and height for a single card box.
 */
export function measureCardBox(
  card: CardSourceData,
  index: number,
  colWidth: number,
  options: ExportOptions,
  override?: CardOverride,
  setGlossary?: Record<string, TermDefinition>
): MeasuredCardLayout {
  const scale = options.globalScale * (override?.fontSizeOverride ? override.fontSizeOverride / 10 : 1);
  const titleFont = options.titleFontSize * scale;
  const bodyFont = options.bodyFontSize * scale;
  const formulaFont = options.formulaFontSize * scale * options.formulaScale;
  const hintFont = options.hintFontSize * scale;
  const termsFont = options.termsFontSize * scale;
  const { fontFamily, lineSpacing } = options;
  const isCompactMode = options.cardLayoutMode === 'answer-key' || options.onlyShowFormulas;
  const padding = options.containerStyle === 'plain' ? 4 : isCompactMode ? 6 : 7;
  const innerWidth = Math.max(16, colWidth - padding * 2);

  const palette = getColorPalette(
    options.colorTheme,
    options.useCategoryColors ? getCategoryColor(card.category || 'General') : undefined
  );

  const isFormulaOnly = options.onlyShowFormulas || options.cardLayoutMode === 'formula-only';
  const isAnswerKey = !options.onlyShowFormulas && options.cardLayoutMode === 'answer-key';
  const useShort = override?.useCheatSheetVersion ?? options.useCheatSheetVersion;

  const showTitle = override?.showCardTitle ?? (options.onlyShowFormulas ? false : options.showCardTitle);
  const showPrompt = override?.showPrompt ?? (!isFormulaOnly && !isAnswerKey && options.showPrompt);
  const showFormula = override?.showFormula ?? options.showFormula;
  const showHint =
    override?.showHint ??
    (override?.hideHint !== undefined ? !override.hideHint : (!isFormulaOnly && !isAnswerKey && options.showHint));

  const showTermNames = override?.showTermNames ?? options.showTermNames;
  const showTermDefs = override?.showTermDefinitions ?? options.showTermDefinitions;
  const showUnits = override?.showUnits ?? options.showUnits;
  const showTerms =
    override?.showTerms ?? (options.showTerms && options.termsMode !== 'none' && (showTermNames || showTermDefs || showUnits));
  const showCheatNote = override?.showCheatSheetNote ?? (!isFormulaOnly && options.showCheatSheetNotes);

  const runs: TextRun[] = [];
  const formulas: FormulaBlock[] = [];
  let currentY = padding;

  const rawTitle = override?.customTitle !== undefined ? override.customTitle : card.title;
  const cleanTitle = formatLatexForPdfText(rawTitle);
  const numberText = options.showCardNumber ? `#${index + 1} ` : '';
  const answerKeyCatTag = isAnswerKey && card.category ? ` [${card.category}]` : '';
  const fullTitle = `${numberText}${cleanTitle}${answerKeyCatTag}`.trim();

  if (showTitle && fullTitle) {
    currentY = appendWrappedRuns(runs, fullTitle, padding, currentY, innerWidth, titleFont, lineSpacing, fontFamily, 'bold', palette.textPrimary);
    currentY += 1.5;
  }

  if (options.showCategoryLabel && !isAnswerKey && !isFormulaOnly && card.category) {
    currentY = appendWrappedRuns(runs, card.category.toUpperCase(), padding, currentY, innerWidth, hintFont, lineSpacing, fontFamily, 'bold', palette.accent);
    currentY += 2;
  }

  const rawPrompt =
    override?.replacementPrompt !== undefined
      ? override.replacementPrompt
      : useShort && card.shortPrompt
      ? card.shortPrompt
      : card.prompt;

  if (showPrompt && rawPrompt) {
    const cleanPrompt = formatLatexForPdfText(rawPrompt);
    if (cleanPrompt) {
      currentY = appendWrappedRuns(runs, cleanPrompt, padding, currentY, innerWidth, bodyFont, lineSpacing, fontFamily, 'regular', palette.textSecondary);
      currentY += 2.5;
    }
  }

  const formulaText = override?.replacementFormula !== undefined ? override.replacementFormula : card.latexAnswer;
  if (showFormula && formulaText) {
    if (card.checker === 'text' && override?.replacementFormula === undefined) {
      const cleanAns = formatLatexForPdfText(formulaText) || formulaText;
      currentY = appendWrappedRuns(runs, cleanAns, padding, currentY, innerWidth, bodyFont, lineSpacing, fontFamily, 'bold', palette.textPrimary);
      currentY += 3;
    } else {
      const formulaH = estimateFormulaHeight(formulaText, formulaFont, innerWidth);
      formulas.push({
        type: 'formula',
        latex: formulaText,
        x: padding,
        y: currentY,
        width: innerWidth,
        height: formulaH,
        fontSize: formulaFont,
        altText: formulaText,
      });
      currentY += formulaH + 4;
    }
  }

  const rawCheatNote =
    override?.cheatSheetNote !== undefined
      ? override.cheatSheetNote
      : useShort
      ? card.cheatSheetNote
      : card.explanation || card.cheatSheetNote;

  if (showCheatNote && rawCheatNote) {
    const cleanNote = formatLatexForPdfText(rawCheatNote);
    if (cleanNote) {
      const prefix = isAnswerKey ? 'Key: ' : '';
      currentY = appendWrappedRuns(runs, `${prefix}${cleanNote}`, padding, currentY, innerWidth, hintFont, lineSpacing, fontFamily, 'italic', palette.textSecondary);
      currentY += 2;
    }
  }

  if (showHint && card.hint) {
    const cleanHint = formatLatexForPdfText(card.hint);
    if (cleanHint) {
      currentY = appendWrappedRuns(runs, `Hint: ${cleanHint}`, padding, currentY, innerWidth, hintFont, lineSpacing, fontFamily, 'italic', palette.textMuted);
      currentY += 2;
    }
  }

  if (showTerms && options.termsMode !== 'none') {
    let termsToRender = resolveCardTermsForExport(card, formulaText, setGlossary);
    if (options.termsFilter === 'only-with-units') {
      termsToRender = termsToRender.filter((t) => !!t.units && t.units !== 'variable');
    } else if (options.termsFilter === 'exclude-undefined') {
      termsToRender = termsToRender.filter((t) => !!t.definition || !!t.shortDefinition || !!t.name || !!t.shortName);
    }

    const formatTermText = (t: TermDefinition): string => {
      const sym = formatLatexForPdfText(t.symbol);
      const namePart = showTermNames ? formatLatexForPdfText((useShort ? t.shortName : undefined) || t.name || '') : '';
      const defPart = showTermDefs ? formatLatexForPdfText((useShort ? t.shortDefinition : undefined) || t.definition || '') : '';
      const unitPart = showUnits && t.units && t.units !== 'variable' ? ` [${formatLatexForPdfText(t.units)}]` : '';
      const desc =
        namePart && defPart && namePart.toLowerCase() !== defPart.toLowerCase()
          ? `${namePart} - ${defPart}`
          : namePart || defPart;
      return desc ? `${sym}: ${desc}${unitPart}` : `${sym}${unitPart}`;
    };

    if (termsToRender.length > 0) {
      if (options.termsMode === 'compact-inline') {
        currentY = appendWrappedRuns(runs, termsToRender.map(formatTermText).join(' | '), padding, currentY, innerWidth, termsFont, lineSpacing, fontFamily, 'regular', palette.textMuted);
      } else if (options.termsMode === 'table') {
        for (const t of termsToRender) {
          currentY = appendWrappedRuns(runs, formatTermText(t), padding, currentY, innerWidth, termsFont, lineSpacing, fontFamily, 'regular', palette.textSecondary);
        }
      } else if (options.termsMode === 'footnote') {
        for (let i = 0; i < termsToRender.length; i++) {
          currentY = appendWrappedRuns(runs, `[${i + 1}] ${formatTermText(termsToRender[i])}`, padding, currentY, innerWidth, termsFont * 0.92, lineSpacing, fontFamily, 'regular', palette.textMuted);
        }
      }
      currentY += 2;
    }
  }

  if (options.showNotes && override?.note) {
    currentY = appendWrappedRuns(runs, `Note: ${formatLatexForPdfText(override.note)}`, padding, currentY, innerWidth, hintFont, lineSpacing, fontFamily, 'italic', palette.textSecondary);
    currentY += 2;
  }

  const finalHeight = Math.max(currentY + padding + 2, 24);
  const cardWarning =
    titleFont < 6 || bodyFont < 6 || formulaFont < 6
      ? 'Effective font size is below 6 pt. Text may be hard to read when printed.'
      : undefined;

  return { height: finalHeight, runs, formulas, warning: cardWarning };
}

export function sortCards(cards: CardSourceData[], sortOrder: ExportOptions['sortOrder']): CardSourceData[] {
  const result = [...cards];
  switch (sortOrder) {
    case 'alphabetical':
      return result.sort((a, b) => a.title.localeCompare(b.title));
    case 'category':
      return result.sort((a, b) => (a.category || '').localeCompare(b.category || '') || a.title.localeCompare(b.title));
    case 'difficulty':
      return result.sort((a, b) => (b.difficulty || 0) - (a.difficulty || 0));
    case 'mastery':
      return result.sort((a, b) => (a.mastery || 0) - (b.mastery || 0));
    case 'shuffled':
      return result.sort((a, b) => {
        const hashA = a.id.split('').reduce((acc, c) => acc + c.charCodeAt(0), 0);
        const hashB = b.id.split('').reduce((acc, c) => acc + c.charCodeAt(0), 0);
        return (hashA % 31) - (hashB % 31);
      });
    case 'original':
    default:
      return result.sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
  }
}

export function buildAppendixAndToc(
  cards: CardSourceData[],
  options: ExportOptions,
  setGlossary?: Record<string, TermDefinition>
): { appendixItems: CardSourceData[]; tocCategories: string[] } {
  const tocCategories: string[] = [];
  const seenCats = new Set<string>();
  for (const c of cards) {
    const cat = c.category || 'General';
    if (!seenCats.has(cat)) {
      seenCats.add(cat);
      tocCategories.push(cat);
    }
  }

  if (!options.includeGlossaryAppendix) {
    return { appendixItems: [], tocCategories };
  }

  const termMap = new Map<string, TermDefinition>();
  if (setGlossary) {
    for (const [key, term] of Object.entries(setGlossary)) {
      termMap.set(key, term);
    }
  }
  for (const c of cards) {
    if (!c.terms) continue;
    for (const t of c.terms) {
      if (!termMap.has(t.symbol) || (!termMap.get(t.symbol)?.definition && t.definition)) {
        termMap.set(t.symbol, t);
      }
    }
  }

  const sortedTerms = Array.from(termMap.values()).sort((a, b) => a.symbol.localeCompare(b.symbol));
  const appendixItems: CardSourceData[] = sortedTerms.map((t, idx) => ({
    id: `glossary-term-${idx}`,
    category: 'Appendix: Glossary',
    title: formatLatexForPdfText(t.name || t.symbol),
    prompt: t.shortDefinition || t.definition || 'Symbol definition',
    shortPrompt: t.shortName || t.name || 'Symbol',
    latexAnswer: t.symbol,
    cheatSheetNote: t.definition ? `${t.definition}${t.units ? ` [${t.units}]` : ''}` : undefined,
    explanation: t.definition ? `${t.definition}${t.units ? ` (Units: ${t.units})` : ''}` : undefined,
  }));

  return { appendixItems, tocCategories };
}
