import React from 'react';
import type { FlashcardItem } from '../../data/sample-deck.ts';
import {
  getCardMasteryBucket,
  type CardLearnRecord,
  type MasteryBucket,
} from '../../data/progress-storage.ts';
import { MathDisplay, MathText } from '../MathDisplay.tsx';
import { EditIcon, MasteryRingIcon, StarIcon, TrashIcon } from '../Icons.tsx';

export type BucketFilter = 'all' | MasteryBucket | 'starred';

export interface SetCardsTableProps {
  totalCards: number;
  filteredCount: number;
  visibleCards: readonly FlashcardItem[];
  categories: readonly string[];
  searchQuery: string;
  categoryFilter: string;
  bucketFilter: BucketFilter;
  bucketCounts: {
    newCount: number;
    learningCount: number;
    almostCount: number;
    masteredCount: number;
    starredCount: number;
  };
  safePage: number;
  totalPages: number;
  progressMap: Record<string, CardLearnRecord>;
  starredSet: ReadonlySet<string>;
  confirmDeleteCardId: string | null;
  onSearchChange: (q: string) => void;
  onCategoryChange: (cat: string) => void;
  onBucketChange: (bucket: BucketFilter) => void;
  onPageChange: (nextPage: number) => void;
  onAddCard: () => void;
  onToggleStarCard: (cardId: string) => void;
  onEditCard: (card: FlashcardItem) => void;
  onRequestDeleteCard: (cardId: string | null) => void;
  onDeleteCard: (cardId: string) => void;
}

