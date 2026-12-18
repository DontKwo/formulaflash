import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  type Card,
  type CardSet,
  type DocumentModel,
  type ExportOptions,
  type ExportPreset,
  DEFAULT_EXPORT_OPTIONS,
  BUILTIN_PRESETS,
  ExportPresetSchema,
  exportFlashset,
  exportFlashsetToUrlFragment,
  layoutWithAutoFit,
  PREVIEW_BORDER,
  PREVIEW_MUTED_TEXT,
  PREVIEW_STRONG_TEXT,
} from '@formulaflash/core';
import type { FlashcardSet } from '../data/storage.ts';
import { downloadTextFile } from '../data/backup.ts';
import { safeSetItem } from '../data/safe-storage.ts';
import { generatePdfAsync, sharePdfNative, type ExportProgress } from '../export/export-platform.ts';
import { MathDisplay } from './MathDisplay.tsx';
import { CloseIcon } from './Icons.tsx';

export interface ExportStudioModalProps {
  activeSet: FlashcardSet;
  onClose: () => void;
  onEditCard?: (cardId: string) => void;
}

type StudioTab = 'cards' | 'layout' | 'content' | 'style' | 'presets';

const STORAGE_KEY_PRESETS = 'formulaflash_export_presets';
const STORAGE_KEY_LAST_USED = 'formulaflash_export_last_used';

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

