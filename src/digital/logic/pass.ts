import { pass, rk4, bisect } from "../mos";
import { fF, ps } from "./stack";
import type { Params } from "../../studio/types";

export const passDefaults: Params = {
  kind: 0,
  vdd: 1.2,
  vt: 0.4,
  vtp: 0.4,
  bn: 200e-6,
  bp: 200e-6,
  cl: 10 * fF,
  d: 1.2,
  en: 1.2,
  second: 1.2,
  x0: 0,
  m0: 0,
  ratio: 1,
  gamma: 0.4,
  body: 0,
  span: 1,
};
export function passEdit(p: Params, edits: Params) {
  const out = { ...p, ...edits };
  if ("vdd" in edits)
    for (const k of ["d", "en", "x0", "second", "m0"])
      if (!(k in edits))
        out[k] = p[k] === p.vdd ? out.vdd : Math.min(out.vdd, p[k]);
  return out;
}
export function passAt(p: Params, x: number, m = 0) {
  const { kind, vdd: V, d, en } = p,
    o = { gamma: p.body ? p.gamma : 0 };
  const g = V - en;
  const n = pass("n", en, d, kind === 2 ? m : x, 0, p.bn, p.vt, o);
  const s = pass("n", p.second, m, x, 0, p.bn, p.vt, o);
  const a = pass("p", g, d, x, V, p.bp, p.vtp, o);
  const i = kind === 0 ? n.i : kind === 1 ? a.i : kind === 2 ? s.i : n.i + a.i;
  return { n, s, a, i, im: kind === 2 ? n.i - s.i : 0 };
}
export function limitHigh(gate: number, p: Params) {
  if (gate <= p.vt) return 0;
  const g = p.body ? p.gamma : 0;
  return bisect(
    (x) => gate - x - p.vt - g * (Math.sqrt(0.6 + x) - Math.sqrt(0.6)),
    0,
    gate,
  );
}
// This is the limit from a discharged node. A disconnected, precharged
// capacitor can remain ABOVE that limit.
export function passCap(p: Params) {
  if (p.kind === 1) return p.en > p.vtp ? p.vdd : NaN;
  if (p.kind === 3 && p.en > p.vtp) return p.vdd;
  return Math.min(
    limitHigh(p.en, p),
    p.kind === 2 ? limitHigh(p.second, p) : p.vdd,
  );
}
export function localResistance(p: Params, x: number, kind = p.kind) {
  const v = p.vdd;
  const a = pass("n", p.en, x, x, 0, p.bn, p.vt, {
    gamma: p.body ? p.gamma : 0,
  });
  const b = pass("p", v - p.en, x, x, v, p.bp, p.vtp, {
    gamma: p.body ? p.gamma : 0,
  });
  const g =
    kind === 0 ? a.gds : kind === 1 ? b.gds : kind === 3 ? a.gds + b.gds : 0;
  return g > 0 ? 1 / g : Infinity;
}
export function weakHigh(t: number, p: Params = passDefaults) {
  const u = p.en - p.vt,
    delta = u - p.x0;
  return u - delta / (1 + (p.bn * delta * t) / (2 * p.cl));
}
export function crossing(t: number[], y: number[], target: number) {
  for (let i = 0; i < t.length; i++) {
    if (y[i] === target) return t[i];
    if (i > 0 && (y[i] - target) * (y[i - 1] - target) < 0)
      return (
        t[i - 1] + ((t[i] - t[i - 1]) * (target - y[i - 1])) / (y[i] - y[i - 1])
      );
  }
  return NaN;
}

