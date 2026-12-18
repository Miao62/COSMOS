import type { Params } from "../../studio/types";
import {
  ps,
  ns,
  events,
  reached,
  requirePositive,
  requireNonnegative,
} from "./time";

/** Functional timing diagrams only. This module deliberately has no device,
 * capacitance, power or speed model. */
export const ffGuideDefaults: Params = {
  kind: 0,
  period: 2 * ns,
  width: 150 * ps,
  change: 50 * ps,
  d: 1,
  b: 1,
};
export function ffGuide(input: Params = {}) {
  const p = { ...ffGuideDefaults, ...input };
  const T = p.period;
  requirePositive(T, p.width);
  requireNonnegative(p.change);
  const at = (t: number) => {
    const clk = t >= 0 && t < T / 2,
      pulse = t >= 0 && t < p.width;
    const d = +(t >= p.change ? 1 - p.d : p.d);
    const acquired = p.d;
    const held = p.change < p.width ? 1 - p.d : p.d;
    const out =
      p.kind === 0
        ? t < 0
          ? 0
          : pulse
            ? d
            : held
        : t < 0
          ? 0
          : p.kind === 1
            ? acquired
            : acquired * p.b;
    // SAFF conventions: active-low S/R, precharge both high. During
    // evaluation exactly one branch falls according to the sampled bit.
    const x =
      p.kind === 0 ? out : p.kind === 1 ? (clk ? 1 - acquired : 1) : d * p.b;
    const y =
      p.kind === 0 ? 1 - x : p.kind === 1 ? (clk ? acquired : 1) : 1 - x;
    return { clk, pulse, d, x, y, out };
  };
  return {
    at,
    marks: events(-T / 4, 0, p.width, p.change, T / 2, T * 0.75),
    race: p.kind === 0 && p.change < p.width,
  };
}
export const dynGuideDefaults: Params = {
  kind: 0,
  period: 2 * ns,
  dead: 100 * ps,
  d0: 1,
  d1: 0,
  d2: 1,
};
export function dynamicGuide(input: Params = {}) {
  const p = { ...dynGuideDefaults, ...input },
    T = p.period;
  requirePositive(T);
  if (!(Math.abs(p.dead) < T / 2)) throw new RangeError("相位间隙超出半周期");
  const bits = [p.d0, p.d1, p.d2];
  const single = p.kind === 2,
    half = T / 2;
  const marks = events(
    ...[0, T, 2 * T].flatMap((s) => [
      s,
      s + half,
      single ? s + half : s + half - p.dead,
      single ? s + T : s + T - Math.max(p.dead, 0),
    ]),
    3 * T,
  );
  const at = (t: number) => {
    const i = reached(t, 2 * T) ? 2 : reached(t, T) ? 1 : 0;
    const start = i * T,
      u = t - start;
    const phase1 = !reached(u, single ? half : half - p.dead);
    const phase2 =
      reached(u, half) && !reached(u, single ? T : T - Math.max(p.dead, 0));
    const data = bits[i],
      prior = i ? bits[i - 1] : 0;
    const conflict = phase1 && phase2;
    const x = phase1 ? 1 - data : 1;
    const reg1 = phase1 || reached(u, half - p.dead) ? data : prior;
    const y = phase2 ? reg1 : 0;
    const out = reached(u, half) ? data : prior;
    return { i, phase1, phase2, conflict, data, x, reg1, y, out };
  };
  return { at, marks, single, conflict: !single && p.dead < 0 };
}
