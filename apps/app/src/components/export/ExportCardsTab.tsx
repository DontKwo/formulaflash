import React from 'react';
import type { ExportOptions } from '@formulaflash/core';
import type { FlashcardSet } from '../../data/storage.ts';

export interface ExportCardsTabProps {
  filteredCards: FlashcardSet['cards'];
  categories: string[];
  searchQuery: string;
  setSearchQuery: (q: string) => void;
  categoryFilter: string;
  setCategoryFilter: (cat: string) => void;
  options: ExportOptions;
  setOptions: React.Dispatch<React.SetStateAction<ExportOptions>>;
  editingOverrideCardId: string | null;
  setEditingOverrideCardId: (id: string | null) => void;
  onToggleCardSelection: (cardId: string) => void;
  onSelectAll: () => void;
  onSelectNone: () => void;
  onInvertSelection: () => void;
  updateCardOverride: (cardId: string, patch: Record<string, unknown>) => void;
  onClose: () => void;
  onEditCard?: (cardId: string) => void;
}

function triStateToBool(selection: string): boolean | undefined {
  if (selection === 'show') return true;
  if (selection === 'hide') return false;
  return undefined;
}

function boolToTriState(flag: boolean | undefined): string {
  if (flag === true) return 'show';
  if (flag === false) return 'hide';
  return 'inherit';
}

const TriStateGroup: React.FC<{ label: string; children: React.ReactNode }> = ({ label, children }) => (
  <div className="input-group">
    <label>{label}</label>
    {children}
  </div>
);

