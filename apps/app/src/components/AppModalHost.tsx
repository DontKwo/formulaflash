import React, { Suspense } from 'react';
import type { TermDefinition } from '@formulaflash/core';
import type { FlashcardSet } from '../data/storage.ts';
import type { FlashcardItem } from '../data/sample-deck.ts';
import type { ToastState } from '../state/useFormulaFlashController.ts';
import { SetSelectorModal } from './SetSelectorModal.tsx';
import { SetGlossaryModal } from './SetGlossaryModal.tsx';
import { SettingsModal, type AppSettings } from './SettingsModal.tsx';

const CardCreatorModal = React.lazy(() =>
  import('./CardCreatorModal.tsx').then((m) => ({ default: m.CardCreatorModal }))
);
const ExportStudioModal = React.lazy(() =>
  import('./ExportStudioModal.tsx').then((m) => ({ default: m.ExportStudioModal }))
);
const ImportDeckModal = React.lazy(() =>
  import('./ImportDeckModal.tsx').then((m) => ({ default: m.ImportDeckModal }))
);

export interface AppModalHostProps {
  sets: readonly FlashcardSet[];
  activeSet?: FlashcardSet;
  activeSetId: string;
  fullDeck: readonly FlashcardItem[];
  editingCard?: FlashcardItem;
  settings: AppSettings;
  toast: ToastState | null;
  onDismissToast: () => void;
  showCardCreator: boolean;
  showSetSelector: boolean;
  showImportModal: boolean;
  showGlossaryModal: boolean;
  showSettings: boolean;
  showExportStudio: boolean;
  importInitialText: string;
  onSaveCard: (card: FlashcardItem) => void;
  onBulkAddCards: (cards: FlashcardItem[]) => void;
  onApplyTermToGlossary: (term: TermDefinition) => void;
  onCloseCardCreator: () => void;
  onOpenImport: (initialText?: string) => void;
  onSelectSet: (setId: string) => void;
  onCreateSet: (name: string, category: string) => void;
  onDeleteSet: (setId: string) => void;
  onCloseSetSelector: () => void;
  onCreateSetWithCards: (name: string, category: string, cards: FlashcardItem[], glossary?: Record<string, TermDefinition>) => void;
  onAddCardsToSet: (targetSetId: string, cards: FlashcardItem[]) => void;
  onCloseImport: () => void;
  onSaveSetGlossary: (nextGlossary: Record<string, TermDefinition>) => void;
  onApplyGlossaryDefinitionToCards: (symbol: string, term: TermDefinition) => void;
  onCloseGlossary: () => void;
  onSaveSettings: (next: AppSettings) => void;
  onCloseSettings: () => void;
  onCloseExportStudio: () => void;
  onEditCardById: (cardId: string) => void;
}

/**
 * Coordinates lazy-loaded creation, import, glossary, settings, and PDF export dialogs.
 */
export const AppModalHost: React.FC<AppModalHostProps> = (props) => {
  const { activeSet, activeSetId } = props;
  return (
    <>
      {props.toast && (
        <aside className="toast-container ui-pulse-confirm" role="status" aria-live="polite">
          <span>{props.toast.message}</span>
          {props.toast.onUndo && (
            <button
              type="button"
              data-testid="toast.undo_btn"
              className="toast-btn"
              onClick={(): void => {
                props.toast?.onUndo?.();
                props.onDismissToast();
              }}
            >
              Undo
            </button>
          )}
        </aside>
      )}
      {props.showCardCreator && (
        <Suspense fallback={<div className="modal-loading" role="status">Loading...</div>}>
          <CardCreatorModal
            initialCard={props.editingCard}
            setGlossary={activeSet?.glossary}
            deckName={activeSet?.name}
            onSave={props.onSaveCard}
            onBulkAdd={props.onBulkAddCards}
            onApplyTermToSetGlossary={props.onApplyTermToGlossary}
            onOpenImport={(initial): void => props.onOpenImport(initial || '')}
            onClose={props.onCloseCardCreator}
          />
        </Suspense>
      )}

      {props.showSetSelector && (
        <SetSelectorModal
          sets={[...props.sets]}
          activeSetId={activeSetId}
          onSelectSet={props.onSelectSet}
          onCreateSet={props.onCreateSet}
          onDeleteSet={props.onDeleteSet}
          onOpenImport={(): void => props.onOpenImport('')}
          onClose={props.onCloseSetSelector}
        />
      )}

      {props.showImportModal && (
        <Suspense fallback={<div className="modal-loading" role="status">Loading...</div>}>
          <ImportDeckModal
            activeSetId={activeSetId}
            activeSetName={activeSet?.name || 'Active Set'}
            initialText={props.importInitialText}
            onCreateSetWithCards={props.onCreateSetWithCards}
            onAddCardsToSet={props.onAddCardsToSet}
            onClose={props.onCloseImport}
          />
        </Suspense>
      )}

      {props.showGlossaryModal && activeSet && (
        <SetGlossaryModal
          key={activeSet.id}
          activeSet={activeSet}
          onSaveGlossary={props.onSaveSetGlossary}
          onApplyDefinitionToCards={props.onApplyGlossaryDefinitionToCards}
          onClose={props.onCloseGlossary}
        />
      )}

      {props.showSettings && (
        <SettingsModal
          currentSettings={props.settings}
          onSave={props.onSaveSettings}
          onClose={props.onCloseSettings}
        />
      )}

      {props.showExportStudio && activeSet && (
        <Suspense fallback={<div className="modal-loading" role="status">Loading...</div>}>
          <ExportStudioModal
            activeSet={activeSet}
            onClose={props.onCloseExportStudio}
            onEditCard={props.onEditCardById}
          />
        </Suspense>
      )}
    </>
  );
};
