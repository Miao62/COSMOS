import type { Params } from "../../studio/types";
import {
  ps,
  ns,
  fF,
  snap,
  reached,
  requireNonnegative,
  requirePositive,
  events,
} from "./time";

export const timingDefaults: Params = {
  tpd: 850 * ps,
  locked: 0,
  period: ns,
  skew: 0,
  pcq: 80 * ps,
  ccq: 30 * ps,
  tcd: 10 * ps,
  setup: 50 * ps,
  hold: 60 * ps,
  bufMin: 30 * ps,
  bufMax: 40 * ps,
  buffer: 0,
  branch: 0,
};

/** Each arrival is a corner bound, never a second transition of the same bit. */
export function timing(overrides: Params = {}) {
  const p = { ...timingDefaults, ...overrides };
  requirePositive(p.period);
  requireNonnegative(
    p.pcq,
    p.ccq,
    p.tpd,
    p.tcd,
    p.setup,
    p.hold,
    p.bufMin,
    p.bufMax,
    Math.abs(p.skew),
  );
  const maxPath = p.tpd + (p.buffer && p.branch !== 1 ? p.bufMax : 0);
  const minPath = p.tcd + (p.buffer && p.branch !== 2 ? p.bufMin : 0);
  const aMax = p.pcq + maxPath,
    aMin = p.ccq + minPath;
  const capture = p.period + p.skew;
  const rSetup = capture - p.setup,
    rHold = p.skew + p.hold;
  const setup = snap(rSetup - aMax),
    hold = snap(aMin - rHold);
  const minPeriod = aMax + p.setup - p.skew;
  const valid =
    snap(maxPath - minPath) >= 0 &&
    p.ccq <= p.pcq &&
    (!p.buffer || p.bufMin <= p.bufMax);
  return {
    setup,
    hold,
    aMax,
    aMin,
    maxPath,
    minPath,
    rSetup,
    rHold,
    capture,
    minPeriod,
    valid,
    fmax:
      valid && hold >= 0 && minPeriod > 0 && Math.abs(p.skew) < p.period
        ? 1 / minPeriod
        : null,
    feasible: valid && hold >= 0 && setup >= 0 && Math.abs(p.skew) < p.period,
    skewMin: aMax + p.setup - p.period,
    skewMax: aMin - p.hold,
  };
}

/** Try the configured buffer first, then move capture inside the feasible skew interval. */
export function fixHold(p: Params): Params | null {
  const base = timing(p);
  if (!base.valid) return null;
  if (base.hold >= 0) return {};
  let fallback: Params | null = null;
  const choices = p.buffer ? [p] : [{ ...p, buffer: 1 }, p];
  for (const plan of choices) {
    const r = timing(plan);
    if (!r.valid) continue;
    if (r.feasible) return { buffer: plan.buffer };
    if (
      snap(r.skewMax - r.skewMin) >= 0 &&
      Math.abs(r.skewMax) <= p.period / 2
    ) {
      return {
        buffer: plan.buffer,
        skew: r.skewMax >= 0 && r.skewMin <= 0 ? 0 : r.skewMax,
      };
    }
    // If setup was already impossible at this period, prefer a repair that
    // loses the least setup slack. The UI keeps the remaining violation red.
    if (r.hold >= 0) fallback ??= { buffer: plan.buffer };
    if (plan === p && Math.abs(r.skewMax) <= p.period / 2) {
      const viaSkew = { skew: r.skewMax };
      if (
        !fallback ||
        timing({ ...p, ...viaSkew }).setup > timing({ ...p, ...fallback }).setup
      )
        fallback = viaSkew;
    }
  }
  return fallback;
}

export const windowDefaults = {
  edge: ns,
  setup: 50 * ps,
  hold: 20 * ps,
  data: 960 * ps,
};
export function sampleWindow(input: Params = {}) {
  const p = { ...windowDefaults, ...input };
  requireNonnegative(p.setup, p.hold);
  const start = p.edge - p.setup,
    end = p.edge + p.hold;
  const early = snap(p.data - p.edge) < 0,
    slack = early ? snap(start - p.data) : snap(p.data - end);
  const collision = snap(p.data - p.edge) === 0;
  return {
    start,
    end,
    early,
    slack,
    collision,
    valid: slack >= 0 && !collision,
    check: collision ? "同时切换" : early ? "setup" : "hold",
    q: slack < 0 || collision ? "X" : early ? "1" : "0",
  };
}

