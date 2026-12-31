import { useState, useCallback, useEffect, useMemo, useRef } from 'react';
import type React from 'react';
import { importFlashsetFromUrlFragment, registry, type Verdict, type TermDefinition, type StarterDeck } from '@formulaflash/core';
import type { ShellMode } from '../components/AppShell.tsx';
import {
  applyTheme,
  loadSettings,
  saveSettings,
  resolveThemeName,
  type AppSettings,
  type TermDefinitionsSetting,
} from '../components/SettingsModal.tsx';
import {
  addCardsToSet,
  createSetWithCards,
  deleteCard,
  deleteSet,
  insertCardAt,
  loadSets,
  restoreSet,
  saveCard,
  saveSet,
  saveSetGlossary,
  updateSetMetadata,
  type FlashcardSet,
} from '../data/storage.ts';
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
} from '../data/progress-storage.ts';
import { STORAGE_KEY_PRE_RESTORE, undoRestore } from '../data/backup.ts';
import { safeSetItem, STORAGE_ERROR_EVENT, type StorageFailure } from '../data/safe-storage.ts';
import { buildDuePriorityOrder, createShuffleSeed } from '../data/deck-order.ts';
import type { FlashcardItem } from '../data/sample-deck.ts';

export type LearnQuestionStage = 'auto' | 'mc' | 'write';

export interface ToastState {
  message: string;
  onUndo?: () => void;
}

export const TERMS_MODE_LABELS: Record<TermDefinitionsSetting, string> = {
  'on-request': 'Terms: On Click',
  'after-answer': 'Terms: Auto-Show',
  'hint-before-answer': 'Terms: Hint First',
  'off': 'Terms: Off',
};

function buildMcChoices(currentCard: FlashcardItem | undefined, fullDeck: readonly FlashcardItem[]): FlashcardItem[] {
  if (!currentCard) return [];
  const pool = fullDeck.filter((card): boolean => card.id !== currentCard.id && card.latexAnswer !== currentCard.latexAnswer);
  const orderedPool = [
    ...pool.filter((card): boolean => card.category === currentCard.category),
    ...pool.filter((card): boolean => card.category !== currentCard.category),
  ];
  let seed = 17;
  for (let idx = 0; idx < currentCard.id.length; idx++) {
    seed = (seed * 31 + currentCard.id.charCodeAt(idx)) >>> 0;
  }
  const rand = (): number => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const distractors: FlashcardItem[] = [];
  const working = [...orderedPool];
  while (distractors.length < 3 && working.length > 0) {
    const picked = working.splice(Math.floor(rand() * working.length), 1)[0];
    if (!distractors.some((distractor): boolean => distractor.latexAnswer === picked.latexAnswer)) {
      distractors.push(picked);
    }
  }
  const choices = [currentCard, ...distractors];
  for (let idx = choices.length - 1; idx > 0; idx--) {
    const swapIdx = Math.floor(rand() * (idx + 1));
    const swapChoice = choices[idx];
    choices[idx] = choices[swapIdx];
    choices[swapIdx] = swapChoice;
  }
  return choices;
}

