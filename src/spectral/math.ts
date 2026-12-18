export type Complex = { re: number; im: number };
export const TAU = 2 * Math.PI,
  c = (re = 0, im = 0): Complex => ({ re, im }),
  jw = (f: number) => c(0, TAU * f);
export const add = (a: Complex, b: Complex) => c(a.re + b.re, a.im + b.im),
  sub = (a: Complex, b: Complex) => c(a.re - b.re, a.im - b.im),
  mul = (a: Complex, b: Complex) =>
    c(a.re * b.re - a.im * b.im, a.re * b.im + a.im * b.re),
  scale = (a: Complex, b: number) => c(a.re * b, a.im * b),
  abs = (z: Complex) => Math.hypot(z.re, z.im),
  phase = (z: Complex) => (Math.atan2(z.im, z.re) * 360) / TAU;
export function div(a: Complex, b: Complex) {
  let t = abs(b);
  if (!t) return c(NaN, NaN);
  let u = b.re / t,
    v = b.im / t;
  return c((a.re * u + a.im * v) / t, (a.im * u - a.re * v) / t);
}
export const par = (a: number, b: number) => 1 / (1 / a + 1 / b),
  db = (x: number) => 20 * Math.log10(Math.abs(x)),
  powerDb = (x: number) => 10 * Math.log10(x);
export type Poly = number[];
export interface TransferFunction {
  n: Poly;
  d: Poly;
}
export interface Pole extends Complex {
  node?: string;
}
export interface Zero extends Pole {}
export type CircuitNode = { name: string; capacitance: number };
export type FrequencySweep = { lo: number; hi: number; count: number };
export interface BodeResponse {
  f: number[];
  mag: number[];
  angle: number[];
}
function trim(p: Poly) {
  let k = p.length;
  while (k > 1 && p[k - 1] === 0) k--;
  return p.slice(0, k);
}
export const plus = (a: Poly, b: Poly) =>
  trim(
    Array.from(
      { length: Math.max(a.length, b.length) },
      (_, i) => (a[i] ?? 0) + (b[i] ?? 0),
    ),
  );
export function times(a: Poly, b: Poly) {
  let r = Array(a.length + b.length - 1).fill(0);
  a.forEach((x, i) => b.forEach((y, j) => (r[i + j] += x * y)));
  return trim(r);
}
export function tf(n: number | Poly, d: Poly = [1]): TransferFunction {
  return { n: trim(typeof n === "number" ? [n] : n), d: trim(d) };
}
export const series = (a: TransferFunction, b: TransferFunction) =>
  tf(times(a.n, b.n), times(a.d, b.d));
export const horner = (p: Poly, s: Complex) =>
  p.reduceRight((v, k) => add(c(k), mul(v, s)), c());
export const at = (h: TransferFunction, f: number) =>
  div(horner(h.n, jw(f)), horner(h.d, jw(f)));
export function dc(h: TransferFunction) {
  let i = 0;
  while (i < h.d.length - 1 && !h.d[i] && !h.n[i]) i++;
  return (h.n[i] ?? 0) / h.d[i];
}
export const grid = (lo: number, hi: number, count = 321, log = true) =>
  Array.from({ length: count }, (_, i) =>
    log
      ? lo * (hi / lo) ** (i / (count - 1))
      : lo + ((hi - lo) * i) / (count - 1),
  );