export function passResponse(p: Params = passDefaults, res = 601, refine = 1) {
  const { vdd: V, cl, ratio: r, kind } = p;
  if (
    !(V > 0 && cl > 0 && r > 0 && p.bn > 0 && p.bp > 0 && p.span > 0) ||
    [p.en, p.x0, p.d, p.second, p.m0].some((v) => v < 0 || v > V)
  )
    throw Error("电压需在电源轨内，电容与 β 必须为正");
  const factor = kind === 2 ? 2 : 1;
  const conduct = (kind === 1 ? p.bp : kind === 3 ? p.bn + p.bp : p.bn) * V;
  const base = cl / conduct;
  // Fix the physical time span before sampling. Smaller steps use identical
  // observation times; rate control in the UI never changes the solution.
  const end = base * 48 * factor * p.span;
  const safe = (0.55 * base * (kind === 2 ? Math.min(1, r) / 2 : 1)) / refine;
  let state = [p.x0, p.m0],
    time = 0;
  const derivative = (_: number, [x, m]: number[]) => {
    const v = passAt(p, x, m);
    return [v.i / cl, v.im / (cl * r)];
  };
  const rows = Array.from({ length: res }, (_, j) => {
    // denser early samples retain the saturation-to-triode boundary
    const t = end * (j / (res - 1)) ** 1.5;
    const count = Math.ceil((t - time) / safe),
      dt = count ? (t - time) / count : 0;
    for (let k = 0; k < count; k++)
      state = rk4(state, time + k * dt, dt, derivative);
    time = t;
    const [x, m] = state;
    if (
      !Number.isFinite(x + m) ||
      x < -1e-6 ||
      x > V + 1e-6 ||
      m < -1e-6 ||
      m > V + 1e-6
    )
      throw Error("数值超出电源轨，请检查积分条件");
    return { x, m, t, ...passAt(p, x, m) };
  });
  const t = rows.map((v) => v.t),
    x = rows.map((v) => v.x);
  return {
    rows,
    t,
    x,
    end,
    limit: passCap(p),
    at: (v: number) => crossing(t, x, v),
  };
}

export const muxDefaults: Params = {
  a: 0,
  b: 1,
  s: 1,
  external: 0,
  xor: 0,
  vdd: 1.2,
  vt: 0.4,
  vtp: 0.4,
  bn: 200e-6,
  bp: 200e-6,
  cl: 10 * fF,
  shift: 0,
  edge: 80 * ps,
};
export function muxState(p: Params, t = Infinity) {
  // Positive skew implements break-before-make. Negative means overlap.
  const before = t < p.edge + Math.max(0, -p.shift),
    after = t >= p.edge + Math.max(0, p.shift);
  const en0 = p.s ? before : after,
    en1 = p.s ? after : before;
  const d0 = p.a * p.vdd,
    d1 = (p.xor ? 1 - p.a : p.b) * p.vdd;
  const expected = p.s ? d1 : d0;
  const fight = en0 && en1 && d0 !== d1,
    float = !en0 && !en1;
  return {
    en0,
    en1,
    d0,
    d1,
    expected,
    fight,
    float,
    count: 4 + 2 * Number(!p.external) + 2 * Number(!!p.xor),
  };
}
export function muxResponse(p: Params = muxDefaults) {
  const { cl, vdd: V, bn, bp, edge, shift } = p;
  if (!(cl > 0 && V > 0 && bn > 0 && bp > 0))
    throw Error("检查负载、电源及器件参数");
  const initial = muxState(p, -1),
    tau = cl / ((bn + bp) * V),
    safe = 0.24 * tau;
  function currents(t: number, x: number) {
    const cfg = muxState(p, t);
    const tg = (d: number) =>
      pass("n", V, d, x, 0, bn, p.vt).i + pass("p", 0, d, x, V, bp, p.vtp).i;
    const i0 = cfg.en0 ? tg(cfg.d0) : 0,
      i1 = cfg.en1 ? tg(cfg.d1) : 0;
    return { ...cfg, i0, i1, i: i0 + i1 };
  }
  const ready = edge + Math.abs(shift),
    end = ready + 24 * tau;
  const times = [
    ...new Set([
      0,
      edge,
      ready,
      end,
      ...Array.from({ length: 481 }, (_, i) => (i * end) / 480),
    ]),
  ].sort((a, b) => a - b);
  let y = initial.en0 ? initial.d0 : initial.d1,
    t0 = 0;
  const rows = times.map((t) => {
    const n = Math.ceil((t - t0) / safe),
      dt = n ? (t - t0) / n : 0;
    const mid = (t + t0) / 2;
    // Evaluate within a single switch interval (no RK endpoint from the next interval).
    for (let k = 0; k < n; k++)
      y = rk4([y], 0, dt, (_, v) => [currents(mid, v[0]).i / cl])[0];
    t0 = t;
    return { t, y, ...currents(t, y) };
  });
  const t50 = crossing(
    times,
    rows.map((v) => v.y),
    V / 2,
  );
  return { rows, t: times, end, ready, delay: t50 - edge, initial };
}
