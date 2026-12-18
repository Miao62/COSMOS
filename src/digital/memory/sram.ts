import { bisect, dc, mos, pass, rk4, type Circuit } from "../mos";
import { positive, nonnegative, finite, crossing, linear } from "./numeric";
export type Sram = {
  vdd: number;
  vt: number;
  vtp: number;
  bn: number;
  bp: number;
  ax: number;
  lambda: number;
  cq: number;
  cbl: number;
  pulse: number;
  bit: number;
  mode: number;
  target: number;
  upsetQ: number;
  upsetB: number;
  threshold: number;
};
export const sramDefaults: Sram = {
  vdd: 1.2,
  vt: 0.4,
  vtp: 0.4,
  bn: 200e-6,
  bp: 50e-6,
  ax: 100e-6,
  lambda: 0,
  cq: 2e-15,
  cbl: 180e-15,
  pulse: 1.8e-9,
  bit: 0,
  mode: 0,
  target: 0,
  upsetQ: 0,
  upsetB: 0,
  threshold: 0.1,
};
const check = (p: Sram) => {
  positive(p.vdd, p.bn, p.bp, p.ax, p.cq, p.cbl, p.pulse, p.threshold);
  nonnegative(p.lambda, p.vt, p.vtp, p.upsetQ, p.upsetB);
  if (p.vt + p.vtp >= p.vdd)
    throw RangeError("电源不足以维持两侧跨导，请增大 VDD 或减小阈值");
  if (![0, 1].includes(p.bit) || ![0, 1].includes(p.target))
    throw RangeError("请先写入 0 或 1");
  if (![0, 1, 2].includes(p.mode)) throw RangeError("操作无效");
  if (p.upsetQ > p.vdd || p.upsetB > p.vdd)
    throw RangeError("扰动超出供电范围");
};
const startWL = 1e-10;
/** Teaching widths for a common length; mobility factors differ for n and p. */
export const widths = (p: Sram) => ({
  pd: p.bn / 100e-6,
  ax: p.ax / 100e-6,
  pu: p.bp / 50e-6,
});
export function sramCircuit(p: Sram): Circuit {
  const wl = widths(p);
  const nodes = {
    VDD: [p.vdd, 0],
    GND: [0, 0],
    WL: [0, 0],
    Q: [p.vdd * p.bit, p.cq],
    QB: [p.vdd * (1 - p.bit), p.cq],
    BL: [p.vdd, p.cbl],
    BLB: [p.vdd, p.cbl],
  };
  return {
    nodes: Object.entries(nodes).map(([id, [initial, c]]) => ({
      id,
      name: id,
      initial,
      c,
    })),
    devices: [0, 1].flatMap((i) => {
      const g = i ? "Q" : "QB",
        d = i ? "QB" : "Q";
      return [
        {
          id: "P" + (i + 1),
          type: "p" as const,
          g,
          d,
          s: "VDD",
          b: "VDD",
          wl: wl.pu,
          model: "PMOS",
        },
        {
          id: "N" + (i + 1),
          type: "n" as const,
          g,
          d,
          s: "GND",
          b: "GND",
          wl: wl.pd,
          model: "NMOS",
        },
        {
          id: "A" + (i + 1),
          type: "n" as const,
          g: "WL",
          d: i ? "BLB" : "BL",
          s: d,
          b: "GND",
          wl: wl.ax,
          model: "NMOS",
        },
      ];
    }),
    sources: [
      { node: "VDD", value: p.vdd },
      { node: "GND", value: 0 },
      {
        node: "WL",
        value: (t) =>
          p.mode !== 2 && t >= startWL && t < startWL + p.pulse ? p.vdd : 0,
      },
    ],
  };
}
function half(p: Sram, g: number, out: number) {
  const opts = { lambda: p.lambda };
  const pu =
    out <= p.vdd
      ? mos(p.vdd - g, p.vdd - out, p.bp, p.vtp, opts).i
      : pass("p", g, p.vdd, out, p.vdd, p.bp, p.vtp, opts).i;
  const pd =
    out >= 0
      ? mos(g, out, p.bn, p.vt, opts).i
      : pass("n", g, out, 0, 0, p.bn, p.vt, opts).i;
  return { pu, pd };
}
const access = (p: Sram, b: number, q: number) =>
  pass("n", p.vdd, b, q, 0, p.ax, p.vt, { lambda: p.lambda }).i;
