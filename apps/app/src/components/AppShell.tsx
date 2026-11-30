import React, { useEffect, useState } from 'react';
import type { FlashcardSet } from '../data/storage.ts';
import {
  FilePdfIcon,
  FlashcardsIcon,
  HomeIcon,
  LayersIcon,
  LearnIcon,
  MoonIcon,
  PlusIcon,
  ProgressIcon,
  SearchIcon,
  SettingsIcon,
  SidebarIcon,
  SunIcon,
  UploadIcon,
} from './Icons.tsx';

export type ShellMode = 'home' | 'set' | 'learn' | 'study' | 'analytics';

export interface AppShellProps {
  mode: ShellMode;
  sets: readonly FlashcardSet[];
  activeSetId: string;
  searchQuery: string;
  resolvedTheme: 'light' | 'dark';
  onChangeMode: (next: ShellMode) => void;
  onSelectSet: (setId: string) => void;
  onChangeSearch: (query: string) => void;
  onToggleTheme: () => void;
  onOpenAllSets: () => void;
  onOpenExportPdf: () => void;
  onOpenImport: () => void;
  onOpenAddCard: () => void;
  onOpenSettings: () => void;
  children: React.ReactNode;
}

const MODE_LABELS: Record<ShellMode, string> = {
  home: 'Your Library',
  set: 'Study Set',
  study: 'Flashcards',
  learn: 'Learn Mode',
  analytics: 'Study Progress',
};

function useIsMobileViewport(): boolean {
  const [isMobile, setIsMobile] = useState<boolean>(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
    return window.matchMedia('(max-width: 767px)').matches;
  });

  useEffect((): (() => void) | void => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(max-width: 767px)');
    const onChange = (): void => setIsMobile(mq.matches);
    setIsMobile(mq.matches);
    mq.addEventListener('change', onChange);
    return (): void => mq.removeEventListener('change', onChange);
  }, []);

  return isMobile;
}

