import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from '../apps/app/node_modules/vite/dist/node/index.js';

const ROOT_DIR = resolve(dirname(fileURLToPath(import.meta.url)), '..');

async function validateDeckTerms() {
  const vite = await createServer({ root: ROOT_DIR, server: { middlewareMode: true }, appType: 'custom', logLevel: 'silent' });
  try {
    const [{ detectFormulaTerms }, { normalizeSymbolKey }, { resolveCardTerm }, { CFD_GLOSSARY }, { SAMPLE_DECK }] =
      await Promise.all([
        vite.ssrLoadModule('/packages/core/math/terms.ts'),
        vite.ssrLoadModule('/packages/core/model/term-utils.ts'),
        vite.ssrLoadModule('/packages/core/model/index.ts'),
        vite.ssrLoadModule('/packages/core/defaultSets/cfd/glossary.ts'),
        vite.ssrLoadModule('/apps/app/src/data/sample-deck.ts'),
      ]);

    let totalDetectedSymbols = 0;
    let totalResolvedSymbols = 0;
    const undefinedSymbolsReport = [];

    for (const card of SAMPLE_DECK) {
      const detected = detectFormulaTerms(card.latexAnswer);
      totalDetectedSymbols += detected.length;
      for (const sym of detected) {
        const resolved = resolveCardTerm(sym, card.terms, CFD_GLOSSARY);
        if (resolved && resolved.definition && resolved.definition.trim().length > 0) {
          totalResolvedSymbols += 1;
        } else {
          undefinedSymbolsReport.push({
            cardId: card.id,
            cardTitle: card.title,
            symbol: sym,
            normalizedKey: normalizeSymbolKey(sym),
          });
        }
      }
    }

    const coveragePercent = ((totalResolvedSymbols / Math.max(1, totalDetectedSymbols)) * 100).toFixed(1);
    process.stdout.write(`Cards validated: ${SAMPLE_DECK.length}\n`);
    process.stdout.write(`Total detected symbols: ${totalDetectedSymbols}\n`);
    process.stdout.write(`Total resolved symbols: ${totalResolvedSymbols} (${coveragePercent}%)\n`);

    if (undefinedSymbolsReport.length > 0) {
      for (const undefEntry of undefinedSymbolsReport) {
        process.stderr.write(` - Card "${undefEntry.cardTitle}" [${undefEntry.cardId}]: symbol "${undefEntry.symbol}"\n`);
      }
      process.exitCode = 1;
    }
  } finally {
    await vite.close();
  }
}

void validateDeckTerms();
