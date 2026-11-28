import React from 'react';
import type { OnboardingState } from '../data/storage.ts';

export interface DisciplineOption {
  id: string;
  label: string;
  deckIds: string[];
}

export const DISCIPLINE_OPTIONS: DisciplineOption[] = [
  { id: 'calculus', label: 'Calculus', deckIds: ['starter-calculus'] },
  { id: 'physics', label: 'Physics', deckIds: ['starter-physics'] },
  { id: 'linear-algebra', label: 'Linear Algebra', deckIds: ['starter-linear-algebra'] },
  { id: 'differential-equations', label: 'Differential Equations', deckIds: ['starter-differential-equations'] },
  { id: 'thermodynamics', label: 'Thermodynamics', deckIds: ['starter-thermodynamics'] },
  { id: 'chemistry', label: 'Chemistry', deckIds: ['starter-chemistry'] },
  { id: 'cfd', label: 'Fluid Dynamics / CFD', deckIds: ['cfd-complete-reference'] },
  { id: 'algebra-trig', label: 'Algebra & Trig', deckIds: ['starter-algebra', 'starter-trigonometry'] },
];

export interface DisciplinePickerProps {
  existingSetIds: Set<string>;
  activeSetId: string;
  onboarding: OnboardingState;
  onSelectDiscipline: (disciplineId: string, deckIds: string[]) => void;
  onToggleCollapse: () => void;
  onDismiss: () => void;
  onReopen: () => void;
}

export const DisciplinePicker: React.FC<DisciplinePickerProps> = ({
  existingSetIds,
  activeSetId,
  onboarding,
  onSelectDiscipline,
  onToggleCollapse,
  onDismiss,
  onReopen,
}) => {
  if (onboarding.dismissed) {
    return (
      <div className="discipline-reopen-row">
        <button
          type="button"
          data-testid="discipline-picker-reopen-btn"
          className="discipline-reopen-btn"
          onClick={onReopen}
        >
          + Choose STEM Disciplines
        </button>
      </div>
    );
  }

  return (
    <section
      className="discipline-picker-card"
      data-testid="discipline-picker-card"
      aria-label="STEM Discipline Quick Picker"
    >
      <div className="discipline-picker-header">
        <div className="discipline-picker-copy">
          <h2 className="discipline-picker-title">Start with your subjects</h2>
          <span className="discipline-picker-sub">
            Click a discipline to add and activate its starter deck right away.
          </span>
        </div>
        <div className="discipline-picker-controls">
          <button
            type="button"
            data-testid="discipline-picker-toggle-btn"
            className="discipline-ctrl-btn"
            onClick={onToggleCollapse}
            aria-expanded={!onboarding.collapsed}
          >
            {onboarding.collapsed ? 'Expand' : 'Collapse'}
          </button>
          <button
            type="button"
            data-testid="discipline-picker-dismiss-btn"
            className="discipline-ctrl-btn"
            onClick={onDismiss}
            aria-label="Dismiss discipline picker"
          >
            Dismiss
          </button>
        </div>
      </div>

      {!onboarding.collapsed && (
        <div className="discipline-chips-grid">
          {DISCIPLINE_OPTIONS.map((opt: DisciplineOption): React.ReactElement => {
            const allAdded = opt.deckIds.every((id: string): boolean => existingSetIds.has(id));
            const isActive = opt.deckIds.includes(activeSetId);
            const isSelected = onboarding.selectedDisciplines.includes(opt.id);

            return (
              <button
                key={opt.id}
                type="button"
                data-testid={`discipline-chip-${opt.id}`}
                className={`discipline-chip ${isActive ? 'active' : ''} ${allAdded ? 'added' : ''}`}
                aria-pressed={isSelected || allAdded}
                onClick={(): void => onSelectDiscipline(opt.id, opt.deckIds)}
              >
                <span className="discipline-chip-label">{opt.label}</span>
                <span className="discipline-chip-badge">
                  {isActive ? 'Active' : allAdded ? 'Open' : '+ Add'}
                </span>
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
};
