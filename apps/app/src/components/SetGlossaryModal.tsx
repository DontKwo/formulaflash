import React, { useState, useMemo, useEffect } from 'react';
import type { TermDefinition } from '@formulaflash/core';
import { normalizeSymbolKey, getSuggestionsForSymbol, detectFormulaTerms } from '@formulaflash/core';
import { MathDisplay, MathText, UnitText } from './MathDisplay.tsx';
import type { FlashcardSet } from '../data/storage.ts';
import { CloseIcon } from './Icons.tsx';

export interface SetGlossaryModalProps {
  activeSet: FlashcardSet;
  onSaveGlossary: (glossary: Record<string, TermDefinition>) => void;
  onApplyDefinitionToCards: (symbol: string, term: TermDefinition) => void;
  onClose: () => void;
}

export const SetGlossaryModal: React.FC<SetGlossaryModalProps> = ({
  activeSet,
  onSaveGlossary,
  onApplyDefinitionToCards,
  onClose,
}) => {
  const [glossary, setGlossary] = useState<Record<string, TermDefinition>>(() => activeSet.glossary || {});
  const [searchQuery, setSearchQuery] = useState('');
  const [filterUndefinedOnly, setFilterUndefinedOnly] = useState(false);
  const [selectedSymbol, setSelectedSymbol] = useState<string | null>(null);

  useEffect(() => {
    setSelectedSymbol(null);
  }, [activeSet.id]);

  useEffect(() => {
    setGlossary(activeSet.glossary || {});
  }, [activeSet.glossary]);

  const setSymbolStats = useMemo(() => {
    const counts = new Map<string, { symbol: string; count: number; cards: string[] }>();

    for (const card of activeSet.cards) {
      const cardSymbols = new Set<string>();
      if (card.terms && card.terms.length > 0) {
        for (const t of card.terms) {
          cardSymbols.add(t.symbol);
        }
      } else if (card.latexAnswer) {
        for (const sym of detectFormulaTerms(card.latexAnswer)) {
          cardSymbols.add(sym);
        }
      }

      const seenKeys = new Set<string>();
      for (const sym of cardSymbols) {
        const k = normalizeSymbolKey(sym);
        if (seenKeys.has(k)) continue;
        seenKeys.add(k);
        const existing = counts.get(k) || { symbol: sym, count: 0, cards: [] };
        existing.count += 1;
        existing.cards.push(card.title);
        counts.set(k, existing);
      }
    }

    for (const [key, term] of Object.entries(glossary)) {
      const k = normalizeSymbolKey(key);
      if (!counts.has(k)) {
        counts.set(k, { symbol: term.symbol, count: 0, cards: [] });
      }
    }

    return Array.from(counts.values());
  }, [activeSet.cards, glossary]);

  const filteredSymbols = useMemo(() => {
    return setSymbolStats.filter((item) => {
      const term = glossary[normalizeSymbolKey(item.symbol)];
      const hasDef = !!term?.definition?.trim();
      if (filterUndefinedOnly && hasDef) return false;

      if (!searchQuery.trim()) return true;
      const q = searchQuery.toLowerCase();
      return (
        item.symbol.toLowerCase().includes(q) ||
        (term?.name && term.name.toLowerCase().includes(q)) ||
        (term?.shortName && term.shortName.toLowerCase().includes(q)) ||
        (term?.definition && term.definition.toLowerCase().includes(q))
      );
    });
  }, [setSymbolStats, glossary, searchQuery, filterUndefinedOnly]);

  const activeTerm = selectedSymbol ? glossary[normalizeSymbolKey(selectedSymbol)] || { symbol: selectedSymbol } : null;

  const handleUpdateTerm = (updated: TermDefinition): void => {
    const key = normalizeSymbolKey(updated.symbol);
    const next = { ...glossary, [key]: updated };
    setGlossary(next);
    onSaveGlossary(next);
  };

  const handleDeleteTerm = (sym: string): void => {
    const key = normalizeSymbolKey(sym);
    const next = { ...glossary };
    delete next[key];
    setGlossary(next);
    onSaveGlossary(next);
    if (selectedSymbol === sym) setSelectedSymbol(null);
  };

  const suggestions = activeTerm ? getSuggestionsForSymbol(activeTerm.symbol) : [];

  return (
    <div
      className="modal-overlay ui-focus-scrim"
      role="dialog"
      data-testid="glossary.dialog"
      aria-modal="true"
      aria-labelledby="set-glossary-dialog-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal-content ui-mask-reveal" style={{ maxWidth: 'var(--sz-860)', width: '95vw', maxHeight: '90vh' }}>
        <div className="modal-header">
          <div>
            <h2 id="set-glossary-dialog-title" className="modal-title">
              Deck Glossary: {activeSet.name}
            </h2>
            <span className="settings-desc">
              Per-deck symbol glossary isolated to this deck. Changes apply only to "{activeSet.name}".
            </span>
          </div>
          <button
            type="button"
            data-testid="glossary.close_btn"
            className="modal-close-btn"
            onClick={onClose}
            aria-label="Close glossary modal"
          >
            <CloseIcon size={18} />
          </button>
        </div>

        <div style={{ display: 'flex', gap: 'var(--sz-12)', alignItems: 'center', margin: 'var(--sz-4) 0' }}>
          <input
            type="text"
            data-testid="glossary.search_input"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search symbols or definitions in this deck..."
            style={{ flex: 1 }}
          />
          <label style={{ display: 'flex', alignItems: 'center', gap: 'var(--sz-6)', fontSize: 'var(--sz-13)', cursor: 'pointer', whiteSpace: 'nowrap' }}>
            <input
              type="checkbox"
              data-testid="glossary.undefined_filter"
              checked={filterUndefinedOnly}
              onChange={(e) => setFilterUndefinedOnly(e.target.checked)}
            />
            Undefined only
          </label>
        </div>

        <div className="ui-rubber-scroll" data-overscroll="contain" style={{ overflowY: 'auto', display: 'grid', gridTemplateColumns: selectedSymbol ? '1fr 1fr' : '1fr', gap: 'var(--sz-16)', maxHeight: '55vh' }}>
          <div className="set-list" role="listbox" aria-label="Deck Symbols" style={{ maxHeight: 'none', overflowY: 'visible' }}>
            {filteredSymbols.length === 0 ? (
              <div style={{ padding: 'var(--sz-24)', textAlign: 'center', color: 'var(--text-secondary)' }}>
                No symbols defined for this deck yet.
              </div>
            ) : (
              filteredSymbols.map((item, idx) => {
                const term = glossary[normalizeSymbolKey(item.symbol)];
                const isSelected = selectedSymbol === item.symbol;
                return (
                  <div
                    key={item.symbol}
                    data-testid="glossary.item" data-key={String(idx)}
                    className={`set-item ${isSelected ? 'active' : ''}`}
                    role="button"
                    tabIndex={0}
                    onClick={() => setSelectedSymbol(item.symbol)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setSelectedSymbol(item.symbol);
                      }
                    }}
                    style={{ cursor: 'pointer', padding: 'var(--sz-10) var(--sz-14)' }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--sz-12)', minWidth: 0 }}>
                      <div style={{ minWidth: 'var(--sz-52)', maxWidth: 'var(--sz-140)', overflow: 'hidden', flexShrink: 0, fontSize: 'var(--sz-17)', fontWeight: 600 }}>
                        <MathDisplay latex={item.symbol} display={false} />
                      </div>
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontWeight: 600, fontSize: 'var(--sz-14)', display: 'flex', alignItems: 'center', gap: 'var(--sz-6)', flexWrap: 'wrap' }}>
                          {term?.name ? (
                            <MathText text={term.name} />
                          ) : (
                            <span style={{ color: 'var(--error)' }}>Undefined symbol</span>
                          )}
                          {term?.units && term.units !== 'variable' && (
                            <span className="deck-tag" style={{ fontSize: 'var(--sz-12)', padding: 'var(--sz-1) var(--sz-5)' }}>
                              <UnitText text={term.units} />
                            </span>
                          )}
                        </div>
                        <div style={{ fontSize: 'var(--sz-12)', color: 'var(--text-secondary)', maxWidth: 'var(--sz-240)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          <MathText text={term?.definition || 'Click to add definition'} />
                        </div>
                      </div>
                    </div>
                    <div style={{ textAlign: 'right', flexShrink: 0 }}>
                      <span className="deck-tag" style={{ fontSize: 'var(--sz-11)' }}>
                        {item.count} cards
                      </span>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {selectedSymbol && activeTerm && (
            <div className="modal-form" style={{ padding: 'var(--sz-16)', backgroundColor: 'var(--bg-card-secondary)', border: 'var(--sz-1) solid var(--border)', borderRadius: 'var(--sz-12)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <h3 style={{ margin: 0, display: 'flex', alignItems: 'center', gap: 'var(--sz-8)' }}>
                  <span>Edit Symbol:</span>
                  <MathDisplay latex={activeTerm.symbol} display={false} />
                </h3>
                <button
                  type="button"
                  data-testid="glossary.delete_term_btn"
                  className="btn-danger"
                  style={{ minHeight: 'var(--sz-30)', height: 'var(--sz-30)', padding: '0 var(--sz-8)', fontSize: 'var(--sz-12)', flex: 'none' }}
                  onClick={() => handleDeleteTerm(activeTerm.symbol)}
                >
                  Delete
                </button>
              </div>

              {suggestions.length > 0 && (
                <div style={{ marginTop: 'var(--sz-8)' }}>
                  <span style={{ fontSize: 'var(--sz-12)', color: 'var(--text-secondary)' }}>Quick fill:</span>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--sz-6)', marginTop: 'var(--sz-4)' }}>
                    {suggestions.map((sugg, i) => (
                      <button
                        key={i}
                        type="button"
                        data-testid="glossary.suggestion" data-key={String(i)}
                        className="toolbar-btn"
                        style={{ fontSize: 'var(--sz-12)', padding: 'var(--sz-4) var(--sz-8)', height: 'auto', minHeight: 'var(--sz-30)' }}
                        onClick={() =>
                          handleUpdateTerm({
                            ...activeTerm,
                            symbol: activeTerm.symbol,
                            name: sugg.name,
                            definition: sugg.definition,
                            units: sugg.units,
                          })
                        }
                      >
                        <MathText text={sugg.name} />
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="input-group" style={{ marginTop: 'var(--sz-10)' }}>
                <label>Name / Label</label>
                <input
                  type="text"
                  data-testid="glossary.name_input"
                  value={activeTerm.name || ''}
                  onChange={(e) => handleUpdateTerm({ ...activeTerm, name: e.target.value })}
                  placeholder="e.g. Kinematic Viscosity"
                />
              </div>

              <div className="input-group" style={{ marginTop: 'var(--sz-8)' }}>
                <label>Definition</label>
                <textarea
                  data-testid="glossary.definition_input"
                  value={activeTerm.definition || ''}
                  onChange={(e) => handleUpdateTerm({ ...activeTerm, definition: e.target.value })}
                  placeholder="Comprehensive definition..."
                  rows={2}
                />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 'var(--sz-8)', marginTop: 'var(--sz-8)' }}>
                <div className="input-group">
                  <label>Short Label (Cheat Sheet)</label>
                  <input
                    type="text"
                    data-testid="glossary.short_name_input"
                    value={activeTerm.shortName || ''}
                    onChange={(e) => handleUpdateTerm({ ...activeTerm, shortName: e.target.value })}
                    placeholder="e.g. Kin visc"
                  />
                </div>
                <div className="input-group">
                  <label>Units</label>
                  <input
                    type="text"
                    data-testid="glossary.units_input"
                    value={activeTerm.units || ''}
                    onChange={(e) => handleUpdateTerm({ ...activeTerm, units: e.target.value })}
                    placeholder="e.g. m^2/s"
                  />
                </div>
              </div>

              <div className="input-group" style={{ marginTop: 'var(--sz-8)' }}>
                <label>Short Definition (Cheat Sheet)</label>
                <input
                  type="text"
                  data-testid="glossary.short_definition_input"
                  value={activeTerm.shortDefinition || ''}
                  onChange={(e) => handleUpdateTerm({ ...activeTerm, shortDefinition: e.target.value })}
                  placeholder="Concise 3-6 word cheat sheet version"
                />
              </div>

              <div style={{ marginTop: 'var(--sz-12)', display: 'flex', gap: 'var(--sz-8)' }}>
                <button
                  type="button"
                  data-testid="glossary.copy_to_cards_btn"
                  className="btn-secondary"
                  style={{ fontSize: 'var(--sz-12)', padding: 'var(--sz-6) var(--sz-12)', minHeight: 'var(--sz-36)' }}
                  onClick={() => onApplyDefinitionToCards(activeTerm.symbol, activeTerm)}
                >
                  Apply to Cards in This Deck
                </button>
              </div>
            </div>
          )}
        </div>

        <div className="modal-actions" style={{ marginTop: 'var(--sz-8)', justifyContent: 'flex-end' }}>
          <button
            type="button"
            data-testid="glossary.done_btn"
            className="btn-primary"
            style={{ flex: 'none', minWidth: 'var(--sz-120)' }}
            onClick={onClose}
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
