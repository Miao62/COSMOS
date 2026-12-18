import type { Params } from "../../studio/types";
import { pass, rk4 } from "../mos";
import { peCircuit, peDefaults } from "./pe";
import { pairRC } from "./rc";
import { fF, ps, timeline, requirePositive, requireNonnegative } from "./time";

export const sharingDefaults: Params = {
  ...peDefaults,
  x0: 0.8,
  u0: 0,
  cu: 5 * fF,
  b: 0,
  vt: 0.4,
  bn: 200e-6,
  mos: 0,
  keeper: 0,
  rk: 60e3,
  internal: 0,
  vm: 0.6,
  leak: 0,
  disturbX: 0,
  disturbU: 0,
  duration: 120 * ps,
};
export const keeperDefaults: Params = {
  vdd: 1.2,
  cl: 20 * fF,
  rpd: 6e3,
  rk: 60e3,
  vm: 0.6,
  keeper: 1,
  discharge: 1,
  leak: 0,
  duration: 420 * ps,
};

export function keeper(input: Params = {}) {
  const p = { ...keeperDefaults, ...input };
  requirePositive(p.vdd, p.vm, p.cl, p.rk, p.rpd, p.duration);
  requireNonnegative(p.leak);
  if (p.vm >= p.vdd) throw new RangeError("反相器阈值应小于 VDD");
  const gk = p.keeper ? 1 / p.rk : 0,
    gLoad = (p.discharge ? 1 / p.rpd : 0) + p.leak / p.vdd;
  const g = gk + gLoad;
  const eq = g ? (p.vdd * gk) / g : p.vdd,
    tau = g ? p.cl / g : Infinity;
  const distance = p.vm - eq;
  const tOff =
    distance > 1e-14 * p.vdd
      ? tau * Math.log((p.vdd - eq) / distance)
      : Infinity;
  const after = gLoad ? p.cl / gLoad : Infinity;
  const base = after * Math.log(p.vdd / p.vm);
  function at(t: number) {
    const x =
      t < tOff
        ? eq + (p.vdd - eq) * Math.exp(-t / tau)
        : p.vm * Math.exp(-(t - tOff) / after);
    const on = !!p.keeper && t < tOff;
    const iK = on ? (p.vdd - x) * gk : 0;
    const iDown = p.discharge ? x / p.rpd : 0;
    const tK = Math.min(t, tOff);
    const qk = gk ? (p.vdd - eq) * gk * (tK + tau * Math.expm1(-tK / tau)) : 0;
    return {
      x,
      on,
      iK,
      iDown,
      iLeak: (x * p.leak) / p.vdd,
      qk,
      energy: p.vdd * qk,
    };
  }
  return {
    eq,
    tau,
    tOff,
    after,
    base,
    at,
    asymptotic: Math.abs(distance) <= 1e-14 * p.vdd,
    succeeded: p.discharge ? tOff <= p.duration : at(p.duration).x > p.vm,
  };
}

export function sharingCircuit(p: Params) {
  const net = peCircuit(
    p,
    (t) => t >= 0,
    (t) => +(t >= 0),
    () => 0,
  );
  if (p.internal) net.fet("PU", "p", "φ", "U", "VDD");
  net.inv("IX", "X", "Y");
  if (p.keeper) net.fet("Pkeep", "p", "Y", "X", "VDD");
  return net.circuit;
}

/** Alternate phase view before the independently imposed evaluation IC.
 * Both data switches are open. PK joins the precharge pull-up when X > VM.
 * PU, when fitted, has the same on resistance as the main precharger. */
export function prechargeWindow(p: Params) {
  const { cl, vm, vdd } = p,
    cu = p.cu ?? 0,
    R = p.rpre ?? 1000;
  requirePositive(cl, vdd, vm, R);
  const g = 1 / R,
    leak = p.leak / vdd,
    gk = p.keeper ? 1 / p.rk : 0;
  const target = (vdd * g) / (g + leak),
    tau = cl / (g + leak);
  const tTrip = target > vm ? tau * Math.log(target / (target - vm)) : Infinity;
  const after = (vdd * (g + gk)) / (g + gk + leak),
    tauK = cl / (g + gk + leak);
  const duration = 8 * R * Math.max(cl, cu);
  const at = (t: number) => {
    const dt = duration + t,
      active = dt > tTrip;
    const x = active
      ? after + (vm - after) * Math.exp(-(dt - tTrip) / tauK)
      : target * -Math.expm1(-dt / tau);
    const u0 = p.u0 ?? 0;
    const u =
      cu && p.internal ? vdd + (u0 - vdd) * Math.exp(-dt / (R * cu)) : u0;
    return {
      x,
      u,
      f: null,
      phi: false,
      a: false,
      b: false,
      iPre: (vdd - x) * g,
      iA: 0,
      iB: 0,
      iK: active ? gk * (vdd - x) : 0,
      iU: p.internal ? (vdd - u) * g : 0,
      leak: leak * x,
      inv: true,
      y: +(x <= vm),
      pu: !!p.internal,
      pk: !!p.keeper,
      active,
    };
  };
  return { at, duration, tTrip: tTrip - duration };
}

