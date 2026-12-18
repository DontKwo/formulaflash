import React, { useState, useMemo, useEffect, useRef } from 'react';
import {
  parseApkgBytes,
  parseImportInput,
  type DetectedCheckerKind,
  type ImportedCardDraft,
  type ImportParseResult,
  type TermDefinition,
} from '@formulaflash/core';
import type { FlashcardItem } from '../data/sample-deck.ts';
import { MathDisplay, MathText } from './MathDisplay.tsx';
import { CloseIcon } from './Icons.tsx';

export interface ImportDeckModalProps {
  activeSetId: string;
  activeSetName: string;
  initialText?: string;
  onCreateSetWithCards: (
    name: string,
    category: string,
    cards: FlashcardItem[],
    glossary?: Record<string, TermDefinition>
  ) => void;
  onAddCardsToSet: (setId: string, cards: FlashcardItem[]) => void;
  onClose: () => void;
}

const DELIMITER_LABELS: Record<string, string> = {
  '\t': 'Tab (TSV)',
  ',': 'Comma (CSV)',
  ';': 'Semicolon (;)',
  '|': 'Pipe (|)',
  ' - ': 'Hyphen ( - )',
};

const CHECKER_CYCLE: DetectedCheckerKind[] = ['math', 'text', 'numeric'];

function nextCheckerKind(current: DetectedCheckerKind): DetectedCheckerKind {
  const idx = CHECKER_CYCLE.indexOf(current);
  return CHECKER_CYCLE[(idx + 1) % CHECKER_CYCLE.length];
}

function formatDetectedBadge(parsed: ImportParseResult): string {
  if (parsed.format === 'flashset') return '.flashset JSON';
  if (parsed.format === 'apkg') return '.apkg Anki Package';
  if (parsed.detectedDelimiter && DELIMITER_LABELS[parsed.detectedDelimiter]) {
    return DELIMITER_LABELS[parsed.detectedDelimiter];
  }
  return 'Auto-detect';
}

