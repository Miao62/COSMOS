import {
  branches,
  inverterDC,
  retain,
  validateInverter,
  type Inverter,
} from "./dc";
import { ordered, positive, requireRange, samples } from "./math";
export type Switching = Inverter & {
  mode: number;
  rn: number;
  rp: number;
  cl: number;
  slew: number;
  width: number;
  leak?: number;
};
export const switchingDefaults = {
  mode: 0,
  vdd: 1.2,
  rn: 2e3,
  rp: 4e3,
  cl: 10e-15,
  width: 500e-12,
  slew: 0,
  vt: 0.4,
  vtp: 0.4,
  bn: 2e-4,
  bp: 2e-4,
  topo: 3,
};
type Conductance = {
  ip: number;
  in: number;
  il: number;
  net: number;
  fy: number;
};
type Increment = {
  y: number;
  qup: number;
  qdown: number;
  qload: number;
  qshort: number;
};
export type WavePoint = Conductance & {
  t: number;
  x: number;
  y: number;
  power: number;
  stored: number;
  supply: number;
  direct: number;
  leakage: number;
  loss: number;
  short: number;
};
export type Phase = { duration: number; from: number; to: number };
type TimedEdge = {
  start: number;
  input50: number;
  end: number;
  rising: boolean;
};
const gamma = 1 - 1 / Math.sqrt(2);
const conduct = (p: Switching, x: number, y: number): Conductance => {
  if (p.mode === 1) return branches(p, x, y);
  const fraction = x / p.vdd;
  const gp = (1 - fraction) / p.rp,
    gn = fraction / p.rn;
  const ip = gp * (p.vdd - y),
    in_ = gn * y;
  return { ip, in: in_, il: 0, net: ip - in_, fy: -gp - gn };
};
function validate(p: Switching) {
  if (p.mode === 1) validateInverter(p);
  else if (p.mode === 0) {
    positive("VDD", p.vdd);
    positive("Rn", p.rn);
    positive("Rp", p.rp);
  } else throw RangeError("开关模型无效");
  positive("C", p.cl);
  positive("脉宽", p.width);
  requireRange("输入边沿", p.slew, 0);
  requireRange("漏电", p.leak ?? 0, 0);
}
export function railLevels(p: Switching) {
  validate(p);
  if (!p.mode) return { low: 0, high: p.vdd, full: true, valid: true };
  const lo = inverterDC(p, p.vdd),
    hi = inverterDC(p, 0);
  const low = retain(lo, p.vdd),
    high = retain(hi, 0);
  const valid =
    lo.unique && (hi.unique || hi.kind === "ceiling") && low + 1e-10 < high;
  return {
    low,
    high,
    valid,
    full: valid && low < 1e-10 && high > p.vdd - 1e-10,
  };
}

/** Solve y - v - α F(y) = 0. Monotone bracket and safeguarded Newton.
 * Reject any step whose stage would leave the supply rails. */
function implicit(
  p: Switching,
  x: number,
  v: number,
  alpha: number,
  guess: number,
) {
  let lo = 0,
    hi = p.vdd,
    y = guess;
  const eps = 4e-14 * p.vdd;
  for (let k = 0; k < 60; k++) {
    const op = conduct(p, x, y),
      residual = y - v - alpha * op.net;
    if (Math.abs(residual) <= eps) return { op, y };
    if (residual > 0) hi = y;
    else lo = y;
    if (hi - lo <= 3e-15 * p.vdd)
      return Math.abs(residual) < 5e-11 * p.vdd ? { op, y } : null;
    const z = y - residual / (1 - alpha * op.fy);
    if (z < 0 && lo === 0) {
      const first = conduct(p, x, 0);
      if (-v - alpha * first.net > eps) return null;
    }
    if (z > p.vdd && hi === p.vdd) {
      const last = conduct(p, x, p.vdd);
      if (p.vdd - v - alpha * last.net < -eps) return null;
    }
    y = z >= lo && z <= hi && z !== y ? z : (lo + hi) / 2;
  }
  return null;
}
/** L-stable two-stage SDIRK of order 2. Use the same positive weights for
 * current integrals and charge increments, including both ramp endpoints. */
