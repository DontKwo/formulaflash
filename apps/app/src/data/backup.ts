import { Capacitor } from '@capacitor/core';
import { reportStorageFailure, safeSetItem } from './safe-storage.ts';

export interface BackupFile {
  format: 'formulaflash-backup';
  version: 1;
  exportedAt: string;
  keys: Record<string, string>;
}

export const STORAGE_KEY_PRE_RESTORE = 'formulaflash_pre_restore';
export const STORAGE_KEY_CORRUPT_BACKUP = 'formulaflash_sets_corrupt_backup';
const STORAGE_PREFIX = 'formulaflash_';
const EXCLUDED_EXPORT_KEYS = new Set<string>([STORAGE_KEY_PRE_RESTORE, STORAGE_KEY_CORRUPT_BACKUP]);

function listFormulaFlashKeys(): string[] {
  const keys: string[] = [];
  if (typeof localStorage === 'undefined') return keys;
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i);
    if (k && k.startsWith(STORAGE_PREFIX)) {
      keys.push(k);
    }
  }
  keys.sort();
  return keys;
}

function collectStorageSnapshot(): Record<string, string> {
  const snapshot: Record<string, string> = {};
  for (const key of listFormulaFlashKeys()) {
    if (EXCLUDED_EXPORT_KEYS.has(key)) continue;
    const storedValue = localStorage.getItem(key);
    if (storedValue !== null) {
      snapshot[key] = storedValue;
    }
  }
  return snapshot;
}

export function buildBackup(now: Date = new Date()): BackupFile {
  return {
    format: 'formulaflash-backup',
    version: 1,
    exportedAt: now.toISOString(),
    keys: collectStorageSnapshot(),
  };
}

export function parseBackup(text: string): BackupFile {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new Error('Not a FormulaFlash backup file');
  }
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new Error('Not a FormulaFlash backup file');
  }
  const obj = raw as Record<string, unknown>;
  if (obj.format !== 'formulaflash-backup' || obj.version !== 1 || typeof obj.exportedAt !== 'string') {
    throw new Error('Not a FormulaFlash backup file');
  }
  if (!obj.keys || typeof obj.keys !== 'object' || Array.isArray(obj.keys)) {
    throw new Error('Not a FormulaFlash backup file');
  }
  const keysObj = obj.keys as Record<string, unknown>;
  const verifiedKeys: Record<string, string> = {};
  for (const [k, v] of Object.entries(keysObj)) {
    if (!k.startsWith(STORAGE_PREFIX) || typeof v !== 'string') {
      throw new Error('Not a FormulaFlash backup file');
    }
    verifiedKeys[k] = v;
  }
  if (typeof verifiedKeys.formulaflash_sets === 'string') {
    try {
      const setsParsed = JSON.parse(verifiedKeys.formulaflash_sets) as unknown;
      if (!Array.isArray(setsParsed)) {
        throw new Error('Not a FormulaFlash backup file');
      }
    } catch {
      throw new Error('Not a FormulaFlash backup file');
    }
  }
  return {
    format: 'formulaflash-backup',
    version: 1,
    exportedAt: obj.exportedAt,
    keys: verifiedKeys,
  };
}

export function applyBackup(backup: BackupFile): boolean {
  const preRestore = collectStorageSnapshot();
  if (!safeSetItem(STORAGE_KEY_PRE_RESTORE, JSON.stringify(preRestore))) {
    return false;
  }
  for (const key of listFormulaFlashKeys()) {
    if (!EXCLUDED_EXPORT_KEYS.has(key)) {
      localStorage.removeItem(key);
    }
  }
  for (const [key, val] of Object.entries(backup.keys)) {
    if (EXCLUDED_EXPORT_KEYS.has(key)) continue;
    if (!safeSetItem(key, val)) {
      undoRestore();
      return false;
    }
  }
  return true;
}

export function undoRestore(): boolean {
  const raw = localStorage.getItem(STORAGE_KEY_PRE_RESTORE);
  if (!raw) return false;
  let snapshot: Record<string, string>;
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      reportStorageFailure('corrupt');
      return false;
    }
    snapshot = parsed as Record<string, string>;
  } catch {
    reportStorageFailure('corrupt');
    return false;
  }
  for (const key of listFormulaFlashKeys()) {
    if (!EXCLUDED_EXPORT_KEYS.has(key)) {
      localStorage.removeItem(key);
    }
  }
  let ok = true;
  for (const [key, val] of Object.entries(snapshot)) {
    if (typeof val === 'string' && !safeSetItem(key, val)) {
      ok = false;
    }
  }
  localStorage.removeItem(STORAGE_KEY_PRE_RESTORE);
  return ok;
}

export async function downloadTextFile(content: string, filename: string, mimeType: string): Promise<void> {
  if (Capacitor.isNativePlatform() && typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    try {
      const encoded = typeof btoa === 'function' ? btoa(unescape(encodeURIComponent(content))) : '';
      if (encoded) {
        await navigator.share({ title: filename, url: `data:${mimeType};base64,${encoded}` });
        return;
      }
    } catch {
      // Fall back to standard browser download link below.
    }
  }
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout((): void => URL.revokeObjectURL(url), 1000);
}
