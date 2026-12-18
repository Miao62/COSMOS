import {
  abs,
  at,
  bode,
  crossings,
  db,
  dc,
  grid,
  phase,
  plus,
  roots,
  series,
  stability,
  TAU,
  tf,
  times,
  type TransferFunction,
} from "./math";
import { ota, type Params } from "./frequency";
import { thermal, mosThermal, fft } from "./noise";
import { degeneration } from "../amplifier/topologies";
export type FeedbackTopology = "VVF" | "CVF" | "VCF" | "CCF";
export type ForwardAmplifier = TransferFunction;
export type FeedbackNetwork = TransferFunction;
export type LoopGain = TransferFunction;
export type ClosedLoopTransferFunction = TransferFunction;
export type FeedbackLoop = ReturnType<typeof closeLoop>;
export type PortImpedance = { rin: number; rout: number };
export type LoadingModel = ReturnType<typeof loading>;
export const topology = (sense: number, ret: number): FeedbackTopology =>
  sense ? (ret ? "CCF" : "CVF") : ret ? "VCF" : "VVF";
export function ports(
  t: FeedbackTopology,
  D: number,
  rin: number,
  rout: number,
): PortImpedance {
  return {
    rin: t[1] === "V" ? rin * D : rin / D,
    rout: t[0] === "V" ? rout / D : rout * D,
  };
}
export function loading(
  a: number,
  b: number,
  zin: number,
  zout: number,
  g11: number,
  g22: number,
) {
  const Lin = 1 + g22 / zin,
    Lout = 1 + g11 * zout,
    open = a / (Lin * Lout),
    D = 1 + open * b;
  return {
    Lin,
    Lout,
    open,
    D,
    closed: open / D,
    rin: (zin + g22) * D,
    rout: zout / Lout / D,
  };
}
export function closeLoop(A: ForwardAmplifier, B: FeedbackNetwork, k = 1) {
  const T = series(A, B),
    char = plus(T.d, T.n),
    closed = tf(times([k], times(A.n, B.d)), char);
  const poles = roots(char),
    D = 1 + dc(T);
  return {
    A,
    B,
    T,
    D,
    closed,
    char,
    poles,
    status: char.every((x) => !x) ? "奇异环路" : stability(poles),
    error: tf(T.d, char),
  };
}
export function stabilityAPI(q: FeedbackLoop, f = grid(1e-3, 1e15, 1201)) {
  const b = bode(f, (x) => at(q.T, x)),
    gain = crossings(f, b.mag, 0),
    ph: number[] = [];
  const y = b.angle.filter(Number.isFinite);
  if (y.length) {
    const min = Math.min(...y),
      max = Math.max(...y);
    for (let t = 180 + 360 * Math.ceil((min - 180) / 360); t <= max; t += 360)
      ph.push(...crossings(f, b.angle, t));
  }
  const pm = gain.map((x) => {
    const i = f.findIndex((v) => v >= x),
      raw = phase(at(q.T, x));
    return 180 + raw + 360 * Math.round((b.angle[i] - raw) / 360);
  });
  const gm = ph.map((x) => -db(abs(at(q.T, x))));
  return {
    ...q,
    gainCrossovers: gain,
    phaseCrossovers: ph,
    phaseMargins: pm,
    gainMargins: gm,
    openPoles: roots(q.T.d),
  };
}
export function capFeedback(c1: number, c2: number, inverting: boolean) {
  const beta = c1 / (c1 + c2),
    k = inverting ? -c2 / (c1 + c2) : 1;
  return { beta, k, ideal: k / beta, noiseGain: 1 / beta };
}
export function nonlinear(x: number, a: number, b: number, rail: number) {
  let lo = -rail,
    hi = rail;
  for (let i = 0; i < 52; i++) {
    const v = (lo + hi) / 2;
    if (v > rail * Math.tanh((a * (x - b * v)) / rail)) hi = v;
    else lo = v;
  }
  const y = (lo + hi) / 2,
    g = a * (1 - (y / rail) ** 2);
  return { y, gain: g / (1 + b * g) };
}
export function distortion(x: number, a: number, b: number, rail: number) {
  const y = grid(0, TAU, 1025, false)
      .slice(0, -1)
      .map((t) => nonlinear(x * Math.sin(t), a, b, rail).y),
    re = y.slice(),
    im = re.map(() => 0);
  fft(re, im);
  const bins = re.slice(1, 512).map((v, i) => Math.hypot(v, im[i + 1]) / 512);
  return { y, bins, thd: Math.hypot(...bins.slice(1)) / bins[0] };
}
export function stepResponse(h: TransferFunction, x: number[]) {
  // Integrate the controllable canonical form in time units of the fastest pole.
  const n = h.d.length - 1;
  if (n === 1 && h.n.length === 1)
    return x.map((t) => dc(h) * -Math.expm1((-t * h.d[0]) / h.d[1]));
  if (n === 2 && h.n.length <= 2) {
    // Residue form avoids stiffness when poles are several decades apart.
    const [a, b] = roots(h.d),
      final = dc(h),
      initial = (h.n[1] ?? 0) / h.d[2];
    return x.map((t) => {
      if (a.im)
        return (
          final +
          Math.exp(a.re * t) *
            (-final * Math.cos(a.im * t) +
              ((initial + a.re * final) * Math.sin(a.im * t)) / a.im)
        );
      if (Math.abs(a.re - b.re) < 1e-8 * Math.abs(a.re))
        return (
          final + Math.exp(a.re * t) * (-final + (initial + a.re * final) * t)
        );
      const ca = (initial + final * b.re) / (a.re - b.re);
      return (
        final + ca * Math.exp(a.re * t) - (final + ca) * Math.exp(b.re * t)
      );
    });
  }
  const d = h.d[n],
    freq = Math.max(...roots(h.d).map(abs)),
    state = Array(n).fill(0);
  const coeff = state.map((_, i) => (h.d[i] / d) * freq ** (i - n)),
    obs = state.map((_, i) => ((h.n[i] ?? 0) / d) * freq ** (i - n));
  const F = (v: number[]) =>
    v.slice(1).concat(1 - v.reduce((s, k, i) => s + k * coeff[i], 0));
  const advance = (v: number[], du: number) =>
    state.map((k, i) => k + du * v[i]);
  return x.map((t, i) => {
    const delta = i ? (t - x[i - 1]) * freq : 0,
      nStep = Math.max(1, Math.ceil(delta / 0.25));
    if (nStep > 1000) return NaN;
    for (let m = 0; m < nStep; m++) {
      const dt = delta / nStep,
        a = F(state),
        b = F(advance(a, dt / 2)),
        c = F(advance(b, dt / 2)),
        d = F(advance(c, dt));
      for (let j = 0; j < n; j++)
        state[j] += (dt * (a[j] + 2 * b[j] + 2 * c[j] + d[j])) / 6;
    }
    return state.reduce((y, z, j) => y + obs[j] * z, 0);
  });
}
export function feedback(id: string, p: Params) {
  const { a, b, rin, rout, g11, g22, gm, gmb, ro, rs, temp, gamma } = p;
  const type =
    id === "topology"
      ? topology(p.sense, p.ret)
      : id === "degen"
        ? "CVF"
        : id === "breaking" && p.injection
          ? "CCF"
          : "VVF";
  const load = loading(a, b, rin, rout, g11, g22),
    cap = capFeedback(p.c1, p.c2, !!p.inv),
    deg = degeneration(gm, gmb, ro, rs);
  let gain = id === "loading" ? load.open : a,
    beta = id === "virtual" && !p.virtual ? 1 : b,
    k = 1;
  if (id === "degen") {
    gain = gm;
    beta = rs * (1 + (gmb + 1 / ro) / gm);
  }
  if (id === "capacitive") {
    beta = cap.beta;
    k = cap.k;
  }
  if (id === "loop" && p.sign) beta = -beta;
  if (id === "virtual" && p.virtual === 2) k = -(1 - beta);
  const A =
    id === "capacitive"
      ? ota(p).exact
      : tf(
          gain,
          p.multi
            ? times([1, 1 / (TAU * p.fp)], [1, 1 / (TAU * p.fp2)])
            : [1, 1 / (TAU * p.fp)],
        );
  const B = tf(beta, p.dynamic ? [1, 1 / (TAU * p.fb)] : [1]),
    q = closeLoop(A, B, k),
    a0 = dc(A),
    cl = dc(q.closed);
  const port =
    id === "loading"
      ? load
      : ports(
          type,
          q.D,
          rin,
          id === "degen" ? ro : id === "capacitive" ? ota(p).R : rout,
        );
  const noise = mosThermal(temp, gamma, gm),
    network = thermal(temp, p.rf * Math.max(0, 1 - beta) * beta);
  return { ...q, type, beta, k, a0, cl, load, cap, deg, port, noise, network };
}
export type Matrix = [number, number, number, number];
export const pairs = {
  Z: ["I₁", "I₂", "V₁", "V₂"],
  Y: ["V₁", "V₂", "I₁", "I₂"],
  H: ["I₁", "V₂", "V₁", "I₂"],
  G: ["V₁", "I₂", "I₁", "V₂"],
};
export type TwoPortNetwork = { type: keyof typeof pairs; m: Matrix };
export function convert(
  port: TwoPortNetwork,
  t: TwoPortNetwork["type"],
): Matrix | null {
  const [i, j, u, v] = pairs[port.type],
    m = port.m,
    rows: Record<string, number[]> = {
      [i]: [1, 0],
      [j]: [0, 1],
      [u]: m.slice(0, 2),
      [v]: m.slice(2),
    };
  const [[a, b], [c, d], [e, f], [g, h]] = pairs[t].map((x) => rows[x]),
    det = a * d - b * c;
  if (
    !Number.isFinite(det) ||
    Math.abs(det) <= 1e-13 * (Math.abs(a * d) + Math.abs(b * c))
  )
    return null;
  return [
    (e * d - f * c) / det,
    (a * f - b * e) / det,
    (g * d - h * c) / det,
    (a * h - b * g) / det,
  ];
}
