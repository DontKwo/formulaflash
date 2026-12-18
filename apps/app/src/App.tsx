import React, { useState, useCallback, useEffect, useMemo, useRef, Suspense } from 'react';
import { importFlashsetFromUrlFragment, registry, type Verdict, type TermDefinition } from '@formulaflash/core';
import { AppShell, type ShellMode } from './components/AppShell.tsx';
import { HomeLibraryView } from './components/HomeLibraryView.tsx';
import { SetPageView } from './components/SetPageView.tsx';
import { FlashcardsStudyView } from './components/FlashcardsStudyView.tsx';
import { LearnStudyView } from './components/LearnStudyView.tsx';
import { SetSelectorModal } from './components/SetSelectorModal.tsx';
import {
  SettingsModal,
  loadSettings,
  saveSettings,
  applyTheme,
  resolveThemeName,
  type AppSettings,
  type TermDefinitionsSetting,
} from './components/SettingsModal.tsx';
import { SetGlossaryModal } from './components/SetGlossaryModal.tsx';
import {
  loadSets,
  saveSet,
  restoreSet,
  updateSetMetadata,
  deleteSet,
  saveCard,
  insertCardAt,
  addCardsToSet,
  createSetWithCards,
  deleteCard,
  saveSetGlossary,
  type FlashcardSet,
} from './data/storage.ts';
import {
  computeMasteryStats,
  computeStreakDays,
  getLastSevenDayActivity,
  loadProgressMap,
  loadStarredIds,
  loadStudyActivity,
  overrideLastOutcome,
  recordCardOutcome,
  recordStudyActivityDay,
  saveProgressMap,
  toggleStarredId,
  type CardLearnRecord,
  type StudyActivity,
} from './data/progress-storage.ts';

import { buildBackup, downloadTextFile, STORAGE_KEY_CORRUPT_BACKUP, STORAGE_KEY_PRE_RESTORE, undoRestore } from './data/backup.ts';
import { safeSetItem, STORAGE_ERROR_EVENT, type StorageFailure } from './data/safe-storage.ts';
import { buildDuePriorityOrder, createShuffleSeed } from './data/deck-order.ts';
import type { FlashcardItem } from './data/sample-deck.ts';

const AnalyticsView = React.lazy(() =>
  import('./components/AnalyticsView.tsx').then((m) => ({ default: m.AnalyticsView }))
);
const CardCreatorModal = React.lazy(() =>
  import('./components/CardCreatorModal.tsx').then((m) => ({ default: m.CardCreatorModal }))
);
const ExportStudioModal = React.lazy(() =>
  import('./components/ExportStudioModal.tsx').then((m) => ({ default: m.ExportStudioModal }))
);
const ImportDeckModal = React.lazy(() =>
  import('./components/ImportDeckModal.tsx').then((m) => ({ default: m.ImportDeckModal }))
);

type LearnQuestionStage = 'auto' | 'mc' | 'write';

interface ToastState {
  message: string;
  onUndo?: () => void;
}

const TERMS_MODE_LABELS: Record<TermDefinitionsSetting, string> = {
  'on-request': 'Terms: On Click',
  'after-answer': 'Terms: Auto-Show',
  'hint-before-answer': 'Terms: Hint First',
  'off': 'Terms: Off',
};

