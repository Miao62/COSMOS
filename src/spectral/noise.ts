import { abs, at, c, mul, scale, sub, TAU, type Complex } from "./math";
import { rc, type Params } from "./frequency";
import {
  solveNetworkWithSources,
  type DiffNetlist,
} from "../differential/mna2x2";
export const kB = 1.380649e-23;
export type NoiseTransferFunction = (f: number) => Complex;
interface Source {
  device: string;
  from: string;
  to: string;
  psd: (f: number) => number;
  h: NoiseTransferFunction;
  kind: "thermal" | "flicker" | "white";
}
export type VoltageNoiseSource = Source & { unit: "V²/Hz" };
export type CurrentNoiseSource = Source & { unit: "A²/Hz" };
export type NoiseSource = VoltageNoiseSource | CurrentNoiseSource;
export type ThermalNoise = NoiseSource & { kind: "thermal" };
export type FlickerNoise = NoiseSource & { kind: "flicker" };
export type CorrelatedNoiseSource = { a: number; b: number; rho: Complex };
export type NoiseSpectrum = { f: number[]; psd: number[] };
export type NoiseContribution = {
  source: NoiseSource;
  variance: number;
  share: number;
};
export type IntegratedNoise = {
  rms: number;
  contributions: NoiseContribution[];
  cross: number;
};
export const thermal = (T: number, r: number) => 4 * kB * T * r;
export const mosThermal = (T: number, gamma: number, gm: number) =>
  thermal(T, gamma / gm);
export const flicker = (
  K: number,
  cox: number,
  w: number,
  l: number,
  f: number,
) => K / (cox * w * l * f);
export const ktc = (T: number, C: number) => Math.sqrt((kB * T) / C);
export const rcVariance = (
  T: number,
  r: number,
  C: number,
  lo = 0,
  hi = Infinity,
) =>
  ((2 * kB * T) / (Math.PI * C)) *
  (Math.atan(TAU * hi * r * C) - Math.atan(TAU * lo * r * C));
export const enbw = (fc: number) => Math.PI * 0.5 * fc;
export const oneSided = (s: number, edge = false) => s * (edge ? 1 : 2),
  twoSided = (s: number, edge = false) => s / (edge ? 1 : 2);
