import React, { useEffect, useState } from 'react';
import type { TermDefinition } from '@formulaflash/core';
import type { FlashcardItem } from '../data/sample-deck.ts';
import type { TermDefinitionsSetting } from './SettingsModal.tsx';
import { FlashcardViewer } from './FlashcardViewer.tsx';
import {
  ArrowLeftIcon,
  BookOpenIcon,
  CheckIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  LayersIcon,
  RefreshIcon,
  ShuffleIcon,
  StarIcon,
  XCircleIcon,
} from './Icons.tsx';

export interface FlashcardsStudyViewProps {
  setName: string;
  totalDeckCount: number;
  cardsCount: number;
  currentIndex: number;
  currentCard?: FlashcardItem;
  categories: readonly string[];
  categoryFilter: string;
  isFlipped: boolean;
  starredIds: readonly string[];
  starredOnly: boolean;
  shuffleCards: boolean;
  effectiveTermsMode: TermDefinitionsSetting;
  termsModeLabel: string;
  glossary?: Record<string, TermDefinition>;
  onBackToSets: () => void;
  onOpenSetPage: () => void;
  onChangeCategory: (cat: string) => void;
  onToggleStarredOnly: () => void;
  onToggleStarCard: (cardId: string) => void;
  onToggleOrder: () => void;
  onReshuffle: () => void;
  onCycleTermsMode: () => void;
  onOpenGlossary: () => void;
  onFlip: () => void;
  onPrev: () => void;
  onNext: () => void;
  onRateCard: (cardId: string, know: boolean) => void;
  onEditCard: (card: FlashcardItem) => void;
  onDeleteCard: (cardId: string) => void;
  onAddCard: () => void;
}

