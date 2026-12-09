export type StorageFailure = 'quota' | 'unavailable' | 'corrupt';

export const STORAGE_ERROR_EVENT = 'formulaflash:storage-error';

export function reportStorageFailure(reason: StorageFailure): void {
  if (typeof window !== 'undefined' && typeof CustomEvent !== 'undefined') {
    window.dispatchEvent(new CustomEvent<StorageFailure>(STORAGE_ERROR_EVENT, { detail: reason }));
  }
}

export function safeSetItem(key: string, value: string): boolean {
  try {
    localStorage.setItem(key, value);
    return true;
  } catch (err) {
    const quota =
      typeof DOMException !== 'undefined' &&
      err instanceof DOMException &&
      (err.name === 'QuotaExceededError' || err.name === 'NS_ERROR_DOM_QUOTA_REACHED');
    reportStorageFailure(quota ? 'quota' : 'unavailable');
    return false;
  }
}