/** Integrate all transfers including the two external charge counters.
 * For the ideal isolated R case use the exact two-node kernel, for nonlinear
 * pass gates or feedback split at the feedback trip event. */
export function sharing(input: Params = {}, stepScale = 1) {
  const p = { ...sharingDefaults, ...input };
  const { vdd, cl: cx, cu, ra, rk, vm } = p;
  requirePositive(vdd, cx, cu, ra, rk, vm, p.bn, p.duration, stepScale);
  requireNonnegative(p.leak, p.vt);
  if (vm >= vdd) throw new RangeError("反相器阈值应小于 VDD");
  const x0 = p.x0 - p.disturbX,
    u0 = (p.internal ? vdd : p.u0) - p.disturbU;
  if (Math.min(x0, u0) < 0 || Math.max(x0, u0) > vdd)
    throw new RangeError("扰动后电压超出电源范围");
  const q0 = x0 * cx + u0 * cu,
    eq = q0 / (cx + cu),
    tau = (ra * cx * cu) / (cx + cu);
  const cap = Math.max(0, vdd - p.vt);
  const limit = p.mos ? Math.max(Math.min(u0, x0), Math.min(eq, cap)) : eq;
  const xFinal = x0 >= u0 ? (q0 - cu * limit) / cx : limit;
  const uFinal = x0 >= u0 ? limit : (q0 - cx * limit) / cu;
  const times = timeline(0, p.duration, 250, tau, 2 * tau, 5 * tau, 10 * tau);
  let y = [x0, u0, 0, 0],
    on = !!p.keeper && x0 > vm,
    trip: number | null = null;
  const states = [y],
    active = [on];
  function currents(s: number[], enabled: boolean) {
    const [x, u] = s;
    const m = pass("n", vdd, x, u, 0, p.bn, p.vt);
    const iA = p.mos ? m.i : (x - u) / ra,
      iK = enabled ? (vdd - x) / rk : 0,
      iLeak = (p.leak * x) / vdd;
    return { m, iA, iK, iLeak };
  }
  function segment(start: number[], dt: number, enabled: boolean) {
    const [x, u, qk, ql] = start;
    if (!p.mos) {
      const r = pairRC(
        { x, u },
        {
          cx,
          cu,
          link: 1 / ra,
          up: enabled ? 1 / rk : 0,
          down: p.leak / vdd,
          uUp: 0,
          uDown: 0,
          vdd,
        },
      )(dt);
      return [
        r.x,
        r.u,
        qk + (enabled ? (vdd * dt - r.ix) / rk : 0),
        ql + (r.ix * p.leak) / vdd,
      ];
    }
    return rk4(start, 0, dt, (_, s) => {
      const c = currents(s, enabled);
      return [(c.iK - c.iA - c.iLeak) / cx, c.iA / cu, c.iK, c.iLeak];
    });
  }
  const maxStep =
    (stepScale * 0.24) /
    ((p.mos ? p.bn * vdd : 1 / ra) * (1 / cx + 1 / cu) +
      ((p.keeper ? 1 / rk : 0) + p.leak / vdd) / cx);
  let count = 0;
  for (let j = 1; j < times.length; j++) {
    const length = times[j] - times[j - 1];
    const n = p.mos || p.keeper ? Math.max(1, Math.ceil(length / maxStep)) : 1;
    if ((count += n) > 100000)
      throw new RangeError("时间尺度相差过大，请缩短观察窗或增加电容");
    const dt = length / n;
    for (let k = 0; k < n; k++) {
      let next = segment(y, dt, on);
      if (p.keeper && next[0] > vm !== on) {
        let lo = 0,
          hi = dt;
        for (let i = 0; i < 36; i++) {
          const mid = (lo + hi) * 0.5;
          if (segment(y, mid, on)[0] > vm === on) lo = mid;
          else hi = mid;
        }
        const cut = segment(y, hi, on);
        trip ??= times[j - 1] + k * dt + hi;
        on = !on;
        next = segment(cut, dt - hi, on);
      }
      y = next;
    }
    states.push(y);
    active.push(on);
  }
  function at(j: number) {
    const [x, u, qk, ql] = states[j],
      total = x * cx + u * cu;
    return {
      x,
      u,
      qk,
      ql,
      total,
      error: total - q0 - qk + ql,
      enabled: active[j],
      ...currents(states[j], active[j]),
    };
  }
  return {
    times,
    at,
    trip: trip as number | null,
    x0,
    u0,
    q0,
    eq,
    tau,
    xFinal,
    uFinal,
    min: Math.min(...states.map((v) => v[0])),
    last: at(times.length - 1),
    circuit: sharingCircuit({ ...p, x0, u0 }),
  };
}
