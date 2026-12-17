import type { AnswerChecker, Verdict } from './types.js';
import { textChecker } from './text-checker.js';

export interface ClozeCheckerOptions {
  caseSensitive?: boolean;
  trimWhitespace?: boolean;
  normalizeWhitespace?: boolean;
  ignorePunctuation?: boolean;
  ignoreDiacritics?: boolean;
}

function extractClozeTexts(expected: string): string[] {
  const results: string[] = [];
  let cursor = 0;
  while (cursor < expected.length) {
    const start = expected.indexOf('{{c', cursor);
    if (start < 0) break;
    let numEnd = start + 3;
    while (numEnd < expected.length && expected[numEnd] >= '0' && expected[numEnd] <= '9') {
      numEnd++;
    }
    if (numEnd === start + 3 || expected.slice(numEnd, numEnd + 2) !== '::') {
      cursor = start + 3;
      continue;
    }
    const contentStart = numEnd + 2;
    const closeIdx = expected.indexOf('}}', contentStart);
    if (closeIdx < 0) break;
    const inner = expected.slice(contentStart, closeIdx);
    const hintSep = inner.indexOf('::');
    results.push(hintSep >= 0 ? inner.slice(0, hintSep) : inner);
    cursor = closeIdx + 2;
  }
  return results;
}

export class ClozeChecker implements AnswerChecker {
  readonly id = 'cloze';

  check(given: string | string[], expected: string, options?: Record<string, unknown>): Verdict {
    // Format: {{c1::hidden text}} or {{c1::hidden text::hint}}
    const expectedTexts = extractClozeTexts(expected);

    if (expectedTexts.length === 0) {
      // If no clozes are found in expected, fallback to normal text comparison
      return textChecker.check(typeof given === 'string' ? given : JSON.stringify(given), expected, options);
    }

    let givenArray: string[];

    if (typeof given === 'string') {
      try {
        const parsed = JSON.parse(given);
        if (Array.isArray(parsed)) {
          givenArray = parsed.map(String);
        } else {
          givenArray = [given];
        }
      } catch {
        givenArray = [given];
      }
    } else if (Array.isArray(given)) {
      givenArray = given.map(String);
    } else {
      givenArray = [String(given)];
    }

    if (givenArray.length !== expectedTexts.length) {
      return { correct: false, via: 'normalized' };
    }

    let allExact = true;
    for (let i = 0; i < expectedTexts.length; i++) {
      const g = givenArray[i];
      const e = expectedTexts[i];

      const res = textChecker.check(g, e, options);
      if (!res.correct) {
        return { correct: false, via: 'normalized' };
      }
      if (res.via !== 'exact') {
        allExact = false;
      }
    }

    return { correct: true, via: allExact ? 'exact' : 'normalized' };
  }
}

export const clozeChecker = new ClozeChecker();
