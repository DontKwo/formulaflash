import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeftIcon,
  BookOpenIcon,
  LayersIcon,
  RefreshIcon,
  ShuffleIcon,
} from '../Icons.tsx';

export interface LearnHeaderBarProps {
  setName: string;
  totalDeckCount: number;
  cardsCount: number;
  currentIndex: number;
  categories: readonly string[];
  categoryFilter: string;
  shuffleCards: boolean;
  activeLearnStage: 'mc' | 'write';
  termsModeLabel: string;
  hasCurrentCard: boolean;
  isStarred: boolean;
  onBackToSets: () => void;
  onOpenSetPage: () => void;
  onChangeCategory: (cat: string) => void;
  onToggleOrder: () => void;
  onReshuffle: () => void;
  onCycleTermsMode: () => void;
  onOpenGlossary: () => void;
  onToggleStage: () => void;
  onToggleStar: () => void;
}

export const LearnHeaderBar: React.FC<LearnHeaderBarProps> = ({
  setName,
  totalDeckCount,
  cardsCount,
  currentIndex,
  categories,
  categoryFilter,
  shuffleCards,
  activeLearnStage,
  termsModeLabel,
  hasCurrentCard,
  isStarred,
  onBackToSets,
  onOpenSetPage,
  onChangeCategory,
  onToggleOrder,
  onReshuffle,
  onCycleTermsMode,
  onOpenGlossary,
  onToggleStage,
  onToggleStar,
}) => {
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
  const moreBtnRef = useRef<HTMLButtonElement>(null);
  const moreMenuRef = useRef<HTMLDivElement>(null);

  useEffect((): (() => void) => {
    if (!moreMenuOpen) return () => {};
    const firstItem = moreMenuRef.current?.querySelector<HTMLButtonElement>('[role="menuitem"]');
    firstItem?.focus();
    const handleOutside = (e: MouseEvent): void => {
      if (!moreMenuRef.current?.contains(e.target as Node) && !moreBtnRef.current?.contains(e.target as Node)) {
        setMoreMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return (): void => document.removeEventListener('mousedown', handleOutside);
  }, [moreMenuOpen]);

  const handleMoreMenuKeyDown = (e: React.KeyboardEvent<HTMLDivElement>): void => {
    const items = Array.from(moreMenuRef.current?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]') ?? []);
    if (items.length === 0) return;
    const idx = items.indexOf(document.activeElement as HTMLButtonElement);
    if (e.key === 'Escape') {
      e.preventDefault();
      setMoreMenuOpen(false);
      moreBtnRef.current?.focus();
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      items[(idx + 1) % items.length]?.focus();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      items[(idx - 1 + items.length) % items.length]?.focus();
    }
  };

  return (
    <section className="study-header-bar study-header-learn" aria-label="Learn mode controls">
      <div className="study-header-left">
        <button type="button" data-testid="back.to_home_btn" className="back-home-btn" onClick={onBackToSets}>
          <ArrowLeftIcon size={15} />
          <span>Back</span>
        </button>

        <button
          type="button"
          data-testid="study.set_overview_btn"
          className="study-set-link"
          onClick={onOpenSetPage}
          title="Open Set Page"
        >
          <LayersIcon size={15} />
          <span>{setName}</span>
        </button>

        {categories.length > 1 && (
          <select
            data-testid="deck.category_filter"
            className="deck-category-select"
            aria-label="Filter by topic category"
            value={categoryFilter}
            onChange={(e): void => onChangeCategory(e.target.value)}
          >
            <option value="all">All Topics ({totalDeckCount})</option>
            {categories.map((cat): React.ReactElement => (
              <option key={cat} value={cat}>{cat}</option>
            ))}
          </select>
        )}
      </div>

      <div className="study-header-right">
        <button
          type="button"
          data-testid="session.order_toggle"
          className={`study-tool-btn ${shuffleCards ? 'active' : ''}`}
          onClick={onToggleOrder}
        >
          <ShuffleIcon size={14} />
          <span>{shuffleCards ? 'Order: Shuffled' : 'Order: Ordered'}</span>
        </button>

        {shuffleCards && cardsCount > 1 && (
          <button type="button" data-testid="session.reshuffle_btn" className="study-tool-btn" onClick={onReshuffle}>
            <RefreshIcon size={14} />
            <span>Reshuffle</span>
          </button>
        )}

        <button
          type="button"
          data-testid="session.terms_mode_toggle"
          className="study-tool-btn"
          onClick={onCycleTermsMode}
          title="Cycle variable definition display mode"
        >
          <span>{termsModeLabel}</span>
        </button>

        <button
          type="button"
          data-testid="nav.glossary_btn"
          className="study-tool-btn"
          onClick={onOpenGlossary}
          aria-label="Deck Glossary"
        >
          <BookOpenIcon size={14} />
          <span>Glossary</span>
        </button>
      </div>

      <span className="study-mobile-progress" aria-label="Card position">
        {cardsCount > 0 ? `${currentIndex + 1} / ${cardsCount}` : '0 / 0'}
      </span>

      <div className="study-more-wrap">
        <button
          ref={moreBtnRef}
          type="button"
          data-testid="study.more_btn"
          className="study-tool-btn"
          aria-haspopup="menu"
          aria-expanded={moreMenuOpen}
          onClick={(): void => setMoreMenuOpen((prev): boolean => !prev)}
          onKeyDown={(e): void => {
            if (e.key === 'Enter' || e.key === 'ArrowDown') {
              e.preventDefault();
              setMoreMenuOpen(true);
            } else if (e.key === 'Escape') {
              setMoreMenuOpen(false);
            }
          }}
        >
          More
        </button>

        {moreMenuOpen && (
          <div
            ref={moreMenuRef}
            role="menu"
            className="study-more-menu"
            aria-label="Study session options"
            onKeyDown={handleMoreMenuKeyDown}
          >
            <button type="button" role="menuitem" data-testid="study.more_order_item" className="study-more-item" onClick={(): void => { onToggleOrder(); setMoreMenuOpen(false); }}>
              {shuffleCards ? 'Order: Shuffled' : 'Order: Ordered'}
            </button>
            {shuffleCards && cardsCount > 1 && (
              <button type="button" role="menuitem" data-testid="study.more_reshuffle_item" className="study-more-item" onClick={(): void => { onReshuffle(); setMoreMenuOpen(false); }}>
                Reshuffle
              </button>
            )}
            <button type="button" role="menuitem" data-testid="study.more_terms_item" className="study-more-item" onClick={(): void => { onCycleTermsMode(); setMoreMenuOpen(false); }}>
              {termsModeLabel}
            </button>
            <button type="button" role="menuitem" data-testid="study.more_glossary_item" className="study-more-item" onClick={(): void => { onOpenGlossary(); setMoreMenuOpen(false); }}>
              Glossary
            </button>
            <button type="button" role="menuitem" data-testid="study.more_stage_item" className="study-more-item" onClick={(): void => { onToggleStage(); setMoreMenuOpen(false); }}>
              {activeLearnStage === 'mc' ? 'Switch to Write Mode' : 'Switch to Multiple Choice'}
            </button>
            {hasCurrentCard && (
              <button type="button" role="menuitem" data-testid="study.more_star_item" className="study-more-item" onClick={(): void => { onToggleStar(); setMoreMenuOpen(false); }}>
                {isStarred ? 'Unstar card' : 'Star card'}
              </button>
            )}
          </div>
        )}
      </div>
    </section>
  );
};
