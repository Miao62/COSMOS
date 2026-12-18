import type { Params } from "../../studio/types";
import { bandPoint } from "./bandgap";
import { thermalSlope, t0, tMin, tMax, zeroC } from "./defaults";

export const temperatures = Array.from(
  { length: 166 },
  (_, i) => i - 40 + zeroC,
);
const clean = (v: number, tol = 1e-13) => (Math.abs(v) < tol ? 0 : v);
export const idealWeight = (p: Params) =>
  p.bgRatio * p.bgN > 1
    ? -p.bgA / (thermalSlope * Math.log(p.bgRatio * p.bgN))
    : NaN;

export function slope(p: Params, temp = t0) {
  const e = 0.01;
  return clean(
    (bandPoint({ ...p, temp: temp + e }).vo -
      bandPoint({ ...p, temp: temp - e }).vo) /
      (2 * e),
    1e-12,
  );
}
export function sweep(p: Params) {
  // The equal-TC ideal amplifier model has a quadratic V(T). Insert its
  // exact vertex so that even a shallow bow is measured between samples.
  const extra: number[] = [];
  if (!p.bgDTc && !p.bgFinite && p.bgB && p.bgN * p.bgRatio > 1) {
    const a =
      p.bgA +
      (1 + p.bgRatioErr) *
        (p.bgLow ? 1 : 1 + p.bgMirrorErr) *
        p.bgM *
        thermalSlope *
        Math.log(p.bgRatio * p.bgN);
    const vertex = t0 - a / (2 * p.bgB);
    if (vertex >= tMin && vertex <= tMax) extra.push(vertex);
  }
  const t = Array.from(
    new Set([
      ...temperatures,
      t0,
      ...extra,
      ...(p.temp >= tMin && p.temp <= tMax ? [p.temp] : []),
    ]),
  )
    .sort((a, b) => a - b)
    .filter((v, j, xs) => !j || v - xs[j - 1] > 1e-8);
  const points = t.map((temp) => bandPoint({ ...p, temp }));
  const valid = points.every((o) => o.valid);
  const nom = bandPoint({ ...p, temp: t0 }),
    vo = nom.valid ? nom.vo : NaN;
  const diff = points.map((z) => (z.valid ? clean(z.vo - vo) : NaN));
  const ppm = diff.map((d) => (1e6 * d) / vo);
  const span = valid ? clean(Math.max(...diff) - Math.min(...diff)) : NaN;
  const tc = (span * 1e6) / (vo * (tMax - tMin));
  const local = nom.valid ? slope(p) : NaN;
  return {
    t,
    points,
    nom,
    valid,
    vo,
    diff,
    ppm,
    tc,
    local,
    span,
    reason: points.find((o) => !o.valid)?.reason ?? "",
  };
}

export const trimLow = 0.1,
  trimHigh = 60;
// Search the *actual* weighted network, with offset, process and mismatch held
// fixed. A trim cannot silently alter those inputs to mask an error. Nominal
// formula validity is distinct from the supply and common-mode checks in sweep.
export function trim(p: Params, local: boolean) {
  if (p.bgLockM || p.bgN * p.bgRatio <= 1 || p.bgReverse) return p.bgM;
  const q = { ...p };
  // With equal TCs the resistance ratio is exact, independent of the common
  // TC. The quadratic's minimax span occurs with equal endpoint voltages.
  if (!p.bgDTc && !p.bgFinite) {
    const a = p.bgA + (local ? 0 : p.bgB * (tMin + tMax - 2 * t0));
    const denom =
      (1 + p.bgRatioErr) *
      (p.bgLow ? 1 : 1 + p.bgMirrorErr) *
      thermalSlope *
      Math.log(p.bgRatio * p.bgN);
    const m = -a / denom;
    if (!local) return Math.max(trimLow, Math.min(trimHigh, m));
    return m >= trimLow && m <= trimHigh ? m : p.bgM;
  }
  if (local) {
    let lo = trimLow,
      hi = trimHigh;
    if (slope({ ...q, bgM: lo }) > 0 || slope({ ...q, bgM: hi }) < 0)
      return p.bgM;
    for (let i = 0; i < 46; i++) {
      const m = (lo + hi) / 2;
      const val = slope({ ...q, bgM: m });
      if (val < 0) lo = m;
      else if (val > 0) hi = m;
      else return m;
    }
    return (lo + hi) / 2;
  }
  const span = (m: number) => {
    q.bgM = m;
    let lo = Infinity,
      hi = -Infinity;
    for (const temp of temperatures) {
      q.temp = temp;
      const v = bandPoint(q).vo;
      lo = Math.min(lo, v);
      hi = Math.max(hi, v);
    }
    return hi - lo;
  };
  let a = trimLow,
    b = trimHigh;
  const r = (Math.sqrt(5) - 1) / 2;
  let c = b - r * (b - a),
    d = a + r * (b - a),
    fc = span(c),
    fd = span(d);
  for (let j = 0; j < 59; j++) {
    if (fc < fd) {
      b = d;
      d = c;
      fd = fc;
      c = b - r * (b - a);
      fc = span(c);
    } else {
      a = c;
      c = d;
      fc = fd;
      d = a + r * (b - a);
      fd = span(d);
    }
  }
  return (a + b) / 2;
}