export const ExportCardsTab: React.FC<ExportCardsTabProps> = ({
  filteredCards,
  categories,
  searchQuery,
  setSearchQuery,
  categoryFilter,
  setCategoryFilter,
  options,
  setOptions,
  editingOverrideCardId,
  setEditingOverrideCardId,
  onToggleCardSelection,
  onSelectAll,
  onSelectNone,
  onInvertSelection,
  updateCardOverride,
  onClose,
  onEditCard,
}) => (
  <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--sz-14)' }}>
    <div style={{ display: 'flex', gap: 'var(--sz-8)', flexWrap: 'wrap' }}>
      <input
        type="search"
        data-testid="cards.filter_search"
        placeholder="Search cards..."
        value={searchQuery}
        onChange={(e) => setSearchQuery(e.target.value)}
        style={{ flex: 1, minWidth: 'var(--sz-150)' }}
      />
      {categories.length > 0 && (
        <select
          data-testid="cards.filter_category"
          aria-label="Filter by category"
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          style={{ flex: 1, minWidth: 'var(--sz-130)' }}
        >
          <option value="all">All Categories</option>
          {categories.map((c) => (
            <option key={c} value={c}>{c}</option>
          ))}
        </select>
      )}
    </div>

    <div style={{ display: 'flex', gap: 'var(--sz-8)', flexWrap: 'wrap' }}>
      <button
        type="button"
        data-testid="cards.select_all_btn"
        className="btn-secondary"
        style={{ flex: 1, minHeight: 'var(--sz-36)', height: 'var(--sz-36)', fontSize: 'var(--sz-13)' }}
        onClick={onSelectAll}
      >
        Select All
      </button>
      <button
        type="button"
        data-testid="cards.select_none_btn"
        className="btn-secondary"
        style={{ flex: 1, minHeight: 'var(--sz-36)', height: 'var(--sz-36)', fontSize: 'var(--sz-13)' }}
        onClick={onSelectNone}
      >
        None
      </button>
      <button
        type="button"
        data-testid="cards.select_invert_btn"
        className="btn-secondary"
        style={{ flex: 1, minHeight: 'var(--sz-36)', height: 'var(--sz-36)', fontSize: 'var(--sz-13)' }}
        onClick={onInvertSelection}
      >
        Invert
      </button>
    </div>

    <div className="input-group">
      <label htmlFor="cards.sort_select">Sort Order</label>
      <select
        id="cards.sort_select"
        data-testid="cards.sort_select"
        value={options.sortOrder}
        onChange={(e) =>
          setOptions((prev) => ({ ...prev, sortOrder: e.target.value as ExportOptions['sortOrder'] }))
        }
      >
        <option value="original">Original Deck Order</option>
        <option value="alphabetical">Alphabetical (by Title)</option>
        <option value="category">Group by Category</option>
        <option value="difficulty">By Difficulty</option>
        <option value="shuffled">Shuffled</option>
      </select>
    </div>

    <div
      className="ui-rubber-scroll"
      data-overscroll="contain"
      style={{
        overflowY: 'auto',
        maxHeight: 'var(--sz-380)',
        border: 'var(--sz-1) solid var(--border)',
        borderRadius: 'var(--sz-8)',
        background: 'var(--bg-card-secondary)',
      }}
      role="list"
      aria-label="Cards List"
    >
      {filteredCards.slice(0, 60).map((card, idx) => {
        const isSelected =
          !options.selectedCardIds.includes('__none__') &&
          (options.selectedCardIds.length === 0 || options.selectedCardIds.includes(card.id));
        const override = options.cardOverrides[card.id];
        const isEditing = editingOverrideCardId === card.id;

        return (
          <div key={card.id} style={{ borderBottom: 'var(--sz-1) solid var(--border)', padding: 'var(--sz-10) var(--sz-12)' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--sz-10)' }}>
              <input
                type="checkbox"
                data-testid="card.select_checkbox"
                data-key={String(idx)}
                checked={isSelected}
                onChange={() => onToggleCardSelection(card.id)}
                aria-label={`Select card ${card.title}`}
                style={{ width: 'var(--sz-20)', height: 'var(--sz-20)' }}
              />
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontWeight: 600, fontSize: 'var(--sz-14)' }}>{card.title}</div>
                <div style={{ fontSize: 'var(--sz-12)', color: 'var(--text-secondary)' }}>{card.category}</div>
              </div>
              <button
                type="button"
                data-testid="card.override_btn"
                data-key={String(idx)}
                className="btn-secondary"
                style={{ minHeight: 'var(--sz-32)', height: 'var(--sz-32)', padding: '0 var(--sz-8)', fontSize: 'var(--sz-12)', flex: 'none' }}
                onClick={() => setEditingOverrideCardId(isEditing ? null : card.id)}
              >
                {isEditing ? 'Close' : 'Overrides'}
              </button>
              {onEditCard && (
                <button
                  type="button"
                  data-testid="card.jump_edit_btn"
                  data-key={String(idx)}
                  className="toolbar-btn"
                  style={{ width: 'var(--sz-44)', height: 'var(--sz-32)', minHeight: 'var(--sz-32)', fontSize: 'var(--sz-11)' }}
                  title="Edit in Card Creator"
                  onClick={() => {
                    onClose();
                    onEditCard(card.id);
                  }}
                >
                  Edit
                </button>
              )}
            </div>

            {isEditing && (
              <div
                data-testid="card.override_drawer"
                data-key={String(idx)}
                style={{
                  marginTop: 'var(--sz-10)',
                  padding: 'var(--sz-10)',
                  background: 'var(--bg-card)',
                  borderRadius: 'var(--sz-8)',
                  border: 'var(--sz-1) solid var(--border)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 'var(--sz-10)',
                }}
              >
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 'var(--sz-8)' }}>
                  <div className="input-group">
                    <label>Custom Title</label>
                    <input
                      type="text"
                      data-testid="card.override_title_input"
                      data-key={String(idx)}
                      value={override?.customTitle ?? ''}
                      placeholder={card.title}
                      onChange={(e) => updateCardOverride(card.id, { customTitle: e.target.value || undefined })}
                    />
                  </div>
                  <div className="input-group">
                    <label>Custom Prompt / Cue</label>
                    <input
                      type="text"
                      data-testid="card.override_prompt_input"
                      data-key={String(idx)}
                      value={override?.replacementPrompt ?? ''}
                      placeholder={card.shortPrompt || card.prompt}
                      onChange={(e) => updateCardOverride(card.id, { replacementPrompt: e.target.value || undefined })}
                    />
                  </div>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 'var(--sz-8)' }}>
                  <div className="input-group">
                    <label>Replacement Formula</label>
                    <input
                      type="text"
                      data-testid="card.override_formula_input"
                      data-key={String(idx)}
                      value={override?.replacementFormula ?? ''}
                      placeholder={card.latexAnswer}
                      onChange={(e) => updateCardOverride(card.id, { replacementFormula: e.target.value || undefined })}
                    />
                  </div>
                  <div className="input-group">
                    <label>Cheat Sheet Note Override</label>
                    <input
                      type="text"
                      data-testid="card.override_cheatnote_input"
                      data-key={String(idx)}
                      value={override?.cheatSheetNote ?? ''}
                      placeholder={card.cheatSheetNote || 'Short note...'}
                      onChange={(e) => updateCardOverride(card.id, { cheatSheetNote: e.target.value || undefined })}
                    />
                  </div>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 'var(--sz-8)' }}>
                  <TriStateGroup label="Title">
                    <select data-testid="card.override_title_select" data-key={String(idx)} aria-label="Override card title visibility" value={boolToTriState(override?.showCardTitle)} onChange={(e) => updateCardOverride(card.id, { showCardTitle: triStateToBool(e.target.value) })}>
                      <option value="inherit">Global</option>
                      <option value="show">Show</option>
                      <option value="hide">Hide</option>
                    </select>
                  </TriStateGroup>
                  <TriStateGroup label="Prompt">
                    <select data-testid="card.override_prompt_select" data-key={String(idx)} aria-label="Override card prompt visibility" value={boolToTriState(override?.showPrompt)} onChange={(e) => updateCardOverride(card.id, { showPrompt: triStateToBool(e.target.value) })}>
                      <option value="inherit">Global</option>
                      <option value="show">Show</option>
                      <option value="hide">Hide</option>
                    </select>
                  </TriStateGroup>
                  <TriStateGroup label="Formula">
                    <select data-testid="card.override_formula_select" data-key={String(idx)} aria-label="Override card formula visibility" value={boolToTriState(override?.showFormula)} onChange={(e) => updateCardOverride(card.id, { showFormula: triStateToBool(e.target.value) })}>
                      <option value="inherit">Global</option>
                      <option value="show">Show</option>
                      <option value="hide">Hide</option>
                    </select>
                  </TriStateGroup>
                  <TriStateGroup label="Terms">
                    <select data-testid="card.override_terms_select" data-key={String(idx)} aria-label="Override card terms visibility" value={boolToTriState(override?.showTerms)} onChange={(e) => updateCardOverride(card.id, { showTerms: triStateToBool(e.target.value) })}>
                      <option value="inherit">Global</option>
                      <option value="show">Show</option>
                      <option value="hide">Hide</option>
                    </select>
                  </TriStateGroup>
                  <TriStateGroup label="Term Names">
                    <select data-testid="card.override_termnames_select" data-key={String(idx)} aria-label="Override card term names visibility" value={boolToTriState(override?.showTermNames)} onChange={(e) => updateCardOverride(card.id, { showTermNames: triStateToBool(e.target.value) })}>
                      <option value="inherit">Global</option>
                      <option value="show">Show</option>
                      <option value="hide">Hide</option>
                    </select>
                  </TriStateGroup>
                  <TriStateGroup label="Term Defs">
                    <select data-testid="card.override_termdefs_select" data-key={String(idx)} aria-label="Override card term definitions visibility" value={boolToTriState(override?.showTermDefinitions)} onChange={(e) => updateCardOverride(card.id, { showTermDefinitions: triStateToBool(e.target.value) })}>
                      <option value="inherit">Global</option>
                      <option value="show">Show</option>
                      <option value="hide">Hide</option>
                    </select>
                  </TriStateGroup>
                </div>

                <div style={{ display: 'flex', gap: 'var(--sz-12)', flexWrap: 'wrap' }}>
                  <label style={{ display: 'flex', alignItems: 'center', gap: 'var(--sz-6)', fontSize: 'var(--sz-12)' }}>
                    <input
                      type="checkbox"
                      data-testid="card.override_span_toggle"
                      data-key={String(idx)}
                      checked={override?.spanAllColumns ?? false}
                      onChange={(e) => updateCardOverride(card.id, { spanAllColumns: e.target.checked })}
                    />
                    Span all columns
                  </label>
                  <label style={{ display: 'flex', alignItems: 'center', gap: 'var(--sz-6)', fontSize: 'var(--sz-12)' }}>
                    <input
                      type="checkbox"
                      data-testid="card.override_break_toggle"
                      data-key={String(idx)}
                      checked={override?.pageBreakBefore ?? false}
                      onChange={(e) => updateCardOverride(card.id, { pageBreakBefore: e.target.checked })}
                    />
                    Page break before
                  </label>
                </div>
              </div>
            )}
          </div>
        );
      })}
    </div>
  </div>
);
