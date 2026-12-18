import {
  plus,
  times,
  TAU,
  abs,
  at,
  roots,
  c,
  horner,
  type Complex,
  type Poly,
  type TransferFunction,
} from "../spectral/math";

export type LoopState =
  "stable" | "unstable" | "marginal" | "repeated" | "invalid";
export const statusLabels: Record<LoopState, string> = {
  stable: "稳定 · 左半平面",
  unstable: "不稳定 · 右半平面",
  marginal: "临界稳定 · 虚轴单根",
  repeated: "不稳定 · 虚轴重根",
  invalid: "无法判定 · 检查模型或数值临界",
};
export function polynomialValid(p: Poly) {
  return p.every(Number.isFinite) && p.some((v) => v !== 0);
}
export const derivative = (p: Poly) => p.slice(1).map((v, i) => v * (i + 1));
const residual = (p: Poly, z: Complex) => {
  const mag = abs(z);
  let v = 0;
  for (let i = p.length - 1; i >= 0; i--) v = v * mag + Math.abs(p[i]);
  return v ? abs(horner(p, z)) / v : 0;
};
export function rootsChecked(p: Poly) {
  if (!polynomialValid(p)) return [];
  return roots(p);
}
// Classify the internal characteristic polynomial, including hidden modes.
// A small real part alone is insufficient to call a root marginal.
export function classify(p: Poly, rs: Complex[] = rootsChecked(p)): LoopState {
  if (
    !polynomialValid(p) ||
    rs.some((z) => !Number.isFinite(z.re + z.im) || !(residual(p, z) < 2e-7))
  )
    return "invalid";
  let result: LoopState = "stable";
  for (const z of rs) {
    const w = abs(z);
    if (!w) {
      if (p[1] === 0) result = "repeated";
      else if (result === "stable") result = "marginal";
      continue;
    }
    if (Math.abs(z.re) < 2e-5 * w && z.im !== 0) {
      const axis = c(0, z.im),
        close = residual(p, axis),
        dp = derivative(p);
      if (
        close <= 2e-11 &&
        residual(dp, axis) < 2e-5 &&
        rs.some(
          (v) => v !== z && Math.hypot(v.im - z.im, v.re - z.re) < 4e-5 * w,
        )
      ) {
        result = "repeated";
        continue;
      }
      if (close <= 5e-13 && Math.abs(z.re) <= 1e-10 * w) {
        if (result === "stable") result = "marginal";
        continue;
      }
      if (Math.abs(z.re) <= 1e-10 * w) {
        if (result !== "repeated") result = "invalid";
        continue;
      }
    }
    if (z.re > 0) return "unstable";
  }
  return result;
}
// Re(P(jω)) = E(ω²), Im(P(jω)) = ω O(ω²).
function split(p: Poly) {
  const even: Poly = [],
    odd: Poly = [];
  p.forEach((a, i) => (i % 2 ? odd : even).push(i & 2 ? -a : a));
  return { even, odd: odd.length ? odd : [0] };
}
export function energy(p: Poly) {
  const { even: e, odd: o } = split(p);
  return plus(times(e, e), [0, ...times(o, o)]);
}
function normalEval(p: Poly, x: number) {
  let value = 0,
    scale = 0;
  for (let j = p.length - 1; j >= 0; j--) {
    value = value * x + p[j];
    scale = scale * x + Math.abs(p[j]);
  }
  if (Number.isFinite(scale) && scale) return value / scale;
  if (!x) return Math.sign(p[0]);
  const a = p.map((k, i) => Math.log(Math.abs(k)) + i * Math.log(x)),
    max = Math.max(...a);
  return a.reduce((s, w, i) => s + Math.sign(p[i]) * Math.exp(w - max), 0);
}
function unique(a: number[]) {
  return a
    .sort((u, v) => u - v)
    .filter((v, i, b) => !i || v > b[i - 1] * (1 + 1e-9));
}
// Recursively partition the positive axis at derivative roots. Each interval
// is monotone; include stationary touches even without a change of sign.
function isolate(input: Poly, l: number, h: number): number[] {
  const p = input.slice();
  while (p.length && p.at(-1) === 0) p.pop();
  while (p.length && p[0] === 0) p.shift();
  if (p.length < 2 || p.some((t) => !Number.isFinite(t))) return [];
  if (p.length === 2) {
    const x = -p[0] / p[1];
    return x >= l * (1 - 1e-12) && x <= h * (1 + 1e-12) ? [x] : [];
  }
  const stops = unique([l, ...isolate(derivative(p), l, h), h]);
  const values = stops.map((v) => normalEval(p, v)),
    zero = 1e-13;
  const found = stops.filter((_, i) => Math.abs(values[i]) <= zero);
  for (let i = 1; i < stops.length; i++) {
    const a = values[i - 1],
      b = values[i];
    if (a * b >= 0 || Math.min(Math.abs(a), Math.abs(b)) <= zero) continue;
    let lo = stops[i - 1],
      hi = stops[i];
    for (let j = 0; j < 74 && hi > lo * (1 + 5e-14); j++) {
      const m = Math.sqrt(lo) * Math.sqrt(hi),
        y = normalEval(p, m);
      if (y === 0) {
        lo = m;
        hi = m;
        break;
      }
      if (a * y < 0) hi = m;
      else lo = m;
    }
    found.push((lo + hi) * 0.5);
  }
  return unique(found);
}
function frequencies(q: Poly, lo: number, hi: number) {
  return isolate(q, (lo * TAU) ** 2, (hi * TAU) ** 2).map(
    (x) => Math.sqrt(x) / TAU,
  );
}
export function gainAt(
  h: TransferFunction,
  target: number,
  lo: number,
  hi: number,
) {
  if (!(target > 0 && Number.isFinite(target))) return [];
  const q = plus(
    energy(h.n),
    energy(h.d).map((x) => -x * target * target),
  );
  return frequencies(q, lo, hi).filter(
    (f) => Math.abs(abs(at(h, f)) / target - 1) < 1e-5,
  );
}
export function phaseAt180(h: TransferFunction, lo: number, hi: number) {
  const n = split(h.n),
    d = split(h.d);
  const q = plus(
    times(n.odd, d.even),
    times(n.even, d.odd).map((x) => -x),
  );
  return frequencies(q, lo, hi).filter((f) => {
    const t = at(h, f);
    return t.re < 0 && Math.abs(t.im) <= 1e-6 * abs(t);
  });
}
function increment(r: Complex, w: number) {
  if (!r.re) {
    if (!r.im) return Math.PI / 2;
    return w > r.im && r.im > 0 ? Math.PI : 0;
  }
  const a = Math.atan2(w - r.im, -r.re) - Math.atan2(-r.im, -r.re);
  return r.re > 0 && a > 0 ? a - TAU : r.re < 0 && a < 0 ? a + TAU : a;
}
export function continuousPhase(
  h: TransferFunction,
  zeros = rootsChecked(h.n),
  poles = rootsChecked(h.d),
) {
  const a = h.n.find((v) => v !== 0),
    b = h.d.find((v) => v !== 0);
  return (f: number) => {
    if (!a || !b) return NaN;
    const w = f * TAU;
    let angle = a * b < 0 ? Math.PI : 0;
    for (const r of zeros) angle += increment(r, w);
    for (const r of poles) angle -= increment(r, w);
    return (angle * 360) / TAU;
  };
}
