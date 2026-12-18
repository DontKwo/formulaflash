import React, { useState } from 'react';
import type { FlashcardItem } from '../data/sample-deck.ts';
import type { TermDefinition } from '@formulaflash/core';
import { InteractiveEquation } from './InteractiveEquation.tsx';
import { MathDisplay, MathText } from './MathDisplay.tsx';
import { EditIcon, LightbulbIcon, StarIcon, TrashIcon } from './Icons.tsx';

export interface FlashcardViewerProps {
  card: FlashcardItem;
  isFlipped: boolean;
  onFlip: () => void;
  setGlossary?: Record<string, TermDefinition>;
  termDefinitionsMode?: 'off' | 'on-request' | 'after-answer' | 'hint-before-answer';
  onEditTerms?: () => void;
  compact?: boolean;
  isStarred?: boolean;
  onToggleStar?: () => void;
  showCardActions?: boolean;
  onEditCard?: () => void;
  onDeleteCard?: () => void;
}

// Render Quizlet/Knowt tactile 3D flip flashcard with inside-card utility bar and hint pill.
export const FlashcardViewer: React.FC<FlashcardViewerProps> = ({
  card,
  isFlipped,
  onFlip,
  setGlossary,
  termDefinitionsMode = 'on-request',
  onEditTerms,
  compact = false,
  isStarred = false,
  onToggleStar,
  showCardActions = false,
  onEditCard,
  onDeleteCard,
}) => {
  const [showFrontHint, setShowFrontHint] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const checkerKind = card.checker || 'math';
  const isTextOrNumeric = checkerKind === 'text' || checkerKind === 'numeric';
  const showTerms = termDefinitionsMode !== 'off' && !isTextOrNumeric;

  const handleCardPointerUp = (e: React.PointerEvent): void => {
    const target = e.target as HTMLElement | null;
    if (
      target?.closest(
        'button, input, textarea, a, .flashcard-top-bar, .hint-box, .interactive-equation-container, .card-math-hero'
      )
    ) {
      return;
    }
    onFlip();
  };

  return (
    <div className="flashcard-viewer-container">
      <div
        className={`flashcard-inner ${isFlipped ? 'flipped' : ''} ${compact ? 'compact' : ''}`}
        data-testid="flashcard.card_inner"
        onPointerUp={handleCardPointerUp}
      >
        {/* Front Face */}
        <div
          className="flashcard-face flashcard-front"
          aria-hidden={isFlipped}
          style={{ display: isFlipped ? 'none' : 'flex' }}
        >
          <div className="flashcard-top-bar">
            <div className="flashcard-side-label">
              <span>Prompt</span>
              {card.category && <span className="deck-tag">{card.category}</span>}
              {card.hint && (
                <button
                  type="button"
                  data-testid="flashcard.hint_btn"
                  className="study-tool-btn study-hint-pill"
                  onClick={(): void => setShowFrontHint((prev): boolean => !prev)}
                >
                  <LightbulbIcon size={14} />
                  <span>{showFrontHint ? 'Hide Hint' : 'Get a hint'}</span>
                </button>
              )}
            </div>

            <div className="flashcard-top-actions">
              {onToggleStar && (
                <button
                  type="button"
                  data-testid="flashcard.star_btn"
                  className={`study-action-btn ${isStarred ? 'starred' : ''}`}
                  onClick={onToggleStar}
                  aria-label={isStarred ? 'Unstar card' : 'Star card'}
                  title={isStarred ? 'Unstar card' : 'Star card'}
                >
                  <StarIcon size={17} filled={isStarred} />
                </button>
              )}
              {showCardActions && onEditCard && (
                <button
                  type="button"
                  data-testid="study.edit_btn"
                  className="study-action-btn"
                  onClick={onEditCard}
                  aria-label="Edit Card"
                  title="Edit Card"
                >
                  <EditIcon size={17} />
                </button>
              )}
              {showCardActions && onDeleteCard && (
                confirmDelete ? (
                  <>
                    <button
                      type="button"
                      data-testid="study.delete_cancel_btn"
                      className="study-tool-btn study-hint-pill"
                      onClick={(): void => setConfirmDelete(false)}
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      data-testid="study.delete_confirm_btn"
                      className="study-tool-btn danger study-hint-pill"
                      onClick={(): void => {
                        setConfirmDelete(false);
                        onDeleteCard();
                      }}
                    >
                      Delete
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    data-testid="study.delete_btn"
                    className="study-action-btn danger"
                    onClick={(): void => setConfirmDelete(true)}
                    aria-label="Delete Card"
                    title="Delete Card"
                  >
                    <TrashIcon size={17} />
                  </button>
                )
              )}
            </div>
          </div>

          <div className="flashcard-center-stage">
            <h2 className="card-title">
              <MathText text={card.title} />
            </h2>
            <p className="card-prompt">
              <MathText text={card.prompt} />
            </p>

            {showFrontHint && card.hint && (
              <div className="hint-box">
                <strong>Hint: </strong>
                <MathText text={card.hint} />
              </div>
            )}

            {!compact && !isTextOrNumeric && termDefinitionsMode === 'hint-before-answer' && (
              <div style={{ width: '100%', minWidth: 0 }}>
                <InteractiveEquation
                  latex={card.latexAnswer}
                  cardTerms={card.terms}
                  setGlossary={setGlossary}
                  hideSymbolsInitially={true}
                  onEditCardTerms={onEditTerms}
                />
              </div>
            )}
          </div>

          <div className="flashcard-flip-footer">
            {isTextOrNumeric ? 'Click card to flip for answer' : 'Click card to flip for equation'}
          </div>
        </div>

        {/* Back Face */}
        <div
          className="flashcard-face flashcard-back"
          aria-hidden={!isFlipped}
          style={{ display: isFlipped ? 'flex' : 'none' }}
        >
          <div className="flashcard-top-bar">
            <div className="flashcard-side-label">
              <span className="deck-tag">{isTextOrNumeric ? 'Target Answer' : 'Equation'}</span>
              {card.category && <span>{card.category}</span>}
            </div>

            <div className="flashcard-top-actions">
              {onToggleStar && (
                <button
                  type="button"
                  data-testid="flashcard.back_star_btn"
                  className={`study-action-btn ${isStarred ? 'starred' : ''}`}
                  onClick={onToggleStar}
                  aria-label={isStarred ? 'Unstar card' : 'Star card'}
                  title={isStarred ? 'Unstar card' : 'Star card'}
                >
                  <StarIcon size={17} filled={isStarred} />
                </button>
              )}
            </div>
          </div>

          <div className="flashcard-center-stage">
            {isTextOrNumeric ? (
              <div className="flashcard-text-answer" data-testid="flashcard.text_answer">
                <MathText text={card.latexAnswer} />
              </div>
            ) : !compact && showTerms ? (
              <div style={{ width: '100%', minWidth: 0 }}>
                <InteractiveEquation
                  latex={card.latexAnswer}
                  cardTerms={card.terms}
                  setGlossary={setGlossary}
                  autoShowTerms={termDefinitionsMode === 'after-answer'}
                  onEditCardTerms={onEditTerms}
                />
              </div>
            ) : (
              <div className="flashcard-math-hero">
                <MathDisplay latex={card.latexAnswer} display={true} />
              </div>
            )}

            {card.explanation && (
              <div className="flashcard-explanation">
                <strong>Note: </strong>
                <MathText text={card.explanation} />
              </div>
            )}
          </div>

          <div className="flashcard-flip-footer">Click card background to flip back</div>
        </div>
      </div>
      {compact && (
        <button
          type="button"
          className="btn-secondary flashcard-compact-flip-btn"
          data-testid="flashcard.flip_btn"
          aria-pressed={isFlipped}
          onClick={onFlip}
        >
          {isFlipped ? 'Show Front' : 'Flip card'}
        </button>
      )}
    </div>
  );
};
