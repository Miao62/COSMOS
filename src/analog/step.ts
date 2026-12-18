import {
  TAU,
  abs,
  dc,
  div,
  grid,
  horner,
  mul,
  type Complex,
  type TransferFunction,
} from "../spectral/math";
import { classify, derivative, rootsChecked } from "./polynomial";
type Matrix = number[][];
const mat = (n: number, f: (i: number, j: number) => number): Matrix =>
  Array.from({ length: n }, (_, i) =>
    Array.from({ length: n }, (_, j) => f(i, j)),
  );
function product(a: Matrix, b: Matrix) {
  const n = a.length,
    ab = mat(n, () => 0);
  for (let i = 0; i < n; i++)
    for (let k = 0; k < n; k++)
      if (a[i][k]) for (let j = 0; j < n; j++) ab[i][j] += a[i][k] * b[k][j];
  return ab;
}
// Exponential of an augmented state matrix. Used for coincident poles,
// integrators and ill-conditioned residue pairs. Never perturb a pole to
// make partial fractions appear well defined.
function expm(a: Matrix, t: number) {
  const n = a.length,
    norm = Math.max(
      ...a.map((row) => row.reduce((s, x) => s + Math.abs(x), 0)),
    );
  const stages = Math.max(0, Math.ceil(Math.log2(norm * t * 4)));
  const d = t / 2 ** stages;
  const m = mat(n, (i, j) => a[i][j] * d);
  let term = mat(n, (i, j) => +(i === j)),
    v = term.map((row) => row.slice());
  for (let k = 1; k <= 15; k++) {
    term = product(term, m);
    for (let i = 0; i < n; i++)
      for (let j = 0; j < n; j++) {
        term[i][j] /= k;
        v[i][j] += term[i][j];
      }
  }
  for (let k = 0; k < stages; k++) v = product(v, v);
  return v;
}
function stateSampler(h: TransferFunction, rs: Complex[]) {
  const n = h.d.length - 1,
    d = h.d[n],
    w = Math.max(...rs.map(abs)) || 1;
  const direct = (h.n[n] ?? 0) / d;
  const a = mat(n + 1, (i, j) =>
    i === n
      ? 0
      : i < n - 1
        ? +(j === i + 1)
        : j === n
          ? 1
          : -(h.d[j] / d) * w ** (j - n),
  );
  const output = Array.from(
    { length: n },
    (_, i) => (((h.n[i] ?? 0) - h.d[i] * direct) / d) * w ** (i - n),
  );
  return (t: number) => {
    const m = expm(a, w * t);
    return direct + output.reduce((y, k, i) => y + k * m[i][n], 0);
  };
}
export function unitStep(h: TransferFunction, rs = rootsChecked(h.d)) {
  const d = dc(h),
    slope = derivative(h.d);
  const simple = rs.every(
    (z, i) =>
      abs(z) > 0 &&
      rs.every(
        (w, j) =>
          i === j || Math.hypot(w.re - z.re, w.im - z.im) > 2e-4 * abs(z),
      ),
  );
  const terms = simple
    ? rs.map((z) => ({ z, r: div(horner(h.n, z), mul(z, horner(slope, z))) }))
    : [];
  const separate =
    simple &&
    terms.every(
      ({ r }) =>
        Number.isFinite(abs(r)) && abs(r) <= 1e7 * Math.max(1, Math.abs(d)),
    );
  const direct = h.n.length === h.d.length ? h.n.at(-1)! / h.d.at(-1)! : 0;
  const sample = separate
    ? (t: number) => {
        if (t === 0) return direct;
        let v = d;
        for (const { z, r } of terms)
          v +=
            Math.exp(z.re * t) *
            (r.re * Math.cos(z.im * t) - r.im * Math.sin(z.im * t));
        return v;
      }
    : stateSampler(h, rs);
  return { sample, terms: separate ? terms : [], separate };
}
// For a stable sum of exponentials, the absolute-residue envelope decreases
// monotonically. Work backward from its first in-band time. On [u,v] the
// difference between the true waveform and its linear interpolant is bounded
// by max|y''| (v-u)² / 8. This excludes entire in-band intervals, including
// very lightly damped high-Q responses, without stepping through every cycle.
type PoleTerm = { z: Complex; r: Complex };
function confirmedSettling(
  terms: PoleTerm[],
  end: number,
  band: number,
  dcGain: number,
) {
  if (terms.length === 0) return 0;
  const modes = terms.map(({ z, r }) => ({
    rate: z.re,
    w: z.im,
    u: r.re / dcGain,
    v: r.im / dcGain,
    weight: abs(r) / Math.abs(dcGain),
    square: z.re * z.re + z.im * z.im,
  }));
  const bound = (t: number, second = false) =>
    modes.reduce(
      (s, m) => s + m.weight * Math.exp(m.rate * t) * (second ? m.square : 1),
      0,
    );
  const err = (t: number) =>
    Math.abs(
      modes.reduce(
        (s, m) =>
          s +
          Math.exp(m.rate * t) *
            (m.u * Math.cos(m.w * t) - m.v * Math.sin(m.w * t)),
        0,
      ),
    );
  if (!(bound(end) <= band)) return NaN;
  if (bound(0) <= band) return 0;
  let left = 0,
    right = end;
  for (let i = 0; i < 70; i++) {
    const m = (left + right) / 2;
    if (bound(m) > band) left = m;
    else right = m;
  }
  const eps = 64 * Number.EPSILON;
  let budget = 5000;
  function latest(
    a: number,
    b: number,
    x: number,
    y: number,
    level: number,
  ): number {
    if (--budget < 0) return NaN;
    if (y > band + eps) return b;
    if (Math.max(x, y) + 0.125 * bound(a, true) * (b - a) ** 2 <= band + eps)
      return -1;
    const mid = (a + b) / 2;
    if (mid === a || mid === b || level > 82) return x > band + eps ? a : -1;
    const center = err(mid),
      later = latest(mid, b, center, y, level + 1);
    if (later !== -1) return later;
    return latest(a, mid, x, center, level + 1);
  }
  const t = latest(0, right, err(0), err(right), 0);
  return t === -1 ? 0 : t;
}
export type StepOptions = {
  span?: number;
  count?: number;
  amplitude?: number;
  band?: number;
};
export function stepAnalysis(
  h: TransferFunction,
  { span, count = 481, amplitude = 1, band = 0.01 }: StepOptions = {},
) {
  const poles = rootsChecked(h.d),
    state = classify(h.d, poles),
    stable = state === "stable";
  const zero = {
    final: NaN,
    overshoot: NaN,
    rise: NaN,
    settling: NaN,
    peak: NaN,
  };
  const n = Math.min(8001, Math.max(3, Math.round(count)));
  const invalid =
    state === "invalid" ||
    h.n.length > h.d.length ||
    !h.n.every(Number.isFinite) ||
    !(band > 0 && band < 1);
  if (invalid)
    return {
      t: grid(0, span || 1, n, false),
      y: Array<number>(n).fill(NaN),
      stable: false,
      ...zero,
    };
  const { sample, terms, separate } = unitStep(h, poles);
  const target = amplitude * dc(h);
  const f = (t: number) => amplitude * sample(t);
  const growth = Math.max(...poles.map((z) => z.re)),
    osc = Math.max(0, ...poles.map((z) => Math.abs(z.im)));
  const speed = Math.max(0, ...poles.map(abs)) || 1;
  const period = osc ? TAU / osc : Infinity;
  const decay = stable && poles.length ? -1 / growth : 0;
  const timeScale =
    stable && poles.length
      ? decay *
        (Math.max(9, -Math.log(band) + 3) + (separate ? 0 : 3 * poles.length))
      : state === "unstable"
        ? Math.min(5 / growth, 8 * period)
        : Number.isFinite(period)
          ? 6 * period
          : 10 / speed;
  const last =
    span && Number.isFinite(span) && span > 0 ? span : timeScale || 1;
  // Keep the main sweep linear, adding fast-time samples for separated poles.
  const multi = last * speed > 60;
  const fast = multi ? Math.min(Math.floor(n / 5), 90) : 0;
  const front =
    fast > 0
      ? grid(
          1 / (speed * 200),
          (last / (n - fast - 1)) * 0.99,
          Math.max(2, fast),
        )
      : [];
  const t = grid(0, last, n - front.length, false);
  t.splice(1, 0, ...front);
  const y = t.map(f);
  if (!stable || !Number.isFinite(target) || y.some((v) => !Number.isFinite(v)))
    return { t, y, stable, ...zero };
  if (!target) return { t, y, stable, ...zero, final: 0 };
  const norm = (s: number) => f(s) / target;
  function refine(l: number, r: number, fn: (t: number) => boolean) {
    for (let k = 0; k < 49; k++) {
      const m = (l + r) / 2;
      if (fn(m)) r = m;
      else l = m;
    }
    return (l + r) / 2;
  }
  // The coarse drawing grid need not resolve a narrow first crest.
  const extra = osc > 0 && last / period > n / 18;
  const measure = extra
    ? [...t, ...grid(0, Math.min(last, period * 3), 193, false)].sort(
        (a, b) => a - b,
      )
    : t;
  const unit = extra ? measure.map(norm) : y.map((v) => v / target);
  const hit = (value: number) => {
    const i = unit.findIndex((v) => v >= value);
    return i < 0
      ? NaN
      : i === 0
        ? 0
        : refine(measure[i - 1], measure[i], (z) => norm(z) >= value);
  };
  const rise = hit(0.9) - hit(0.1);
  let max = -Infinity,
    imax = 0,
    exit = -1;
  for (let i = 0; i < unit.length; i++) {
    if (unit[i] > max) {
      max = unit[i];
      imax = i;
    }
    if (Math.abs(unit[i] - 1) > band) exit = i;
  }
  if (imax > 0 && imax < measure.length - 1) {
    let a = measure[imax - 1],
      b = measure[imax + 1];
    for (let k = 0; k < 28; k++) {
      const p = (2 * a + b) / 3,
        q = (a + 2 * b) / 3;
      if (norm(p) > norm(q)) b = q;
      else a = p;
    }
    max = Math.max(max, norm((a + b) / 2));
  }
  let settling = NaN;
  if (separate) settling = confirmedSettling(terms, last, band, dc(h));
  else if (exit < measure.length - 1 && last >= timeScale * 0.7) {
    settling =
      exit < 0
        ? 0
        : refine(
            measure[exit],
            measure[exit + 1],
            (z) => Math.abs(norm(z) - 1) <= band,
          );
  }
  return {
    t,
    y,
    stable,
    final: target,
    overshoot: 100 * Math.max(0, max - 1),
    rise,
    settling,
    peak: target * max,
  };
}
