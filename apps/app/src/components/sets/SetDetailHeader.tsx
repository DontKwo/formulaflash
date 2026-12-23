import React from 'react';
import {
  ArrowLeftIcon,
  BookOpenIcon,
  EditIcon,
  FilePdfIcon,
  PlusIcon,
  TrashIcon,
  UploadIcon,
} from '../Icons.tsx';

export interface SetDetailHeaderProps {
  setName: string;
  setCategory: string;
  totalCards: number;
  pctMastered: number;
  glossaryCount: number;
  canDeleteSet: boolean;
  isEditingMeta: boolean;
  metaName: string;
  metaCategory: string;
  confirmDeleteSet: boolean;
  setIsEditingMeta: (editing: boolean) => void;
  setMetaName: (name: string) => void;
  setMetaCategory: (cat: string) => void;
  setConfirmDeleteSet: (confirm: boolean) => void;
  onStartEditMeta: () => void;
  onSaveMeta: () => void;
  onConfirmDeleteSet: () => void;
  onBack: () => void;
  onAddCard: () => void;
  onOpenGlossary: () => void;
  onOpenExportPdf: () => void;
  onOpenImport: () => void;
}

export const SetDetailHeader: React.FC<SetDetailHeaderProps> = ({
  setName,
  setCategory,
  totalCards,
  pctMastered,
  glossaryCount,
  canDeleteSet,
  isEditingMeta,
  metaName,
  metaCategory,
  confirmDeleteSet,
  setIsEditingMeta,
  setMetaName,
  setMetaCategory,
  setConfirmDeleteSet,
  onStartEditMeta,
  onSaveMeta,
  onConfirmDeleteSet,
  onBack,
  onAddCard,
  onOpenGlossary,
  onOpenExportPdf,
  onOpenImport,
}) => (
  <header className="set-detail-header">
    <div>
      <button type="button" data-testid="set.detail_back_btn" className="set-back-link" onClick={onBack}>
        <ArrowLeftIcon size={15} />
        <span>Back to Library</span>
      </button>
    </div>

    {!isEditingMeta ? (
      <div className="set-title-row">
        <div>
          <h1 className="set-detail-title">{setName}</h1>
          <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--sz-8)', flexWrap: 'wrap', marginTop: 'var(--sz-8)' }}>
            <span className="deck-tag">{setCategory}</span>
            <span className="home-stat-pill">{totalCards} terms</span>
            <span className="home-stat-pill">{pctMastered}% ready</span>
          </div>
        </div>

        <div className="set-utility-bar">
          <button type="button" data-testid="set.detail_edit_meta_btn" className="set-tool-pill" onClick={onStartEditMeta}>
            <EditIcon size={15} />
            <span>Edit Info</span>
          </button>
          <button type="button" data-testid="set.detail_add_card_btn" className="set-tool-pill" onClick={onAddCard}>
            <PlusIcon size={15} />
            <span>Add Card</span>
          </button>
          <button type="button" data-testid="set.detail_glossary_btn" className="set-tool-pill" onClick={onOpenGlossary}>
            <BookOpenIcon size={15} />
            <span>Glossary ({glossaryCount})</span>
          </button>
          <button type="button" data-testid="set.detail_export_pdf_btn" className="set-tool-pill" onClick={onOpenExportPdf}>
            <FilePdfIcon size={15} />
            <span>Export PDF</span>
          </button>
          <button type="button" data-testid="set.detail_import_btn" className="set-tool-pill" onClick={onOpenImport}>
            <UploadIcon size={15} />
            <span>Import</span>
          </button>
          {canDeleteSet && (
            <button
              type="button"
              data-testid="set.detail_delete_btn"
              className="set-tool-pill danger"
              onClick={(): void => setConfirmDeleteSet(true)}
            >
              <TrashIcon size={15} />
              <span>Delete</span>
            </button>
          )}
        </div>
      </div>
    ) : (
      <div className="set-meta-edit-box" role="region" aria-label="Edit Set Metadata">
        <div className="home-create-fields">
          <div className="input-group">
            <label htmlFor="set.detail_meta_name_input">Set Title *</label>
            <input
              id="set.detail_meta_name_input"
              data-testid="set.detail_meta_name_input"
              type="text"
              value={metaName}
              onChange={(e): void => setMetaName(e.target.value)}
              placeholder="Enter set title"
              autoFocus
            />
          </div>
          <div className="input-group">
            <label htmlFor="set.detail_meta_category_input">Subject / Category</label>
            <input
              id="set.detail_meta_category_input"
              data-testid="set.detail_meta_category_input"
              type="text"
              value={metaCategory}
              onChange={(e): void => setMetaCategory(e.target.value)}
              placeholder="e.g. Fluid Dynamics"
            />
          </div>
        </div>
        <div className="home-create-actions">
          <button
            type="button"
            data-testid="set.detail_meta_cancel_btn"
            className="btn-secondary"
            onClick={(): void => setIsEditingMeta(false)}
          >
            Cancel
          </button>
          <button
            type="button"
            data-testid="set.detail_meta_save_btn"
            className="btn-primary"
            disabled={!metaName.trim()}
            onClick={onSaveMeta}
          >
            Save Changes
          </button>
        </div>
      </div>
    )}

    {confirmDeleteSet && canDeleteSet && (
      <div className="set-delete-confirm" role="alertdialog" aria-label="Confirm set deletion">
        <span className="set-delete-confirm-text">
          Delete &ldquo;{setName}&rdquo; ({totalCards} cards)?
        </span>
        <div className="set-delete-confirm-actions">
          <button
            type="button"
            data-testid="set.detail_delete_cancel_btn"
            className="btn-secondary"
            onClick={(): void => setConfirmDeleteSet(false)}
          >
            Cancel
          </button>
          <button type="button" data-testid="set.detail_delete_confirm_btn" className="btn-danger" onClick={onConfirmDeleteSet}>
            Confirm Delete
          </button>
        </div>
      </div>
    )}
  </header>
);
