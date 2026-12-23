import React, { useEffect, useMemo, useState } from 'react';
import { calcPercent } from '../data/percent.ts';
import type { FlashcardSet } from '../data/storage.ts';
import type { FlashcardItem } from '../data/sample-deck.ts';
import {
  getCardMasteryBucket,
  type CardLearnRecord,
  type MasteryStats,
} from '../data/progress-storage.ts';
import { FlashcardViewer } from './FlashcardViewer.tsx';
import {
  ChevronLeftIcon,
  ChevronRightIcon,
  ExpandIcon,
  FlashcardsIcon,
  LearnIcon,
  ProgressIcon,
  WriteIcon,
} from './Icons.tsx';
import { SetDetailHeader } from './sets/SetDetailHeader.tsx';
import { SetCardsTable, type BucketFilter } from './sets/SetCardsTable.tsx';

export interface SetPageViewProps {
  activeSet: FlashcardSet;
  stats: MasteryStats;
  progressMap: Record<string, CardLearnRecord>;
  starredIds: readonly string[];
  canDeleteSet: boolean;
  onBack: () => void;
  onStartFlashcards: () => void;
  onStartLearn: () => void;
  onStartWrite: () => void;
  onOpenProgress: () => void;
  onAddCard: () => void;
  onEditCard: (card: FlashcardItem) => void;
  onDeleteCard: (cardId: string) => void;
  onToggleStarCard: (cardId: string) => void;
  onOpenGlossary: () => void;
  onOpenExportPdf: () => void;
  onOpenImport: () => void;
  onUpdateMeta: (name: string, category: string) => void;
  onDeleteSet: () => void;
}

const CARDS_PER_PAGE = 50;