export interface FormulaFlashController {
  sets: FlashcardSet[];
  setSets: React.Dispatch<React.SetStateAction<FlashcardSet[]>>;
  activeSet?: FlashcardSet;
  activeSetId: string;
  fullDeck: FlashcardItem[];
  filteredHomeSets: FlashcardSet[];
  categories: string[];
  deck: FlashcardItem[];
  safeIndex: number;
  currentCard?: FlashcardItem;
  currentProgress: CardLearnRecord;
  activeLearnStage: 'mc' | 'write';
  mcOptions: FlashcardItem[];
  analyticsStats: ReturnType<typeof computeMasteryStats>;
  streakDays: number;
  recentDays: ReturnType<typeof getLastSevenDayActivity>;
  mode: ShellMode;
  setMode: React.Dispatch<React.SetStateAction<ShellMode>>;
  categoryFilter: string;
  setCategoryFilter: React.Dispatch<React.SetStateAction<string>>;
  starredOnly: boolean;
  setStarredOnly: React.Dispatch<React.SetStateAction<boolean>>;
  currentIndex: number;
  setCurrentIndex: React.Dispatch<React.SetStateAction<number>>;
  isFlipped: boolean;
  setIsFlipped: React.Dispatch<React.SetStateAction<boolean>>;
  homeSearch: string;
  setHomeSearch: React.Dispatch<React.SetStateAction<string>>;
  showHomeCreateSet: boolean;
  setShowHomeCreateSet: React.Dispatch<React.SetStateAction<boolean>>;
  homeNewSetName: string;
  setHomeNewSetName: React.Dispatch<React.SetStateAction<string>>;
  homeNewSetCategory: string;
  setHomeNewSetCategory: React.Dispatch<React.SetStateAction<string>>;
  userAnswer: string;
  setUserAnswer: React.Dispatch<React.SetStateAction<string>>;
  verdict: Verdict | null;
  setVerdict: React.Dispatch<React.SetStateAction<Verdict | null>>;
  pendingSelfGrade: boolean;
  setPendingSelfGrade: React.Dispatch<React.SetStateAction<boolean>>;
  selfGradeResult: 'right' | 'wrong' | null;
  setSelfGradeResult: React.Dispatch<React.SetStateAction<'right' | 'wrong' | null>>;
  showHint: boolean;
  setShowHint: React.Dispatch<React.SetStateAction<boolean>>;
  showLearnTermsHint: boolean;
  setShowLearnTermsHint: React.Dispatch<React.SetStateAction<boolean>>;
  setPreferredStage: React.Dispatch<React.SetStateAction<LearnQuestionStage>>;
  setLearnStageOverride: React.Dispatch<React.SetStateAction<LearnQuestionStage>>;
  selectedMcIdx: number | null;
  setSelectedMcIdx: React.Dispatch<React.SetStateAction<number | null>>;
  score: { correct: number; total: number };
  toast: ToastState | null;
  setToast: React.Dispatch<React.SetStateAction<ToastState | null>>;
  progressMap: Record<string, CardLearnRecord>;
  setOrderProgressSnapshot: React.Dispatch<React.SetStateAction<Record<string, CardLearnRecord>>>;
  starredIds: string[];
  studyActivity: StudyActivity;
  settings: AppSettings;
  effectiveTermsMode: TermDefinitionsSetting;
  showCardCreator: boolean;
  setShowCardCreator: React.Dispatch<React.SetStateAction<boolean>>;
  editingCard?: FlashcardItem;
  setEditingCard: React.Dispatch<React.SetStateAction<FlashcardItem | undefined>>;
  showSetSelector: boolean;
  setShowSetSelector: React.Dispatch<React.SetStateAction<boolean>>;
  showSettings: boolean;
  setShowSettings: React.Dispatch<React.SetStateAction<boolean>>;
  showGlossaryModal: boolean;
  setShowGlossaryModal: React.Dispatch<React.SetStateAction<boolean>>;
  showExportStudio: boolean;
  setShowExportStudio: React.Dispatch<React.SetStateAction<boolean>>;
  showImportModal: boolean;
  setShowImportModal: React.Dispatch<React.SetStateAction<boolean>>;
  storageError: StorageFailure | null;
  setStorageError: React.Dispatch<React.SetStateAction<StorageFailure | null>>;
  portFallback: boolean;
  importInitialText: string;
  setImportInitialText: React.Dispatch<React.SetStateAction<string>>;
  showToastNotification: (message: string, onUndo?: () => void, durationMs?: number) => void;
  resetCardSessionUi: (stageOverride?: LearnQuestionStage) => void;
  updateCardProgress: (cardId: string, correct: boolean) => void;
  handleNext: () => void;
  handlePrev: () => void;
  handleSelectSetId: (id: string) => void;
  handleOpenSetInMode: (setId: string, nextMode: ShellMode) => void;
  handleToggleTheme: () => void;
  handleToggleShuffleOrder: () => void;
  handleReshuffleDeck: () => void;
  handleSettingsSaved: (newSettings: AppSettings) => void;
  handleToggleStarCard: (cardId: string) => void;
  handleSelectMcOption: (idx: number) => void;
  handleCheckAnswer: () => void;
  handleSelfGrade: (wasRight: boolean) => void;
  handleOverrideCorrect: () => void;
  handleShowAnswer: () => void;
  requestPersistentStorage: () => void;
  handleCreateSet: (name: string, category: string) => void;
  handleHomeCreateSetSubmit: () => void;
  handleDeleteSet: (setId: string) => void;
  handleDeleteCard: (cardId: string) => void;
  handleSaveSetGlossary: (newGlossary: Record<string, TermDefinition>) => void;
  handleApplyTermToSetGlossary: (term: TermDefinition) => void;
  handleApplyGlossaryDefinitionToCards: (symbol: string, term: TermDefinition) => void;
  handleAddStarterDeck: (deckItem: StarterDeck) => void;
  handleUpdateSetMeta: (name: string, category: string) => void;
  handleSaveCard: (card: FlashcardItem) => void;
  handleBulkAddCards: (cards: FlashcardItem[]) => void;
  handleCreateSetWithCards: (name: string, cat: string, cards: FlashcardItem[], glossary?: Record<string, TermDefinition>) => void;
  handleAddCardsToSet: (targetSetId: string, cards: FlashcardItem[]) => void;
  handleCycleTermsMode: () => void;
}

