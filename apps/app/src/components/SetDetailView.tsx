import React, { useMemo, useState, useEffect } from 'react';
import type { FlashcardSet } from '../data/storage.ts';
import type { FlashcardItem } from '../data/sample-deck.ts';
import type { MasteryStats } from './AnalyticsView.tsx';
import { MathDisplay, MathText } from './MathDisplay.tsx';

export interface SetDetailViewProps {
  activeSet: FlashcardSet;
  stats: MasteryStats;
  canDeleteSet: boolean;
  onBack: () => void;
  onStartFlashcards: () => void;
  onStartLearn: () => void;
  onOpenProgress: () => void;
  onAddCard: () => void;
  onEditCard: (card: FlashcardItem) => void;
  onDeleteCard: (cardId: string) => void;
  onOpenGlossary: () => void;
  onOpenExportPdf: () => void;
  onOpenImport: () => void;
  onUpdateMeta: (name: string, category: string) => void;
  onDeleteSet: () => void;
}

const CARDS_PER_PAGE = 50;

export const SetDetailView: React.FC<SetDetailViewProps> = ({
  activeSet,
  stats,
  canDeleteSet,
  onBack,
  onStartFlashcards,
  onStartLearn,
  onOpenProgress,
  onAddCard,
  onEditCard,
  onDeleteCard,
  onOpenGlossary,
  onOpenExportPdf,
  onOpenImport,
  onUpdateMeta,
  onDeleteSet,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [page, setPage] = useState(0);
  const [isEditingMeta, setIsEditingMeta] = useState(false);
  const [metaName, setMetaName] = useState(activeSet.name);
  const [metaCategory, setMetaCategory] = useState(activeSet.category);
  const [confirmDeleteSet, setConfirmDeleteSet] = useState(false);
  const [confirmDeleteCardId, setConfirmDeleteCardId] = useState<string | null>(null);

  useEffect((): void => {
    setSearchQuery('');
    setCategoryFilter('all');
    setPage(0);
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

  const filteredCards = useMemo((): FlashcardItem[] => {
    const q = searchQuery.trim().toLowerCase();
    return activeSet.cards.filter((card): boolean => {
      if (categoryFilter !== 'all' && card.category !== categoryFilter) {
        return false;
      }
      if (!q) return true;
      return (
        card.title.toLowerCase().includes(q) ||
        card.prompt.toLowerCase().includes(q) ||
        card.latexAnswer.toLowerCase().includes(q) ||
        card.category.toLowerCase().includes(q)
      );
    });
  }, [activeSet.cards, categoryFilter, searchQuery]);

  const totalPages = Math.max(1, Math.ceil(filteredCards.length / CARDS_PER_PAGE));
  const safePage = Math.min(page, totalPages - 1);
  const visibleCards = useMemo((): FlashcardItem[] => {
    const start = safePage * CARDS_PER_PAGE;
    return filteredCards.slice(start, start + CARDS_PER_PAGE);
  }, [filteredCards, safePage]);

  const totalCards = activeSet.cards.length;
  const glossaryCount = Object.keys(activeSet.glossary || {}).length;
  const pctMastered =
    totalCards > 0 ? Math.round(((stats.mastered + stats.proficient) / totalCards) * 100) : 0;

  const handleSaveMeta = (): void => {
    if (!metaName.trim()) return;
    onUpdateMeta(metaName.trim(), metaCategory.trim() || 'General');
    setIsEditingMeta(false);
  };

  return (
    <section className="set-detail-page" aria-label={`Study set ${activeSet.name}`}>
      <div className="set-detail-topbar">
        <button
          type="button"
          data-testid="set-detail-back-btn"
          className="back-home-btn"
          onClick={onBack}
        >
          Back to Sets
        </button>
      </div>

      <article className="set-detail-hero">
        <div className="set-detail-hero-top">
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            <span className="deck-tag">{activeSet.category}</span>
            <span className="home-stat-pill">{totalCards} cards</span>
            <span className="home-stat-pill">{glossaryCount} glossary terms</span>
          </div>
          {!isEditingMeta && (
            <button
              type="button"
              data-testid="set-detail-edit-meta-btn"
              className="study-tool-btn"
              onClick={(): void => {
                setMetaName(activeSet.name);
                setMetaCategory(activeSet.category);
                setIsEditingMeta(true);
              }}
            >
              Edit Set Info
            </button>
          )}
        </div>

        {!isEditingMeta ? (
          <>
            <h1 className="set-detail-title">{activeSet.name}</h1>
            <div className="home-set-progress">
              <div className="home-progress-track">
                <div className="home-progress-fill" style={{ width: `${pctMastered}%` }} />
              </div>
              <span className="home-progress-label">
                {stats.mastered + stats.proficient} mastered · {stats.familiar} in progress · {stats.unseen} unseen
              </span>
            </div>
          </>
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

        <div className="set-action-grid" role="group" aria-label="Study set actions">
          <button
            type="button"
            data-testid="set-detail-flashcards-btn"
            className="set-action-tile set-action-primary"
            onClick={onStartFlashcards}
          >
            <span className="set-action-label">Flashcards</span>
            <span className="set-action-sub">Flip cards to review formulas</span>
          </button>
          <button
            type="button"
            data-testid="set-detail-learn-btn"
            className="set-action-tile set-action-primary"
            onClick={onStartLearn}
          >
            <span className="set-action-label">Learn</span>
            <span className="set-action-sub">Multiple choice &amp; typed recall</span>
          </button>
          <button
            type="button"
            data-testid="set-detail-progress-btn"
            className="set-action-tile"
            onClick={onOpenProgress}
          >
            <span className="set-action-label">Progress</span>
            <span className="set-action-sub">Mastery breakdown &amp; streaks</span>
          </button>
          <button
            type="button"
            data-testid="set-detail-add-card-btn"
            className="set-action-tile"
            onClick={onAddCard}
          >
            <span className="set-action-label">+ Add Card</span>
            <span className="set-action-sub">Add a formula or text card</span>
          </button>
          <button
            type="button"
            data-testid="set-detail-glossary-btn"
            className="set-action-tile"
            onClick={onOpenGlossary}
          >
            <span className="set-action-label">Glossary</span>
            <span className="set-action-sub">Symbol &amp; unit definitions</span>
          </button>
          <button
            type="button"
            data-testid="set-detail-export-pdf-btn"
            className="set-action-tile"
            onClick={onOpenExportPdf}
          >
            <span className="set-action-label">Export PDF</span>
            <span className="set-action-sub">Print-ready cheat sheets</span>
          </button>
          <button
            type="button"
            data-testid="set-detail-import-btn"
            className="set-action-tile"
            onClick={onOpenImport}
          >
            <span className="set-action-label">Import Cards</span>
            <span className="set-action-sub">Add TSV, CSV, or .flashset</span>
          </button>
          {canDeleteSet && (
            <button
              type="button"
              data-testid="set-detail-delete-btn"
              className="set-action-tile set-action-danger"
              onClick={(): void => setConfirmDeleteSet(true)}
            >
              <span className="set-action-label">Delete Set</span>
              <span className="set-action-sub">Remove set from library</span>
            </button>
          )}
        </div>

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
      </article>

      <div className="set-cards-panel">
        <div className="set-cards-header">
          <h2 className="home-section-title">
            Cards in this Set ({filteredCards.length}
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

        {visibleCards.length === 0 ? (
          <div className="home-empty-state">
            {totalCards === 0 ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', alignItems: 'center' }}>
                <span>This set has no cards yet. Add your first formula or import cards to begin studying.</span>
                <button
                  type="button"
                  data-testid="set-detail-empty-add-btn"
                  className="btn-primary"
                  style={{ flex: 'none', minWidth: '180px' }}
                  onClick={onAddCard}
                >
                  + Add First Card
                </button>
              </div>
            ) : (
              <span>No cards match &ldquo;{searchQuery}&rdquo;. Clear the search or topic filter.</span>
            )}
          </div>
        ) : (
          <div className="set-card-list">
            {visibleCards.map((card, idx): React.ReactElement => {
              const isTextLike = (card.checker || 'math') === 'text' || (card.checker || 'math') === 'numeric';
              return (
                <article key={card.id} className="set-card-row">
                  <div className="set-card-main">
                    <div className="set-card-meta">
                      <span className="deck-tag">{card.category}</span>
                      <h3 className="set-card-title">
                        <MathText text={card.title} />
                      </h3>
                    </div>
                    <p className="set-card-prompt">
                      <MathText text={card.prompt} />
                    </p>
                  </div>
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
                      data-testid={`set-detail-edit-card-${idx}`}
                      className="study-tool-btn"
                      onClick={(): void => onEditCard(card)}
                    >
                      Edit
                    </button>
                    {confirmDeleteCardId === card.id ? (
                      <>
                        <button
                          type="button"
                          data-testid={`set-detail-delete-card-cancel-${idx}`}
                          className="study-tool-btn"
                          onClick={(): void => setConfirmDeleteCardId(null)}
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          data-testid={`set-detail-delete-card-confirm-${idx}`}
                          className="study-tool-btn danger"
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
                        className="study-tool-btn danger"
                        onClick={(): void => setConfirmDeleteCardId(card.id)}
                      >
                        Delete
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
