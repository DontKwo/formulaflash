import type {
  ExportOptions,
  BoxItem,
  PageModel,
  DocumentModel,
  Margins,
} from './types.js';
import { getPageDimensions, getMargins, getColorPalette } from './geometry.js';
import { DEFAULT_ACCENT } from './theme.js';
import {
  buildAppendixAndToc,
  getCategoryColor,
  measureCardBox,
  sortCards,
  type CardSourceData,
  type SetSourceData,
  type SizedItem,
} from './layout-measure.js';

export type { CardSourceData, SetSourceData } from './layout-measure.js';

interface PageState {
  pageNumber: number;
  boxes: BoxItem[];
  colHeights: number[];
}

/**
 * Computes multi-column cheat-sheet pages, headers, footers, and PDF bookmarks.
 */
export function layoutDocument(setData: SetSourceData, options: ExportOptions): DocumentModel {
  const { width: pageWidth, height: pageHeight } = getPageDimensions(
    options.pageSize,
    options.orientation,
    options.customPageDimensions
  );

  const rawMargins = getMargins(options.marginPreset, options.customMargins);
  const hasHeader = Boolean(options.headerText || options.showDateInHeader);
  const hasFooter = Boolean(options.footerCustomText || options.showPageNumbers);
  const margins: Margins = {
    top: hasHeader ? Math.max(28, rawMargins.top) : rawMargins.top,
    right: rawMargins.right,
    bottom: hasFooter ? Math.max(28, rawMargins.bottom) : rawMargins.bottom,
    left: rawMargins.left,
  };

  const contentWidth = pageWidth - margins.left - margins.right;
  const contentHeight = pageHeight - margins.top - margins.bottom;

  let activeCards = setData.cards;
  if (options.selectedCardIds && options.selectedCardIds.length > 0) {
    const selectedSet = new Set(options.selectedCardIds);
    activeCards = activeCards.filter((c) => selectedSet.has(c.id));
  }
  activeCards = sortCards(activeCards, options.sortOrder);

  const { appendixItems, tocCategories } = buildAppendixAndToc(activeCards, options, setData.glossary);
  const allItemsToLayout: CardSourceData[] = options.includeGlossaryAppendix
    ? [...activeCards, ...appendixItems]
    : [...activeCards];

  const cols = Math.max(1, Math.min(6, options.columns));
  const { columnGap: colGap, rowGap } = options;
  const standardColWidth = (contentWidth - (cols - 1) * colGap) / cols;

  const docWarnings: string[] = [];
  const itemsWithCategories: SizedItem[] = [];
  let lastCategory = '';
  let cardNumberCounter = 0;

  for (const card of allItemsToLayout) {
    const cat = card.category || 'General';
    if (options.groupByCategory && cat !== lastCategory) {
      lastCategory = cat;
      itemsWithCategories.push({
        id: `cat-header-${cat}`,
        type: 'category-header',
        title: cat,
        desiredHeight: 22 * options.globalScale,
        spanAllColumns: true,
        pageBreakBefore: false,
        keepTogether: true,
      });
    }

    const override = options.cardOverrides[card.id];
    const isSpan = override?.spanAllColumns ?? false;
    const cardColW = isSpan ? contentWidth : standardColWidth;
    const measured = measureCardBox(card, cardNumberCounter, cardColW, options, override, setData.glossary);
    cardNumberCounter++;

    itemsWithCategories.push({
      id: card.id,
      type: 'card',
      card,
      override,
      measured,
      desiredHeight: measured.height,
      spanAllColumns: isSpan,
      pageBreakBefore: override?.pageBreakBefore ?? false,
      keepTogether: override?.keepTogether ?? options.keepCardsTogether,
      categoryColor: options.useCategoryColors ? getCategoryColor(cat) : DEFAULT_ACCENT,
    });
  }

  const pages: PageState[] = [];
  const createNewPage = (): PageState => {
    const newPage: PageState = {
      pageNumber: pages.length + 1,
      boxes: [],
      colHeights: new Array(cols).fill(0),
    };
    pages.push(newPage);
    return newPage;
  };

  if (itemsWithCategories.length === 0) {
    createNewPage();
  } else {
    let currentPage = createNewPage();

    for (const item of itemsWithCategories) {
      if (item.pageBreakBefore && currentPage.boxes.length > 0) {
        currentPage = createNewPage();
      }

      if (item.type === 'category-header') {
        const maxCurrentColH = Math.max(...currentPage.colHeights);
        if (maxCurrentColH + item.desiredHeight > contentHeight && currentPage.boxes.length > 0) {
          currentPage = createNewPage();
        }
        const yTop = Math.max(...currentPage.colHeights);
        const headerPalette = getColorPalette(options.colorTheme, getCategoryColor(item.title));
        const textH = 11 * options.globalScale;

        currentPage.boxes.push({
          id: item.id,
          type: 'category-header',
          rect: { x: margins.left, y: margins.top + yTop, width: contentWidth, height: item.desiredHeight },
          backgroundColor: options.colorTheme === 'color' ? `${headerPalette.accent}15` : undefined,
          borderColor: headerPalette.accent,
          borderWidth: 1,
          runs: [
            {
              type: 'text',
              text: item.title.toUpperCase(),
              x: 4,
              y: (item.desiredHeight - textH) / 2,
              width: contentWidth - 8,
              height: textH,
              fontSize: textH,
              fontFamily: options.fontFamily,
              style: 'bold',
              color: headerPalette.accent,
            },
          ],
          formulas: [],
        });

        const newH = yTop + item.desiredHeight + rowGap;
        for (let c = 0; c < cols; c++) currentPage.colHeights[c] = newH;
        continue;
      }

      const palette = getColorPalette(options.colorTheme, item.categoryColor);
      const { measured } = item;
      if (measured.warning && !docWarnings.includes(measured.warning)) {
        docWarnings.push(measured.warning);
      }
      const boxHeight = measured.height;

      if (item.spanAllColumns) {
        const maxH = Math.max(...currentPage.colHeights);
        if (maxH + boxHeight > contentHeight && currentPage.boxes.length > 0) {
          currentPage = createNewPage();
        }
        const yTop = Math.max(...currentPage.colHeights);
        currentPage.boxes.push({
          id: item.id,
          cardId: item.card.id,
          type: 'card',
          rect: { x: margins.left, y: margins.top + yTop, width: contentWidth, height: boxHeight },
          backgroundColor: options.containerStyle === 'shaded' ? palette.bgCard : undefined,
          borderColor: options.containerStyle === 'boxed' || options.containerStyle === 'ruled' ? palette.borderCard : undefined,
          borderWidth: options.containerStyle === 'plain' ? 0 : options.ruleWeight,
          borderRadius: options.containerStyle === 'boxed' ? options.borderRadius : 0,
          runs: measured.runs,
          formulas: measured.formulas,
          warning: measured.warning,
        });
        const newH = yTop + boxHeight + rowGap;
        for (let c = 0; c < cols; c++) currentPage.colHeights[c] = newH;
      } else {
        let bestCol = 0;
        let placed = false;
        if (options.fillOrder === 'across-rows') {
          let minH = Infinity;
          for (let c = 0; c < cols; c++) {
            if (currentPage.colHeights[c] < minH) {
              minH = currentPage.colHeights[c];
              bestCol = c;
            }
          }
        } else {
          for (let c = 0; c < cols; c++) {
            if (currentPage.colHeights[c] + boxHeight <= contentHeight) {
              bestCol = c;
              placed = true;
              break;
            }
          }
        }

        if (!placed && currentPage.colHeights[bestCol] + boxHeight > contentHeight && currentPage.boxes.length > 0) {
          currentPage = createNewPage();
          bestCol = 0;
        }

        const colX = margins.left + bestCol * (standardColWidth + colGap);
        const colY = margins.top + currentPage.colHeights[bestCol];
        currentPage.boxes.push({
          id: item.id,
          cardId: item.card.id,
          type: 'card',
          rect: { x: colX, y: colY, width: standardColWidth, height: boxHeight },
          backgroundColor: options.containerStyle === 'shaded' ? palette.bgCard : undefined,
          borderColor: options.containerStyle === 'boxed' || options.containerStyle === 'ruled' ? palette.borderCard : undefined,
          borderWidth: options.containerStyle === 'plain' ? 0 : options.ruleWeight,
          borderRadius: options.containerStyle === 'boxed' ? options.borderRadius : 0,
          runs: measured.runs,
          formulas: measured.formulas,
          warning: measured.warning,
        });
        currentPage.colHeights[bestCol] += boxHeight + rowGap;
      }
    }
  }

  const totalPages = pages.length;
  const formattedPages: PageModel[] = pages.map((p) => ({
    pageNumber: p.pageNumber,
    totalPages,
    width: pageWidth,
    height: pageHeight,
    margins,
    boxes: p.boxes,
    headerFooter: {
      headerLeft: options.headerText.replace('{setName}', setData.name || 'Formula Flash'),
      headerRight: options.showDateInHeader ? new Date().toLocaleDateString() : '',
      footerLeft: options.footerCustomText,
      footerRight: options.showPageNumbers ? `Page ${p.pageNumber} of ${totalPages}` : undefined,
      lineY: margins.top - 10,
    },
  }));

  const bookmarks: Array<{ title: string; pageNumber: number; level: number }> = [];
  if (options.generatePdfBookmarks) {
    bookmarks.push({ title: setData.name || 'Cheat Sheet', pageNumber: 1, level: 1 });
    if (options.groupByCategory) {
      for (const cat of tocCategories) {
        const targetPage = formattedPages.find((p) =>
          p.boxes.some((b) => b.type === 'category-header' && b.runs.some((r) => r.text === cat.toUpperCase()))
        );
        bookmarks.push({ title: cat, pageNumber: targetPage ? targetPage.pageNumber : 1, level: 2 });
      }
    }
    if (options.includeGlossaryAppendix) {
      const targetPage = formattedPages.find((p) =>
        p.boxes.some((b) => b.type === 'category-header' && b.runs.some((r) => r.text.includes('APPENDIX')))
      );
      if (targetPage) {
        bookmarks.push({ title: 'Appendix: Glossary', pageNumber: targetPage.pageNumber, level: 1 });
      }
    }
  }

  return {
    id: `doc-${Date.now()}`,
    title: `${setData.name} - Cheat Sheet`,
    author: 'Formula Flash',
    subject: setData.category || 'Study Material',
    keywords: ['flashcards', 'formulas', 'cheat sheet', setData.name],
    options,
    pages: formattedPages,
    bookmarks,
    warnings: docWarnings,
  };
}

/**
 * Fit-to-N-Pages auto-scaling mode via binary search over globalScale.
 */
export function layoutWithAutoFit(setData: SetSourceData, options: ExportOptions): DocumentModel {
  if (!options.fitToPageCount || options.fitToPageCount <= 0 || setData.cards.length === 0) {
    return layoutDocument(setData, options);
  }

  const targetPages = options.fitToPageCount;
  let lowScale = 0.4;
  let highScale = 2.0;
  let bestDoc = layoutDocument(setData, { ...options, globalScale: lowScale });
  if (bestDoc.pages.length > targetPages) {
    bestDoc.warnings.push(`Could not fit all cards onto ${targetPages} pages even at minimum font size.`);
    return bestDoc;
  }

  for (let iter = 0; iter < 8; iter++) {
    const midScale = (lowScale + highScale) / 2;
    const testDoc = layoutDocument(setData, { ...options, globalScale: midScale });
    if (testDoc.pages.length <= targetPages) {
      bestDoc = testDoc;
      lowScale = midScale;
    } else {
      highScale = midScale;
    }
  }
  return bestDoc;
}
