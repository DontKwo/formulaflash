import React, { useState, useEffect, useRef } from 'react';
import katex from 'katex';
import {
  type TermDefinition,
  detectFormulaTerms,
  diffTerms,
  getSuggestionsForSymbol,
  normalizeSymbolKey,
  parseImportInput,
  resolveCardTerm,
} from '@formulaflash/core';
import type { FlashcardCheckerKind, FlashcardItem } from '../data/sample-deck.ts';
import { safeSetItem } from '../data/safe-storage.ts';
import { MathDisplay } from './MathDisplay.tsx';
import { CloseIcon } from './Icons.tsx';
import { TOOLBAR_CATEGORIES } from './creator/mathToolbarCatalog.ts';
import { CardTermsEditor } from './creator/CardTermsEditor.tsx';
import { CardBulkPasteForm } from './creator/CardBulkPasteForm.tsx';

export interface CardCreatorModalProps {
  onSave: (card: FlashcardItem) => void;
  onClose: () => void;
  initialCard?: FlashcardItem;
  existingCards?: FlashcardItem[];
  onBulkAdd?: (cards: FlashcardItem[]) => void;
  onDeleteCard?: (cardId: string) => void;
  onApplyTermToSetGlossary?: (term: TermDefinition) => void;
  onOpenImport?: (initialText?: string) => void;
  setGlossary?: Record<string, TermDefinition>;
  deckName?: string;
}

const DRAFT_KEY = 'formulaflash_card_creator_draft';