export const borrowDefaults = {
  period: ns,
  close1: 500 * ps,
  open2: 500 * ps,
  arrival: 620 * ps,
  setup: 20 * ps,
  latency: 0,
  shortest: 30 * ps,
};
export function borrowing(input: Params = {}) {
  const p = { ...borrowDefaults, ...input };
  requirePositive(p.period, p.close1);
  requireNonnegative(p.open2, p.arrival, p.setup, p.latency, p.shortest);
  if (p.close1 > p.period || p.open2 >= p.period)
    throw new RangeError("透明窗超过周期");
  const limit = p.period - p.setup,
    closeNext = p.period + p.close1;
  const setup = snap(limit - p.arrival),
    launch = Math.max(p.arrival, p.open2) + p.latency;
  const nextLimit = closeNext - p.setup;
  const overlap = Math.max(0, snap(p.close1 - p.open2));
  // Conservative two-transparent-latch path D1 → Q1 → logic → Q2.
  const shortest = snap(2 * p.latency + p.shortest - overlap);
  return {
    limit,
    setup,
    launch,
    closeNext,
    nextLimit,
    budget: setup >= 0 ? snap(nextLimit - launch) : null,
    borrow: Math.max(0, snap(p.arrival - p.period / 2)),
    transparent: reached(p.arrival, p.open2) && !reached(p.arrival, p.period),
    overlap,
    shortest,
    through: overlap > 0 && shortest <= 0,
  };
}

export const gateDefaults = {
  period: ns,
  en: 200 * ps,
  cl: 40 * fF,
  vdd: 1.2,
  extra: 4 * fF,
  gateTime: 0,
  latency: 0,
  fall: 0,
};
export type Pulse = { start: number; end: number };
export function gating(input: Params = {}) {
  const p = { ...gateDefaults, ...input };
  requirePositive(p.period, p.cl, p.vdd);
  requireNonnegative(p.extra, p.gateTime, p.latency);
  const T = p.period,
    high = T / 2;
  const history = (t: number) => +reached(t, p.en) ^ +p.fall;
  const cycles = [0, T, 2 * T],
    edgeAtRise = cycles.some((t) => snap(t - p.en) === 0);
  const visible = (t: number) => cyclicHigh(t, T);
  const phase = p.en - Math.floor(p.en / T) * T;
  const opens = p.en + Math.max(0, snap(high - phase)),
    stored = opens + p.latency;
  const nearRise = cycles.some(
    (t) =>
      snap(p.en - t) <= 0 && snap(stored - t) >= 0 && snap(p.en - t) > -high,
  );
  const direct: Pulse[] = [],
    safe: Pulse[] = [];
  for (const t of cycles) {
    const start = p.fall ? t : Math.max(t, p.en),
      end = p.fall ? Math.min(t + high, p.en) : t + high;
    if (snap(end - start) > 0)
      direct.push({ start: start + p.gateTime, end: end + p.gateTime });
    if ((+reached(t, stored) ^ +p.fall) === 1)
      safe.push({ start: t + p.gateTime, end: t + high + p.gateTime });
  }
  const counts = (pulses: Pulse[]) =>
    cycles.map(
      (t) =>
        pulses.filter((x) => reached(x.start, t) && !reached(x.start, t + T))
          .length,
    );
  const power = (pulses: Pulse[], extra = 0) =>
    (((pulses.length / cycles.length) * p.cl + extra) * p.vdd ** 2) / T;
  const highAt = (pulses: Pulse[], t: number) =>
    +pulses.some((b) => reached(t, b.start) && !reached(t, b.end));
  const boundaries = events(
    0,
    T / 2,
    T,
    T * 1.5,
    T * 2,
    T * 2.5,
    3 * T,
    p.en,
    stored,
    ...[...safe, ...direct].flatMap((b) => [b.start, b.end]),
  );
  return {
    direct,
    safe,
    stored,
    edgeAtRise,
    nearRise,
    cycles,
    boundaries,
    short: direct.some((x) => snap(x.end - x.start - high) < 0),
    countsDirect: counts(direct),
    countsSafe: counts(safe),
    pDirect: power(direct),
    pSafe: power(safe, p.extra),
    overhead: (p.extra * p.vdd ** 2) / T,
    at(t: number) {
      return {
        clk: visible(t),
        en: history(t),
        latched: +reached(t, stored) ^ +p.fall,
        direct: highAt(direct, t),
        safe: highAt(safe, t),
      };
    },
  };
}
function cyclicHigh(t: number, T: number) {
  let index = Math.floor(t / T);
  if (reached(t, (index + 1) * T)) index++;
  return +!reached(t, (index + 0.5) * T);
}
