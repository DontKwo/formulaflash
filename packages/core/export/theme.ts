export const DEFAULT_ACCENT = '#3b82f6';

export const CATEGORY_ACCENT_COLORS: readonly string[] = [
  '#2563eb',
  '#0d9488',
  '#7c3aed',
  '#c026d3',
  '#ea580c',
  '#16a34a',
  '#db2777',
  '#4f46e5',
];

export interface PaletteColors {
  textPrimary: string;
  textSecondary: string;
  textMuted: string;
  bgCard: string;
  borderCard: string;
  accent: string;
}

export const PALETTE_BLACK_AND_WHITE: PaletteColors = {
  textPrimary: '#000000',
  textSecondary: '#222222',
  textMuted: '#444444',
  bgCard: '#ffffff',
  borderCard: '#000000',
  accent: '#000000',
};

export const PALETTE_GRAYSCALE: PaletteColors = {
  textPrimary: '#111111',
  textSecondary: '#444444',
  textMuted: '#777777',
  bgCard: '#f5f5f5',
  borderCard: '#cccccc',
  accent: '#555555',
};

export const PALETTE_HIGH_CONTRAST: PaletteColors = {
  textPrimary: '#000000',
  textSecondary: '#000000',
  textMuted: '#222222',
  bgCard: '#ffffff',
  borderCard: '#000000',
  accent: '#0000ee',
};

export const PALETTE_COLOR: PaletteColors = {
  textPrimary: '#0f172a',
  textSecondary: '#475569',
  textMuted: '#64748b',
  bgCard: '#f8fafc',
  borderCard: '#cbd5e1',
  accent: DEFAULT_ACCENT,
};

export const PREVIEW_MUTED_TEXT = '#64748b';
export const PREVIEW_STRONG_TEXT = '#0f172a';
export const PREVIEW_BORDER = '#cbd5e1';
export const PDF_DEFAULT_BORDER = '#0f172a';
export const DEFAULT_FORMULA_COLOR = '#000000';
export const THEME_BG_DARK = '#0a092d';
export const THEME_BG_LIGHT = '#f6f7fb';
export const MOBILE_BREAKPOINT_PX = 767;
export const OFFSCREEN_RENDER_OFFSET = '-9999px';
export const FORMULA_RENDER_PADDING = '6px 10px';
export const FORMULA_FONT_UNIT = 'pt';

/** Build inline CSS style string for SVG foreignObject formula container. */
export function buildFormulaWrapperStyle(color: string, fontSize: number): string {
  return `color:${color};font-size:${fontSize}${FORMULA_FONT_UNIT};padding:${FORMULA_RENDER_PADDING};display:inline-block;`;
}
