import type { Params } from "../../studio/types";
import { abs, grid, TAU } from "../../spectral/math";
import { operating, type OperatingPoint } from "../operating";
import { assessLoop } from "../loop";
import { forward } from "../network";
import { outputLimits } from "./quality";

export type SlewOptions = {
  amplitude?: number;
  span?: number;
  count?: number;
  band?: number;
  refine?: number;
};
const bound = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));
const clip = (x: number, a: number) => bound(x, -a, a);
const region = (x: number, a: number) => (x > a ? 1 : x < -a ? -1 : 0);

// Signals are increments around the quiescent point. For a balanced output,
// solve one side, use the full differential signal for the feedback error.
// Stage 1 and the PMOS common source stage each invert in the two-stage case.
// A finite series Rz uses a capacitor state, not a fitted effective load.
export function slewStep(
  p: Params,
  o: OperatingPoint = operating(p),
  options: SlewOptions = {},
) {
  const amp = options.amplitude ?? p.stepV,
    band = options.band ?? p.errDyn;
  const requested = bound(Math.round(options.count ?? 481), 9, 6001);
  const refine = bound(Math.round(options.refine ?? 1), 1, 12);
  const limits = outputLimits(p, o),
    k = limits.factor;
  const loop = o.valid ? assessLoop(forward(p, o), p.beta) : undefined;
  const stable = !!loop?.stable;
  const valid =
    o.valid &&
    [amp, band, p.beta].every(Number.isFinite) &&
    band > 0 &&
    band < 1 &&
    p.beta >= 0;
  const goal = valid ? (amp * o.a0) / (1 + p.beta * o.a0) : NaN;
  const final = stable && valid ? goal : NaN;
  const rs = loop?.poles ?? [];
  const maxReal = Math.max(...rs.map((z) => z.re));
  const fast = Math.max(...rs.map(abs), 1);
  const oscillation = Math.max(...rs.map((z) => Math.abs(z.im)), 0);
  const decay = stable && maxReal < 0 ? -1 / maxReal : 0;
  const factor = Math.max(9, 4 - Math.log(band));
  const reach = Math.abs(goal) / (k * limits.positive);
  const period = oscillation ? TAU / oscillation : Infinity;
  const scale = stable
    ? factor * decay + Math.min(reach, p.vdd / limits.positive)
    : Math.min(maxReal > 0 ? 5 / maxReal : Infinity, 7 * period);
  const span =
    options.span && options.span > 0
      ? options.span
      : valid && Number.isFinite(scale) && scale > 0
        ? scale
        : 1e-6;
  const n = Math.min(
    6001,
    Math.max(requested, 1 + Math.ceil((14 * span) / period)),
  );
  const enough = span / period <= n / 6;
  const t = grid(0, span, n, false);
  if (span * fast > 50 && n >= 61) {
    const q = Math.floor(n / 7),
      b = span / (n - q);
    const first = grid(Math.min(1 / (100 * fast), b * 0.001), b, q);
    t.splice(0, t.length, 0, ...first, ...grid(2 * b, span, n - q - 1, false));
  }
  const y: number[] = [],
    nodeE: number[] = [],
    i1: number[] = [],
    i2: number[] = [],
    ic: number[] = [],
    current: number[] = [];
  const limited: boolean[] = [],
    clipped: boolean[] = [],
    firstLimited: boolean[] = [],
    secondLimited: boolean[] = [];
  const events: number[] = [0];
  const limit1 = limits.current,
    limit2 = o.i2,
    sign = o.two ? -1 : 1;
  const hasMirror = !!p.mirrorPole && (o.two || p.topo === 0);
  const pole = hasMirror ? o.fMirror : o.folded || o.telescope ? o.fX : 0;
  const direct = hasMirror ? 0.5 : 0;
  const cc = o.two ? p.cc : 0;
  const left = o.differential ? -o.swing / 2 : o.vmin - o.ocm;
  const right = o.differential ? o.swing / 2 : o.vmax - o.ocm;
  const lo = left <= 0 ? left : -Math.max(0, o.ocm),
    hi = right >= 0 ? right : Math.max(0, p.vdd - o.ocm);
  const elo = Math.min(0, Math.max(0, o.vp + o.vov) - o.nodeE);
  const ehi = Math.max(0, p.vdd - o.vovP - o.nodeE);
  let a = 0,
    e = 0,
    vc = 0,
    lag = 0,
    icomp = 0;
  const drive1 = (x: number) => (sign * o.gm1 * (amp - p.beta * k * x)) / k;
  const drive2 = (x: number) => -o.gm2 * x;
  let peak = 0,
    peakRatio = -Infinity,
    rise10 = NaN,
    rise90 = NaN,
    lastOutside = NaN;
  let anyLimit = false,
    anyClip = false,
    clippedAt = Infinity,
    limitEnd = NaN;
  let stepCount = 0,
    previousTime = 0;
  function record(index: number, l1: boolean, l2: boolean, rail: boolean) {
    const u = clip(drive1(a), limit1);
    const one = pole ? direct * u + (1 - direct) * lag : u;
    const two = clip(drive2(e), limit2);
    y.push(valid ? k * a : NaN);
    nodeE.push(valid && o.two ? e : NaN);
    i1.push(valid ? one : NaN);
    i2.push(valid && o.two ? two : NaN);
    ic.push(valid ? icomp : NaN);
    const net = (o.two ? two + icomp : one) - a / o.rout;
    // At a hard compliance edge excess current is diverted by the unclipped
    // device model's missing region. The clamped capacitor stops charging.
    const blocked =
      (a >= hi - 1e-13 && net > 0) || (a <= lo + 1e-13 && net < 0);
    current.push(valid ? (blocked ? 0 : net) : NaN);
    firstLimited.push(l1);
    secondLimited.push(l2);
    limited.push(l1 || l2);
    clipped.push(rail);
    if (
      index > 0 &&
      (limited[index] !== limited[index - 1] || rail !== clipped[index - 1])
    )
      events.push(t[index]);
    if (l1 || l2) {
      anyLimit = true;
      limitEnd = t[index];
    }
    if (rail) {
      anyClip = true;
      clippedAt = Math.min(clippedAt, t[index]);
    }
  }
  if (valid && cc > 0 && p.rz === 0) {
    // With no Rz the direct compensation capacitor initially carries part
    // of stage one's current. Eliminate dE/dt and dA/dt at the rising edge.
    const startup = clip(drive1(0), limit1) * (pole ? direct : 1);
    icomp = (startup * cc * o.cout) / (o.c1 * o.cout + cc * (o.c1 + o.cout));
  }
  record(0, valid && Math.abs(drive1(0)) > limit1, false, false);
  for (let j = 1; j < t.length; j++) {
    let l1 = false,
      l2 = false,
      rail = false;
    const sub = Math.min(
      80,
      Math.max(
        4 * refine,
        Math.ceil(((t[j] - t[j - 1]) * 180 * refine) / period),
      ),
    );
    const dt = (t[j] - t[j - 1]) / sub;
    for (let h = 1; h <= sub && valid; h++) {
      // Implicit midpoint handles widely separated poles. Two backward Euler
      // start-up half-steps quench the unresolved fast pole of tiny Rz.
      const theta = stepCount++ < 2 ? 1 : 0.5;
      const d = dt * theta,
        den = o.cout / d,
        g = 1 / o.rout;
      const lagZ = TAU * pole * dt,
        dLag = pole ? -Math.expm1(-lagZ) : 1;
      const hold = pole ? ((1 - direct) * dLag) / lagZ : 0;
      const w = 1 - hold,
        history = hold * lag;
      let midA = a,
        midE = e,
        branch = 0;
      if (!o.two) {
        const b = (o.gm1 * amp) / k;
        midA = (den * a + history + w * b) / (den + g + w * o.gm1 * p.beta);
        const sat = region(drive1(midA), limit1);
        if (sat) {
          l1 = true;
          midA = (den * a + history + w * sat * limit1) / (den + g);
        }
      } else {
        const ce = o.c1 / d;
        // j = (Emid - Amid - Vc_old)/(Rz + θdt/Cc).
        const gc = cc > 0 ? cc / (d + p.rz * cc) : 0;
        const aa = ce + 1 / o.r1 + gc,
          dd = den + g + gc;
        let u = region(drive1(a), limit1),
          v = region(drive2(e), limit2);
        for (let z = 0; z < 8; z++) {
          const b = -gc - (u ? 0 : w * o.gm1 * p.beta),
            c = -gc + (v ? 0 : o.gm2);
          const y1 =
            ce * e + gc * vc + history + w * (u ? u * limit1 : -o.gm1 * amp);
          const y2 = den * a - gc * vc + v * limit2;
          const det = aa * dd - b * c;
          midE = (y1 * dd - b * y2) / det;
          midA = (aa * y2 - c * y1) / det;
          // Project an active rail before solving the remaining node.
          const lowE = e + theta * (elo - e),
            highE = e + theta * (ehi - e);
          const lowA = a + theta * (lo - a),
            highA = a + theta * (hi - a);
          if (midE < lowE || midE > highE) {
            midE = bound(midE, lowE, highE);
            midA = (y2 - c * midE) / dd;
          }
          if (midA < lowA || midA > highA) {
            midA = bound(midA, lowA, highA);
            midE = bound((y1 - b * midA) / aa, lowE, highE);
          }
          const nu = region(drive1(midA), limit1),
            nv = region(drive2(midE), limit2);
          if (nu === u && nv === v) break;
          u = nu;
          v = nv;
        }
        if (u) l1 = true;
        if (v) l2 = true;
        branch = gc * (midE - midA - vc);
      }
      const aOld = a;
      const nextA = a + (midA - a) / theta,
        nextE = e + (midE - e) / theta;
      a = bound(nextA, lo, hi);
      if (o.two) e = bound(nextE, elo, ehi);
      if (
        a <= lo + 1e-13 ||
        a >= hi - 1e-13 ||
        (o.two && (e <= elo + 1e-13 || e >= ehi - 1e-13))
      )
        rail = true;
      if (pole) lag += dLag * (clip(drive1(midA), limit1) - lag);
      icomp = branch;
      if (cc > 0) vc = p.rz ? vc + (dt * branch) / cc : e - a;
      const now = t[j - 1] + h * dt;
      if (stable && goal !== 0) {
        const before = (k * aOld) / goal,
          ratio = (k * a) / goal;
        const crossing = (v: number) =>
          previousTime + (dt * (v - before)) / (ratio - before);
        if (!Number.isFinite(rise10) && before < 0.1 && ratio >= 0.1)
          rise10 = crossing(0.1);
        if (!Number.isFinite(rise90) && before < 0.9 && ratio >= 0.9)
          rise90 = crossing(0.9);
        if (Math.abs(ratio - 1) > band) lastOutside = NaN;
        else if (Math.abs(before - 1) > band)
          lastOutside = crossing(before > 1 ? 1 + band : 1 - band);
        if (ratio > peakRatio) {
          peakRatio = ratio;
          peak = k * a;
        }
      }
      previousTime = now;
    }
    record(j, l1, l2, rail);
  }
  events.push(span);
  const resolved = valid && stable && enough;
  const settling =
    resolved && goal !== 0 && span >= decay * Math.max(3, -Math.log(band))
      ? lastOutside
      : NaN;
  return {
    t,
    y,
    nodeE,
    limited,
    clipped,
    i1,
    i2,
    ic,
    current,
    firstLimited,
    secondLimited,
    events,
    stable: stable && valid,
    valid,
    resolved,
    final,
    settling,
    rise: resolved ? rise90 - rise10 : NaN,
    peak: resolved && goal !== 0 ? peak : NaN,
    overshoot: resolved && goal !== 0 ? 100 * Math.max(0, peakRatio - 1) : NaN,
    anyLimit,
    anyClip,
    clippedAt,
    limitEnd,
    srPositive: limits.positive,
    srNegative: limits.negative,
    span,
    limits,
    lo: k * lo,
    hi: k * hi,
  };
}
