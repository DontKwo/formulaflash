import React from 'react';
import { buildBackup, downloadTextFile, STORAGE_KEY_CORRUPT_BACKUP } from '../data/backup.ts';
import type { StorageFailure } from '../data/safe-storage.ts';

export interface AppBannersProps {
  portFallback: boolean;
  storageError: StorageFailure | null;
  onDismissStorageError: () => void;
}

/**
 * Renders top-level runtime warnings for fallback desktop ports and localStorage persistence errors.
 */
export const AppBanners: React.FC<AppBannersProps> = ({
  portFallback,
  storageError,
  onDismissStorageError,
}) => (
  <>
    {portFallback && (
      <div className="ff-status-banner" data-testid="port-fallback-banner" role="status">
        <span>
          FormulaFlash is using a backup address because port 47821 is busy. Sets saved in earlier sessions are not shown. Close the other program or restart your computer, then reopen FormulaFlash.
        </span>
      </div>
    )}
    {storageError && (
      <div className="ff-status-banner error" data-testid="storage-error-banner" role="alert">
        <span>
          {storageError === 'quota'
            ? "Could not save: this device's storage for FormulaFlash is full. Download a backup, then delete sets you no longer need."
            : storageError === 'unavailable'
              ? 'Could not save: the browser is blocking storage (private window or disabled site data). Changes will be lost when you close this tab.'
              : 'Saved sets could not be read and were reset. A copy of the unreadable data was kept.'}
        </span>
        <div className="ff-banner-actions">
          {storageError === 'corrupt' ? (
            <button
              type="button"
              data-testid="storage_error.download_copy_btn"
              className="btn-secondary"
              onClick={(): void => {
                const raw = localStorage.getItem(STORAGE_KEY_CORRUPT_BACKUP) ?? '';
                void downloadTextFile(raw, 'formulaflash-recovery.txt', 'text/plain');
              }}
            >
              Download copy
            </button>
          ) : (
            <button
              type="button"
              data-testid="storage_error.download_backup_btn"
              className="btn-secondary"
              onClick={(): void => {
                const backup = buildBackup(new Date());
                void downloadTextFile(
                  JSON.stringify(backup, null, 2),
                  `formulaflash-backup-${backup.exportedAt.slice(0, 10)}.json`,
                  'application/json'
                );
              }}
            >
              Download backup
            </button>
          )}
          <button
            type="button"
            data-testid="storage_error.close_btn"
            className="btn-secondary"
            aria-label="Dismiss storage notice"
            onClick={onDismissStorageError}
          >
            Dismiss
          </button>
        </div>
      </div>
    )}
  </>
);
