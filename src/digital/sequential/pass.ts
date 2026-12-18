import type { Params } from "../../studio/types";
import { bisect, pass, rk4 } from "../mos";
import { Netlist } from "./circuit";
import {
  ps,
  ns,
  ms,
  fF,
  pA,
  timeline,
  requireNonnegative,
  requirePositive,
  reached,
} from "./time";

export const passDefaults: Params = {
  vdd: 1.2,
  vt: 0.4,
  bn: 200e-6,
  bp: 200e-6,
  cl: 10 * fF,
  discharge: 0,
  topology: 0,
  body: 0,
  gamma: 0.4,
  phi: 0.6,
  duration: 1.5 * ns,
};
export function nCeiling(gate: number, vdd: number, p: Params) {
  const overdrive = (v: number) =>
    gate -
    v -
    p.vt -
    (p.body ? p.gamma * (Math.sqrt(p.phi + v) - Math.sqrt(p.phi)) : 0);
  if (overdrive(0) <= 0) return 0;
  if (overdrive(vdd) >= 0) return vdd;
  return bisect(overdrive, 0, vdd);
}
/** Closed forms for D=VDD or 0, gate=VDD and an initially opposite rail. */
export function nTransfer(p: Params, t: number) {
  const a = p.vdd - p.vt;
  if (a <= 0) return p.discharge ? p.vdd : 0;
  if (!p.discharge) return a - 1 / (1 / a + (p.bn * t) / (2 * p.cl));
  const slope = (0.5 * p.bn * a * a) / p.cl,
    join = p.vt / slope;
  if (t < join) return p.vdd - slope * t;
  return (2 * a) / (1 + Math.exp(((t - join) * p.bn * a) / p.cl));
}
export function passCircuit(p: Params) {
  const { vdd, topology: top } = p;
  const n = new Netlist(vdd)
    .drive("CK", vdd)
    .drive("CKB", 0)
    .drive("D", p.discharge ? 0 : vdd)
    .node("X", p.cl, p.discharge ? vdd : 0);
  if (top >= 3)
    n.node("U", p.cl).fet("N1", "n", "CK", "D", "U", p.bn / 200e-6, "n");
  if (top !== 1)
    n.fet(
      top >= 3 ? "N2" : "N",
      "n",
      top === 4 ? "U" : "CK",
      top === 3 ? "U" : "D",
      "X",
      p.bn / 200e-6,
      "n",
    );
  if (top === 1 || top === 2)
    n.fet("P", "p", "CKB", "D", "X", p.bp / 200e-6, "p");
  return n.inv("IX", "X", "Y").circuit;
}
export function passWave(input: Params = {}, stepScale = 1) {
  const p = { ...passDefaults, ...input };
  requirePositive(p.vdd, p.bn, p.bp, p.cl, p.phi, p.duration, stepScale);
  requireNonnegative(p.vt, p.gamma);
  const { topology: top, vdd, discharge } = p;
  if (top >= 3 && discharge) throw new RangeError("级联上限实验只演示充电");
  const d = discharge ? 0 : vdd,
    x0 = discharge ? vdd : 0,
    stack = top >= 3;
  const options = { gamma: p.body ? p.gamma : 0, phi: p.phi };
  const first = nCeiling(vdd, vdd, p);
  const target =
    vdd <= p.vt
      ? x0
      : discharge
        ? top === 1
          ? vdd - first
          : 0
        : top === 1 || top === 2
          ? vdd
          : top === 4
            ? nCeiling(first, vdd, p)
            : first;
  const analytic = top === 0 && (!p.body || !!discharge);
  const slope = (0.5 * p.bn * Math.max(0, vdd - p.vt) ** 2) / p.cl,
    join = slope ? p.vt / slope : Infinity;
  const times = timeline(0, p.duration, 300, 375 * ps, 875 * ps, join);
  function currents(v: number, u: number) {
    const n = pass(
      "n",
      top === 4 ? u : vdd,
      top === 3 ? u : d,
      v,
      0,
      p.bn,
      p.vt,
      options,
    );
    const pm = pass("p", 0, d, v, vdd, p.bp, p.vt, options);
    const n1 = stack ? pass("n", vdd, d, u, 0, p.bn, p.vt, options) : null;
    const i = (top === 1 ? 0 : n.i) + (top === 1 || top === 2 ? pm.i : 0);
    return { n, pm, n1, i, iu: n1 ? n1.i - (top === 3 ? n.i : 0) : 0 };
  }
  const x = [x0],
    u = [0],
    step = (0.2 * stepScale * p.cl) / ((p.bn + p.bp) * vdd);
  let y = [x0, 0],
    count = 0;
  for (let j = 1; j < times.length; j++) {
    if (analytic) {
      x.push(nTransfer(p, times[j]));
      u.push(0);
      continue;
    }
    const dt = times[j] - times[j - 1],
      n = Math.ceil(dt / step);
    if ((count += n) > 80000)
      throw new RangeError("请缩短时间窗或提高节点电容");
    for (let k = 0; k < n; k++) {
      y = rk4(y, 0, dt / n, (_, s) => {
        const r = currents(s[0], s[1]);
        return [r.i / p.cl, r.iu / p.cl];
      });
    }
    x.push(y[0]);
    u.push(y[1]);
  }
  const read = (j: number) => currents(x[j], u[j]);
  return {
    times,
    x,
    u,
    target,
    first,
    slope,
    join,
    d,
    analytic,
    read,
    end: currents(target, first),
  };
}