// Orchestrate Quizlet/Knowt study shell, active set state, recall sessions, and modals.
export const App: React.FC = () => {
  const [sets, setSets] = useState<FlashcardSet[]>(() => loadSets());
  const [activeSetId, setActiveSetId] = useState<string | null>(() => {
    const saved = localStorage.getItem('formulaflash_active_set');
    if (saved && loadSets().some((s): boolean => s.id === saved)) {
      return saved;
    }
    return null;
  });
  const [mode, setMode] = useState<ShellMode>('home');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [starredOnly, setStarredOnly] = useState(false);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [shuffleSeed, setShuffleSeed] = useState<number>(() => createShuffleSeed());
  const [isFlipped, setIsFlipped] = useState(false);

  const [homeSearch, setHomeSearch] = useState('');
  const [showHomeCreateSet, setShowHomeCreateSet] = useState(false);
  const [homeNewSetName, setHomeNewSetName] = useState('');
  const [homeNewSetCategory, setHomeNewSetCategory] = useState('');

  const [userAnswer, setUserAnswer] = useState('');
  const [verdict, setVerdict] = useState<Verdict | null>(null);
  const [pendingSelfGrade, setPendingSelfGrade] = useState(false);
  const [selfGradeResult, setSelfGradeResult] = useState<'right' | 'wrong' | null>(null);
  const [showHint, setShowHint] = useState(false);
  const [showLearnTermsHint, setShowLearnTermsHint] = useState(false);
  const [preferredStage, setPreferredStage] = useState<LearnQuestionStage>('auto');
  const [learnStageOverride, setLearnStageOverride] = useState<LearnQuestionStage>('auto');
  const [selectedMcIdx, setSelectedMcIdx] = useState<number | null>(null);
  const [score, setScore] = useState({ correct: 0, total: 0 });
  const [toast, setToast] = useState<ToastState | null>(null);
  const lastOutcomeRef = useRef<{
    cardId: string;
    before: CardLearnRecord | undefined;
    overridden: boolean;
  } | null>(null);

  const [progressMap, setProgressMap] = useState<Record<string, CardLearnRecord>>(() => {
    const saved = localStorage.getItem('formulaflash_active_set');
    return saved ? loadProgressMap(saved) : {};
  });
  const [orderProgressSnapshot, setOrderProgressSnapshot] = useState<Record<string, CardLearnRecord>>(() => {
    const saved = localStorage.getItem('formulaflash_active_set');
    return saved ? loadProgressMap(saved) : {};
  });
  const [starredIds, setStarredIds] = useState<string[]>(() => {
    const saved = localStorage.getItem('formulaflash_active_set');
    return saved ? loadStarredIds(saved) : [];
  });
  const [studyActivity, setStudyActivity] = useState<StudyActivity>(() => loadStudyActivity());

  const [settings, setSettings] = useState<AppSettings>(() => {
    const loaded = loadSettings();
    applyTheme(loaded.theme);
    return loaded;
  });

  const [sessionTermsMode, setSessionTermsMode] = useState<TermDefinitionsSetting | null>(null);
  const [showCardCreator, setShowCardCreator] = useState(false);
  const [editingCard, setEditingCard] = useState<FlashcardItem | undefined>(undefined);
  const [showSetSelector, setShowSetSelector] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [showGlossaryModal, setShowGlossaryModal] = useState(false);
  const [showExportStudio, setShowExportStudio] = useState(false);
  const [showImportModal, setShowImportModal] = useState(false);
  const [storageError, setStorageError] = useState<StorageFailure | null>(null);
  const portFallback = useMemo(
    (): boolean => typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('portFallback') === '1',
    []
  );
  const [importInitialText, setImportInitialText] = useState('');

  useEffect((): (() => void) | void => {
    applyTheme(settings.theme);
    if (
      settings.theme !== 'system' ||
      typeof window === 'undefined' ||
      typeof window.matchMedia !== 'function'
    ) {
      return;
    }
    const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
    const handleDeviceThemeChange = (): void => {
      applyTheme('system');
    };
    mediaQuery.addEventListener('change', handleDeviceThemeChange);
    return (): void => mediaQuery.removeEventListener('change', handleDeviceThemeChange);
  }, [settings.theme]);

  useEffect((): void => {
    window.scrollTo({ top: 0, behavior: 'instant' });
  }, [mode]);

  const activeSet = activeSetId ? sets.find((s): boolean => s.id === activeSetId) : undefined;
  const fullDeck = useMemo((): FlashcardItem[] => activeSet?.cards || [], [activeSet]);

  const filteredHomeSets = useMemo((): FlashcardSet[] => {
    const q = homeSearch.trim().toLowerCase();
    if (!q) return sets;
    return sets.filter(
      (s): boolean =>
        s.name.toLowerCase().includes(q) || s.category.toLowerCase().includes(q)
    );
  }, [sets, homeSearch]);

  const categories = useMemo((): string[] => {
    const seen = new Set<string>();
    for (const c of fullDeck) {
      if (c.category) seen.add(c.category);
    }
    return Array.from(seen);
  }, [fullDeck]);

  const filteredDeck = useMemo((): FlashcardItem[] => {
    return fullDeck.filter((c): boolean => {
      if (categoryFilter !== 'all' && c.category !== categoryFilter) return false;
      if (starredOnly && mode === 'study' && !starredIds.includes(c.id)) return false;
      return true;
    });
  }, [fullDeck, categoryFilter, starredOnly, mode, starredIds]);

  const deck = useMemo(
    (): FlashcardItem[] =>
      buildDuePriorityOrder(filteredDeck, orderProgressSnapshot, settings.shuffleCards, shuffleSeed),
    [filteredDeck, orderProgressSnapshot, settings.shuffleCards, shuffleSeed]
  );

  const safeIndex = deck.length > 0 ? Math.min(currentIndex, deck.length - 1) : 0;
  const currentCard = deck[safeIndex];
  const effectiveTermsMode: TermDefinitionsSetting = sessionTermsMode || settings.termDefinitionsMode;

  const updateCardProgress = useCallback(
    (cardId: string, correct: boolean): void => {
      setProgressMap((prev): Record<string, CardLearnRecord> => {
        const updated = recordCardOutcome(prev, cardId, correct);
        saveProgressMap(activeSetId, updated);
        return updated;
      });
      setStudyActivity(recordStudyActivityDay());
    },
    [activeSetId]
  );

  const currentProgress = currentCard
    ? progressMap[currentCard.id] || { level: 0 as const, streak: 0, seen: 0, right: 0, wrong: 0 }
    : { level: 0 as const, streak: 0, seen: 0, right: 0, wrong: 0 };

  const activeLearnStage: 'mc' | 'write' =
    learnStageOverride !== 'auto'
      ? learnStageOverride
      : currentProgress.level === 0
      ? 'mc'
      : 'write';

  const mcOptions = useMemo((): FlashcardItem[] => {
    if (!currentCard) return [];
    const pool = fullDeck.filter(
      (c): boolean => c.id !== currentCard.id && c.latexAnswer !== currentCard.latexAnswer
    );
    const sameCat = pool.filter((c): boolean => c.category === currentCard.category);
    const diffCat = pool.filter((c): boolean => c.category !== currentCard.category);
    const orderedPool = [...sameCat, ...diffCat];

    let seed = 17;
    for (let i = 0; i < currentCard.id.length; i++) {
      seed = (seed * 31 + currentCard.id.charCodeAt(i)) >>> 0;
    }
    const rand = (): number => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };

    const distractors: FlashcardItem[] = [];
    const working = [...orderedPool];
    while (distractors.length < 3 && working.length > 0) {
      const idx = Math.floor(rand() * working.length);
      const picked = working.splice(idx, 1)[0];
      if (!distractors.some((d): boolean => d.latexAnswer === picked.latexAnswer)) {
        distractors.push(picked);
      }
    }

    const choices = [currentCard, ...distractors];
    for (let i = choices.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      const swappedChoice = choices[i];
      choices[i] = choices[j];
      choices[j] = swappedChoice;
    }
    return choices;
  }, [currentCard, fullDeck]);

  const analyticsStats = useMemo(
    () => computeMasteryStats(fullDeck, progressMap),
    [fullDeck, progressMap]
  );
  const streakDays = useMemo(
    () => computeStreakDays(studyActivity.dates),
    [studyActivity.dates]
  );
  const recentDays = useMemo(
    () => getLastSevenDayActivity(studyActivity.dates),
    [studyActivity.dates]
  );

  const showToastNotification = useCallback((message: string, onUndo?: () => void, durationMs: number = 4500): void => {
    setToast({ message, onUndo });
    setTimeout((): void => {
      setToast((prev): ToastState | null => {
        if (prev?.message === message) {
          if (message === 'Backup restored.') {
            localStorage.removeItem(STORAGE_KEY_PRE_RESTORE);
          }
          return null;
        }
        return prev;
      });
    }, durationMs);
  }, []);

  useEffect((): (() => void) | void => {
    if (typeof window === 'undefined') return;
    const handleStorageErr = (event: Event): void => {
      const detail = (event as CustomEvent<StorageFailure>).detail;
      if (detail) setStorageError(detail);
    };
    window.addEventListener(STORAGE_ERROR_EVENT, handleStorageErr);
    if (window.location.hash.startsWith('#deck=')) {
      const fragment = window.location.hash;
      void importFlashsetFromUrlFragment(fragment)
        .then((bundle): void => {
          setImportInitialText(JSON.stringify(bundle, null, 2));
          setShowImportModal(true);
          window.history.replaceState(null, '', window.location.pathname + window.location.search);
        })
        .catch((err: unknown): void => {
          showToastNotification(err instanceof Error ? err.message : 'Unable to open shared deck link.');
        });
    }
    if (typeof sessionStorage !== 'undefined' && sessionStorage.getItem('formulaflash_just_restored') === '1') {
      sessionStorage.removeItem('formulaflash_just_restored');
      if (localStorage.getItem(STORAGE_KEY_PRE_RESTORE)) {
        showToastNotification(
          'Backup restored.',
          (): void => {
            if (undoRestore()) {
              window.location.reload();
            }
          },
          15000
        );
      }
    }
    return (): void => window.removeEventListener(STORAGE_ERROR_EVENT, handleStorageErr);
  }, [showToastNotification]);

  const resetCardSessionUi = useCallback(
    (stageOverride?: LearnQuestionStage): void => {
      setUserAnswer('');
      setVerdict(null);
      setPendingSelfGrade(false);
      setSelfGradeResult(null);
      lastOutcomeRef.current = null;
      setShowHint(false);
      setShowLearnTermsHint(false);
      setIsFlipped(false);
      setLearnStageOverride(stageOverride ?? preferredStage);
      setSelectedMcIdx(null);
    },
    [preferredStage]
  );

  const handleNext = useCallback((): void => {
    if (deck.length === 0) return;
    setCurrentIndex((prev): number => (prev + 1) % deck.length);
    resetCardSessionUi();
  }, [deck.length, resetCardSessionUi]);

  const handlePrev = useCallback((): void => {
    if (deck.length === 0) return;
    setCurrentIndex((prev): number => (prev - 1 + deck.length) % deck.length);
    resetCardSessionUi();
  }, [deck.length, resetCardSessionUi]);

  const handleSelectSetId = useCallback(
    (id: string): void => {
      setActiveSetId(id);
      safeSetItem('formulaflash_active_set', id);
      setCategoryFilter('all');
      setStarredOnly(false);
      setCurrentIndex(0);
      setShuffleSeed(createShuffleSeed());
      const loadedProgress = loadProgressMap(id);
      setProgressMap(loadedProgress);
      setOrderProgressSnapshot(loadedProgress);
      setStarredIds(loadStarredIds(id));
      resetCardSessionUi();
    },
    [resetCardSessionUi]
  );

  const handleOpenSetInMode = (setId: string, nextMode: ShellMode): void => {
    handleSelectSetId(setId);
    setMode(nextMode);
  };

  const handleToggleTheme = (): void => {
    const resolved = resolveThemeName(settings.theme);
    const nextTheme = resolved === 'dark' ? 'light' : 'dark';
    const nextSettings: AppSettings = { ...settings, theme: nextTheme };
    setSettings(nextSettings);
    saveSettings(nextSettings);
    applyTheme(nextTheme);
  };

  const handleToggleShuffleOrder = (): void => {
    const nextShuffle = !settings.shuffleCards;
    const nextSettings: AppSettings = { ...settings, shuffleCards: nextShuffle };
    setSettings(nextSettings);
    saveSettings(nextSettings);
    setCurrentIndex(0);
    setOrderProgressSnapshot(progressMap);
    if (nextShuffle) {
      setShuffleSeed(createShuffleSeed());
    }
    resetCardSessionUi();
    showToastNotification(nextShuffle ? 'Shuffle mode enabled' : 'Ordered mode enabled');
  };

  const handleReshuffleDeck = (): void => {
    setOrderProgressSnapshot(progressMap);
    setShuffleSeed((prev): number => (prev + 1) >>> 0);
    setCurrentIndex(0);
    resetCardSessionUi();
    showToastNotification('Deck reshuffled');
  };

  const handleSettingsSaved = (newSettings: AppSettings): void => {
    const orderChanged = newSettings.shuffleCards !== settings.shuffleCards;
    setSettings(newSettings);
    if (orderChanged) {
      setCurrentIndex(0);
      if (newSettings.shuffleCards) {
        setShuffleSeed(createShuffleSeed());
      }
      resetCardSessionUi();
    }
  };

  const handleToggleStarCard = useCallback(
    (cardId: string): void => {
      const updated = toggleStarredId(activeSetId, cardId);
      setStarredIds(updated);
    },
    [activeSetId]
  );

  const handleSelectMcOption = useCallback(
    (idx: number): void => {
      if (!currentCard || verdict) return;
      const picked = mcOptions[idx];
      if (!picked) return;

      setLearnStageOverride('mc');
      setSelectedMcIdx(idx);
      const isRight = picked.id === currentCard.id || picked.latexAnswer === currentCard.latexAnswer;
      setVerdict({
        correct: isRight,
        via: 'exact',
        message: isRight
          ? 'Multiple choice mastered. Write this formula from recall next.'
          : `Selected incorrect option (${idx + 1}). Compare with the target equation below.`,
      });
      updateCardProgress(currentCard.id, isRight);
      setScore((prev) => ({
        correct: prev.correct + (isRight ? 1 : 0),
        total: prev.total + 1,
      }));
    },
    [currentCard, mcOptions, verdict, updateCardProgress]
  );

  const handleCheckAnswer = useCallback((): void => {
    if (!userAnswer.trim() || !currentCard) return;

    const checkerId = currentCard.checker || 'math';
    const checker = registry.getChecker(checkerId) || registry.getChecker('math');
    if (!checker) return;

    const checkerOpts = {
      accentsMatter: settings.accentsMatter,
      greekVariantsEqual: settings.greekVariantsEqual,
      allowSideSwap: settings.allowSideSwap,
      decimalComma: settings.decimalComma,
    };
    let result = checker.check(userAnswer.trim(), currentCard.latexAnswer, checkerOpts);
    if (!result.correct && currentCard.alternates && currentCard.alternates.length > 0) {
      for (const alt of currentCard.alternates) {
        const altResult = checker.check(userAnswer.trim(), alt, checkerOpts);
        if (altResult.correct) {
          result = altResult;
          break;
        }
      }
    }
    setLearnStageOverride('write');
    setVerdict(result);
    if (result.via === 'indeterminate') {
      lastOutcomeRef.current = null;
      setPendingSelfGrade(true);
      setSelfGradeResult(null);
      return;
    }
    setPendingSelfGrade(false);
    setSelfGradeResult(null);
    lastOutcomeRef.current = result.correct
      ? null
      : { cardId: currentCard.id, before: progressMap[currentCard.id], overridden: false };
    updateCardProgress(currentCard.id, result.correct);
    setScore((prev) => ({
      correct: prev.correct + (result.correct ? 1 : 0),
      total: prev.total + 1,
    }));
  }, [userAnswer, currentCard, settings, progressMap, updateCardProgress]);

  const handleSelfGrade = useCallback(
    (wasRight: boolean): void => {
      if (!currentCard || !pendingSelfGrade) return;
      updateCardProgress(currentCard.id, wasRight);
      setScore((prev) => ({ correct: prev.correct + (wasRight ? 1 : 0), total: prev.total + 1 }));
      setPendingSelfGrade(false);
      setSelfGradeResult(wasRight ? 'right' : 'wrong');
    },
    [currentCard, pendingSelfGrade, updateCardProgress]
  );

  const handleOverrideCorrect = useCallback((): void => {
    const last = lastOutcomeRef.current;
    if (!last || !currentCard || last.cardId !== currentCard.id || last.overridden) return;
    setProgressMap((prev): Record<string, CardLearnRecord> => {
      const updated = overrideLastOutcome(prev, last.cardId, last.before);
      saveProgressMap(activeSetId, updated);
      return updated;
    });
    setScore((prev) => ({ correct: prev.correct + 1, total: prev.total }));
    last.overridden = true;
    setSelfGradeResult('right');
  }, [activeSetId, currentCard]);

  const handleShowAnswer = useCallback((): void => {
    if (!currentCard) return;
    setLearnStageOverride(activeLearnStage);
    setVerdict({
      correct: false,
      via: 'normalized',
      message: 'Revealed answer',
    });
  }, [currentCard, activeLearnStage]);

  const requestPersistentStorage = (): void => {
    if (typeof navigator !== 'undefined' && navigator.storage?.persist) {
      void navigator.storage.persist();
    }
  };

  const handleCreateSet = (name: string, category: string): void => {
    const newSet: FlashcardSet = {
      id:
        typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
          ? crypto.randomUUID()
          : 'set-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 9),
      name,
      category,
      cards: [],
      glossary: {},
    };
    saveSet(newSet);
    setSets(loadSets());
    handleSelectSetId(newSet.id);
    setMode('set');
    requestPersistentStorage();
    showToastNotification(`Created study set "${name}"`);
  };

  const handleHomeCreateSetSubmit = (): void => {
    const trimmed = homeNewSetName.trim();
    if (!trimmed) return;
    handleCreateSet(trimmed, homeNewSetCategory.trim() || 'General');
    setHomeNewSetName('');
    setHomeNewSetCategory('');
    setShowHomeCreateSet(false);
  };

  const handleUpdateSetMeta = (name: string, category: string): void => {
    const updated = updateSetMetadata(activeSetId, name, category);
    if (updated) {
      setSets(loadSets());
      showToastNotification(`Updated "${updated.name}"`);
    }
  };

  const handleSaveCard = (card: FlashcardItem): void => {
    saveCard(activeSetId, card);
    setSets(loadSets());
    setEditingCard(undefined);
    showToastNotification(`Card "${card.title}" saved`);
  };

  const handleDeleteSet = (setId: string): void => {
    if (sets.length <= 1) return;
    const deletedIndex = sets.findIndex((s): boolean => s.id === setId);
    const deleted = deletedIndex >= 0 ? sets[deletedIndex] : undefined;
    if (!deleted) return;
    const deletedProgress = loadProgressMap(setId);
    deleteSet(setId);
    const nextSets = loadSets();
    setSets(nextSets);
    if (activeSetId === setId && nextSets[0]) {
      handleSelectSetId(nextSets[0].id);
      if (mode === 'set') setMode('home');
    }
    showToastNotification(
      'Set deleted.',
      (): void => {
        restoreSet(deleted, deletedIndex);
        saveProgressMap(deleted.id, deletedProgress);
        setSets(loadSets());
        handleSelectSetId(deleted.id);
      },
      8000
    );
  };

  const handleDeleteCard = (cardId: string): void => {
    const cardIdx = fullDeck.findIndex((c): boolean => c.id === cardId);
    const cardToDelete = cardIdx >= 0 ? fullDeck[cardIdx] : undefined;
    if (!cardToDelete) return;
    deleteCard(activeSetId, cardId);
    setSets(loadSets());
    setCurrentIndex((prev): number => Math.max(0, Math.min(prev, deck.length - 2)));
    showToastNotification(
      'Card deleted.',
      (): void => {
        insertCardAt(activeSetId, cardToDelete, cardIdx);
        setSets(loadSets());
      },
      8000
    );
  };

  const handleSaveSetGlossary = (newGlossary: Record<string, TermDefinition>): void => {
    saveSetGlossary(activeSetId, newGlossary);
    setSets(loadSets());
  };

  const handleApplyTermToSetGlossary = (term: TermDefinition): void => {
    const currentGlossary = activeSet?.glossary || {};
    handleSaveSetGlossary({ ...currentGlossary, [term.symbol]: term });
    showToastNotification(`Added "${term.symbol}" to ${activeSet?.name || 'deck'} glossary`);
  };

  const handleApplyGlossaryDefinitionToCards = (symbol: string, term: TermDefinition): void => {
    const currentSets = loadSets();
    const setIdx = currentSets.findIndex((s): boolean => s.id === activeSetId);
    if (setIdx >= 0) {
      for (const card of currentSets[setIdx].cards) {
        if (!card.terms) card.terms = [];
        const existing = card.terms.find((t): boolean => t.symbol === symbol);
        if (!existing || !existing.definition) {
          if (existing) {
            existing.name = term.name;
            existing.shortName = term.shortName;
            existing.definition = term.definition;
            existing.shortDefinition = term.shortDefinition;
            existing.units = term.units;
          } else {
            card.terms.push(term);
          }
        }
      }
      saveSet(currentSets[setIdx]);
      setSets(loadSets());
      showToastNotification(`Updated cards in "${activeSet?.name}" with "${symbol}"`);
    }
  };

  const handleCycleTermsMode = (): void => {
    const modes: TermDefinitionsSetting[] = ['on-request', 'after-answer', 'hint-before-answer', 'off'];
    const nextMode = modes[(modes.indexOf(effectiveTermsMode) + 1) % modes.length];
    setSessionTermsMode(nextMode);
    showToastNotification(TERMS_MODE_LABELS[nextMode]);
  };

  return (
    <>
      <AppShell
        mode={mode}
        sets={sets}
        activeSetId={activeSetId || ''}
        searchQuery={homeSearch}
        resolvedTheme={resolveThemeName(settings.theme)}
        onChangeMode={(next): void => {
          if (next !== 'home' && !activeSetId) {
            setShowSetSelector(true);
            return;
          }
          setOrderProgressSnapshot(progressMap);
          setMode(next);
          if (next === 'learn') {
            resetCardSessionUi();
          }
        }}
        onSelectSet={handleSelectSetId}
        onChangeSearch={(q): void => {
          setHomeSearch(q);
          if (mode !== 'home' && q.trim()) {
            setMode('home');
          }
        }}
        onToggleTheme={handleToggleTheme}
        onOpenAllSets={(): void => setShowSetSelector(true)}
        onOpenExportPdf={(): void => {
          if (activeSet) setShowExportStudio(true);
          else setShowSetSelector(true);
        }}
        onOpenImport={(): void => {
          setImportInitialText('');
          setShowImportModal(true);
        }}
        onOpenAddCard={(): void => {
          setEditingCard(undefined);
          setShowCardCreator(true);
        }}
        onOpenSettings={(): void => setShowSettings(true)}
        banner={
          <>
            {portFallback && (
              <div className="ff-status-banner" data-testid="port-fallback-banner" role="status">
                <span>
                  FormulaFlash is using a backup address because port 47821 is busy. Sets saved in earlier sessions are not shown. Close the other program or restart your computer, then reopen FormulaFlash.
                </span>
              </div>
            )}
            {storageError && (
              <div className="ff-status-banner error" data-testid="storage-error-banner" role="alert">
                <span>
                  {storageError === 'quota'
                    ? "Could not save: this device's storage for FormulaFlash is full. Download a backup, then delete sets you no longer need."
                    : storageError === 'unavailable'
                      ? 'Could not save: the browser is blocking storage (private window or disabled site data). Changes will be lost when you close this tab.'
                      : 'Saved sets could not be read and were reset. A copy of the unreadable data was kept.'}
                </span>
                <div className="ff-banner-actions">
                  {storageError === 'corrupt' ? (
                    <button
                      type="button"
                      data-testid="storage_error.download_copy_btn"
                      className="btn-secondary"
                      onClick={(): void => {
                        const raw = localStorage.getItem(STORAGE_KEY_CORRUPT_BACKUP) ?? '';
                        void downloadTextFile(raw, 'formulaflash-recovery.txt', 'text/plain');
                      }}
                    >
                      Download copy
                    </button>
                  ) : (
                    <button
                      type="button"
                      data-testid="storage_error.download_backup_btn"
                      className="btn-secondary"
                      onClick={(): void => {
                        const backup = buildBackup(new Date());
                        void downloadTextFile(
                          JSON.stringify(backup, null, 2),
                          `formulaflash-backup-${backup.exportedAt.slice(0, 10)}.json`,
                          'application/json'
                        );
                      }}
                    >
                      Download backup
                    </button>
                  )}
                  <button
                    type="button"
                    data-testid="storage_error.close_btn"
                    className="btn-secondary"
                    aria-label="Dismiss storage notice"
                    onClick={(): void => setStorageError(null)}
                  >
                    Dismiss
                  </button>
                </div>
              </div>
            )}
          </>
        }
      >
        {mode === 'home' ? (
          <HomeLibraryView
            sets={sets}
            filteredSets={filteredHomeSets}
            activeSet={activeSet}
            searchQuery={homeSearch}
            streakDays={streakDays}
            recentDays={recentDays}
            totalReviewed={studyActivity.totalReviewed}
            showCreateCard={showHomeCreateSet}
            newSetName={homeNewSetName}
            newSetCategory={homeNewSetCategory}
            onChangeSearch={setHomeSearch}
            onOpenImport={(): void => {
              setImportInitialText('');
              setShowImportModal(true);
            }}
            onToggleCreateCard={(): void => setShowHomeCreateSet((prev): boolean => !prev)}
            onChangeNewSetName={setHomeNewSetName}
            onChangeNewSetCategory={setHomeNewSetCategory}
            onCreateSetSubmit={handleHomeCreateSetSubmit}
            onCancelCreateSet={(): void => setShowHomeCreateSet(false)}
            onOpenSetInMode={handleOpenSetInMode}
            onAddStarterDeck={(deck): void => {
              if (sets.some((s): boolean => s.id === deck.id)) return;
              saveSet({
                id: deck.id,
                name: deck.title,
                category: deck.category,
                cards: deck.cards.map((card) => ({
                  ...card,
                  hint: card.hint ?? '',
                  explanation: card.explanation ?? '',
                })),
                glossary: deck.glossary ? structuredClone(deck.glossary) : {},
              });
              setSets(loadSets());
              showToastNotification(`Added "${deck.title}"`);
            }}
            onOpenExportPdf={(setId: string): void => {
              handleSelectSetId(setId);
              setShowExportStudio(true);
            }}
          />
        ) : mode === 'set' ? (
          activeSet ? (
            <SetPageView
              activeSet={activeSet}
              stats={analyticsStats}
              progressMap={progressMap}
              starredIds={starredIds}
              canDeleteSet={sets.length > 1}
              onBack={(): void => setMode('home')}
              onStartFlashcards={(): void => {
                setOrderProgressSnapshot(progressMap);
                setMode('study');
              }}
              onStartLearn={(): void => {
                setOrderProgressSnapshot(progressMap);
                setPreferredStage('auto');
                resetCardSessionUi('auto');
                setMode('learn');
              }}
              onStartWrite={(): void => {
                setOrderProgressSnapshot(progressMap);
                setPreferredStage('write');
                resetCardSessionUi('write');
                setMode('learn');
              }}
              onOpenProgress={(): void => setMode('analytics')}
              onAddCard={(): void => {
                setEditingCard(undefined);
                setShowCardCreator(true);
              }}
              onEditCard={(card): void => {
                setEditingCard(card);
                setShowCardCreator(true);
              }}
              onDeleteCard={handleDeleteCard}
              onToggleStarCard={handleToggleStarCard}
              onOpenGlossary={(): void => setShowGlossaryModal(true)}
              onOpenExportPdf={(): void => setShowExportStudio(true)}
              onOpenImport={(): void => {
                setImportInitialText('');
                setShowImportModal(true);
              }}
              onUpdateMeta={handleUpdateSetMeta}
              onDeleteSet={(): void => handleDeleteSet(activeSet.id)}
            />
          ) : null
        ) : mode === 'study' ? (
          <FlashcardsStudyView
            setName={activeSet?.name || 'Study Set'}
            totalDeckCount={fullDeck.length}
            cardsCount={deck.length}
            currentIndex={safeIndex}
            currentCard={currentCard}
            categories={categories}
            categoryFilter={categoryFilter}
            isFlipped={isFlipped}
            starredIds={starredIds}
            starredOnly={starredOnly}
            shuffleCards={settings.shuffleCards}
            effectiveTermsMode={effectiveTermsMode}
            termsModeLabel={TERMS_MODE_LABELS[effectiveTermsMode]}
            glossary={activeSet?.glossary}
            onBackToSets={(): void => setMode('home')}
            onOpenSetPage={(): void => setMode('set')}
            onChangeCategory={(cat): void => {
              setCategoryFilter(cat);
              setCurrentIndex(0);
              resetCardSessionUi();
            }}
            onToggleStarredOnly={(): void => {
              setStarredOnly((prev): boolean => !prev);
              setCurrentIndex(0);
              resetCardSessionUi();
            }}
            onToggleStarCard={handleToggleStarCard}
            onToggleOrder={handleToggleShuffleOrder}
            onReshuffle={handleReshuffleDeck}
            onCycleTermsMode={handleCycleTermsMode}
            onOpenGlossary={(): void => setShowGlossaryModal(true)}
            onFlip={(): void => setIsFlipped((prev): boolean => !prev)}
            onPrev={handlePrev}
            onNext={handleNext}
            onRateCard={(cardId, know): void => {
              updateCardProgress(cardId, know);
              showToastNotification(know ? 'Marked Know' : 'Marked Still learning');
            }}
            onEditCard={(card): void => {
              setEditingCard(card);
              setShowCardCreator(true);
            }}
            onDeleteCard={handleDeleteCard}
            onAddCard={(): void => {
              setEditingCard(undefined);
              setShowCardCreator(true);
            }}
          />
        ) : mode === 'analytics' ? (
          <Suspense fallback={<div className="modal-loading" role="status">Loading...</div>}>
            <AnalyticsView
              stats={analyticsStats}
              totalSessions={score.total > 0 ? 1 : 0}
              streakDays={Math.max(streakDays, 1)}
              recentDays={recentDays}
              totalReviewed={studyActivity.totalReviewed}
              onStartLearn={(): void => setMode('learn')}
              onStartFlashcards={(): void => setMode('study')}
            />
          </Suspense>
        ) : (
          <LearnStudyView
            setName={activeSet?.name || 'Study Set'}
            totalDeckCount={fullDeck.length}
            cardsCount={deck.length}
            currentIndex={safeIndex}
            currentCard={currentCard}
            currentProgress={currentProgress}
            categories={categories}
            categoryFilter={categoryFilter}
            shuffleCards={settings.shuffleCards}
            activeLearnStage={activeLearnStage}
            mcOptions={mcOptions}
            selectedMcIdx={selectedMcIdx}
            userAnswer={userAnswer}
            verdict={verdict}
            pendingSelfGrade={pendingSelfGrade}
            selfGradeResult={selfGradeResult}
            showHint={showHint}
            showLearnTermsHint={showLearnTermsHint}
            effectiveTermsMode={effectiveTermsMode}
            termsModeLabel={TERMS_MODE_LABELS[effectiveTermsMode]}
            score={score}
            glossary={activeSet?.glossary}
            isStarred={currentCard ? starredIds.includes(currentCard.id) : false}
            onBackToSets={(): void => setMode('home')}
            onOpenSetPage={(): void => setMode('set')}
            onChangeCategory={(cat): void => {
              setCategoryFilter(cat);
              setCurrentIndex(0);
              resetCardSessionUi();
            }}
            onToggleOrder={handleToggleShuffleOrder}
            onReshuffle={handleReshuffleDeck}
            onCycleTermsMode={handleCycleTermsMode}
            onOpenGlossary={(): void => setShowGlossaryModal(true)}
            onToggleStage={(): void => {
              const nextStage: 'mc' | 'write' = activeLearnStage === 'mc' ? 'write' : 'mc';
              setPreferredStage(nextStage);
              setLearnStageOverride(nextStage);
              setVerdict(null);
              setPendingSelfGrade(false);
              setSelfGradeResult(null);
              setSelectedMcIdx(null);
            }}
            onToggleHint={(): void => setShowHint((prev): boolean => !prev)}
            onToggleStar={(): void => {
              if (currentCard) handleToggleStarCard(currentCard.id);
            }}
            onToggleLearnTermsHint={(): void => setShowLearnTermsHint((prev): boolean => !prev)}
            onSelectMcOption={handleSelectMcOption}
            onChangeUserAnswer={setUserAnswer}
            onInsertSnippet={(snippet): void => setUserAnswer((prev): string => prev + snippet)}
            onCheckAnswer={handleCheckAnswer}
            onShowAnswer={handleShowAnswer}
            onSelfGrade={handleSelfGrade}
            onOverrideCorrect={handleOverrideCorrect}
            onAdvanceToWrite={(): void => {
              setLearnStageOverride('write');
              setVerdict(null);
              setPendingSelfGrade(false);
              setSelfGradeResult(null);
              setUserAnswer('');
              setSelectedMcIdx(null);
            }}
            onPrev={handlePrev}
            onNext={handleNext}
            onEditCard={(card): void => {
              setEditingCard(card);
              setShowCardCreator(true);
            }}
            onAddCard={(): void => {
              setEditingCard(undefined);
              setShowCardCreator(true);
            }}
          />
        )}
      </AppShell>

      {toast && (
        <aside className="toast-container ui-pulse-confirm" role="status" aria-live="polite">
          <span>{toast.message}</span>
          {toast.onUndo && (
            <button type="button" data-testid="toast.undo_btn" className="toast-btn" onClick={(): void => { toast.onUndo?.(); setToast(null); }}>
              Undo
            </button>
          )}
        </aside>
      )}

      {showCardCreator && (
        <Suspense fallback={<div className="modal-loading" role="status">Loading...</div>}>
          <CardCreatorModal
            initialCard={editingCard}
            setGlossary={activeSet?.glossary}
            deckName={activeSet?.name}
            onSave={handleSaveCard}
            onBulkAdd={(cards): void => {
              addCardsToSet(activeSetId, cards);
              setSets(loadSets());
              showToastNotification(`Imported ${cards.length} cards`);
            }}
            onApplyTermToSetGlossary={handleApplyTermToSetGlossary}
            onOpenImport={(initial): void => {
              setImportInitialText(initial || '');
              setShowImportModal(true);
            }}
            onClose={(): void => {
              setShowCardCreator(false);
              setEditingCard(undefined);
            }}
          />
        </Suspense>
      )}

      {showSetSelector && (
        <SetSelectorModal
          sets={sets}
          activeSetId={activeSetId}
          onSelectSet={(id): void => handleOpenSetInMode(id, 'set')}
          onCreateSet={handleCreateSet}
          onDeleteSet={handleDeleteSet}
          onOpenImport={(): void => {
            setImportInitialText('');
            setShowImportModal(true);
          }}
          onClose={(): void => setShowSetSelector(false)}
        />
      )}

      {showImportModal && (
        <Suspense fallback={<div className="modal-loading" role="status">Loading...</div>}>
          <ImportDeckModal
            activeSetId={activeSetId}
            activeSetName={activeSet?.name || 'Active Set'}
            initialText={importInitialText}
            onCreateSetWithCards={(name, cat, cards, glossary): void => {
              const created = createSetWithCards(name, cat, cards, glossary);
              setSets(loadSets());
              handleSelectSetId(created.id);
              setMode('set');
              requestPersistentStorage();
              showToastNotification(`Created "${created.name}" with ${cards.length} cards`);
            }}
            onAddCardsToSet={(targetSetId, cards): void => {
              addCardsToSet(targetSetId, cards);
              setSets(loadSets());
              handleSelectSetId(targetSetId);
              requestPersistentStorage();
              showToastNotification(`Added ${cards.length} cards to study set`);
            }}
            onClose={(): void => {
              setShowImportModal(false);
              setImportInitialText('');
            }}
          />
        </Suspense>
      )}

      {showGlossaryModal && activeSet && (
        <SetGlossaryModal
          key={activeSet.id}
          activeSet={activeSet}
          onSaveGlossary={handleSaveSetGlossary}
          onApplyDefinitionToCards={handleApplyGlossaryDefinitionToCards}
          onClose={(): void => setShowGlossaryModal(false)}
        />
      )}

      {showSettings && (
        <SettingsModal
          currentSettings={settings}
          onSave={handleSettingsSaved}
          onClose={(): void => setShowSettings(false)}
        />
      )}

      {showExportStudio && activeSet && (
        <Suspense fallback={<div className="modal-loading" role="status">Loading...</div>}>
          <ExportStudioModal
            activeSet={activeSet}
            onClose={(): void => setShowExportStudio(false)}
            onEditCard={(cardId): void => {
              const card = fullDeck.find((c): boolean => c.id === cardId);
              if (card) {
                setEditingCard(card);
                setShowCardCreator(true);
              }
            }}
          />
        </Suspense>
      )}
    </>
  );
};

export default App;