function trial(
  p: Switching,
  y0: number,
  x0: number,
  x1: number,
  h: number,
): Increment | null {
  const a = h * gamma,
    b = h - a;
  const stage = implicit(p, x0 + gamma * (x1 - x0), y0, a / p.cl, y0);
  if (!stage) return null;
  const first = stage.op;
  const final = implicit(p, x1, y0 + (b * first.net) / p.cl, a / p.cl, stage.y);
  if (!final) return null;
  const second = final.op;
  return {
    y: final.y,
    qup: b * first.ip + a * second.ip,
    qdown: b * first.in + a * second.in,
    qload: b * first.il + a * second.il,
    qshort:
      b * Math.min(first.ip, first.in) + a * Math.min(second.ip, second.in),
  };
}
function exactRC(p: Switching, y0: number, vin: number, h: number): Increment {
  const up = vin === 0;
  const frac = -Math.expm1(-h / ((up ? p.rp : p.rn) * p.cl));
  const y = up ? y0 + (p.vdd - y0) * frac : y0 * Math.exp(-h / (p.rn * p.cl));
  return {
    y,
    qup: up ? p.cl * (y - y0) : 0,
    qdown: up ? 0 : p.cl * (y0 - y),
    qload: 0,
    qshort: 0,
  };
}
/** Exact exponential sample times include all three crossings, even when
 * the entire charge pulse occupies < 0.01% of the displayed time span. */
function rcSteps(p: Switching, y0: number, vin: number, duration: number) {
  const target = vin === 0 ? p.vdd : 0,
    tau = (vin === 0 ? p.rp : p.rn) * p.cl;
  if (target === y0) return [duration];
  const crossing = (v: number) => -tau * Math.log((v - target) / (y0 - target));
  return ordered(
    [
      duration,
      ...samples(0, Math.min(duration, 10 * tau), 101),
      ...[0.1, 0.5, 0.9].map((f) => crossing(f * p.vdd)),
    ].filter((t) => t > 0 && t <= duration),
  );
}