export const ImportDeckModal: React.FC<ImportDeckModalProps> = ({
  activeSetId,
  activeSetName,
  initialText = '',
  onCreateSetWithCards,
  onAddCardsToSet,
  onClose,
}) => {
  const [rawText, setRawText] = useState(initialText);
  const [targetMode, setTargetMode] = useState<'new' | 'append'>('new');
  const [newSetName, setNewSetName] = useState('');
  const [newSetCategory, setNewSetCategory] = useState('');
  const [delimiterOverride, setDelimiterOverride] = useState<string>('auto');
  const [swapFrontBack, setSwapFrontBack] = useState(false);
  const [checkerOverrides, setCheckerOverrides] = useState<Record<number, DetectedCheckerKind>>({});
  const [uploadedFileName, setUploadedFileName] = useState<string | null>(null);
  const [apkgParsed, setApkgParsed] = useState<ImportParseResult | null>(null);
  const [binaryError, setBinaryError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect((): (() => void) => {
    const handleKeyDown = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return (): void => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  const parsed = useMemo((): ImportParseResult => {
    if (apkgParsed && !rawText.trim()) {
      return apkgParsed;
    }
    return parseImportInput(rawText, {
      delimiter: delimiterOverride,
      swapFrontBack,
      defaultCategory: newSetCategory.trim() || 'Imported',
    });
  }, [apkgParsed, rawText, delimiterOverride, swapFrontBack, newSetCategory]);

  // Reset per-row checker overrides when parsed input text or delimiter changes.
  useEffect((): void => {
    setCheckerOverrides({});
  }, [rawText, delimiterOverride, swapFrontBack]);

  useEffect((): void => {
    if (parsed.setTitle && !newSetName.trim()) {
      setNewSetName(parsed.setTitle);
    }
    if (parsed.setCategory && parsed.setCategory !== 'Imported' && !newSetCategory.trim()) {
      setNewSetCategory(parsed.setCategory);
    }
  }, [parsed.setTitle, parsed.setCategory, newSetName, newSetCategory]);

  const resolvedRows = useMemo((): Array<{ card: ImportedCardDraft; checker: DetectedCheckerKind }> => {
    return parsed.cards.map((card: ImportedCardDraft, idx: number) => ({
      card,
      checker: checkerOverrides[idx] ?? card.checker,
    }));
  }, [parsed.cards, checkerOverrides]);

  const countsByChecker = useMemo((): { math: number; text: number; numeric: number } => {
    let math = 0;
    let text = 0;
    let numeric = 0;
    for (const row of resolvedRows) {
      if (row.checker === 'math') math++;
      else if (row.checker === 'numeric') numeric++;
      else text++;
    }
    return { math, text, numeric };
  }, [resolvedRows]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>): void => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadedFileName(file.name);
    setBinaryError(null);
    const baseName = file.name.replace(/\.(tsv|csv|txt|flashset|apkg)$/i, '');
    if (!newSetName.trim() && baseName) {
      setNewSetName(baseName);
    }
    if (/\.apkg$/i.test(file.name)) {
      void file.arrayBuffer().then(async (buf: ArrayBuffer): Promise<void> => {
        try {
          const result = await parseApkgBytes(new Uint8Array(buf), {
            defaultCategory: newSetCategory.trim() || 'Imported',
          });
          setRawText('');
          setApkgParsed(result);
        } catch (err: unknown) {
          setApkgParsed(null);
          setBinaryError(err instanceof Error ? err.message : 'Unable to parse .apkg file.');
        }
      });
      return;
    }
    setApkgParsed(null);
    const reader = new FileReader();
    reader.onload = (): void => {
      if (typeof reader.result === 'string') {
        setRawText(reader.result);
      }
    };
    reader.readAsText(file);
  };

  const handleCycleRowChecker = (idx: number, current: DetectedCheckerKind): void => {
    setCheckerOverrides((prev): Record<number, DetectedCheckerKind> => ({
      ...prev,
      [idx]: nextCheckerKind(current),
    }));
  };

  const handleSubmit = (): void => {
    if (resolvedRows.length === 0) return;
    if (targetMode === 'new' && !newSetName.trim()) return;

    const finalCategory = newSetCategory.trim() || parsed.setCategory || 'Imported';
    const items: FlashcardItem[] = resolvedRows.map(
      ({ card, checker }): FlashcardItem => ({
        id: targetMode === 'new' && parsed.format === 'flashset' ? card.id : crypto.randomUUID(),
        title: card.title,
        prompt: card.prompt,
        shortPrompt: card.shortPrompt,
        latexAnswer: card.latexAnswer,
        hint: card.hint,
        cheatSheetNote: card.cheatSheetNote,
        explanation: card.explanation,
        category: card.category === 'Imported' ? finalCategory : card.category,
        tags: card.tags,
        terms: card.terms,
        checker,
      })
    );

    if (targetMode === 'new') {
      onCreateSetWithCards(newSetName.trim(), finalCategory, items, parsed.glossary);
    } else {
      onAddCardsToSet(activeSetId, items);
    }
    onClose();
  };

  const canSubmit = resolvedRows.length > 0 && (targetMode === 'append' || newSetName.trim().length > 0);

  return (
    <div
      className="modal-overlay ui-focus-scrim"
      role="dialog"
      aria-modal="true"
      aria-labelledby="import-deck-dialog-title"
      data-testid="import.deck_modal"
      onClick={(e): void => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal-content import-modal-content ui-mask-reveal">
        <div className="modal-header">
          <div>
            <h2 id="import-deck-dialog-title" className="modal-title">
              Import Deck (Quizlet / Anki / .flashset)
            </h2>
            <span className="settings-desc">
              Paste TSV, CSV, Anki exports, or upload a .flashset file with live equation preview.
            </span>
          </div>
          <button
            type="button"
            data-testid="import.modal_close_btn"
            className="modal-close-btn"
            onClick={onClose}
            aria-label="Close import modal"
          >
            <CloseIcon size={18} />
          </button>
        </div>

        <div className="import-controls-grid">
          <div className="input-group">
            <span className="import-label">Import Target</span>
            <div className="segmented-control" role="group" aria-label="Import target">
              <button
                type="button"
                data-testid="import.target_new_btn"
                className={`segmented-btn ${targetMode === 'new' ? 'active' : ''}`}
                onClick={(): void => setTargetMode('new')}
              >
                Create New Set
              </button>
              <button
                type="button"
                data-testid="import.target_append_btn"
                className={`segmented-btn ${targetMode === 'append' ? 'active' : ''}`}
                onClick={(): void => setTargetMode('append')}
              >
                Append to {activeSetName}
              </button>
            </div>
          </div>

          <div className="input-group">
            <span className="import-label">Upload File (.tsv, .csv, .txt, .flashset, .apkg)</span>
            <div className="import-file-row">
              <input
                ref={fileInputRef}
                type="file"
                accept=".tsv,.csv,.txt,.flashset,.apkg"
                data-testid="import.file_input"
                aria-label="Upload study set file"
                hidden
                onChange={handleFileChange}
              />
              <button
                type="button"
                data-testid="import.file_btn"
                className="btn-secondary import-file-btn"
                onClick={(): void => fileInputRef.current?.click()}
              >
                Choose File...
              </button>
              <span className="settings-desc">
                {uploadedFileName || 'Or paste cards below'}
              </span>
            </div>
          </div>
        </div>

        {targetMode === 'new' && (
          <div className="import-controls-grid">
            <div className="input-group">
              <label htmlFor="import.set_name_input">New Set Title *</label>
              <input
                id="import.set_name_input"
                type="text"
                data-testid="import.set_name_input"
                value={newSetName}
                onChange={(e): void => setNewSetName(e.target.value)}
                placeholder="e.g. Organic Chemistry Exam 1"
              />
            </div>
            <div className="input-group">
              <label htmlFor="import.set_category_input">Subject / Category</label>
              <input
                id="import.set_category_input"
                type="text"
                data-testid="import.set_category_input"
                value={newSetCategory}
                onChange={(e): void => setNewSetCategory(e.target.value)}
                placeholder="e.g. Chemistry"
              />
            </div>
          </div>
        )}

        <div className="import-options-bar">
          <div className="input-group import-delim-group">
            <label htmlFor="import.delimiter_select">
              Delimiter{' '}
              <span className="deck-tag" data-testid="import.detected_badge">
                Detected: {formatDetectedBadge(parsed)}
              </span>
            </label>
            <select
              id="import.delimiter_select"
              data-testid="import.delimiter_select"
              value={delimiterOverride}
              onChange={(e): void => setDelimiterOverride(e.target.value)}
            >
              <option value="auto">Auto-detect</option>
              <option value={'\t'}>Tab (Quizlet / Anki TSV)</option>
              <option value=",">Comma (CSV)</option>
              <option value=";">Semicolon (;)</option>
              <option value="|">Pipe (|)</option>
              <option value=" - ">Hyphen with spaces ( - )</option>
            </select>
          </div>

          <label className="import-swap-label">
            <input
              type="checkbox"
              data-testid="import.swap_toggle"
              checked={swapFrontBack}
              onChange={(e): void => setSwapFrontBack(e.target.checked)}
            />
            <span>Swap Front / Back</span>
          </label>
        </div>

        <div className="input-group">
          <label htmlFor="import.raw_textarea">Paste TSV, CSV, Anki text, or .flashset JSON</label>
          <textarea
            id="import.raw_textarea"
            data-testid="import.raw_textarea"
            value={rawText}
            onChange={(e): void => setRawText(e.target.value)}
            rows={5}
            placeholder={'Ideal Gas Law\tPV = nRT\nAldehyde group (-CHO)\tAldehyde\nGravitational accel\t9.81 m/s^2'}
            style={{ fontFamily: 'var(--font-mono)', fontSize: 'var(--sz-13)' }}
          />
        </div>

        {binaryError && (
          <div className="import-warning-box" role="alert">
            {binaryError}
          </div>
        )}

        {parsed.warnings.length > 0 && (
          <div className="import-warning-box" role="note">
            {parsed.warnings.join(' ')}
          </div>
        )}

        {resolvedRows.length > 0 && (
          <div className="import-preview-section">
            <div className="import-preview-header">
              <span className="settings-section-title" style={{ marginBottom: 0 }}>
                Live Preview ({resolvedRows.length} cards)
              </span>
              <span className="settings-desc" data-testid="import.preview_summary">
                {countsByChecker.math} Math · {countsByChecker.text} Text · {countsByChecker.numeric} Numeric
              </span>
            </div>

            <div className="import-preview-table-wrap">
              <table className="import-preview-table" data-testid="import.preview_table">
                <thead>
                  <tr>
                    <th>Prompt / Front</th>
                    <th>Answer / Back</th>
                    <th>Checker</th>
                  </tr>
                </thead>
                <tbody>
                  {resolvedRows.slice(0, 50).map(({ card, checker }, idx: number): React.ReactElement => (
                    <tr key={card.id}>
                      <td className="import-preview-cell">
                        <MathText text={card.prompt} />
                      </td>
                      <td className="import-preview-cell">
                        {checker === 'math' ? (
                          <MathDisplay latex={card.latexAnswer} display={false} />
                        ) : (
                          <MathText text={card.latexAnswer} />
                        )}
                      </td>
                      <td className="import-preview-checker-cell">
                        <button
                          type="button"
                          data-testid="import.row_checker" data-key={String(idx)}
                          className={`import-checker-pill checker-${checker}`}
                          onClick={(): void => handleCycleRowChecker(idx, checker)}
                          title="Click to switch between Math, Text, and Numeric checker"
                        >
                          {checker === 'math' ? 'Math' : checker === 'numeric' ? 'Numeric' : 'Text'}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        <div className="modal-actions" style={{ justifyContent: 'space-between' }}>
          <button
            type="button"
            data-testid="import.cancel_btn"
            className="btn-secondary"
            onClick={onClose}
          >
            Cancel
          </button>
          <button
            type="button"
            data-testid="import.submit_btn"
            className="btn-primary ui-pulse-confirm"
            disabled={!canSubmit}
            onClick={handleSubmit}
          >
            {targetMode === 'new'
              ? `Create Set & Import ${resolvedRows.length} Cards`
              : `Add ${resolvedRows.length} Cards`}
          </button>
        </div>
      </div>
    </div>
  );
};