export const ExportStudioModal: React.FC<ExportStudioModalProps> = ({
  activeSet,
  onClose,
  onEditCard,
}) => {
  const [activeTab, setActiveTab] = useState<StudioTab>('content');

  const [customPresets, setCustomPresets] = useState<ExportPreset[]>(() => {
    try {
      const stored = localStorage.getItem(STORAGE_KEY_PRESETS);
      if (stored) {
        const parsed = JSON.parse(stored);
        if (Array.isArray(parsed)) {
          return parsed.filter((p) => ExportPresetSchema.safeParse(p).success);
        }
      }
    } catch {
      // Ignore
    }
    return [];
  });

  const [options, setOptions] = useState<ExportOptions>(() => {
    try {
      const stored = localStorage.getItem(`${STORAGE_KEY_LAST_USED}_${activeSet.id}`);
      if (stored) {
        const parsed = JSON.parse(stored);
        return { ...DEFAULT_EXPORT_OPTIONS, ...parsed };
      }
    } catch {
      // Ignore
    }
    return { ...DEFAULT_EXPORT_OPTIONS };
  });

  const [isExporting, setIsExporting] = useState(false);
  const [exportProgress, setExportProgress] = useState<ExportProgress | null>(null);
  const [exportSuccess, setExportSuccess] = useState<{ bytes: Uint8Array; filename: string } | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);
  const [shareStatus, setShareStatus] = useState<string | null>(null);
  const cancelRef = useRef<(() => void) | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [editingOverrideCardId, setEditingOverrideCardId] = useState<string | null>(null);
  const [newPresetName, setNewPresetName] = useState('');

  useEffect(() => {
    safeSetItem(`${STORAGE_KEY_LAST_USED}_${activeSet.id}`, JSON.stringify(options));
  }, [options, activeSet.id]);

  const allCards = activeSet.cards || [];

  const filteredCards = useMemo(() => {
    return allCards.filter((card) => {
      const matchesSearch =
        !searchQuery ||
        card.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
        card.prompt?.toLowerCase().includes(searchQuery.toLowerCase()) ||
        card.latexAnswer.toLowerCase().includes(searchQuery.toLowerCase());

      const matchesCategory = categoryFilter === 'all' || card.category === categoryFilter;
      return matchesSearch && matchesCategory;
    });
  }, [allCards, searchQuery, categoryFilter]);

  const categories = useMemo(() => {
    const set = new Set<string>();
    for (const c of allCards) {
      if (c.category) set.add(c.category);
    }
    return Array.from(set);
  }, [allCards]);

  const selectedCount = options.selectedCardIds.includes('__none__')
    ? 0
    : options.selectedCardIds.length === 0
    ? allCards.length
    : options.selectedCardIds.length;

  const handleToggleCardSelection = (cardId: string): void => {
    setOptions((prev) => {
      const baseList = prev.selectedCardIds.includes('__none__')
        ? []
        : prev.selectedCardIds.length === 0
        ? allCards.map((c) => c.id)
        : [...prev.selectedCardIds];

      const next = baseList.includes(cardId)
        ? baseList.filter((id) => id !== cardId)
        : [...baseList, cardId];

      return { ...prev, selectedCardIds: next.length === 0 ? ['__none__'] : next };
    });
  };

  const handleSelectAll = (): void => {
    setOptions((prev) => ({ ...prev, selectedCardIds: [] }));
  };

  const handleSelectNone = (): void => {
    setOptions((prev) => ({ ...prev, selectedCardIds: ['__none__'] }));
  };

  const handleInvertSelection = (): void => {
    setOptions((prev) => {
      const current = new Set(
        prev.selectedCardIds.includes('__none__')
          ? []
          : prev.selectedCardIds.length === 0
          ? allCards.map((c) => c.id)
          : prev.selectedCardIds
      );
      const inverted = allCards.filter((c) => !current.has(c.id)).map((c) => c.id);
      return { ...prev, selectedCardIds: inverted.length === 0 ? ['__none__'] : inverted };
    });
  };

  const updateCardOverride = (cardId: string, patch: Record<string, unknown>): void => {
    setOptions((prev) => ({
      ...prev,
      cardOverrides: {
        ...prev.cardOverrides,
        [cardId]: {
          ...prev.cardOverrides[cardId],
          cardId,
          ...patch,
        },
      },
    }));
  };

  const [debouncedDocModel, setDebouncedDocModel] = useState<DocumentModel>(() =>
    layoutWithAutoFit(activeSet, options)
  );
  const isInitialMount = useRef(true);

  useEffect(() => {
    if (isInitialMount.current) {
      isInitialMount.current = false;
      return;
    }
    const timer = setTimeout(() => {
      const model = layoutWithAutoFit(activeSet, options);
      setDebouncedDocModel(model);
    }, 150);
    return () => clearTimeout(timer);
  }, [activeSet, options]);

  const handleStartExport = (): void => {
    setIsExporting(true);
    setExportProgress({ current: 0, total: debouncedDocModel.pages.length, phase: 'Initializing export' });
    setExportError(null);
    setExportSuccess(null);

    const { cancel } = generatePdfAsync(debouncedDocModel, {
      onProgress: (p) => setExportProgress(p),
      onSuccess: (bytes, filename) => {
        setIsExporting(false);
        setExportSuccess({ bytes, filename });
        sharePdfNative(bytes, filename);
      },
      onError: (err) => {
        setIsExporting(false);
        if (!err.message.includes('cancelled')) {
          setExportError(err.message);
        }
      },
    });

    cancelRef.current = cancel;
  };

  const handleCancelExport = (): void => {
    cancelRef.current?.();
    setIsExporting(false);
  };

  const buildSelectedBundleData = (): { cardSet: CardSet; cards: Card[] } => {
    const selectedSet = new Set(options.selectedCardIds);
    const chosen = selectedSet.has('__none__')
      ? []
      : selectedSet.size === 0
      ? allCards
      : allCards.filter((c) => selectedSet.has(c.id));
    const now = Date.now();
    const cardSet: CardSet = {
      id: activeSet.id,
      title: activeSet.name,
      tags: [],
      createdAt: now,
      updatedAt: now,
      settings: {},
      defaultCardType: 'formula',
      glossary: activeSet.glossary,
      extra: { category: activeSet.category },
    };
    const cards: Card[] = chosen.map((c, idx) => ({
      id: c.id,
      setId: activeSet.id,
      order: idx,
      type: c.checker || 'formula',
      front: [{ t: 'text', v: c.prompt || c.title }],
      back: [{ t: 'math', latex: c.latexAnswer, display: true }],
      answer: {
        checker: c.checker || 'math',
        accepted: [{ content: [{ t: 'math', latex: c.latexAnswer }] }],
        options: {},
      },
      hints: c.hint ? [[{ t: 'text', v: c.hint }]] : [],
      explanation: c.explanation ? [{ t: 'text', v: c.explanation }] : undefined,
      tags: c.tags ?? [],
      starred: false,
      media: [],
      terms: c.terms,
      extra: { title: c.title, shortPrompt: c.shortPrompt, category: c.category },
      createdAt: now,
      updatedAt: now,
    }));
    return { cardSet, cards };
  };

  const handleCopyShareLink = async (): Promise<void> => {
    setShareStatus(null);
    setExportError(null);
    try {
      const { cardSet, cards } = buildSelectedBundleData();
      const baseUrl =
        typeof window !== 'undefined' ? `${window.location.origin}${window.location.pathname}` : '';
      const fragment = await exportFlashsetToUrlFragment(cardSet, cards, baseUrl.length);
      const shareUrl = `${baseUrl}${fragment}`;
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(shareUrl);
        setShareStatus('Share link copied to clipboard.');
      } else {
        setShareStatus(`Share link ready (${shareUrl.length} chars).`);
      }
    } catch (err: unknown) {
      setShareStatus(
        err instanceof Error
          ? err.message
          : 'Deck is too large for a URL link; download a .flashset file instead.'
      );
    }
  };

  const handleDownloadFlashset = (): void => {
    const { cardSet, cards } = buildSelectedBundleData();
    const json = exportFlashset(cardSet, cards);
    const slug = activeSet.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'deck';
    void downloadTextFile(json, `${slug}.flashset`, 'application/json');
  };

  const handleSavePreset = (): void => {
    if (!newPresetName.trim()) return;
    const newPreset: ExportPreset = {
      id: `preset-${Date.now()}`,
      name: newPresetName.trim(),
      version: 1,
      createdAt: Date.now(),
      updatedAt: Date.now(),
      options: { ...options },
    };
    const updated = [...customPresets, newPreset];
    setCustomPresets(updated);
    safeSetItem(STORAGE_KEY_PRESETS, JSON.stringify(updated));
    setNewPresetName('');
  };

  const handleApplyPreset = (preset: ExportPreset): void => {
    setOptions({ ...DEFAULT_EXPORT_OPTIONS, ...preset.options });
  };

  const handleDeletePreset = (id: string): void => {
    const updated = customPresets.filter((p) => p.id !== id);
    setCustomPresets(updated);
    safeSetItem(STORAGE_KEY_PRESETS, JSON.stringify(updated));
  };

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent): void => {
      if (e.key === 'Escape' && !isExporting) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose, isExporting]);

  return (
    <div
      className="export-studio-overlay ui-focus-scrim"
      role="dialog"
      aria-modal="true"
      aria-labelledby="export-studio-title"
      data-testid="export.studio_modal"
    >
      <div className="export-studio-container ui-mask-reveal">
        <header className="export-studio-header">
          <div className="export-studio-title-group">
            <h2 id="export-studio-title" className="modal-title">Export PDF Cheat Sheet</h2>
            <span className="deck-tag" data-testid="export.studio_deck_name">{activeSet.name}</span>
          </div>
          <button
            type="button"
            data-testid="export.studio_close_btn"
            className="modal-close-btn"
            onClick={onClose}
            aria-label="Close Export Studio"
          >
            <CloseIcon size={18} />
          </button>
        </header>

        <div className="export-studio-main">
          {/* Left: Virtualized Preview Pane */}
          <section className="export-studio-preview-pane" aria-label="PDF Live Paged Preview">
            <div className="preview-toolbar">
              <span data-testid="export.studio_counter">
                {selectedCount} of {allCards.length} cards - {debouncedDocModel.pages.length} page
                {debouncedDocModel.pages.length === 1 ? '' : 's'}
              </span>
              {debouncedDocModel.warnings.length > 0 && (
                <span
                  style={{ color: 'var(--warning)', fontWeight: 600, fontSize: 'var(--sz-12)' }}
                  data-testid="export.studio_warning_badge"
                  title={debouncedDocModel.warnings.join(' | ')}
                >
                  Notice: {debouncedDocModel.warnings[0]}
                </span>
              )}
            </div>

            <div className="preview-viewport" data-testid="export.studio_preview_viewport">
              {allCards.length === 0 ? (
                <div style={{ textAlign: 'center', padding: 'var(--sz-40) var(--sz-20)', color: 'var(--text-secondary)' }}>
                  <p>This deck has no cards yet to export.</p>
                </div>
              ) : (
                <>
                  {debouncedDocModel.pages.slice(0, 2).map((page) => {
                  const previewScale = 0.68;
                  const pWidth = page.width * previewScale;
                  const pHeight = page.height * previewScale;

                  return (
                    <div
                      key={`preview-page-${page.pageNumber}`}
                      className="pdf-preview-page"
                      data-testid="export.preview_page" data-key={String(page.pageNumber)}
                      style={{
                        width: `${pWidth}px`,
                        height: `${pHeight}px`,
                        minHeight: `${pHeight}px`,
                      }}
                    >
                      {page.headerFooter.headerLeft && (
                        <div
                          style={{
                            position: 'absolute',
                            top: `${Math.max(4, page.margins.top - 16) * previewScale}px`,
                            left: `${page.margins.left * previewScale}px`,
                            fontSize: `${7.5 * previewScale}px`,
                            color: PREVIEW_MUTED_TEXT,
                          }}
                        >
                          {page.headerFooter.headerLeft}
                        </div>
                      )}

                      {page.headerFooter.headerRight && (
                        <div
                          style={{
                            position: 'absolute',
                            top: `${Math.max(4, page.margins.top - 16) * previewScale}px`,
                            right: `${page.margins.right * previewScale}px`,
                            fontSize: `${7.5 * previewScale}px`,
                            color: PREVIEW_MUTED_TEXT,
                          }}
                        >
                          {page.headerFooter.headerRight}
                        </div>
                      )}

                      {page.boxes.map((box) => {
                        const orderedElements = [
                          ...box.runs.map((r, i) => ({ kind: 'run' as const, y: r.y, key: `r-${i}`, data: r })),
                          ...box.formulas.map((f, i) => ({ kind: 'formula' as const, y: f.y, key: `f-${i}`, data: f })),
                        ].sort((a, b) => a.y - b.y);

                        return (
                          <div
                            key={box.id}
                            data-testid="preview.box" data-key={String(box.id)}
                            style={{
                              position: 'absolute',
                              left: `${box.rect.x * previewScale}px`,
                              top: `${box.rect.y * previewScale}px`,
                              width: `${box.rect.width * previewScale}px`,
                              height: `${box.rect.height * previewScale}px`,
                              backgroundColor: box.backgroundColor || 'transparent',
                              border: box.borderWidth
                                ? `${Math.max(0.5, box.borderWidth * previewScale)}px solid ${box.borderColor || PREVIEW_BORDER}`
                                : 'none',
                              borderRadius: `${(box.borderRadius || 0) * previewScale}px`,
                              padding: `${5 * previewScale}px`,
                              boxSizing: 'border-box',
                              overflow: 'hidden',
                            }}
                          >
                            {orderedElements.map((item) =>
                              item.kind === 'run' ? (
                                <div
                                  key={item.key}
                                  style={{
                                    fontSize: `${item.data.fontSize * previewScale}px`,
                                    fontWeight: item.data.style === 'bold' ? 700 : 400,
                                    fontStyle: item.data.style === 'italic' ? 'italic' : 'normal',
                                    color: item.data.color,
                                    lineHeight: 1.15,
                                    whiteSpace: 'normal',
                                    wordBreak: 'break-word',
                                  }}
                                >
                                  {item.data.text}
                                </div>
                              ) : (
                                <div
                                  key={item.key}
                                  style={{
                                    margin: `${2 * previewScale}px 0`,
                                    fontSize: `${item.data.fontSize * previewScale}px`,
                                    color: PREVIEW_STRONG_TEXT,
                                    maxWidth: '100%',
                                    overflowX: 'hidden',
                                  }}
                                >
                                  <MathDisplay latex={item.data.latex} display={false} />
                                </div>
                              )
                            )}
                          </div>
                        );
                      })}

                      {page.headerFooter.footerLeft && (
                        <div
                          style={{
                            position: 'absolute',
                            bottom: `${Math.max(4, page.margins.bottom - 16) * previewScale}px`,
                            left: `${page.margins.left * previewScale}px`,
                            fontSize: `${7.5 * previewScale}px`,
                            color: PREVIEW_MUTED_TEXT,
                          }}
                        >
                          {page.headerFooter.footerLeft}
                        </div>
                      )}

                      {page.headerFooter.footerRight && (
                        <div
                          style={{
                            position: 'absolute',
                            bottom: `${Math.max(4, page.margins.bottom - 16) * previewScale}px`,
                            right: `${page.margins.right * previewScale}px`,
                            fontSize: `${7.5 * previewScale}px`,
                            color: PREVIEW_MUTED_TEXT,
                          }}
                        >
                          {page.headerFooter.footerRight}
                        </div>
                      )}
                    </div>
                  );
                })}
                  {debouncedDocModel.pages.length > 2 && (
                    <div style={{ textAlign: 'center', padding: 'var(--sz-8)', fontSize: 'var(--sz-12)', color: 'var(--text-secondary)' }}>
                      Showing live preview of first 2 pages ({debouncedDocModel.pages.length} total pages in full PDF).
                    </div>
                  )}
                </>
              )}
            </div>
          </section>

          {/* Right: Controls Pane */}
          <section className="export-studio-controls-pane" aria-label="Customization Controls">
            <div className="studio-tabs" role="tablist" aria-label="Studio Options Tabs">
              <button
                type="button"
                role="tab"
                data-testid="studio.tab_content"
                aria-selected={activeTab === 'content'}
                className={`studio-tab-btn ${activeTab === 'content' ? 'active' : ''}`}
                onClick={() => setActiveTab('content')}
              >
                Content
              </button>
              <button
                type="button"
                role="tab"
                data-testid="studio.tab_cards"
                aria-selected={activeTab === 'cards'}
                className={`studio-tab-btn ${activeTab === 'cards' ? 'active' : ''}`}
                onClick={() => setActiveTab('cards')}
              >
                Cards
              </button>
              <button
                type="button"
                role="tab"
                data-testid="studio.tab_layout"
                aria-selected={activeTab === 'layout'}
                className={`studio-tab-btn ${activeTab === 'layout' ? 'active' : ''}`}
                onClick={() => setActiveTab('layout')}
              >
                Layout
              </button>
              <button
                type="button"
                role="tab"
                data-testid="studio.tab_style"
                aria-selected={activeTab === 'style'}
                className={`studio-tab-btn ${activeTab === 'style' ? 'active' : ''}`}
                onClick={() => setActiveTab('style')}
              >
                Style
              </button>
              <button
                type="button"
                role="tab"
                data-testid="studio.tab_presets"
                aria-selected={activeTab === 'presets'}
                className={`studio-tab-btn ${activeTab === 'presets' ? 'active' : ''}`}
                onClick={() => setActiveTab('presets')}
              >
                Presets
              </button>
            </div>

            <div className="studio-tab-content">
              {/* Tab 1: Content */}
              {activeTab === 'content' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--sz-16)' }}>
                  <div className="input-group">
                    <label htmlFor="content.layout_mode_select">Card Layout Mode</label>
                    <select
                      id="content.layout_mode_select"
                      data-testid="content.layout_mode_select"
                      value={options.cardLayoutMode}
                      onChange={(e) =>
                        setOptions((prev) => ({
                          ...prev,
                          cardLayoutMode: e.target.value as ExportOptions['cardLayoutMode'],
                        }))
                      }
                    >
                      <option value="prompt-and-formula">Prompt + Formula (Study Reference)</option>
                      <option value="answer-key">Answer Key (Compact Title + Formula + Key Note)</option>
                      <option value="formula-only">Formula-Only (Minimal Reference)</option>
                    </select>
                  </div>

                  <div className="settings-group">
                    <div className="settings-row">
                      <div className="settings-label-group">
                        <span id="label-only-formulas" className="settings-label">Only Show Formulas</span>
                        <span className="settings-desc">Hide titles, prompts, and notes globally; optionally keep terms below.</span>
                      </div>
                      <label className="switch">
                        <input
                          type="checkbox"
                          data-testid="content.only_formulas_toggle"
                          aria-labelledby="label-only-formulas"
                          checked={options.onlyShowFormulas}
                          onChange={(e) => setOptions((prev) => ({ ...prev, onlyShowFormulas: e.target.checked }))}
                        />
                        <span className="switch-slider" />
                      </label>
                    </div>

                    <div className="settings-row">
                      <div className="settings-label-group">
                        <span id="label-use-cheatsheet" className="settings-label">Use Shorter "Cheat Sheet" Versions</span>
                        <span className="settings-desc">Prefer concise cheat-sheet cues, notes, and short variable labels/definitions.</span>
                      </div>
                      <label className="switch">
                        <input
                          type="checkbox"
                          data-testid="content.use_cheatsheet_toggle"
                          aria-labelledby="label-use-cheatsheet"
                          checked={options.useCheatSheetVersion}
                          onChange={(e) => setOptions((prev) => ({ ...prev, useCheatSheetVersion: e.target.checked }))}
                        />
                        <span className="switch-slider" />
                      </label>
                    </div>

                    <div className="settings-row">
                      <span id="label-show-title" className="settings-label">Show Card Title</span>
                      <label className="switch">
                        <input
                          type="checkbox"
                          data-testid="content.show_title_toggle"
                          aria-labelledby="label-show-title"
                          checked={options.showCardTitle}
                          onChange={(e) => setOptions((prev) => ({ ...prev, showCardTitle: e.target.checked }))}
                        />
                        <span className="switch-slider" />
                      </label>
                    </div>

                    <div className="settings-row">
                      <span id="label-show-prompt" className="settings-label">Show Question / Prompt</span>
                      <label className="switch">
                        <input
                          type="checkbox"
                          data-testid="content.show_prompt_toggle"
                          aria-labelledby="label-show-prompt"
                          checked={options.showPrompt}
                          onChange={(e) => setOptions((prev) => ({ ...prev, showPrompt: e.target.checked }))}
                        />
                        <span className="switch-slider" />
                      </label>
                    </div>

                    <div className="settings-row">
                      <span id="label-show-number" className="settings-label">Show Card Numbers (#1, #2...)</span>
                      <label className="switch">
                        <input
                          type="checkbox"
                          data-testid="content.show_number_toggle"
                          aria-labelledby="label-show-number"
                          checked={options.showCardNumber}
                          onChange={(e) => setOptions((prev) => ({ ...prev, showCardNumber: e.target.checked }))}
                        />
                        <span className="switch-slider" />
                      </label>
                    </div>

                    <div className="settings-row">
                      <span id="label-show-cheatnotes" className="settings-label">Show Cheat Sheet Notes / Explanations</span>
                      <label className="switch">
                        <input
                          type="checkbox"
                          data-testid="content.show_cheatnotes_toggle"
                          aria-labelledby="label-show-cheatnotes"
                          checked={options.showCheatSheetNotes}
                          onChange={(e) => setOptions((prev) => ({ ...prev, showCheatSheetNotes: e.target.checked }))}
                        />
                        <span className="switch-slider" />
                      </label>
                    </div>

                    <div className="settings-row">
                      <span id="label-show-hints" className="settings-label">Show Progressive Hints</span>
                      <label className="switch">
                        <input
                          type="checkbox"
                          data-testid="content.show_hints_toggle"
                          aria-labelledby="label-show-hints"
                          checked={options.showHint}
                          onChange={(e) => setOptions((prev) => ({ ...prev, showHint: e.target.checked }))}
                        />
                        <span className="switch-slider" />
                      </label>
                    </div>

                    <div className="settings-row">
                      <span id="label-inc-appendix" className="settings-label">Include Glossary Appendix</span>
                      <label className="switch">
                        <input
                          type="checkbox"
                          data-testid="content.include_appendix_toggle"
                          aria-labelledby="label-inc-appendix"
                          checked={options.includeGlossaryAppendix}
                          onChange={(e) => setOptions((prev) => ({ ...prev, includeGlossaryAppendix: e.target.checked }))}
                        />
                        <span className="switch-slider" />
                      </label>
                    </div>
                  </div>

                  {/* Variable / Terms Granular Controls */}
                  <div className="settings-section">
                    <span className="settings-section-title">Terms & Variables Options</span>
                    <div className="settings-group">
                      <div className="settings-row">
                        <span id="label-show-terms" className="settings-label">Show Variable Terms</span>
                        <label className="switch">
                          <input
                            type="checkbox"
                            data-testid="content.show_terms_toggle"
                            aria-labelledby="label-show-terms"
                            checked={options.showTerms}
                            onChange={(e) => setOptions((prev) => ({ ...prev, showTerms: e.target.checked }))}
                          />
                          <span className="switch-slider" />
                        </label>
                      </div>

                      <div className="settings-row" style={{ gap: 'var(--sz-12)', flexWrap: 'wrap' }}>
                        <label style={{ display: 'flex', alignItems: 'center', gap: 'var(--sz-8)', fontSize: 'var(--sz-13)', cursor: 'pointer' }}>
                          <input
                            type="checkbox"
                            data-testid="content.show_term_names_toggle"
                            checked={options.showTermNames}
                            onChange={(e) => setOptions((prev) => ({ ...prev, showTermNames: e.target.checked }))}
                          />
                          Term Names
                        </label>
                        <label style={{ display: 'flex', alignItems: 'center', gap: 'var(--sz-8)', fontSize: 'var(--sz-13)', cursor: 'pointer' }}>
                          <input
                            type="checkbox"
                            data-testid="content.show_term_defs_toggle"
                            checked={options.showTermDefinitions}
                            onChange={(e) => setOptions((prev) => ({ ...prev, showTermDefinitions: e.target.checked }))}
                          />
                          Term Definitions
                        </label>
                        <label style={{ display: 'flex', alignItems: 'center', gap: 'var(--sz-8)', fontSize: 'var(--sz-13)', cursor: 'pointer' }}>
                          <input
                            type="checkbox"
                            data-testid="content.show_units_toggle"
                            checked={options.showUnits}
                            onChange={(e) => setOptions((prev) => ({ ...prev, showUnits: e.target.checked }))}
                          />
                          Units
                        </label>
                      </div>
                    </div>
                  </div>

                  <div className="input-group">
                    <label htmlFor="content.terms_mode_select">Term Definitions Layout</label>
                    <select
                      id="content.terms_mode_select"
                      data-testid="content.terms_mode_select"
                      value={options.termsMode}
                      onChange={(e) =>
                        setOptions((prev) => ({
                          ...prev,
                          termsMode: e.target.value as ExportOptions['termsMode'],
                        }))
                      }
                    >
                      <option value="compact-inline">Compact Inline List</option>
                      <option value="table">Small Table / Rows</option>
                      <option value="footnote">Footnote-Style</option>
                      <option value="none">Hide Terms</option>
                    </select>
                  </div>

                  <div className="input-group">
                    <label htmlFor="content.header_text_input">Custom Header Text</label>
                    <input
                      id="content.header_text_input"
                      type="text"
                      data-testid="content.header_text_input"
                      value={options.headerText}
                      onChange={(e) => setOptions((prev) => ({ ...prev, headerText: e.target.value }))}
                      placeholder="{setName}"
                    />
                  </div>
                </div>
              )}

              {/* Tab 2: Cards & Per-Card Overrides */}
              {activeTab === 'cards' && (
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
                      onClick={handleSelectAll}
                    >
                      Select All
                    </button>
                    <button
                      type="button"
                      data-testid="cards.select_none_btn"
                      className="btn-secondary"
                      style={{ flex: 1, minHeight: 'var(--sz-36)', height: 'var(--sz-36)', fontSize: 'var(--sz-13)' }}
                      onClick={handleSelectNone}
                    >
                      None
                    </button>
                    <button
                      type="button"
                      data-testid="cards.select_invert_btn"
                      className="btn-secondary"
                      style={{ flex: 1, minHeight: 'var(--sz-36)', height: 'var(--sz-36)', fontSize: 'var(--sz-13)' }}
                      onClick={handleInvertSelection}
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
                        setOptions((prev) => ({
                          ...prev,
                          sortOrder: e.target.value as ExportOptions['sortOrder'],
                        }))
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
                        <div
                          key={card.id}
                          style={{
                            borderBottom: 'var(--sz-1) solid var(--border)',
                            padding: 'var(--sz-10) var(--sz-12)',
                          }}
                        >
                          <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--sz-10)' }}>
                            <input
                              type="checkbox"
                              data-testid="card.select_checkbox" data-key={String(idx)}
                              checked={isSelected}
                              onChange={() => handleToggleCardSelection(card.id)}
                              aria-label={`Select card ${card.title}`}
                              style={{ width: 'var(--sz-20)', height: 'var(--sz-20)' }}
                            />
                            <div style={{ flex: 1, minWidth: 0 }}>
                              <div style={{ fontWeight: 600, fontSize: 'var(--sz-14)' }}>{card.title}</div>
                              <div style={{ fontSize: 'var(--sz-12)', color: 'var(--text-secondary)' }}>
                                {card.category}
                              </div>
                            </div>
                            <button
                              type="button"
                              data-testid="card.override_btn" data-key={String(idx)}
                              className="btn-secondary"
                              style={{ minHeight: 'var(--sz-32)', height: 'var(--sz-32)', padding: '0 var(--sz-8)', fontSize: 'var(--sz-12)', flex: 'none' }}
                              onClick={() => setEditingOverrideCardId(isEditing ? null : card.id)}
                            >
                              {isEditing ? 'Close' : 'Overrides'}
                            </button>
                            {onEditCard && (
                              <button
                                type="button"
                                data-testid="card.jump_edit_btn" data-key={String(idx)}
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
                              data-testid="card.override_drawer" data-key={String(idx)}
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
                                    data-testid="card.override_title_input" data-key={String(idx)}
                                    value={override?.customTitle ?? ''}
                                    placeholder={card.title}
                                    onChange={(e) => updateCardOverride(card.id, { customTitle: e.target.value || undefined })}
                                  />
                                </div>
                                <div className="input-group">
                                  <label>Custom Prompt / Cue</label>
                                  <input
                                    type="text"
                                    data-testid="card.override_prompt_input" data-key={String(idx)}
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
                                    data-testid="card.override_formula_input" data-key={String(idx)}
                                    value={override?.replacementFormula ?? ''}
                                    placeholder={card.latexAnswer}
                                    onChange={(e) => updateCardOverride(card.id, { replacementFormula: e.target.value || undefined })}
                                  />
                                </div>
                                <div className="input-group">
                                  <label>Cheat Sheet Note Override</label>
                                  <input
                                    type="text"
                                    data-testid="card.override_cheatnote_input" data-key={String(idx)}
                                    value={override?.cheatSheetNote ?? ''}
                                    placeholder={card.cheatSheetNote || 'Short note...'}
                                    onChange={(e) => updateCardOverride(card.id, { cheatSheetNote: e.target.value || undefined })}
                                  />
                                </div>
                              </div>

                              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 'var(--sz-8)' }}>
                                <div className="input-group">
                                  <label>Title</label>
                                  <select
                                    data-testid="card.override_title_select" data-key={String(idx)}
                                    aria-label="Override card title visibility"
                                    value={boolToTriState(override?.showCardTitle)}
                                    onChange={(e) => updateCardOverride(card.id, { showCardTitle: triStateToBool(e.target.value) })}
                                  >
                                    <option value="inherit">Global</option>
                                    <option value="show">Show</option>
                                    <option value="hide">Hide</option>
                                  </select>
                                </div>
                                <div className="input-group">
                                  <label>Prompt</label>
                                  <select
                                    data-testid="card.override_prompt_select" data-key={String(idx)}
                                    aria-label="Override card prompt visibility"
                                    value={boolToTriState(override?.showPrompt)}
                                    onChange={(e) => updateCardOverride(card.id, { showPrompt: triStateToBool(e.target.value) })}
                                  >
                                    <option value="inherit">Global</option>
                                    <option value="show">Show</option>
                                    <option value="hide">Hide</option>
                                  </select>
                                </div>
                                <div className="input-group">
                                  <label>Formula</label>
                                  <select
                                    data-testid="card.override_formula_select" data-key={String(idx)}
                                    aria-label="Override card formula visibility"
                                    value={boolToTriState(override?.showFormula)}
                                    onChange={(e) => updateCardOverride(card.id, { showFormula: triStateToBool(e.target.value) })}
                                  >
                                    <option value="inherit">Global</option>
                                    <option value="show">Show</option>
                                    <option value="hide">Hide</option>
                                  </select>
                                </div>
                                <div className="input-group">
                                  <label>Terms</label>
                                  <select
                                    data-testid="card.override_terms_select" data-key={String(idx)}
                                    aria-label="Override card terms visibility"
                                    value={boolToTriState(override?.showTerms)}
                                    onChange={(e) => updateCardOverride(card.id, { showTerms: triStateToBool(e.target.value) })}
                                  >
                                    <option value="inherit">Global</option>
                                    <option value="show">Show</option>
                                    <option value="hide">Hide</option>
                                  </select>
                                </div>
                                <div className="input-group">
                                  <label>Term Names</label>
                                  <select
                                    data-testid="card.override_termnames_select" data-key={String(idx)}
                                    aria-label="Override card term names visibility"
                                    value={boolToTriState(override?.showTermNames)}
                                    onChange={(e) => updateCardOverride(card.id, { showTermNames: triStateToBool(e.target.value) })}
                                  >
                                    <option value="inherit">Global</option>
                                    <option value="show">Show</option>
                                    <option value="hide">Hide</option>
                                  </select>
                                </div>
                                <div className="input-group">
                                  <label>Term Defs</label>
                                  <select
                                    data-testid="card.override_termdefs_select" data-key={String(idx)}
                                    aria-label="Override card term definitions visibility"
                                    value={boolToTriState(override?.showTermDefinitions)}
                                    onChange={(e) => updateCardOverride(card.id, { showTermDefinitions: triStateToBool(e.target.value) })}
                                  >
                                    <option value="inherit">Global</option>
                                    <option value="show">Show</option>
                                    <option value="hide">Hide</option>
                                  </select>
                                </div>
                              </div>

                              <div style={{ display: 'flex', gap: 'var(--sz-12)', flexWrap: 'wrap' }}>
                                <label style={{ display: 'flex', alignItems: 'center', gap: 'var(--sz-6)', fontSize: 'var(--sz-12)' }}>
                                  <input
                                    type="checkbox"
                                    data-testid="card.override_span_toggle" data-key={String(idx)}
                                    checked={override?.spanAllColumns ?? false}
                                    onChange={(e) => updateCardOverride(card.id, { spanAllColumns: e.target.checked })}
                                  />
                                  Span all columns
                                </label>
                                <label style={{ display: 'flex', alignItems: 'center', gap: 'var(--sz-6)', fontSize: 'var(--sz-12)' }}>
                                  <input
                                    type="checkbox"
                                    data-testid="card.override_break_toggle" data-key={String(idx)}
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
              )}

              {/* Tab 3: Layout */}
              {activeTab === 'layout' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--sz-16)' }}>
                  <div className="input-group">
                    <label htmlFor="layout.pagesize_select">Page Size</label>
                    <select
                      id="layout.pagesize_select"
                      data-testid="layout.pagesize_select"
                      value={options.pageSize}
                      onChange={(e) =>
                        setOptions((prev) => ({
                          ...prev,
                          pageSize: e.target.value as ExportOptions['pageSize'],
                        }))
                      }
                    >
                      <option value="A4">A4 (210 x 297 mm)</option>
                      <option value="Letter">Letter (8.5 x 11 in)</option>
                      <option value="A5">A5 (148 x 210 mm)</option>
                      <option value="Legal">Legal (8.5 x 14 in)</option>
                    </select>
                  </div>

                  <div className="input-group">
                    <label>Orientation</label>
                    <div className="segmented-control">
                      <button
                        type="button"
                        data-testid="layout.orient_portrait_btn"
                        className={`segmented-btn ${options.orientation === 'portrait' ? 'active' : ''}`}
                        onClick={() => setOptions((prev) => ({ ...prev, orientation: 'portrait' }))}
                      >
                        Portrait
                      </button>
                      <button
                        type="button"
                        data-testid="layout.orient_landscape_btn"
                        className={`segmented-btn ${options.orientation === 'landscape' ? 'active' : ''}`}
                        onClick={() => setOptions((prev) => ({ ...prev, orientation: 'landscape' }))}
                      >
                        Landscape
                      </button>
                    </div>
                  </div>

                  <div className="input-group">
                    <label htmlFor="layout.margins_select">Margins</label>
                    <select
                      id="layout.margins_select"
                      data-testid="layout.margins_select"
                      value={options.marginPreset}
                      onChange={(e) =>
                        setOptions((prev) => ({
                          ...prev,
                          marginPreset: e.target.value as ExportOptions['marginPreset'],
                        }))
                      }
                    >
                      <option value="narrow">Narrow (28 pt header-safe)</option>
                      <option value="normal">Normal (38 pt)</option>
                      <option value="wide">Wide (54 pt)</option>
                    </select>
                  </div>

                  <div className="input-group">
                    <label htmlFor="layout.columns_select">Number of Columns (1 to 6)</label>
                    <select
                      id="layout.columns_select"
                      data-testid="layout.columns_select"
                      value={options.columns}
                      onChange={(e) =>
                        setOptions((prev) => ({
                          ...prev,
                          columns: parseInt(e.target.value, 10),
                        }))
                      }
                    >
                      <option value="1">1 Column</option>
                      <option value="2">2 Columns</option>
                      <option value="3">3 Columns</option>
                      <option value="4">4 Columns</option>
                      <option value="5">5 Columns</option>
                      <option value="6">6 Columns</option>
                    </select>
                  </div>

                  <div className="input-group">
                    <label>Fill Order</label>
                    <div className="segmented-control">
                      <button
                        type="button"
                        data-testid="layout.fill_down_btn"
                        className={`segmented-btn ${options.fillOrder === 'down-columns' ? 'active' : ''}`}
                        onClick={() => setOptions((prev) => ({ ...prev, fillOrder: 'down-columns' }))}
                      >
                        Down Columns
                      </button>
                      <button
                        type="button"
                        data-testid="layout.fill_across_btn"
                        className={`segmented-btn ${options.fillOrder === 'across-rows' ? 'active' : ''}`}
                        onClick={() => setOptions((prev) => ({ ...prev, fillOrder: 'across-rows' }))}
                      >
                        Across Rows
                      </button>
                    </div>
                  </div>

                  <div className="input-group">
                    <label htmlFor="layout.container_style_select">Card Container Style</label>
                    <select
                      id="layout.container_style_select"
                      data-testid="layout.container_style_select"
                      value={options.containerStyle}
                      onChange={(e) =>
                        setOptions((prev) => ({
                          ...prev,
                          containerStyle: e.target.value as ExportOptions['containerStyle'],
                        }))
                      }
                    >
                      <option value="boxed">Boxed (Border + Radius)</option>
                      <option value="ruled">Ruled (Bottom Divider)</option>
                      <option value="shaded">Shaded (Subtle Background)</option>
                      <option value="plain">Plain (No Container)</option>
                    </select>
                  </div>

                  <div className="settings-group">
                    <div className="settings-row">
                      <div className="settings-label-group">
                        <span id="label-group-cat" className="settings-label">Group Under Category Headings</span>
                        <span className="settings-desc">Insert category title banners above grouped cards</span>
                      </div>
                      <label className="switch">
                        <input
                          type="checkbox"
                          data-testid="layout.group_categories_toggle"
                          aria-labelledby="label-group-cat"
                          checked={options.groupByCategory}
                          onChange={(e) =>
                            setOptions((prev) => ({ ...prev, groupByCategory: e.target.checked }))
                          }
                        />
                        <span className="switch-slider" />
                      </label>
                    </div>

                    <div className="settings-row">
                      <div className="settings-label-group">
                        <label htmlFor="layout.fit_pages_input" className="settings-label">Fit to N Pages Mode</label>
                        <span className="settings-desc">Auto-adjust scale to fit target page count</span>
                      </div>
                      <input
                        id="layout.fit_pages_input"
                        type="number"
                        data-testid="layout.fit_pages_input"
                        min="1"
                        max="20"
                        placeholder="Off"
                        value={options.fitToPageCount || ''}
                        onWheel={(e) => e.currentTarget.blur()}
                        onChange={(e) => {
                          const parsedPageCount = e.target.value ? parseInt(e.target.value, 10) : undefined;
                          setOptions((prev) => ({ ...prev, fitToPageCount: parsedPageCount }));
                        }}
                        style={{ width: 'var(--sz-80)', minHeight: 'var(--sz-36)', height: 'var(--sz-36)' }}
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* Tab 4: Style */}
              {activeTab === 'style' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--sz-16)' }}>
                  <div className="input-group">
                    <label htmlFor="style.font_family_select">Font Family</label>
                    <select
                      id="style.font_family_select"
                      data-testid="style.font_family_select"
                      value={options.fontFamily}
                      onChange={(e) =>
                        setOptions((prev) => ({
                          ...prev,
                          fontFamily: e.target.value as ExportOptions['fontFamily'],
                        }))
                      }
                    >
                      <option value="Helvetica">Helvetica (Clean Sans-Serif)</option>
                      <option value="Times">Times (Classic Serif)</option>
                      <option value="Courier">Courier (Monospace)</option>
                    </select>
                  </div>

                  <div className="input-group">
                    <label htmlFor="style.color_theme_select">Color Theme</label>
                    <select
                      id="style.color_theme_select"
                      data-testid="style.color_theme_select"
                      value={options.colorTheme}
                      onChange={(e) =>
                        setOptions((prev) => ({
                          ...prev,
                          colorTheme: e.target.value as ExportOptions['colorTheme'],
                        }))
                      }
                    >
                      <option value="color">Full Color (Deck & Category Badges)</option>
                      <option value="grayscale">Grayscale</option>
                      <option value="black-and-white">Black & White (Printer-Friendly)</option>
                      <option value="high-contrast">High Contrast</option>
                    </select>
                  </div>

                  <div className="input-group">
                    <label htmlFor="style.global_scale_slider">
                      Global Text Scale: {options.globalScale.toFixed(2)}x
                    </label>
                    <input
                      id="style.global_scale_slider"
                      type="range"
                      data-testid="style.global_scale_slider"
                      min="0.5"
                      max="1.5"
                      step="0.05"
                      value={options.globalScale}
                      onChange={(e) =>
                        setOptions((prev) => ({
                          ...prev,
                          globalScale: parseFloat(e.target.value),
                        }))
                      }
                    />
                  </div>

                  <div className="input-group">
                    <label htmlFor="style.formula_scale_slider">
                      Formula Scale: {options.formulaScale.toFixed(2)}x
                    </label>
                    <input
                      id="style.formula_scale_slider"
                      type="range"
                      data-testid="style.formula_scale_slider"
                      min="0.6"
                      max="1.6"
                      step="0.05"
                      value={options.formulaScale}
                      onChange={(e) =>
                        setOptions((prev) => ({
                          ...prev,
                          formulaScale: parseFloat(e.target.value),
                        }))
                      }
                    />
                  </div>
                </div>
              )}

              {/* Tab 5: Presets */}
              {activeTab === 'presets' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--sz-16)' }}>
                  <div className="settings-section-title">Built-In Presets</div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--sz-8)' }}>
                    {BUILTIN_PRESETS.map((preset, idx) => (
                      <div
                        key={preset.id}
                        data-testid="builtin.preset_item" data-key={String(idx)}
                        className="set-item"
                        role="button"
                        tabIndex={0}
                        style={{ cursor: 'pointer' }}
                        onClick={() => handleApplyPreset(preset)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            handleApplyPreset(preset);
                          }
                        }}
                      >
                        <div>
                          <div className="set-name">{preset.name}</div>
                          <div style={{ fontSize: 'var(--sz-12)', color: 'var(--text-secondary)' }}>
                            {preset.description}
                          </div>
                        </div>
                        <button
                          type="button"
                          data-testid="builtin.preset_apply_btn" data-key={String(idx)}
                          className="btn-primary"
                          style={{ minHeight: 'var(--sz-34)', height: 'var(--sz-34)', padding: '0 var(--sz-12)', fontSize: 'var(--sz-13)', flex: 'none' }}
                          onClick={(e) => {
                            e.stopPropagation();
                            handleApplyPreset(preset);
                          }}
                        >
                          Apply
                        </button>
                      </div>
                    ))}
                  </div>

                  {customPresets.length > 0 && (
                    <>
                      <div className="settings-section-title" style={{ marginTop: 'var(--sz-12)' }}>
                        Custom Saved Presets
                      </div>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--sz-8)' }}>
                        {customPresets.map((preset, idx) => (
                          <div
                            key={preset.id}
                            data-testid="custom.preset_item" data-key={String(idx)}
                            className="set-item"
                          >
                            <div className="set-name">{preset.name}</div>
                            <div style={{ display: 'flex', gap: 'var(--sz-8)' }}>
                              <button
                                type="button"
                                data-testid="custom.preset_apply_btn" data-key={String(idx)}
                                className="btn-primary"
                                style={{ minHeight: 'var(--sz-34)', height: 'var(--sz-34)', padding: '0 var(--sz-10)', fontSize: 'var(--sz-12)', flex: 'none' }}
                                onClick={() => handleApplyPreset(preset)}
                              >
                                Apply
                              </button>
                              <button
                                type="button"
                                data-testid="custom.preset_delete_btn" data-key={String(idx)}
                                className="btn-danger"
                                style={{ minHeight: 'var(--sz-34)', height: 'var(--sz-34)', padding: '0 var(--sz-10)', fontSize: 'var(--sz-12)', flex: 'none' }}
                                onClick={() => handleDeletePreset(preset.id)}
                              >
                                Delete
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    </>
                  )}

                  <div className="input-group" style={{ marginTop: 'var(--sz-14)' }}>
                    <label htmlFor="new.preset_name_input">Save Current Configuration as Preset</label>
                    <div style={{ display: 'flex', gap: 'var(--sz-8)' }}>
                      <input
                        id="new.preset_name_input"
                        type="text"
                        data-testid="new.preset_name_input"
                        placeholder="e.g. My Exam Layout"
                        value={newPresetName}
                        onChange={(e) => setNewPresetName(e.target.value)}
                      />
                      <button
                        type="button"
                        data-testid="save.preset_submit_btn"
                        className="btn-primary"
                        disabled={!newPresetName.trim()}
                        onClick={handleSavePreset}
                        style={{ whiteSpace: 'nowrap', flex: 'none' }}
                      >
                        Save Preset
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </section>
        </div>

        <footer className="export-studio-footer">
          <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--sz-12)' }}>
            {isExporting && exportProgress && (
              <span data-testid="export.progress_text" style={{ fontSize: 'var(--sz-13)', color: 'var(--text-secondary)' }}>
                {exportProgress.phase} ({exportProgress.current} / {exportProgress.total})
              </span>
            )}
            {exportError && (
              <span data-testid="export.error_text" style={{ fontSize: 'var(--sz-13)', color: 'var(--error)' }}>
                {exportError}
              </span>
            )}
            {exportSuccess && (
              <span data-testid="export.success_text" style={{ fontSize: 'var(--sz-13)', color: 'var(--success)', fontWeight: 600 }}>
                Export Complete ({exportSuccess.filename})
              </span>
            )}
            {shareStatus && (
              <span role="status" style={{ fontSize: 'var(--sz-13)', color: 'var(--text-secondary)' }}>
                {shareStatus}
              </span>
            )}
          </div>

          <div style={{ display: 'flex', gap: 'var(--sz-12)', flexWrap: 'wrap' }}>
            {isExporting ? (
              <button
                type="button"
                data-testid="export.cancel_btn"
                className="btn-danger"
                onClick={handleCancelExport}
              >
                Cancel
              </button>
            ) : (
              <>
                <button
                  type="button"
                  data-testid="export.share_link_btn"
                  className="btn-secondary"
                  disabled={allCards.length === 0 || selectedCount === 0}
                  onClick={(): void => {
                    void handleCopyShareLink();
                  }}
                >
                  Copy Share Link
                </button>
                <button
                  type="button"
                  data-testid="export.download_flashset_btn"
                  className="btn-secondary"
                  disabled={allCards.length === 0 || selectedCount === 0}
                  onClick={handleDownloadFlashset}
                >
                  Download .flashset
                </button>
                <button
                  type="button"
                  data-testid="export.studio_cancel_btn"
                  className="btn-secondary"
                  onClick={onClose}
                >
                  Close
                </button>
                <button
                  type="button"
                  data-testid="export.pdf_action_btn"
                  className="btn-primary"
                  disabled={allCards.length === 0 || selectedCount === 0}
                  onClick={handleStartExport}
                >
                  Export PDF
                </button>
              </>
            )}
          </div>
        </footer>
      </div>
    </div>
  );
};
