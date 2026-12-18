import {
  abs,
  at,
  bode,
  dc,
  db,
  grid,
  tf,
  TAU,
  type TransferFunction,
} from "../spectral/math";
import { closeLoop } from "../spectral/feedback";
import {
  classify,
  continuousPhase,
  gainAt,
  phaseAt180,
  rootsChecked,
  statusLabels,
  type LoopState,
} from "./polynomial";
export type LoopOptions = { lo?: number; hi?: number; count?: number };
function range({ lo = 1e-3, hi = 1e15 }: LoopOptions) {
  if (!(lo > 0 && hi > lo && Number.isFinite(hi)))
    throw RangeError("扫频上限应高于正的下限");
  return { lo, hi };
}
const first = (values: number[]) => values[0] ?? NaN;
export function assessLoop(
  A: TransferFunction,
  beta: number,
  options: LoopOptions = {},
) {
  const { lo, hi } = range(options);
  const valid =
    [...A.n, ...A.d, beta].every(Number.isFinite) && A.d.some((v) => v !== 0);
  const { T, closed, poles, char } = valid
    ? closeLoop(A, tf(beta))
    : { T: tf(NaN), closed: tf(NaN), poles: [], char: [NaN] };
  const state: LoopState = valid ? classify(char, poles) : "invalid",
    stable = state === "stable";
  const openPoles = rootsChecked(A.d),
    zeros = rootsChecked(A.n);
  const phase = continuousPhase(T, zeros, openPoles);
  const gainCrossovers = valid && beta !== 0 ? gainAt(T, 1, lo, hi) : [];
  const phaseCrossovers = valid && beta !== 0 ? phaseAt180(T, lo, hi) : [];
  const phaseMargins = gainCrossovers.map((f) => 180 + phase(f));
  const gainMargins = phaseCrossovers.map((f) => -db(abs(at(T, f))));
  const unity = valid
    ? first(beta === 1 ? gainCrossovers : gainAt(A, 1, lo, hi))
    : NaN;
  const bw = stable
    ? first(gainAt(closed, Math.abs(dc(closed)) / Math.SQRT2, lo, hi))
    : NaN;
  return {
    A,
    T,
    closed,
    poles,
    openPoles,
    zeros,
    state,
    stable,
    status: statusLabels[state],
    gainCrossovers,
    phaseCrossovers,
    phaseMargins,
    gainMargins,
    gx: first(gainCrossovers),
    px: first(phaseCrossovers),
    pm: first(phaseMargins),
    gm: first(gainMargins),
    unity,
    bw,
  };
}
export function analyzeLoop(
  A: TransferFunction,
  beta: number,
  options: LoopOptions = {},
) {
  const q = assessLoop(A, beta, options),
    { lo, hi } = range(options);
  const landmarks = [...q.poles, ...q.zeros, ...q.openPoles].map(
    (z) => abs(z) / TAU,
  );
  const f = [
    ...new Set([
      ...grid(
        lo,
        hi,
        Math.max(3, Math.min(6001, Math.round(options.count ?? 501))),
      ),
      ...landmarks,
      ...q.gainCrossovers,
      ...q.phaseCrossovers,
      q.unity,
      q.bw,
    ]),
  ]
    .filter((t) => t >= lo && t <= hi)
    .sort((a, b) => a - b)
    .filter((x, j, xs) => !j || x > xs[j - 1] * (1 + 1e-10));
  const sample = (h: TransferFunction) => {
    const r = bode(f, (t) => at(h, t)),
      angle = continuousPhase(h);
    r.angle = r.angle.map((v, i) =>
      Number.isFinite(v) ? v + 360 * Math.round((angle(f[i]) - v) / 360) : NaN,
    );
    return r;
  };
  return { ...q, f, open: sample(A), loop: sample(q.T), cl: sample(q.closed) };
}
export { stepAnalysis } from "./step";