// Render Quizlet/Knowt desktop sidebar shell on wide screens and fixed bottom tabs on mobile.
export const AppShell: React.FC<AppShellProps> = ({
  mode,
  sets,
  activeSetId,
  searchQuery,
  resolvedTheme,
  onChangeMode,
  onSelectSet,
  onChangeSearch,
  onToggleTheme,
  onOpenAllSets,
  onOpenExportPdf,
  onOpenImport,
  onOpenAddCard,
  onOpenSettings,
  children,
}) => {
  const isMobile = useIsMobileViewport();
  const [collapsed, setCollapsed] = useState(false);

  const navTabs: Array<{ id: ShellMode; testId: string; label: string; icon: React.ReactNode }> = [
    { id: 'home', testId: 'mode-tab-home', label: 'Home', icon: <HomeIcon size={18} /> },
    { id: 'set', testId: 'mode-tab-set', label: 'Set Overview', icon: <LayersIcon size={18} /> },
    { id: 'study', testId: 'mode-tab-study', label: 'Flashcards', icon: <FlashcardsIcon size={18} /> },
    { id: 'learn', testId: 'mode-tab-learn', label: 'Learn', icon: <LearnIcon size={18} /> },
    { id: 'analytics', testId: 'mode-tab-analytics', label: 'Progress', icon: <ProgressIcon size={18} /> },
  ];

  if (isMobile) {
    return (
      <div className="ff-shell">
        <div className="ff-main-column">
          <header className="ff-mobile-header" role="banner">
            <button
              type="button"
              className="ff-mobile-brand"
              data-testid="brand-home-btn"
              onClick={(): void => onChangeMode('home')}
              aria-label="FormulaFlash Home"
            >
              <img src="./icon-192.png" alt="" className="ff-brand-icon" />
              <span className="ff-mobile-title">{MODE_LABELS[mode]}</span>
            </button>

            <div className="ff-mobile-actions">
              <button
                type="button"
                data-testid="nav-decks-btn"
                className="ff-mobile-action-btn"
                onClick={onOpenAllSets}
                aria-label="All Study Sets"
                title="All Study Sets"
              >
                <LayersIcon size={18} />
              </button>
              <button
                type="button"
                data-testid="nav-export-pdf-btn"
                className="ff-mobile-action-btn"
                onClick={onOpenExportPdf}
                aria-label="Export PDF"
                title="Export PDF"
              >
                <FilePdfIcon size={18} />
              </button>
              <button
                type="button"
                data-testid="nav-add-card-btn"
                className="ff-mobile-action-btn primary"
                onClick={onOpenAddCard}
                aria-label="Add Card"
                title="Add Card"
              >
                <PlusIcon size={18} />
              </button>
              <button
                type="button"
                data-testid="nav-settings-btn"
                className="ff-mobile-action-btn"
                onClick={onOpenSettings}
                aria-label="Settings"
                title="Settings"
              >
                <SettingsIcon size={18} />
              </button>
            </div>
          </header>

          <main className="ff-content">{children}</main>

          <nav className="ff-bottom-nav" role="tablist" aria-label="Primary navigation">
            {navTabs.map((tab): React.ReactElement => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                data-testid={tab.testId}
                aria-selected={mode === tab.id}
                className={`ff-bottom-tab ${mode === tab.id ? 'active' : ''}`}
                onClick={(): void => onChangeMode(tab.id)}
              >
                {tab.icon}
                <span>{tab.id === 'set' ? 'Set' : tab.label}</span>
              </button>
            ))}
          </nav>
        </div>
      </div>
    );
  }

  return (
    <div className="ff-shell">
      <aside className={`ff-sidebar ${collapsed ? 'collapsed' : ''}`} aria-label="Sidebar Navigation">
        <div className="ff-sidebar-top">
          <div className="ff-sidebar-brand-row">
            <button
              type="button"
              className="ff-brand-btn"
              data-testid="brand-home-btn"
              onClick={(): void => onChangeMode('home')}
              aria-label="FormulaFlash Home"
            >
              <img src="./icon-192.png" alt="" className="ff-brand-icon" />
              {!collapsed && <span className="ff-brand-title">FormulaFlash</span>}
            </button>
            <button
              type="button"
              className="ff-icon-btn"
              data-testid="sidebar-collapse-btn"
              onClick={(): void => setCollapsed((prev): boolean => !prev)}
              aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            >
              <SidebarIcon size={18} />
            </button>
          </div>

          <nav className="ff-nav-section" role="tablist" aria-label="Primary navigation">
            {!collapsed && <span className="ff-nav-label">Study Modes</span>}
            {navTabs.map((tab): React.ReactElement => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                data-testid={tab.testId}
                aria-selected={mode === tab.id}
                className={`ff-nav-item ${mode === tab.id ? 'active' : ''}`}
                onClick={(): void => onChangeMode(tab.id)}
                title={tab.label}
              >
                {tab.icon}
                {!collapsed && <span className="ff-nav-text">{tab.label}</span>}
              </button>
            ))}
          </nav>

          <div className="ff-nav-divider" />

          <div className="ff-nav-section">
            {!collapsed && <span className="ff-nav-label">Your Library</span>}
            {sets.slice(0, 5).map((deck, idx): React.ReactElement => (
              <button
                key={deck.id}
                type="button"
                data-testid={`sidebar-set-item-${idx}`}
                className={`ff-nav-item ${deck.id === activeSetId && mode !== 'home' ? 'active' : ''}`}
                onClick={(): void => {
                  onSelectSet(deck.id);
                  onChangeMode('set');
                }}
                title={deck.name}
              >
                <LayersIcon size={16} />
                {!collapsed && (
                  <>
                    <span className="ff-nav-text">{deck.name}</span>
                    <span className="ff-nav-badge">{deck.cards.length}</span>
                  </>
                )}
              </button>
            ))}
            <button
              type="button"
              data-testid="nav-decks-btn"
              className="ff-nav-item"
              onClick={onOpenAllSets}
              aria-label="All Study Sets"
              title="All Study Sets"
            >
              <PlusIcon size={16} />
              {!collapsed && <span className="ff-nav-text">All Sets ({sets.length})</span>}
            </button>
          </div>

          <div className="ff-nav-divider" />

          <div className="ff-nav-section">
            {!collapsed && <span className="ff-nav-label">Tools</span>}
            <button
              type="button"
              data-testid="nav-export-pdf-btn"
              className="ff-nav-item"
              onClick={onOpenExportPdf}
              aria-label="Export PDF"
              title="Export PDF Cheat Sheet"
            >
              <FilePdfIcon size={18} />
              {!collapsed && <span className="ff-nav-text">Export PDF</span>}
            </button>
            <button
              type="button"
              data-testid="sidebar-import-btn"
              className="ff-nav-item"
              onClick={onOpenImport}
              aria-label="Import Deck"
              title="Import Deck"
            >
              <UploadIcon size={18} />
              {!collapsed && <span className="ff-nav-text">Import Deck</span>}
            </button>
          </div>
        </div>

        <div className="ff-sidebar-footer">
          <button
            type="button"
            data-testid="sidebar-theme-toggle"
            className="ff-nav-item"
            onClick={onToggleTheme}
            aria-label={resolvedTheme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
            title={resolvedTheme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
          >
            {resolvedTheme === 'dark' ? <SunIcon size={18} /> : <MoonIcon size={18} />}
            {!collapsed && (
              <span className="ff-nav-text">
                {resolvedTheme === 'dark' ? 'Light Mode' : 'Dark Mode'}
              </span>
            )}
          </button>

          <button
            type="button"
            data-testid="nav-settings-btn"
            className="ff-nav-item"
            onClick={onOpenSettings}
            aria-label="Settings"
            title="Settings"
          >
            <SettingsIcon size={18} />
            {!collapsed && <span className="ff-nav-text">Settings</span>}
          </button>
        </div>
      </aside>

      <div className="ff-main-column">
        <header className="ff-topbar" role="banner">
          <div className="ff-search-wrap">
            <span className="ff-search-icon">
              <SearchIcon size={16} />
            </span>
            <input
              type="search"
              data-testid="topbar-search-input"
              className="ff-global-search"
              value={searchQuery}
              onChange={(e): void => onChangeSearch(e.target.value)}
              placeholder="Search study sets, formulas, or topics..."
              aria-label="Global library search"
            />
          </div>

          <div className="ff-topbar-actions">
            <button
              type="button"
              data-testid="nav-add-card-btn"
              className="ff-topbar-btn ff-topbar-primary"
              onClick={onOpenAddCard}
              aria-label="Add Card"
            >
              <PlusIcon size={16} />
              <span>Add Card</span>
            </button>
          </div>
        </header>

        <main className="ff-content">{children}</main>
      </div>
    </div>
  );
};