export const CardCreatorModal: React.FC<CardCreatorModalProps> = ({
  onSave,
  onClose,
  initialCard,
  onBulkAdd,
  onApplyTermToSetGlossary,
  onOpenImport,
  setGlossary,
  deckName,
}) => {
  const [activeTab, setActiveTab] = useState<'single' | 'bulk'>('single');
  const [activeCategory, setActiveCategory] = useState<string>('Basics');

  const [title, setTitle] = useState(initialCard?.title || '');
  const [category, setCategory] = useState(initialCard?.category || '');
  const [checker, setChecker] = useState<FlashcardCheckerKind>(initialCard?.checker || 'math');
  const [prompt, setPrompt] = useState(initialCard?.prompt || '');
  const [shortPrompt, setShortPrompt] = useState(initialCard?.shortPrompt || '');
  const [latexAnswer, setLatexAnswer] = useState(initialCard?.latexAnswer || '');
  const [hint, setHint] = useState(initialCard?.hint || '');
  const [cheatSheetNote, setCheatSheetNote] = useState(initialCard?.cheatSheetNote || '');
  const [explanation, setExplanation] = useState(initialCard?.explanation || '');
  const [terms, setTerms] = useState<TermDefinition[]>(initialCard?.terms || []);
  const [manualSymbolInput, setManualSymbolInput] = useState('');

  const [bulkText, setBulkText] = useState('');
  const [bulkDelimiter, setBulkDelimiter] = useState('\t');
  const [validationError, setValidationError] = useState<string | null>(null);

  const mathInputRef = useRef<HTMLTextAreaElement>(null);
  const titleInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (initialCard) return;
    const draft = localStorage.getItem(DRAFT_KEY);
    if (!draft) return;
    try {
      const parsed = JSON.parse(draft);
      if (parsed.title) setTitle(parsed.title);
      if (parsed.category) setCategory(parsed.category);
      if (parsed.prompt) setPrompt(parsed.prompt);
      if (parsed.shortPrompt) setShortPrompt(parsed.shortPrompt);
      if (parsed.latexAnswer) setLatexAnswer(parsed.latexAnswer);
      if (parsed.hint) setHint(parsed.hint);
      if (parsed.cheatSheetNote) setCheatSheetNote(parsed.cheatSheetNote);
      if (parsed.explanation) setExplanation(parsed.explanation);
      if (parsed.terms) setTerms(parsed.terms);
    } catch {
      // Ignore draft parse errors
    }
  }, [initialCard]);

  useEffect(() => {
    if (!initialCard && (title || prompt || latexAnswer)) {
      safeSetItem(
        DRAFT_KEY,
        JSON.stringify({ title, category, prompt, shortPrompt, latexAnswer, hint, cheatSheetNote, explanation, terms })
      );
    }
  }, [title, category, prompt, shortPrompt, latexAnswer, hint, cheatSheetNote, explanation, terms, initialCard]);

  useEffect(() => {
    if (!latexAnswer.trim() || checker !== 'math') {
      setValidationError(null);
      return;
    }
    try {
      katex.renderToString(latexAnswer, { throwOnError: true });
      setValidationError(null);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      setValidationError(msg.replace('KaTeX parse error: ', ''));
    }
  }, [latexAnswer, checker]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  const insertSnippet = (snippet: string): void => {
    const textarea = mathInputRef.current;
    if (!textarea) {
      setLatexAnswer((prev) => prev + snippet);
      return;
    }
    const start = textarea.selectionStart;
    const end = textarea.selectionEnd;
    setLatexAnswer(latexAnswer.substring(0, start) + snippet + latexAnswer.substring(end));
    setTimeout(() => {
      textarea.focus();
      const newPos = start + snippet.length;
      textarea.setSelectionRange(newPos, newPos);
    }, 10);
  };

  const diff = diffTerms(latexAnswer, terms);
  const definedCount = terms.filter((t) => t.definition && t.definition.trim().length > 0).length;

  const handleDetectTerms = (): void => {
    const detected = detectFormulaTerms(latexAnswer);
    const nextTerms: TermDefinition[] = [...terms];
    for (const sym of detected) {
      const k = normalizeSymbolKey(sym);
      if (!nextTerms.some((t) => normalizeSymbolKey(t.symbol) === k)) {
        const deckEntry = resolveCardTerm(sym, undefined, setGlossary);
        const best = deckEntry || getSuggestionsForSymbol(sym)[0];
        nextTerms.push({
          symbol: sym,
          name: best?.name || '',
          shortName: deckEntry?.shortName || '',
          definition: best?.definition || '',
          shortDefinition: deckEntry?.shortDefinition || '',
          units: best?.units || '',
        });
      }
    }
    setTerms(nextTerms);
  };

  const handleAddManualTerm = (): void => {
    const sym = manualSymbolInput.trim();
    if (!sym) return;
    const k = normalizeSymbolKey(sym);
    if (!terms.some((t) => normalizeSymbolKey(t.symbol) === k)) {
      const deckEntry = resolveCardTerm(sym, undefined, setGlossary);
      setTerms([
        ...terms,
        {
          symbol: sym,
          name: deckEntry?.name || '',
          shortName: deckEntry?.shortName || '',
          definition: deckEntry?.definition || '',
          shortDefinition: deckEntry?.shortDefinition || '',
          units: deckEntry?.units || '',
        },
      ]);
      setManualSymbolInput('');
    }
  };

  const handleRemoveTerm = (index: number): void => setTerms(terms.filter((_, i) => i !== index));

  const handleUpdateTerm = (index: number, updated: TermDefinition): void => {
    const next = [...terms];
    next[index] = updated;
    setTerms(next);
  };

  const handleRemoveStaleTerms = (): void => {
    const staleKeys = new Set(diff.stale.map((s) => normalizeSymbolKey(s.symbol)));
    setTerms(terms.filter((t) => !staleKeys.has(normalizeSymbolKey(t.symbol))));
  };

  const handleMoveTerm = (index: number, direction: 'up' | 'down'): void => {
    const newIdx = direction === 'up' ? index - 1 : index + 1;
    if (newIdx < 0 || newIdx >= terms.length) return;
    const next = [...terms];
    const swapped = next[index];
    next[index] = next[newIdx];
    next[newIdx] = swapped;
    setTerms(next);
  };

  const handleSave = (addAnother: boolean = false): void => {
    if (!title.trim() || !prompt.trim() || !latexAnswer.trim()) return;
    onSave({
      id: initialCard?.id || crypto.randomUUID(),
      title: title.trim(),
      category: category.trim() || 'General',
      prompt: prompt.trim(),
      shortPrompt: shortPrompt.trim() || undefined,
      latexAnswer: latexAnswer.trim(),
      hint: hint.trim(),
      cheatSheetNote: cheatSheetNote.trim() || undefined,
      explanation: explanation.trim(),
      terms: terms.length > 0 ? terms : undefined,
      checker,
      tags: initialCard?.tags,
      alternates: initialCard?.alternates,
      discipline: initialCard?.discipline,
    });
    localStorage.removeItem(DRAFT_KEY);

    if (addAnother) {
      setTitle('');
      setPrompt('');
      setShortPrompt('');
      setLatexAnswer('');
      setHint('');
      setCheatSheetNote('');
      setExplanation('');
      setTerms([]);
      titleInputRef.current?.focus();
    } else {
      onClose();
    }
  };

  const handleBulkImport = (): void => {
    if (!bulkText.trim() || !onBulkAdd) return;
    const parsed = parseImportInput(bulkText, {
      delimiter: bulkDelimiter,
      defaultCategory: category.trim() || 'General',
    });
    const created: FlashcardItem[] = parsed.cards.map((c) => ({
      id: crypto.randomUUID(),
      title: c.title,
      prompt: c.prompt,
      shortPrompt: c.shortPrompt,
      latexAnswer: c.latexAnswer,
      category: c.category,
      hint: c.hint,
      cheatSheetNote: c.cheatSheetNote,
      explanation: c.explanation,
      tags: c.tags,
      terms: c.terms,
      checker: c.checker,
    }));
    if (created.length > 0) {
      onBulkAdd(created);
      onClose();
    }
  };

  return (
    <div
      className="modal-overlay ui-focus-scrim"
      role="dialog"
      data-testid="creator.dialog"
      aria-modal="true"
      aria-labelledby="card-creator-dialog-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="modal-content ui-rubber-scroll ui-mask-reveal"
        data-overscroll="contain"
        style={{ overflowY: 'auto', maxWidth: 'var(--sz-760)', width: '95vw', maxHeight: '92vh' }}
      >
        <div className="modal-header">
          <div>
            <h2 id="card-creator-dialog-title" className="modal-title">
              {initialCard ? 'Edit Flashcard' : 'Add Flashcards'}
            </h2>
            {deckName && <span className="settings-desc">Deck: {deckName}</span>}
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--sz-8)' }}>
            <div className="segmented-control" role="group" aria-label="Creation Mode">
              <button
                type="button"
                data-testid="creator.tab_single_btn"
                className={`segmented-btn ${activeTab === 'single' ? 'active' : ''}`}
                onClick={() => setActiveTab('single')}
              >
                Single Card
              </button>
              <button
                type="button"
                data-testid="creator.tab_bulk_btn"
                className={`segmented-btn ${activeTab === 'bulk' ? 'active' : ''}`}
                onClick={() => setActiveTab('bulk')}
              >
                Bulk Paste
              </button>
            </div>

            <button
              type="button"
              data-testid="creator.close_btn"
              className="modal-close-btn"
              onClick={onClose}
              aria-label="Close dialog"
            >
              <CloseIcon size={18} />
            </button>
          </div>
        </div>

        {activeTab === 'single' ? (
          <div className="modal-form" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--sz-14)' }}>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr var(--sz-130)', gap: 'var(--sz-12)' }}>
              <div className="input-group">
                <label htmlFor="creator.title_input">Card Title *</label>
                <input
                  id="creator.title_input"
                  ref={titleInputRef}
                  data-testid="creator.title_input"
                  type="text"
                  value={title}
                  onChange={(e): void => setTitle(e.target.value)}
                  placeholder="e.g. Ideal Gas Law"
                  autoFocus
                />
              </div>

              <div className="input-group">
                <label htmlFor="creator.category_input">Category / Topic</label>
                <input
                  id="creator.category_input"
                  data-testid="creator.category_input"
                  type="text"
                  value={category}
                  onChange={(e): void => setCategory(e.target.value)}
                  placeholder="e.g. Thermodynamics"
                />
              </div>

              <div className="input-group">
                <label htmlFor="creator.checker_select">Checker</label>
                <select
                  id="creator.checker_select"
                  data-testid="creator.checker_select"
                  value={checker}
                  onChange={(e): void => setChecker(e.target.value as FlashcardCheckerKind)}
                >
                  <option value="math">Math</option>
                  <option value="text">Text</option>
                  <option value="numeric">Numeric</option>
                </select>
              </div>
            </div>

            <div className="input-group">
              <label htmlFor="creator.prompt_input">Question / Prompt *</label>
              <textarea
                id="creator.prompt_input"
                data-testid="creator.prompt_input"
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                placeholder="State the equation relating pressure, volume, moles and temperature..."
                rows={2}
              />
            </div>

            <div className="input-group">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <label htmlFor="creator.answer_input">Equation Answer (LaTeX / Math) *</label>
                <span className="input-helper">Live preview updates as you type</span>
              </div>

              <div className="ui-rubber-scroll" data-overscroll="contain" style={{ overflowX: 'auto', display: 'flex', gap: 'var(--sz-4)', marginBottom: 'var(--sz-4)' }}>
                {TOOLBAR_CATEGORIES.map((cat, idx) => (
                  <button
                    key={cat.name}
                    type="button"
                    data-testid="creator.toolbar_cat"
                    data-key={String(idx)}
                    className={`segmented-btn ${activeCategory === cat.name ? 'active' : ''}`}
                    style={{ fontSize: 'var(--sz-12)', padding: 'var(--sz-4) var(--sz-8)', minHeight: 'var(--sz-32)' }}
                    onClick={() => setActiveCategory(cat.name)}
                  >
                    {cat.name}
                  </button>
                ))}
              </div>

              <div className="math-toolbar" role="toolbar" aria-label="Math insertion buttons">
                {TOOLBAR_CATEGORIES.find((c) => c.name === activeCategory)?.items.map((item, idx) => (
                  <button
                    key={item.label}
                    type="button"
                    data-testid="creator.toolbar_item"
                    data-key={String(idx)}
                    className="toolbar-btn"
                    title={item.title}
                    onClick={() => insertSnippet(item.snippet)}
                  >
                    {item.label}
                  </button>
                ))}
              </div>

              <textarea
                id="creator.answer_input"
                data-testid="creator.answer_input"
                ref={mathInputRef}
                value={latexAnswer}
                onChange={(e) => setLatexAnswer(e.target.value)}
                placeholder="e.g. PV = nRT or \frac{1}{2}mv^2"
                rows={3}
                style={{ fontFamily: 'var(--font-mono)', fontSize: 'var(--sz-16)', lineHeight: '1.4', resize: 'vertical' }}
              />

              {validationError && (
                <div style={{ color: 'var(--error)', fontSize: 'var(--sz-13)', display: 'flex', gap: 'var(--sz-6)' }}>
                  <strong>Syntax notice:</strong>
                  <span>{validationError}</span>
                </div>
              )}

              <div className="preview-card" style={{ minHeight: 'var(--sz-56)' }}>
                {latexAnswer.trim() ? (
                  checker === 'text' || checker === 'numeric' ? (
                    <span>{latexAnswer}</span>
                  ) : (
                    <MathDisplay latex={latexAnswer} display={true} />
                  )
                ) : (
                  <span className="preview-placeholder">Live rendered equation preview appears here</span>
                )}
              </div>
            </div>

            <div className="settings-section" style={{ border: 'var(--sz-1) solid var(--border)', borderRadius: 'var(--sz-12)', padding: 'var(--sz-12)', background: 'var(--bg-card-secondary)' }}>
              <span className="settings-section-title" style={{ marginBottom: 'var(--sz-2)' }}>
                Cheat Sheet Summary Fields (Optional Short PDF Text)
              </span>
              <span className="settings-desc" style={{ marginBottom: 'var(--sz-6)' }}>
                Shorter prompt cue and key note shown when generating compact cheat sheets instead of long explanations.
              </span>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 'var(--sz-10)' }}>
                <div className="input-group">
                  <label htmlFor="creator.short_prompt_input">Short Cheat Sheet Prompt / Cue</label>
                  <input
                    id="creator.short_prompt_input"
                    data-testid="creator.short_prompt_input"
                    type="text"
                    value={shortPrompt}
                    onChange={(e) => setShortPrompt(e.target.value)}
                    placeholder="e.g. Ideal gas law (molar)"
                  />
                </div>
                <div className="input-group">
                  <label htmlFor="creator.cheatsheet_note_input">Extra Cheat Sheet Note</label>
                  <input
                    id="creator.cheatsheet_note_input"
                    data-testid="creator.cheatsheet_note_input"
                    type="text"
                    value={cheatSheetNote}
                    onChange={(e) => setCheatSheetNote(e.target.value)}
                    placeholder="e.g. Valid at low density / high T"
                  />
                </div>
              </div>
            </div>

            <CardTermsEditor
              latexAnswer={latexAnswer}
              terms={terms}
              staleTerms={diff.stale}
              definedCount={definedCount}
              manualSymbolInput={manualSymbolInput}
              setManualSymbolInput={setManualSymbolInput}
              onDetectTerms={handleDetectTerms}
              onRemoveStaleTerms={handleRemoveStaleTerms}
              onUpdateTerm={handleUpdateTerm}
              onMoveTerm={handleMoveTerm}
              onRemoveTerm={handleRemoveTerm}
              onAddManualTerm={handleAddManualTerm}
              onApplyTermToSetGlossary={onApplyTermToSetGlossary}
              deckName={deckName}
            />

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 'var(--sz-12)' }}>
              <div className="input-group">
                <label htmlFor="creator.hint_input">Hint (Optional)</label>
                <input
                  id="creator.hint_input"
                  data-testid="creator.hint_input"
                  type="text"
                  value={hint}
                  onChange={(e) => setHint(e.target.value)}
                  placeholder="Optional progressive hint"
                />
              </div>

              <div className="input-group">
                <label htmlFor="creator.explanation_input">Explanation / Derivation (Optional)</label>
                <input
                  id="creator.explanation_input"
                  data-testid="creator.explanation_input"
                  type="text"
                  value={explanation}
                  onChange={(e) => setExplanation(e.target.value)}
                  placeholder="Shown on the back after answering"
                />
              </div>
            </div>

            <div className="modal-actions" style={{ justifyContent: 'space-between', marginTop: 'var(--sz-8)' }}>
              <button type="button" data-testid="creator.cancel_btn" className="btn-secondary" onClick={onClose}>
                Cancel
              </button>

              <div style={{ display: 'flex', gap: 'var(--sz-8)' }}>
                {!initialCard && (
                  <button
                    type="button"
                    data-testid="creator.save_another_btn"
                    className="btn-secondary ui-pulse-confirm"
                    onClick={() => handleSave(true)}
                    disabled={!title.trim() || !prompt.trim() || !latexAnswer.trim()}
                  >
                    Save & Add Another
                  </button>
                )}
                <button
                  type="button"
                  data-testid="creator.save_btn"
                  className="btn-primary ui-pulse-confirm"
                  onClick={() => handleSave(false)}
                  disabled={!title.trim() || !prompt.trim() || !latexAnswer.trim()}
                >
                  {initialCard ? 'Save Changes' : 'Save Card'}
                </button>
              </div>
            </div>
          </div>
        ) : (
          <CardBulkPasteForm
            bulkDelimiter={bulkDelimiter}
            setBulkDelimiter={setBulkDelimiter}
            bulkText={bulkText}
            setBulkText={setBulkText}
            onClose={onClose}
            onOpenImport={onOpenImport}
            onSubmitBulk={handleBulkImport}
          />
        )}
      </div>
    </div>
  );
};
