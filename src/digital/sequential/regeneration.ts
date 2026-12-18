import type { Params } from "../../studio/types";
import { bisect, dc, pass, rk4 } from "../mos";
import { cmosDC } from "../front/dc";
import { Netlist } from "./circuit";
import {
  ps,
  ns,
  fF,
  reached,
  timeline,
  requireNonnegative,
  requirePositive,
} from "./time";

export const pairDefaults: Params = {
  vdd: 1.2,
  vt: 0.4,
  vtp: 0.4,
  bn: 200e-6,
  bp: 200e-6,
  cl: 10 * fF,
  ratio: 1,
  q0: 0.61,
  qb0: 0.59,
  mismatch: 0,
  leak: 0,
  lambda: 0,
  pulseQ: 0,
  pulseB: 0,
  start: 50 * ps,
  width: 35 * ps,
  duration: 1.6 * ns,
};
export function devicePair(p: Params, second = false) {
  return {
    bn: p.bn * (second ? 1 : 1 + p.mismatch),
    bp: p.bp,
    vdd: p.vdd,
    vt: p.vt,
    vtp: p.vtp,
    lambda: p.lambda,
  };
}
export function invState(p: Params, vin: number, vout: number, second = false) {
  const spec = devicePair(p, second);
  const n = pass("n", vin, vout, 0, 0, spec.bn, p.vt, { lambda: p.lambda }),
    up = pass("p", vin, p.vdd, vout, p.vdd, p.bp, p.vtp, { lambda: p.lambda });
  const gLeak = p.leak / p.vdd;
  const leak = vout * gLeak;
  return {
    up,
    n,
    leak,
    net: up.i - n.i - leak,
    gm: n.gm + up.gm,
    go: n.gds + up.gds + gLeak,
  };
}
export function pairCircuit(p: Params) {
  return new Netlist(p.vdd)
    .node("Q", p.cl, p.q0)
    .node("QB", p.cl * p.ratio, p.qb0)
    .inv("I1", "QB", "Q", p.bn * (1 + p.mismatch), p.bp)
    .inv("I2", "Q", "QB", p.bn, p.bp).circuit;
}
function pulse(p: Params, t: number) {
  return reached(t, p.start) && !reached(t, p.start + p.width);
}

/** Two KCLs. Pulses are rectangular current sources. If a rail is crossed, stop
 * before claiming results that would require diode or oxide models. */
export function regenerate(input: Params = {}, stepScale = 1) {
  const p = { ...pairDefaults, ...input };
  requirePositive(
    p.vdd,
    p.cl,
    p.ratio,
    p.duration,
    p.bn,
    p.bp,
    1 + p.mismatch,
    stepScale,
  );
  requireNonnegative(
    p.start,
    p.width,
    p.leak,
    p.lambda,
    p.q0,
    p.qb0,
    p.vt,
    p.vtp,
  );
  if (Math.max(p.q0, p.qb0) > p.vdd)
    throw new RangeError("初始电压超出电源范围");
  const times = timeline(0, p.duration, 300, p.start, p.start + p.width);
  const g =
    (p.bn * (1 + Math.abs(p.mismatch)) + p.bp) *
      p.vdd *
      (1 + p.lambda * p.vdd) +
    p.leak / p.vdd;
  const maxStep = (stepScale * 0.24 * Math.min(p.cl, p.cl * p.ratio)) / g;
  const x = [0],
    q = [p.q0],
    qb = [p.qb0];
  let pair = [p.q0, p.qb0],
    stop = "",
    iterations = 0;
  outer: for (let i = 1; i < times.length; i++) {
    const start = times[i - 1],
      end = times[i],
      on = pulse(p, (start + end) / 2);
    const count = Math.ceil((end - start) / maxStep);
    for (let j = 0; j < count; j++) {
      if (++iterations > 50000) {
        stop = "时间尺度相差过大，请缩短观察窗或减小电容比";
        break outer;
      }
      const dt = (end - start) / count;
      const v = rk4(pair, start + j * dt, dt, (_, s) => [
        (invState(p, s[1], s[0]).net + (on ? p.pulseQ : 0)) / p.cl,
        (invState(p, s[0], s[1], true).net + (on ? p.pulseB : 0)) /
          (p.cl * p.ratio),
      ]);
      if (v.some((a) => a < 0 || a > p.vdd || !Number.isFinite(a))) {
        stop = "扰动把节点推到电源轨外，已在越界前停止。此模型未含结二极管。";
        break outer;
      }
      pair = v;
    }
    x.push(end);
    q.push(pair[0]);
    qb.push(pair[1]);
  }
  return {
    x,
    q,
    qb,
    stop,
    iterations,
    at(index: number) {
      const active = pulse(p, x[index]);
      return {
        one: invState(p, qb[index], q[index]),
        two: invState(p, q[index], qb[index], true),
        iq: active ? p.pulseQ : 0,
        ib: active ? p.pulseB : 0,
      };
    },
  };
}

