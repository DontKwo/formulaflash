import React, { useEffect, useRef, useState } from 'react';
import { OPTIONAL_DECKS, type StarterDeck } from '@formulaflash/core';
import { calcPercent } from '../data/percent.ts';
import type { FlashcardSet } from '../data/storage.ts';
import {
  computeMasteryStats,
  countDueCards,
  loadProgressMap,
  type DayActivityItem,
} from '../data/progress-storage.ts';
import { CloseIcon, FilePdfIcon, FlashcardsIcon, FlameIcon, LearnIcon, PlusIcon, UploadIcon } from './Icons.tsx';

export interface HomeLibraryViewProps {
  sets: readonly FlashcardSet[];
  filteredSets: readonly FlashcardSet[];
  activeSet?: FlashcardSet;
  searchQuery: string;
  streakDays: number;
  recentDays: readonly DayActivityItem[];
  totalReviewed: number;
  showCreateCard: boolean;
  newSetName: string;
  newSetCategory: string;
  onChangeSearch: (value: string) => void;
  onOpenImport: () => void;
  onToggleCreateCard: () => void;
  onChangeNewSetName: (value: string) => void;
  onChangeNewSetCategory: (value: string) => void;
  onCreateSetSubmit: () => void;
  onCancelCreateSet: () => void;
  onOpenSetInMode: (setId: string, mode: 'set' | 'study' | 'learn') => void;
  onAddStarterDeck: (deck: StarterDeck) => void;
  onOpenExportPdf?: (setId: string) => void;
}

