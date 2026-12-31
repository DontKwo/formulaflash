import { describe, it, expect } from 'vitest';

function parseRgb(strVal: string): [number, number, number] {
  const hexMatch = strVal.match(/^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/);
  if (hexMatch) {
    let hex = hexMatch[1];
    if (hex.length === 3) {
      hex = hex.split('').map((c: string): string => c + c).join('');
    }
    return [
      parseInt(hex.slice(0, 2), 16),
      parseInt(hex.slice(2, 4), 16),
      parseInt(hex.slice(4, 6), 16),
    ];
  }
  const rgbMatch = strVal.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
  if (rgbMatch) {
    return [parseInt(rgbMatch[1], 10), parseInt(rgbMatch[2], 10), parseInt(rgbMatch[3], 10)];
  }
  throw new Error(`Invalid color value: ${strVal}`);
}

function getLuminance(r: number, g: number, b: number): number {
  const linear = [r, g, b].map((channel: number): number => {
    const s = channel / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  const redComponent = linear[0] * 0.2126;
  const greenComponent = linear[1] * 0.7152;
  const blueComponent = linear[2] * 0.0722;
  return redComponent + greenComponent + blueComponent;
}

function getContrastRatio(fgStr: string, bgStr: string): number {
  const fg = parseRgb(fgStr);
  const bg = parseRgb(bgStr);
  const l1 = getLuminance(fg[0], fg[1], fg[2]);
  const l2 = getLuminance(bg[0], bg[1], bg[2]);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

describe('Design Token WCAG AA Contrast Compliance', () => {
  const lightPairs = [
    { name: 'Primary ink on light canvas', fg: '#1a1d28', bg: '#f6f7fb', min: 4.5 },
    { name: 'Primary ink on light card', fg: '#1a1d28', bg: '#ffffff', min: 4.5 },
    { name: 'Secondary ink on light canvas', fg: '#535c73', bg: '#f6f7fb', min: 4.5 },
    { name: 'Secondary ink on light card', fg: '#535c73', bg: '#ffffff', min: 4.5 },
    { name: 'Muted ink on light card', fg: '#586380', bg: '#ffffff', min: 4.5 },
    { name: 'White text on primary accent button', fg: '#ffffff', bg: '#4255ff', min: 4.5 },
    { name: 'White text on accent hover', fg: '#ffffff', bg: '#3344db', min: 4.5 },
    { name: 'Accent text on soft pill', fg: '#2e3fe0', bg: '#eef0ff', min: 4.5 },
    { name: 'Teal text on mint pill', fg: '#0b6e5b', bg: '#e6f8f3', min: 4.5 },
    { name: 'Stage New text on light pill', fg: '#a62667', bg: '#fcebf4', min: 4.5 },
    { name: 'Stage Learning text on light pill', fg: '#5b32b8', bg: '#f1ecfe', min: 4.5 },
    { name: 'Stage Almost text on light pill', fg: '#1d4ed8', bg: '#e9f1ff', min: 4.5 },
    { name: 'Stage Mastered text on light pill', fg: '#0b6e5b', bg: '#e6f8f3', min: 4.5 },
    { name: 'Warning text on light warning bg', fg: '#9a4a00', bg: '#fff3e0', min: 4.5 },
    { name: 'Error text on light error bg', fg: '#b91c1c', bg: '#feecec', min: 4.5 },
    { name: 'Success text on light success bg', fg: '#0e6b4b', bg: '#e6f7f0', min: 4.5 },
  ];

  lightPairs.forEach(({ name, fg, bg, min }) => {
    it(`should meet contrast ratio >= ${min}:1 for ${name} in light mode`, () => {
      expect(getContrastRatio(fg, bg)).toBeGreaterThanOrEqual(min);
    });
  });

  const darkPairs = [
    { name: 'Primary text on navy dark canvas', fg: '#f6f7fb', bg: '#0a092d', min: 4.5 },
    { name: 'Secondary text on navy dark canvas', fg: '#a8b1cc', bg: '#0a092d', min: 4.5 },
    { name: 'Primary text on elevated dark card', fg: '#f6f7fb', bg: '#2e3856', min: 4.5 },
    { name: 'Secondary text on elevated dark card', fg: '#b8c1db', bg: '#2e3856', min: 4.5 },
    { name: 'Primary text on dark sidebar chrome', fg: '#f6f7fb', bg: '#151738', min: 4.5 },
    { name: 'Secondary text on dark sidebar chrome', fg: '#a8b1cc', bg: '#151738', min: 4.5 },
    { name: 'Accent text badge on dark tinted pill', fg: '#a8b4ff', bg: '#1f2659', min: 4.5 },
    { name: 'Teal text badge on dark mint pill', fg: '#5eead4', bg: '#103234', min: 4.5 },
    { name: 'Stage New text on dark pill', fg: '#f9a8d4', bg: '#381b35', min: 4.5 },
    { name: 'Stage Learning text on dark pill', fg: '#d8b4fe', bg: '#2b1f47', min: 4.5 },
    { name: 'Stage Almost text on dark pill', fg: '#93c5fd', bg: '#1a2c4e', min: 4.5 },
    { name: 'Warning text on dark warning bg', fg: '#fcd34d', bg: '#3b2814', min: 4.5 },
    { name: 'Error text on dark error bg', fg: '#fca5a5', bg: '#3d1c26', min: 4.5 },
    { name: 'Success text on dark success bg', fg: '#6ee7b7', bg: '#12332b', min: 4.5 },
    { name: 'White text on dark accent hover', fg: '#ffffff', bg: '#3344db', min: 4.5 },
  ];

  darkPairs.forEach(({ name, fg, bg, min }) => {
    it(`should meet contrast ratio >= ${min}:1 for ${name} in dark mode`, () => {
      expect(getContrastRatio(fg, bg)).toBeGreaterThanOrEqual(min);
    });
  });
});