export function useFormulaFlashController(): FormulaFlashController {
  const [sets, setSets] = useState<FlashcardSet[]>(() => loadSets());
  const [activeSetId, setActiveSetId] = useState<string | null>(() => {
    const saved = localStorage.getItem('formulaflash_active_set');
    return saved && loadSets().some((setItem): boolean => setItem.id === saved) ? saved : null;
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
  const lastOutcomeRef = useRef<{ cardId: string; before: CardLearnRecord | undefined; overridden: boolean } | null>(null);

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
  const [importInitialText, setImportInitialText] = useState('');

  const portFallback = useMemo(
    (): boolean => typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('portFallback') === '1',
    []
  );

  useEffect((): (() => void) | void => {
    applyTheme(settings.theme);
    if (settings.theme !== 'system' || typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
    const onTheme = (): void => applyTheme('system');
    mediaQuery.addEventListener('change', onTheme);
    return (): void => mediaQuery.removeEventListener('change', onTheme);
  }, [settings.theme]);

  useEffect((): void => {
    window.scrollTo({ top: 0, behavior: 'instant' });
  }, [mode]);

  const activeSet = activeSetId ? sets.find((setItem): boolean => setItem.id === activeSetId) : undefined;
  const fullDeck = useMemo((): FlashcardItem[] => activeSet?.cards || [], [activeSet]);
  const filteredHomeSets = useMemo((): FlashcardSet[] => {
    const searchQuery = homeSearch.trim().toLowerCase();
    return searchQuery
      ? sets.filter((setItem): boolean => setItem.name.toLowerCase().includes(searchQuery) || setItem.category.toLowerCase().includes(searchQuery))
      : sets;
  }, [sets, homeSearch]);

  const categories = useMemo((): string[] => {
    const seen = new Set<string>();
    for (const card of fullDeck) if (card.category) seen.add(card.category);
    return Array.from(seen);
  }, [fullDeck]);

  const filteredDeck = useMemo((): FlashcardItem[] => {
    return fullDeck.filter((card): boolean => {
      if (categoryFilter !== 'all' && card.category !== categoryFilter) return false;
      if (starredOnly && mode === 'study' && !starredIds.includes(card.id)) return false;
      return true;
    });
  }, [fullDeck, categoryFilter, starredOnly, mode, starredIds]);

  const deck = useMemo(
    (): FlashcardItem[] => buildDuePriorityOrder(filteredDeck, orderProgressSnapshot, settings.shuffleCards, shuffleSeed),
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
    learnStageOverride !== 'auto' ? learnStageOverride : currentProgress.level === 0 ? 'mc' : 'write';

  const mcOptions = useMemo((): FlashcardItem[] => buildMcChoices(currentCard, fullDeck), [currentCard, fullDeck]);
  const analyticsStats = useMemo(() => computeMasteryStats(fullDeck, progressMap), [fullDeck, progressMap]);
  const streakDays = useMemo(() => computeStreakDays(studyActivity.dates), [studyActivity.dates]);
  const recentDays = useMemo(() => getLastSevenDayActivity(studyActivity.dates), [studyActivity.dates]);

  const showToastNotification = useCallback((message: string, onUndo?: () => void, durationMs: number = 4500): void => {
    setToast({ message, onUndo });
    setTimeout((): void => {
      setToast((prev): ToastState | null => {
        if (prev?.message === message) {
          if (message === 'Backup restored.') localStorage.removeItem(STORAGE_KEY_PRE_RESTORE);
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
      void importFlashsetFromUrlFragment(window.location.hash)
        .then((bundle): void => {
          setImportInitialText(JSON.stringify(bundle, null, 2));
          setShowImportModal(true);
          window.history.replaceState(null, '', window.location.pathname + window.location.search);
        })
        .catch((err: unknown): void => showToastNotification(err instanceof Error ? err.message : 'Unable to open shared deck link.'));
    }
    if (typeof sessionStorage !== 'undefined' && sessionStorage.getItem('formulaflash_just_restored') === '1') {
      sessionStorage.removeItem('formulaflash_just_restored');
      if (localStorage.getItem(STORAGE_KEY_PRE_RESTORE)) {
        showToastNotification('Backup restored.', (): void => {
          if (undoRestore()) window.location.reload();
        }, 15000);
      }
    }
    return (): void => window.removeEventListener(STORAGE_ERROR_EVENT, handleStorageErr);
  }, [showToastNotification]);

  const resetCardSessionUi = useCallback((stageOverride?: LearnQuestionStage): void => {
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
  }, [preferredStage]);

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

  const handleSelectSetId = useCallback((id: string): void => {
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
  }, [resetCardSessionUi]);

  const handleOpenSetInMode = (setId: string, nextMode: ShellMode): void => {
    handleSelectSetId(setId);
    setMode(nextMode);
  };

  const handleToggleTheme = (): void => {
    const nextTheme = resolveThemeName(settings.theme) === 'dark' ? 'light' : 'dark';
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
    if (nextShuffle) setShuffleSeed(createShuffleSeed());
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
      if (newSettings.shuffleCards) setShuffleSeed(createShuffleSeed());
      resetCardSessionUi();
    }
  };

  const handleToggleStarCard = useCallback((cardId: string): void => {
    setStarredIds(toggleStarredId(activeSetId, cardId));
  }, [activeSetId]);

  const handleSelectMcOption = useCallback((idx: number): void => {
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
    setScore((prev) => ({ correct: prev.correct + (isRight ? 1 : 0), total: prev.total + 1 }));
  }, [currentCard, mcOptions, verdict, updateCardProgress]);

  const handleCheckAnswer = useCallback((): void => {
    if (!userAnswer.trim() || !currentCard) return;
    const checker = registry.getChecker(currentCard.checker || 'math') || registry.getChecker('math');
    if (!checker) return;
    const opts = {
      accentsMatter: settings.accentsMatter,
      greekVariantsEqual: settings.greekVariantsEqual,
      allowSideSwap: settings.allowSideSwap,
      decimalComma: settings.decimalComma,
    };
    let result = checker.check(userAnswer.trim(), currentCard.latexAnswer, opts);
    if (!result.correct && currentCard.alternates) {
      for (const alt of currentCard.alternates) {
        const altRes = checker.check(userAnswer.trim(), alt, opts);
        if (altRes.correct) {
          result = altRes;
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
    lastOutcomeRef.current = result.correct ? null : { cardId: currentCard.id, before: progressMap[currentCard.id], overridden: false };
    updateCardProgress(currentCard.id, result.correct);
    setScore((prev) => ({ correct: prev.correct + (result.correct ? 1 : 0), total: prev.total + 1 }));
  }, [userAnswer, currentCard, settings, progressMap, updateCardProgress]);

  const handleSelfGrade = useCallback((wasRight: boolean): void => {
    if (!currentCard || !pendingSelfGrade) return;
    updateCardProgress(currentCard.id, wasRight);
    setScore((prev) => ({ correct: prev.correct + (wasRight ? 1 : 0), total: prev.total + 1 }));
    setPendingSelfGrade(false);
    setSelfGradeResult(wasRight ? 'right' : 'wrong');
  }, [currentCard, pendingSelfGrade, updateCardProgress]);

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
    setVerdict({ correct: false, via: 'normalized', message: 'Revealed answer' });
  }, [currentCard, activeLearnStage]);

  const requestPersistentStorage = (): void => {
    if (typeof navigator !== 'undefined' && navigator.storage?.persist) void navigator.storage.persist();
  };

  const handleCreateSet = (name: string, category: string): void => {
    const newSet: FlashcardSet = {
      id: typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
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

  const handleDeleteSet = (setId: string): void => {
    if (sets.length <= 1) return;
    const deletedIndex = sets.findIndex((setItem): boolean => setItem.id === setId);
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
    showToastNotification('Set deleted.', (): void => {
      restoreSet(deleted, deletedIndex);
      saveProgressMap(deleted.id, deletedProgress);
      setSets(loadSets());
      handleSelectSetId(deleted.id);
    }, 8000);
  };

  const handleDeleteCard = (cardId: string): void => {
    const cardIdx = fullDeck.findIndex((card): boolean => card.id === cardId);
    const cardToDelete = cardIdx >= 0 ? fullDeck[cardIdx] : undefined;
    if (!cardToDelete) return;
    deleteCard(activeSetId, cardId);
    setSets(loadSets());
    setCurrentIndex((prev): number => Math.max(0, Math.min(prev, deck.length - 2)));
    showToastNotification('Card deleted.', (): void => {
      insertCardAt(activeSetId, cardToDelete, cardIdx);
      setSets(loadSets());
    }, 8000);
  };

  const handleSaveSetGlossary = (newGlossary: Record<string, TermDefinition>): void => {
    saveSetGlossary(activeSetId, newGlossary);
    setSets(loadSets());
  };

  const handleApplyTermToSetGlossary = (term: TermDefinition): void => {
    handleSaveSetGlossary({ ...(activeSet?.glossary || {}), [term.symbol]: term });
    showToastNotification(`Added "${term.symbol}" to ${activeSet?.name || 'deck'} glossary`);
  };

  const handleApplyGlossaryDefinitionToCards = (symbol: string, term: TermDefinition): void => {
    const currentSets = loadSets();
    const setIdx = currentSets.findIndex((setItem): boolean => setItem.id === activeSetId);
    if (setIdx < 0) return;
    for (const card of currentSets[setIdx].cards) {
      if (!card.terms) card.terms = [];
      const existing = card.terms.find((termEntry): boolean => termEntry.symbol === symbol);
      if (!existing) {
        card.terms.push(term);
      } else if (!existing.definition) {
        existing.name = term.name;
        existing.shortName = term.shortName;
        existing.definition = term.definition;
        existing.shortDefinition = term.shortDefinition;
        existing.units = term.units;
      }
    }
    saveSet(currentSets[setIdx]);
    setSets(loadSets());
    showToastNotification(`Updated cards in "${activeSet?.name}" with "${symbol}"`);
  };

  const handleAddStarterDeck = (deckItem: StarterDeck): void => {
    if (sets.some((setItem): boolean => setItem.id === deckItem.id)) return;
    saveSet({
      id: deckItem.id,
      name: deckItem.title,
      category: deckItem.category,
      cards: deckItem.cards.map((card) => ({ ...card, hint: card.hint ?? '', explanation: card.explanation ?? '' })),
      glossary: deckItem.glossary ? structuredClone(deckItem.glossary) : {},
    });
    setSets(loadSets());
    showToastNotification(`Added "${deckItem.title}"`);
  };

  return {
    sets, setSets, activeSet, activeSetId: activeSetId || '', fullDeck, filteredHomeSets, categories, deck,
    safeIndex, currentCard, currentProgress, activeLearnStage, mcOptions, analyticsStats, streakDays, recentDays,
    mode, setMode, categoryFilter, setCategoryFilter, starredOnly, setStarredOnly, currentIndex, setCurrentIndex,
    isFlipped, setIsFlipped, homeSearch, setHomeSearch, showHomeCreateSet, setShowHomeCreateSet,
    homeNewSetName, setHomeNewSetName, homeNewSetCategory, setHomeNewSetCategory,
    userAnswer, setUserAnswer, verdict, setVerdict, pendingSelfGrade, setPendingSelfGrade,
    selfGradeResult, setSelfGradeResult, showHint, setShowHint, showLearnTermsHint, setShowLearnTermsHint,
    setPreferredStage, setLearnStageOverride, selectedMcIdx, setSelectedMcIdx, score, toast, setToast,
    progressMap, setOrderProgressSnapshot, starredIds, studyActivity, settings, effectiveTermsMode,
    showCardCreator, setShowCardCreator, editingCard, setEditingCard, showSetSelector, setShowSetSelector,
    showSettings, setShowSettings, showGlossaryModal, setShowGlossaryModal, showExportStudio, setShowExportStudio,
    showImportModal, setShowImportModal, storageError, setStorageError, portFallback, importInitialText, setImportInitialText,
    showToastNotification, resetCardSessionUi, updateCardProgress, handleNext, handlePrev, handleSelectSetId,
    handleOpenSetInMode, handleToggleTheme, handleToggleShuffleOrder, handleReshuffleDeck, handleSettingsSaved,
    handleToggleStarCard, handleSelectMcOption, handleCheckAnswer, handleSelfGrade, handleOverrideCorrect,
    handleShowAnswer, requestPersistentStorage, handleCreateSet, handleHomeCreateSetSubmit, handleDeleteSet,
    handleDeleteCard, handleSaveSetGlossary, handleApplyTermToSetGlossary, handleApplyGlossaryDefinitionToCards,
    handleAddStarterDeck,
    handleUpdateSetMeta: (name: string, category: string): void => {
      const updated = updateSetMetadata(activeSetId, name, category);
      if (updated) {
        setSets(loadSets());
        showToastNotification(`Updated "${updated.name}"`);
      }
    },
    handleSaveCard: (card: FlashcardItem): void => {
      saveCard(activeSetId, card);
      setSets(loadSets());
      setEditingCard(undefined);
      showToastNotification(`Card "${card.title}" saved`);
    },
    handleBulkAddCards: (cards: FlashcardItem[]): void => {
      addCardsToSet(activeSetId, cards);
      setSets(loadSets());
      showToastNotification(`Imported ${cards.length} cards`);
    },
    handleCreateSetWithCards: (name: string, cat: string, cards: FlashcardItem[], glossary?: Record<string, TermDefinition>): void => {
      const created = createSetWithCards(name, cat, cards, glossary);
      setSets(loadSets());
      handleSelectSetId(created.id);
      setMode('set');
      requestPersistentStorage();
      showToastNotification(`Created "${created.name}" with ${cards.length} cards`);
    },
    handleAddCardsToSet: (targetSetId: string, cards: FlashcardItem[]): void => {
      addCardsToSet(targetSetId, cards);
      setSets(loadSets());
      handleSelectSetId(targetSetId);
      requestPersistentStorage();
      showToastNotification(`Added ${cards.length} cards to study set`);
    },
    handleCycleTermsMode: (): void => {
      const modes: TermDefinitionsSetting[] = ['on-request', 'after-answer', 'hint-before-answer', 'off'];
      const nextMode = modes[(modes.indexOf(effectiveTermsMode) + 1) % modes.length];
      setSessionTermsMode(nextMode);
      showToastNotification(TERMS_MODE_LABELS[nextMode]);
    },
  };
}
