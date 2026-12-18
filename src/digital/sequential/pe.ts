import type { Params } from "../../studio/types";
import { bisect } from "../mos";
import { Netlist } from "./circuit";
import { pairRC } from "./rc";
import {
  events,
  ps,
  fF,
  reached,
  requirePositive,
  requireNonnegative,
  snap,
} from "./time";

export const peDefaults: Params = {
  vdd: 1.2,
  cl: 20 * fF,
  cu: 0,
  ra: 2000,
  rb: 2000,
  rf: 2000,
  rpre: 1000,
  a: 1,
  b: 1,
  preA: 0,
  preB: 0,
  x0: 0,
  u0: 0,
  pre: 240 * ps,
  evaluate: 450 * ps,
  arrival: 0,
  fall: 230 * ps,
  pulse: 0,
  restart: 1,
};
export function peCircuit(
  p: Params,
  phi: (t: number) => boolean,
  a: (t: number) => number,
  b: (t: number) => number,
) {
  return new Netlist(p.vdd)
    .node("X", p.cl, p.x0)
    .node("U", p.cu, p.u0)
    .drive("φ", (t) => +phi(t) * p.vdd)
    .drive("A", (t) => a(t) * p.vdd)
    .drive("B", (t) => b(t) * p.vdd)
    .fet("Ppre", "p", "φ", "X", "VDD")
    .fet("NA", "n", "A", "X", "U")
    .fet("NB", "n", "B", "U", "F")
    .fet("Nfoot", "n", "φ", "F", "GND");
}
export function pe(input: Params = {}) {
  const p = { ...peDefaults, ...input };
  requirePositive(p.vdd, p.cl, p.ra, p.rb, p.rf, p.rpre, p.pre, p.evaluate);
  requireNonnegative(p.x0, p.u0, p.cu, p.arrival, p.fall);
  if (p.x0 > p.vdd || p.u0 > p.vdd)
    throw new RangeError("节点初值超出有效范围");
  if (p.pulse && p.arrival >= p.fall)
    throw new RangeError("脉冲结束时间应晚于输入到达时间");
  const { vdd, ra, rb, rf, cl, cu, rpre } = p;
  const pre = p.restart ? p.pre : 0;
  const phi = (t: number) => reached(t, 0) && !reached(t, p.evaluate);
  const high = (t: number) =>
    reached(t, p.arrival) && (!p.pulse || !reached(t, p.fall));
  const a = (t: number) => (phi(t) ? p.a * +high(t) : p.preA),
    b = (t: number) => (phi(t) ? p.b * +high(t) : p.preB);
  const circuit = peCircuit(p, phi, a, b).circuit;
  const marks = events(
    -pre,
    0,
    p.arrival,
    p.pulse ? p.fall : NaN,
    p.evaluate,
    p.evaluate + p.pre,
  ).filter((t) => t <= p.evaluate || t === p.evaluate + p.pre);
  let state = { x: p.x0, u: p.u0 };
  let t50: number | null = null,
    t90: number | null = null;
  const pieces = marks.slice(0, -1).map((t, i) => {
    const end = marks[i + 1];
    const solve = pairRC(state, {
      cx: cl,
      cu,
      link: a(t) ? 1 / ra : 0,
      up: phi(t) ? 0 : 1 / rpre,
      down: 0,
      uUp: 0,
      uDown: phi(t) && b(t) ? 1 / (rb + rf) : 0,
      vdd,
    });
    if (
      phi(t) &&
      t50 === null &&
      state.x > vdd / 2 &&
      solve(end - t).x <= vdd / 2
    ) {
      t50 = t + bisect((dt) => solve(dt).x - vdd / 2, 0, end - t, 1e-18);
    }
    if (t < 0 && state.x <= 0.9 * vdd && solve(end - t).x >= 0.9 * vdd)
      t90 = bisect((dt) => solve(dt).x - 0.9 * vdd, 0, end - t, 1e-18);
    state = solve(end - t);
    return { t, end, solve };
  });
  function at(t: number, before = false) {
    const part =
      pieces.find((e) => (before ? t <= e.end : !reached(t, e.end))) ??
      pieces.at(-1)!;
    const { x, u, floating } = part.solve(t - part.t);
    const evalOn = phi(part.t),
      ga = a(part.t),
      gb = b(part.t);
    const f = evalOn
      ? gb
        ? (u * rf) / (rb + rf)
        : 0
      : gb && !floating
        ? u
        : null;
    const iA = ga ? (x - u) / ra : 0,
      iPre = evalOn ? 0 : (vdd - x) / rpre,
      iB = evalOn && gb ? u / (rb + rf) : 0;
    return { x, u, f, ga, gb, floating, evalOn, iA, iPre, iB };
  }
  const start = at(0),
    last = at(p.evaluate, true);
  const tauPre = rpre * cl,
    tauDown = (ra + rb + rf) * cl;
  return {
    at,
    pre,
    marks,
    circuit,
    t50: t50 as number | null,
    t90: t90 as number | null,
    tauPre,
    tauDown,
    start,
    last,
    failed: last.x < vdd / 2 && !(last.ga && last.gb),
    enough: start.x >= 0.9 * vdd,
    ideal90: tauPre * Math.LN10,
    ideal50: tauDown * Math.LN2,
  };
}

/** Illegal same-φ cascade. Once X₁ turns the second stack off, X₂ floats. */
export const cascadeDefaults: Params = {
  vdd: 1.2,
  cl: 20 * fF,
  tau1: 200 * ps,
  tau2: 40 * ps,
  vm: 0.6,
  a: 1,
  start: 0,
  cutoff: 400 * ps,
  evaluate: 400 * ps,
  restore: 0,
  inv: 20 * ps,
};
export function cascade(input: Params = {}) {
  const p = { ...cascadeDefaults, ...input };
  requirePositive(p.tau1, p.tau2, p.vdd, p.vm, p.evaluate, p.cutoff);
  if (p.vm >= p.vdd) throw new RangeError("翻转电压应小于电源");
  const t1 = p.a ? p.tau1 * Math.log(p.vdd / p.vm) : Infinity;
  const t2 = p.tau2 * Math.log(p.vdd / p.vm);
  const begin = p.restore ? Math.max(p.start, t1 + p.inv) : p.start;
  const end = Math.min(p.evaluate, p.cutoff, p.restore ? Infinity : t1);
  const span = Math.max(0, snap(end - begin)),
    cross = span >= t2 ? begin + t2 : null;
  const final = p.vdd * Math.exp(-span / p.tau2);
  const result = p.restore
    ? +(cross !== null && cross + p.inv <= p.evaluate)
    : +(final > p.vm);
  const at = (t: number) => {
    const x1 =
      p.vdd * Math.exp((-Math.min(p.evaluate, Math.max(0, t)) * p.a) / p.tau1);
    const x2 =
      p.vdd * Math.exp(-Math.max(0, Math.min(t, end) - begin) / p.tau2);
    const on = reached(t, begin) && !reached(t, end);
    return {
      x1,
      x2,
      on,
      phi: t >= 0 && t <= p.evaluate,
      foot: t >= p.start && t < p.cutoff && t <= p.evaluate,
      y1: +reached(t, t1 + p.inv),
      y2: +(cross !== null && reached(t, cross + p.inv)),
    };
  };
  return {
    at,
    t1,
    t2,
    begin,
    end,
    span,
    cross,
    final,
    result,
    failed: result !== p.a,
  };
}