export function correlated(a: number, b: number, rho: number) {
  return (a - b) ** 2 + 2 * a * b * (1 + rho);
}
export function spectrum(
  src: NoiseSource[],
  f: number,
  links: CorrelatedNoiseSource[] = [],
) {
  const hs = src.map((s) => s.h(f)),
    q = src.map((s) => s.psd(f)),
    parts = q.map((s, i) => s * abs(hs[i]) ** 2);
  let cross = 0;
  for (const { a, b, rho } of links) {
    const z = mul(hs[a], rho);
    cross += 2 * Math.sqrt(q[a] * q[b]) * (z.re * hs[b].re + z.im * hs[b].im);
  }
  return {
    parts,
    cross,
    total: Math.max(0, parts.reduce((a, b) => a + b, 0) + cross),
  };
}
// Piecewise power-law quadrature on log frequency. Trapezoid on intervals containing a zero.
export function integrate(x: number[], y: number[]) {
  let sum = 0;
  for (let i = 1; i < x.length; i++) {
    const a = x[i - 1],
      b = x[i],
      u = y[i - 1],
      v = y[i];
    if (a > 0 && u > 0 && v > 0) {
      const t = Math.log(b / a),
        d = t + Math.log(v / u);
      sum += a * u * t * (Math.abs(d) < 1e-10 ? 1 : Math.expm1(d) / d);
    } else sum += ((b - a) * (u + v)) / 2;
  }
  return sum;
}
export function budget(
  src: NoiseSource[],
  f: number[],
  rows: ReturnType<typeof spectrum>[],
): IntegratedNoise {
  const v = integrate(
    f,
    rows.map((r) => r.total),
  );
  const contributions = src.map((source, i) => {
    const variance = integrate(
      f,
      rows.map((r) => r.parts[i]),
    );
    return { source, variance, share: v ? variance / v : 0 };
  });
  return {
    rms: Math.sqrt(v),
    cross: integrate(
      f,
      rows.map((r) => r.cross),
    ),
    contributions,
  };
}
// Common-gate input equivalent. With input current defined into the stage,
// i_eq = Yin e_eq - i_short. The channel terms cancel; RD drives both sources.
export function gateEquivalent(p: Params, f: number) {
  const t = thermal(p.temp, 1),
    G = p.gm + p.gmb + (p.full ? 1 / p.ro : 0),
    i = t / p.rd;
  const ch =
    t * p.gamma * p.gm +
    (p.full ? flicker(p.K, p.cox, p.w, p.l, f) * p.gm ** 2 : 0);
  const v = (ch + i) / G ** 2,
    cross = i / G,
    z = at(rc(p.zs, p.cs), f);
  const total = v + i * p.zs ** 2 * abs(z) ** 2 + 2 * cross * p.zs * z.re;
  return { i, v, cross, rho: cross / Math.sqrt(i * v), total };
}
export function sources(id: string, p: Params) {
  const {
      gm: g,
      gm2: b,
      rd: r,
      ro,
      ro2,
      gmb,
      cl,
      temp: T,
      gamma: y,
      ratio: N,
      w,
      l,
      cox,
      K,
      rb,
      cb,
      mis,
    } = p,
    t = thermal(T, 1);
  const src: NoiseSource[] = [],
    links: CorrelatedNoiseSource[] = [];
  const put = (
    device: string,
    from: string,
    to: string,
    s: number,
    h: NoiseTransferFunction,
    voltage = false,
    pink = false,
  ) =>
    src.push({
      device,
      from,
      to,
      psd: (f) => (pink ? s / f : s),
      h,
      unit: voltage ? "V²/Hz" : "A²/Hz",
      kind: pink ? "flicker" : "thermal",
    });
  const fl = flicker(K, cox, w, l, 1),
    unity = () => c(1);
  let gain: NoiseTransferFunction = unity,
    unit = "V",
    corner = fl / ((t * y) / g);
  const low = (f: number) => at(rc(r, cl), f);
  if (id === "resistor" || id === "ktc" || id === "enbw" || id === "psd") {
    const h = id === "resistor" ? unity : low;
    gain = h;
    put(
      p.norton && id === "resistor" ? "iR · R" : "vR · R",
      "R",
      "Y",
      p.norton && id === "resistor" ? t / r : t * r,
      p.norton && id === "resistor" ? () => c(r) : h,
      !(p.norton && id === "resistor"),
    );
    if (id === "psd" && p.pink)
      put("1/f", "IN", "Y", t * r * p.corner, h, true, true);
  } else if (id === "mirrorNoise") {
    unit = "A";
    const z = (f: number) => at(rc(rb + 1 / g, cb), f);
    gain = (f) => scale(z(f), N);
    put("M₁ · 参考", "F", "0", t * y * g, gain);
    put("M₂ · 输出", "Y", "0", t * y * g * N, unity);
    if (rb) put("RB · 偏置", "F", "G", t * rb, (f) => scale(z(f), N * g), true);
  } else if (id === "refer") {
    gain = (f) => scale(low(f), -g * r);
    put("eₙ · 电压", "IN", "G", (t * y) / g, gain, true);
    put("iₙ · 电流", "0", "IN", p.inoise ** 2, (f) =>
      mul(gain(f), at({ n: [p.zs], d: [1, p.zs * p.cs] }, f)),
    );
    links.push({ a: 0, b: 1, rho: c(p.rho) });
  } else if (id === "mos" || id === "flicker") {
    put("M₁ · 热", "G", "0", (t * y) / g, unity, true);
    if (id !== "mos" || p.flickerOn !== 0)
      put("M₁ · 1/f", "G", "0", fl, unity, true, true);
  } else {
    // Explicit short-circuit noise injections in the selected low-frequency equivalent network.
    const net: DiffNetlist = { branches: [], mos: [] };
    const sh = (a: string, G: number, C = 0) =>
      net.branches.push({ a, b: "0", g: G, c: C });
    const mos = (
      d: string,
      gate: string,
      s: string,
      gm: number,
      body = 0,
      R = Infinity,
    ) => net.mos.push({ d, g: gate, s, b: "0", gm, gmb: body, gds: 1 / R });
    const diff = id === "pairNoise",
      mode = diff ? -1 : id === "single" ? p.amp : 0,
      exact = p.full && id !== "trade",
      R1 = exact ? ro : Infinity,
      R2 = exact ? ro2 : Infinity;
    const cache = new Map<string, Complex>();
    function solve(f: number, a = "", b = "0") {
      const key = [f, a, b].join("/");
      let z = cache.get(key);
      if (z) return z;
      const v: Record<string, Complex> = { in: c(a ? 0 : diff ? 0.5 : 1) };
      if (diff) v.inv = c(a ? 0 : -0.5);
      const inj: Record<string, Complex> = {};
      if (a && a !== "0" && a !== "in") inj[a] = c(1);
      if (a && b !== "0" && b !== "in") inj[b] = c(-1);
      const sol = solveNetworkWithSources(net, v, inj, TAU * f);
      z = !sol ? c(NaN) : diff ? sub(sol.Y, sol.Z) : sol.Y;
      cache.set(key, z);
      return z;
    }
    gain = (f) => solve(f);
    const current = (
      name: string,
      a: string,
      b: string,
      psd: number,
      pink = false,
    ) => put(name, a, b, psd, (f) => solve(f, a, b), false, pink);
    sh("Y", 0, cl);
    if (diff) {
      const skew = Math.max(-0.9, Math.min(0.9, p.vid / (2 * p.ov)));
      sh("P", 1 / p.rss, p.cp);
      for (const [j, o, m] of [
        [1, "Y", 1 + skew],
        [2, "Z", 1 - skew],
      ] as const) {
        const R = j === 1 ? r : r * (1 + mis);
        mos(o, j === 1 ? "in" : "inv", "P", g * m, 0, R1);
        sh(o, 1 / R, j === 1 ? 0 : cl);
        current("M" + j + " · 热", o, "P", t * y * g * m);
        current("M" + j + " · 1/f", o, "P", fl * (g * m) ** 2, true);
        current("RD" + j, o, "0", t / R);
      }
      put(
        "M₃ · 尾源",
        "P",
        "0",
        t * y * p.tail,
        !mis && !skew ? () => c() : (f) => solve(f, "P", "0"),
      );
    } else {
      const cas = mode === 5,
        sf = mode === 3,
        cg = mode === 4;
      const drain = cas ? "X" : sf ? "0" : "Y",
        source = sf ? "Y" : cg ? "in" : "0";
      mos(drain, cg ? "0" : "in", source, g, cg ? gmb : 0, cas ? ro : R1);
      current("M₁ · 热", drain, source, t * y * g);
      if (!mode || exact) current("M₁ · 1/f", drain, source, fl * g * g, true);
      if (mode === 0 || cg || cas) {
        sh("Y", 1 / r);
        current("RD", "Y", "0", t / r);
      }
      if (cas) {
        mos("Y", "0", "X", b, gmb, ro2);
        sh("X", 0, exact ? p.gs : 0);
        current("M₂ · 共栅", "Y", "X", t * y * b);
      } else if (mode > 0 && !cg) {
        mos("Y", mode === 2 ? "in" : "0", "0", b, 0, R2);
        current("M₂ · 热", "Y", "0", t * y * b);
      }
    }
  }
  return { src, gain, unit, links, corner };
}
// In-place radix-2 FFT with inverse scaling, real-valued synthesis and rectangular periodogram.
export function fft(re: number[], im: number[], inverse = false) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      [re[i], re[j]] = [re[j], re[i]];
      [im[i], im[j]] = [im[j], im[i]];
    }
  }
  for (let len = 2; len <= n; len *= 2)
    for (let j = 0; j < len / 2; j++) {
      const q = ((inverse ? 1 : -1) * TAU * j) / len,
        x = Math.cos(q),
        y = Math.sin(q);
      for (let a = j; a < n; a += len) {
        const b = a + len / 2,
          u = x * re[b] - y * im[b],
          v = y * re[b] + x * im[b];
        re[b] = re[a] - u;
        im[b] = im[a] - v;
        re[a] += u;
        im[a] += v;
      }
    }
  if (inverse)
    for (let i = 0; i < n; i++) {
      re[i] /= n;
      im[i] /= n;
    }
}
export const mean = (a: number[]) => a.reduce((v, x) => v + x, 0) / a.length,
  rms = (a: number[]) => Math.sqrt(mean(a.map((x) => x * x)));