// Render Quizlet + Knowt focused flashcard study stage with Track Progress sorting and 3-zone bottom bar.
export const FlashcardsStudyView: React.FC<FlashcardsStudyViewProps> = ({
  setName,
  totalDeckCount,
  cardsCount,
  currentIndex,
  currentCard,
  categories,
  categoryFilter,
  isFlipped,
  starredIds,
  starredOnly,
  shuffleCards,
  effectiveTermsMode,
  termsModeLabel,
  glossary,
  onBackToSets,
  onOpenSetPage,
  onChangeCategory,
  onToggleStarredOnly,
  onToggleStarCard,
  onToggleOrder,
  onReshuffle,
  onCycleTermsMode,
  onOpenGlossary,
  onFlip,
  onPrev,
  onNext,
  onRateCard,
  onEditCard,
  onDeleteCard,
  onAddCard,
}) => {
  const [trackProgress, setTrackProgress] = useState(true);
  const [sortCounts, setSortCounts] = useState<{ learning: number; know: number }>({
    learning: 0,
    know: 0,
  });

  const handleSortDecision = (know: boolean): void => {
    if (!currentCard) return;
    setSortCounts((prev) => ({
      learning: prev.learning + (know ? 0 : 1),
      know: prev.know + (know ? 1 : 0),
    }));
    onRateCard(currentCard.id, know);
    onNext();
  };

  useEffect((): (() => void) => {
    const onKeyDown = (e: KeyboardEvent): void => {
      const target = e.target as HTMLElement | null;
      if (target && ['INPUT', 'TEXTAREA', 'SELECT', 'MATH-FIELD'].includes(target.tagName)) {
        return;
      }
      if (e.key === ' ' || e.code === 'Space') {
        e.preventDefault();
        onFlip();
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        onNext();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        onPrev();
      } else if (trackProgress && e.key === '1' && currentCard) {
        e.preventDefault();
        setSortCounts((prev) => ({ learning: prev.learning + 1, know: prev.know }));
        onRateCard(currentCard.id, false);
        onNext();
      } else if (trackProgress && e.key === '2' && currentCard) {
        e.preventDefault();
        setSortCounts((prev) => ({ learning: prev.learning, know: prev.know + 1 }));
        onRateCard(currentCard.id, true);
        onNext();
      } else if ((e.key === 's' || e.key === 'S') && currentCard) {
        e.preventDefault();
        onToggleStarCard(currentCard.id);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return (): void => window.removeEventListener('keydown', onKeyDown);
  }, [currentCard, onFlip, onNext, onPrev, onRateCard, onToggleStarCard, trackProgress]);

  const progressPct = cardsCount > 0 ? ((currentIndex + 1) / cardsCount) * 100 : 0;
  const isStarred = currentCard ? starredIds.includes(currentCard.id) : false;

  return (
    <div className="study-workspace">
      <section className="study-header-bar" aria-label="Flashcards study controls">
        <div className="study-header-left">
          <button
            type="button"
            data-testid="back.to_home_btn"
            className="back-home-btn"
            onClick={onBackToSets}
          >
            <ArrowLeftIcon size={15} />
            <span>Back</span>
          </button>

          <button
            type="button"
            data-testid="study.set_overview_btn"
            className="study-set-link"
            onClick={onOpenSetPage}
            title="Open Set Page"
          >
            <LayersIcon size={15} />
            <span>{setName}</span>
          </button>

          {categories.length > 1 && (
            <select
              data-testid="deck.category_filter"
              className="deck-category-select"
              aria-label="Filter by topic category"
              value={categoryFilter}
              onChange={(e): void => onChangeCategory(e.target.value)}
            >
              <option value="all">All Topics ({totalDeckCount})</option>
              {categories.map((cat): React.ReactElement => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          )}
        </div>

        <div className="study-header-right">
          <button
            type="button"
            data-testid="flashcards.starred_only_btn"
            className={`study-tool-btn ${starredOnly ? 'active' : ''}`}
            onClick={onToggleStarredOnly}
            aria-pressed={starredOnly}
          >
            <StarIcon size={14} filled={starredOnly} />
            <span>Starred ({starredIds.length})</span>
          </button>

          <button
            type="button"
            data-testid="nav.glossary_btn"
            className="study-tool-btn"
            onClick={onOpenGlossary}
            aria-label="Deck Glossary"
          >
            <BookOpenIcon size={14} />
            <span>Glossary</span>
          </button>
        </div>
      </section>

      {cardsCount === 0 || !currentCard ? (
        <section className="overview-panel" style={{ alignItems: 'center', textAlign: 'center', padding: 'var(--sz-44) var(--sz-20)' }}>
          <h2 className="card-title">
            {starredOnly ? 'No starred cards yet' : 'No cards match this filter'}
          </h2>
          <p className="card-prompt">
            {starredOnly
              ? 'Star tricky cards while studying or turn off Starred Only to review the full set.'
              : 'Reset the topic filter or add a formula card to begin studying.'}
          </p>
          <div style={{ display: 'flex', gap: 'var(--sz-10)', flexWrap: 'wrap', justifyContent: 'center' }}>
            {starredOnly ? (
              <button
                type="button"
                data-testid="study.show_all_btn"
                className="btn-primary"
                onClick={onToggleStarredOnly}
              >
                Show All Cards
              </button>
            ) : (
              <button
                type="button"
                data-testid="empty.add_card_btn"
                className="btn-primary"
                onClick={onAddCard}
              >
                Add First Card
              </button>
            )}
          </div>
        </section>
      ) : (
        <>
          <div className="study-progress-wrap">
            <div className="study-meta-row">
              <span>{currentCard.category}</span>
              <span className="card-counter">
                Card {currentIndex + 1} of {cardsCount}
              </span>
            </div>
            <div
              className="progress-bar-container"
              role="progressbar"
              aria-valuenow={Math.round(progressPct)}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label="Flashcards session progress"
            >
              <div className="progress-bar-fill" style={{ width: `${progressPct}%` }} />
            </div>
          </div>

          {trackProgress && (
            <div className="flashcard-sort-counters">
              <span className="sort-counter-pill learning" data-testid="flashcard.learning_count">
                {sortCounts.learning} Still learning
              </span>
              <span className="sort-counter-pill know" data-testid="flashcard.know_count">
                {sortCounts.know} Know
              </span>
            </div>
          )}

          <FlashcardViewer
            card={currentCard}
            isFlipped={isFlipped}
            onFlip={onFlip}
            setGlossary={glossary}
            termDefinitionsMode={effectiveTermsMode}
            onEditTerms={(): void => onEditCard(currentCard)}
            isStarred={isStarred}
            onToggleStar={(): void => onToggleStarCard(currentCard.id)}
            showCardActions={true}
            onEditCard={(): void => onEditCard(currentCard)}
            onDeleteCard={(): void => onDeleteCard(currentCard.id)}
          />

          <div className="flashcard-controls-bar">
            <div className="flashcard-primary-controls">
              <button
                type="button"
                data-testid="study.prev_btn"
                className="circle-nav-btn nav-prev-slot"
                onClick={onPrev}
                aria-label="Previous card"
                title="Previous card"
              >
                <ChevronLeftIcon size={18} />
              </button>

              {trackProgress && (
                <button
                  type="button"
                  data-testid="flashcard.learning_btn"
                  className="sort-action-btn learning sort-learning-slot"
                  onClick={(): void => handleSortDecision(false)}
                >
                  <XCircleIcon size={16} />
                  <span>Still learning</span>
                </button>
              )}

              <button
                type="button"
                data-testid="study.flip_btn"
                className="btn-primary flip-btn-slot"
                onClick={onFlip}
                aria-label="Flip Card"
                aria-pressed={isFlipped}
              >
                {isFlipped ? 'Show Front' : 'Flip Card'}
              </button>

              {trackProgress && (
                <button
                  type="button"
                  data-testid="flashcard.know_btn"
                  className="sort-action-btn know sort-know-slot"
                  onClick={(): void => handleSortDecision(true)}
                >
                  <CheckIcon size={16} />
                  <span>Know</span>
                </button>
              )}

              <button
                type="button"
                data-testid="study.next_btn"
                className="circle-nav-btn nav-next-slot"
                onClick={onNext}
                aria-label="Next card"
                title="Next card"
              >
                <ChevronRightIcon size={18} />
              </button>
            </div>

            <div className="flashcard-secondary-controls">
              <div className="controls-zone-left">
                <button
                  type="button"
                  data-testid="flashcard.track_toggle"
                  className={`study-tool-btn ${trackProgress ? 'active' : ''}`}
                  aria-pressed={trackProgress}
                  onClick={(): void => setTrackProgress((prev): boolean => !prev)}
                >
                  <span>Track progress: {trackProgress ? 'On' : 'Off'}</span>
                </button>

                <button
                  type="button"
                  data-testid="session.terms_mode_toggle"
                  className="study-tool-btn"
                  onClick={onCycleTermsMode}
                  title="Cycle variable definition display mode"
                >
                  <span>{termsModeLabel}</span>
                </button>
              </div>

              <div className="controls-zone-right">
                <button
                  type="button"
                  data-testid="session.order_toggle"
                  className={`study-tool-btn ${shuffleCards ? 'active' : ''}`}
                  onClick={onToggleOrder}
                >
                  <ShuffleIcon size={14} />
                  <span>{shuffleCards ? 'Order: Shuffled' : 'Order: Ordered'}</span>
                </button>

                {shuffleCards && cardsCount > 1 && (
                  <button
                    type="button"
                    data-testid="session.reshuffle_btn"
                    className="study-tool-btn"
                    onClick={onReshuffle}
                  >
                    <RefreshIcon size={14} />
                    <span>Reshuffle</span>
                  </button>
                )}
              </div>
            </div>
          </div>

          <p className="keyboard-hint-strip">
            Shortcuts: Space to flip · Left/Right arrows to navigate · 1 Still learning · 2 Know · S Star
          </p>
        </>
      )}
    </div>
  );
};