export function unwrap(xs: number[]) {
  let last = NaN;
  return xs.map((x) => {
    if (Number.isFinite(last)) x += 360 * Math.round((last - x) / 360);
    last = x;
    return x;
  });
}
export function bode(f: number[], fn: (f: number) => Complex): BodeResponse {
  const zs = f.map(fn);
  return {
    f,
    mag: zs.map((x) => db(abs(x))),
    angle: unwrap(zs.map((z) => (abs(z) ? phase(z) : NaN))),
  };
}
export function crossings(xs: number[], ys: number[], target: number) {
  const out: number[] = [];
  if (!Number.isFinite(target) || ys.every((y) => y === target)) return out;
  for (let i = 0; i < xs.length; i++) {
    let a = ys[i] - target,
      b = ys[i + 1] - target;
    if (a === 0 && ys[i - 1] !== target) out.push(xs[i]);
    if (a * b < 0 && Number.isFinite(a - b))
      out.push(xs[i] * (xs[i + 1] / xs[i]) ** (a / (a - b)));
  }
  return out;
}
export function metrics(b: BodeResponse, gain: number) {
  const unity = crossings(b.f, b.mag, 0),
    bw = crossings(b.f, b.mag, db(gain) - db(Math.SQRT2))[0];
  return { unity, bw, gbw: bw * Math.abs(gain) };
}
// Real polynomials in ascending powers. Scale the variable before simultaneous root refinement.
export function roots(input: Poly): Complex[] {
  const p = trim(input),
    n = p.length - 1;
  if (!n) return [];
  if (!p[0]) return [c(), ...roots(p.slice(1))];
  if (n === 1) return [c(-p[0] / p[1])];
  if (n === 2) {
    const [d, b, a] = p,
      delta = b * b - 4 * a * d;
    if (delta < 0)
      return [
        c(-b / (2 * a), Math.sqrt(-delta) / (2 * a)),
        c(-b / (2 * a), -Math.sqrt(-delta) / (2 * a)),
      ];
    const q = -0.5 * (b + (b < 0 ? -1 : 1) * Math.sqrt(delta));
    return [c(q / a), c(d / q)];
  }
  const u = Math.abs(p[0] / p[n]) ** (1 / n),
    a = p.map((v, i) => (v * u ** i) / (p[n] * u ** n)),
    r = 1 + Math.max(...a.slice(0, n).map(Math.abs));
  let z = Array.from({ length: n }, (_, i) => {
    const t = (TAU * (i + 0.24)) / n;
    return c(r * Math.cos(t), r * Math.sin(t));
  });
  for (let k = 0; k < 180; k++) {
    let done = true;
    z = z.map((x, i) => {
      const den = z.reduce(
        (v, y, j) => (i === j ? v : mul(v, sub(x, y))),
        c(1),
      );
      if (!abs(den)) return x;
      const dx = div(horner(a, x), den);
      if (abs(dx) > 1e-12 * abs(x)) done = false;
      return sub(x, dx);
    });
    if (done) break;
  }
  return z
    .map((x) => scale(c(x.re, Math.abs(x.im) < 1e-9 * abs(x) ? 0 : x.im), u))
    .sort((x, y) => abs(x) - abs(y));
}
export function factor(h: TransferFunction) {
  return { zeros: roots(h.n), poles: roots(h.d), k: h.n.at(-1)! / h.d.at(-1)! };
}
export function reconstruct({ zeros, poles, k }: ReturnType<typeof factor>) {
  function poly(rs: Complex[]) {
    return rs.reduce(
      (p, x) =>
        x.im < 0
          ? p
          : times(p, x.im > 0 ? [abs(x) ** 2, -2 * x.re, 1] : [-x.re, 1]),
      [1],
    );
  }
  return tf(times([k], poly(zeros)), poly(poles));
}
export const stability = (rs: Complex[]) =>
  rs.some((r) => r.re > 0)
    ? "RHP · 不稳定"
    : rs.some((r) => r.re === 0)
      ? "虚轴极点"
      : "LHP · 稳定";
export function eng(v: number, u = "", digits = 4) {
  if (!Number.isFinite(v))
    return Math.abs(v) === Infinity ? (v < 0 ? "−∞" : "∞") : "—";
  if (!v) return "0" + (u ? " " + u : "");
  const i =
    u &&
    ![
      "dB",
      "dBc",
      "dBΩ",
      "V²/Hz",
      "A²/Hz",
      "次",
      "°",
      "%",
      "K",
      "dB/dec",
      "倍",
      "V/V",
      "A/A",
    ].includes(u)
      ? Math.max(-6, Math.min(4, Math.floor(Math.log10(Math.abs(v)) / 3)))
      : 0;
  const n = Number((v / 1000 ** i).toPrecision(digits));
  return (
    n +
    (u
      ? " " + ["a", "f", "p", "n", "µ", "m", "", "k", "M", "G", "T"][6 + i] + u
      : "")
  );
}
