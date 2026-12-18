import type { Params } from "../../studio/types";
import { Netlist } from "./circuit";
import {
  events,
  ps,
  ns,
  fF,
  reached,
  snap,
  requirePositive,
  requireNonnegative,
  atIndex,
} from "./time";

/** Logic X is an unknown bit. An open driver does not assign any bit. */
export type Bit = 0 | 1 | 2;
export function complement(x: Bit): Bit {
  return x === 2 ? 2 : ((1 - x) as Bit);
}
export function bitLabel(x: Bit) {
  return x === 2 ? "X" : String(x);
}

export const latchDefaults: Params = {
  period: 2 * ns,
  vdd: 1.2,
  t1: 300 * ps,
  t2: 700 * ps,
  t3: 1300 * ps,
  t4: 2400 * ps,
  fall: 0,
  ff: 0,
  tri: 0,
  rc: 0,
  ron: 2e3,
  cl: 10 * fF,
  delay: 0,
  slew: 0,
  overlap: 0,
  reset: 0,
  release: 1970 * ps,
};
export const dffDefaults: Params = {
  ...latchDefaults,
  t2: 1300 * ps,
  t3: 1700 * ps,
  ff: 1,
};
export type LatchState = {
  x: Bit;
  y: Bit;
  q: Bit;
  input: boolean;
  feedback: boolean;
  conflict: boolean;
  float: boolean;
};
type Stage = "L" | "M" | "S";
type Signal = "x" | "y" | "q";
type Regs = Record<Stage, LatchState>;
type Scope = Regs & { t: number; clk: boolean; d: Bit; reset: boolean };
type Origin = { d: Bit; sample: number; admitted: number } | null;
type Update = {
  stage: Stage;
  node: Signal;
  at: number;
  target: Bit;
  origin: Origin;
};
const noOrigin = (): Record<Signal, Origin> => ({ x: null, y: null, q: null });
function initial(tri = false): LatchState {
  return {
    x: tri ? 1 : 0,
    y: 1,
    q: 0,
    input: false,
    feedback: false,
    conflict: false,
    float: false,
  };
}
export function latchCircuit(
  p: Params,
  clk: (t: number) => boolean,
  d: (t: number) => Bit,
) {
  const n = new Netlist(p.vdd)
    .drive("D", (t) => d(t) * p.vdd)
    .drive("CLK", (t) => +clk(t) * p.vdd)
    .inv("CLK_INV", "CLK", "CLKB");
  function add(
    id: string,
    source: string,
    high: string,
    low: string,
    tri: boolean,
  ) {
    const x = id + "X",
      q = id + "Q",
      y = id + "Y";
    n.node(x, p.cl, tri ? p.vdd : 0);
    if (!tri) {
      n.tg(id + ".in", high, low, source, x)
        .inv(id + ".i1", x, y)
        .inv(id + ".i2", y, q)
        .tg(id + ".fb", low, high, q, x);
    } else {
      function triGate(label: string, input: string, en: string, bar: string) {
        n.fet(label + "P", "p", input, label + "p", "VDD")
          .fet(label + "PE", "p", bar, x, label + "p")
          .fet(label + "NE", "n", en, x, label + "n")
          .fet(label + "N", "n", input, label + "n", "GND");
      }
      triGate(id + ".in", source, high, low);
      triGate(id + ".fb", q, low, high);
      n.inv(id + ".i", x, q);
    }
  }
  if (p.ff) {
    add("M", "D", "CLKB", "CLK", false);
    add("S", "MQ", "CLK", "CLKB", false);
  } else add("L", "D", "CLK", "CLKB", !!p.tri);
  return n.circuit;
}

