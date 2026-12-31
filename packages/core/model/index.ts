import { z } from 'zod';
import { normalizeSymbolKey, sanitizePlainText } from './term-utils.js';

// ---------- Rich content ----------
export const SegmentSchema = z.discriminatedUnion('t', [
  z.object({ t: z.literal('text'), v: z.string() }),
  z.object({ t: z.literal('math'), latex: z.string(), display: z.boolean().optional() }),
  z.object({ t: z.literal('image'), mediaId: z.string(), alt: z.string().optional() }),
  z.object({ t: z.literal('audio'), mediaId: z.string() }),
  z.object({ t: z.literal('ext'), kind: z.string(), data: z.unknown() }),
]);

export type Segment = z.infer<typeof SegmentSchema>;

export const RichContentSchema = z.array(SegmentSchema);
export type RichContent = z.infer<typeof RichContentSchema>;

// ---------- Term definition ----------
export const TermDefinitionSchema = z.object({
  symbol: z.string().min(1).max(256),
  name: z.string().max(256).optional(),
  shortName: z.string().max(128).optional(),
  definition: z.string().max(4096).optional(),
  shortDefinition: z.string().max(512).optional(),
  units: z.string().max(128).optional(),
  note: z.string().max(2048).optional(),
});

export type TermDefinition = z.infer<typeof TermDefinitionSchema>;

// Set glossary mapping normalized symbol key to TermDefinition
export const SetGlossarySchema = z.record(z.string(), TermDefinitionSchema);
export type SetGlossary = z.infer<typeof SetGlossarySchema>;

// ---------- Sets / cards ----------
export const CardSetSchema = z.object({
  id: z.string(),
  title: z.string(),
  description: RichContentSchema.optional(),
  tags: z.array(z.string()),
  folderId: z.string().optional(),
  createdAt: z.number(),
  updatedAt: z.number(),
  settings: z.record(z.string(), z.unknown()), // per-set overrides
  defaultCardType: z.string(),
  glossary: SetGlossarySchema.optional(),
  extra: z.record(z.string(), z.unknown()),
});
export type CardSet = z.infer<typeof CardSetSchema>;

export const AnswerSpecSchema = z.object({
  checker: z.string(),
  accepted: z.array(
    z.object({
      content: RichContentSchema,
      note: z.string().optional(),
    })
  ),
  options: z.record(z.string(), z.unknown()),
});
export type AnswerSpec = z.infer<typeof AnswerSpecSchema>;

export const CardSchema = z.object({
  id: z.string(),
  setId: z.string(),
  order: z.number(),
  type: z.string(),
  front: RichContentSchema,
  back: RichContentSchema,
  answer: AnswerSpecSchema,
  hints: z.array(RichContentSchema),
  explanation: RichContentSchema.optional(),
  tags: z.array(z.string()),
  starred: z.boolean(),
  media: z.array(z.string()),
  terms: z.array(TermDefinitionSchema).optional(),
  extra: z.record(z.string(), z.unknown()),
  createdAt: z.number(),
  updatedAt: z.number(),
});
export type Card = z.infer<typeof CardSchema>;

// ---------- Study state ----------
export const VerdictSchema = z.object({
  correct: z.boolean(),
  via: z.enum(['exact', 'normalized', 'structural', 'numeric', 'fuzzy', 'override', 'indeterminate']),
  closeness: z.number().optional(),
  message: z.string().optional(),
});
export type Verdict = z.infer<typeof VerdictSchema>;

export const CardProgressSchema = z.object({
  cardId: z.string(),
  direction: z.enum(['front->back', 'back->front']),
  learn: z.object({
    level: z.union([z.literal(0), z.literal(1), z.literal(2), z.literal(3)]),
    streak: z.number(),
    lastResult: z.enum(['right', 'wrong', 'skipped']).optional(),
    lastSeen: z.number().optional(),
  }),
  srs: z.unknown().optional(),
  stats: z.object({
    seen: z.number(),
    right: z.number(),
    wrong: z.number(),
    avgMs: z.number(),
  }),
});
export type CardProgress = z.infer<typeof CardProgressSchema>;

export const StudyEventSchema = z.object({
  cardId: z.string(),
  direction: z.string(),
  qType: z.string(),
  given: z.unknown(),
  verdict: VerdictSchema,
  ms: z.number(),
  at: z.number(),
});
export type StudyEvent = z.infer<typeof StudyEventSchema>;

export const StudySessionSchema = z.object({
  id: z.string(),
  setIds: z.array(z.string()),
  mode: z.string(),
  startedAt: z.number(),
  endedAt: z.number().optional(),
  config: z.unknown(),
  events: z.array(StudyEventSchema),
  snapshot: z.unknown().optional(),
});
export type StudySession = z.infer<typeof StudySessionSchema>;

/**
 * Validates and sanitizes a term definition object.
 */
export function sanitizeTermDefinition(term: TermDefinition): TermDefinition {
  return {
    symbol: term.symbol.trim(),
    name: sanitizePlainText(term.name),
    shortName: sanitizePlainText(term.shortName),
    definition: sanitizePlainText(term.definition),
    shortDefinition: sanitizePlainText(term.shortDefinition),
    units: sanitizePlainText(term.units),
    note: sanitizePlainText(term.note),
  };
}

const glossaryLookupCache = new WeakMap<Record<string, TermDefinition>, Map<string, TermDefinition>>();

function getNormalizedGlossaryMap(setGlossary: Record<string, TermDefinition>): Map<string, TermDefinition> {
  const cached = glossaryLookupCache.get(setGlossary);
  if (cached) {
    return cached;
  }
  const map = new Map<string, TermDefinition>();
  for (const [key, term] of Object.entries(setGlossary)) {
    const normKey = normalizeSymbolKey(key);
    if (normKey && !map.has(normKey)) {
      map.set(normKey, term);
    }
    if (term.symbol) {
      const normSym = normalizeSymbolKey(term.symbol);
      if (normSym && !map.has(normSym)) {
        map.set(normSym, term);
      }
    }
  }
  glossaryLookupCache.set(setGlossary, map);
  return map;
}

/**
 * Resolves a term for a given symbol:
 * 1. Card's own terms
 * 2. Set glossary (indexed by normalized key)
 * 3. undefined
 */
export function resolveCardTerm(
  symbol: string,
  cardTerms?: TermDefinition[],
  setGlossary?: Record<string, TermDefinition>
): TermDefinition | undefined {
  if (!symbol) return undefined;
  const targetKey = normalizeSymbolKey(symbol);

  // 1. Check card-level terms first
  if (cardTerms && cardTerms.length > 0) {
    const foundCardTerm = cardTerms.find(
      (t) => normalizeSymbolKey(t.symbol) === targetKey
    );
    if (foundCardTerm) {
      return foundCardTerm;
    }
  }

  // 2. Check set glossary next via indexed normalized lookup
  if (setGlossary) {
    if (Object.hasOwn(setGlossary, symbol)) {
      return setGlossary[symbol];
    }
    if (Object.hasOwn(setGlossary, targetKey)) {
      return setGlossary[targetKey];
    }
    return getNormalizedGlossaryMap(setGlossary).get(targetKey);
  }

  // 3. Fallback to undefined
  return undefined;
}
