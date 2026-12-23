import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { applyBackup, buildBackup, parseBackup, STORAGE_KEY_PRE_RESTORE, undoRestore } from './backup.ts';
import { STORAGE_ERROR_EVENT, type StorageFailure } from './safe-storage.ts';
import { CFD_DEFAULT_SET_ID, createSetWithCards, loadSets } from './storage.ts';

class FakeEventTarget {
  private readonly listeners = new Map<string, Array<(event: Event) => void>>();

  addEventListener(type: string, cb: (event: Event) => void): void {
    const arr = this.listeners.get(type) ?? [];
    arr.push(cb);
    this.listeners.set(type, arr);
  }

  dispatchEvent(event: Event): boolean {
    for (const fn of this.listeners.get(event.type) ?? []) {
      fn(event);
    }
    return true;
  }
}

class FakeStorageEvent extends Error {
  constructor(message: string, name: string) {
    super(message);
    this.name = name;
  }
}

describe('Backup and Restore', () => {
  let store = new Map<string, string>();
  let maxBytes: number | null = null;
  let fakeWindow: FakeEventTarget;

  const totalBytes = (): number => {
    let size = 0;
    for (const [k, v] of store.entries()) {
      size += k.length + v.length;
    }
    return size;
  };

  const origGlobals: Array<[string, unknown]> = [
    ['window', (globalThis as Record<string, unknown>).window],
    ['DOMException', (globalThis as Record<string, unknown>).DOMException],
    ['CustomEvent', (globalThis as Record<string, unknown>).CustomEvent],
    ['localStorage', (globalThis as Record<string, unknown>).localStorage],
  ];

  afterAll((): void => {
    const g = globalThis as Record<string, unknown>;
    for (const [key, val] of origGlobals) {
      if (val === undefined) Reflect.deleteProperty(g, key);
      else g[key] = val;
    }
  });

  beforeEach((): void => {
    store = new Map<string, string>();
    maxBytes = null;
    fakeWindow = new FakeEventTarget();
    (globalThis as unknown as { window: FakeEventTarget }).window = fakeWindow;
    (globalThis as unknown as { DOMException: typeof FakeStorageEvent }).DOMException = FakeStorageEvent;
    (globalThis as unknown as { CustomEvent: unknown }).CustomEvent = class<T> {
      readonly type: string;
      readonly detail: T;
      constructor(type: string, init: { detail: T }) {
        this.type = type;
        this.detail = init.detail;
      }
    };
    (globalThis as unknown as { localStorage: Storage }).localStorage = {
      get length(): number {
        return store.size;
      },
      clear: (): void => store.clear(),
      getItem: (key: string): string | null => store.get(key) ?? null,
      key: (idx: number): string | null => Array.from(store.keys())[idx] ?? null,
      removeItem: (key: string): void => {
        store.delete(key);
      },
      setItem: (key: string, value: string): void => {
        if (maxBytes !== null && totalBytes() + value.length > maxBytes) {
          throw new FakeStorageEvent('quota exceeded', 'QuotaExceededError');
        }
        store.set(key, value);
      },
    };
  });

  it('round-trips sets and keys through build, clear, and applyBackup', () => {
    const custom = createSetWithCards('Orbital Mechanics', 'Space', [
      {
        id: 'orb-1',
        category: 'Space',
        title: 'Vis-viva',
        prompt: 'Orbital velocity squared:',
        latexAnswer: 'v^2 = \\mu (2/r - 1/a)',
        hint: 'Conservation of specific mechanical energy.',
        explanation: 'Vis-viva equation.',
      },
    ]);
    store.set('formulaflash_pre_restore', 'should-be-excluded');
    store.set('formulaflash_sets_corrupt_backup', 'corrupt-raw');
    const before = loadSets();

    const backup = buildBackup(new Date('2026-12-08T12:00:00Z'));
    expect(backup.format).toBe('formulaflash-backup');
    expect(backup.version).toBe(1);
    expect(backup.keys.formulaflash_pre_restore).toBeUndefined();
    expect(backup.keys.formulaflash_sets_corrupt_backup).toBeUndefined();

    store.clear();
    const parsed = parseBackup(JSON.stringify(backup));
    expect(applyBackup(parsed)).toBe(true);
    const restored = loadSets();
    expect(restored.length).toBe(before.length);
    expect(restored.find((s): boolean => s.id === custom.id)?.cards[0].title).toBe('Vis-viva');
  });

  it('rejects malformed backup payloads', () => {
    const badInputs = [
      'not json',
      '[]',
      JSON.stringify({ format: 'wrong', version: 1, exportedAt: '2026-12-08T00:00:00Z', keys: {} }),
      JSON.stringify({ format: 'formulaflash-backup', version: 2, exportedAt: '2026-12-08T00:00:00Z', keys: {} }),
      JSON.stringify({ format: 'formulaflash-backup', version: 1, exportedAt: '2026-12-08T00:00:00Z', keys: 'bad' }),
      JSON.stringify({
        format: 'formulaflash-backup',
        version: 1,
        exportedAt: '2026-12-08T00:00:00Z',
        keys: { foreign_key: '123' },
      }),
      JSON.stringify({
        format: 'formulaflash-backup',
        version: 1,
        exportedAt: '2026-12-08T00:00:00Z',
        keys: { formulaflash_active_set: 123 },
      }),
      JSON.stringify({
        format: 'formulaflash-backup',
        version: 1,
        exportedAt: '2026-12-08T00:00:00Z',
        keys: { formulaflash_sets: '{}' },
      }),
    ];
    for (const raw of badInputs) {
      expect((): unknown => parseBackup(raw)).toThrow('Not a FormulaFlash backup file');
    }
  });

  it('restores pre-restore state via undoRestore', () => {
    createSetWithCards('Original User Set', 'Physics', []);
    const incomingSet = createSetWithCards('Temporary Backup Set', 'Math', []);
    const backup = buildBackup(new Date('2026-12-08T12:00:00Z'));

    // Revert store back to only Original User Set + defaults
    store.clear();
    createSetWithCards('Original User Set', 'Physics', []);
    expect(loadSets().some((s): boolean => s.id === incomingSet.id)).toBe(false);

    expect(applyBackup(backup)).toBe(true);
    expect(loadSets().some((s): boolean => s.id === incomingSet.id)).toBe(true);

    expect(undoRestore()).toBe(true);
    expect(store.get(STORAGE_KEY_PRE_RESTORE)).toBeUndefined();
    const setsAfterUndo = loadSets();
    expect(setsAfterUndo.some((s): boolean => s.name === 'Original User Set')).toBe(true);
    expect(setsAfterUndo.some((s): boolean => s.id === CFD_DEFAULT_SET_ID)).toBe(true);
  });

  it('rolls back cleanly and emits quota on 6 MB backup write failure', () => {
    const failures: StorageFailure[] = [];
    fakeWindow.addEventListener(STORAGE_ERROR_EVENT, (ev: Event): void => {
      failures.push((ev as unknown as { detail: StorageFailure }).detail);
    });
    createSetWithCards('Keep Me', 'Physics', []);
    const originalSnapshot = store.get('formulaflash_sets');

    maxBytes = 500_000;
    const hugeBackup: ReturnType<typeof buildBackup> = {
      format: 'formulaflash-backup',
      version: 1,
      exportedAt: '2026-12-08T12:00:00Z',
      keys: {
        formulaflash_large_blob: 'x'.repeat(6 * 1024 * 1024),
      },
    };
    expect(applyBackup(hugeBackup)).toBe(false);
    expect(failures).toContain('quota');
    expect(store.get('formulaflash_sets')).toBe(originalSnapshot);
  });
});
