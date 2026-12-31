import React, { useRef } from 'react';
import type { BackupFile } from '../../data/backup.ts';

export interface SettingsBackupSectionProps {
  pendingRestore: BackupFile | null;
  restoreError: string | null;
  showConfirmReset: boolean;
  onDownloadBackup: () => void;
  onBackupFileSelected: (event: React.ChangeEvent<HTMLInputElement>) => Promise<void>;
  onCancelRestore: () => void;
  onConfirmRestore: () => void;
  onRequestReset: (show: boolean) => void;
  onConfirmReset: () => void;
}

export const SettingsBackupSection: React.FC<SettingsBackupSectionProps> = ({
  pendingRestore,
  restoreError,
  showConfirmReset,
  onDownloadBackup,
  onBackupFileSelected,
  onCancelRestore,
  onConfirmRestore,
  onRequestReset,
  onConfirmReset,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);

  return (
    <>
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
                onClick={onDownloadBackup}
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
                hidden
                onChange={(e): void => {
                  void onBackupFileSelected(e);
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
            <div role="region" aria-labelledby="restore-confirm-title" className="ff-restore-confirm">
              <strong id="restore-confirm-title">Restore this backup?</strong>
              <p>
                This replaces every set and all progress on this device with the backup from{' '}
                {pendingRestore.exportedAt.slice(0, 10)}.
              </p>
              <div style={{ display: 'flex', gap: 'var(--sz-8)', justifyContent: 'flex-end' }}>
                <button type="button" data-testid="settings.restore_cancel_btn" className="btn-secondary" onClick={onCancelRestore}>
                  Cancel
                </button>
                <button type="button" data-testid="settings.restore_confirm_btn" className="btn-danger" onClick={onConfirmRestore}>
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
                onClick={(): void => onRequestReset(true)}
              >
                Reset...
              </button>
            ) : (
              <div role="region" aria-label="Reset all settings?" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--sz-6)', alignItems: 'flex-end' }}>
                <span style={{ fontSize: 'var(--sz-12)', color: 'var(--text-secondary)' }}>
                  <strong>Reset all settings?</strong> Your sets and progress are kept.
                </span>
                <div style={{ display: 'flex', gap: 'var(--sz-8)' }}>
                  <button
                    type="button"
                    data-testid="settings.reset_cancel_btn"
                    className="btn-secondary"
                    style={{ minWidth: 'var(--sz-70)', flex: 'none', height: 'var(--sz-44)', minHeight: 'var(--sz-44)' }}
                    onClick={(): void => onRequestReset(false)}
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    data-testid="settings.reset_confirm_btn"
                    className="btn-danger"
                    style={{ minWidth: 'var(--sz-90)', flex: 'none', height: 'var(--sz-44)', minHeight: 'var(--sz-44)' }}
                    onClick={onConfirmReset}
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
    </>
  );
};
