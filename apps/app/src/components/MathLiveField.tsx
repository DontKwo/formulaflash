import React, { useEffect, useRef } from 'react';
import type { MathfieldElement } from 'mathlive';
import 'mathlive';

declare module 'react' {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace JSX {
    interface IntrinsicElements {
      'math-field': React.HTMLAttributes<MathfieldElement> & React.RefAttributes<MathfieldElement> & {
        class?: string;
        readonly?: boolean;
      };
    }
  }
}

export interface MathLiveFieldProps {
  value: string;
  onChange: (latex: string) => void;
  placeholder?: string;
  className?: string;
  readOnly?: boolean;
  onKeyDown?: (e: React.KeyboardEvent<HTMLElement>) => void;
  'data-testid'?: string;
}

export const MathLiveField: React.FC<MathLiveFieldProps> = ({
  value,
  onChange,
  placeholder,
  className,
  readOnly,
  onKeyDown,
  'data-testid': testId,
}) => {
  const mfRef = useRef<MathfieldElement>(null);

  useEffect((): (() => void) => {
    const mf = mfRef.current;
    if (!mf) return () => {};

    mf.smartSuperscript = true;
    mf.smartFence = true;
    mf.defaultMode = 'math';
    if (placeholder) {
      mf.setAttribute('placeholder', placeholder);
    } else {
      mf.removeAttribute('placeholder');
    }

    const handleInput = (e: Event): void => {
      onChange((e.target as MathfieldElement).value);
    };

    mf.addEventListener('input', handleInput);

    return (): void => {
      mf.removeEventListener('input', handleInput);
    };
  }, [onChange, placeholder]);

  useEffect((): void => {
    const mf = mfRef.current;
    if (!mf || readOnly) return;
    if (document.activeElement !== mf) {
      mf.focus();
    }
  }, [readOnly]);

  useEffect((): void => {
    const mf = mfRef.current;
    if (mf && mf.value !== value) {
      mf.value = value;
    }
  }, [value]);

  return (
    <math-field
      ref={mfRef}
      data-testid={testId}
      class={className}
      readonly={readOnly ? true : undefined}
      onKeyDown={onKeyDown}
    />
  );
};
