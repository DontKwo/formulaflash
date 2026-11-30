import React from 'react';
import type { FlashcardSet } from '../data/storage.ts';
import {
  computeMasteryStats,
  loadProgressMap,
  type DayActivityItem,
} from '../data/progress-storage.ts';
import { FilePdfIcon, FlashcardsIcon, FlameIcon, LearnIcon, PlusIcon, UploadIcon } from './Icons.tsx';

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
  onOpenExportPdf?: (setId: string) => void;
}

function calcPercent(part: number, total: number): number {
  return total > 0 ? Math.round((part / total) * 100) : 0;
}

// Render Quizlet + Knowt library home with Continue Studying hero, streak card, and deck grid.
export const HomeLibraryView: React.FC<HomeLibraryViewProps> = ({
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
  onOpenExportPdf,
}) => {
  const heroSet = activeSet;
  const heroProgress = heroSet ? loadProgressMap(heroSet.id) : {};
  const heroStats = heroSet
    ? computeMasteryStats(heroSet.cards, heroProgress)
    : { mastered: 0, proficient: 0, familiar: 0, unseen: 0 };
  const heroTotal = heroSet?.cards.length || 0;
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
            type="button"
            data-testid="home-import-deck-btn"
            className="btn-secondary"
            onClick={onOpenImport}
          >
            <UploadIcon size={16} />
            <span>Import Deck</span>
          </button>
          <button
            type="button"
            data-testid="home-create-set-btn"
            className="btn-primary"
            onClick={onToggleCreateCard}
          >
            <PlusIcon size={16} />
            <span>Create Set</span>
          </button>
        </div>
      </div>

      {showCreateCard && (
        <div className="home-create-card" role="region" aria-label="Create New Study Set">
          <div className="home-create-fields">
            <div className="input-group">
              <label htmlFor="home-create-name">Set Title *</label>
              <input
                id="home-create-name"
                data-testid="home-create-name-input"
                type="text"
                value={newSetName}
                onChange={(e): void => onChangeNewSetName(e.target.value)}
                placeholder="e.g. Compressible Flow Exam 2"
                autoFocus
              />
            </div>
            <div className="input-group">
              <label htmlFor="home-create-category">Subject / Category</label>
              <input
                id="home-create-category"
                data-testid="home-create-category-input"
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
              data-testid="home-create-cancel-btn"
              className="btn-secondary"
              onClick={onCancelCreateSet}
            >
              Cancel
            </button>
            <button
              type="button"
              data-testid="home-create-submit-btn"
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
          <article className="overview-card">
            <div>
              <span className="overview-kicker">Continue Studying</span>
              <h2 className="overview-heading">{heroSet.name}</h2>
              <p className="overview-meta">
                {heroTotal} terms · {heroStats.mastered + heroStats.proficient} mastered · {heroPct}% ready
              </p>
            </div>

            <div className="home-progress-track">
              <div className="home-progress-fill" style={{ width: `${heroPct}%` }} />
            </div>

            <div className="overview-actions">
              <button
                type="button"
                data-testid="home-hero-flashcards-btn"
                className="btn-primary"
                onClick={(): void => onOpenSetInMode(heroSet.id, 'study')}
              >
                <FlashcardsIcon size={16} />
                <span>Study Flashcards</span>
              </button>
              <button
                type="button"
                data-testid="home-hero-learn-btn"
                className="btn-secondary"
                onClick={(): void => onOpenSetInMode(heroSet.id, 'learn')}
              >
                <LearnIcon size={16} />
                <span>Launch Learn Mode</span>
              </button>
            </div>
          </article>
        ) : (
          <article className="overview-card">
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
                data-testid="home-hero-create-btn"
                className="btn-primary"
                onClick={onToggleCreateCard}
              >
                <PlusIcon size={16} />
                <span>Create New Set</span>
              </button>
              <button
                type="button"
                data-testid="home-hero-import-btn"
                className="btn-secondary"
                onClick={onOpenImport}
              >
                <UploadIcon size={16} />
                <span>Import Deck</span>
              </button>
            </div>
          </article>
        )}

        <article className="overview-card">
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
            data-testid="home-search-input"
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
              const pctMastered = calcPercent(stats.mastered + stats.proficient, total);
              const glossaryCount = Object.keys(set.glossary || {}).length;

              return (
                <article key={set.id} className="home-set-card">
                  <div className="home-set-card-top">
                    <span className="deck-tag">{set.category}</span>
                    <div className="home-set-badges">
                      <span className="home-stat-pill">{total} terms</span>
                      <span className="home-stat-pill">{glossaryCount} symbols</span>
                    </div>
                  </div>

                  <button
                    type="button"
                    className="home-set-title-btn"
                    data-testid={`home-set-card-title-${idx}`}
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
                      data-testid={`home-set-open-${idx}`}
                      className="home-action-primary"
                      onClick={(): void => onOpenSetInMode(set.id, 'set')}
                    >
                      Open Set
                    </button>
                    <button
                      type="button"
                      data-testid={`home-set-study-${idx}`}
                      className="home-action-btn"
                      onClick={(): void => onOpenSetInMode(set.id, 'study')}
                    >
                      Flashcards
                    </button>
                    <button
                      type="button"
                      data-testid={`home-set-learn-${idx}`}
                      className="home-action-btn"
                      onClick={(): void => onOpenSetInMode(set.id, 'learn')}
                    >
                      Learn
                    </button>
                    <button
                      type="button"
                      data-testid={idx === 0 ? 'nav-export-pdf-btn' : `home-set-export-${idx}`}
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
