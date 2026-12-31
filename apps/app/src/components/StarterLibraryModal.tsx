import React, { useEffect, useRef } from 'react';
import { OPTIONAL_DECKS, type StarterDeck } from '@formulaflash/core';
import type { FlashcardSet } from '../data/storage.ts';
import { CloseIcon } from './Icons.tsx';

export interface StarterLibraryModalProps {
  open: boolean;
  sets: readonly FlashcardSet[];
  openerRef: React.RefObject<HTMLButtonElement | null>;
  onAddStarterDeck: (deck: StarterDeck) => void;
  onClose: () => void;
}

/**
 * Displays curated opt-in STEM starter decks with accessible focus trapping.
 */
export const StarterLibraryModal: React.FC<StarterLibraryModalProps> = ({
  open,
  sets,
  openerRef,
  onAddStarterDeck,
  onClose,
}) => {
  const starterDialogRef = useRef<HTMLDivElement>(null);

  useEffect((): (() => void) => {
    if (!open) return () => {};
    const firstBtn = starterDialogRef.current?.querySelector<HTMLElement>('button:not(:disabled)');
    firstBtn?.focus();
    const handleKeyDown = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
        openerRef.current?.focus();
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
  }, [open, onClose, openerRef]);

  if (!open) return null;

  return (
    <div
      className="modal-overlay ui-focus-scrim"
      role="dialog"
      aria-modal="true"
      aria-label="Add a starter deck"
      onMouseDown={(e): void => {
        if (e.target === e.currentTarget) {
          onClose();
          openerRef.current?.focus();
        }
      }}
    >
      <div ref={starterDialogRef} className="modal-content ui-mask-reveal">
        <div className="modal-header">
          <h2 className="modal-title">Add a starter deck</h2>
          <button
            type="button"
            data-testid="home.starter_close_btn"
            className="modal-close-btn"
            aria-label="Close starter library dialog"
            onClick={(): void => {
              onClose();
              openerRef.current?.focus();
            }}
          >
            <CloseIcon size={18} />
          </button>
        </div>
        <div className="starter-library-list ui-rubber-scroll">
          {Object.values(OPTIONAL_DECKS).map((deck, idx): React.ReactElement => {
            const alreadyAdded = sets.some((s): boolean => s.id === deck.id);
            return (
              <div key={deck.id} className="starter-library-row">
                <div>
                  <div className="home-set-title">{deck.title}</div>
                  <div className="home-set-meta">
                    {deck.category} ({deck.cards.length} cards)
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
  );
};
