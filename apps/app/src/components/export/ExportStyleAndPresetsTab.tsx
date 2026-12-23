import React from 'react';
import {
  type ExportOptions,
  type ExportPreset,
  BUILTIN_PRESETS,
} from '@formulaflash/core';

export interface ExportStyleTabProps {
  options: ExportOptions;
  setOptions: React.Dispatch<React.SetStateAction<ExportOptions>>;
}

export const ExportStyleTab: React.FC<ExportStyleTabProps> = ({ options, setOptions }) => (
  <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--sz-16)' }}>
    <div className="input-group">
      <label htmlFor="style.font_family_select">Font Family</label>
      <select
        id="style.font_family_select"
        data-testid="style.font_family_select"
        value={options.fontFamily}
        onChange={(e) =>
          setOptions((prev) => ({ ...prev, fontFamily: e.target.value as ExportOptions['fontFamily'] }))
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
          setOptions((prev) => ({ ...prev, colorTheme: e.target.value as ExportOptions['colorTheme'] }))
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
          setOptions((prev) => ({ ...prev, globalScale: parseFloat(e.target.value) }))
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
          setOptions((prev) => ({ ...prev, formulaScale: parseFloat(e.target.value) }))
        }
      />
    </div>
  </div>
);

export interface ExportPresetsTabProps {
  customPresets: ExportPreset[];
  newPresetName: string;
  setNewPresetName: (name: string) => void;
  onApplyPreset: (preset: ExportPreset) => void;
  onDeletePreset: (id: string) => void;
  onSavePreset: () => void;
}

export const ExportPresetsTab: React.FC<ExportPresetsTabProps> = ({
  customPresets,
  newPresetName,
  setNewPresetName,
  onApplyPreset,
  onDeletePreset,
  onSavePreset,
}) => (
  <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--sz-16)' }}>
    <div className="settings-section-title">Built-In Presets</div>
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--sz-8)' }}>
      {BUILTIN_PRESETS.map((preset, idx) => (
        <div
          key={preset.id}
          data-testid="builtin.preset_item"
          data-key={String(idx)}
          className="set-item"
          role="button"
          tabIndex={0}
          style={{ cursor: 'pointer' }}
          onClick={() => onApplyPreset(preset)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              onApplyPreset(preset);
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
            data-testid="builtin.preset_apply_btn"
            data-key={String(idx)}
            className="btn-primary"
            style={{ minHeight: 'var(--sz-34)', height: 'var(--sz-34)', padding: '0 var(--sz-12)', fontSize: 'var(--sz-13)', flex: 'none' }}
            onClick={(e) => {
              e.stopPropagation();
              onApplyPreset(preset);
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
            <div key={preset.id} data-testid="custom.preset_item" data-key={String(idx)} className="set-item">
              <div className="set-name">{preset.name}</div>
              <div style={{ display: 'flex', gap: 'var(--sz-8)' }}>
                <button
                  type="button"
                  data-testid="custom.preset_apply_btn"
                  data-key={String(idx)}
                  className="btn-primary"
                  style={{ minHeight: 'var(--sz-34)', height: 'var(--sz-34)', padding: '0 var(--sz-10)', fontSize: 'var(--sz-12)', flex: 'none' }}
                  onClick={() => onApplyPreset(preset)}
                >
                  Apply
                </button>
                <button
                  type="button"
                  data-testid="custom.preset_delete_btn"
                  data-key={String(idx)}
                  className="btn-danger"
                  style={{ minHeight: 'var(--sz-34)', height: 'var(--sz-34)', padding: '0 var(--sz-10)', fontSize: 'var(--sz-12)', flex: 'none' }}
                  onClick={() => onDeletePreset(preset.id)}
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
          onClick={onSavePreset}
          style={{ whiteSpace: 'nowrap', flex: 'none' }}
        >
          Save Preset
        </button>
      </div>
    </div>
  </div>
);
