import React, { useEffect, useRef, useState } from 'react';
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
  pendingSelfGrade: boolean;
  selfGradeResult: 'right' | 'wrong' | null;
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
  onSelfGrade: (wasRight: boolean) => void;
  onOverrideCorrect: () => void;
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
  pendingSelfGrade,
  selfGradeResult,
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
  onSelfGrade,
  onOverrideCorrect,
  onAdvanceToWrite,
  onPrev,
  onNext,
  onEditCard,
  onAddCard,
}) => {
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
  const moreBtnRef = useRef<HTMLButtonElement>(null);
  const moreMenuRef = useRef<HTMLDivElement>(null);
  const verdictCardRef = useRef<HTMLDivElement>(null);

  useEffect((): void => {
    if (!verdict || !verdictCardRef.current) return;
    const firstBtn = verdictCardRef.current.querySelector<HTMLButtonElement>('button:not(:disabled)');
    firstBtn?.focus();
  }, [verdict, pendingSelfGrade, selfGradeResult]);

  useEffect((): (() => void) => {
    const onKeyDown = (e: KeyboardEvent): void => {
      const target = e.target as HTMLElement | null;
      const inField = target && ['INPUT', 'TEXTAREA', 'SELECT', 'MATH-FIELD'].includes(target.tagName);
      if (pendingSelfGrade && !inField) {
        const lower = e.key.toLowerCase();
        if (lower === 'r') {
          e.preventDefault();
          onSelfGrade(true);
          return;
        }
        if (lower === 'w') {
          e.preventDefault();
          onSelfGrade(false);
          return;
        }
      }
      if (activeLearnStage === 'mc' && !verdict && !inField) {
        const digit = Number.parseInt(e.key, 10);
        if (digit >= 1 && digit <= 4 && digit <= mcOptions.length) {
          e.preventDefault();
          onSelectMcOption(digit - 1);
        }
      } else if (e.key === 'Enter' && verdict && !pendingSelfGrade && !inField) {
        e.preventDefault();
        onNext();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return (): void => window.removeEventListener('keydown', onKeyDown);
  }, [activeLearnStage, mcOptions.length, onNext, onSelectMcOption, onSelfGrade, pendingSelfGrade, verdict]);

  useEffect((): (() => void) => {
    if (!moreMenuOpen) return () => {};
    const firstItem = moreMenuRef.current?.querySelector<HTMLButtonElement>('[role="menuitem"]');
    firstItem?.focus();
    const handleOutside = (e: MouseEvent): void => {
      if (!moreMenuRef.current?.contains(e.target as Node) && !moreBtnRef.current?.contains(e.target as Node)) {
        setMoreMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return (): void => document.removeEventListener('mousedown', handleOutside);
  }, [moreMenuOpen]);

  const handleMoreMenuKeyDown = (e: React.KeyboardEvent<HTMLDivElement>): void => {
    const items = Array.from(moreMenuRef.current?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]') ?? []);
    if (items.length === 0) return;
    const idx = items.indexOf(document.activeElement as HTMLButtonElement);
    if (e.key === 'Escape') {
      e.preventDefault();
      setMoreMenuOpen(false);
      moreBtnRef.current?.focus();
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      items[(idx + 1) % items.length]?.focus();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      items[(idx - 1 + items.length) % items.length]?.focus();
    }
  };

  const progressPct = cardsCount > 0 ? ((currentIndex + 1) / cardsCount) * 100 : 0;
  const bucket = getCardMasteryBucket(currentProgress);
  const checkerKind = currentCard?.checker || 'math';
  const isTextLike = checkerKind === 'text' || checkerKind === 'numeric';

  return (
    <div className="study-workspace">
      <section className="study-header-bar study-header-learn" aria-label="Learn mode controls">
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
            title="Cycle variable definition display mode"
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

        <span className="study-mobile-progress" aria-label="Card position">
          {cardsCount > 0 ? `${currentIndex + 1} / ${cardsCount}` : '0 / 0'}
        </span>

        <div className="study-more-wrap">
          <button
            ref={moreBtnRef}
            type="button"
            data-testid="study.more_btn"
            className="study-tool-btn"
            aria-haspopup="menu"
            aria-expanded={moreMenuOpen}
            onClick={(): void => setMoreMenuOpen((prev): boolean => !prev)}
            onKeyDown={(e): void => {
              if (e.key === 'Enter' || e.key === 'ArrowDown') {
                e.preventDefault();
                setMoreMenuOpen(true);
              } else if (e.key === 'Escape') {
                setMoreMenuOpen(false);
              }
            }}
          >
            More
          </button>

          {moreMenuOpen && (
            <div ref={moreMenuRef} role="menu" className="study-more-menu" aria-label="Study session options" onKeyDown={handleMoreMenuKeyDown}>
              <button type="button" role="menuitem" data-testid="study.more_order_item" className="study-more-item" onClick={(): void => { onToggleOrder(); setMoreMenuOpen(false); }}>
                {shuffleCards ? 'Order: Shuffled' : 'Order: Ordered'}
              </button>
              {shuffleCards && cardsCount > 1 && (
                <button type="button" role="menuitem" data-testid="study.more_reshuffle_item" className="study-more-item" onClick={(): void => { onReshuffle(); setMoreMenuOpen(false); }}>
                  Reshuffle
                </button>
              )}
              <button type="button" role="menuitem" data-testid="study.more_terms_item" className="study-more-item" onClick={(): void => { onCycleTermsMode(); setMoreMenuOpen(false); }}>
                {termsModeLabel}
              </button>
              <button type="button" role="menuitem" data-testid="study.more_glossary_item" className="study-more-item" onClick={(): void => { onOpenGlossary(); setMoreMenuOpen(false); }}>
                Glossary
              </button>
              <button type="button" role="menuitem" data-testid="study.more_stage_item" className="study-more-item" onClick={(): void => { onToggleStage(); setMoreMenuOpen(false); }}>
                {activeLearnStage === 'mc' ? 'Switch to Write Mode' : 'Switch to Multiple Choice'}
              </button>
              {currentCard && (
                <button type="button" role="menuitem" data-testid="study.more_star_item" className="study-more-item" onClick={(): void => { onToggleStar(); setMoreMenuOpen(false); }}>
                  {isStarred ? 'Unstar card' : 'Star card'}
                </button>
              )}
            </div>
          )}
        </div>
      </section>

      {cardsCount === 0 || !currentCard ? (
        <section className="overview-panel" style={{ alignItems: 'center', textAlign: 'center', padding: 'var(--sz-44) var(--sz-20)' }}>
          <h2 className="study-empty-title">This study set has no cards yet</h2>
          <p className="study-empty-prompt">Add equations or terms to start practicing in Learn mode.</p>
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
          <div className="study-progress-wrap study-progress-learn">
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

          <section className="learn-stage" aria-label="Learn Interactive Card">
            <div className="learn-stage-header">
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
                    onClick={onToggleHint}
                  >
                    <LightbulbIcon size={14} />
                    <span>{showHint ? 'Hide Hint' : 'Get a hint'}</span>
                  </button>
                )}

                <button
                  type="button"
                  data-testid="learn.star_btn"
                  className={`card-action-icon learn-header-desktop-only ${isStarred ? 'starred' : ''}`}
                  onClick={onToggleStar}
                  aria-label={isStarred ? 'Unstar card' : 'Star card'}
                >
                  <StarIcon size={17} filled={isStarred} />
                </button>

                <button
                  type="button"
                  data-testid="learn.switch_write_btn"
                  className="study-tool-btn learn-header-desktop-only"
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

                <div className="preview-formula-box" aria-label="Equation preview">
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
                ref={verdictCardRef}
                className={`verdict-panel ${
                  pendingSelfGrade
                    ? 'pending'
                    : selfGradeResult === 'right' || (selfGradeResult === null && verdict.correct)
                    ? 'correct'
                    : 'incorrect'
                }`}
                role="alert"
              >
                <div className="verdict-header" aria-live="polite">
                  {pendingSelfGrade ? (
                    <BookOpenIcon size={20} />
                  ) : selfGradeResult === 'right' || (selfGradeResult === null && verdict.correct) ? (
                    <CheckCircleIcon size={20} />
                  ) : (
                    <XCircleIcon size={20} />
                  )}
                  <span>
                    {selfGradeResult === 'right'
                      ? 'Marked correct by you'
                      : selfGradeResult === 'wrong'
                      ? 'Marked wrong by you'
                      : pendingSelfGrade
                      ? 'Could not check this one automatically'
                      : verdict.correct
                      ? 'Correct'
                      : 'Not quite'}
                  </span>
                </div>

                {verdict.message && (
                  <p style={{ fontSize: 'var(--sz-14)', color: 'var(--text-secondary)' }}>{verdict.message}</p>
                )}

                {activeLearnStage === 'write' && (pendingSelfGrade || !verdict.correct) && userAnswer && (
                  <div className="verdict-compare-box">
                    <strong>Your Answer:</strong>
                    {isTextLike ? (
                      <div className="flashcard-text-answer">
                        <MathText text={userAnswer} />
                      </div>
                    ) : (
                      <div className="flashcard-math-hero">
                        <MathDisplay latex={userAnswer} display={false} />
                      </div>
                    )}
                  </div>
                )}

                <div className="verdict-compare-box">
                  <strong>{isTextLike ? 'Expected Answer:' : 'Target Equation:'}</strong>
                  {isTextLike ? (
                    <div className="flashcard-text-answer">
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
                    <div className="flashcard-math-hero">
                      <MathDisplay latex={currentCard.latexAnswer} display={false} />
                    </div>
                  )}
                </div>

                <div className="study-bottom-group">
                  {pendingSelfGrade ? (
                    <>
                      <button
                        type="button"
                        data-testid="verdict.self_right_btn"
                        className="btn-primary"
                        onClick={(): void => onSelfGrade(true)}
                      >
                        I was right
                      </button>
                      <button
                        type="button"
                        data-testid="verdict.self_wrong_btn"
                        className="btn-secondary"
                        onClick={(): void => onSelfGrade(false)}
                      >
                        I was wrong
                      </button>
                    </>
                  ) : (
                    <>
                      {activeLearnStage === 'write' &&
                        !verdict.correct &&
                        selfGradeResult === null &&
                        userAnswer.trim().length > 0 &&
                        verdict.message !== 'Revealed answer' && (
                          <button
                            type="button"
                            data-testid="verdict.override_btn"
                            className="btn-secondary"
                            onClick={onOverrideCorrect}
                          >
                            I was right
                          </button>
                        )}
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
                        {selfGradeResult === 'right' || (selfGradeResult === null && verdict.correct)
                          ? 'Continue to Next Card'
                          : 'Continue'}
                      </button>
                    </>
                  )}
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