export const SetCardsTable: React.FC<SetCardsTableProps> = ({
  totalCards,
  filteredCount,
  visibleCards,
  categories,
  searchQuery,
  categoryFilter,
  bucketFilter,
  bucketCounts,
  safePage,
  totalPages,
  progressMap,
  starredSet,
  confirmDeleteCardId,
  onSearchChange,
  onCategoryChange,
  onBucketChange,
  onPageChange,
  onAddCard,
  onToggleStarCard,
  onEditCard,
  onRequestDeleteCard,
  onDeleteCard,
}) => {
  return (
    <div className="set-cards-panel">
      <div className="set-cards-header">
        <h2 className="home-section-title">
          Terms in this Set ({filteredCount}
          {filteredCount !== totalCards ? ` of ${totalCards}` : ''})
        </h2>

        <div className="set-cards-filters">
          <input
            type="search"
            data-testid="set.detail_card_search"
            className="home-search-input"
            value={searchQuery}
            onChange={(e): void => onSearchChange(e.target.value)}
            placeholder="Search cards or symbols..."
            aria-label="Search cards in set"
          />
          {categories.length > 1 && (
            <select
              data-testid="set.detail_category_filter"
              className="deck-category-select"
              aria-label="Filter cards by topic"
              value={categoryFilter}
              onChange={(e): void => onCategoryChange(e.target.value)}
            >
              <option value="all">All Topics ({totalCards})</option>
              {categories.map((cat): React.ReactElement => (
                <option key={cat} value={cat}>{cat}</option>
              ))}
            </select>
          )}
        </div>
      </div>

      <div className="set-bucket-bar" role="group" aria-label="Filter terms by mastery status">
        <button type="button" data-testid="set.bucket_all" className={`bucket-pill ${bucketFilter === 'all' ? 'active' : ''}`} onClick={(): void => onBucketChange('all')}>
          <span>All ({totalCards})</span>
        </button>
        <button type="button" data-testid="set.bucket_new" className={`bucket-pill ${bucketFilter === 'new' ? 'active' : ''}`} onClick={(): void => onBucketChange('new')}>
          <MasteryRingIcon bucket="new" size={15} />
          <span>New ({bucketCounts.newCount})</span>
        </button>
        <button type="button" data-testid="set.bucket_learning" className={`bucket-pill ${bucketFilter === 'learning' ? 'active' : ''}`} onClick={(): void => onBucketChange('learning')}>
          <MasteryRingIcon bucket="learning" size={15} />
          <span>Still learning ({bucketCounts.learningCount})</span>
        </button>
        <button type="button" data-testid="set.bucket_almost" className={`bucket-pill ${bucketFilter === 'almost' ? 'active' : ''}`} onClick={(): void => onBucketChange('almost')}>
          <MasteryRingIcon bucket="almost" size={15} />
          <span>Almost done ({bucketCounts.almostCount})</span>
        </button>
        <button type="button" data-testid="set.bucket_mastered" className={`bucket-pill ${bucketFilter === 'mastered' ? 'active' : ''}`} onClick={(): void => onBucketChange('mastered')}>
          <MasteryRingIcon bucket="mastered" size={15} />
          <span>Mastered ({bucketCounts.masteredCount})</span>
        </button>
        <button type="button" data-testid="set.bucket_starred" className={`bucket-pill ${bucketFilter === 'starred' ? 'active' : ''}`} onClick={(): void => onBucketChange('starred')}>
          <StarIcon size={14} filled={bucketFilter === 'starred'} />
          <span>Starred ({bucketCounts.starredCount})</span>
        </button>
      </div>

      {visibleCards.length === 0 ? (
        <div className="home-empty-state">
          {totalCards === 0 ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--sz-12)', alignItems: 'center' }}>
              <span>This set has no cards yet. Add your first formula or import cards to begin studying.</span>
              <button type="button" data-testid="set.detail_empty_add_btn" className="btn-primary" onClick={onAddCard}>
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
            const isTextLike = (card.checker || 'math') === 'text' || (card.checker || 'math') === 'numeric';
            const cardStarred = starredSet.has(card.id);
            const bucket = getCardMasteryBucket(progressMap[card.id]);

            return (
              <article key={card.id} className="set-card-row">
                <div className="set-item-main">
                  <div className="set-item-meta">
                    <MasteryRingIcon bucket={bucket} size={15} />
                    <h3 className="set-item-title"><MathText text={card.title} /></h3>
                    <span className="home-stat-pill">{card.category}</span>
                  </div>
                  <p className="set-item-prompt"><MathText text={card.prompt} /></p>
                </div>

                <div className="set-item-divider" aria-hidden="true" />

                <div className="set-item-answer">
                  {isTextLike ? (
                    <div className="set-item-answer-text"><MathText text={card.latexAnswer} /></div>
                  ) : (
                    <MathDisplay latex={card.latexAnswer} display={false} />
                  )}
                </div>

                <div className="set-item-controls">
                  <button
                    type="button"
                    data-testid="set.detail_star_card"
                    data-key={String(idx)}
                    className={`study-action-btn ${cardStarred ? 'starred' : ''}`}
                    aria-label={cardStarred ? `Unstar ${card.title}` : `Star ${card.title}`}
                    title={cardStarred ? 'Unstar' : 'Star'}
                    onClick={(): void => onToggleStarCard(card.id)}
                  >
                    <StarIcon size={16} filled={cardStarred} />
                  </button>
                  <button
                    type="button"
                    data-testid="set.detail_edit_card"
                    data-key={String(idx)}
                    className="study-action-btn"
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
                        data-testid="set.detail_delete_card_cancel"
                        data-key={String(idx)}
                        className="study-tool-btn"
                        style={{ minHeight: 'var(--sz-34)', padding: '0 var(--sz-8)', fontSize: 'var(--sz-12)' }}
                        onClick={(): void => onRequestDeleteCard(null)}
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        data-testid="set.detail_delete_card_confirm"
                        data-key={String(idx)}
                        className="study-tool-btn danger"
                        style={{ minHeight: 'var(--sz-34)', padding: '0 var(--sz-8)', fontSize: 'var(--sz-12)' }}
                        onClick={(): void => {
                          onRequestDeleteCard(null);
                          onDeleteCard(card.id);
                        }}
                      >
                        Confirm
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      data-testid="set.detail_delete_card"
                      data-key={String(idx)}
                      className="study-action-btn danger"
                      aria-label={`Delete ${card.title}`}
                      title="Delete card"
                      onClick={(): void => onRequestDeleteCard(card.id)}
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
            data-testid="set.detail_page_prev"
            className="btn-secondary"
            disabled={safePage === 0}
            onClick={(): void => onPageChange(Math.max(0, safePage - 1))}
          >
            Previous Page
          </button>
          <span className="set-pagination-status">Page {safePage + 1} of {totalPages}</span>
          <button
            type="button"
            data-testid="set.detail_page_next"
            className="btn-secondary"
            disabled={safePage >= totalPages - 1}
            onClick={(): void => onPageChange(Math.min(totalPages - 1, safePage + 1))}
          >
            Next Page
          </button>
        </div>
      )}
    </div>
  );
};