// Render Set Overview page: 4-tile mode grid, embedded flip card preview, bucket filters, and 2-col terms table.
export const SetPageView: React.FC<SetPageViewProps> = ({
  activeSet,
  stats,
  progressMap,
  starredIds,
  canDeleteSet,
  onBack,
  onStartFlashcards,
  onStartLearn,
  onStartWrite,
  onOpenProgress,
  onAddCard,
  onEditCard,
  onDeleteCard,
  onToggleStarCard,
  onOpenGlossary,
  onOpenExportPdf,
  onOpenImport,
  onUpdateMeta,
  onDeleteSet,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [bucketFilter, setBucketFilter] = useState<BucketFilter>('all');
  const [page, setPage] = useState(0);
  const [previewIdx, setPreviewIdx] = useState(0);
  const [previewFlipped, setPreviewFlipped] = useState(false);

  const [isEditingMeta, setIsEditingMeta] = useState(false);
  const [metaName, setMetaName] = useState(activeSet.name);
  const [metaCategory, setMetaCategory] = useState(activeSet.category);
  const [confirmDeleteSet, setConfirmDeleteSet] = useState(false);
  const [confirmDeleteCardId, setConfirmDeleteCardId] = useState<string | null>(null);

  const handleConfirmDeleteSet = (): void => {
    if (!confirmDeleteSet) return;
    setConfirmDeleteSet(false);
    onDeleteSet();
  };

  useEffect((): void => {
    setSearchQuery('');
    setCategoryFilter('all');
    setBucketFilter('all');
    setPage(0);
    setPreviewIdx(0);
    setPreviewFlipped(false);
    setIsEditingMeta(false);
    setMetaName(activeSet.name);
    setMetaCategory(activeSet.category);
    setConfirmDeleteSet(false);
    setConfirmDeleteCardId(null);
  }, [activeSet.id, activeSet.name, activeSet.category]);

  const categories = useMemo((): string[] => {
    const seen = new Set<string>();
    for (const card of activeSet.cards) {
      if (card.category) seen.add(card.category);
    }
    return Array.from(seen);
  }, [activeSet.cards]);

  const starredSet = useMemo((): Set<string> => new Set(starredIds), [starredIds]);

  const bucketCounts = useMemo(() => {
    let newCount = 0;
    let learningCount = 0;
    let almostCount = 0;
    let masteredCount = 0;
    let starredCount = 0;
    for (const card of activeSet.cards) {
      const bucket = getCardMasteryBucket(progressMap[card.id]);
      if (bucket === 'mastered') masteredCount++;
      else if (bucket === 'almost') almostCount++;
      else if (bucket === 'learning') learningCount++;
      else newCount++;
      if (starredSet.has(card.id)) starredCount++;
    }
    return { newCount, learningCount, almostCount, masteredCount, starredCount };
  }, [activeSet.cards, progressMap, starredSet]);

  const filteredCards = useMemo((): FlashcardItem[] => {
    const q = searchQuery.trim().toLowerCase();
    return activeSet.cards.filter((card): boolean => {
      if (categoryFilter !== 'all' && card.category !== categoryFilter) return false;
      if (bucketFilter === 'starred') {
        if (!starredSet.has(card.id)) return false;
      } else if (bucketFilter !== 'all') {
        if (getCardMasteryBucket(progressMap[card.id]) !== bucketFilter) return false;
      }
      if (!q) return true;
      return (
        card.title.toLowerCase().includes(q) ||
        card.prompt.toLowerCase().includes(q) ||
        card.latexAnswer.toLowerCase().includes(q) ||
        card.category.toLowerCase().includes(q)
      );
    });
  }, [activeSet.cards, categoryFilter, bucketFilter, searchQuery, starredSet, progressMap]);

  const totalCards = activeSet.cards.length;
  const totalPages = Math.max(1, Math.ceil(filteredCards.length / CARDS_PER_PAGE));
  const safePage = Math.min(page, totalPages - 1);
  const visibleCards = useMemo((): FlashcardItem[] => {
    const start = safePage * CARDS_PER_PAGE;
    return filteredCards.slice(start, start + CARDS_PER_PAGE);
  }, [filteredCards, safePage]);

  const safePreviewIdx = totalCards > 0 ? previewIdx % totalCards : 0;
  const previewCard = totalCards > 0 ? activeSet.cards[safePreviewIdx] : undefined;
  const glossaryCount = Object.keys(activeSet.glossary || {}).length;
  const pctMastered = calcPercent(stats.mastered + stats.proficient, totalCards);

  const handleSaveMeta = (): void => {
    if (!metaName.trim()) return;
    onUpdateMeta(metaName.trim(), metaCategory.trim() || 'General');
    setIsEditingMeta(false);
  };

  return (
    <section className="set-detail-page" aria-label={`Study set ${activeSet.name}`}>
      <SetDetailHeader
        setName={activeSet.name}
        setCategory={activeSet.category}
        totalCards={totalCards}
        pctMastered={pctMastered}
        glossaryCount={glossaryCount}
        canDeleteSet={canDeleteSet}
        isEditingMeta={isEditingMeta}
        metaName={metaName}
        metaCategory={metaCategory}
        confirmDeleteSet={confirmDeleteSet}
        setIsEditingMeta={setIsEditingMeta}
        setMetaName={setMetaName}
        setMetaCategory={setMetaCategory}
        setConfirmDeleteSet={setConfirmDeleteSet}
        onStartEditMeta={(): void => {
          setMetaName(activeSet.name);
          setMetaCategory(activeSet.category);
          setIsEditingMeta(true);
        }}
        onSaveMeta={handleSaveMeta}
        onConfirmDeleteSet={handleConfirmDeleteSet}
        onBack={onBack}
        onAddCard={onAddCard}
        onOpenGlossary={onOpenGlossary}
        onOpenExportPdf={onOpenExportPdf}
        onOpenImport={onOpenImport}
      />

      <div className="set-mode-grid" role="group" aria-label="Study Modes">
        <button type="button" data-testid="set.detail_flashcards_btn" className="set-mode-tile" onClick={onStartFlashcards}>
          <span className="set-mode-icon blue"><FlashcardsIcon size={20} /></span>
          <span className="set-mode-copy">
            <span className="set-mode-label">Flashcards</span>
            <span className="set-mode-sub">Flip &amp; sort terms</span>
          </span>
        </button>
        <button type="button" data-testid="set.detail_learn_btn" className="set-mode-tile" onClick={onStartLearn}>
          <span className="set-mode-icon teal"><LearnIcon size={20} /></span>
          <span className="set-mode-copy">
            <span className="set-mode-label">Learn</span>
            <span className="set-mode-sub">Adaptive recall rounds</span>
          </span>
        </button>
        <button type="button" data-testid="set.detail_write_btn" className="set-mode-tile" onClick={onStartWrite}>
          <span className="set-mode-icon purple"><WriteIcon size={20} /></span>
          <span className="set-mode-copy">
            <span className="set-mode-label">Write Recall</span>
            <span className="set-mode-sub">Type full equations</span>
          </span>
        </button>
        <button type="button" data-testid="set.detail_progress_btn" className="set-mode-tile" onClick={onOpenProgress}>
          <span className="set-mode-icon green"><ProgressIcon size={20} /></span>
          <span className="set-mode-copy">
            <span className="set-mode-label">Progress</span>
            <span className="set-mode-sub">Mastery breakdown</span>
          </span>
        </button>
      </div>

      {previewCard && (
        <div className="set-preview-section" aria-label="Embedded flashcard preview">
          <FlashcardViewer
            card={previewCard}
            isFlipped={previewFlipped}
            onFlip={(): void => setPreviewFlipped((prev): boolean => !prev)}
            compact={true}
            isStarred={starredSet.has(previewCard.id)}
            onToggleStar={(): void => onToggleStarCard(previewCard.id)}
          />

          <div className="set-preview-controls">
            <button
              type="button"
              data-testid="set.preview_flip_btn"
              className="btn-secondary"
              style={{ padding: '0 var(--sz-14)', fontSize: 'var(--sz-13)' }}
              onClick={(): void => setPreviewFlipped((prev): boolean => !prev)}
            >
              {previewFlipped ? 'Show Prompt' : 'Flip Card'}
            </button>

            <div className="set-preview-center-nav">
              <button
                type="button"
                data-testid="set.preview_prev_btn"
                className="circle-nav-btn"
                aria-label="Previous preview card"
                onClick={(): void => {
                  setPreviewFlipped(false);
                  setPreviewIdx((prev): number => (prev - 1 + totalCards) % totalCards);
                }}
              >
                <ChevronLeftIcon size={18} />
              </button>
              <span className="set-preview-counter">{safePreviewIdx + 1} / {totalCards}</span>
              <button
                type="button"
                data-testid="set.preview_next_btn"
                className="circle-nav-btn"
                aria-label="Next preview card"
                onClick={(): void => {
                  setPreviewFlipped(false);
                  setPreviewIdx((prev): number => (prev + 1) % totalCards);
                }}
              >
                <ChevronRightIcon size={18} />
              </button>
            </div>

            <button
              type="button"
              data-testid="set.preview_expand_btn"
              className="circle-nav-btn"
              aria-label="Open full screen Flashcards"
              title="Open full screen Flashcards"
              onClick={onStartFlashcards}
            >
              <ExpandIcon size={17} />
            </button>
          </div>
        </div>
      )}

      <SetCardsTable
        totalCards={totalCards}
        filteredCount={filteredCards.length}
        visibleCards={visibleCards}
        categories={categories}
        searchQuery={searchQuery}
        categoryFilter={categoryFilter}
        bucketFilter={bucketFilter}
        bucketCounts={bucketCounts}
        safePage={safePage}
        totalPages={totalPages}
        progressMap={progressMap}
        starredSet={starredSet}
        confirmDeleteCardId={confirmDeleteCardId}
        onSearchChange={(q): void => {
          setSearchQuery(q);
          setPage(0);
        }}
        onCategoryChange={(cat): void => {
          setCategoryFilter(cat);
          setPage(0);
        }}
        onBucketChange={(bucket): void => {
          setBucketFilter(bucket);
          setPage(0);
        }}
        onPageChange={setPage}
        onAddCard={onAddCard}
        onToggleStarCard={onToggleStarCard}
        onEditCard={onEditCard}
        onRequestDeleteCard={setConfirmDeleteCardId}
        onDeleteCard={onDeleteCard}
      />
    </section>
  );
};
