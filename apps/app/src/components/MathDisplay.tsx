import React, { useMemo } from 'react';
import katex from 'katex';

export interface MathDisplayProps {
  latex: string;
  display?: boolean;
  className?: string;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export const MathDisplay: React.FC<MathDisplayProps> = ({
  latex,
  display = true,
  className = '',
}) => {
  const html = useMemo((): string => {
    try {
      return katex.renderToString(latex, {
        displayMode: display,
        throwOnError: false,
      });
    } catch {
      return `<code class="fallback-math">${escapeHtml(latex)}</code>`;
    }
  }, [latex, display]);

  return (
    <span
      className={`math-display ${display ? 'math-display-block' : 'math-display-inline'} ${className}`.trim()}
      dangerouslySetInnerHTML={{ __html: html }} // noqa: 92
    />
  );
};

interface TextSegment {
  kind: 'text' | 'math';
  value: string;
}

function readBalancedBraces(input: string, openIdx: number): number {
  let depth = 0;
  for (let i = openIdx; i < input.length; i++) {
    if (input[i] === '{') depth++;
    else if (input[i] === '}') {
      depth--;
      if (depth === 0) return i;
    }
  }
  return -1;
}

function readLatexCommandTokenEnd(input: string, startIdx: number): number {
  let pos = startIdx + 1;
  while (pos < input.length && /[a-zA-Z]/.test(input[pos])) {
    pos++;
  }
  if (pos === startIdx + 1) return pos;

  let advanced = true;
  while (advanced && pos < input.length) {
    advanced = false;
    if (input[pos] === '{') {
      const closeIdx = readBalancedBraces(input, pos);
      if (closeIdx !== -1) {
        pos = closeIdx + 1;
        advanced = true;
        continue;
      }
    }
    if ((input[pos] === '_' || input[pos] === '^') && pos + 1 < input.length) {
      if (input[pos + 1] === '{') {
        const closeSub = readBalancedBraces(input, pos + 1);
        if (closeSub !== -1) {
          pos = closeSub + 1;
          advanced = true;
          continue;
        }
      } else if (/[a-zA-Z0-9+\-*]/.test(input[pos + 1])) {
        pos += 2;
        while (pos < input.length && /[a-zA-Z0-9+\-*]/.test(input[pos])) {
          pos++;
        }
        advanced = true;
      }
    }
  }
  return pos;
}

function pushBareLatexSegments(part: string, out: TextSegment[]): void {
  let idx = 0;
  while (idx < part.length) {
    const slashIdx = part.indexOf('\\', idx);
    if (slashIdx === -1 || slashIdx + 1 >= part.length || !/[a-zA-Z]/.test(part[slashIdx + 1])) {
      if (slashIdx === -1) {
        out.push({ kind: 'text', value: part.slice(idx) });
        return;
      }
      out.push({ kind: 'text', value: part.slice(idx, slashIdx + 1) });
      idx = slashIdx + 1;
      continue;
    }
    if (slashIdx > idx) {
      out.push({ kind: 'text', value: part.slice(idx, slashIdx) });
    }
    const endIdx = readLatexCommandTokenEnd(part, slashIdx);
    out.push({ kind: 'math', value: part.slice(slashIdx, endIdx) });
    idx = endIdx;
  }
}

function parseMathTextSegments(input: string): TextSegment[] {
  if (!input) return [];
  const result: TextSegment[] = [];
  const dollarParts = input.split(/(\$[^$]+\$)/g);

  for (const part of dollarParts) {
    if (!part) continue;
    if (part.startsWith('$') && part.endsWith('$') && part.length > 2) {
      result.push({ kind: 'math', value: part.slice(1, -1) });
      continue;
    }
    pushBareLatexSegments(part, result);
  }

  return result;
}

export interface MathTextProps {
  text: string;
  className?: string;
}

export const MathText: React.FC<MathTextProps> = ({ text, className = '' }) => {
  const segments = useMemo(() => parseMathTextSegments(text), [text]);

  return (
    <span className={className ? `math-text ${className}` : 'math-text'}>
      {segments.map((seg, idx) =>
        seg.kind === 'math' ? (
          <MathDisplay key={idx} latex={seg.value} display={false} />
        ) : (
          <React.Fragment key={idx}>{seg.value}</React.Fragment>
        )
      )}
    </span>
  );
};

export const UnitText: React.FC<{ text: string }> = ({ text }) => {
  const parts = useMemo((): Array<{ kind: 'text' | 'sup'; value: string }> => {
    const normalized = text.replace(/\*/g, '\u00B7');
    const tokens: Array<{ kind: 'text' | 'sup'; value: string }> = [];
    const expRegex = /\^(\{[^}]+\}|-?[0-9]+(?:\.[0-9]+)?)/g;
    let lastIdx = 0;
    let match: RegExpExecArray | null;
    while ((match = expRegex.exec(normalized)) !== null) {
      if (match.index > lastIdx) {
        tokens.push({ kind: 'text', value: normalized.slice(lastIdx, match.index) });
      }
      const rawSup = match[1].startsWith('{') ? match[1].slice(1, -1) : match[1];
      tokens.push({ kind: 'sup', value: rawSup });
      lastIdx = match.index + match[0].length;
    }
    if (lastIdx < normalized.length) {
      tokens.push({ kind: 'text', value: normalized.slice(lastIdx) });
    }
    return tokens;
  }, [text]);

  return (
    <span className="unit-text">
      {parts.map((part, idx: number): React.ReactElement =>
        part.kind === 'sup' ? <sup key={idx}>{part.value}</sup> : <React.Fragment key={idx}>{part.value}</React.Fragment>
      )}
    </span>
  );
};
