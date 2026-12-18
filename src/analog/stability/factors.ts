import { TAU, tf, series, type TransferFunction } from "../../spectral/math";
import type { Params } from "../../studio/types";

export const factorDefaults: Params = {
  stOrder: 2,
  stTogether: 1,
  stPole1: 1e6,
  stPole2: 1e6,
  stPole3: 1e6,
  stGain: 4,
  stZero: 0,
  stZeroHz: 4e6,
  beta: 1,
};
export function equalPoles(k: number): Params {
  return { ...factorDefaults, stGain: k };
}
export const factorPoles = (p: Params) =>
  Array.from({ length: Math.round(p.stOrder) + 1 }, (_, i) =>
    p.stTogether ? p.stPole1 : p["stPole" + (i + 1)],
  );
/** DC gain is A0, not βA0. Frequencies supplied by the controls are in Hz. */
export function factors(p: Params): TransferFunction {
  let h = tf(p.stGain);
  for (const f of factorPoles(p)) {
    h = series(h, tf(1, [1, 1 / (TAU * f)]));
  }
  if (p.stZero)
    h = series(h, tf([1, (p.stZero === 2 ? -1 : 1) / (TAU * p.stZeroHz)]));
  return h;
}
export function singularFeedback(h: TransferFunction, beta: number) {
  // Direct feedthrough can create a singular algebraic loop if 1+βA(∞)=0.
  if (h.n.length !== h.d.length) return false;
  const a = h.n.at(-1)! * beta,
    b = h.d.at(-1)!;
  return (
    Math.abs(a + b) <= 16 * Number.EPSILON * Math.max(Math.abs(a), Math.abs(b))
  );
}
