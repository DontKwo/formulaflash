import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  type Card,
  type CardSet,
  type DocumentModel,
  type ExportOptions,
  type ExportPreset,
  DEFAULT_EXPORT_OPTIONS,
  ExportPresetSchema,
  exportFlashset,
  exportFlashsetToUrlFragment,
  layoutWithAutoFit,
} from '@formulaflash/core';
import type { FlashcardSet } from '../data/storage.ts';
import { downloadTextFile } from '../data/backup.ts';
import { safeSetItem } from '../data/safe-storage.ts';
import { generatePdfAsync, sharePdfNative, type ExportProgress } from '../export/export-platform.ts';
import { CloseIcon } from './Icons.tsx';
import { ExportPreviewPane } from './export/ExportPreviewPane.tsx';
import { ExportContentTab } from './export/ExportContentTab.tsx';
import { ExportCardsTab } from './export/ExportCardsTab.tsx';
import { ExportLayoutTab } from './export/ExportLayoutTab.tsx';
import { ExportStyleTab, ExportPresetsTab } from './export/ExportStyleAndPresetsTab.tsx';

export interface ExportStudioModalProps {
  activeSet: FlashcardSet;
  onClose: () => void;
  onEditCard?: (cardId: string) => void;
}

type StudioTab = 'cards' | 'layout' | 'content' | 'style' | 'presets';

const STORAGE_KEY_PRESETS = 'formulaflash_export_presets';
const STORAGE_KEY_LAST_USED = 'formulaflash_export_last_used';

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
        if (Array.isArray(parsed)) return parsed.filter((p) => ExportPresetSchema.safeParse(p).success);
      }
    } catch {
      // Ignore storage parse failure
    }
    return [];
  });

  const [options, setOptions] = useState<ExportOptions>(() => {
    try {
      const stored = localStorage.getItem(`${STORAGE_KEY_LAST_USED}_${activeSet.id}`);
      if (stored) return { ...DEFAULT_EXPORT_OPTIONS, ...JSON.parse(stored) };
    } catch {
      // Ignore storage parse failure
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

  const filteredCards = useMemo(
    () =>
      allCards.filter((card) => {
        const matchesSearch =
          !searchQuery ||
          card.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
          card.prompt?.toLowerCase().includes(searchQuery.toLowerCase()) ||
          card.latexAnswer.toLowerCase().includes(searchQuery.toLowerCase());
        const matchesCategory = categoryFilter === 'all' || card.category === categoryFilter;
        return matchesSearch && matchesCategory;
      }),
    [allCards, searchQuery, categoryFilter]
  );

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
      const next = baseList.includes(cardId) ? baseList.filter((id) => id !== cardId) : [...baseList, cardId];
      return { ...prev, selectedCardIds: next.length === 0 ? ['__none__'] : next };
    });
  };

  const handleSelectAll = (): void => setOptions((prev) => ({ ...prev, selectedCardIds: [] }));
  const handleSelectNone = (): void => setOptions((prev) => ({ ...prev, selectedCardIds: ['__none__'] }));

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
        [cardId]: { ...prev.cardOverrides[cardId], cardId, ...patch },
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
      setDebouncedDocModel(layoutWithAutoFit(activeSet, options));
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
        if (!err.message.includes('cancelled')) setExportError(err.message);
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
      const baseUrl = typeof window !== 'undefined' ? `${window.location.origin}${window.location.pathname}` : '';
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
        err instanceof Error ? err.message : 'Deck is too large for a URL link; download a .flashset file instead.'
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
      if (e.key === 'Escape' && !isExporting) onClose();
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
          <ExportPreviewPane
            allCardsCount={allCards.length}
            selectedCount={selectedCount}
            docModel={debouncedDocModel}
          />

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
              {activeTab === 'content' && <ExportContentTab options={options} setOptions={setOptions} />}
              {activeTab === 'cards' && (
                <ExportCardsTab
                  filteredCards={filteredCards}
                  categories={categories}
                  searchQuery={searchQuery}
                  setSearchQuery={setSearchQuery}
                  categoryFilter={categoryFilter}
                  setCategoryFilter={setCategoryFilter}
                  options={options}
                  setOptions={setOptions}
                  editingOverrideCardId={editingOverrideCardId}
                  setEditingOverrideCardId={setEditingOverrideCardId}
                  onToggleCardSelection={handleToggleCardSelection}
                  onSelectAll={handleSelectAll}
                  onSelectNone={handleSelectNone}
                  onInvertSelection={handleInvertSelection}
                  updateCardOverride={updateCardOverride}
                  onClose={onClose}
                  onEditCard={onEditCard}
                />
              )}
              {activeTab === 'layout' && <ExportLayoutTab options={options} setOptions={setOptions} />}
              {activeTab === 'style' && <ExportStyleTab options={options} setOptions={setOptions} />}
              {activeTab === 'presets' && (
                <ExportPresetsTab
                  customPresets={customPresets}
                  newPresetName={newPresetName}
                  setNewPresetName={setNewPresetName}
                  onApplyPreset={handleApplyPreset}
                  onDeletePreset={handleDeletePreset}
                  onSavePreset={handleSavePreset}
                />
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
              <button type="button" data-testid="export.cancel_btn" className="btn-danger" onClick={handleCancelExport}>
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
                <button type="button" data-testid="export.studio_cancel_btn" className="btn-secondary" onClick={onClose}>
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
