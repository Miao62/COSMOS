import type { Params } from "../../studio/types";
import {
  events,
  ns,
  ps,
  fF,
  pA,
  snap,
  reached,
  requirePositive,
  requireNonnegative,
} from "./time";
import { Netlist } from "./circuit";

export const registerDefaults: Params = {
  period: 2 * ns,
  delta: 0.05,
  cl: 10 * fF,
  cz: 10 * fF,
  vdd: 1.2,
  leak: pA,
  ron: 2000,
  delay: 15 * ps,
  change: 0.525,
  glitch: 0,
};
type Segment = {
  start: number;
  end: number;
  initial: number;
  input: number | null;
  at: (t: number) => number;
};
export type BitChange = { t: number; value: number };
/** Exact partition at drive and phase boundaries. An open TG has no output;
 * it leaves only a capacitor and a discharge current down to zero. */
function sampleNode(
  p: Params,
  c: number,
  initial: number,
  phases: number[],
  open: (t: number) => boolean,
  signal: (t: number) => number,
  data: number[],
) {
  const T = p.period,
    mid = p.vdd / 2,
    breaks = events(0, 2 * T, ...phases, ...data).filter(
      (t) => t >= 0 && t <= 2 * T,
    );
  const pieces: Segment[] = [],
    history: BitChange[] = [{ t: 0, value: +(initial > mid) }];
  let v = initial;
  for (let j = 0; j < breaks.length - 1; j++) {
    const start = breaks[j],
      end = breaks[j + 1];
    const input = open(start) ? signal(start) : null;
    const u = v,
      tau = c * p.ron;
    const at = (t: number) =>
      input === null
        ? Math.max(0, u - (p.leak * (t - start)) / c)
        : input + (u - input) * Math.exp(-(t - start) / tau);
    v = at(end);
    if (+(v >= mid) !== history.at(-1)!.value) {
      const cross =
        input === null
          ? ((u - mid) * c) / p.leak
          : tau * Math.log((u - input) / (mid - input));
      if (Number.isFinite(cross))
        history.push({ t: start + cross, value: +(v >= mid) });
    }
    pieces.push({ start, end, initial: u, input, at });
  }
  const at = (t: number) => pieces.find((s) => t <= s.end)?.at(t) ?? v;
  const changes = history
    .slice(1)
    .map((e) => ({ t: e.t + p.delay, value: 1 - e.value }));
  function out(t: number) {
    let d = 1 - history[0].value;
    for (const e of changes) if (reached(t, e.t)) d = e.value;
    return d * p.vdd;
  }
  return { pieces, at, history, changes, out };
}

export function dynamicRegister(input: Params = {}) {
  const p = { ...registerDefaults, ...input };
  requirePositive(p.period, p.ron, p.cl, p.cz, p.vdd);
  requireNonnegative(p.delay, p.leak);
  if (!(p.delta > -0.45 && p.delta < 0.45))
    throw new RangeError("两相窗口长度无效");
  const T = p.period,
    close1 = T * (0.5 - p.delta),
    start2 = T / 2,
    end2 = T * (1 - Math.max(0.05, p.delta));
  const one = [0, T].map((t) => [t, t + close1]),
    two = [0, T].map((t) => [t + start2, t + end2]);
  const isHigh = (list: number[][], t: number) =>
    list.some(([a, b]) => reached(t, a) && !reached(t, b));
  const dEdge = p.glitch ? T * p.change : T * 0.97;
  const d = (t: number) => (reached(t, dEdge) ? 0 : p.vdd);
  const phi1 = (t: number) => isHigh(one, t),
    phi2 = (t: number) => isHigh(two, t);
  const x = sampleNode(p, p.cl, 0, one.flat(), phi1, d, [dEdge]);
  const z = sampleNode(
    p,
    p.cz,
    p.vdd,
    two.flat(),
    phi2,
    x.out,
    x.changes.map((e) => e.t),
  );
  const marks = events(
    0,
    2 * T,
    ...one.flat(),
    ...two.flat(),
    dEdge,
    ...x.changes.map((e) => e.t),
    ...z.changes.map((e) => e.t),
  ).filter((t) => t <= 2 * T);
  const guard = Math.max(T - close1, T - (end2 - start2));
  const retention = p.leak
    ? (Math.min(p.cl, p.cz) * p.vdd) / 3 / p.leak
    : Infinity;
  const xCaught = x.history.some(
    (e) => e.value === 0 && e.t > dEdge && snap(e.t - close1) < 0,
  );
  const race =
    !!p.glitch &&
    close1 > start2 &&
    dEdge >= start2 &&
    xCaught &&
    z.changes.some((e) => e.value === 0 && e.t > dEdge && e.t < end2);
  function at(t: number) {
    return {
      d: d(t),
      x: x.at(t),
      y: x.out(t),
      z: z.at(t),
      q: z.out(t),
      phi1: phi1(t),
      phi2: phi2(t),
    };
  }
  const circuit = new Netlist(p.vdd)
    .node("X", p.cl)
    .node("Z", p.cz, p.vdd)
    .drive("D", d)
    .drive("φ1", (t) => +phi1(t) * p.vdd)
    .drive("φ1b", (t) => +!phi1(t) * p.vdd)
    .drive("φ2", (t) => +phi2(t) * p.vdd)
    .drive("φ2b", (t) => +!phi2(t) * p.vdd)
    .tg("T1", "φ1", "φ1b", "D", "X")
    .inv("I1", "X", "Y")
    .tg("T2", "φ2", "φ2b", "Y", "Z")
    .inv("I2", "Z", "Q").circuit;
  return {
    at,
    marks,
    circuit,
    x,
    z,
    one,
    two,
    close1,
    start2,
    end2,
    guard,
    retention,
    dEdge,
    race,
  };
}
