import React from 'react';
import type { TermDefinition } from '@formulaflash/core';
import { getSuggestionsForSymbol } from '@formulaflash/core';
import { MathDisplay } from '../MathDisplay.tsx';

export interface CardTermsEditorProps {
  latexAnswer: string;
  terms: TermDefinition[];
  staleTerms: TermDefinition[];
  definedCount: number;
  manualSymbolInput: string;
  setManualSymbolInput: (val: string) => void;
  onDetectTerms: () => void;
  onRemoveStaleTerms: () => void;
  onUpdateTerm: (index: number, updated: TermDefinition) => void;
  onMoveTerm: (index: number, direction: 'up' | 'down') => void;
  onRemoveTerm: (index: number) => void;
  onAddManualTerm: () => void;
  onApplyTermToSetGlossary?: (term: TermDefinition) => void;
  deckName?: string;
}

export const CardTermsEditor: React.FC<CardTermsEditorProps> = ({
  latexAnswer,
  terms,
  staleTerms,
  definedCount,
  manualSymbolInput,
  setManualSymbolInput,
  onDetectTerms,
  onRemoveStaleTerms,
  onUpdateTerm,
  onMoveTerm,
  onRemoveTerm,
  onAddManualTerm,
  onApplyTermToSetGlossary,
  deckName,
}) => (
  <div className="settings-section" style={{ border: 'var(--sz-1) solid var(--border)', borderRadius: 'var(--sz-12)', padding: 'var(--sz-12)' }}>
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 'var(--sz-8)' }}>
      <div>
        <span className="settings-section-title" style={{ fontSize: 'var(--sz-14)' }}>Term Definitions</span>
        <div style={{ fontSize: 'var(--sz-12)', color: 'var(--text-secondary)' }}>
          {terms.length > 0 ? `${definedCount} of ${terms.length} terms defined` : 'Define variables and parameters in this formula'}
        </div>
      </div>

      <button
        type="button"
        data-testid="creator.detect_terms_btn"
        className="btn-secondary"
        style={{ minHeight: 'var(--sz-34)', height: 'var(--sz-34)', fontSize: 'var(--sz-13)', padding: '0 var(--sz-12)', flex: 'none' }}
        onClick={onDetectTerms}
        disabled={!latexAnswer.trim()}
      >
        Detect Terms
      </button>
    </div>

    {staleTerms.length > 0 && (
      <div
        style={{
          backgroundColor: 'var(--error-bg)',
          border: 'var(--sz-1) solid var(--error)',
          padding: 'var(--sz-8) var(--sz-12)',
          borderRadius: 'var(--sz-8)',
          marginBottom: 'var(--sz-10)',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
        }}
      >
        <span style={{ fontSize: 'var(--sz-12)', color: 'var(--error)' }}>
          Notice: {staleTerms.length} term(s) absent from current formula: {staleTerms.map((s) => s.symbol).join(', ')}
        </span>
        <button
          type="button"
          data-testid="creator.remove_stale_btn"
          className="btn-secondary"
          style={{ minHeight: 'var(--sz-28)', height: 'var(--sz-28)', fontSize: 'var(--sz-11)', padding: '0 var(--sz-8)', flex: 'none' }}
          onClick={onRemoveStaleTerms}
        >
          Remove Stale
        </button>
      </div>
    )}

    <div
      className="ui-rubber-scroll"
      data-overscroll="contain"
      style={{ overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 'var(--sz-8)', maxHeight: '35vh' }}
    >
      {terms.map((term, idx) => {
        const isDefined = !!term.definition?.trim();
        const suggestions = getSuggestionsForSymbol(term.symbol);

        return (
          <div
            key={idx}
            data-testid="creator.term_row"
            data-key={String(idx)}
            style={{
              padding: 'var(--sz-10)',
              borderRadius: 'var(--sz-8)',
              backgroundColor: 'var(--bg-card-secondary)',
              border: isDefined ? 'var(--sz-1) solid var(--border)' : 'var(--sz-1) solid var(--error)',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 'var(--sz-6)' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--sz-10)' }}>
                <span style={{ fontSize: 'var(--sz-18)', fontWeight: 600, minWidth: 'var(--sz-36)' }}>
                  <MathDisplay latex={term.symbol} display={false} />
                </span>
                {!isDefined && (
                  <span className="deck-tag" style={{ backgroundColor: 'var(--error-bg)', color: 'var(--error)', fontSize: 'var(--sz-11)' }}>
                    Undefined
                  </span>
                )}
              </div>

              <div style={{ display: 'flex', gap: 'var(--sz-4)', alignItems: 'center' }}>
                <button
                  type="button"
                  data-testid="creator.term_up"
                  data-key={String(idx)}
                  className="toolbar-btn"
                  style={{ minHeight: 'var(--sz-32)', height: 'var(--sz-32)', minWidth: 'var(--sz-38)', fontSize: 'var(--sz-12)' }}
                  disabled={idx === 0}
                  onClick={() => onMoveTerm(idx, 'up')}
                  title="Move up"
                >
                  Up
                </button>
                <button
                  type="button"
                  data-testid="creator.term_down"
                  data-key={String(idx)}
                  className="toolbar-btn"
                  style={{ minHeight: 'var(--sz-32)', height: 'var(--sz-32)', minWidth: 'var(--sz-42)', fontSize: 'var(--sz-12)' }}
                  disabled={idx === terms.length - 1}
                  onClick={() => onMoveTerm(idx, 'down')}
                  title="Move down"
                >
                  Down
                </button>
                {onApplyTermToSetGlossary && (
                  <button
                    type="button"
                    data-testid="creator.term_apply_glossary"
                    data-key={String(idx)}
                    className="toolbar-btn"
                    style={{ fontSize: 'var(--sz-11)', padding: '0 var(--sz-8)', minHeight: 'var(--sz-32)', height: 'var(--sz-32)' }}
                    title={`Save definition to ${deckName || 'this deck'} glossary`}
                    onClick={() => onApplyTermToSetGlossary(term)}
                  >
                    Save to Deck Glossary
                  </button>
                )}
                <button
                  type="button"
                  data-testid="creator.term_delete"
                  data-key={String(idx)}
                  className="toolbar-btn"
                  style={{ color: 'var(--error)', minHeight: 'var(--sz-32)', height: 'var(--sz-32)', minWidth: 'var(--sz-32)' }}
                  onClick={() => onRemoveTerm(idx)}
                  title="Remove term"
                >
                  x
                </button>
              </div>
            </div>

            {suggestions.length > 0 && (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--sz-4)', marginBottom: 'var(--sz-6)' }}>
                <span style={{ fontSize: 'var(--sz-11)', color: 'var(--text-secondary)' }}>Suggestions:</span>
                {suggestions.map((sugg, sIdx) => (
                  <button
                    key={sIdx}
                    type="button"
                    data-testid="creator.term_suggestion"
                    data-key={String(idx)}
                    data-key2={String(sIdx)}
                    className="toolbar-btn"
                    style={{ fontSize: 'var(--sz-11)', padding: 'var(--sz-2) var(--sz-6)', height: 'auto', minHeight: 'var(--sz-26)' }}
                    onClick={() =>
                      onUpdateTerm(idx, {
                        ...term,
                        name: sugg.name,
                        definition: sugg.definition,
                        units: sugg.units,
                      })
                    }
                  >
                    {sugg.name}
                  </button>
                ))}
              </div>
            )}

            <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr 1fr', gap: 'var(--sz-8)', marginBottom: 'var(--sz-6)' }}>
              <input
                type="text"
                data-testid="creator.term_name"
                data-key={String(idx)}
                value={term.name || ''}
                onChange={(e) => onUpdateTerm(idx, { ...term, name: e.target.value })}
                placeholder="Full name (e.g. Kinematic viscosity)"
                style={{ fontSize: 'var(--sz-13)', padding: 'var(--sz-6) var(--sz-8)' }}
              />
              <input
                type="text"
                data-testid="creator.term_shortname"
                data-key={String(idx)}
                value={term.shortName || ''}
                onChange={(e) => onUpdateTerm(idx, { ...term, shortName: e.target.value })}
                placeholder="Short cheat label"
                style={{ fontSize: 'var(--sz-13)', padding: 'var(--sz-6) var(--sz-8)' }}
              />
              <input
                type="text"
                data-testid="creator.term_units"
                data-key={String(idx)}
                value={term.units || ''}
                onChange={(e) => onUpdateTerm(idx, { ...term, units: e.target.value })}
                placeholder="Units (e.g. m^2/s)"
                style={{ fontSize: 'var(--sz-13)', padding: 'var(--sz-6) var(--sz-8)' }}
              />
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 'var(--sz-8)' }}>
              <textarea
                data-testid="creator.term_definition"
                data-key={String(idx)}
                value={term.definition || ''}
                onChange={(e) => onUpdateTerm(idx, { ...term, definition: e.target.value })}
                placeholder="Full definition of this quantity..."
                rows={2}
                style={{ fontSize: 'var(--sz-13)', padding: 'var(--sz-6) var(--sz-8)' }}
              />
              <textarea
                data-testid="creator.term_shortdef"
                data-key={String(idx)}
                value={term.shortDefinition || ''}
                onChange={(e) => onUpdateTerm(idx, { ...term, shortDefinition: e.target.value })}
                placeholder="Short cheat sheet definition (optional)..."
                rows={2}
                style={{ fontSize: 'var(--sz-13)', padding: 'var(--sz-6) var(--sz-8)' }}
              />
            </div>
          </div>
        );
      })}
    </div>

    <div style={{ display: 'flex', gap: 'var(--sz-8)', marginTop: 'var(--sz-10)' }}>
      <input
        type="text"
        data-testid="creator.manual_symbol_input"
        value={manualSymbolInput}
        onChange={(e) => setManualSymbolInput(e.target.value)}
        placeholder="Add manual symbol (e.g. \nabla or \partial)"
        style={{ flex: 1, fontSize: 'var(--sz-13)' }}
      />
      <button
        type="button"
        data-testid="creator.add_manual_term_btn"
        className="btn-secondary"
        style={{ minHeight: 'var(--sz-34)', height: 'var(--sz-34)', fontSize: 'var(--sz-13)', padding: '0 var(--sz-12)', flex: 'none' }}
        onClick={onAddManualTerm}
        disabled={!manualSymbolInput.trim()}
      >
        + Add Term
      </button>
    </div>
  </div>
);
