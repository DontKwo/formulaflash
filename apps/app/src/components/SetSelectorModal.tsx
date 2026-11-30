import React, { useState, useEffect } from 'react';
import type { FlashcardSet } from '../data/storage.ts';
import { CloseIcon } from './Icons.tsx';

export interface SetSelectorModalProps {
  sets: FlashcardSet[];
  activeSetId: string;
  onSelectSet: (setId: string) => void;
  onCreateSet: (name: string, category: string) => void;
  onDeleteSet?: (setId: string) => void;
  onOpenImport?: () => void;
  onClose: () => void;
}

export const SetSelectorModal: React.FC<SetSelectorModalProps> = ({
  sets,
  activeSetId,
  onSelectSet,
  onCreateSet,
  onDeleteSet,
  onOpenImport,
  onClose,
}) => {
  const [isCreating, setIsCreating] = useState(false);
  const [newName, setNewName] = useState('');
  const [newCategory, setNewCategory] = useState('');

  useEffect((): (() => void) => {
    const handleKeyDown = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return (): void => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  const handleCreate = (): void => {
    if (!newName.trim()) return;
    onCreateSet(newName.trim(), newCategory.trim() || 'General');
    setIsCreating(false);
    setNewName('');
    setNewCategory('');
  };

  return (
    <div
      className="modal-overlay"
      role="dialog"
      aria-modal="true"
      aria-labelledby="set-selector-dialog-title"
      onClick={(e): void => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal-content" style={{ maxWidth: '640px' }}>
        <div className="modal-header">
          <div>
            <h2 id="set-selector-dialog-title" className="modal-title">
              {isCreating ? 'Create New Deck' : 'Your Flashcard Sets'}
            </h2>
            <span className="settings-desc">
              {isCreating
                ? 'Starts with an isolated deck glossary.'
                : 'Select any set to open its study page, or create and import your own sets.'}
            </span>
          </div>
          <button
            type="button"
            data-testid="set-selector-close-btn"
            className="modal-close-btn"
            onClick={onClose}
            aria-label="Close dialog"
          >
            <CloseIcon size={18} />
          </button>
        </div>

        {!isCreating ? (
          <>
            <div className="set-list" role="listbox" aria-label="Deck List">
              {sets.map((set, idx: number): React.ReactElement => {
                const glossaryCount = Object.keys(set.glossary || {}).length;
                return (
                  <div
                    key={set.id}
                    data-testid={`set-selector-item-${idx}`}
                    className={`set-item ${set.id === activeSetId ? 'active' : ''}`}
                    onClick={(): void => {
                      onSelectSet(set.id);
                      onClose();
                    }}
                    role="option"
                    aria-selected={set.id === activeSetId}
                    tabIndex={0}
                    onKeyDown={(e): void => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        onSelectSet(set.id);
                        onClose();
                      }
                    }}
                  >
                    <div>
                      <div className="set-name">{set.name}</div>
                      <div style={{ display: 'flex', gap: '6px', marginTop: '4px', flexWrap: 'wrap' }}>
                        <span className="deck-tag">{set.category}</span>
                        <span className="deck-tag" style={{ opacity: 0.85 }}>
                          {glossaryCount} glossary symbols
                        </span>
                      </div>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <div className="set-count">{set.cards.length} cards</div>
                      {onDeleteSet && sets.length > 1 && (
                        <button
                          type="button"
                          data-testid={`set-selector-delete-${idx}`}
                          className="study-tool-btn danger"
                          aria-label={`Delete ${set.name}`}
                          onClick={(e): void => {
                            e.stopPropagation();
                            onDeleteSet(set.id);
                          }}
                        >
                          Delete
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="modal-actions" style={{ justifyContent: 'space-between', flexWrap: 'wrap' }}>
              <button
                type="button"
                data-testid="set-selector-cancel-btn"
                className="btn-secondary"
                onClick={onClose}
              >
                Close
              </button>
              <div style={{ display: 'flex', gap: '8px', flex: 1, justifyContent: 'flex-end' }}>
                {onOpenImport && (
                  <button
                    type="button"
                    data-testid="set-selector-import-btn"
                    className="btn-secondary"
                    onClick={(): void => {
                      onClose();
                      onOpenImport();
                    }}
                  >
                    Import TSV / CSV
                  </button>
                )}
                <button
                  type="button"
                  data-testid="set-selector-new-btn"
                  className="btn-primary"
                  onClick={(): void => setIsCreating(true)}
                >
                  + New Set
                </button>
              </div>
            </div>
          </>
        ) : (
          <div className="modal-form">
            <div className="input-group">
              <label htmlFor="set-name">Set Name</label>
              <input
                id="set-name"
                data-testid="set-create-name-input"
                type="text"
                value={newName}
                onChange={(e): void => setNewName(e.target.value)}
                placeholder="e.g. Compressible Flow Exam"
                autoFocus
              />
            </div>
            <div className="input-group" style={{ marginTop: '12px' }}>
              <label htmlFor="set-category">Category (Optional)</label>
              <input
                id="set-category"
                data-testid="set-create-category-input"
                type="text"
                value={newCategory}
                onChange={(e): void => setNewCategory(e.target.value)}
                placeholder="e.g. Aerodynamics"
              />
            </div>
            <div className="modal-actions" style={{ marginTop: '20px' }}>
              <button
                type="button"
                data-testid="set-create-back-btn"
                className="btn-secondary"
                onClick={(): void => setIsCreating(false)}
              >
                Back
              </button>
              <button
                type="button"
                data-testid="set-create-submit-btn"
                className="btn-primary"
                onClick={handleCreate}
                disabled={!newName.trim()}
              >
                Create Set
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