export const holdDefaults: Params = {
  vdd: 1.2,
  cl: 10 * fF,
  x0: 0.8,
  vih: 0.66,
  vil: 0.4,
  leak: pA,
  goal: ms,
  duration: 2 * ms,
  nonlinear: 0,
};
export function retention(input: Params = {}) {
  const p = { ...holdDefaults, ...input };
  requirePositive(p.vdd, p.cl, p.goal, p.duration);
  if (!(
    p.x0 >= 0 &&
    p.x0 <= p.vdd &&
    p.vil >= 0 &&
    p.vil < p.vih &&
    p.vih <= p.vdd &&
    Number.isFinite(p.leak)
  ))
    throw new RangeError("检查初值和 VIL < VIH ≤ VDD");
  const margin = p.x0 - p.vih;
  const charge = margin * p.cl;
  // Optional voltage-dependent shunt to the rail. |leak| is its full-swing current.
  const scale =
    margin > 0 ? (p.nonlinear ? p.vdd * Math.log(p.x0 / p.vih) : margin) : 0;
  const hold =
    margin <= 0 ? 0 : p.leak <= 0 ? Infinity : (p.cl * scale) / p.leak;
  const cap = margin <= 0 ? Infinity : (Math.max(0, p.leak) * p.goal) / scale,
    imax = (scale * p.cl) / p.goal;
  const low =
    p.leak <= 0
      ? Infinity
      : p.nonlinear
        ? (p.cl * p.vdd * Math.log(p.x0 / p.vil)) / p.leak
        : (p.cl * (p.x0 - p.vil)) / p.leak;
  const railTime =
    p.nonlinear || p.leak === 0
      ? Infinity
      : (p.cl * (p.leak > 0 ? p.x0 : p.vdd - p.x0)) / Math.abs(p.leak);
  const rail = p.leak < 0 ? p.vdd : 0;
  function at(t: number) {
    const v = p.nonlinear
      ? rail +
        (p.x0 - rail) * Math.exp((-Math.abs(p.leak) * t) / (p.cl * p.vdd))
      : t >= railTime
        ? rail
        : p.x0 - (p.leak * t) / p.cl;
    const i = p.nonlinear
      ? ((v - rail) * Math.abs(p.leak)) / p.vdd
      : t >= railTime
        ? 0
        : p.leak;
    return {
      v,
      i,
      lost: p.cl * (p.x0 - v),
      state: v > p.vih + 1e-12 ? "1" : v <= p.vil + 1e-12 ? "0" : "X",
    };
  }
  return { margin, charge, hold, low, cap, imax, railTime, at };
}

export const bootDefaults: Params = {
  ...passDefaults,
  cboot: 40 * fF,
  cpar: 10 * fF,
  safe: 1.5,
  duration: 1.2 * ns,
  rise: 0,
};
export function bootstrap(input: Params = {}) {
  const p = { ...bootDefaults, ...input };
  requirePositive(p.vdd, p.bn, p.cl, p.cboot, p.cpar, p.duration, p.safe);
  requireNonnegative(p.vt, p.rise);
  const { vdd, cboot, cpar } = p,
    factor = cboot / (cboot + cpar);
  const b0 = Math.max(0, vdd - p.vt),
    high = b0 + factor * vdd;
  const target = nCeiling(high, vdd, p);
  const gate = (t: number) =>
    b0 + factor * vdd * (t < 0 ? 0 : p.rise ? Math.min(1, t / p.rise) : 1);
  const times = timeline(-0.2 * p.duration, p.duration, 300, 0, p.rise);
  const options = { gamma: p.body ? p.gamma : 0, phi: p.phi };
  const state = (v: number, t: number, g = gate(t)) =>
    pass("n", g, p.vdd, v, 0, p.bn, p.vt, options);
  const initial = 0;
  // The independent precharge switch sets B; M2 is connected to VDD at evaluation.
  const x = [initial];
  const step = (0.2 * p.cl) / (p.bn * 2 * vdd);
  let y = initial;
  for (let j = 1; j < times.length; j++) {
    const start = times[j - 1],
      dt = times[j] - start,
      n = Math.ceil(dt / step);
    if (start >= 0) {
      for (let k = 0; k < n; k++)
        y = rk4([y], start + (k * dt) / n, dt / n, (t, s) => [
          state(s[0], t).i / p.cl,
        ])[0];
    }
    x.push(y);
  }
  const at = (index: number) => {
    const t = times[index],
      b = gate(t),
      o = (b - b0) / factor;
    const m = state(x[index], t);
    return {
      b,
      o,
      vboot: b - o,
      q: (b - o) * cboot + b * cpar,
      m,
      x: x[index],
      on: reached(t, 0) && m.u > 0,
    };
  };
  const full = state(vdd, Infinity, high);
  return {
    b0,
    factor,
    high,
    target,
    x,
    times,
    at,
    q0: b0 * (cboot + cpar),
    unsafe: high > p.safe,
    full,
  };
}
