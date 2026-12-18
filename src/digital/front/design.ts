import { bisect } from "../mos";
import { count, positive, requireRange } from "./math";

export function fullSwingRC(rn: number, rp: number, cl: number) {
  positive("Rn", rn);
  positive("Rp", rp);
  positive("C", cl);
  const tplh = Math.LN2 * rp * cl,
    tphl = Math.LN2 * rn * cl;
  return {
    tplh,
    tphl,
    tr: Math.log(9) * rp * cl,
    tf: Math.log(9) * rn * cl,
    average: (tplh + tphl) / 2,
  };
}
export type Sizes = {
  an: number;
  ap: number;
  linked: number;
  cl: number;
  ext: number;
  prevR: number;
  fanout: number;
  prevRiseR?: number;
};
export const sizeDefaults = {
  an: 1,
  ap: 1,
  linked: 0,
  cl: 10e-15,
  ext: 8e-15,
  prevR: 2e3,
  fanout: 0,
};
export function sized(p: Sizes) {
  const { an, ap, ext, fanout, prevR, prevRiseR = prevR } = p;
  positive("NMOS 尺寸", an);
  positive("PMOS 尺寸", ap);
  positive("前级上拉", prevRiseR);
  positive("前级下拉", prevR);
  requireRange("扇出", fanout, 0);
  requireRange("外载", ext, 0);
  const rn = 2e3 / an,
    rp = 4e3 / ap,
    dn = an * 1e-15,
    dp = ap * 1e-15,
    cin = dn + dp;
  const external = ext + fanout * 2e-15;
  const cl = p.linked ? external + dn + dp : p.cl;
  const previousLH = Math.LN2 * prevRiseR * cin,
    previousHL = Math.LN2 * prevR * cin;
  const times = fullSwingRC(rn, rp, cl);
  const pathLH = previousHL + times.tplh,
    pathHL = previousLH + times.tphl;
  return {
    ...times,
    cl,
    cin,
    rn,
    rp,
    dn,
    dp,
    external,
    previousLH,
    previousHL,
    pathLH,
    pathHL,
    worst: Math.max(pathLH, pathHL),
  };
}
/** Hold the width sum and external load fixed throughout this search. */
export function balanceSize(p: Sizes, min = 0.25, max = 16) {
  const total = p.an + p.ap,
    lo = Math.max(min, total - max),
    hi = Math.min(max, total - min);
  if (hi < lo) throw RangeError("总宽度与尺寸约束冲突");
  const delta = (ap: number) => {
    const r = sized({ ...p, an: total - ap, ap });
    return (r.tplh - r.tphl) / Math.max(r.tplh, r.tphl);
  };
  const root = bisect(delta, lo, hi);
  const ap = Number.isFinite(root)
    ? root
    : Math.abs(delta(lo)) < Math.abs(delta(hi))
      ? lo
      : hi;
  return { ap, an: total - ap, balanced: Math.abs(delta(ap)) < 1e-8 };
}

export type BufferParams = { c1: number; load: number; p: number; tau: number };
export type ChainConstraints = {
  minN?: number;
  maxN?: number;
  minCap?: number;
  maxCap?: number;
  polarity?: number;
};
export const bufferDefaults = { c1: 2e-15, load: 512e-15, p: 1, tau: 1e-11 };
export function evaluateChain(
  q: BufferParams,
  caps: number[],
  parasites: number[] = caps.map(() => q.p),
) {
  const n = count("级数", caps.length, 12);
  if (parasites.length !== n || caps[0] !== q.c1)
    throw RangeError("首级输入或寄生向量不匹配");
  positive("首级电容", q.c1);
  positive("单位延时", q.tau);
  const f = requireRange("扇出 F", q.load / q.c1, 1, 4096);
  const stages = caps.map((c, i) => {
    positive("级输入电容", c);
    const p = requireRange("归一化寄生", parasites[i], 0, 3);
    const load = caps[i + 1] ?? q.load,
      effort = load / c;
    return { c, p, load, effort, delay: q.tau * (p + effort) };
  });
  const delay = stages.reduce((s, v) => s + v.delay, 0);
  return {
    stages,
    delay,
    f,
    n,
    inverted: n % 2 === 1,
    normalized: delay / q.tau,
  };
}
export function equalChain(q: BufferParams, n: number) {
  count("级数", n, 12);
  const f = q.load / q.c1;
  const caps = Array.from({ length: n }, (_, i) => q.c1 * f ** (i / n));
  return evaluateChain(q, caps);
}
/** If a maximum input size truncates the geometric taper, compute the
 * constrained optimum in log(C). With fixed C1, only the penultimate
 * endpoint Cn is pinned to its bound and the first n-1 efforts equalize. */
export function bestChain(q: BufferParams, limits: ChainConstraints = {}) {
  const {
    minN = 1,
    maxN = 12,
    polarity = 0,
    minCap = 0,
    maxCap = Number.MAX_VALUE,
  } = limits;
  count("最少级数", minN, 12);
  count("最多级数", maxN, 12);
  requireRange("尺寸上限", maxCap, 0);
  requireRange("尺寸下限", minCap, 0);
  if (![0, 1, 2].includes(polarity)) throw RangeError("极性选项错误");
  const points = Array.from({ length: 12 }, (_, i) => {
    const n = i + 1,
      ideal = equalChain(q, n);
    const reason =
      n < minN || n > maxN
        ? "级数"
        : polarity > 0 && Number(ideal.inverted) !== polarity - 1
          ? "极性"
          : q.c1 < minCap || q.c1 > maxCap
            ? "首级尺寸"
            : "";
    const capped = !reason && ideal.stages[n - 1].c > maxCap && n > 1;
    const point = capped
      ? evaluateChain(
          q,
          ideal.stages.map((_, j) =>
            j === n - 1 ? maxCap : q.c1 * (maxCap / q.c1) ** (j / (n - 1)),
          ),
        )
      : ideal;
    return { ...point, valid: !reason, reason, capped };
  });
  return {
    points,
    best: points.filter((p) => p.valid).sort((a, b) => a.delay - b.delay)[0],
  };
}
export function ringOscillator(
  n: number,
  delay: number,
  closed = true,
  symmetric = false,
) {
  count("环路级数", n, 21);
  positive("级延时", delay);
  const reason = !closed
    ? "开环没有反馈"
    : n % 2 === 0
      ? "偶数反相器可保持静态电平"
      : symmetric
        ? "对称初态没有扰动"
        : "";
  const period = reason ? NaN : 2 * n * delay;
  function sample(t: number, stage: number) {
    requireRange("时间", t, 0);
    count("探针级", stage, n);
    if (reason) return NaN;
    // Seed Y1 rising at t=0. Each stage inverts once per incoming edge.
    const edges = Math.floor(t / delay + 1e-12) - (stage - 1);
    const level = (Math.floor(edges / n) + stage - 1) % 2;
    return level === 0 ? 1 : 0;
  }
  return { period, freq: 1 / period, reason, sample };
}