export function integrate(
  p: Switching,
  y0: number,
  phases: Phase[],
  quality = 1,
) {
  validate(p);
  requireRange("Y 初值", y0, 0, p.vdd);
  requireRange("积分精度", quality, 0.25, 8);
  const points: WavePoint[] = [],
    coarse: { t: number; y: number }[] = [];
  const { vdd, cl, leak = 0 } = p;
  let y = y0,
    yFull = y0,
    now = 0,
    qUp = 0,
    qUpFull = 0,
    qShort = 0,
    maxError = 0,
    maxKCL = 0,
    maxCurrentResidual = 0;
  let accepted = 0,
    rejected = 0;
  function sample(t: number, x: number) {
    const op = conduct(p, x, y);
    const stored = 0.5 * cl * y * y,
      leakage = t * leak * vdd,
      supply = qUp * vdd + leakage;
    points.push({
      t,
      x,
      y,
      ...op,
      stored,
      leakage,
      supply,
      short: Math.min(op.ip, op.in),
      direct: qShort * vdd,
      power: vdd * (op.ip + leak),
      loss: supply - (stored - 0.5 * cl * y0 * y0),
    });
  }
  function add(step: Increment, t: number, x: number, h: number) {
    const dq = cl * (step.y - y);
    const err = Math.abs(dq - step.qup + step.qdown + step.qload);
    maxKCL = Math.max(maxKCL, err / (cl * vdd));
    maxCurrentResidual = Math.max(maxCurrentResidual, err / h);
    qUp += step.qup;
    qShort += step.qshort;
    y = step.y;
    sample(t, x);
  }
  if (!phases.length) throw RangeError("未定义驱动事件");
  for (const phase of phases) {
    const { from, to, duration } = phase;
    requireRange("输入", from, 0, vdd);
    requireRange("输入", to, 0, vdd);
    requireRange("阶段时长", duration, 0);
    if (points.length && points[points.length - 1].x !== from)
      throw RangeError("相邻阶段输入未连接");
    if (!points.length) {
      sample(0, from);
      coarse.push({ t: 0, y: yFull });
    }
    if (duration === 0) {
      if (from !== to) sample(now, to);
      continue;
    }
    const start = now,
      end = now + duration;
    if (!p.mode && from === to && (to === 0 || to === vdd)) {
      let last = 0;
      for (const elapsed of rcSteps(p, y, from, duration)) {
        const dt = elapsed - last;
        if (dt <= 0) continue;
        const step = exactRC(p, y, from, dt);
        const reference = exactRC(p, yFull, from, dt);
        yFull = reference.y;
        qUpFull += reference.qup;
        add(step, start + elapsed, to, dt);
        coarse.push({ t: start + elapsed, y: yFull });
        last = elapsed;
        accepted++;
      }
      now = end;
      continue;
    }
    const x = (u: number) =>
      u === duration ? to : from + (to - from) * (u / duration);
    const hmax = duration / ((from === to ? 12 : 32) * quality),
      tol = (1e-6 * vdd) / quality ** 3;
    let h = hmax,
      local = 0;
    while (local < duration) {
      if (accepted + rejected > 40000 || h < 1e-27)
        throw RangeError("积分步长不足，请检查 C 与时间尺度");
      if (duration - local <= h * (1 + 1e-10)) h = duration - local;
      const next = h === duration - local ? duration : local + h;
      const a = x(local),
        b = x((local + next) / 2),
        c = x(next);
      const whole = trial(p, y, a, c, h);
      const half = whole && trial(p, y, a, b, h * 0.5);
      const two = half && trial(p, half.y, b, c, h * 0.5);
      const err =
        whole && two
          ? Math.max(
              Math.abs(two.y - whole.y),
              Math.abs(half!.qup + two.qup - whole.qup) / cl,
            )
          : Infinity;
      // Advance an independent reference on the accepted coarse schedule.
      const reference =
        whole && err <= tol
          ? yFull === y
            ? whole
            : trial(p, yFull, a, c, h)
          : null;
      if (!whole || !half || !two || !reference || err > tol) {
        h *= 0.5;
        rejected++;
        continue;
      }
      add(half, start + (local + next) / 2, b, h * 0.5);
      add(two, start + next, c, h * 0.5);
      yFull = reference.y;
      qUpFull += reference.qup;
      maxError = Math.max(maxError, Math.abs(yFull - y));
      coarse.push({ t: start + next, y: yFull });
      local = next;
      h = Math.min(
        hmax,
        h *
          Math.min(
            2,
            Math.max(0.6, 0.9 * (tol / Math.max(err, 1e-20)) ** (1 / 3)),
          ),
      );
      accepted++;
    }
    now = end;
  }
  const last = points[points.length - 1];
  const energyError = Math.abs(qUpFull - qUp) * vdd;
  const deltaStorage = last.stored - points[0].stored;
  return {
    points,
    coarse,
    last,
    deltaStorage,
    accepted,
    rejected,
    maxKCL,
    maxError,
    maxCurrentResidual,
    energyError,
  };
}

function crossing(
  points: { t: number; y: number }[],
  target: number,
  e: TimedEdge,
) {
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1],
      b = points[i];
    if (a.t < e.start || b.t > e.end || !(b.t > a.t)) continue;
    if (
      e.rising
        ? a.y <= target && b.y >= target && b.y > a.y
        : a.y >= target && b.y <= target && b.y < a.y
    )
      return a.t + (b.t - a.t) * ((target - a.y) / (b.y - a.y));
  }
  return NaN;
}
function measure(
  points: { t: number; y: number }[],
  low: number,
  high: number,
  e: TimedEdge,
) {
  const t10 = crossing(points, low + 0.1 * (high - low), e);
  const t50 = crossing(points, (low + high) * 0.5, e);
  const t90 = crossing(points, low + 0.9 * (high - low), e);
  const swing = e.rising ? t90 - t10 : t10 - t90;
  let i = points.length - 1;
  while (i >= 0 && points[i].t > e.end) i--;
  const endpoint = points[i]?.y ?? NaN;
  return {
    ...e,
    t10,
    t50,
    t90,
    swing,
    tp: t50 - e.input50,
    endpoint,
    complete:
      Math.abs(endpoint - (e.rising ? high : low)) <= 0.001 * (high - low),
  };
}

