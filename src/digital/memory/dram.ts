import { pass, rk4, type Circuit } from "../mos";
import { positive, nonnegative, finite, linear, rc, times } from "./numeric";

export type Sense = {
  vdd: number;
  cl: number;
  gm: number;
  go: number;
  vos: number;
  vdiff: number;
  vcm: number;
};
export const senseDefaults: Sense = {
  vdd: 1.2,
  cl: 20e-15,
  gm: 200e-6,
  go: 20e-6,
  vos: 0.005,
  vdiff: 0.06,
  vcm: 0.6,
};
/** δ is the input-referred, offset-corrected voltage. Stop exponential
 * growth at 0.2 V. The rail driver then takes over with a named RC load. */
export function sense(p: Sense) {
  positive(p.vdd, p.cl);
  nonnegative(p.gm, p.go);
  finite(p.vcm, p.vos, p.vdiff);
  const seed = p.vdiff - p.vos,
    rate = (p.gm - p.go) / p.cl,
    tau = rate > 0 ? 1 / rate : NaN;
  const limit = 0.2,
    initialA = p.vcm + p.vdiff / 2,
    initialB = p.vcm - p.vdiff / 2;
  const possible = rate > 0 && Math.abs(seed) > 1e-12;
  const end = possible
    ? Math.max(0, tau * Math.log(limit / Math.abs(seed)))
    : NaN;
  const finalDiff = end === 0 ? p.vdiff : Math.sign(seed) * limit + p.vos;
  const valid =
    Math.max(Math.abs(p.vdiff), Math.abs(finalDiff)) / 2 <=
    Math.min(p.vcm, p.vdd - p.vcm) + 1e-12;
  const time = valid ? end : NaN,
    bit = Number.isFinite(time) ? (seed > 0 ? 1 : 0) : null;
  const driver = 1000 * p.cl;
  function sample(t: number) {
    nonnegative(t);
    const rail = bit !== null && t >= time;
    const delta = rail
      ? finalDiff
      : Math.abs(seed) <= 1e-12 || !valid
        ? p.vdiff
        : p.vos + seed * Math.exp(rate * t);
    let a = p.vcm + delta / 2,
      b = p.vcm - delta / 2;
    if (rail && bit !== null) {
      a = rc(a, bit * p.vdd, t - time, driver);
      b = rc(b, (1 - bit) * p.vdd, t - time, driver);
    }
    return { a, b, diff: a - b, rail };
  }
  return {
    seed,
    limit,
    valid,
    tau,
    rate,
    time,
    bit,
    driver,
    initialA,
    initialB,
    sample,
  };
}
export function share(
  vx: number,
  bl: number,
  cl: number,
  cbl: number,
  ra: number,
  t: number,
) {
  positive(cl, cbl, ra);
  nonnegative(t);
  finite(vx, bl);
  const vf = (vx * cl + bl * cbl) / (cl + cbl),
    tau = (ra * cl * cbl) / (cl + cbl);
  if (t === 0) return { vf, tau, x: vx, bl };
  const residual = (vx - bl) * Math.exp(-t / tau);
  return {
    vf,
    tau,
    x: vf + (cbl * residual) / (cl + cbl),
    bl: vf - (cl * residual) / (cl + cbl),
  };
}
export function holdHigh(initial: number, leak: number, cl: number, t: number) {
  positive(cl);
  nonnegative(leak, t, initial);
  return Math.max(0, initial - (leak * t) / cl);
}
export type Dram = Omit<Sense, "vdiff" | "vcm"> & {
  cbl: number;
  ra: number;
  wl: number;
  vt: number;
  ax: number;
  gamma: number;
  real: number;
  bit: number;
  hold: number;
  leak: number;
  write: number;
  read: number;
  delay: number;
  restore: number;
  common: number;
  noise: number;
  budget: number;
};
export const dramDefaults: Dram = {
  vdd: 1.2,
  cl: 20e-15,
  cbl: 180e-15,
  ra: 5000,
  wl: 1.8,
  vt: 0.4,
  ax: 200e-6,
  gamma: 0,
  real: 0,
  bit: 1,
  hold: 5e-10,
  leak: 0,
  write: 3e-9,
  read: 8e-9,
  delay: 1.35e-9,
  restore: 1,
  gm: 200e-6,
  go: 20e-6,
  vos: 0,
  common: 0,
  noise: 0,
  budget: 0.03,
};
export function dramCircuit(p: Dram): Circuit {
  const nodes = {
    X: [p.vdd * (1 - p.bit), p.cl],
    BL: [p.vdd / 2, p.cbl],
    BLB: [p.vdd / 2, p.cbl],
    WL: [0, 0],
    GND: [0, 0],
    VDD: [p.vdd, 0],
    PRE: [0, 0],
    VREF: [p.vdd / 2, 0],
    SAP: [p.vdd / 2, 0],
    SAN: [p.vdd / 2, 0],
    SAE: [0, 0],
    SAEB: [p.vdd, 0],
    WR: [0, 0],
    DATA: [p.bit * p.vdd, 0],
  };
  const reads = [p.write + p.hold + pre, p.write + p.hold + 3 * pre + p.read];
  const open = (t: number) => reads.some((a) => t >= a && t < a + p.read);
  const enabled = (t: number) =>
    p.restore && reads.some((a) => t >= a + p.delay && t < a + p.read + 2e-15);
  return {
    nodes: Object.entries(nodes).map(([id, [initial, c]]) => ({
      id,
      name: id,
      initial,
      c,
    })),
    devices: [
      {
        id: "MA",
        type: "n",
        g: "WL",
        d: "BL",
        s: "X",
        b: "GND",
        wl: p.ax / 100e-6,
        model: p.real ? "square" : "switch",
      },
      {
        id: "WR1",
        type: "n",
        g: "WR",
        d: "BL",
        s: "DATA",
        b: "GND",
        wl: 1,
        model: "ideal-switch",
      },
      {
        id: "MP_EN",
        type: "p",
        g: "SAEB",
        d: "SAP",
        s: "VDD",
        b: "VDD",
        wl: 1,
        model: "ideal-switch",
      },
      {
        id: "MN_EN",
        type: "n",
        g: "SAE",
        d: "SAN",
        s: "GND",
        b: "GND",
        wl: 1,
        model: "ideal-switch",
      },
      ...(["BL", "BLB"] as const).flatMap((d, i) => [
        {
          id: "P" + i,
          type: "p" as const,
          g: d === "BL" ? "BLB" : "BL",
          d,
          s: "SAP",
          b: "VDD",
          wl: 1,
          model: "sense",
        },
        {
          id: "N" + i,
          type: "n" as const,
          g: d === "BL" ? "BLB" : "BL",
          d,
          s: "SAN",
          b: "GND",
          wl: 1,
          model: "sense",
        },
        {
          id: "EQ" + i,
          type: "n" as const,
          g: "PRE",
          d,
          s: "VREF",
          b: "GND",
          wl: 1,
          model: "ideal-switch",
        },
      ]),
    ],
    sources: [
      { node: "VDD", value: p.vdd },
      { node: "GND", value: 0 },
      { node: "VREF", value: p.vdd / 2 },
      { node: "DATA", value: p.bit * p.vdd },
      { node: "WR", value: (t) => (t < p.write ? p.vdd : 0) },
      { node: "WL", value: (t) => (t < p.write || open(t) ? p.wl : 0) },
      { node: "SAE", value: (t) => (enabled(t) ? p.vdd : 0) },
      { node: "SAEB", value: (t) => (enabled(t) ? 0 : p.vdd) },
      {
        node: "PRE",
        value: (t) =>
          t >= p.write + p.hold && !open(t) && !enabled(t) ? p.vdd : 0,
      },
    ],
  };
}
export function access(p: Dram, b: number, x: number) {
  if (!p.real) return { i: (b - x) / p.ra, on: true };
  const q = pass("n", p.wl, b, x, 0, p.ax, p.vt, { gamma: p.gamma });
  return { i: q.i, on: q.u > 0 };
}
const pre = 4e-10;
/** The ideal read/write sources impose BL. The floating share uses exact
 * conservation, including when the MOS channel pinches off. */
