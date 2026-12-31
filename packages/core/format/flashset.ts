import { z } from 'zod';
import { CardSetSchema, CardSchema, CardProgressSchema } from '../model/index.js';
import type { CardSet, Card, CardProgress } from '../model/index.js';
import { deflateRawBytes, inflateRawStrict } from '../importers/zip-reader.js';

export const MAX_SHARE_URL_LENGTH = 8192;
export const SHARE_FRAGMENT_PREFIX = '#deck=';

// Bundle schema definition supporting v1 and v2 (terms and glossaries)
export const FlashsetBundleSchema = z.object({
  version: z.union([z.literal(1), z.literal(2)]),
  schemaVersion: z.string(),
  exportedAt: z.number(),
  set: CardSetSchema,
  cards: z.array(CardSchema),
  progress: z.array(CardProgressSchema).optional(),
});

export type FlashsetBundle = z.infer<typeof FlashsetBundleSchema>;

// Migrates v1 bundle format to v2 bundle format
export function migrateFlashsetBundle(raw: unknown): FlashsetBundle {
  if (typeof raw !== 'object' || raw === null) {
    throw new Error('Invalid bundle: not an object');
  }

  const obj = raw as Record<string, unknown>;
  const version = obj.version;

  if (version === 1) {
    // Migration from v1: ensure set.glossary and card.terms are handled cleanly
    const set = (obj.set ?? {}) as Record<string, unknown>;
    const cards = (Array.isArray(obj.cards) ? obj.cards : []) as Record<string, unknown>[];

    const migratedSet = {
      ...set,
      glossary: set.glossary || undefined,
    };

    const migratedCards = cards.map((c) => ({
      ...c,
      terms: c.terms || undefined,
    }));

    return FlashsetBundleSchema.parse({
      ...obj,
      version: 2,
      schemaVersion: '2.0.0',
      set: migratedSet,
      cards: migratedCards,
    });
  }

  // Current version 2
  return FlashsetBundleSchema.parse(raw);
}

// Serializes a set, its cards, and optional progress to a .flashset JSON string
export function exportFlashset(set: CardSet, cards: Card[], progress?: CardProgress[]): string {
  const bundle: FlashsetBundle = {
    version: 2,
    schemaVersion: '2.0.0',
    exportedAt: Date.now(),
    set,
    cards,
    progress,
  };
  const validated = FlashsetBundleSchema.parse(bundle);
  return JSON.stringify(validated, null, 2);
}

// Parses and validates a .flashset JSON string, checking relational integrity and migrating
export function importFlashset(jsonString: string): FlashsetBundle {
  try {
    const raw = JSON.parse(jsonString);
    const bundle = migrateFlashsetBundle(raw);

    for (const card of bundle.cards) {
      if (card.setId !== bundle.set.id) {
        throw new Error(`Integrity error: Card ${card.id} does not belong to set ${bundle.set.id}`);
      }
    }

    return bundle;
  } catch (error: unknown) {
    if (error instanceof z.ZodError) {
      throw new Error(`Schema validation failed: ${error.message}`);
    }
    if (error instanceof Error) {
      throw new Error(`Invalid flashset: ${error.message}`);
    }
    throw new Error('Invalid flashset: unknown error');
  }
}

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function base64UrlToBytes(encoded: string): Uint8Array {
  const normalized = encoded.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (normalized.length % 4)) % 4;
  const padded = normalized + '='.repeat(padLen);
  const binary = atob(padded);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

export async function exportFlashsetToUrlFragment(
  set: CardSet,
  cards: Card[],
  baseUrlLength: number = 0
): Promise<string> {
  const bundle: FlashsetBundle = FlashsetBundleSchema.parse({
    version: 2,
    schemaVersion: '2.0.0',
    exportedAt: Date.now(),
    set,
    cards,
  });
  const jsonBytes = new TextEncoder().encode(JSON.stringify(bundle));
  const compressed = await deflateRawBytes(jsonBytes);
  const fragment = `${SHARE_FRAGMENT_PREFIX}${bytesToBase64Url(compressed)}`;
  if (baseUrlLength + fragment.length > MAX_SHARE_URL_LENGTH) {
    throw new Error(
      `Deck link exceeds the ${MAX_SHARE_URL_LENGTH}-character URL limit; export a .flashset file instead.`
    );
  }
  return fragment;
}

export async function importFlashsetFromUrlFragment(hashOrUrl: string): Promise<FlashsetBundle> {
  const idx = hashOrUrl.indexOf(SHARE_FRAGMENT_PREFIX);
  if (idx < 0) {
    throw new Error('Share link does not contain a #deck= payload');
  }
  const encoded = hashOrUrl.slice(idx + SHARE_FRAGMENT_PREFIX.length).split('&')[0].trim();
  if (!encoded) {
    throw new Error('Empty share deck payload');
  }
  const compressed = base64UrlToBytes(encoded);
  const jsonBytes = await inflateRawStrict(compressed);
  return importFlashset(new TextDecoder('utf-8').decode(jsonBytes));
}
