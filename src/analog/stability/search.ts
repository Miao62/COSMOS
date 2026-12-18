import type { Params } from "../../studio/types";
import { assessLoop, stepAnalysis } from "../loop";
import { forward } from "../network";
import { operating, type OperatingPoint } from "../operating";
import { grid } from "../../spectral/math";

export const rejectLabels = {
  bias: "工作点不可用",
  model: "根的精度不足",
  unstable: "闭环有右半平面根或虚轴根",
  crossing: "未找到增益交越",
  margin: "最小 PM 未达目标",
  settling: "未确认进入误差带",
};
export type Reject = keyof typeof rejectLabels;
export type Candidate = {
  cc: number;
  rz: number;
  pm: number;
  gx: number;
  overshoot: number;
  settling: number;
  reason?: Reject;
};

export function screenCompensation(
  p: Params,
  cc: number,
  rz: number,
  o: OperatingPoint = operating(p),
): Candidate {
  const item = { cc, rz, pm: NaN, gx: NaN, overshoot: NaN, settling: NaN };
  if (!o.valid || !o.two) return { ...item, reason: "bias" };
  // Cc and Rz do not alter the DC bias. forward builds a fresh determinant for
  // every pair. Never reuse an old pole, estimate or scalar attenuation factor.
  const q = assessLoop(forward({ ...p, cc, rz }, o), p.beta);
  if (q.state === "invalid") return { ...item, reason: "model" };
  item.gx = q.gx;
  if (q.phaseMargins.length) item.pm = Math.min(...q.phaseMargins);
  if (!q.stable) return { ...item, reason: "unstable" };
  if (!Number.isFinite(item.pm)) return { ...item, reason: "crossing" };
  if (item.pm < p.targetPM - 1e-8) return { ...item, reason: "margin" };
  const step = stepAnalysis(q.closed, {
    amplitude: p.stepV,
    band: p.errDyn,
    count: 801,
  });
  item.overshoot = step.overshoot;
  item.settling = step.settling;
  if (!step.stable || !Number.isFinite(item.settling))
    return { ...item, reason: "settling" };
  return item;
}

export function scanCompensation(p: Params) {
  const o = operating(p);
  const tested: Candidate[] = [];
  const counts: Record<Reject, number> = {
    bias: 0,
    model: 0,
    unstable: 0,
    crossing: 0,
    margin: 0,
    settling: 0,
  };
  const examples: Partial<Record<Reject, Candidate>> = {};
  const seen = new Set<string>();
  let best: Candidate | undefined;
  const test = (cc: number, rz: number) => {
    if (!cc) rz = 0;
    const key = cc.toPrecision(11) + "/" + rz.toPrecision(11);
    if (seen.has(key)) return;
    seen.add(key);
    const item = screenCompensation(p, cc, rz, o);
    tested.push(item);
    if (item.reason) {
      counts[item.reason]++;
      examples[item.reason] ??= item;
    } else if (!best || item.settling < best.settling) best = item;
  };
  test(p.cc, p.rz);
  if (o.valid && o.two && p.beta > 0) {
    test(0, 0);
    const coarse = grid(0.08e-12, 12e-12, 17);
    for (const cc of [...coarse, p.cc]) {
      if (!cc) continue;
      for (const n of [0, 0.5, 1, 1.5, 2, 3, 4, 6, 8, 12, 1 + o.cout / cc]) {
        test(cc, n / o.gm2);
      }
      test(cc, p.rz);
    }
    // Refine a bounded neighbourhood, retaining the winning coarse point.
    const center = best as Candidate | undefined;
    if (center && center.cc > 0) {
      const n = center.rz * o.gm2;
      const spread = Math.max(0.5, 0.25 * n);
      for (let i = -4; i <= 4; i++)
        for (let j = -4; j <= 4; j++) {
          const cc = center.cc * Math.exp(i * 0.08);
          const rz = Math.max(0, n + (j * spread) / 4) / o.gm2;
          if (cc >= 0.08e-12 && cc <= 12e-12) test(cc, rz);
        }
    }
  }
  const feasible = tested
    .filter((x) => !x.reason)
    .sort((a, b) => a.settling - b.settling);
  return {
    tested,
    counts,
    examples,
    feasible,
    best: feasible[0] as Candidate | undefined,
  };
}
export type CompensationSearch = ReturnType<typeof scanCompensation>;
