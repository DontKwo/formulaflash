import React from 'react';
import type { DayActivityItem, MasteryBucket, MasteryStats } from '../data/progress-storage.ts';
import { FlashcardsIcon, FlameIcon, LearnIcon, MasteryRingIcon } from './Icons.tsx';

export interface AnalyticsProps {
  stats: MasteryStats;
  totalSessions: number;
  streakDays: number;
  recentDays?: readonly DayActivityItem[];
  totalReviewed?: number;
  onStartLearn?: () => void;
  onStartFlashcards?: () => void;
}

function calcPercent(part: number, total: number): number {
  return total > 0 ? Math.round((part / total) * 100) : 0;
}

// Render Knowt-style proportional Study Progress pills and Quizlet streak summary.
export const AnalyticsView: React.FC<AnalyticsProps> = ({
  stats,
  totalSessions,
  streakDays,
  recentDays = [],
  totalReviewed = 0,
  onStartLearn,
  onStartFlashcards,
}) => {
  const totalCards = stats.mastered + stats.proficient + stats.familiar + stats.unseen;
  const pctReady = calcPercent(stats.mastered + stats.proficient, totalCards);

  const stages: Array<{
    bucket: MasteryBucket;
    cls: string;
    label: string;
    count: number;
  }> = [
    { bucket: 'new', cls: 'stage-new', label: 'New cards', count: stats.unseen },
    { bucket: 'learning', cls: 'stage-learning', label: 'Still learning', count: stats.familiar },
    { bucket: 'almost', cls: 'stage-almost', label: 'Almost done', count: stats.proficient },
    { bucket: 'mastered', cls: 'stage-mastered', label: 'Mastered', count: stats.mastered },
  ];

  return (
    <div className="analytics-container">
      <div className="analytics-stat-grid">
        <div className="analytics-stat-card">
          <div className="analytics-stat-label">Mastery Readiness</div>
          <div className="analytics-stat-value">{pctReady}%</div>
        </div>

        <div className="analytics-stat-card">
          <div className="analytics-stat-label">Study Streak</div>
          <div className="analytics-stat-value" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <FlameIcon size={24} />
            <span>
              {streakDays} {streakDays === 1 ? 'day' : 'days'}
            </span>
          </div>
        </div>

        <div className="analytics-stat-card">
          <div className="analytics-stat-label">Total Reviews</div>
          <div className="analytics-stat-value">{Math.max(totalReviewed, totalSessions)}</div>
        </div>
      </div>

      <section className="knowt-progress-card" aria-label="Study progress breakdown">
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '12px' }}>
          <div>
            <h2 style={{ fontSize: '20px', fontWeight: 800, color: 'var(--text-primary)' }}>
              Study progress
            </h2>
            <p className="overview-meta">
              Cards move automatically from New cards to Mastered as you rate and write formulas correctly.
            </p>
          </div>

          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            {onStartFlashcards && (
              <button
                type="button"
                data-testid="analytics-start-flashcards-btn"
                className="btn-secondary"
                onClick={onStartFlashcards}
              >
                <FlashcardsIcon size={16} />
                <span>Flashcards</span>
              </button>
            )}
            {onStartLearn && (
              <button
                type="button"
                data-testid="analytics-start-learn-btn"
                className="btn-primary"
                onClick={onStartLearn}
              >
                <LearnIcon size={16} />
                <span>Practice in Learn</span>
              </button>
            )}
          </div>
        </div>

        <div className="knowt-stage-bars">
          {stages.map((stage): React.ReactElement => {
            const pct = calcPercent(stage.count, totalCards);
            const pillWidthPct = Math.min(82, Math.max(24, pct));
            return (
              <div key={stage.bucket} className="knowt-stage-track">
                <div
                  className={`knowt-stage-pill ${stage.cls}`}
                  style={{ width: `${pillWidthPct}%` }}
                >
                  <MasteryRingIcon bucket={stage.bucket} size={17} />
                  <span>{stage.label}</span>
                </div>
                <span className="knowt-stage-count">
                  {stage.count} ({pct}%)
                </span>
              </div>
            );
          })}
        </div>

        {recentDays.length > 0 && (
          <div className="streak-days-strip" aria-label="Recent 7-day study strip">
            {recentDays.map((day): React.ReactElement => (
              <div key={day.iso} className="streak-day-cell">
                <span className={`streak-day-circle ${day.active ? 'active' : ''}`} title={day.iso}>
                  {day.label}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
