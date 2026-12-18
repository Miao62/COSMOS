import type { Params } from "../../studio/types";
import { Netlist } from "./circuit";
import { type Bit, complement } from "./latch";
import {
  ps,
  ns,
  events,
  reached,
  requirePositive,
  snap,
  atIndex,
} from "./time";

export const srDefaults: Params = {
  kind: 0,
  s: 1,
  r: 0,
  q0: 0,
  delay: 80 * ps,
  skew: 0,
  release: 0,
  window: 500 * ps,
  vdd: 1.2,
};
export function srLogic(kind: number, s: number, r: number, q: Bit) {
  const set = kind === 1 ? !s : !!s,
    reset = kind === 1 ? !r : !!r;
  if (set && reset) {
    const v = kind === 1 ? 1 : 0;
    return { q: v as Bit, qb: v as Bit, forbidden: true };
  }
  const next = set ? 1 : reset ? 0 : q;
  return { q: next as Bit, qb: complement(next), forbidden: false };
}
export function srCircuit(p: Params) {
  const n = new Netlist(p.vdd).drive("S", p.s * p.vdd).drive("R", p.r * p.vdd);
  function gate(q: string, a: string, b: string) {
    const x = q + ".mid";
    if (p.kind === 1)
      n.fet(q + "P1", "p", a, q, "VDD")
        .fet(q + "P2", "p", b, q, "VDD")
        .fet(q + "N1", "n", a, q, x)
        .fet(q + "N2", "n", b, x, "GND");
    else
      n.fet(q + "P1", "p", a, x, "VDD")
        .fet(q + "P2", "p", b, q, x)
        .fet(q + "N1", "n", a, q, "GND")
        .fet(q + "N2", "n", b, q, "GND");
  }
  gate("Q", p.kind === 1 ? "S" : "R", "QB");
  gate("QB", p.kind === 1 ? "R" : "S", "Q");
  return n.circuit;
}
export function srWave(input: Params = {}) {
  const p = { ...srDefaults, ...input };
  requirePositive(p.delay, p.window, p.delay + p.skew);
  const jk = p.kind === 2,
    nand = p.kind === 1;
  let q = p.q0 as Bit,
    qb = complement(q);
  const initial = srLogic(p.kind, p.s, p.r, q),
    forbidden = !jk && initial.forbidden;
  const release = !!p.release && !jk;
  if (release) q = qb = nand ? 1 : 0;
  const updates = [{ time: 0, q, qb }];
  const update = (time: number, a: Bit, b: Bit) => {
    updates.push({ time, q: a, qb: b });
    q = a;
    qb = b;
  };
  const dt1 = p.delay,
    dt2 = jk ? p.delay : p.delay + p.skew;
  if (jk) {
    if (p.window / p.delay > 5000) throw new RangeError("透明窗内翻转次数过多");
    for (let i = 1; reached(p.window, i * p.delay); i++) {
      const next = (p.s * qb || (!p.r && q) ? 1 : 0) as Bit;
      if (next === q) break;
      update(i * p.delay, next, complement(next));
    }
  } else if (release) {
    if (snap(dt1 - dt2) === 0) update(dt1, 2, 2);
    else {
      const win = (nand ? dt1 > dt2 : dt1 < dt2) ? 1 : 0;
      update(Math.min(dt1, dt2), win, complement(win));
    }
  } else if (forbidden) {
    if (q !== initial.q) update(dt1, initial.q, qb);
    else update(dt2, q, initial.qb);
  } else if (initial.q !== q) {
    // The asserted input forces one gate, then its partner follows.
    if ((initial.q === 1) === nand) update(dt1, initial.q, qb);
    else update(dt2, q, initial.qb);
    update(dt1 + dt2, initial.q, initial.qb);
  }
  const end = jk ? p.window + 2 * dt1 : Math.max(4 * dt1, dt1 + dt2 + dt1);
  const times = updates.map((u) => u.time);
  const marks = events(...times, jk ? p.window : NaN, end);
  const at = (t: number) => {
    const state = updates[atIndex(times, t)],
      clk = t >= 0 && t < p.window;
    const s = release ? +nand : jk ? +clk * p.s * state.qb : p.s;
    const r = release ? +nand : jk ? +clk * p.r * state.q : p.r;
    return { ...state, s, r, clk };
  };
  return {
    end,
    at,
    updates,
    marks,
    q,
    qb,
    forbidden,
    release,
    race: jk && updates.length > 2,
  };
}

export const schmittDefaults = {
  vdd: 1.2,
  high: 0.8,
  low: 0.4,
  ripple: 0.07,
  mode: 0,
  ordinary: 0.6,
};
export function schmitt(
  values: number[],
  p: Params = schmittDefaults,
  initial = 1,
) {
  if (!(p.vdd >= p.high && p.high > p.low && p.low >= 0))
    throw new RangeError("请保持 0 ≤ V− < V+ ≤ VDD");
  let value = initial;
  return values.map((v) => (value = v > p.high ? 0 : v < p.low ? 1 : value));
}
export function hysteresis(input: Params = {}) {
  const p = { ...schmittDefaults, ...input };
  const times = Array.from({ length: 321 }, (_, i) => (i * 4 * ns) / 320);
  const sample = [
    0,
    Math.min(1, p.vdd),
    Math.min(0.6, p.vdd),
    Math.min(0.2, p.vdd),
  ];
  const vin = times.map((t) =>
    p.mode
      ? p.vdd / 2 + p.ripple * Math.sin((2 * Math.PI * 5 * t) / (4 * ns))
      : sample[Math.min(3, Math.floor((t + 1e-21) / ns))],
  );
  const outputs = schmitt(vin, p),
    normal = vin.map((v) => +(v < p.ordinary));
  const transitions = (list: number[]) =>
    list.filter((v, j) => j && list[j - 1] !== v).length;
  return {
    times,
    sample,
    vin,
    outputs,
    normal,
    changes: transitions(outputs),
    ordinary: transitions(normal),
  };
}