type Point = {
  q: number;
  qb: number;
  lambda: number;
  gm: number;
  go: number;
  residual: number;
};
/** Solve both currents, including at the non-unique double-saturation VTC.
 * A nested transfer curve function would choose an arbitrary point on that branch.
 */
export function equilibrium(p: Params, q: number, qb: number): Point | null {
  for (let j = 0; j < 28; j++) {
    const a = invState(p, qb, q),
      b = invState(p, q, qb, true),
      det = a.go * b.go - a.gm * b.gm;
    if (!Number.isFinite(det) || Math.abs(det) < 1e-38) return null;
    const residual = Math.max(Math.abs(a.net), Math.abs(b.net));
    if (residual < 1e-17) {
      const k = a.go / p.cl,
        l = b.go / (p.cl * p.ratio),
        gain = (a.gm * b.gm) / p.cl ** 2 / p.ratio;
      return {
        q,
        qb,
        residual,
        lambda: (Math.sqrt((k - l) ** 2 + 4 * gain) - k - l) / 2,
        gm: a.gm,
        go: a.go,
      };
    }
    const dq = (a.net * b.go - a.gm * b.net) / det,
      dqb = (a.go * b.net - a.net * b.gm) / det;
    let scale = 1;
    while (
      scale > 1e-7 &&
      (q + scale * dq < 0 ||
        q + scale * dq > p.vdd ||
        qb + scale * dqb < 0 ||
        qb + scale * dqb > p.vdd)
    )
      scale /= 2;
    if (scale <= 1e-7) return null;
    q += scale * dq;
    qb += scale * dqb;
  }
  return null;
}

export function pairOperating(input: Params = {}) {
  const p = { ...pairDefaults, ...input };
  const mid = (second: boolean) =>
    bisect((v) => invState(p, v, v, second).net, 0, p.vdd, 1e-14);
  const m1 = mid(false),
    m2 = mid(true);
  const points: Point[] = [];
  for (const [q, qb] of [
    [0, p.vdd],
    [p.vdd, 0],
    [m2, m1],
    [0.5 * p.vdd, 0.5 * p.vdd],
  ]) {
    const r = equilibrium(p, q, qb);
    if (
      r &&
      !points.some((a) => Math.abs(a.q - r.q) + Math.abs(a.qb - r.qb) < 1e-6)
    )
      points.push(r);
  }
  const saddle = points.find((a) => a.lambda > 0) ?? null;
  const tau = saddle ? 1 / saddle.lambda : null;
  const sweep = (second: boolean) => {
    const vin: number[] = [],
      vout: number[] = [];
    const spec = devicePair(p, second);
    const m = second ? m2 : m1;
    for (const x of timeline(0, p.vdd, 160, m, m - 0.0001, m + 0.0001)) {
      const r = p.leak
        ? dc((v) => invState(p, x, v, second).net, 0, p.vdd)
        : cmosDC(spec, x);
      if (!r.valid) {
        vin.push(x);
        vout.push(NaN);
      } else {
        vin.push(x);
        vout.push(r.hi);
        if (!r.unique) {
          vin.push(x);
          vout.push(r.lo);
        }
      }
    }
    return { vin, vout };
  };
  const first = sweep(false),
    second = p.mismatch ? sweep(true) : first;
  return {
    saddle,
    points: points.sort((a, b) => a.q - b.q),
    first,
    second,
    tau,
    decade: tau ? tau * Math.LN10 : null,
  };
}
