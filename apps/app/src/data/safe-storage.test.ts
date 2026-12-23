import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { STORAGE_ERROR_EVENT, safeSetItem, type StorageFailure } from './safe-storage.ts';
import { saveCard, saveSet } from './storage.ts';
import { saveProgressMap } from './progress-storage.ts';

describe('safeSetItem and guarded storage writes', () => {
  let backingStore = new Map<string, string>();
  let throwError: Error | null = null;
  const listeners: Array<(event: Event) => void> = [];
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
    backingStore = new Map<string, string>();
    throwError = null;
    listeners.length = 0;
    (globalThis as unknown as { window: unknown }).window = {
      addEventListener: (_t: string, cb: (ev: Event) => void): number => listeners.push(cb),
      dispatchEvent: (ev: Event): boolean => {
        for (const cb of listeners) cb(ev);
        return true;
      },
    };
    (globalThis as unknown as { DOMException: unknown }).DOMException = class extends Error {
      constructor(msg: string, name: string) {
        super(msg);
        this.name = name;
      }
    };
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
        return backingStore.size;
      },
      clear: (): void => backingStore.clear(),
      getItem: (key: string): string | null => backingStore.get(key) ?? null,
      key: (idx: number): string | null => Array.from(backingStore.keys())[idx] ?? null,
      removeItem: (key: string): void => {
        backingStore.delete(key);
      },
      setItem: (key: string, value: string): void => {
        if (throwError) throw throwError;
        backingStore.set(key, value);
      },
    };
  });

  it('returns false and fires one quota event on QuotaExceededError', () => {
    const received: StorageFailure[] = [];
    window.addEventListener(STORAGE_ERROR_EVENT, (ev: Event): void => {
      received.push((ev as CustomEvent<StorageFailure>).detail);
    });
    const QuotaErr = DOMException as unknown as new (m: string, n: string) => Error;
    throwError = new QuotaErr('full', 'QuotaExceededError');
    expect(safeSetItem('formulaflash_test', 'value')).toBe(false);
    expect(received).toEqual(['quota']);
  });

  it('returns false and fires unavailable event on generic error', () => {
    const received: StorageFailure[] = [];
    window.addEventListener(STORAGE_ERROR_EVENT, (ev: Event): void => {
      received.push((ev as CustomEvent<StorageFailure>).detail);
    });
    throwError = new Error('storage blocked');
    expect(safeSetItem('formulaflash_test', 'value')).toBe(false);
    expect(received).toEqual(['unavailable']);
  });

  it('swallows storage exceptions inside saveSet, saveCard, and saveProgressMap', () => {
    saveSet({ id: 's1', name: 'Test Set', category: 'Physics', cards: [], glossary: {} });
    const QuotaErr = DOMException as unknown as new (m: string, n: string) => Error;
    throwError = new QuotaErr('full', 'QuotaExceededError');
    expect((): void =>
      saveSet({ id: 's2', name: 'Second', category: 'Physics', cards: [], glossary: {} })
    ).not.toThrow();
    expect((): void =>
      saveCard('s1', {
        id: 'c1',
        title: 'Card 1',
        prompt: 'Prompt',
        latexAnswer: 'x = 1',
        hint: '',
        explanation: '',
        category: 'Physics',
      })
    ).not.toThrow();
    expect((): void =>
      saveProgressMap('s1', {
        c1: { level: 1, streak: 1, seen: 1, right: 1, wrong: 0 },
      })
    ).not.toThrow();
  });
});