function follow(
  p: Dram,
  x: number,
  left: number,
  right: number,
  bl: (t: number, x: number) => number,
  refine: number,
) {
  const speed = p.real
    ? p.ax * Math.max(p.wl, p.vdd) * (1 + p.gamma)
    : 1 / p.ra;
  const step = (0.25 * Math.min(p.cl, p.cbl)) / speed / refine;
  const n = Math.max(1, Math.ceil((right - left) / step)),
    dt = (right - left) / n;
  if (n > 100000) throw RangeError("跨越过长，请缩短字线脉冲");
  const derivative = (t: number, [v]: number[]) => [
    access(p, bl(t, v), v).i / p.cl,
  ];
  for (let i = 0; i < n; i++) x = rk4([x], left + i * dt, dt, derivative)[0];
  if (!Number.isFinite(x) || x < -1e-8 || x > p.vdd + 1e-8)
    throw RangeError("存储节点超出电源范围，请检查扰动或字线电压");
  return x;
}
export type DRPoint = {
  t: number;
  x: number;
  bl: number;
  blb: number;
  wl: number;
  pre: boolean;
  sae: boolean;
  driver: boolean;
  phase: string;
  cycle: number;
  on: boolean;
  i: number;
};
function point(
  p: Dram,
  t: number,
  x: number,
  bl: number,
  blb: number,
  phase: string,
  cycle = 0,
  wl = false,
  sae = false,
  driver = false,
  eq = false,
): DRPoint {
  const branch = wl ? access(p, bl, x) : { on: false, i: 0 };
  return {
    t,
    x,
    bl,
    blb,
    wl: wl ? p.wl : 0,
    sae,
    driver,
    phase,
    cycle,
    pre: eq,
    ...branch,
  };
}
function readCycle(
  p: Dram,
  start: number,
  initial: number,
  cycle: number,
  refine: number,
  refresh: boolean,
) {
  const ref = p.vdd / 2,
    q0 = p.cl * initial + p.cbl * ref;
  const span = Math.min(p.read, p.delay),
    target = share(initial, ref, p.cl, p.cbl, p.ra, span);
  const sharing: DRPoint[] = [],
    regenerating: DRPoint[] = [];
  let x = initial,
    b = ref,
    last = 0;
  const tscale = Math.min(span, 8 * target.tau);
  for (const t of times(
    linear(0, span, 101),
    linear(0, tscale, 91),
    span >= 270e-12 ? [270e-12] : [],
  )) {
    if (!p.real) {
      const z = share(initial, ref, p.cl, p.cbl, p.ra, t);
      x = z.x;
      b = z.bl;
    } else {
      x = follow(p, x, last, t, (_, v) => (q0 - p.cl * v) / p.cbl, refine);
      b = (q0 - p.cl * x) / p.cbl;
    }
    last = t;
    sharing.push(point(p, start + t, x, b, ref, "电荷分享", cycle, true));
  }
  const chargeError = Math.max(
    ...sharing.map((z) => Math.abs(p.cl * z.x + p.cbl * z.bl - q0)),
  );
  const diff = b - ref + p.noise;
  const saParams = {
    ...p,
    cl: p.cbl + p.cl,
    vcm: (b + ref + p.noise) / 2 + p.common,
    vdiff: diff,
  };
  const amp = sense(saParams);
  const enough = Math.abs(amp.seed) + 1e-12 >= p.budget;
  const enabled =
    !!p.restore && span < p.read && amp.valid && (!refresh || enough);
  const resolved = enabled && amp.bit !== null && amp.time <= p.read - span;
  const sharedX = x,
    sharedBL = b;
  // Positive injection onto BL is applied at the sampling edge only.
  b += p.common + p.noise;
  const other = ref + p.common;
  const duration = p.read - span,
    edge = Number.isFinite(amp.time) ? Math.min(duration, amp.time) : duration;
  const q1 = p.cl * x + p.cbl * b;
  const remain = times(
    linear(0, duration, 110),
    linear(0, edge, 71),
    linear(edge, Math.min(duration, edge + 6 * amp.driver), 71),
  );
  last = 0;
  let blb = other;
  for (const t of remain) {
    if (enabled) {
      const state = amp.sample(t);
      x = follow(p, x, last, t, (s) => amp.sample(s).a, refine);
      b = state.a;
      blb = state.b;
    } else if (!amp.valid) {
      // No extrapolation of the small-signal model outside the supply rails.
      b = sharedBL;
      blb = ref;
      const z = share(sharedX, b, p.cl, p.cbl, p.ra, t);
      if (!p.real) {
        x = z.x;
        b = z.bl;
      } else {
        x = follow(p, x, last, t, (_, v) => (q0 - p.cl * v) / p.cbl, refine);
        b = (q0 - p.cl * x) / p.cbl;
      }
    } else if (!p.real) {
      const z = share(
        sharedX,
        sharedBL + p.common + p.noise,
        p.cl,
        p.cbl,
        p.ra,
        t,
      );
      x = z.x;
      b = z.bl;
    } else {
      x = follow(p, x, last, t, (_, v) => (q1 - p.cl * v) / p.cbl, refine);
      b = (q1 - p.cl * x) / p.cbl;
    }
    last = t;
    if (t === 0 && !p.common && !p.noise) continue;
    // For coincident events keep one sample just before the edge in the graph.
    regenerating.push(
      point(
        p,
        start + span + t,
        x,
        b,
        blb,
        enabled ? (t >= amp.time ? "恢复" : "再生") : "继续分享",
        cycle,
        true,
        enabled,
      ),
    );
  }
  const cut = start + p.read,
    close = point(
      p,
      cut + pre * 1e-5,
      x,
      b,
      blb,
      "关闭 WL",
      cycle,
      false,
      enabled,
    );
  const end = point(
    p,
    cut + pre,
    x,
    ref,
    ref,
    "重预充",
    cycle,
    false,
    false,
    false,
    true,
  );
  const points = [
    ...sharing,
    ...regenerating,
    close,
    { ...end, t: cut + pre * 2e-5 },
    end,
  ];
  return {
    start,
    cut,
    end,
    x,
    b,
    blb,
    points,
    sharing,
    regenerating,
    target,
    chargeError,
    sharedX,
    sharedBL,
    diff,
    amp,
    saParams,
    enabled,
    enough,
    resolved,
    bit: resolved ? amp.bit : null,
    span,
  };
}
export function dram(p: Dram, refine = 1, refresh = false, stored?: number) {
  positive(p.vdd, p.cl, p.cbl, p.ra, p.ax, p.wl, p.read, p.write, refine);
  nonnegative(p.hold, p.delay, p.leak, p.vt, p.gamma, p.budget);
  if (p.bit !== 0 && p.bit !== 1) throw RangeError("写入位应为 0 或 1");
  const ref = p.vdd / 2,
    drive = p.vdd * p.bit,
    initial = p.vdd - drive;
  const writes: DRPoint[] = [],
    holds: DRPoint[] = [];
  let x = initial,
    last = 0;
  for (const t of times(
    linear(0, p.write, 121),
    linear(0, Math.min(p.write, 8 * p.ra * p.cl), 101),
  )) {
    x = p.real
      ? follow(p, x, last, t, () => drive, refine)
      : rc(initial, drive, t, p.ra * p.cl);
    last = t;
    writes.push(
      point(p, t, x, drive, ref, "写 " + p.bit, 0, true, false, true),
    );
  }
  const written = x;
  for (const t of linear(0, p.hold, 141)) {
    x = p.bit ? holdHigh(written, p.leak, p.cl, t) : written;
    holds.push(point(p, p.write + t, x, drive, ref, "隔离保持"));
  }
  if (stored !== undefined) {
    nonnegative(stored);
    if (stored > p.vdd + 1e-10) throw RangeError("原存储电压超出本次电源");
    x = stored;
  }
  const held = x,
    preAt = stored === undefined ? p.write + p.hold : 0,
    readAt = preAt + pre;
  const precharges = [
    point(p, preAt, x, ref, ref, "预充", 1, false, false, false, true),
    point(
      p,
      readAt - pre * 1e-5,
      x,
      ref,
      ref,
      "预充",
      1,
      false,
      false,
      false,
      true,
    ),
  ];
  const first = readCycle(p, readAt, x, 1, refine, refresh);
  const second = readCycle(p, first.end.t + pre, first.x, 2, refine, refresh);
  const minX = ref + (p.budget * (p.cl + p.cbl)) / p.cl;
  const retention =
    p.bit && p.leak > 0 ? Math.max(0, ((written - minX) * p.cl) / p.leak) : NaN;
  const phases =
    stored === undefined
      ? [writes, holds, precharges, first.points, second.points]
      : [precharges, first.points, second.points];
  return {
    written,
    held,
    writes,
    holds,
    precharges,
    first,
    second,
    minX,
    retention,
    preAt,
    readAt,
    phases,
  };
}
/** Binary select for the two-NMOS 3T read stack. RBL discharge uses
 * the explicit on-resistances, with no path to the insulated storage gate. */
export function threeT(p: Dram, x: number, t: number) {
  nonnegative(x, t);
  positive(p.cbl, p.ra);
  const on = x > p.vt && p.wl > p.vt;
  const bl = on ? p.vdd * Math.exp(-t / (2 * p.ra * p.cbl)) : p.vdd;
  return { x, bl, on, i: on ? bl / (2 * p.ra) : 0 };
}
