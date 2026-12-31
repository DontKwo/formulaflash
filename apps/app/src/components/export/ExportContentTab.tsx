import React from 'react';
import type { ExportOptions } from '@formulaflash/core';

export interface ExportContentTabProps {
  options: ExportOptions;
  setOptions: React.Dispatch<React.SetStateAction<ExportOptions>>;
}

const SwitchSettingRow: React.FC<{
  labelId: string;
  label: string;
  description?: string;
  control: React.ReactNode;
}> = ({ labelId, label, description, control }) => (
  <div className="settings-row">
    {description ? (
      <div className="settings-label-group">
        <span id={labelId} className="settings-label">{label}</span>
        <span className="settings-desc">{description}</span>
      </div>
    ) : (
      <span id={labelId} className="settings-label">{label}</span>
    )}
    <label className="switch">
      {control}
      <span className="switch-slider" />
    </label>
  </div>
);

export const ExportContentTab: React.FC<ExportContentTabProps> = ({ options, setOptions }) => (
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
      <SwitchSettingRow
        labelId="label-only-formulas"
        label="Only Show Formulas"
        description="Hide titles, prompts, and notes globally; optionally keep terms below."
        control={
          <input
            type="checkbox"
            data-testid="content.only_formulas_toggle"
            aria-labelledby="label-only-formulas"
            checked={options.onlyShowFormulas}
            onChange={(e) => setOptions((prev) => ({ ...prev, onlyShowFormulas: e.target.checked }))}
          />
        }
      />
      <SwitchSettingRow
        labelId="label-use-cheatsheet"
        label='Use Shorter "Cheat Sheet" Versions'
        description="Prefer concise cheat-sheet cues, notes, and short variable labels/definitions."
        control={
          <input
            type="checkbox"
            data-testid="content.use_cheatsheet_toggle"
            aria-labelledby="label-use-cheatsheet"
            checked={options.useCheatSheetVersion}
            onChange={(e) => setOptions((prev) => ({ ...prev, useCheatSheetVersion: e.target.checked }))}
          />
        }
      />
      <SwitchSettingRow
        labelId="label-show-title"
        label="Show Card Title"
        control={
          <input
            type="checkbox"
            data-testid="content.show_title_toggle"
            aria-labelledby="label-show-title"
            checked={options.showCardTitle}
            onChange={(e) => setOptions((prev) => ({ ...prev, showCardTitle: e.target.checked }))}
          />
        }
      />
      <SwitchSettingRow
        labelId="label-show-prompt"
        label="Show Question / Prompt"
        control={
          <input
            type="checkbox"
            data-testid="content.show_prompt_toggle"
            aria-labelledby="label-show-prompt"
            checked={options.showPrompt}
            onChange={(e) => setOptions((prev) => ({ ...prev, showPrompt: e.target.checked }))}
          />
        }
      />
      <SwitchSettingRow
        labelId="label-show-number"
        label="Show Card Numbers (#1, #2...)"
        control={
          <input
            type="checkbox"
            data-testid="content.show_number_toggle"
            aria-labelledby="label-show-number"
            checked={options.showCardNumber}
            onChange={(e) => setOptions((prev) => ({ ...prev, showCardNumber: e.target.checked }))}
          />
        }
      />
      <SwitchSettingRow
        labelId="label-show-cheatnotes"
        label="Show Cheat Sheet Notes / Explanations"
        control={
          <input
            type="checkbox"
            data-testid="content.show_cheatnotes_toggle"
            aria-labelledby="label-show-cheatnotes"
            checked={options.showCheatSheetNotes}
            onChange={(e) => setOptions((prev) => ({ ...prev, showCheatSheetNotes: e.target.checked }))}
          />
        }
      />
      <SwitchSettingRow
        labelId="label-show-hints"
        label="Show Progressive Hints"
        control={
          <input
            type="checkbox"
            data-testid="content.show_hints_toggle"
            aria-labelledby="label-show-hints"
            checked={options.showHint}
            onChange={(e) => setOptions((prev) => ({ ...prev, showHint: e.target.checked }))}
          />
        }
      />
      <SwitchSettingRow
        labelId="label-inc-appendix"
        label="Include Glossary Appendix"
        control={
          <input
            type="checkbox"
            data-testid="content.include_appendix_toggle"
            aria-labelledby="label-inc-appendix"
            checked={options.includeGlossaryAppendix}
            onChange={(e) => setOptions((prev) => ({ ...prev, includeGlossaryAppendix: e.target.checked }))}
          />
        }
      />
    </div>

    <div className="settings-section">
      <span className="settings-section-title">Terms & Variables Options</span>
      <div className="settings-group">
        <SwitchSettingRow
          labelId="label-show-terms"
          label="Show Variable Terms"
          control={
            <input
              type="checkbox"
              data-testid="content.show_terms_toggle"
              aria-labelledby="label-show-terms"
              checked={options.showTerms}
              onChange={(e) => setOptions((prev) => ({ ...prev, showTerms: e.target.checked }))}
            />
          }
        />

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
          setOptions((prev) => ({ ...prev, termsMode: e.target.value as ExportOptions['termsMode'] }))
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
);
