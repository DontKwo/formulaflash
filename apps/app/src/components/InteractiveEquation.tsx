import React, { useState, useMemo } from 'react';
import type { TermDefinition } from '@formulaflash/core';
import {
  detectFormulaTerms,
  resolveCardTerm,
  normalizeSymbolKey,
} from '@formulaflash/core';
import { MathDisplay, MathText, UnitText } from './MathDisplay.tsx';
import { CloseIcon } from './Icons.tsx';

export interface InteractiveEquationProps {
  latex: string;
  cardTerms?: TermDefinition[];
  setGlossary?: Record<string, TermDefinition>;
  hideSymbolsInitially?: boolean;
  autoShowTerms?: boolean;
  onEditCardTerms?: () => void;
}

export const InteractiveEquation: React.FC<InteractiveEquationProps> = ({
  latex,
  cardTerms,
  setGlossary,
  hideSymbolsInitially = false,
  autoShowTerms = false,
  onEditCardTerms,
}) => {
  const [activeSymbol, setActiveSymbol] = useState<string | null>(null);
  const [showTermsPanel, setShowTermsPanel] = useState(autoShowTerms || hideSymbolsInitially);
  const [symbolsRevealed, setSymbolsRevealed] = useState(!hideSymbolsInitially);

  const detectedSymbols = useMemo(() => {
    return detectFormulaTerms(latex);
  }, [latex]);

  const resolvedTerms = useMemo(() => {
    return detectedSymbols.map((sym) => {
      const resolved = resolveCardTerm(sym, cardTerms, setGlossary);
      return {
        symbol: sym,
        term: resolved || { symbol: sym },
        isDefined: !!resolved?.definition?.trim(),
      };
    });
  }, [detectedSymbols, cardTerms, setGlossary]);

  const activeResolved = useMemo(() => {
    if (!activeSymbol) return null;
    return (
      resolvedTerms.find((r) => normalizeSymbolKey(r.symbol) === normalizeSymbolKey(activeSymbol)) ||
      null
    );
  }, [activeSymbol, resolvedTerms]);

  if (!latex.trim()) return null;

  if (resolvedTerms.length === 0) {
    return (
      <div className="flashcard-math-hero">
        <MathDisplay latex={latex} display={true} />
      </div>
    );
  }

  return (
    <div className="interactive-equation-container">
      {symbolsRevealed ? (
        <div className="interactive-equation-inner">
          <div className="flashcard-math-hero">
            <MathDisplay latex={latex} display={true} />
          </div>

          <div
            className="symbol-chips-bar"
            role="toolbar"
            aria-label="Equation symbols"
          >
            {resolvedTerms.map(({ symbol, term, isDefined }, idx) => {
              const isSelected = activeSymbol === symbol;
              return (
                <button
                  key={idx}
                  type="button"
                  data-testid="term.symbol_chip" data-key={String(idx)}
                  className={`symbol-chip ${isSelected ? 'active' : ''} ${!isDefined ? 'undefined-chip' : ''}`}
                  onClick={() => {
                    setActiveSymbol(activeSymbol === symbol ? null : symbol);
                    setShowTermsPanel(true);
                  }}
                  aria-label={`${symbol}: ${term.name || (isDefined ? 'defined' : 'undefined')}`}
                >
                  <MathDisplay latex={symbol} display={false} />
                  {term.name && (
                    <span className="symbol-chip-label">
                      <MathText text={term.shortName || term.name} />
                    </span>
                  )}
                  {!isDefined && (
                    <span style={{ marginLeft: 'var(--sz-4)', fontSize: 'var(--sz-11)', color: 'var(--error)' }}>
                      ?
                    </span>
                  )}
                </button>
              );
            })}

            <button
              type="button"
              data-testid="interactive.terms_toggle_btn"
              className={`symbol-chip symbol-chip-toggle ${showTermsPanel ? 'active' : ''}`}
              onClick={() => setShowTermsPanel(!showTermsPanel)}
              aria-expanded={showTermsPanel}
            >
              {showTermsPanel ? 'Hide Variables' : `Variables (${resolvedTerms.length})`}
            </button>
          </div>
        </div>
      ) : (
        <div style={{ padding: 'var(--sz-12)', textAlign: 'center' }}>
          <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: 'var(--sz-8)', flexWrap: 'wrap', marginBottom: 'var(--sz-8)' }}>
            <span className="deck-tag">Variables & Definitions (Symbols Hidden)</span>
            <button
              type="button"
              data-testid="interactive.reveal_symbols_btn"
              className="toolbar-btn"
              style={{ fontSize: 'var(--sz-12)', padding: 'var(--sz-4) var(--sz-10)', height: 'var(--sz-32)' }}
              onClick={() => setSymbolsRevealed(true)}
            >
              Reveal Symbols
            </button>
          </div>
        </div>
      )}

      {activeResolved && (
        <aside
          className="term-popover"
          data-testid="term.popover_card"
          role="region"
          aria-label={`Definition for ${activeResolved.symbol}`}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 'var(--sz-8)' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--sz-10)', minWidth: 0, flexWrap: 'wrap' }}>
              {symbolsRevealed && (
                <span style={{ fontSize: 'var(--sz-20)', fontWeight: 700 }}>
                  <MathDisplay latex={activeResolved.symbol} display={false} />
                </span>
              )}
              <div>
                <strong style={{ fontSize: 'var(--sz-15)' }}>
                  <MathText
                    text={
                      activeResolved.term.name ||
                      (activeResolved.isDefined ? 'Named Term' : 'Undefined Symbol')
                    }
                  />
                </strong>
                {activeResolved.term.units && (
                  <span className="deck-tag" style={{ marginLeft: 'var(--sz-8)', fontSize: 'var(--sz-11)' }}>
                    [<UnitText text={activeResolved.term.units} />]
                  </span>
                )}
              </div>
            </div>
            <button
              type="button"
              data-testid="term.popover_close_btn"
              className="modal-close-btn"
              style={{ minHeight: 'var(--sz-32)', height: 'var(--sz-32)', minWidth: 'var(--sz-32)', width: 'var(--sz-32)' }}
              onClick={() => setActiveSymbol(null)}
              aria-label="Close definition"
            >
              <CloseIcon size={15} />
            </button>
          </div>

          <p style={{ margin: 'var(--sz-8) 0 0 0', fontSize: 'var(--sz-14)', lineHeight: 1.5, color: 'var(--text-primary)' }}>
            {activeResolved.term.definition ? (
              <MathText text={activeResolved.term.definition} />
            ) : (
              <span style={{ color: 'var(--text-secondary)', fontStyle: 'italic' }}>
                No definition set for this symbol in this deck yet.{' '}
                {onEditCardTerms && (
                  <button
                    type="button"
                    data-testid="term.popover_define_btn"
                    className="btn-secondary"
                    style={{ fontSize: 'var(--sz-11)', padding: 'var(--sz-2) var(--sz-8)', minHeight: 'var(--sz-26)', height: 'var(--sz-26)', flex: 'none' }}
                    onClick={onEditCardTerms}
                  >
                    Define Now
                  </button>
                )}
              </span>
            )}
          </p>

          {activeResolved.term.note && (
            <div style={{ marginTop: 'var(--sz-6)', fontSize: 'var(--sz-12)', color: 'var(--text-secondary)' }}>
              Note: <MathText text={activeResolved.term.note} />
            </div>
          )}
        </aside>
      )}

      {showTermsPanel && (
        <section
          className="terms-list-panel"
          data-testid="terms.list_panel"
          aria-label="Term definitions list"
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 'var(--sz-10)' }}>
            <span className="settings-section-title" style={{ marginBottom: 0 }}>
              Variables & Parameters
            </span>
            {onEditCardTerms && (
              <button
                type="button"
                data-testid="terms.panel_edit_btn"
                className="btn-secondary"
                style={{ fontSize: 'var(--sz-12)', padding: 'var(--sz-4) var(--sz-10)', minHeight: 'var(--sz-30)', height: 'var(--sz-30)', flex: 'none' }}
                onClick={onEditCardTerms}
              >
                Edit Terms
              </button>
            )}
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--sz-8)' }}>
            {resolvedTerms.map(({ symbol, term, isDefined }, idx) => {
              const isSelected = activeSymbol === symbol;
              return (
                <div
                  key={idx}
                  data-testid="term.panel_row" data-key={String(idx)}
                  className={`term-panel-row ${isSelected ? 'active' : ''}`}
                  onClick={() => setActiveSymbol(isSelected ? null : symbol)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setActiveSymbol(isSelected ? null : symbol);
                    }
                  }}
                >
                  {symbolsRevealed && (
                    <div className="term-panel-symbol">
                      <MathDisplay latex={symbol} display={false} />
                    </div>
                  )}
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--sz-6)', flexWrap: 'wrap' }}>
                      <strong style={{ fontSize: 'var(--sz-13)', color: 'var(--text-primary)' }}>
                        <MathText text={term.name || (isDefined ? 'Named Term' : 'Undefined')} />
                      </strong>
                      {term.units && (
                        <span className="deck-tag" style={{ fontSize: 'var(--sz-12)', padding: 'var(--sz-2) var(--sz-6)' }}>
                          <UnitText text={term.units} />
                        </span>
                      )}
                    </div>
                    <div style={{ fontSize: 'var(--sz-12)', color: 'var(--text-secondary)', marginTop: 'var(--sz-2)' }}>
                      <MathText text={term.definition || 'No definition set'} />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
};