export function halfCurrent(p: Sram, g: number, out: number, read = false) {
  const { pu, pd } = half(p, g, out);
  return pu - pd + (read ? access(p, p.vdd, out) : 0);
}
export function clamped(p: Sram) {
  check(p);
  const r = p.bn / p.ax,
    rw = p.ax / p.bp;
  const read0 = (p.vdd - p.vt) * (1 - Math.sqrt(r / (r + 1)));
  const read = bisect((q) => halfCurrent(p, p.vdd, q, true), 0, p.vdd);
  const pull = (q: number) => half(p, 0, q).pu + access(p, 0, q);
  const write = dc(pull, 0, p.vdd);
  const vm = bisect((q) => halfCurrent(p, q, q), 0, p.vdd);
  return { r, rw, read0, read, write, vm };
}
export function currents(p: Sram, [q, qb, bl, blb]: number[], wl: boolean) {
  const l = half(p, qb, q),
    r = half(p, q, qb);
  const a1 = wl ? access(p, bl, q) : 0,
    a2 = wl ? access(p, blb, qb) : 0;
  return {
    p1: l.pu,
    n1: l.pd,
    p2: r.pu,
    n2: r.pd,
    a1,
    a2,
    iq: l.pu - l.pd + a1,
    iqb: r.pu - r.pd + a2,
  };
}
export function kcl(p: Sram, s: number[], wl: boolean, forced: boolean) {
  const j = currents(p, s, wl);
  return [
    j.iq / p.cq,
    j.iqb / p.cq,
    forced ? 0 : -j.a1 / p.cbl,
    forced ? 0 : -j.a2 / p.cbl,
  ];
}
export type SRPoint = ReturnType<typeof currents> & {
  t: number;
  q: number;
  qb: number;
  bl: number;
  blb: number;
  diff: number;
  wl: boolean;
  forced: boolean;
  pre: boolean;
  driverA: number;
  driverB: number;
  idD: number;
  phase: string;
};
const latch = (s: number[], v: number) =>
  s[0] <= 0.3 * v && s[1] >= 0.7 * v
    ? 0
    : s[1] <= 0.3 * v && s[0] >= 0.7 * v
      ? 1
      : null;
/** Bound dt by the largest sum of conducting channel slopes. Pulse edges
 * are segment boundaries. Only floating bitlines carry derivative terms. */
