import type { Params } from "../../studio/types";
import { abs, dc, TAU, type TransferFunction } from "../../spectral/math";
import { operating } from "../operating";
import { forward } from "../network";
import { analyzeLoop, assessLoop, stepAnalysis } from "../loop";
import { factors, factorDefaults, singularFeedback } from "./factors";
import { otaDefaults } from "../design";

export const stabilityDefaults: Params = {
  stOverlay: 0,
  stManual: 0,
  stLo: 1e3,
  stHi: 1e9,
  stLimit: 0,
  stCompare: 0,
  stSnap: 1,
  stBuffer: 0,
};
export const independentDefaults: Params = {
  ...stabilityDefaults,
  ...factorDefaults,
  errDyn: 0.01,
  stepV: 0.01,
  targetPM: 62,
};
export function complete(values: Params, independent = false): Params {
  return {
    ...(independent
      ? independentDefaults
      : { ...otaDefaults, ...stabilityDefaults }),
    ...values,
  };
}

function scanRange(a: TransferFunction, p: Params) {
  if (p.stManual) return { lo: p.stLo, hi: p.stHi };
  const q = assessLoop(a, p.beta);
  const freq = [...q.openPoles, ...q.zeros, ...q.poles].map(
    (z) => abs(z) / TAU,
  );
  freq.push(...q.gainCrossovers, ...q.phaseCrossovers, q.bw, q.unity);
  const good = freq.filter((v) => v > 0 && Number.isFinite(v));
  if (!good.length) return { lo: 1, hi: 1e9 };
  // Include a guard decade on either side of every finite landmark.
  const low = Math.log10(Math.min(...good));
  const high = Math.log10(Math.max(...good));
  const lo = 10 ** Math.max(-3, Math.floor(low - 0.65));
  const hi = 10 ** Math.min(15, Math.ceil(high + 0.65));
  return lo < hi ? { lo, hi } : { lo: 1e-3, hi: 1e15 };
}
export function analyzeDesign(values: Params, independent = false) {
  const p = complete(values, independent);
  const o = operating(independent ? otaDefaults : p);
  const a = independent ? factors(p) : forward(p, o);
  const invalid = !independent && !o.valid;
  const range = scanRange(a, p);
  const malformed = !(range.lo > 0 && range.hi > range.lo * (1 + 1e-9));
  const q = analyzeLoop(a, p.beta, {
    ...(!malformed ? range : { lo: 1, hi: 1e9 }),
    count: 461,
  });
  // Evaluating exactly on a pole may leave an enormous but finite round-off
  // artefact. Break the closed-loop trace at that point, keeping T and A.
  if (q.state === "marginal" || q.state === "repeated") {
    for (const z of q.poles) {
      if (z.im <= 0 || Math.abs(z.re) > 1e-10 * abs(z)) continue;
      const f = z.im / TAU,
        i = nearest(q.f, f);
      if (Math.abs(q.f[i] - f) <= 1e-9 * f) {
        q.cl.mag[i] = NaN;
        q.cl.angle[i] = NaN;
      }
    }
  }
  const reason = invalid
    ? o.reason
    : singularFeedback(a, p.beta)
      ? "直接通路使 1 + βA(∞) = 0，闭环方程奇异。改变增益、极点或零点频率。"
      : malformed
        ? "请提高扫频上限，确保两端能分辨。"
        : q.state === "invalid"
          ? q.status
          : "";
  const opts = { count: 801, amplitude: p.stepV, band: p.errDyn };
  let step = stepAnalysis(q.closed, opts);
  const oscillation = Math.max(0, ...q.poles.map((v) => Math.abs(v.im))) / TAU;
  const cycles = oscillation * step.t.at(-1)!;
  // On a very lightly damped pair, hundreds of cycles in one narrow plot
  // alias as a slow beat. Preview 24 cycles and keep full-window metrics.
  const preview = cycles > 180;
  if (preview) {
    const front = stepAnalysis(q.closed, {
      ...opts,
      count: 1001,
      span: 24 / oscillation,
    });
    step = {
      ...step,
      t: front.t,
      y: front.y,
      rise: front.rise,
      overshoot: Math.max(step.overshoot, front.overshoot),
    };
  } else if (cycles > 30) {
    step = stepAnalysis(q.closed, {
      ...opts,
      count: Math.ceil(cycles * 28) + 100,
    });
  }
  const k = dc(a) * p.beta;
  return { p, o, a, range, q, k, step, independent, reason, preview };
}
export type Analysis = ReturnType<typeof analyzeDesign>;
export type LoopResult = Analysis["q"];

export function nearest(x: number[], v: number) {
  if (!x.length || !Number.isFinite(v)) return 0;
  let left = 0,
    right = x.length - 1;
  while (left < right) {
    const m = (left + right) >> 1;
    if (x[m] < v) left = m + 1;
    else right = m;
  }
  return left > 0 && Math.abs(x[left - 1] - v) < Math.abs(x[left] - v)
    ? left - 1
    : left;
}
export const probeFrequency = (a: Analysis) =>
  Number.isFinite(a.q.gx)
    ? a.q.gx
    : Number.isFinite(a.q.px)
      ? a.q.px
      : Math.sqrt(a.range.lo * a.range.hi);
export const phaseClose = (degrees: number) =>
  (((degrees % 360) + 540) % 360) - 180;
export function classifyReturn(mag: number, angle: number) {
  if (!Number.isFinite(mag) || !Number.isFinite(angle)) return "环路已断开";
  if (Math.abs(phaseClose(angle + 180)) < 1) {
    if (mag > 1e-5) return "近同相返回，扰动会增长";
    if (mag >= -1e-5) return "同相等幅，扰动可维持";
    return "近同相返回，但幅值衰减";
  }
  return Math.abs(phaseClose(angle + 180)) < 90
    ? "返回含同相分量"
    : "返回含反相分量";
}