// Render Quizlet + Knowt library home with Continue Studying hero, streak card, and deck grid.
export const HomeLibraryView: React.FC<HomeLibraryViewProps> = ({
  sets,
  filteredSets,
  activeSet,
  searchQuery,
  streakDays,
  recentDays,
  totalReviewed,
  showCreateCard,
  newSetName,
  newSetCategory,
  onChangeSearch,
  onOpenImport,
  onToggleCreateCard,
  onChangeNewSetName,
  onChangeNewSetCategory,
  onCreateSetSubmit,
  onCancelCreateSet,
  onOpenSetInMode,
  onAddStarterDeck,
  onOpenExportPdf,
}) => {
  const [showStarterModal, setShowStarterModal] = useState(false);
  const starterOpenerRef = useRef<HTMLButtonElement>(null);
  const starterDialogRef = useRef<HTMLDivElement>(null);

  useEffect((): (() => void) => {
    if (!showStarterModal) return () => {};
    const firstBtn = starterDialogRef.current?.querySelector<HTMLElement>('button:not(:disabled)');
    firstBtn?.focus();
    const handleKeyDown = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setShowStarterModal(false);
        starterOpenerRef.current?.focus();
        return;
      }
      if (e.key === 'Tab' && starterDialogRef.current) {
        const focusables = Array.from(
          starterDialogRef.current.querySelectorAll<HTMLElement>('button:not(:disabled), [href], input:not(:disabled)')
        );
        if (focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return (): void => document.removeEventListener('keydown', handleKeyDown);
  }, [showStarterModal]);
  const heroSet = activeSet;
  const heroProgress = heroSet ? loadProgressMap(heroSet.id) : {};
  const heroStats = heroSet
    ? computeMasteryStats(heroSet.cards, heroProgress)
    : { mastered: 0, proficient: 0, familiar: 0, unseen: 0 };
  const heroTotal = heroSet?.cards.length || 0;
  const heroDueCount = heroSet ? countDueCards(heroSet.cards, heroProgress) : 0;
  const heroPct = calcPercent(heroStats.mastered + heroStats.proficient, heroTotal);

  return (
    <section className="home-dashboard" aria-label="Study Library Home">
      <div className="home-header-row">
        <div>
          <h1 className="home-title">Your Study Library</h1>
          <p className="home-subtitle">
            Open any study set for instant flashcard flip preview, adaptive Learn practice, and printable formula sheets.
          </p>
        </div>

        <div className="home-toolbar">
          <button
            ref={starterOpenerRef}
            type="button"
            data-testid="home.add_starter_btn"
            className="btn-secondary"
            onClick={(): void => setShowStarterModal(true)}
          >
            <PlusIcon size={16} />
            <span>Add a starter deck</span>
          </button>
          <button
            type="button"
            data-testid="home.import_deck_btn"
            className="btn-secondary"
            onClick={onOpenImport}
          >
            <UploadIcon size={16} />
            <span>Import Deck</span>
          </button>
          <button
            type="button"
            data-testid="home.create_set_btn"
            className="btn-primary"
            onClick={onToggleCreateCard}
          >
            <PlusIcon size={16} />
            <span>Create Set</span>
          </button>
        </div>
      </div>

      {showStarterModal && (
        <div
          className="modal-overlay ui-focus-scrim"
          role="dialog"
          aria-modal="true"
          aria-label="Add a starter deck"
          onMouseDown={(e): void => {
            if (e.target === e.currentTarget) {
              setShowStarterModal(false);
              starterOpenerRef.current?.focus();
            }
          }}
        >
          <div ref={starterDialogRef} className="modal-content ui-mask-reveal">
            <div className="modal-header">
              <h2 className="modal-title">Add a starter deck</h2>
              <button type="button" data-testid="home.starter_close_btn" className="modal-close-btn" aria-label="Close starter library dialog" onClick={(): void => { setShowStarterModal(false); starterOpenerRef.current?.focus(); }}>
                <CloseIcon size={18} />
              </button>
            </div>
            <div className="starter-library-list">
              {Object.values(OPTIONAL_DECKS).map((deck, idx): React.ReactElement => {
                const alreadyAdded = sets.some((s): boolean => s.id === deck.id);
                return (
                  <div key={deck.id} className="starter-library-row">
                    <div>
                      <div className="home-set-title">{deck.title}</div>
                      <div className="home-set-meta">
                        {deck.category} · {deck.cards.length} cards
                      </div>
                    </div>
                    <button
                      type="button"
                      data-testid="home.starter_add_btn"
                      data-key={String(idx)}
                      className="btn-secondary"
                      disabled={alreadyAdded}
                      onClick={(): void => onAddStarterDeck(deck)}
                    >
                      {alreadyAdded ? 'Added' : 'Add'}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {showCreateCard && (
        <div className="home-create-panel" role="region" aria-label="Create New Study Set">
          <div className="home-create-fields">
            <div className="input-group">
              <label htmlFor="home.create_name_input">Set Title *</label>
              <input
                id="home.create_name_input"
                data-testid="home.create_name_input"
                type="text"
                value={newSetName}
                onChange={(e): void => onChangeNewSetName(e.target.value)}
                placeholder="e.g. Compressible Flow Exam 2"
                autoFocus
              />
            </div>
            <div className="input-group">
              <label htmlFor="home.create_category_input">Subject / Category</label>
              <input
                id="home.create_category_input"
                data-testid="home.create_category_input"
                type="text"
                value={newSetCategory}
                onChange={(e): void => onChangeNewSetCategory(e.target.value)}
                placeholder="e.g. Aerospace Engineering"
              />
            </div>
          </div>
          <div className="home-create-actions">
            <button
              type="button"
              data-testid="home.create_cancel_btn"
              className="btn-secondary"
              onClick={onCancelCreateSet}
            >
              Cancel
            </button>
            <button
              type="button"
              data-testid="home.create_submit_btn"
              className="btn-primary"
              disabled={!newSetName.trim()}
              onClick={onCreateSetSubmit}
            >
              Create Set
            </button>
          </div>
        </div>
      )}

      <div className="home-overview-grid">
        {heroSet ? (
          <article className="overview-panel">
            <div>
              <span className="overview-kicker">Continue Studying</span>
              <h2 className="overview-heading">{heroSet.name}</h2>
              <p className="overview-meta">
                {heroTotal} terms · {heroDueCount} due today · {heroStats.mastered + heroStats.proficient} mastered · {heroPct}% ready
              </p>
            </div>

            <div className="home-progress-track">
              <div className="home-progress-fill" style={{ width: `${heroPct}%` }} />
            </div>

            <div className="overview-actions">
              <button
                type="button"
                data-testid="home.hero_flashcards_btn"
                className="btn-primary"
                onClick={(): void => onOpenSetInMode(heroSet.id, 'study')}
              >
                <FlashcardsIcon size={16} />
                <span>Study Flashcards</span>
              </button>
              <button
                type="button"
                data-testid="home.hero_learn_btn"
                className="btn-secondary"
                onClick={(): void => onOpenSetInMode(heroSet.id, 'learn')}
              >
                <LearnIcon size={16} />
                <span>Launch Learn Mode</span>
              </button>
            </div>
          </article>
        ) : (
          <article className="overview-panel">
            <div>
              <span className="overview-kicker">Get Started</span>
              <h2 className="overview-heading">Choose a Study Set</h2>
              <p className="overview-meta">
                Select any study set below to review flashcards, test recall in Learn mode, or export printable formula cheat sheets.
              </p>
            </div>
            <div className="overview-actions">
              <button
                type="button"
                data-testid="home.hero_create_btn"
                className="btn-primary"
                onClick={onToggleCreateCard}
              >
                <PlusIcon size={16} />
                <span>Create New Set</span>
              </button>
              <button
                type="button"
                data-testid="home.hero_import_btn"
                className="btn-secondary"
                onClick={onOpenImport}
              >
                <UploadIcon size={16} />
                <span>Import Deck</span>
              </button>
            </div>
          </article>
        )}

        <article className="overview-panel">
          <div className="streak-card-header">
            <div>
              <span className="overview-kicker">Weekly Goal</span>
              <h2 className="overview-heading">
                {streakDays > 0 ? `${streakDays}-day streak` : 'Start your streak'}
              </h2>
              <p className="overview-meta">{totalReviewed} total formula reviews recorded</p>
            </div>
            <span className="streak-pill">
              <FlameIcon size={15} />
              <span>{streakDays}d</span>
            </span>
          </div>

          <div className="streak-days-strip" aria-label="7-day study activity">
            {recentDays.map((day): React.ReactElement => (
              <div key={day.iso} className="streak-day-cell">
                <span
                  className={`streak-day-circle ${day.active ? 'active' : ''}`}
                  title={day.iso}
                >
                  {day.label}
                </span>
              </div>
            ))}
          </div>
        </article>
      </div>

      <div>
        <div className="home-section-header">
          <h2 className="home-section-title">My Study Sets ({filteredSets.length})</h2>
          <input
            type="search"
            data-testid="home.search_input"
            className="home-search-input"
            value={searchQuery}
            onChange={(e): void => onChangeSearch(e.target.value)}
            placeholder="Filter sets..."
            aria-label="Search study sets"
          />
        </div>

        {filteredSets.length === 0 ? (
          <div className="home-empty-state">
            No saved sets match &ldquo;{searchQuery}&rdquo;. Clear the search or create a new set.
          </div>
        ) : (
          <div className="home-sets-grid">
            {filteredSets.map((set, idx): React.ReactElement => {
              const setProgress = loadProgressMap(set.id);
              const stats = computeMasteryStats(set.cards, setProgress);
              const total = set.cards.length;
              const dueCount = countDueCards(set.cards, setProgress);
              const pctMastered = calcPercent(stats.mastered + stats.proficient, total);
              const glossaryCount = Object.keys(set.glossary || {}).length;

              return (
                <article key={set.id} className="home-set-card">
                  <div className="home-set-card-top">
                    <span className="deck-tag">{set.category}</span>
                    <div className="home-set-badges">
                      <span className="home-stat-pill">{dueCount} due today</span>
                      <span className="home-stat-pill">{total} terms</span>
                      <span className="home-stat-pill">{glossaryCount} symbols</span>
                    </div>
                  </div>

                  <button
                    type="button"
                    className="home-set-title-btn"
                    data-testid="home.set_card_title" data-key={String(idx)}
                    onClick={(): void => onOpenSetInMode(set.id, 'set')}
                  >
                    <h3 className="home-set-title">{set.name}</h3>
                  </button>

                  <div className="home-set-progress">
                    <div className="home-progress-track">
                      <div className="home-progress-fill" style={{ width: `${pctMastered}%` }} />
                    </div>
                    <span className="home-progress-label">
                      {stats.mastered + stats.proficient} mastered · {stats.unseen} unseen
                    </span>
                  </div>

                  <div className="home-set-actions">
                    <button
                      type="button"
                      data-testid="home.set_open" data-key={String(idx)}
                      className="home-action-primary"
                      onClick={(): void => onOpenSetInMode(set.id, 'set')}
                    >
                      Open Set
                    </button>
                    <button
                      type="button"
                      data-testid="home.set_study" data-key={String(idx)}
                      className="home-action-btn"
                      onClick={(): void => onOpenSetInMode(set.id, 'study')}
                    >
                      Flashcards
                    </button>
                    <button
                      type="button"
                      data-testid="home.set_learn" data-key={String(idx)}
                      className="home-action-btn"
                      onClick={(): void => onOpenSetInMode(set.id, 'learn')}
                    >
                      Learn
                    </button>
                    <button
                      type="button"
                      data-testid="home.set_export" data-key={String(idx)}
                      className="home-action-btn"
                      onClick={(): void => {
                        if (onOpenExportPdf) onOpenExportPdf(set.id);
                      }}
                      title="Export PDF Cheat Sheet"
                      aria-label={`Export PDF for ${set.name}`}
                    >
                      <FilePdfIcon size={14} />
                      <span>PDF</span>
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
};
