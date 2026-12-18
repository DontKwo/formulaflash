import React, { useState, useEffect, useRef } from 'react';
import { THEME_BG_DARK, THEME_BG_LIGHT } from '@formulaflash/core';
import { applyBackup, buildBackup, downloadTextFile, parseBackup, type BackupFile } from '../data/backup.ts';
import { safeSetItem } from '../data/safe-storage.ts';
import { CloseIcon } from './Icons.tsx';

export type TermDefinitionsSetting = 'off' | 'on-request' | 'after-answer' | 'hint-before-answer';

export interface AppSettings {
  shuffleCards: boolean;
  accentsMatter: boolean;
  greekVariantsEqual: boolean;
  allowSideSwap: boolean;
  decimalComma: boolean;
  theme: 'dark' | 'light' | 'system';
  termDefinitionsMode: TermDefinitionsSetting;
}

export const DEFAULT_SETTINGS: AppSettings = {
  shuffleCards: true,
  accentsMatter: true,
  greekVariantsEqual: true,
  allowSideSwap: true,
  decimalComma: false,
  theme: 'system',
  termDefinitionsMode: 'on-request',
};

const STORAGE_KEY = 'formulaflash_settings';

// Resolve theme setting ('light' | 'dark' | 'system') to an explicit theme name.
export function resolveThemeName(theme: AppSettings['theme']): 'light' | 'dark' {
  if (theme === 'system' && typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }
  return theme === 'dark' ? 'dark' : 'light';
}

export const loadSettings = (): AppSettings => {
  const data = localStorage.getItem(STORAGE_KEY);
  if (data) {
    try {
      return { ...DEFAULT_SETTINGS, ...JSON.parse(data) };
    } catch {
      return DEFAULT_SETTINGS;
    }
  }
  return DEFAULT_SETTINGS;
};

export const saveSettings = (settings: AppSettings): void => {
  safeSetItem(STORAGE_KEY, JSON.stringify(settings));
};

export const applyTheme = (theme: AppSettings['theme']): void => {
  const root = document.documentElement;
  const resolved = resolveThemeName(theme);
  root.setAttribute('data-theme', resolved);
  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) {
    metaTheme.setAttribute('content', resolved === 'dark' ? THEME_BG_DARK : THEME_BG_LIGHT);
  }
};

export interface SettingsModalProps {
  currentSettings: AppSettings;
  onSave: (settings: AppSettings) => void;
  onClose: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({ currentSettings, onSave, onClose }) => {
  const [settings, setSettings] = useState<AppSettings>(currentSettings);
  const [showConfirmReset, setShowConfirmReset] = useState(false);
  const [pendingRestore, setPendingRestore] = useState<BackupFile | null>(null);
  const [restoreError, setRestoreError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  const handleToggle = (key: keyof Omit<AppSettings, 'theme' | 'termDefinitionsMode' | 'shuffleCards'>): void => {
    const nextSettings: AppSettings = {
      ...settings,
      [key]: !settings[key],
    };
    setSettings(nextSettings);
    saveSettings(nextSettings);
    onSave(nextSettings);
  };

  const handleStudyOrderChange = (shuffleCards: boolean): void => {
    const nextSettings: AppSettings = {
      ...settings,
      shuffleCards,
    };
    setSettings(nextSettings);
    saveSettings(nextSettings);
    onSave(nextSettings);
  };

  const handleThemeChange = (newTheme: AppSettings['theme']): void => {
    const nextSettings: AppSettings = {
      ...settings,
      theme: newTheme,
    };
    setSettings(nextSettings);
    saveSettings(nextSettings);
    applyTheme(newTheme);
    onSave(nextSettings);
  };

  const handleTermDefinitionsChange = (mode: TermDefinitionsSetting): void => {
    const nextSettings: AppSettings = {
      ...settings,
      termDefinitionsMode: mode,
    };
    setSettings(nextSettings);
    saveSettings(nextSettings);
    onSave(nextSettings);
  };

  const handleResetToDefaults = (): void => {
    setSettings(DEFAULT_SETTINGS);
    saveSettings(DEFAULT_SETTINGS);
    applyTheme(DEFAULT_SETTINGS.theme);
    onSave(DEFAULT_SETTINGS);
    setShowConfirmReset(false);
  };

  const handleDownloadBackup = (): void => {
    const now = new Date();
    const dateStamp = now.toISOString().slice(0, 10);
    const backup = buildBackup(now);
    void downloadTextFile(JSON.stringify(backup, null, 2), `formulaflash-backup-${dateStamp}.json`, 'application/json');
  };

  const handleBackupFileSelected = async (event: React.ChangeEvent<HTMLInputElement>): Promise<void> => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = parseBackup(text);
      setRestoreError(null);
      setPendingRestore(parsed);
    } catch {
      setPendingRestore(null);
      setRestoreError('This file is not a FormulaFlash backup.');
    }
  };