export function switching(p: Switching, bits = [1, 0, 1], quality = 1) {
  const { low, high, full, valid } = railLevels(p);
  if (!valid) throw RangeError("端点浮置或反相摆幅不足，无法定义传播延时");
  if (bits.length < 2 || bits.some((bit) => bit !== 0 && bit !== 1))
    throw RangeError("需要至少两位二进制输入");
  const { vdd, width, slew } = p;
  const pre = width * 0.1;
  const phases: Phase[] = [
    { from: vdd * bits[0], to: vdd * bits[0], duration: pre },
  ];
  const events: TimedEdge[] = [];
  let t = pre;
  for (let i = 1; i < bits.length; i++) {
    const from = vdd * bits[i - 1],
      to = vdd * bits[i];
    if (from !== to) {
      events.push({
        start: t,
        input50: t + slew * 0.5,
        end: t + slew + width,
        rising: to === 0,
      });
      phases.push({ from, to, duration: slew });
      t += slew;
    } else if (events.length) events[events.length - 1].end += width;
    phases.push({ from: to, to, duration: width });
    t += width;
  }
  const result = integrate(p, bits[0] === 1 ? low : high, phases, quality);
  const measurements = events.map((e) => measure(result.points, low, high, e));
  let timingError = 0;
  for (const m of measurements) {
    const ref = crossing(result.coarse, (low + high) * 0.5, m);
    if (Number.isFinite(ref + m.t50))
      timingError = Math.max(timingError, Math.abs(ref - m.t50));
    else if (Number.isFinite(ref) || Number.isFinite(m.t50))
      timingError = Infinity;
  }
  const up = measurements.find((e) => e.rising),
    down = measurements.find((e) => !e.rising);
  const tplh = up?.tp ?? NaN,
    tphl = down?.tp ?? NaN,
    tr = up?.swing ?? NaN,
    tf = down?.swing ?? NaN;
  const requested = measurements.filter((e) => e.rising).length;
  const charges = measurements.filter(
    (e) => e.rising && Number.isFinite(e.t50),
  ).length;
  const closed = bits[0] === bits[bits.length - 1];
  const complete =
    measurements.length > 0 && closed && measurements.every((e) => e.complete);
  const fullCycle = complete && full && charges > 0;
  const peakStored = result.points.reduce((a, b) => Math.max(a, b.stored), 0);
  return {
    ...result,
    measurements,
    requested,
    charges,
    complete,
    fullCycle,
    low,
    high,
    full,
    timingError,
    tplh,
    tphl,
    tr,
    tf,
    average: (tplh + tphl) / 2,
    peakStored,
  };
}
export type Run = ReturnType<typeof switching>;

/** Sample the RC reference on the MOS time grid, including both sides of
 * each zero-duration edge. Within a constant-input rail segment reuse the
 * exact exponential. Interpolate Y on solved ramps, then recompute KCL. */
export function rcProbe(
  p: Switching,
  reference: Run,
  s: Pick<WavePoint, "t" | "x">,
) {
  const { t, x } = s,
    { points } = reference;
  requireRange("对照时刻", t, 0, reference.last.t);
  requireRange("输入", x, 0, p.vdd);
  let a = 0,
    b = points.length - 1;
  while (b - a > 1) {
    const k = (a + b) >> 1;
    if (points[k].t <= t) a = k;
    else b = k;
  }
  const left = points[a],
    right = points[b];
  const y =
    t === left.t
      ? left.y
      : t === right.t
        ? right.y
        : left.x === right.x && (left.x === 0 || left.x === p.vdd)
          ? exactRC(p, left.y, left.x, t - left.t).y
          : left.y + ((right.y - left.y) * (t - left.t)) / (right.t - left.t);
  const op = conduct({ ...p, mode: 0 }, x, y);
  return { ...op, t, x, y, stored: 0.5 * p.cl * y * y };
}

/** Restore a displaced Y under a held Vin, using the very same numerical
 * current, load and signed KCL as the switched MOS experiment. */
export function restore(
  p: Inverter,
  vin: number,
  y0: number,
  cl: number,
  duration: number,
) {
  positive("恢复时长", duration);
  const q: Switching = {
    ...p,
    mode: 1,
    rn: 2e3,
    rp: 4e3,
    cl,
    width: duration,
    slew: 0,
  };
  return integrate(q, y0, [{ from: vin, to: vin, duration }]);
}
