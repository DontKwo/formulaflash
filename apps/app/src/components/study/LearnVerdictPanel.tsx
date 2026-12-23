import React, { useEffect, useRef } from 'react';
import type { TermDefinition, Verdict } from '@formulaflash/core';
import type { FlashcardItem } from '../../data/sample-deck.ts';
import type { TermDefinitionsSetting } from '../SettingsModal.tsx';
import { InteractiveEquation } from '../InteractiveEquation.tsx';
import { MathDisplay, MathText } from '../MathDisplay.tsx';
import { BookOpenIcon, CheckCircleIcon, XCircleIcon } from '../Icons.tsx';

export interface LearnVerdictPanelProps {
  currentCard: FlashcardItem;
  activeLearnStage: 'mc' | 'write';
  userAnswer: string;
  verdict: Verdict;
  pendingSelfGrade: boolean;
  selfGradeResult: 'right' | 'wrong' | null;
  effectiveTermsMode: TermDefinitionsSetting;
  isTextLike: boolean;
  glossary?: Record<string, TermDefinition>;
  onSelfGrade: (wasRight: boolean) => void;
  onOverrideCorrect: () => void;
  onAdvanceToWrite: () => void;
  onNext: () => void;
  onEditCard: (card: FlashcardItem) => void;
}

export const LearnVerdictPanel: React.FC<LearnVerdictPanelProps> = ({
  currentCard,
  activeLearnStage,
  userAnswer,
  verdict,
  pendingSelfGrade,
  selfGradeResult,
  effectiveTermsMode,
  isTextLike,
  glossary,
  onSelfGrade,
  onOverrideCorrect,
  onAdvanceToWrite,
  onNext,
  onEditCard,
}) => {
  const verdictCardRef = useRef<HTMLDivElement>(null);

  useEffect((): void => {
    if (!verdictCardRef.current) return;
    const firstBtn = verdictCardRef.current.querySelector<HTMLButtonElement>('button:not(:disabled)');
    firstBtn?.focus();
  }, [verdict, pendingSelfGrade, selfGradeResult]);

  const isPositive = selfGradeResult === 'right' || (selfGradeResult === null && verdict.correct);
  const verdictClass = pendingSelfGrade ? 'pending' : isPositive ? 'correct' : 'incorrect';
  const headingLabel =
    selfGradeResult === 'right'
      ? 'Marked correct by you'
      : selfGradeResult === 'wrong'
        ? 'Marked wrong by you'
        : pendingSelfGrade
          ? 'Could not check this one automatically'
          : verdict.correct
            ? 'Correct'
            : 'Not quite';

  return (
    <div ref={verdictCardRef} className={`verdict-panel ${verdictClass}`} role="alert">
      <div className="verdict-header" aria-live="polite">
        {pendingSelfGrade ? (
          <BookOpenIcon size={20} />
        ) : isPositive ? (
          <CheckCircleIcon size={20} />
        ) : (
          <XCircleIcon size={20} />
        )}
        <span>{headingLabel}</span>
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
            <button type="button" data-testid="verdict.self_right_btn" className="btn-primary" onClick={(): void => onSelfGrade(true)}>
              I was right
            </button>
            <button type="button" data-testid="verdict.self_wrong_btn" className="btn-secondary" onClick={(): void => onSelfGrade(false)}>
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
                <button type="button" data-testid="verdict.override_btn" className="btn-secondary" onClick={onOverrideCorrect}>
                  I was right
                </button>
              )}
            {activeLearnStage === 'mc' && verdict.correct && (
              <button type="button" data-testid="learn.advance_write_btn" className="btn-secondary" onClick={onAdvanceToWrite}>
                Now Write This Formula
              </button>
            )}
            <button type="button" data-testid="verdict.continue_btn" className="btn-primary" onClick={onNext}>
              {isPositive ? 'Continue to Next Card' : 'Continue'}
            </button>
          </>
        )}
      </div>
    </div>
  );
};
