import type { Params } from "../../studio/types";
import { Netlist } from "./circuit";
import { keeper } from "./sharing";
import {
  events,
  ps,
  fF,
  snap,
  reached,
  requirePositive,
  requireNonnegative,
} from "./time";

export const dominoDefaults: Params = {
  vdd: 1.2,
  cl: 20 * fF,
  a: 1,
  b: 1,
  c: 0,
  ta: 0,
  tb: 0,
  tc: 0,
  d1: 50 * ps,
  d2: 50 * ps,
  i1: 20 * ps,
  i2: 20 * ps,
  evaluate: 300 * ps,
  pre: 100 * ps,
  keeper: 0,
  rk: 60e3,
  fall: 115 * ps,
  glitch: 0,
};

function stageDelay(p: Params, d: number) {
  if (!p.keeper || !d) return d;
  // Match the user's 50 % event delay to a one-pole equivalent. No extra
  // unconditional delay is applied to a keeper that cannot be switched off.
  return keeper({
    cl: p.cl,
    vdd: p.vdd,
    vm: p.vdd / 2,
    rpd: d / (Math.LN2 * p.cl),
    rk: p.rk,
  }).tOff;
}
function stage(inputs: number[][], d: number, inv: number, end: number) {
  const spans = inputs
    .filter(([a, b]) => Number.isFinite(a) && a < b)
    .sort(([a], [b]) => a - b);
  const merged: number[][] = [];
  for (const [lo, hi] of spans) {
    const prev = merged.at(-1);
    if (prev && reached(prev[1], lo)) prev[1] = Math.max(prev[1], hi);
    else merged.push([lo, hi]);
  }
  const begin =
    merged.find(([a, b]) => reached(Math.min(b, end), a + d))?.[0] ?? Infinity;
  const x = begin + d,
    y = x + inv;
  return { x, y: reached(end, y) ? y : Infinity };
}

export function domino(input: Params = {}) {
  const p = { ...dominoDefaults, ...input },
    end = p.evaluate;
  requirePositive(p.vdd, p.cl, p.rk, end, p.pre);
  requireNonnegative(p.d1, p.d2, p.i1, p.i2, p.ta, p.tb, p.tc, p.fall);
  const d1 = stageDelay(p, p.d1),
    d2 = stageDelay(p, p.d2);
  const ab = p.a && p.b ? Math.max(p.ta, p.tb) : Infinity;
  const first = stage([[ab, end]], d1, p.i1, end);
  const brokenY = p.glitch === 2,
    brokenC = p.glitch === 1;
  const cEnd = brokenC ? Math.min(p.fall, end) : end,
    yEnd = brokenY ? Math.min(p.fall, end) : end;
  const second = stage(
    [
      [first.y, yEnd],
      [p.c ? p.tc : Infinity, cEnd],
    ],
    d2,
    p.i2,
    end,
  );
  const at = (t: number) => {
    const a = +(!!p.a && reached(t, p.ta)),
      b = +(!!p.b && reached(t, p.tb));
    const c = +(!!p.c && reached(t, p.tc) && (!brokenC || !reached(t, p.fall)));
    const x1 = +!reached(t, first.x),
      y1 = +reached(t, first.y);
    const x2 = +!reached(t, second.x),
      y2 = +reached(t, second.y);
    return {
      phi: reached(t, 0) && t <= end,
      a,
      b,
      c,
      x1,
      y1,
      yGate: y1 * +(!brokenY || !reached(t, p.fall)),
      x2,
      y2,
    };
  };
  const last = at(end),
    wanted = +(!!(p.a && p.b) || !!p.c),
    present = +(!!(last.a && last.b) || !!last.c);
  const hazard = !!last.y2 && !(last.yGate || last.c);
  const under = !!(wanted && !last.y2 && !p.glitch);
  const marks = events(
    -p.pre,
    0,
    p.ta,
    p.tb,
    p.tc,
    p.glitch ? p.fall : NaN,
    first.x,
    first.y,
    second.x,
    second.y,
    end,
  ).filter((t) => t <= end);
  const net = new Netlist(p.vdd)
    .drive("φ", (t) => +at(t).phi * p.vdd)
    .drive("A", (t) => at(t).a * p.vdd)
    .drive("B", (t) => at(t).b * p.vdd)
    .drive("C", (t) => at(t).c * p.vdd);
  if (brokenY) net.drive("Yg", (t) => at(t).yGate * p.vdd);
  for (const i of [1, 2]) {
    const x = "X" + i,
      y = "Y" + i,
      f = "F" + i;
    net
      .node(x, p.cl, p.vdd)
      .fet("Ppre" + i, "p", "φ", x, "VDD")
      .fet("Foot" + i, "n", "φ", f, "GND")
      .inv("I" + i, x, y);
    if (p.keeper) net.fet("PK" + i, "p", y, x, "VDD");
  }
  net.fet("NA", "n", "A", "X1", "U").fet("NB", "n", "B", "U", "F1");
  net
    .fet("NY", "n", brokenY ? "Yg" : "Y1", "X2", "F2")
    .fet("NC", "n", "C", "X2", "F2");
  return {
    at,
    marks,
    first,
    second,
    last,
    hazard,
    under,
    end,
    d1,
    d2,
    wanted,
    present,
    circuit: net.circuit,
  };
}

export const npDefaults = {
  a: 1,
  vdd: 1.2,
  cl: 20 * fF,
  d1: 50 * ps,
  d2: 50 * ps,
  ta: 0,
  evaluate: 300 * ps,
  pre: 100 * ps,
  lag: 0,
};
export function npPair(input: Params = {}) {
  const p = { ...npDefaults, ...input };
  requirePositive(p.vdd, p.cl, p.evaluate, p.pre);
  requireNonnegative(p.ta, p.d1, p.d2);
  const tx = p.a ? p.ta + p.d1 : Infinity,
    tz = Math.max(tx, p.lag) + p.d2;
  const finish = Math.min(p.evaluate, p.evaluate + p.lag);
  const at = (t: number) => ({
    phi: t >= 0 && t <= p.evaluate,
    bar: t < p.lag || t > p.evaluate + p.lag,
    a: +(!!p.a && reached(t, p.ta)),
    x: +!reached(t, tx),
    z: +(reached(t, tz) && t <= p.evaluate + p.lag),
  });
  const circuit = new Netlist(p.vdd)
    .node("X", p.cl, p.vdd)
    .node("Z", p.cl)
    .drive("φ", (t) => +at(t).phi * p.vdd)
    .drive("φb", (t) => +at(t).bar * p.vdd)
    .drive("A", (t) => +at(t).a * p.vdd)
    .fet("Ppre", "p", "φ", "X", "VDD")
    .fet("NA", "n", "A", "X", "Fn")
    .fet("FN", "n", "φ", "Fn", "GND")
    .fet("Phead", "p", "φb", "Fp", "VDD")
    .fet("PX", "p", "X", "Z", "Fp")
    .fet("Nz", "n", "φb", "Z", "GND").circuit;
  return { at, circuit, tx, tz, finish, valid: !p.a || snap(finish - tz) >= 0 };
}
