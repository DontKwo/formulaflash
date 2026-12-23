import React, { Suspense } from 'react';
import { AppShell } from './components/AppShell.tsx';
import { AppBanners } from './components/AppBanners.tsx';
import { AppModalHost } from './components/AppModalHost.tsx';
import { HomeLibraryView } from './components/HomeLibraryView.tsx';
import { SetPageView } from './components/SetPageView.tsx';
import { FlashcardsStudyView } from './components/FlashcardsStudyView.tsx';
import { LearnStudyView } from './components/LearnStudyView.tsx';
import { resolveThemeName } from './components/SettingsModal.tsx';
import { TERMS_MODE_LABELS, useFormulaFlashController } from './state/useFormulaFlashController.ts';

const AnalyticsView = React.lazy(() =>
  import('./components/AnalyticsView.tsx').then((m) => ({ default: m.AnalyticsView }))
);

/**
 * Orchestrates the responsive FormulaFlash shell, active study workspace, and modal overlays.
 */
export const App: React.FC = () => {
  const c = useFormulaFlashController();

  return (
    <>
      <AppShell
        mode={c.mode}
        sets={c.sets}
        activeSetId={c.activeSetId}
        searchQuery={c.homeSearch}
        resolvedTheme={resolveThemeName(c.settings.theme)}
        onChangeMode={(next): void => {
          if (next !== 'home' && !c.activeSetId) {
            c.setShowSetSelector(true);
            return;
          }
          c.setOrderProgressSnapshot(c.progressMap);
          c.setMode(next);
          if (next === 'learn') c.resetCardSessionUi();
        }}
        onSelectSet={c.handleSelectSetId}
        onChangeSearch={(q): void => {
          c.setHomeSearch(q);
          if (c.mode !== 'home' && q.trim()) c.setMode('home');
        }}
        onToggleTheme={c.handleToggleTheme}
        onOpenAllSets={(): void => c.setShowSetSelector(true)}
        onOpenExportPdf={(): void => {
          if (c.activeSet) c.setShowExportStudio(true);
          else c.setShowSetSelector(true);
        }}
        onOpenImport={(): void => {
          c.setImportInitialText('');
          c.setShowImportModal(true);
        }}
        onOpenAddCard={(): void => {
          c.setEditingCard(undefined);
          c.setShowCardCreator(true);
        }}
        onOpenSettings={(): void => c.setShowSettings(true)}
        banner={
          <AppBanners
            portFallback={c.portFallback}
            storageError={c.storageError}
            onDismissStorageError={(): void => c.setStorageError(null)}
          />
        }
      >
        {c.mode === 'home' ? (
          <HomeLibraryView
            sets={c.sets}
            filteredSets={c.filteredHomeSets}
            activeSet={c.activeSet}
            searchQuery={c.homeSearch}
            streakDays={c.streakDays}
            recentDays={c.recentDays}
            totalReviewed={c.studyActivity.totalReviewed}
            showCreateCard={c.showHomeCreateSet}
            newSetName={c.homeNewSetName}
            newSetCategory={c.homeNewSetCategory}
            onChangeSearch={c.setHomeSearch}
            onOpenImport={(): void => {
              c.setImportInitialText('');
              c.setShowImportModal(true);
            }}
            onToggleCreateCard={(): void => c.setShowHomeCreateSet((prev): boolean => !prev)}
            onChangeNewSetName={c.setHomeNewSetName}
            onChangeNewSetCategory={c.setHomeNewSetCategory}
            onCreateSetSubmit={c.handleHomeCreateSetSubmit}
            onCancelCreateSet={(): void => c.setShowHomeCreateSet(false)}
            onOpenSetInMode={c.handleOpenSetInMode}
            onAddStarterDeck={c.handleAddStarterDeck}
            onOpenExportPdf={(setId: string): void => {
              c.handleSelectSetId(setId);
              c.setShowExportStudio(true);
            }}
          />
        ) : c.mode === 'set' ? (
          c.activeSet ? (
            <SetPageView
              activeSet={c.activeSet}
              stats={c.analyticsStats}
              progressMap={c.progressMap}
              starredIds={c.starredIds}
              canDeleteSet={c.sets.length > 1}
              onBack={(): void => c.setMode('home')}
              onStartFlashcards={(): void => {
                c.setOrderProgressSnapshot(c.progressMap);
                c.setMode('study');
              }}
              onStartLearn={(): void => {
                c.setOrderProgressSnapshot(c.progressMap);
                c.setPreferredStage('auto');
                c.resetCardSessionUi('auto');
                c.setMode('learn');
              }}
              onStartWrite={(): void => {
                c.setOrderProgressSnapshot(c.progressMap);
                c.setPreferredStage('write');
                c.resetCardSessionUi('write');
                c.setMode('learn');
              }}
              onOpenProgress={(): void => c.setMode('analytics')}
              onAddCard={(): void => {
                c.setEditingCard(undefined);
                c.setShowCardCreator(true);
              }}
              onEditCard={(card): void => {
                c.setEditingCard(card);
                c.setShowCardCreator(true);
              }}
              onDeleteCard={c.handleDeleteCard}
              onToggleStarCard={c.handleToggleStarCard}
              onOpenGlossary={(): void => c.setShowGlossaryModal(true)}
              onOpenExportPdf={(): void => c.setShowExportStudio(true)}
              onOpenImport={(): void => {
                c.setImportInitialText('');
                c.setShowImportModal(true);
              }}
              onUpdateMeta={c.handleUpdateSetMeta}
              onDeleteSet={(): void => c.handleDeleteSet(c.activeSet!.id)}
            />
          ) : null
        ) : c.mode === 'study' ? (
          <FlashcardsStudyView
            setName={c.activeSet?.name || 'Study Set'}
            totalDeckCount={c.fullDeck.length}
            cardsCount={c.deck.length}
            currentIndex={c.safeIndex}
            currentCard={c.currentCard}
            categories={c.categories}
            categoryFilter={c.categoryFilter}
            isFlipped={c.isFlipped}
            starredIds={c.starredIds}
            starredOnly={c.starredOnly}
            shuffleCards={c.settings.shuffleCards}
            effectiveTermsMode={c.effectiveTermsMode}
            termsModeLabel={TERMS_MODE_LABELS[c.effectiveTermsMode]}
            glossary={c.activeSet?.glossary}
            onBackToSets={(): void => c.setMode('home')}
            onOpenSetPage={(): void => c.setMode('set')}
            onChangeCategory={(cat): void => {
              c.setCategoryFilter(cat);
              c.setCurrentIndex(0);
              c.resetCardSessionUi();
            }}
            onToggleStarredOnly={(): void => {
              c.setStarredOnly((prev): boolean => !prev);
              c.setCurrentIndex(0);
              c.resetCardSessionUi();
            }}
            onToggleStarCard={c.handleToggleStarCard}
            onToggleOrder={c.handleToggleShuffleOrder}
            onReshuffle={c.handleReshuffleDeck}
            onCycleTermsMode={c.handleCycleTermsMode}
            onOpenGlossary={(): void => c.setShowGlossaryModal(true)}
            onFlip={(): void => c.setIsFlipped((prev): boolean => !prev)}
            onPrev={c.handlePrev}
            onNext={c.handleNext}
            onRateCard={(cardId, know): void => {
              c.updateCardProgress(cardId, know);
              c.showToastNotification(know ? 'Marked Know' : 'Marked Still learning');
            }}
            onEditCard={(card): void => {
              c.setEditingCard(card);
              c.setShowCardCreator(true);
            }}
            onDeleteCard={c.handleDeleteCard}
            onAddCard={(): void => {
              c.setEditingCard(undefined);
              c.setShowCardCreator(true);
            }}
          />
        ) : c.mode === 'analytics' ? (
          <Suspense fallback={<div className="modal-loading" role="status">Loading...</div>}>
            <AnalyticsView
              stats={c.analyticsStats}
              totalSessions={c.score.total > 0 ? 1 : 0}
              streakDays={Math.max(c.streakDays, 1)}
              recentDays={c.recentDays}
              totalReviewed={c.studyActivity.totalReviewed}
              onStartLearn={(): void => c.setMode('learn')}
              onStartFlashcards={(): void => c.setMode('study')}
            />
          </Suspense>
        ) : (
          <LearnStudyView
            setName={c.activeSet?.name || 'Study Set'}
            totalDeckCount={c.fullDeck.length}
            cardsCount={c.deck.length}
            currentIndex={c.safeIndex}
            currentCard={c.currentCard}
            currentProgress={c.currentProgress}
            categories={c.categories}
            categoryFilter={c.categoryFilter}
            shuffleCards={c.settings.shuffleCards}
            activeLearnStage={c.activeLearnStage}
            mcOptions={c.mcOptions}
            selectedMcIdx={c.selectedMcIdx}
            userAnswer={c.userAnswer}
            verdict={c.verdict}
            pendingSelfGrade={c.pendingSelfGrade}
            selfGradeResult={c.selfGradeResult}
            showHint={c.showHint}
            showLearnTermsHint={c.showLearnTermsHint}
            effectiveTermsMode={c.effectiveTermsMode}
            termsModeLabel={TERMS_MODE_LABELS[c.effectiveTermsMode]}
            score={c.score}
            glossary={c.activeSet?.glossary}
            isStarred={c.currentCard ? c.starredIds.includes(c.currentCard.id) : false}
            onBackToSets={(): void => c.setMode('home')}
            onOpenSetPage={(): void => c.setMode('set')}
            onChangeCategory={(cat): void => {
              c.setCategoryFilter(cat);
              c.setCurrentIndex(0);
              c.resetCardSessionUi();
            }}
            onToggleOrder={c.handleToggleShuffleOrder}
            onReshuffle={c.handleReshuffleDeck}
            onCycleTermsMode={c.handleCycleTermsMode}
            onOpenGlossary={(): void => c.setShowGlossaryModal(true)}
            onToggleStage={(): void => {
              const nextStage: 'mc' | 'write' = c.activeLearnStage === 'mc' ? 'write' : 'mc';
              c.setPreferredStage(nextStage);
              c.setLearnStageOverride(nextStage);
              c.setVerdict(null);
              c.setPendingSelfGrade(false);
              c.setSelfGradeResult(null);
              c.setSelectedMcIdx(null);
            }}
            onToggleHint={(): void => c.setShowHint((prev): boolean => !prev)}
            onToggleStar={(): void => {
              if (c.currentCard) c.handleToggleStarCard(c.currentCard.id);
            }}
            onToggleLearnTermsHint={(): void => c.setShowLearnTermsHint((prev): boolean => !prev)}
            onSelectMcOption={c.handleSelectMcOption}
            onChangeUserAnswer={c.setUserAnswer}
            onInsertSnippet={(snippet): void => c.setUserAnswer((prev): string => prev + snippet)}
            onCheckAnswer={c.handleCheckAnswer}
            onShowAnswer={c.handleShowAnswer}
            onSelfGrade={c.handleSelfGrade}
            onOverrideCorrect={c.handleOverrideCorrect}
            onAdvanceToWrite={(): void => {
              c.setLearnStageOverride('write');
              c.setVerdict(null);
              c.setPendingSelfGrade(false);
              c.setSelfGradeResult(null);
              c.setUserAnswer('');
              c.setSelectedMcIdx(null);
            }}
            onPrev={c.handlePrev}
            onNext={c.handleNext}
            onEditCard={(card): void => {
              c.setEditingCard(card);
              c.setShowCardCreator(true);
            }}
            onAddCard={(): void => {
              c.setEditingCard(undefined);
              c.setShowCardCreator(true);
            }}
          />
        )}
      </AppShell>

      <AppModalHost
        sets={c.sets}
        activeSet={c.activeSet}
        activeSetId={c.activeSetId}
        fullDeck={c.fullDeck}
        editingCard={c.editingCard}
        settings={c.settings}
        toast={c.toast}
        onDismissToast={(): void => c.setToast(null)}
        showCardCreator={c.showCardCreator}
        showSetSelector={c.showSetSelector}
        showImportModal={c.showImportModal}
        showGlossaryModal={c.showGlossaryModal}
        showSettings={c.showSettings}
        showExportStudio={c.showExportStudio}
        importInitialText={c.importInitialText}
        onSaveCard={c.handleSaveCard}
        onBulkAddCards={c.handleBulkAddCards}
        onApplyTermToGlossary={c.handleApplyTermToSetGlossary}
        onCloseCardCreator={(): void => {
          c.setShowCardCreator(false);
          c.setEditingCard(undefined);
        }}
        onOpenImport={(initial): void => {
          c.setImportInitialText(initial || '');
          c.setShowImportModal(true);
        }}
        onSelectSet={(id): void => c.handleOpenSetInMode(id, 'set')}
        onCreateSet={c.handleCreateSet}
        onDeleteSet={c.handleDeleteSet}
        onCloseSetSelector={(): void => c.setShowSetSelector(false)}
        onCreateSetWithCards={c.handleCreateSetWithCards}
        onAddCardsToSet={c.handleAddCardsToSet}
        onCloseImport={(): void => {
          c.setShowImportModal(false);
          c.setImportInitialText('');
        }}
        onSaveSetGlossary={c.handleSaveSetGlossary}
        onApplyGlossaryDefinitionToCards={c.handleApplyGlossaryDefinitionToCards}
        onCloseGlossary={(): void => c.setShowGlossaryModal(false)}
        onSaveSettings={c.handleSettingsSaved}
        onCloseSettings={(): void => c.setShowSettings(false)}
        onCloseExportStudio={(): void => c.setShowExportStudio(false)}
        onEditCardById={(cardId): void => {
          const card = c.fullDeck.find((item): boolean => item.id === cardId);
          if (card) {
            c.setEditingCard(card);
            c.setShowCardCreator(true);
          }
        }}
      />
    </>
  );
};

export default App;