export function latchWave(input: Params = {}) {
  const p = { ...(input.ff ? dffDefaults : latchDefaults), ...input };
  requirePositive(p.period, p.vdd, p.ron, p.cl);
  requireNonnegative(p.t1, p.t2, p.t3, p.t4, p.delay, p.slew, p.release);
  const T = p.period,
    end = p.ff ? 2.4 * T : 1.45 * T,
    H = T / 2,
    tri = !!(p.tri && !p.ff);
  const gap = p.slew - p.overlap,
    dead = gap / 2;
  if (Math.abs(gap) >= H) throw new RangeError("时钟边沿过宽，不再有独占窗口");
  const data = p.ff ? [p.t1, p.t2, p.t3, p.t4] : [p.t1, p.t2, p.t3];
  if (data.some((a, j) => j > 0 && snap(a - data[j - 1]) <= 0))
    throw new RangeError("数据边沿必须依次出现");
  const edges = Array.from({ length: 6 }, (_, i) => i * H);
  const trig = events(
    ...edges.flatMap((t) => [t - dead, t, t + dead]),
    ...data,
    p.reset ? p.release : NaN,
    0,
    end,
  ).filter((t) => t >= 0 && t <= end);
  const bit = (t: number) =>
    (data.filter((a) => reached(t, a)).length % 2) as Bit;
  const high = (t: number, phase = 0, d = 0) =>
    [-T, 0, T, 2 * T].some(
      (e) => reached(t, e + phase + d) && !reached(t, e + phase + H - d),
    );
  const clk = (t: number) => high(t),
    turn = (t: number, n: Stage) => high(t, n === "M" ? H : 0, dead);
  const fb = (t: number, n: Stage) => high(t, n === "M" ? 0 : H, dead);
  const transfer = p.rc ? Math.LN2 * p.ron * p.cl : 0;
  const stages: Stage[] = p.ff ? ["M", "S", "L"] : ["L"];
  const r: Regs = { L: initial(tri), M: initial(), S: initial() };
  const provenance: Record<Stage, Record<Signal, Origin>> = {
    L: noOrigin(),
    M: noOrigin(),
    S: noOrigin(),
  };
  const queue = new Map<string, Update>();
  const shots: Scope[] = [],
    times: number[] = [];
  const changes: Array<{
    t: number;
    stage: Stage;
    q: Bit;
    d: Bit | null;
    sample: number | null;
    reason: string;
  }> = [];
  const collisions = new Set<string>();
  let i = 0,
    t = 0,
    rounds = 0;
  while (i < trig.length || queue.size) {
    t = Math.min(
      trig[i] ?? Infinity,
      ...Array.from(queue.values(), (u) => u.at),
    );
    if (!Number.isFinite(t) || snap(t - end) > 0) break;
    if (++rounds > 20000)
      throw new RangeError("时序反馈未收敛，请增大延迟或减小重叠");
    while (i < trig.length && reached(t, trig[i])) i++;
    const reset = !!p.reset && !reached(t, p.release);
    const d = bit(t);
    const pin = {
      d,
      sample: data.reduce((prev, edge) => (reached(t, edge) ? edge : prev), 0),
      admitted: t,
    };
    const before = { L: r.L.q, M: r.M.q, S: r.S.q };
    // Apply synchronous transitions together before the next delta cycle.
    for (const [k, u] of queue)
      if (reached(t, u.at)) {
        r[u.stage][u.node] = u.target;
        provenance[u.stage][u.node] = u.origin;
        queue.delete(k);
      }
    function request(
      stage: Stage,
      node: Signal,
      target: Bit | null,
      delay: number,
      origin: Origin,
    ) {
      const k = stage + node;
      if (target === null || r[stage][node] === target) {
        queue.delete(k);
        return;
      }
      // A later D edge may already be in X while an earlier one is in Y.
      // Keep the event's original cause through every inertial gate and TG.
      if (queue.get(k)?.target !== target)
        queue.set(k, {
          stage,
          node,
          target,
          at: t + delay,
          origin: target === 2 ? null : origin,
        });
    }
    for (const s of stages) {
      const l = r[s],
        source = s === "S" ? r.M.q : d,
        inv = tri && s === "L";
      l.input = turn(t, s);
      l.feedback = fb(t, s);
      l.float = !l.input && !l.feedback && !reset;
      l.conflict = l.input && l.feedback && source !== l.q && !reset;
      const closes = edges.some(
        (e, j) => j % 2 === (s === "M" ? 0 : 1) && snap(e - dead - t) === 0,
      );
      if (s !== "S" && closes && data.some((a) => snap(a - t) === 0) && !reset)
        collisions.add(s);
      if (l.input || reset) collisions.delete(s);
      if (reset) {
        for (const node of ["x", "y", "q"]) queue.delete(s + node);
        Object.assign(l, initial(inv));
        provenance[s] = noOrigin();
      } else {
        const sourceOrigin = s === "S" ? provenance.M.q : pin;
        const via = l.input
          ? sourceOrigin && { ...sourceOrigin, admitted: t }
          : l.feedback
            ? provenance[s].q
            : null;
        const xx = l.input ? source : l.feedback ? l.q : null;
        const target =
          collisions.has(s) || l.conflict
            ? 2
            : xx === null
              ? null
              : inv
                ? complement(xx)
                : xx;
        request(
          s,
          "x",
          target,
          l.conflict || collisions.has(s) ? 0 : inv ? p.delay : transfer,
          via,
        );
        if (!inv) request(s, "y", complement(l.x), p.delay, provenance[s].x);
        request(
          s,
          "q",
          complement(inv ? l.x : l.y),
          p.delay,
          inv ? provenance[s].x : provenance[s].y,
        );
      }
    }
    const snapShot = {
      t,
      clk: clk(t),
      reset,
      d,
      L: { ...r.L },
      M: { ...r.M },
      S: { ...r.S },
    };
    const same = times.length > 0 && snap(t - times.at(-1)!) === 0;
    if (same) shots[shots.length - 1] = snapShot;
    else {
      shots.push(snapShot);
      times.push(t);
    }
    for (const stage of stages) {
      const q = r[stage].q;
      if (q !== before[stage]) {
        const origin = provenance[stage].q;
        const rising =
          origin &&
          edges.some(
            (e, j) => j % 2 === 0 && snap(origin.admitted - e - dead) === 0,
          );
        changes.push({
          t,
          stage,
          q,
          d: origin?.d ?? null,
          sample: origin?.sample ?? null,
          reason: reset
            ? "异步清零"
            : q === 2
              ? "争用或采样冲突"
              : !origin
                ? "初态或反馈传播"
                : stage === "S"
                  ? rising && dead >= 0
                    ? "上升沿捕获"
                    : "主级传播至从级"
                  : r[stage].input
                    ? "透明传输"
                    : "内部传播",
        });
      }
    }
  }
  const recovery =
    !!p.reset &&
    edges.some(
      (e, j) =>
        (p.ff ? j % 2 === 0 : j % 2 === 1) &&
        Math.abs(e - p.release) <= 50 * ps + 1e-21,
    );
  return {
    shots,
    times,
    changes,
    data,
    end,
    gap,
    transfer,
    recovery,
    conflict: shots.some((s) => stages.some((k) => s[k].conflict)),
    floating: shots.some((s) => stages.some((k) => s[k].float)),
    circuit: latchCircuit(p, clk, bit),
    at: (a: number) => shots[atIndex(times, a)],
  };
}
