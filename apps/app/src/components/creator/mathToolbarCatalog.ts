export interface MathToolbarCategory {
  name: string;
  items: Array<{ label: string; snippet: string; title: string }>;
}

export const TOOLBAR_CATEGORIES: MathToolbarCategory[] = [
  {
    name: 'Basics',
    items: [
      { label: 'a/b', snippet: '\\frac{a}{b}', title: 'Fraction' },
      { label: 'x^n', snippet: '^{n}', title: 'Exponent' },
      { label: 'x_n', snippet: '_{n}', title: 'Subscript' },
      { label: 'sqrt', snippet: '\\sqrt{x}', title: 'Square Root' },
      { label: '*', snippet: ' \\cdot ', title: 'Multiply' },
      { label: 'x', snippet: ' \\times ', title: 'Cross / Multiply' },
      { label: '+/-', snippet: '\\pm ', title: 'Plus-Minus' },
      { label: '~=', snippet: '\\approx ', title: 'Approximately' },
      { label: '<=', snippet: '\\leq ', title: 'Less Than or Equal' },
      { label: '>=', snippet: '\\geq ', title: 'Greater Than or Equal' },
      { label: '( )', snippet: '()', title: 'Parentheses' },
    ],
  },
  {
    name: 'Calculus & Vectors',
    items: [
      { label: 'int', snippet: '\\int ', title: 'Integral' },
      { label: 'sum', snippet: '\\sum ', title: 'Summation' },
      { label: 'd/dx', snippet: '\\partial ', title: 'Partial Derivative' },
      { label: 'del', snippet: '\\nabla ', title: 'Nabla / Del' },
      { label: 'x-hat', snippet: '\\hat{x}', title: 'Hat / Unit Vector' },
      { label: 'x-bar', snippet: '\\bar{x}', title: 'Bar / Mean' },
      { label: 'vec', snippet: '\\vec{v}', title: 'Vector Arrow' },
      { label: 'x-dot', snippet: '\\dot{x}', title: 'Time Derivative (dot)' },
      { label: 'Delta', snippet: '\\Delta ', title: 'Delta / Change' },
    ],
  },
  {
    name: 'Greek & Symbols',
    items: [
      { label: 'pi', snippet: '\\pi ', title: 'Pi' },
      { label: 'theta', snippet: '\\theta ', title: 'Theta' },
      { label: 'rho', snippet: '\\rho ', title: 'Rho' },
      { label: 'alpha', snippet: '\\alpha ', title: 'Alpha' },
      { label: 'beta', snippet: '\\beta ', title: 'Beta' },
      { label: 'gamma', snippet: '\\gamma ', title: 'Gamma' },
      { label: 'lambda', snippet: '\\lambda ', title: 'Lambda' },
      { label: 'mu', snippet: '\\mu ', title: 'Mu' },
      { label: 'sigma', snippet: '\\sigma ', title: 'Sigma' },
      { label: 'omega', snippet: '\\omega ', title: 'Omega' },
      { label: 'inf', snippet: '\\infty ', title: 'Infinity' },
    ],
  },
  {
    name: 'Matrices',
    items: [
      { label: '2x2', snippet: '\\begin{pmatrix} a & b \\\\ c & d \\end{pmatrix}', title: '2x2 Matrix' },
      { label: 'Vec', snippet: '\\begin{pmatrix} x \\\\ y \\end{pmatrix}', title: 'Column Vector' },
    ],
  },
];
