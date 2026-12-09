import React, { useEffect } from 'react';
import type { TermDefinition, Verdict } from '@formulaflash/core';
import type { FlashcardItem } from '../data/sample-deck.ts';
import {
  getCardMasteryBucket,
  type CardLearnRecord,
  type MasteryBucket,
} from '../data/progress-storage.ts';
import type { TermDefinitionsSetting } from './SettingsModal.tsx';
import { InteractiveEquation } from './InteractiveEquation.tsx';
import { MathDisplay, MathText } from './MathDisplay.tsx';
import { MathLiveField } from './MathLiveField.tsx';
import { VirtualMathToolbar } from './VirtualMathToolbar.tsx';
import {
  ArrowLeftIcon,
  BookOpenIcon,
  CheckCircleIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  LayersIcon,
  LightbulbIcon,
  MasteryRingIcon,
  RefreshIcon,
  ShuffleIcon,
  StarIcon,
  XCircleIcon,
} from './Icons.tsx';

export interface LearnStudyViewProps {
  setName: string;
  totalDeckCount: number;
  cardsCount: number;
  currentIndex: number;
  currentCard?: FlashcardItem;
  currentProgress: CardLearnRecord;
  categories: readonly string[];
  categoryFilter: string;
  shuffleCards: boolean;
  activeLearnStage: 'mc' | 'write';
  mcOptions: readonly FlashcardItem[];
  selectedMcIdx: number | null;
  userAnswer: string;
  verdict: Verdict | null;
  showHint: boolean;
  showLearnTermsHint: boolean;
  effectiveTermsMode: TermDefinitionsSetting;
  termsModeLabel: string;
  score: { correct: number; total: number };
  glossary?: Record<string, TermDefinition>;
  isStarred: boolean;
  onBackToSets: () => void;
  onOpenSetPage: () => void;
  onChangeCategory: (cat: string) => void;
  onToggleOrder: () => void;
  onReshuffle: () => void;
  onCycleTermsMode: () => void;
  onOpenGlossary: () => void;
  onToggleStage: () => void;
  onToggleHint: () => void;
  onToggleStar: () => void;
  onToggleLearnTermsHint: () => void;
  onSelectMcOption: (idx: number) => void;
  onChangeUserAnswer: (val: string) => void;
  onInsertSnippet: (snippet: string) => void;
  onCheckAnswer: () => void;
  onShowAnswer: () => void;
  onAdvanceToWrite: () => void;
  onPrev: () => void;
  onNext: () => void;
  onEditCard: (card: FlashcardItem) => void;
  onAddCard: () => void;
}

const BUCKET_LABELS: Record<MasteryBucket, string> = {
  new: 'New card',
  learning: 'Still learning',
  almost: 'Almost done',
  mastered: 'Mastered',
};

