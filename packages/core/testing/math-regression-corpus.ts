export type Want = 'correct' | 'wrong' | 'indeterminate' | 'not-correct';

export interface RegressionCase {
  id: string;
  given: string;
  expected: string;
  want: Want;
}

export const REGRESSION_CASES: RegressionCase[] = [
  { id: 'ip-01', given: String.raw`m(v_2 - v_1)`, expected: String.raw`m v_2 - m v_1`, want: 'correct' },
  { id: 'ip-02', given: String.raw`m\left(v_2-v_1\right)`, expected: String.raw`m v_2 - m v_1`, want: 'correct' },
  { id: 'ip-03', given: String.raw`q(V_b - V_a)`, expected: String.raw`q V_b - q V_a`, want: 'correct' },
  { id: 'ip-04', given: String.raw`F = m(g + a)`, expected: String.raw`F = m g + m a`, want: 'correct' },
  { id: 'ip-05', given: String.raw`Q=mc\left(T_2-T_1\right)`, expected: String.raw`Q = m c T_2 - m c T_1`, want: 'correct' },
  { id: 'ip-06', given: String.raw`W = P\left(V_2-V_1\right)`, expected: String.raw`W = P V_2 - P V_1`, want: 'correct' },
  { id: 'ip-07', given: String.raw`\rho(u + v)`, expected: String.raw`\rho u + \rho v`, want: 'correct' },
  { id: 'ip-08', given: String.raw`x^2(y + 1)`, expected: String.raw`x^2 y + x^2`, want: 'correct' },
  { id: 'ip-09', given: String.raw`\sin(x)`, expected: String.raw`\sin x`, want: 'correct' },
  { id: 'ip-10', given: String.raw`\ln(x y)`, expected: String.raw`\ln x + \ln y`, want: 'correct' },
  { id: 'ip-11', given: String.raw`2(x + 1)`, expected: String.raw`2x + 2`, want: 'correct' },
  { id: 'ip-12', given: String.raw`m(v_2 - v_1)`, expected: String.raw`m v_2 + m v_1`, want: 'wrong' },
  { id: 'ta-01', given: String.raw`F + m + a = a + m + F`, expected: String.raw`F = m a`, want: 'wrong' },
  { id: 'ta-02', given: String.raw`F m a = F m a`, expected: String.raw`F = m a`, want: 'wrong' },
  { id: 'ta-03', given: String.raw`\frac{F}{m a} = \frac{F}{m a}`, expected: String.raw`F = m a`, want: 'wrong' },
  { id: 'ta-04', given: String.raw`0 \cdot F = 0 \cdot m a`, expected: String.raw`F = m a`, want: 'wrong' },
  { id: 'ta-05', given: String.raw`x + y = y + x`, expected: String.raw`x = y`, want: 'wrong' },
  { id: 'ta-06', given: String.raw`1 = \cos^2 x + \sin^2 x`, expected: String.raw`\sin^2 x + \cos^2 x = 1`, want: 'correct' },
  { id: 'ta-07', given: String.raw`x = x`, expected: String.raw`\sin^2 x + \cos^2 x = 1`, want: 'not-correct' },
  { id: 'er-01', given: String.raw`\beta^* = 0.09 + 1`, expected: String.raw`\beta^* = 0.09`, want: 'not-correct' },
  { id: 'er-02', given: String.raw`\beta^* = 0.09`, expected: String.raw`\beta^*=0.09`, want: 'correct' },
  {
    id: 'ca-01',
    given: String.raw`\frac{\partial u}{\partial x} + u \frac{\partial u}{\partial t} = 0`,
    expected: String.raw`\frac{\partial u}{\partial t} + u \frac{\partial u}{\partial x} = 0`,
    want: 'not-correct',
  },
  { id: 'ca-02', given: String.raw`\nabla \times \vec{u} = 0`, expected: String.raw`\nabla \cdot \vec{u} = 0`, want: 'not-correct' },
  { id: 'ca-03', given: String.raw`0 = \nabla \cdot \vec{u}`, expected: String.raw`\nabla \cdot \vec{u} = 0`, want: 'correct' },
  { id: 'ca-04', given: String.raw`\vec{a} \times \vec{b}`, expected: String.raw`\vec{a} \cdot \vec{b}`, want: 'not-correct' },
  { id: 'ca-05', given: String.raw`6.02 \times 10^{23}`, expected: String.raw`6.02 \cdot 10^{23}`, want: 'correct' },
  { id: 'ca-06', given: String.raw`\frac{d}{2}`, expected: String.raw`0.5 d`, want: 'correct' },
  {
    id: 'mp-01',
    given: String.raw`E_b = \sigma T^4`,
    expected: String.raw`E_b = \sigma T^4, \quad \sigma = 5.670374 \times 10^{-8}`,
    want: 'indeterminate',
  },
  {
    id: 'mp-02',
    given: String.raw`\sigma = 5.670374 \times 10^{-8}, E_b = \sigma T^4`,
    expected: String.raw`E_b = \sigma T^4, \quad \sigma = 5.670374 \times 10^{-8}`,
    want: 'correct',
  },
  {
    id: 'mp-03',
    given: String.raw`E_b = \sigma T^3`,
    expected: String.raw`E_b = \sigma T^4, \quad \sigma = 5.670374 \times 10^{-8}`,
    want: 'wrong',
  },
  { id: 'mp-04', given: String.raw`x = 1, y = 2, z = 3`, expected: String.raw`x = 1, y = 2`, want: 'wrong' },
  { id: 'mp-05', given: String.raw`a\,b`, expected: String.raw`a b`, want: 'correct' },
  { id: 'bf-01', given: String.raw`\mathbf{F} = m \mathbf{a}`, expected: String.raw`F = m a`, want: 'correct' },
  { id: 'ok-01', given: String.raw`a = \frac{F}{m}`, expected: String.raw`F = m a`, want: 'correct' },
  { id: 'ok-02', given: String.raw`0.5 m v^2`, expected: String.raw`\frac{1}{2} m v^2`, want: 'correct' },
  { id: 'ok-03', given: String.raw`F = m a^2`, expected: String.raw`F = m a`, want: 'wrong' },
  { id: 'ok-04', given: String.raw`\hat{\rho}`, expected: String.raw`\rho`, want: 'wrong' },
  { id: 'hi-01', given: '', expected: 'x = 1', want: 'not-correct' },
  { id: 'hi-02', given: 'x'.repeat(4001), expected: 'x = 1', want: 'not-correct' },
  { id: 'hi-03', given: '<script>alert(1)</script>', expected: 'x = 1', want: 'not-correct' },
  { id: 'hi-04', given: String.raw`\frac{a}{`, expected: 'x = 1', want: 'not-correct' },
  { id: 'hi-05', given: '=', expected: 'x = 1', want: 'not-correct' },
  { id: 'hi-06', given: 'x = = y', expected: 'x = y', want: 'not-correct' },
  { id: 'hi-07', given: 'x \u2212 1', expected: 'x + 1', want: 'not-correct' },
  { id: 'hi-08', given: '\uff11\uff12\uff13', expected: '123', want: 'not-correct' },
];