  const handleConfirmRestore = (): void => {
    if (!pendingRestore) return;
    const ok = applyBackup(pendingRestore);
    setPendingRestore(null);
    if (ok) {
      try {
        sessionStorage.setItem('formulaflash_just_restored', '1');
      } catch {
        // Ignore sessionStorage failures.
      }
      window.location.reload();
    }
  };

  return (
    <div
      className="modal-overlay ui-focus-scrim"
      role="dialog"
      data-testid="settings.dialog"
      aria-modal="true"
      aria-labelledby="settings-dialog-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal-content ui-mask-reveal">
        <div className="modal-header">
          <h2 id="settings-dialog-title" className="modal-title">
            Settings
          </h2>
          <button
            type="button"
            data-testid="settings.close_btn"
            className="modal-close-btn"
            onClick={onClose}
            aria-label="Close Settings dialog"
          >
            <CloseIcon size={18} />
          </button>
        </div>

        <div className="settings-section">
          <span className="settings-section-title">Study Order</span>
          <div className="settings-group">
            <div className="settings-row" style={{ flexDirection: 'column', alignItems: 'flex-start', gap: 'var(--sz-8)' }}>
              <div className="settings-label-group">
                <span className="settings-label">Card Presentation Order</span>
                <span className="settings-desc">
                  Shuffle randomizes card order every study session by default; switch to Ordered to step sequentially.
                </span>
              </div>
              <div className="segmented-control" role="group" aria-label="Card Presentation Order" style={{ width: '100%' }}>
                <button
                  type="button"
                  data-testid="settings.order_shuffled_btn"
                  className={`segmented-btn ${settings.shuffleCards ? 'active' : ''}`}
                  onClick={() => handleStudyOrderChange(true)}
                  aria-pressed={settings.shuffleCards}
                >
                  Shuffled (Default)
                </button>
                <button
                  type="button"
                  data-testid="settings.order_ordered_btn"
                  className={`segmented-btn ${!settings.shuffleCards ? 'active' : ''}`}
                  onClick={() => handleStudyOrderChange(false)}
                  aria-pressed={!settings.shuffleCards}
                >
                  Ordered
                </button>
              </div>
            </div>
          </div>
        </div>

        <div className="settings-section">
          <span className="settings-section-title">Term Definitions</span>
          <div className="settings-group">
            <div className="settings-row" style={{ flexDirection: 'column', alignItems: 'flex-start', gap: 'var(--sz-8)' }}>
              <div className="settings-label-group">
                <span className="settings-label">Equation Term Definitions Mode</span>
                <span className="settings-desc">Choose when symbol definitions and interactive formulas appear while studying.</span>
              </div>
              <div className="segmented-control" role="group" aria-label="Term Definitions Mode" style={{ width: '100%' }}>
                <button
                  type="button"
                  data-testid="settings.terms_off_btn"
                  className={`segmented-btn ${settings.termDefinitionsMode === 'off' ? 'active' : ''}`}
                  onClick={() => handleTermDefinitionsChange('off')}
                  aria-pressed={settings.termDefinitionsMode === 'off'}
                  style={{ fontSize: 'var(--sz-12)' }}
                >
                  Off
                </button>
                <button
                  type="button"
                  data-testid="settings.terms_on_request_btn"
                  className={`segmented-btn ${settings.termDefinitionsMode === 'on-request' ? 'active' : ''}`}
                  onClick={() => handleTermDefinitionsChange('on-request')}
                  aria-pressed={settings.termDefinitionsMode === 'on-request'}
                  style={{ fontSize: 'var(--sz-12)' }}
                >
                  On request
                </button>
                <button
                  type="button"
                  data-testid="settings.terms_after_answer_btn"
                  className={`segmented-btn ${settings.termDefinitionsMode === 'after-answer' ? 'active' : ''}`}
                  onClick={() => handleTermDefinitionsChange('after-answer')}
                  aria-pressed={settings.termDefinitionsMode === 'after-answer'}
                  style={{ fontSize: 'var(--sz-12)' }}
                >
                  After answer
                </button>
                <button
                  type="button"
                  data-testid="settings.terms_hint_btn"
                  className={`segmented-btn ${settings.termDefinitionsMode === 'hint-before-answer' ? 'active' : ''}`}
                  onClick={() => handleTermDefinitionsChange('hint-before-answer')}
                  aria-pressed={settings.termDefinitionsMode === 'hint-before-answer'}
                  style={{ fontSize: 'var(--sz-12)' }}
                >
                  Hint before
                </button>
              </div>
            </div>
          </div>
        </div>

        <div className="settings-section">
          <span className="settings-section-title">Math & Answer Checking</span>
          <div className="settings-group">
            <div className="settings-row">
              <div className="settings-label-group">
                <label htmlFor="settings.accents_switch" className="settings-label">
                  Accents & Decorations Matter
                </label>
                <span className="settings-desc">
                  Distinguish accented symbols (e.g. {'\\hat{R}'} vs R). When enabled, rho-hat ≠ rho.
                </span>
              </div>
              <label className="switch">
                <input
                  id="settings.accents_switch"
                  data-testid="settings.accents_switch"
                  type="checkbox"
                  checked={settings.accentsMatter}
                  onChange={() => handleToggle('accentsMatter')}
                />
                <span className="switch-slider" />
              </label>
            </div>

            <div className="settings-row">
              <div className="settings-label-group">
                <label htmlFor="settings.greek_switch" className="settings-label">
                  Greek Variants Equal
                </label>
                <span className="settings-desc">
                  Treat equivalent glyph variants as identical (e.g. \epsilon = \varepsilon, \phi = \varphi).
                </span>
              </div>
              <label className="switch">
                <input
                  id="settings.greek_switch"
                  data-testid="settings.greek_switch"
                  type="checkbox"
                  checked={settings.greekVariantsEqual}
                  onChange={() => handleToggle('greekVariantsEqual')}
                />
                <span className="switch-slider" />
              </label>
            </div>

            <div className="settings-row">
              <div className="settings-label-group">
                <label htmlFor="settings.sideswap_switch" className="settings-label">
                  Allow Equation Side-Swap
                </label>
                <span className="settings-desc">
                  Accept equations with swapped sides (e.g. accept nRT = PV for PV = nRT).
                </span>
              </div>
              <label className="switch">
                <input
                  id="settings.sideswap_switch"
                  data-testid="settings.sideswap_switch"
                  type="checkbox"
                  checked={settings.allowSideSwap}
                  onChange={() => handleToggle('allowSideSwap')}
                />
                <span className="switch-slider" />
              </label>
            </div>

            <div className="settings-row">
              <div className="settings-label-group">
                <label htmlFor="settings.decimal_comma_switch" className="settings-label">
                  Decimal Comma (1,5)
                </label>
                <span className="settings-desc">
                  Accept European decimal commas (e.g. 1,5 x equals 1.5 x) while keeping f(1,5) intact.
                </span>
              </div>
              <label className="switch">
                <input
                  id="settings.decimal_comma_switch"
                  data-testid="settings.decimal_comma_switch"
                  type="checkbox"
                  checked={settings.decimalComma}
                  onChange={() => handleToggle('decimalComma')}
                />
                <span className="switch-slider" />
              </label>
            </div>
          </div>
        </div>

        <div className="settings-section">
          <span className="settings-section-title">Appearance & Theme</span>
          <div className="settings-group">
            <div className="settings-row">
              <div className="settings-label-group">
                <span className="settings-label">Theme Mode</span>
                <span className="settings-desc">Choose between dark slate, light, or follow system theme.</span>
              </div>
              <div className="segmented-control" role="group" aria-label="Theme Mode Selection">
                <button
                  type="button"
                  data-testid="settings.theme_dark_btn"
                  className={`segmented-btn ${settings.theme === 'dark' ? 'active' : ''}`}
                  onClick={() => handleThemeChange('dark')}
                  aria-pressed={settings.theme === 'dark'}
                >
                  Dark
                </button>
                <button
                  type="button"
                  data-testid="settings.theme_light_btn"
                  className={`segmented-btn ${settings.theme === 'light' ? 'active' : ''}`}
                  onClick={() => handleThemeChange('light')}
                  aria-pressed={settings.theme === 'light'}
                >
                  Light
                </button>
                <button
                  type="button"
                  data-testid="settings.theme_system_btn"
                  className={`segmented-btn ${settings.theme === 'system' ? 'active' : ''}`}
                  onClick={() => handleThemeChange('system')}
                  aria-pressed={settings.theme === 'system'}
                >
                  System
                </button>
              </div>
            </div>
          </div>
        </div>

        <div className="settings-section">
          <span className="settings-section-title">Backup</span>
          <div className="settings-group">
            <div className="settings-row">
              <div className="settings-label-group">
                <span className="settings-label">Download &amp; Restore Data</span>
                <span className="settings-desc">Save all study sets and progress to a JSON file or restore from one.</span>
              </div>
              <div style={{ display: 'flex', gap: 'var(--sz-8)', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  data-testid="settings.backup_download_btn"
                  className="btn-secondary"
                  style={{ height: 'var(--sz-44)', minHeight: 'var(--sz-44)' }}
                  onClick={handleDownloadBackup}
                >
                  Download backup
                </button>
                <button
                  type="button"
                  data-testid="settings.backup_restore_btn"
                  className="btn-secondary"
                  style={{ height: 'var(--sz-44)', minHeight: 'var(--sz-44)' }}
                  onClick={(): void => fileInputRef.current?.click()}
                >
                  Restore backup...
                </button>
                <input
                  ref={fileInputRef}
                  data-testid="settings.backup_file_input"
                  type="file"
                  accept=".json,application/json"
                  aria-label="Choose backup JSON file"
                  style={{ display: 'none' }}
                  onChange={(e): void => {
                    void handleBackupFileSelected(e);
                  }}
                />
              </div>
            </div>
            {restoreError && (
              <div role="alert" className="ff-restore-alert">
                {restoreError}
              </div>
            )}
            {pendingRestore && (
              <div role="dialog" aria-modal="true" aria-labelledby="restore-confirm-title" className="ff-restore-confirm">
                <strong id="restore-confirm-title">Restore this backup?</strong>
                <p>
                  This replaces every set and all progress on this device with the backup from{' '}
                  {pendingRestore.exportedAt.slice(0, 10)}.
                </p>
                <div style={{ display: 'flex', gap: 'var(--sz-8)', justifyContent: 'flex-end' }}>
                  <button
                    type="button"
                    data-testid="settings.restore_cancel_btn"
                    className="btn-secondary"
                    onClick={(): void => setPendingRestore(null)}
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    data-testid="settings.restore_confirm_btn"
                    className="btn-danger"
                    onClick={handleConfirmRestore}
                  >
                    Restore
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>

        <div className="settings-section">
          <span className="settings-section-title">Maintenance</span>
          <div className="settings-group">
            <div className="settings-row">
              <div className="settings-label-group">
                <span className="settings-label">Reset to Defaults</span>
                <span className="settings-desc">Restore checking parameters and theme to original factory values.</span>
              </div>
              {!showConfirmReset ? (
                <button
                  type="button"
                  data-testid="settings.reset_init_btn"
                  className="btn-secondary"
                  style={{ minWidth: 'var(--sz-100)', flex: 'none', height: 'var(--sz-44)', minHeight: 'var(--sz-44)' }}
                  onClick={() => setShowConfirmReset(true)}
                >
                  Reset...
                </button>
              ) : (
                <div role="dialog" aria-label="Reset all settings?" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--sz-6)', alignItems: 'flex-end' }}>
                  <span style={{ fontSize: 'var(--sz-12)', color: 'var(--text-secondary)' }}>
                    <strong>Reset all settings?</strong> Your sets and progress are kept.
                  </span>
                  <div style={{ display: 'flex', gap: 'var(--sz-8)' }}>
                    <button
                      type="button"
                      data-testid="settings.reset_cancel_btn"
                      className="btn-secondary"
                      style={{ minWidth: 'var(--sz-70)', flex: 'none', height: 'var(--sz-44)', minHeight: 'var(--sz-44)' }}
                      onClick={() => setShowConfirmReset(false)}
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      data-testid="settings.reset_confirm_btn"
                      className="btn-danger"
                      style={{ minWidth: 'var(--sz-90)', flex: 'none', height: 'var(--sz-44)', minHeight: 'var(--sz-44)' }}
                      onClick={handleResetToDefaults}
                    >
                      Reset
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        <div className="settings-section">
          <span className="settings-section-title">About &amp; Licenses</span>
          <div className="settings-group">
            <div className="settings-row" style={{ flexDirection: 'column', alignItems: 'stretch', gap: 'var(--sz-8)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 'var(--sz-12)' }}>
                <span className="settings-label">FormulaFlash Version</span>
                <span className="settings-desc" style={{ fontWeight: 600 }}>
                  v{typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : '0.1.0'}
                </span>
              </div>
              <details>
                <summary className="settings-label" style={{ cursor: 'pointer' }}>
                  Third-Party Notices
                </summary>
                <pre
                  aria-label="Third-Party Notices"
                  className="ui-rubber-scroll"
                  data-overscroll="contain"
                  style={{
                    overflowY: 'auto',
                    marginTop: 'var(--sz-8)',
                    maxHeight: 'var(--sz-140)',
                    whiteSpace: 'pre-wrap',
                    fontSize: 'var(--sz-12)',
                    padding: 'var(--sz-8)',
                    borderRadius: 'var(--sz-8)',
                    background: 'var(--bg-elevated, var(--bg-surface))',
                  }}
                >
                  {typeof __THIRD_PARTY_NOTICES__ !== 'undefined' ? __THIRD_PARTY_NOTICES__ : 'See THIRD_PARTY_NOTICES.md'}
                </pre>
              </details>
            </div>
          </div>
        </div>

        <div className="modal-actions">
          <button
            type="button"
            data-testid="settings.done_btn"
            className="btn-primary ui-pulse-confirm"
            onClick={onClose}
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