// Render unified Knowt + Quizlet adaptive Learn mode with mastery pills, 1-4 MC tiles, and recall input.
export const LearnStudyView: React.FC<LearnStudyViewProps> = ({
  setName,
  totalDeckCount,
  cardsCount,
  currentIndex,
  currentCard,
  currentProgress,
  categories,
  categoryFilter,
  shuffleCards,
  activeLearnStage,
  mcOptions,
  selectedMcIdx,
  userAnswer,
  verdict,
  showHint,
  showLearnTermsHint,
  effectiveTermsMode,
  termsModeLabel,
  score,
  glossary,
  isStarred,
  onBackToSets,
  onOpenSetPage,
  onChangeCategory,
  onToggleOrder,
  onReshuffle,
  onCycleTermsMode,
  onOpenGlossary,
  onToggleStage,
  onToggleHint,
  onToggleStar,
  onToggleLearnTermsHint,
  onSelectMcOption,
  onChangeUserAnswer,
  onInsertSnippet,
  onCheckAnswer,
  onShowAnswer,
  onAdvanceToWrite,
  onPrev,
  onNext,
  onEditCard,
  onAddCard,
}) => {
  useEffect((): (() => void) => {
    const onKeyDown = (e: KeyboardEvent): void => {
      const target = e.target as HTMLElement | null;
      const inField = target && ['INPUT', 'TEXTAREA', 'SELECT', 'MATH-FIELD'].includes(target.tagName);
      if (activeLearnStage === 'mc' && !verdict && !inField) {
        const digit = Number.parseInt(e.key, 10);
        if (digit >= 1 && digit <= 4 && digit <= mcOptions.length) {
          e.preventDefault();
          onSelectMcOption(digit - 1);
        }
      } else if (e.key === 'Enter' && verdict && !inField) {
        e.preventDefault();
        onNext();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return (): void => window.removeEventListener('keydown', onKeyDown);
  }, [activeLearnStage, mcOptions.length, onNext, onSelectMcOption, verdict]);

  const progressPct = cardsCount > 0 ? ((currentIndex + 1) / cardsCount) * 100 : 0;
  const bucket = getCardMasteryBucket(currentProgress);
  const checkerKind = currentCard?.checker || 'math';
  const isTextLike = checkerKind === 'text' || checkerKind === 'numeric';

  return (
    <div className="study-workspace">
      <section className="study-header-bar" aria-label="Learn mode controls">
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

          <button
            type="button"
            data-testid="session.terms_mode_toggle"
            className="study-tool-btn"
            onClick={onCycleTermsMode}
          >
            <span>{termsModeLabel}</span>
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
        <section className="overview-card" style={{ alignItems: 'center', textAlign: 'center', padding: 'var(--sz-44) var(--sz-20)' }}>
          <h2 className="card-title">This study set has no cards yet</h2>
          <p className="card-prompt">Add equations or terms to start practicing in Learn mode.</p>
          <button
            type="button"
            data-testid="empty.add_card_btn"
            className="btn-primary"
            onClick={onAddCard}
          >
            Add First Card
          </button>
        </section>
      ) : (
        <>
          <div className="study-progress-wrap">
            <div className="study-meta-row">
              <span>
                Score: {score.correct} / {score.total}
              </span>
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
              aria-label="Learn session progress"
            >
              <div className="progress-bar-fill" style={{ width: `${progressPct}%` }} />
            </div>
          </div>

          <section className="learn-card" aria-label="Learn Interactive Card">
            <div className="learn-card-header">
              <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--sz-8)', flexWrap: 'wrap' }}>
                <span className={`stage-pill ${bucket}`}>
                  <MasteryRingIcon bucket={bucket} size={15} />
                  <span>{BUCKET_LABELS[bucket]}</span>
                </span>
                <span className="deck-tag">{currentCard.category}</span>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--sz-6)', flexWrap: 'wrap' }}>
                {currentCard.hint && (
                  <button
                    type="button"
                    data-testid="learn.hint_btn"
                    className="study-tool-btn"
                    style={{ minHeight: 'var(--sz-36)', fontSize: 'var(--sz-12)' }}
                    onClick={onToggleHint}
                  >
                    <LightbulbIcon size={14} />
                    <span>{showHint ? 'Hide Hint' : 'Get a hint'}</span>
                  </button>
                )}

                <button
                  type="button"
                  data-testid="learn.star_btn"
                  className={`card-action-icon ${isStarred ? 'starred' : ''}`}
                  onClick={onToggleStar}
                  aria-label={isStarred ? 'Unstar card' : 'Star card'}
                >
                  <StarIcon size={17} filled={isStarred} />
                </button>

                <button
                  type="button"
                  data-testid="learn.switch_write_btn"
                  className="study-tool-btn"
                  style={{ minHeight: 'var(--sz-36)', fontSize: 'var(--sz-12)' }}
                  onClick={onToggleStage}
                >
                  {activeLearnStage === 'mc' ? 'Switch to Write Mode' : 'Switch to Multiple Choice'}
                </button>
              </div>
            </div>

            <div className="learn-question-body">
              <h2 className="card-title">
                <MathText text={currentCard.title} />
              </h2>
              <p className="card-prompt" style={{ maxWidth: '100%' }}>
                <MathText text={currentCard.prompt} />
              </p>

              {effectiveTermsMode === 'hint-before-answer' && !isTextLike && (
                <div style={{ marginTop: 'var(--sz-8)' }}>
                  <button
                    type="button"
                    data-testid="learn.terms_hint_btn"
                    className="toolbar-btn"
                    onClick={onToggleLearnTermsHint}
                  >
                    {showLearnTermsHint ? 'Hide Variable Hints' : 'Peek Variables & Definitions'}
                  </button>
                  {showLearnTermsHint && (
                    <div style={{ marginTop: 'var(--sz-8)' }}>
                      <InteractiveEquation
                        latex={currentCard.latexAnswer}
                        cardTerms={currentCard.terms}
                        setGlossary={glossary}
                        hideSymbolsInitially={true}
                      />
                    </div>
                  )}
                </div>
              )}
            </div>

            {showHint && currentCard.hint && (
              <aside className="hint-box" role="note" aria-label="Hint">
                <strong>Hint: </strong>
                <MathText text={currentCard.hint} />
              </aside>
            )}

            {activeLearnStage === 'mc' && mcOptions.length > 0 ? (
              <div aria-label="Multiple Choice Options">
                <div className="mc-stage-header">
                  <span className="input-label">
                    {isTextLike ? 'Choose the matching answer' : 'Choose the matching formula'}
                  </span>
                  <span className="input-helper">Press 1-4 or click</span>
                </div>

                <div className="mc-options-grid">
                  {mcOptions.map((opt, idx): React.ReactElement => {
                    const isPicked = selectedMcIdx === idx;
                    const isTarget =
                      opt.id === currentCard.id || opt.latexAnswer === currentCard.latexAnswer;
                    let optionStateClass = '';
                    if (verdict) {
                      if (isTarget) optionStateClass = 'mc-correct';
                      else if (isPicked) optionStateClass = 'mc-incorrect';
                    }
                    const optIsText =
                      (opt.checker || 'math') === 'text' || (opt.checker || 'math') === 'numeric';

                    return (
                      <button
                        key={opt.id}
                        type="button"
                        data-testid="learn.mc_option" data-key={String(idx)}
                        className={`mc-option-btn ${optionStateClass}`}
                        disabled={!!verdict}
                        onClick={(): void => onSelectMcOption(idx)}
                      >
                        <span className={`mc-option-badge tone-${idx % 4}`}>{idx + 1}</span>
                        <div className="mc-option-math">
                          {optIsText ? (
                            <MathText text={opt.latexAnswer} />
                          ) : (
                            <MathDisplay latex={opt.latexAnswer} display={false} />
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : isTextLike ? (
              <div className="input-container">
                <label htmlFor="learn.answer_input" className="input-label">
                  {checkerKind === 'numeric' ? 'Answer with numeric value & unit' : 'Answer to the best of your ability'}
                </label>
                <input
                  id="learn.answer_input"
                  type="text"
                  data-testid="learn.answer_input"
                  className="math-input"
                  value={userAnswer}
                  onChange={(e): void => onChangeUserAnswer(e.target.value)}
                  placeholder={checkerKind === 'numeric' ? 'e.g. 9.81 m/s^2' : 'Type your answer...'}
                  onKeyDown={(e): void => {
                    if (e.key === 'Enter') onCheckAnswer();
                  }}
                />
              </div>
            ) : (
              <div className="input-container">
                <label htmlFor="math-answer-input" className="input-label">
                  Write the matching equation (LaTeX / ASCII)
                </label>
                <MathLiveField
                  data-testid="learn.answer_input"
                  value={userAnswer}
                  onChange={onChangeUserAnswer}
                  placeholder="e.g. PV = nRT"
                  className="math-input"
                  onKeyDown={(e): void => {
                    if (e.key === 'Enter') onCheckAnswer();
                  }}
                />

                <VirtualMathToolbar onInsert={onInsertSnippet} />

                <div className="preview-card" aria-label="Equation preview">
                  {userAnswer.trim() ? (
                    <MathDisplay latex={userAnswer} display={false} />
                  ) : (
                    <span className="preview-placeholder">Live rendered preview appears here</span>
                  )}
                </div>
              </div>
            )}

            {verdict && (
              <div
                className={`verdict-card ${verdict.correct ? 'correct' : 'incorrect'}`}
                role="alert"
              >
                <div className="verdict-header">
                  {verdict.correct ? <CheckCircleIcon size={20} /> : <XCircleIcon size={20} />}
                  <span>
                    {verdict.via === 'indeterminate'
                      ? 'Inconclusive equivalence'
                      : verdict.correct
                      ? 'Nice work! Correct'
                      : 'Let us review this one'}
                  </span>
                </div>

                {verdict.message && (
                  <p style={{ fontSize: 'var(--sz-14)', color: 'var(--text-secondary)' }}>{verdict.message}</p>
                )}

                <div className="verdict-compare-box">
                  <strong>{isTextLike ? 'Expected Answer:' : 'Target Equation:'}</strong>
                  {isTextLike ? (
                    <div className="card-text-answer">
                      <MathText text={currentCard.latexAnswer} />
                    </div>
                  ) : effectiveTermsMode !== 'off' ? (
                    <InteractiveEquation
                      latex={currentCard.latexAnswer}
                      cardTerms={currentCard.terms}
                      setGlossary={glossary}
                      autoShowTerms={effectiveTermsMode === 'after-answer'}
                      onEditCardTerms={(): void => onEditCard(currentCard)}
                    />
                  ) : (
                    <div className="card-math-hero">
                      <MathDisplay latex={currentCard.latexAnswer} display={false} />
                    </div>
                  )}
                </div>

                {activeLearnStage === 'write' && !verdict.correct && userAnswer && (
                  <div className="verdict-compare-box">
                    <strong>Your Answer:</strong>
                    {isTextLike ? (
                      <div className="card-text-answer">
                        <MathText text={userAnswer} />
                      </div>
                    ) : (
                      <div className="card-math-hero">
                        <MathDisplay latex={userAnswer} display={false} />
                      </div>
                    )}
                  </div>
                )}

                <div className="study-bottom-group">
                  {activeLearnStage === 'mc' && verdict.correct && (
                    <button
                      type="button"
                      data-testid="learn.advance_write_btn"
                      className="btn-secondary"
                      onClick={onAdvanceToWrite}
                    >
                      Now Write This Formula
                    </button>
                  )}
                  <button
                    type="button"
                    data-testid="verdict.continue_btn"
                    className="btn-primary"
                    onClick={onNext}
                  >
                    {verdict.correct ? 'Continue to Next Card' : 'Continue'}
                  </button>
                </div>
              </div>
            )}

            <div className="study-bottom-bar">
              <div className="study-bottom-group">
                <button
                  type="button"
                  data-testid="learn.prev_btn"
                  className="circle-nav-btn"
                  onClick={onPrev}
                  aria-label="Previous card"
                >
                  <ChevronLeftIcon size={18} />
                </button>
                <button
                  type="button"
                  data-testid="learn.next_btn"
                  className="circle-nav-btn"
                  onClick={onNext}
                  aria-label="Next card"
                >
                  <ChevronRightIcon size={18} />
                </button>
              </div>

              {!verdict && (
                <div className="study-bottom-group">
                  <button type="button" data-testid="learn.reveal_btn" className="btn-secondary" onClick={onShowAnswer}>
                    Don&apos;t know?
                  </button>
                  {activeLearnStage === 'write' && (
                    <button
                      type="button"
                      data-testid="learn.check_btn"
                      className="btn-primary"
                      disabled={!userAnswer.trim()}
                      onClick={onCheckAnswer}
                    >
                      Check Answer
                    </button>
                  )}
                </div>
              )}
            </div>
          </section>
        </>
      )}
    </div>
  );
};
