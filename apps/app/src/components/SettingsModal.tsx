import React, { useState, useEffect } from 'react';
import { THEME_BG_DARK, THEME_BG_LIGHT } from '@formulaflash/core';
import { applyBackup, buildBackup, downloadTextFile, parseBackup, type BackupFile } from '../data/backup.ts';
import { safeSetItem } from '../data/safe-storage.ts';
import { CloseIcon } from './Icons.tsx';
import { SettingsBackupSection } from './settings/SettingsBackupSection.tsx';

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

const SettingToggleRow: React.FC<{
  htmlFor: string;
  label: string;
  description: string;
  control: React.ReactNode;
}> = ({ htmlFor, label, description, control }) => (
  <div className="settings-row">
    <div className="settings-label-group">
      <label htmlFor={htmlFor} className="settings-label">{label}</label>
      <span className="settings-desc">{description}</span>
    </div>
    <label className="switch">
      {control}
      <span className="switch-slider" />
    </label>
  </div>
);

export const SettingsModal: React.FC<SettingsModalProps> = ({ currentSettings, onSave, onClose }) => {
  const [settings, setSettings] = useState<AppSettings>(currentSettings);
  const [showConfirmReset, setShowConfirmReset] = useState(false);
  const [pendingRestore, setPendingRestore] = useState<BackupFile | null>(null);
  const [restoreError, setRestoreError] = useState<string | null>(null);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  const commitSettings = (nextSettings: AppSettings): void => {
    setSettings(nextSettings);
    saveSettings(nextSettings);
    onSave(nextSettings);
  };

  const handleThemeChange = (newTheme: AppSettings['theme']): void => {
    commitSettings({ ...settings, theme: newTheme });
    applyTheme(newTheme);
  };

  const handleResetToDefaults = (): void => {
    commitSettings(DEFAULT_SETTINGS);
    applyTheme(DEFAULT_SETTINGS.theme);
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
      const parsed = parseBackup(await file.text());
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
          <h2 id="settings-dialog-title" className="modal-title">Settings</h2>
          <button type="button" data-testid="settings.close_btn" className="modal-close-btn" onClick={onClose} aria-label="Close Settings dialog">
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
                  onClick={() => commitSettings({ ...settings, shuffleCards: true })}
                  aria-pressed={settings.shuffleCards}
                >
                  Shuffled (Default)
                </button>
                <button
                  type="button"
                  data-testid="settings.order_ordered_btn"
                  className={`segmented-btn ${!settings.shuffleCards ? 'active' : ''}`}
                  onClick={() => commitSettings({ ...settings, shuffleCards: false })}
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
                <button type="button" data-testid="settings.terms_off_btn" className={`segmented-btn ${settings.termDefinitionsMode === 'off' ? 'active' : ''}`} onClick={() => commitSettings({ ...settings, termDefinitionsMode: 'off' })} aria-pressed={settings.termDefinitionsMode === 'off'} style={{ fontSize: 'var(--sz-12)' }}>Off</button>
                <button type="button" data-testid="settings.terms_on_request_btn" className={`segmented-btn ${settings.termDefinitionsMode === 'on-request' ? 'active' : ''}`} onClick={() => commitSettings({ ...settings, termDefinitionsMode: 'on-request' })} aria-pressed={settings.termDefinitionsMode === 'on-request'} style={{ fontSize: 'var(--sz-12)' }}>On request</button>
                <button type="button" data-testid="settings.terms_after_answer_btn" className={`segmented-btn ${settings.termDefinitionsMode === 'after-answer' ? 'active' : ''}`} onClick={() => commitSettings({ ...settings, termDefinitionsMode: 'after-answer' })} aria-pressed={settings.termDefinitionsMode === 'after-answer'} style={{ fontSize: 'var(--sz-12)' }}>After answer</button>
                <button type="button" data-testid="settings.terms_hint_btn" className={`segmented-btn ${settings.termDefinitionsMode === 'hint-before-answer' ? 'active' : ''}`} onClick={() => commitSettings({ ...settings, termDefinitionsMode: 'hint-before-answer' })} aria-pressed={settings.termDefinitionsMode === 'hint-before-answer'} style={{ fontSize: 'var(--sz-12)' }}>Hint before</button>
              </div>
            </div>
          </div>
        </div>

        <div className="settings-section">
          <span className="settings-section-title">Math & Answer Checking</span>
          <div className="settings-group">
            <SettingToggleRow
              htmlFor="settings.accents_switch"
              label="Accents & Decorations Matter"
              description="Distinguish accented symbols (e.g. R-hat vs R). When enabled, rho-hat != rho."
              control={<input id="settings.accents_switch" data-testid="settings.accents_switch" type="checkbox" checked={settings.accentsMatter} onChange={() => commitSettings({ ...settings, accentsMatter: !settings.accentsMatter })} />}
            />
            <SettingToggleRow
              htmlFor="settings.greek_switch"
              label="Greek Variants Equal"
              description="Treat equivalent glyph variants as identical (epsilon variants and phi variants)."
              control={<input id="settings.greek_switch" data-testid="settings.greek_switch" type="checkbox" checked={settings.greekVariantsEqual} onChange={() => commitSettings({ ...settings, greekVariantsEqual: !settings.greekVariantsEqual })} />}
            />
            <SettingToggleRow
              htmlFor="settings.sideswap_switch"
              label="Allow Equation Side-Swap"
              description="Accept equations with swapped sides (e.g. accept nRT = PV for PV = nRT)."
              control={<input id="settings.sideswap_switch" data-testid="settings.sideswap_switch" type="checkbox" checked={settings.allowSideSwap} onChange={() => commitSettings({ ...settings, allowSideSwap: !settings.allowSideSwap })} />}
            />
            <SettingToggleRow
              htmlFor="settings.decimal_comma_switch"
              label="Decimal Comma (1,5)"
              description="Accept European decimal commas (e.g. 1,5 x equals 1.5 x) while keeping f(1,5) intact."
              control={<input id="settings.decimal_comma_switch" data-testid="settings.decimal_comma_switch" type="checkbox" checked={settings.decimalComma} onChange={() => commitSettings({ ...settings, decimalComma: !settings.decimalComma })} />}
            />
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
                <button type="button" data-testid="settings.theme_dark_btn" className={`segmented-btn ${settings.theme === 'dark' ? 'active' : ''}`} onClick={() => handleThemeChange('dark')} aria-pressed={settings.theme === 'dark'}>Dark</button>
                <button type="button" data-testid="settings.theme_light_btn" className={`segmented-btn ${settings.theme === 'light' ? 'active' : ''}`} onClick={() => handleThemeChange('light')} aria-pressed={settings.theme === 'light'}>Light</button>
                <button type="button" data-testid="settings.theme_system_btn" className={`segmented-btn ${settings.theme === 'system' ? 'active' : ''}`} onClick={() => handleThemeChange('system')} aria-pressed={settings.theme === 'system'}>System</button>
              </div>
            </div>
          </div>
        </div>

        <SettingsBackupSection
          pendingRestore={pendingRestore}
          restoreError={restoreError}
          showConfirmReset={showConfirmReset}
          onDownloadBackup={handleDownloadBackup}
          onBackupFileSelected={handleBackupFileSelected}
          onCancelRestore={(): void => setPendingRestore(null)}
          onConfirmRestore={handleConfirmRestore}
          onRequestReset={setShowConfirmReset}
          onConfirmReset={handleResetToDefaults}
        />

        <div className="modal-actions">
          <button type="button" data-testid="settings.done_btn" className="btn-primary ui-pulse-confirm" onClick={onClose}>
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