function stepLimit(p: Sram, refine: number) {
  return (
    (0.62 * Math.min(p.cq, p.cbl)) /
    (p.vdd * (Math.max(p.bn, p.bp) + p.ax) * (1 + 2 * p.vdd * p.lambda)) /
    refine
  );
}
function integrate(
  p: Sram,
  state: number[],
  start: number,
  span: number,
  wl: boolean,
  forced: boolean,
  refine: number,
  visit?: (t: number, s: number[], i: number, n: number) => void,
) {
  if (!span) return state;
  const n = Math.ceil(span / stepLimit(p, refine));
  if (n > 100000)
    throw RangeError("器件电流过大或脉冲过长，无法在当前步数范围内求解");
  const dt = span / n;
  const diff = (_: number, s: number[]) => kcl(p, s, wl, forced);
  for (let i = 1; i <= n; i++) {
    state = rk4(state, 0, dt, diff);
    visit?.(start + (span * i) / n, state, i, n);
  }
  if (state.some((x) => !Number.isFinite(x) || x < -1e-8 || x > p.vdd + 1e-8))
    throw RangeError("KCL 积分超界，请检查等效参数");
  return state;
}
export function sram(p: Sram, refine = 1, initial?: readonly number[]) {
  check(p);
  positive(refine);
  const v = p.vdd,
    writing = p.mode === 1,
    active = p.mode !== 2;
  const close = startWL + p.pulse,
    recovery = 0.8e-9;
  if (initial) {
    finite(initial[0], initial[1]);
    if (initial.slice(0, 2).some((q) => q < 0 || q > v))
      throw RangeError("读取前存储节点超出电源范围");
  }
  let state = [
    initial?.[0] ?? v * p.bit,
    initial?.[1] ?? v * (1 - p.bit),
    v,
    v,
  ];
  const rows: SRPoint[] = [];
  let tRead = NaN,
    tFlip = NaN,
    peak = 0;
  function record(
    t: number,
    s: number[],
    wl: boolean,
    forced: boolean,
    pre: boolean,
    phase: string,
  ) {
    const j = currents(p, s, wl),
      [q, qb, bl, blb] = s;
    rows.push({
      ...j,
      t,
      q,
      qb,
      bl,
      blb,
      diff: bl - blb,
      wl,
      forced,
      pre,
      phase,
      driverA: forced ? j.a1 : 0,
      driverB: forced ? j.a2 : 0,
      idD:
        j.p1 +
        j.p2 +
        (forced && bl === v ? j.a1 : 0) +
        (forced && blb === v ? j.a2 : 0),
    });
  }
  record(0, state, false, true, true, "预充");
  record(startWL - 1e-16, state, false, true, true, "预充");
  if (writing) {
    state[2] = p.target * v;
    state[3] = (1 - p.target) * v;
  }
  if (!active) {
    state[0] += p.bit ? -p.upsetQ : p.upsetQ;
    state[1] += p.bit ? p.upsetB : -p.upsetB;
  }
  const phase = active ? (writing ? "写 " + p.target : "读出") : "保持";
  record(startWL, state, active, writing, false, phase);
  let lastT = startWL,
    prev = state;
  state = integrate(
    p,
    state,
    startWL,
    p.pulse,
    active,
    writing,
    refine,
    (t, s, i, n) => {
      const old = Math.abs(prev[2] - prev[3]),
        distance = Math.abs(s[2] - s[3]);
      if (
        p.mode === 0 &&
        Number.isNaN(tRead) &&
        old < p.threshold &&
        distance >= p.threshold
      )
        tRead = crossing(lastT, t, old, distance, p.threshold) - startWL;
      if (
        writing &&
        Number.isNaN(tFlip) &&
        (prev[0] - prev[1]) * (s[0] - s[1]) <= 0
      )
        tFlip = crossing(lastT, t, prev[0] - prev[1], s[0] - s[1], 0) - startWL;
      if (p.mode === 0) peak = Math.max(peak, s[p.bit ? 1 : 0]);
      if (i === n || i <= 35 || i % Math.ceil(n / 200) === 0)
        record(t, s, active, writing, false, phase);
      lastT = t;
      prev = s;
    },
  );
  const atClose = state.slice();
  record(close + 1e-16, state, false, writing, false, "先关 WL");
  record(close + 2e-16, state, false, false, false, "释放");
  state = integrate(
    p,
    state,
    close,
    recovery,
    false,
    false,
    refine,
    (t, s, i, n) => {
      if (i === n || i <= 25 || i % Math.ceil(n / 70) === 0)
        record(t, s, false, false, false, "恢复保持");
    },
  );
  const bit = latch(state, v),
    goal = writing ? p.target : p.bit;
  return {
    rows,
    atClose,
    state,
    peak,
    tRead,
    tFlip,
    close,
    startWL,
    bit,
    goal,
    success: bit === goal,
  };
}
/** Pulse is successful only if the released cell reaches the opposite
 * 0.3/0.7 levels within 0.8 ns, not when a fixed-node proxy crosses VM. */
export function pulseLimit(p: Sram, max = 5e-9) {
  check(p);
  positive(max);
  const v = p.vdd;
  const start = [
    (1 - p.target) * v,
    p.target * v,
    p.target * v,
    (1 - p.target) * v,
  ];
  let calls = 0;
  const ok = (pulse: number) => {
    calls++;
    const s = integrate(p, start, 0, pulse, true, true, 1);
    if ((s[0] - s[1]) * (p.target ? 1 : -1) <= 0) return false;
    return latch(integrate(p, s, 0, 0.8e-9, false, false, 1), v) === p.target;
  };
  let lo = 0,
    hi = max;
  if (!ok(hi)) return { pulse: NaN, lo: hi, calls };
  while (hi - lo > 1e-13) {
    const mid = (hi + lo) / 2;
    if (ok(mid)) hi = mid;
    else lo = mid;
  }
  return { pulse: hi, lo, calls };
}
export type Square = { x: number; y: number; side: number };
type UV = { u: number; x: number; y: number };
/** Intersect the DC VTC with each line x−y=u. This remains single valued
 * for λ=0, including the vertical interval of dual saturation. Monotonicity
 * means a square bounded by its two diagonal corners lies within the lobe. */