export function statistics(
  seed: number,
  rho: number,
  sigma: number,
  fs: number,
  pink = false,
  n = 4096,
) {
  let s = seed >>> 0;
  const random = () =>
    ((s = (Math.imul(1664525, s) + 1013904223) >>> 0) + 0.5) / 4294967296;
  function generate() {
    const x = Array.from(
      { length: n },
      () =>
        sigma * Math.sqrt(-2 * Math.log(random())) * Math.cos(TAU * random()),
    );
    if (pink) {
      const y = Array(n).fill(0);
      fft(x, y);
      x[0] = y[0] = 0;
      for (let i = 1; i < n; i++) {
        const t = Math.sqrt(Math.min(i, n - i));
        x[i] /= t;
        y[i] /= t;
      }
      fft(x, y, true);
      const m = sigma / rms(x);
      return x.map((a) => a * m);
    }
    return x;
  }
  const a = generate(),
    b = generate().map((v, i) => rho * a[i] + Math.sqrt(1 - rho * rho) * v),
    sum = a.map((v, i) => v + b[i]),
    re = sum.slice(),
    im = Array(n).fill(0);
  fft(re, im);
  const f = re.slice(1, n / 2 + 1).map((_, i) => ((i + 1) * fs) / n),
    psd = f.map((_, i) =>
      oneSided((re[i + 1] ** 2 + im[i + 1] ** 2) / (fs * n), i === n / 2 - 1),
    );
  const bins = Array(41).fill(0);
  for (const v of sum)
    bins[Math.max(0, Math.min(40, Math.round(20 + (v * 3) / sigma)))]++;
  const mu = mean(sum),
    r = rms(sum);
  return {
    a,
    b,
    sum,
    f,
    psd,
    bins,
    mean: mu,
    rms: r,
    variance: r * r - mu * mu,
    theory: Math.sqrt(correlated(sigma, sigma, rho)),
  };
}
