import type { Params } from "../../studio/types";
import type { OperatingPoint } from "../operating";
import { operating } from "../operating";
import { forward, finiteZero, twoStage } from "../network";
import { assessLoop } from "../loop";
import { rootsChecked } from "../polynomial";
import {
  TAU,
  abs,
  add,
  at,
  c,
  dc,
  div,
  grid,
  jw,
  mul,
  scale,
  sub,
  tf,
} from "../../spectral/math";

export const zeroResistance = (o: OperatingPoint, multiple: number) =>
  multiple / o.gm2;
export const cancelResistance = (o: OperatingPoint, cc: number) =>
  cc > 0 ? zeroResistance(o, 1 + o.cout / cc) : NaN;
export const resistanceStops = (o: OperatingPoint) => [
  0,
  zeroResistance(o, 1),
  zeroResistance(o, 2),
];

/** Snap a single slider edit only. The physical resistor never tracks gm2 or CL. */
export function snapAdjustment(before: Params, edits: Params): Params {
  const p = { ...before, ...edits };
  if (
    Object.keys(edits).length !== 1 ||
    !("rz" in edits) ||
    !p.cc ||
    p.topo !== 4 ||
    p.stSnap === 0
  )
    return p;
  const o = operating(p);
  if (!o.valid) return p;
  const n = p.rz * o.gm2;
  const m = Math.round(n);
  // Let arrow-key increments escape the current detent.
  if (
    m >= 0 &&
    m <= 2 &&
    Math.abs(n - m) <= 0.025 &&
    Math.abs(before.rz * o.gm2 - m) > 1e-9
  )
    p.rz = m / o.gm2;
  return p;
}

/** AC test current components use the same error phasor and node pair as the
 * coupled system. iEA and iAE point in opposite directions. Their difference
 * is the single physical series-branch current, never the sum of magnitudes. */
export function millerCurrents(
  p: Params,
  o: OperatingPoint,
  f: number,
  amplitude = 1e-3,
) {
  const s = jw(f),
    X = add(c(1 / o.r1), scale(s, o.c1)),
    Y = add(c(1 / o.r2), scale(s, o.cout));
  const Yc = div(scale(s, p.cc), add(c(1), scale(s, p.cc * p.rz)));
  const det = add(mul(X, Y), mul(Yc, add(add(X, Y), c(o.gm2))));
  const tau = 1 / (TAU * o.fMirror);
  const mirror = p.mirrorPole ? at(tf([1, 0.5 * tau], [1, tau]), f) : c(1);
  const drive = scale(mirror, o.gm1 * amplitude);
  const ve = div(mul(drive, scale(add(Y, Yc), -1)), det);
  const vo = div(mul(drive, sub(c(o.gm2), Yc)), det);
  const iEA = mul(Yc, ve),
    iAE = mul(Yc, vo);
  return { ve, vo, Yc, iEA, iAE, iBranch: sub(iEA, iAE), drive };
}

export function millerEstimates(p: Params, o: OperatingPoint, unity: number) {
  const approximate = p.cc > 0;
  const ce = o.c1 + (1 + o.gm2 * o.r2) * p.cc;
  const fp1 = 1 / (TAU * o.r1 * ce),
    fu = approximate ? o.gm1 / (TAU * p.cc) : NaN,
    wp2 = approximate ? o.gm2 / o.cout : NaN;
  const coupled = twoStage(o.gm1, o.gm2, o.r1, o.r2, o.c1, o.cout, p.cc, p.rz);
  // Internal mirror poles belong to the full A(s), not the two-node estimate.
  const poles = rootsChecked(coupled.d).sort((a, b) => abs(a) - abs(b));
  const fp = abs(poles[0]) / TAU,
    w2 = abs(poles[1]);
  const error = (estimate: number, actual: number) =>
    100 * (estimate / actual - 1);
  const zero = finiteZero(o.gm2, p.cc, p.rz);
  return {
    ce,
    zero,
    fp1,
    fu,
    wp2,
    fp,
    w2,
    unity,
    zeroVsPole: zero < 0 ? abs(c(zero)) / w2 : NaN,
    complex: poles.some((z) => Math.abs(z.im) > 1e-7 * abs(z)),
    ep1: error(fp1, fp),
    eu: error(fu, unity),
    ep2: error(wp2, w2),
  };
}

export function loadSweep(p: Params, count = 75) {
  const xs = [
    ...new Set([
      ...grid(Math.min(0.2e-12, p.cl), Math.max(50e-12, p.cl), count),
      p.cl,
    ]),
  ].sort((a, b) => a - b);
  const calculate = (topo: number, cl: number) => {
    // One capacitor per output throughout, even if the shared OTA uses
    // a differential bridge. Report that conversion in the experiment.
    const params = {
      ...p,
      topo,
      crossLoad: 0,
      cl,
      mirrorPole: topo === 0 ? 1 : p.mirrorPole,
    };
    const op = operating(params);
    const l = op.valid ? assessLoop(forward(params, op), p.beta) : undefined;
    const failed = !l || l.state === "invalid";
    return {
      pm: failed ? NaN : l.pm,
      gx: failed ? NaN : l.gx,
      bw: failed ? NaN : l.bw,
      fp: failed ? NaN : op.fp,
      a0: failed ? NaN : dc(l.A),
      stable: !!l?.stable,
      reason: op.reason || l?.status || "工作点无效",
    };
  };
  const single = xs.map((cl) => calculate(p.stCompare ? 2 : 0, cl)),
    miller = xs.map((cl) => calculate(4, cl));
  const k = xs.indexOf(p.cl);
  return { xs, single, miller, k };
}
