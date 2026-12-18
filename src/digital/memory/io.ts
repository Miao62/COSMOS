import { cmosVTC, ratioForVM, sweepVTC } from "../front/dc";
import { finite, nonnegative, positive, linear, rc, times } from "./numeric";
type P = Record<string, number>;
export const padDefaults = {
  esd: 0,
  vdd: 1.2,
  rsrc: 100,
  rp: 0,
  cin: 20e-15,
  width: 1e-10,
  initial: 2000,
  rh: 1500,
  ch: 100e-12,
  rail: 0,
  cr: 1e-9,
};
export function pad(p: P) {
  positive(p.vdd, p.rsrc, p.cin, p.width);
  nonnegative(p.rp);
  const tau = (p.rsrc + p.rp) * p.cin,
    rise = tau * Math.log(9),
    peak = rc(0, p.vdd, p.width, tau);
  const sample = (t: number) => {
    nonnegative(t);
    const src = t < p.width ? p.vdd : 0,
      gate = t < p.width ? rc(0, p.vdd, t, tau) : rc(peak, 0, t - p.width, tau);
    const i = (src - gate) / (p.rsrc + p.rp);
    return { src, gate, pad: src - i * p.rsrc, i };
  };
  return { tau, rise, peak, reached: peak >= 0.9 * p.vdd, sample };
}
/** HBM generator. A floating positive rail has an initially discharged
 * capacitor instead of a supply. Its charge, plus HBM charge, is conserved. */
