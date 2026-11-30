import React, { useEffect, useMemo, useState } from 'react';
import type { FlashcardSet } from '../data/storage.ts';
import type { FlashcardItem } from '../data/sample-deck.ts';
import {
  getCardMasteryBucket,
  type CardLearnRecord,
  type MasteryBucket,
  type MasteryStats,
} from '../data/progress-storage.ts';
import { FlashcardViewer } from './FlashcardViewer.tsx';
import { MathDisplay, MathText } from './MathDisplay.tsx';
import {
  ArrowLeftIcon,
  BookOpenIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  EditIcon,
  ExpandIcon,
  FilePdfIcon,
  FlashcardsIcon,
  LearnIcon,
  MasteryRingIcon,
  PlusIcon,
  ProgressIcon,
  StarIcon,
  TrashIcon,
  UploadIcon,
  WriteIcon,
} from './Icons.tsx';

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

type BucketFilter = 'all' | MasteryBucket | 'starred';

const CARDS_PER_PAGE = 50;

function calcPercent(part: number, total: number): number {
  return total > 0 ? Math.round((part / total) * 100) : 0;
}

// Render Quizlet/Knowt Set Overview page: 4-tile mode grid, embedded flip card preview, Knowt bucket filters, and 2-col terms table.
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
      if (categoryFilter !== 'all' && card.category !== categoryFilter) {
        return false;
      }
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
      <header className="set-detail-header">
        <div>
          <button
            type="button"
            data-testid="set-detail-back-btn"
            className="set-back-link"
            onClick={onBack}
          >
            <ArrowLeftIcon size={15} />
            <span>Back to Library</span>
          </button>
        </div>

        {!isEditingMeta ? (
          <div className="set-title-row">
            <div>
              <h1 className="set-detail-title">{activeSet.name}</h1>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginTop: '8px' }}>
                <span className="deck-tag">{activeSet.category}</span>
                <span className="home-stat-pill">{totalCards} terms</span>
                <span className="home-stat-pill">{pctMastered}% ready</span>
              </div>
            </div>

            <div className="set-utility-bar">
              <button
                type="button"
                data-testid="set-detail-edit-meta-btn"
                className="set-tool-pill"
                onClick={(): void => {
                  setMetaName(activeSet.name);
                  setMetaCategory(activeSet.category);
                  setIsEditingMeta(true);
                }}
              >
                <EditIcon size={15} />
                <span>Edit Info</span>
              </button>
              <button
                type="button"
                data-testid="set-detail-add-card-btn"
                className="set-tool-pill"
                onClick={onAddCard}
              >
                <PlusIcon size={15} />
                <span>Add Card</span>
              </button>
              <button
                type="button"
                data-testid="set-detail-glossary-btn"
                className="set-tool-pill"
                onClick={onOpenGlossary}
              >
                <BookOpenIcon size={15} />
                <span>Glossary ({glossaryCount})</span>
              </button>
              <button
                type="button"
                data-testid="set-detail-export-pdf-btn"
                className="set-tool-pill"
                onClick={onOpenExportPdf}
              >
                <FilePdfIcon size={15} />
                <span>Export PDF</span>
              </button>
              <button
                type="button"
                data-testid="set-detail-import-btn"
                className="set-tool-pill"
                onClick={onOpenImport}
              >
                <UploadIcon size={15} />
                <span>Import</span>
              </button>
              {canDeleteSet && (
                <button
                  type="button"
                  data-testid="set-detail-delete-btn"
                  className="set-tool-pill danger"
                  onClick={(): void => setConfirmDeleteSet(true)}
                >
                  <TrashIcon size={15} />
                  <span>Delete</span>
                </button>
              )}
            </div>
          </div>
        ) : (
          <div className="set-meta-edit-box" role="region" aria-label="Edit Set Metadata">
            <div className="home-create-fields">
              <div className="input-group">
                <label htmlFor="set-detail-meta-name">Set Title *</label>
                <input
                  id="set-detail-meta-name"
                  data-testid="set-detail-meta-name-input"
                  type="text"
                  value={metaName}
                  onChange={(e): void => setMetaName(e.target.value)}
                  placeholder="Enter set title"
                  autoFocus
                />
              </div>
              <div className="input-group">
                <label htmlFor="set-detail-meta-cat">Subject / Category</label>
                <input
                  id="set-detail-meta-cat"
                  data-testid="set-detail-meta-category-input"
                  type="text"
                  value={metaCategory}
                  onChange={(e): void => setMetaCategory(e.target.value)}
                  placeholder="e.g. Fluid Dynamics"
                />
              </div>
            </div>
            <div className="home-create-actions">
              <button
                type="button"
                data-testid="set-detail-meta-cancel-btn"
                className="btn-secondary"
                onClick={(): void => setIsEditingMeta(false)}
              >
                Cancel
              </button>
              <button
                type="button"
                data-testid="set-detail-meta-save-btn"
                className="btn-primary"
                disabled={!metaName.trim()}
                onClick={handleSaveMeta}
              >
                Save Changes
              </button>
            </div>
          </div>
        )}

        {confirmDeleteSet && canDeleteSet && (
          <div className="set-delete-confirm" role="alertdialog" aria-label="Confirm set deletion">
            <span className="set-delete-confirm-text">
              Delete &ldquo;{activeSet.name}&rdquo; ({totalCards} cards)?
            </span>
            <div className="set-delete-confirm-actions">
              <button
                type="button"
                data-testid="set-detail-delete-cancel-btn"
                className="btn-secondary"
                onClick={(): void => setConfirmDeleteSet(false)}
              >
                Cancel
              </button>
              <button
                type="button"
                data-testid="set-detail-delete-confirm-btn"
                className="btn-danger"
                onClick={(): void => {
                  setConfirmDeleteSet(false);
                  onDeleteSet();
                }}
              >
                Confirm Delete
              </button>
            </div>
          </div>
        )}
      </header>

      {/* Quizlet-style 4-Tile Study Mode Switcher */}
      <div className="set-mode-grid" role="group" aria-label="Study Modes">
        <button
          type="button"
          data-testid="set-detail-flashcards-btn"
          className="set-mode-tile"
          onClick={onStartFlashcards}
        >
          <span className="set-mode-icon blue">
            <FlashcardsIcon size={20} />
          </span>
          <span className="set-mode-copy">
            <span className="set-mode-label">Flashcards</span>
            <span className="set-mode-sub">Flip &amp; sort terms</span>
          </span>
        </button>

        <button
          type="button"
          data-testid="set-detail-learn-btn"
          className="set-mode-tile"
          onClick={onStartLearn}
        >
          <span className="set-mode-icon teal">
            <LearnIcon size={20} />
          </span>
          <span className="set-mode-copy">
            <span className="set-mode-label">Learn</span>
            <span className="set-mode-sub">Adaptive recall rounds</span>
          </span>
        </button>

        <button
          type="button"
          data-testid="set-detail-write-btn"
          className="set-mode-tile"
          onClick={onStartWrite}
        >
          <span className="set-mode-icon purple">
            <WriteIcon size={20} />
          </span>
          <span className="set-mode-copy">
            <span className="set-mode-label">Write Recall</span>
            <span className="set-mode-sub">Type full equations</span>
          </span>
        </button>

        <button
          type="button"
          data-testid="set-detail-progress-btn"
          className="set-mode-tile"
          onClick={onOpenProgress}
        >
          <span className="set-mode-icon green">
            <ProgressIcon size={20} />
          </span>
          <span className="set-mode-copy">
            <span className="set-mode-label">Progress</span>
            <span className="set-mode-sub">Mastery breakdown</span>
          </span>
        </button>
      </div>

      {/* Embedded Quizlet Flashcard Preview Carousel right on the Set Page */}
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
              data-testid="set-preview-flip-btn"
              className="btn-secondary"
              style={{ minHeight: '40px', padding: '0 14px', fontSize: '13px' }}
              onClick={(): void => setPreviewFlipped((prev): boolean => !prev)}
            >
              {previewFlipped ? 'Show Prompt' : 'Flip Card'}
            </button>

            <div className="set-preview-center-nav">
              <button
                type="button"
                data-testid="set-preview-prev-btn"
                className="circle-nav-btn"
                aria-label="Previous preview card"
                onClick={(): void => {
                  setPreviewFlipped(false);
                  setPreviewIdx((prev): number => (prev - 1 + totalCards) % totalCards);
                }}
              >
                <ChevronLeftIcon size={18} />
              </button>
              <span className="set-preview-counter">
                {safePreviewIdx + 1} / {totalCards}
              </span>
              <button
                type="button"
                data-testid="set-preview-next-btn"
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
              data-testid="set-preview-expand-btn"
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

      {/* Knowt-style Mastery Bucket Filter Bar + Quizlet Terms Table */}
      <div className="set-cards-panel">
        <div className="set-cards-header">
          <h2 className="home-section-title">
            Terms in this Set ({filteredCards.length}
            {filteredCards.length !== totalCards ? ` of ${totalCards}` : ''})
          </h2>

          <div className="set-cards-filters">
            <input
              type="search"
              data-testid="set-detail-card-search"
              className="home-search-input"
              value={searchQuery}
              onChange={(e): void => {
                setSearchQuery(e.target.value);
                setPage(0);
              }}
              placeholder="Search cards or symbols..."
              aria-label="Search cards in set"
            />
            {categories.length > 1 && (
              <select
                data-testid="set-detail-category-filter"
                className="deck-category-select"
                aria-label="Filter cards by topic"
                value={categoryFilter}
                onChange={(e): void => {
                  setCategoryFilter(e.target.value);
                  setPage(0);
                }}
              >
                <option value="all">All Topics ({totalCards})</option>
                {categories.map((cat): React.ReactElement => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            )}
          </div>
        </div>

        <div className="set-bucket-bar" role="group" aria-label="Filter terms by mastery status">
          <button
            type="button"
            data-testid="set-bucket-all"
            className={`bucket-pill ${bucketFilter === 'all' ? 'active' : ''}`}
            onClick={(): void => {
              setBucketFilter('all');
              setPage(0);
            }}
          >
            <span>All ({totalCards})</span>
          </button>
          <button
            type="button"
            data-testid="set-bucket-new"
            className={`bucket-pill ${bucketFilter === 'new' ? 'active' : ''}`}
            onClick={(): void => {
              setBucketFilter('new');
              setPage(0);
            }}
          >
            <MasteryRingIcon bucket="new" size={15} />
            <span>New ({bucketCounts.newCount})</span>
          </button>
          <button
            type="button"
            data-testid="set-bucket-learning"
            className={`bucket-pill ${bucketFilter === 'learning' ? 'active' : ''}`}
            onClick={(): void => {
              setBucketFilter('learning');
              setPage(0);
            }}
          >
            <MasteryRingIcon bucket="learning" size={15} />
            <span>Still learning ({bucketCounts.learningCount})</span>
          </button>
          <button
            type="button"
            data-testid="set-bucket-almost"
            className={`bucket-pill ${bucketFilter === 'almost' ? 'active' : ''}`}
            onClick={(): void => {
              setBucketFilter('almost');
              setPage(0);
            }}
          >
            <MasteryRingIcon bucket="almost" size={15} />
            <span>Almost done ({bucketCounts.almostCount})</span>
          </button>
          <button
            type="button"
            data-testid="set-bucket-mastered"
            className={`bucket-pill ${bucketFilter === 'mastered' ? 'active' : ''}`}
            onClick={(): void => {
              setBucketFilter('mastered');
              setPage(0);
            }}
          >
            <MasteryRingIcon bucket="mastered" size={15} />
            <span>Mastered ({bucketCounts.masteredCount})</span>
          </button>
          <button
            type="button"
            data-testid="set-bucket-starred"
            className={`bucket-pill ${bucketFilter === 'starred' ? 'active' : ''}`}
            onClick={(): void => {
              setBucketFilter('starred');
              setPage(0);
            }}
          >
            <StarIcon size={14} filled={bucketFilter === 'starred'} />
            <span>Starred ({bucketCounts.starredCount})</span>
          </button>
        </div>

        {visibleCards.length === 0 ? (
          <div className="home-empty-state">
            {totalCards === 0 ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', alignItems: 'center' }}>
                <span>This set has no cards yet. Add your first formula or import cards to begin studying.</span>
                <button
                  type="button"
                  data-testid="set-detail-empty-add-btn"
                  className="btn-primary"
                  onClick={onAddCard}
                >
                  + Add First Card
                </button>
              </div>
            ) : (
              <span>No cards match the active filters. Clear the search or stage filter.</span>
            )}
          </div>
        ) : (
          <div className="set-card-list">
            {visibleCards.map((card, idx): React.ReactElement => {
              const isTextLike =
                (card.checker || 'math') === 'text' || (card.checker || 'math') === 'numeric';
              const cardStarred = starredSet.has(card.id);
              const bucket = getCardMasteryBucket(progressMap[card.id]);

              return (
                <article key={card.id} className="set-card-row">
                  <div className="set-card-main">
                    <div className="set-card-meta">
                      <MasteryRingIcon bucket={bucket} size={15} />
                      <h3 className="set-card-title">
                        <MathText text={card.title} />
                      </h3>
                      <span className="home-stat-pill">{card.category}</span>
                    </div>
                    <p className="set-card-prompt">
                      <MathText text={card.prompt} />
                    </p>
                  </div>

                  <div className="set-card-divider" aria-hidden="true" />

                  <div className="set-card-answer">
                    {isTextLike ? (
                      <div className="set-card-answer-text">
                        <MathText text={card.latexAnswer} />
                      </div>
                    ) : (
                      <MathDisplay latex={card.latexAnswer} display={false} />
                    )}
                  </div>

                  <div className="set-card-controls">
                    <button
                      type="button"
                      data-testid={`set-detail-star-card-${idx}`}
                      className={`card-action-icon ${cardStarred ? 'starred' : ''}`}
                      aria-label={cardStarred ? `Unstar ${card.title}` : `Star ${card.title}`}
                      title={cardStarred ? 'Unstar' : 'Star'}
                      onClick={(): void => onToggleStarCard(card.id)}
                    >
                      <StarIcon size={16} filled={cardStarred} />
                    </button>
                    <button
                      type="button"
                      data-testid={`set-detail-edit-card-${idx}`}
                      className="card-action-icon"
                      aria-label={`Edit ${card.title}`}
                      title="Edit card"
                      onClick={(): void => onEditCard(card)}
                    >
                      <EditIcon size={16} />
                    </button>
                    {confirmDeleteCardId === card.id ? (
                      <>
                        <button
                          type="button"
                          data-testid={`set-detail-delete-card-cancel-${idx}`}
                          className="study-tool-btn"
                          style={{ minHeight: '34px', padding: '0 8px', fontSize: '12px' }}
                          onClick={(): void => setConfirmDeleteCardId(null)}
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          data-testid={`set-detail-delete-card-confirm-${idx}`}
                          className="study-tool-btn danger"
                          style={{ minHeight: '34px', padding: '0 8px', fontSize: '12px' }}
                          onClick={(): void => {
                            setConfirmDeleteCardId(null);
                            onDeleteCard(card.id);
                          }}
                        >
                          Confirm
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        data-testid={`set-detail-delete-card-${idx}`}
                        className="card-action-icon danger"
                        aria-label={`Delete ${card.title}`}
                        title="Delete card"
                        onClick={(): void => setConfirmDeleteCardId(card.id)}
                      >
                        <TrashIcon size={16} />
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}

        {totalPages > 1 && (
          <div className="set-pagination" role="navigation" aria-label="Cards pagination">
            <button
              type="button"
              data-testid="set-detail-page-prev"
              className="btn-secondary"
              disabled={safePage === 0}
              onClick={(): void => setPage((p): number => Math.max(0, p - 1))}
            >
              Previous Page
            </button>
            <span className="set-pagination-status">
              Page {safePage + 1} of {totalPages}
            </span>
            <button
              type="button"
              data-testid="set-detail-page-next"
              className="btn-secondary"
              disabled={safePage >= totalPages - 1}
              onClick={(): void => setPage((p): number => Math.min(totalPages - 1, p + 1))}
            >
              Next Page
            </button>
          </div>
        )}
      </div>
    </section>
  );
};