export function butterfly(p: Sram, read = false, count = 161) {
  check(p);
  if (!(count >= 17 && count <= 2001)) throw RangeError("蝴蝶曲线分辨率无效");
  const v = p.vdd;
  const diag = (u: number): UV => {
    const a = Math.max(0, u),
      b = Math.min(v, v + u);
    const x = bisect((g) => halfCurrent(p, g, g - u, read), a, b, 1e-10);
    return { u, x, y: x - u };
  };
  const get = (u: number): Square => {
    const a = diag(u),
      b = diag(-u);
    if (!Number.isFinite(a.x + b.x)) return { x: 0, y: 0, side: 0 };
    return { x: a.x, y: a.y, side: b.y - a.x };
  };
  const step = v / (count - 1);
  const curve = linear(-v, v, 2 * count - 1)
    .map(diag)
    .filter((row) => Number.isFinite(row.x));
  const center = diag(0).x;
  const derivative = get(v * 1e-5).side / (v * 1e-5);
  // A vanishing or reversed central slope cannot sustain two stable states.
  let best = { x: center, y: center, side: 0 },
    coarse = 0;
  if (derivative > 1e-6) {
    let j = 0;
    for (let i = 1; i < count; i++) {
      const candidate = get(step * i);
      if (candidate.side > best.side) {
        best = candidate;
        j = i;
      }
    }
    coarse = best.side;
    let l = Math.max(0, (j - 1) * step),
      h = Math.min(v, (j + 1) * step);
    for (let i = 0; i < 39; i++) {
      const a = (2 * l + h) / 3,
        b = (l + 2 * h) / 3,
        sa = get(a),
        sb = get(b);
      if (sa.side < sb.side) l = a;
      else h = b;
      if (sa.side > best.side) best = sa;
      if (sb.side > best.side) best = sb;
    }
  }
  // Identical sizing of the two halves gives exact reflection about x=y.
  const reflected = { x: best.y, y: best.x, side: best.side };
  return {
    curve,
    center,
    boxes: [best, reflected],
    snm: Math.min(best.side, reflected.side),
    coarse,
    error: best.side - coarse,
  };
}
export function sweepArea(p: Sram) {
  const { pd, ax, pu } = widths(p),
    total = pd + ax + pu;
  const result = [];
  for (const f of [0.25, 0.375, 0.5, 0.625])
    for (const a of [0.125, 0.25, 0.375]) {
      if (f + a > 0.875) continue;
      const cfg = {
        ...p,
        bn: 100e-6 * f * total,
        ax: 100e-6 * a * total,
        bp: 50e-6 * (1 - f - a) * total,
      };
      const read = sram({ ...cfg, mode: 0, bit: 0 }),
        write = sram({ ...cfg, mode: 1, bit: 1, target: 0 });
      const snm = butterfly(cfg, true, 49).snm;
      result.push({
        bn: cfg.bn,
        ax: cfg.ax,
        bp: cfg.bp,
        total,
        snm,
        tRead: read.tRead,
        write: write.success,
        stable: read.success,
        possible:
          snm > 0 &&
          write.success &&
          read.success &&
          Number.isFinite(read.tRead),
      });
    }
  return result;
}
/** Powered hold at Q≈VDD, QB=0. Check the low inverter remains off
 * before accepting the one-dimensional root as a full two-node solution. */
export function supplyHold(p: Sram, leak: number) {
  check(p);
  nonnegative(leak);
  const q = bisect((q) => halfCurrent(p, 0, q) - leak, 0, p.vdd, 1e-15);
  const j = Number.isFinite(q)
    ? currents(p, [q, 0, p.vdd, p.vdd], false)
    : null;
  const valid =
    !!j &&
    q >= p.vdd - p.vtp &&
    Math.abs(j.iqb) < 1e-16 &&
    Math.abs(j.iq - leak) < 1e-16;
  return {
    valid,
    q: valid ? q : NaN,
    qb: valid ? 0 : NaN,
    current: valid ? j!.p1 : NaN,
    power: valid ? p.vdd * j!.p1 : NaN,
  };
}