export function hbm(p: P) {
  positive(p.vdd, p.rh, p.ch, p.cr);
  finite(p.initial);
  const rail = p.rail ? 0 : p.vdd;
  const upper = p.initial > rail + 0.7,
    lower = p.initial < -0.7;
  const clamp = upper ? rail + 0.7 : lower ? -0.7 : p.initial;
  const free = upper && !!p.rail;
  const c = free ? (p.cr * p.ch) / (p.cr + p.ch) : p.ch,
    tau = p.rh * c;
  const delta = p.initial - clamp;
  const energy = 0.5 * p.ch * p.initial ** 2;
  const sample = (t: number) => {
    nonnegative(t);
    const ratio = Math.exp(-t / tau),
      moved = c * delta * (1 - ratio);
    const vdd = rail + (free ? moved / p.cr : 0);
    return {
      cap: p.initial - moved / p.ch,
      pad: upper ? vdd + 0.7 : clamp,
      vdd,
      i: (delta * ratio) / p.rh,
      moved,
    };
  };
  return {
    upper,
    lower,
    free,
    tau,
    energy,
    clamp,
    initial: sample(0).i,
    sample,
  };
}
export const ttlDefaults = {
  vm: 1.4,
  mu: 3,
  corner: 0,
  spread: 0.2,
  shift: 0.1,
  low: 0.8,
  high: 2,
};
export const corners = ["TT", "FF", "SS", "FS", "SF"];
export function ttl(p: P) {
  positive(p.mu, p.vm);
  nonnegative(p.spread, p.shift, p.low, p.high);
  if (
    p.low >= p.high ||
    p.high > 5 ||
    p.spread >= 1 ||
    p.shift >= 1 ||
    !corners[p.corner]
  )
    throw RangeError("请检查电平边界和教学角");
  const base = { vdd: 5, vt: 1, vtp: 1, bn: 100e-6, bp: 100e-6, lambda: 0 };
  const ratio = ratioForVM(base, p.vm);
  if (!Number.isFinite(ratio)) throw RangeError("VM 必须在 1 V 与 4 V 之间");
  const tag = corners[p.corner],
    factor = (k: string) => (k === "F" ? 1 : k === "S" ? -1 : 0);
  const n = factor(tag[0]),
    q = factor(tag[1]);
  const model = {
    ...base,
    bn: base.bn * ratio * (1 + n * p.spread),
    bp: base.bp * (1 + q * p.spread),
    vt: 1 - n * p.shift,
    vtp: 1 - q * p.shift,
  };
  const dc = cmosVTC(model),
    sweep = sweepVTC(model, 251, [p.low, p.high]);
  const marginL = dc.vil - p.low,
    marginH = p.high - dc.vih,
    pass = dc.valid && marginL >= 0 && marginH >= 0;
  return {
    ratio,
    r: Math.sqrt(ratio),
    width: ratio / p.mu,
    model,
    dc,
    sweep,
    marginL,
    marginH,
    pass,
  };
}
export const busDefaults = {
  vdd: 1.2,
  rp: 1000,
  rn: 2000,
  cl: 50e-15,
  leakR: 1e6,
  v0: 1.2,
  a: 1,
  b: 1,
  da: 0,
  db: 1,
  alternate: 0,
  gap: 2e-10,
};
export function bus(p: P) {
  positive(p.vdd, p.rp, p.rn, p.cl, p.leakR);
  nonnegative(p.v0);
  if (p.v0 > p.vdd) throw RangeError("BUS 初始电压超出电源范围");
  finite(p.gap);
  const scale = 8 * Math.max(p.rp, p.rn) * p.cl;
  const aOff = scale + Math.max(0, -p.gap),
    bOn = aOff + p.gap;
  const edge = !!p.alternate;
  const span = edge
    ? Math.max(aOff, bOn) + scale
    : p.a || p.b
      ? scale
      : 4 * p.cl * p.leakR;
  const events = edge ? times([0, bOn, aOff, span]) : [0, span];
  let start = p.v0;
  const sections = events.slice(0, -1).map((t, i) => {
    const a = edge ? t < aOff : !!p.a,
      b = edge ? t >= bOn : !!p.b;
    const high = Number(a && !p.da) + Number(b && !p.db),
      low = Number(a && !!p.da) + Number(b && !!p.db);
    const fight = !!(high && low),
      z = !(high || low);
    const g = high / p.rp + low / p.rn + (z ? 1 / p.leakR : 0),
      tau = p.cl / g;
    const end = (p.vdd * high) / (p.rp * g),
      sink = (end * low) / p.rn,
      initial = start;
    const stop = events[i + 1];
    const sample = (time: number) => {
      const v = rc(initial, end, time - t, tau);
      const branch = (en: boolean, d: number) =>
        !en ? 0 : d ? -v / p.rn : (p.vdd - v) / p.rp;
      const ia = branch(a, p.da),
        ib = branch(b, p.db);
      return {
        time,
        v,
        a,
        b,
        ia,
        ib,
        supply: ((p.vdd - v) * high) / p.rp,
        ground: (v * low) / p.rn,
        leak: z ? v / p.leakR : 0,
        fight,
        z,
        tag: fight ? "争用" : z ? "Z" : high ? "1" : "0",
      };
    };
    start = sample(stop).v;
    return { t, stop, initial, a, b, fight, z, end, sink, tau, sample };
  });
  const sample = (t: number) => {
    nonnegative(t);
    const selected =
      sections.find((s) => t < s.stop) ?? sections[sections.length - 1];
    return selected.sample(t);
  };
  const x = times(
    ...sections.map((s) => linear(s.t, s.stop, 101)),
    ...sections.map((s) => [s.stop - (s.stop - s.t) * 1e-6]),
  );
  const conflict = sections.find((s) => s.fight);
  return { x, sample, span, sections, events, conflict, aOff, bOn };
}
export const bounceDefaults = {
  count: 8,
  peak: 0.002,
  rise: 200e-12,
  l: 2e-9,
  r: 0.25,
  spread: 0,
};
export function bounce(p: P) {
  positive(p.l, p.rise, p.peak);
  nonnegative(p.r, p.spread);
  if (!Number.isInteger(p.count) || p.count < 1 || p.count > 32)
    throw RangeError("同时开关数量应为 1 到 32 的整数");
  const starts = Array.from({ length: p.count }, (_, i) => i * p.spread);
  const stop = starts[p.count - 1] + p.rise,
    events = times(
      starts,
      starts.map((v) => v + p.rise),
    );
  function sample(t: number, fromLeft = false) {
    nonnegative(t);
    const ios = starts.map(
      (time) => p.peak * Math.min(1, Math.max(0, (t - time) / p.rise)),
    );
    const active = starts.filter((start) =>
      fromLeft
        ? start < t && t <= start + p.rise
        : start <= t && t < start + p.rise,
    ).length;
    const current = ios.reduce((a, b) => a + b, 0),
      inductive = (p.l * active * p.peak) / p.rise,
      resistive = p.r * current;
    return {
      t,
      ios,
      current,
      inductive,
      resistive,
      total: inductive + resistive,
      active,
    };
  }
  const x = times(
    linear(0, stop + p.rise * 0.25, 301),
    events,
    events.filter((t) => t > 0).map((t) => Math.max(0, t - p.rise * 1e-7)),
  );
  const peak = events
    .flatMap((t) => [sample(t, true), sample(t)])
    .reduce((a, b) => (a.total > b.total ? a : b));
  return { x, starts, events, stop, peak, sample };
}
export const clockDefaults = {
  vdd: 1.2,
  ra: 1e3,
  rb: 1e3,
  rwa: 0,
  rwb: 0,
  ca: 1e-14,
  cb: 3e-14,
  da: 0,
  db: 0,
  common: 0,
  freq: 1e9,
  swap: 0,
  extra: 0,
  cin: 5e-15,
  rcell: 1e3,
  td: 4e-12,
};
export function clockTree(p: P, timeline = true) {
  positive(p.vdd, p.ra, p.rb, p.ca, p.cb, p.cin, p.rcell);
  nonnegative(p.rwa, p.rwb, p.da, p.db, p.common, p.freq, p.td);
  if (![0, 1, 2].includes(p.extra)) throw RangeError("缓冲器位置无效");
  const half = p.freq ? 1 / (2 * p.freq) : Infinity;
  function branch(i: number) {
    const r = i === 1 ? p.ra : p.rb,
      rw = i === 1 ? p.rwa : p.rwb,
      c = i === 1 ? p.ca : p.cb,
      td = i === 1 ? p.da : p.db;
    const extra = p.extra === i;
    // A new buffer moves the full local load to its output. Its finite Cin
    // is driven by the previous driver. Stage delays use regenerated steps.
    const firstTau = r * p.cin;
    const start = p.common + td + (extra ? Math.LN2 * firstTau + p.td : 0);
    const tau = ((extra ? p.rcell : r) + rw) * c;
    const rise = tau * Math.log(9);
    const potential = start + Math.LN2 * tau;
    const enough =
      (!extra || firstTau * Math.LN2 <= half) && Math.LN2 * tau <= half;
    const time = enough ? potential : NaN,
      complete = enough && tau * Math.log(10) <= half;
    const cap = c + (extra ? p.cin : 0);
    const power = cap * p.vdd ** 2 * p.freq;
    const level = (t: number) => {
      if (t <= start || (extra && firstTau * Math.LN2 > half)) return 0;
      const d = t - start;
      return d <= half
        ? rc(0, p.vdd, d, tau)
        : rc(rc(0, p.vdd, half, tau), 0, d - half, tau);
    };
    return {
      extra,
      r,
      rw,
      c,
      td,
      firstTau,
      start,
      tau,
      rise,
      time,
      enough,
      complete,
      potential,
      power,
      level,
    };
  }
  const a = branch(1),
    b = branch(2);
  const skew = (p.swap ? -1 : 1) * (b.time - a.time);
  const power = a.power + b.power;
  const end = Math.max(
    a.start + Math.min(5 * a.tau, 2 * half),
    b.start + Math.min(5 * b.tau, 2 * half),
  );
  const x = timeline
    ? times(
        linear(0, end, 301),
        [a.start, b.start, a.time, b.time],
        half < end ? [half] : [],
      )
    : [];
  return { a, b, skew, power, x, half };
}
/** Trim the earlier endpoint with an explicit delay cell. Keep common delay
 * intact and include the extra input capacitance in the power estimate. */
export function trimClock(p: P) {
  const baseline = clockTree({ ...p, extra: 0 });
  if (!Number.isFinite(baseline.skew)) return null;
  const extra = baseline.a.time < baseline.b.time ? 1 : 2;
  const candidate = { ...p, extra, td: 0 };
  const m = clockTree(candidate);
  const td = extra === 1 ? m.b.time - m.a.time : m.a.time - m.b.time;
  if (!Number.isFinite(td) || td < 0) return null;
  return { extra, td };
}
