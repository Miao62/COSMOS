import { device, physics, type Device } from "../device/physics";
import { casResistance } from "../amplifier/topologies";
export const experiments = {
  basic: ["基础电流镜", "Current Mirror", "电流"],
  scaling: ["电流缩放", "Current Scaling", "阵列"],
  distribution: ["多支路分配", "Current Distribution", "分配"],
  pvt: ["工艺与失配", "PVT & Mismatch", "工艺"],
  cascode: ["共源共栅电流镜", "Cascode Mirror", "屏蔽"],
  wide: ["低压共源共栅", "Wide-Swing Cascode", "余量"],
  generator: ["偏置电压生成", "Bias Generator", "偏置"],
  network: ["放大器偏置", "Bias Network", "应用"],
  active: ["有源电流镜", "Active Mirror", "信号"],
  ota: ["五管 OTA", "5-Transistor OTA", "跨导"],
} as const;
export type Lesson = keyof typeof experiments;
export type Bias =
  "diode" | "stack" | "scale" | "resistor" | "follower" | "auto" | "manual";
export type Circuit = "basic" | "cascode" | "wide";
export type Application = "cs" | "load" | "sf" | "cg" | "tail" | "cascode";
export interface Design {
  id: Lesson;
  circuit: Circuit;
  bias: Bias;
  application: Application;
  pmos: boolean;
  clm: boolean;
  body: boolean;
  mis: boolean;
  small: boolean;
  array: boolean;
  finite: boolean;
  clamped: boolean;
  divider: boolean;
  branches: number[];
  vdd: number;
  out: number;
  ref: number;
  w: number;
  l: number;
  w2: number;
  l2: number;
  units: number;
  copies: number;
  series: number;
  mob: number;
  vt: number;
  lambda: number;
  lambda2: number;
  temp: number;
  dv: number;
  dk: number;
  extra: number;
  vb: number;
  scale: number;
  res: number;
  fixed: number;
  div: number;
  rb: number;
  cb: number;
  freq: number;
  amplitude: number;
  test: number;
  gm: number;
  gmb: number;
  ro: number;
  gmP: number;
  roP: number;
  rss: number;
  iss: number;
  vcm: number;
  vid: number;
  vtP: number;
  tailOv: number;
  wp: number;
  lp: number;
  muP: number;
}
export function design(id: Lesson = "basic"): Design {
  const circuit =
    id === "wide" || id === "cascode"
      ? id
      : id === "generator"
        ? "wide"
        : "basic";
  return {
    id,
    circuit,
    bias: id === "generator" ? "scale" : "auto",
    application: "cs",
    pmos: false,
    clm: ![
      "basic",
      "scaling",
      "distribution",
      "pvt",
      "generator",
      "wide",
    ].includes(id),
    body: false,
    mis: id === "pvt",
    small: false,
    array: id === "scaling",
    finite: id === "ota",
    clamped: false,
    divider: false,
    branches: [0.5, 1, 2, 2.5, 5],
    vdd: 1.8,
    out: 1,
    ref: 100e-6,
    w: 12.5,
    l: 0.5,
    w2: 12.5,
    l2: 0.5,
    units: 2,
    copies: 5,
    series: 1,
    mob: 200,
    vt: 0.4,
    lambda: 0.08,
    lambda2: 0.08,
    temp: 300,
    dv: id === "pvt" ? 0.005 : 0,
    dk: 0,
    extra: 0,
    vb: 0.8,
    scale: 0.25,
    res: 2000,
    fixed: 0.6,
    div: 1 / 3,
    rb: 1e6,
    cb: 10e-12,
    freq: 1e5,
    amplitude: 0.14,
    test: 0.001,
    gm: 0.002,
    gmb: 0.0003,
    ro: 1e5,
    gmP: 0.001,
    roP: 1e5,
    rss: 50000,
    iss: 0.0002,
    vcm: 0.95,
    vid: 0,
    vtP: 0.42,
    tailOv: 0.2,
    wp: 25,
    lp: 0.5,
    muP: 100,
  };
}
export function ratio(d: Design) {
  return d.array ? d.copies / (d.units * d.series) : d.w2 / d.l2 / (d.w / d.l);
}
export function setRatio(d: Design, n: number) {
  return { ...d, array: false, w2: (d.w * n * d.l2) / d.l };
}
export function deviceOf(d: Design, pmos = d.pmos): Device {
  return {
    ...device(pmos ? "PMOS" : "NMOS"),
    width: d.w,
    length: d.l,
    mobility: d.mob,
    lambda: d.lambda,
    vth0: d.vt,
    temperature: d.temp,
    bodyEffect: d.body,
    clm: d.clm,
  };
}
// Continuously extend the CLM factor through the triode region. Use the
// Device Lab saturation model and the same derivative on either side of pinch-off.
export function transistor(
  base: Device,
  gate: number,
  drain: number,
  body = 0,
) {
  const p = physics({
    ...base,
    gate,
    drain: Math.max(0, drain),
    body: Math.max(0, body),
  });
  if (p.region === "triode" && base.clm) {
    const f = 1 + base.lambda * Math.max(0, drain);
    p.gds = p.gds * f + base.lambda * p.current;
    p.gm *= f;
    p.gmb *= f;
    p.current *= f;
    p.id *= f;
    p.ro = p.gds ? 1 / p.gds : Infinity;
    p.gain = p.gds ? p.gm / p.gds : Infinity;
  }
  return {
    ...p,
    drain,
    gate,
    margin: Math.abs(drain - p.overdrive) < 1e-9 ? 0 : drain - p.overdrive,
  };
}
export type Mos = ReturnType<typeof transistor>;
export function root(
  lo: number,
  hi: number,
  f: (x: number) => number,
  count = 44,
) {
  let mid = (lo + hi) / 2;
  for (let j = 0; j < count; j++) {
    mid = (lo + hi) / 2;
    const v = f(mid);
    if (Math.abs(v) < 1e-17) return mid;
    if (v < 0) lo = mid;
    else hi = mid;
  }
  return mid;
}
export function diode(base: Device, i: number, body = 0) {
  const point = transistor(base, 0, 0, body);
  if (i <= 0) return 0;
  const ideal = point.threshold + Math.sqrt((2 * i) / point.k);
  return base.clm && base.lambda
    ? root(0, ideal, (v) => transistor(base, v, v, body).current - i)
    : ideal;
}
export function seriesPair(
  low: Device,
  high: Device,
  gate: number,
  top: number,
  bias: number,
) {
  const u = Math.max(0, top);
  const y = root(
    0,
    u,
    (x) =>
      transistor(low, gate, x).current -
      transistor(high, bias - x, u - x, x).current,
    38,
  );
  return {
    y,
    bottom: transistor(low, gate, y),
    upper: transistor(high, bias - y, u - y, y),
  };
}
// Ref node is a diode voltage for a simple or conventional mirror, and the
// drain of M0 in the wide-swing connection. Both stacked branches share VB.
export function reference(d: Design) {
  const s = deviceOf(d),
    r = d.ref,
    n = ratio(d),
    base = diode(s, r),
    diode1 = transistor(s, base, base);
  const ov = diode1.overdrive,
    stack = base + diode(s, r, base);
  const t = transistor(s, 0, 0);
  const scaled = diode({ ...s, width: s.width * d.scale }, r);
  const minX = root(
    0,
    Math.max(2, 2 * ov),
    (x) => transistor(s, t.threshold + x, x).current - r,
  );
  const target = minX + d.extra,
    control = diode(s, r, target);
  const ideal = control + target;
  const biases = {
    diode: base,
    stack,
    scale: scaled,
    resistor: base + r * d.res,
    follower: stack - diode(s, r * 0.01),
    manual: d.vb,
    auto: ideal,
  };
  const wide = d.circuit === "wide",
    cas = d.circuit === "cascode";
  let gate = base,
    x = base,
    top = cas ? stack : base,
    bias = cas
      ? d.bias === "manual"
        ? d.vb
        : stack
      : wide
        ? biases[d.bias]
        : base;
  let m0: Mos | null = cas
    ? transistor(s, stack - base, stack - base, base)
    : null;
  let bottom = diode1;
  if (wide) {
    const vb = (g: number) => (d.bias === "resistor" ? g + r * d.res : bias);
    const pair = (g: number) => seriesPair(s, s, g, g, vb(g));
    gate = root(
      0,
      Math.max(4, base + stack),
      (g) => pair(g).bottom.current - r,
      40,
    );
    const ref = pair(gate);
    x = ref.y;
    bottom = ref.bottom;
    m0 = ref.upper;
    top = gate;
    bias = vb(gate);
  }
  const errors: string[] = [];
  if (
    top > d.vdd + 1e-9 ||
    bias > d.vdd + 1e-9 ||
    bias < 0 ||
    Math.abs(bottom.current - r) > 1e-10 ||
    (d.bias === "follower" && wide && stack > d.vdd)
  )
    errors.push("参考或偏置无法建立");
  if (bottom.margin < -1e-8 || (m0 && m0.margin < -1e-8))
    errors.push("参考支路退出饱和");
  const outDev = {
    ...s,
    width: s.width * n,
    vth0: s.vth0 + (d.mis ? d.dv : 0),
    mobility: s.mobility * (1 + (d.mis ? d.dk : 0)),
    lambda: d.mis ? d.lambda2 : d.lambda,
  };
  const upper = { ...s, width: s.width * n };
  const aux =
    wide && ["scale", "diode", "follower", "stack"].includes(d.bias)
      ? r * (d.bias === "follower" ? 1.01 : 1)
      : 0;
  return {
    s,
    n,
    x,
    gate,
    bias,
    biases,
    top,
    ov,
    stack,
    minX,
    bottom,
    m0,
    errors,
    outDev,
    upper,
    aux,
  };
}
export type Reference = ReturnType<typeof reference>;
export function output(d: Design, r: Reference, voltage = d.out) {
  const rail = d.pmos ? d.vdd - voltage : voltage;
  const pair =
    d.circuit === "basic"
      ? null
      : seriesPair(r.outDev, r.upper, r.gate, rail, r.bias);
  const m2 = pair?.bottom ?? transistor(r.outDev, r.gate, rail),
    m3 = pair?.upper;
  const y = pair?.y ?? rail,
    margin = Math.min(m2.margin, m3?.margin ?? Infinity);
  const i = m2.current,
    raw = (i - r.n * d.ref) / (r.n * d.ref),
    eps = Math.abs(raw) < 1e-9 ? 0 : raw;
  const ro2 = d.small ? d.ro : m2.ro,
    ro3 = d.small ? d.roP : (m3?.ro ?? Infinity);
  const g = d.small
    ? d.gmP + (d.body ? d.gmb : 0)
    : (m3?.gm ?? 0) + (m3?.gmb ?? 0);
  const rout = m3 ? casResistance(ro2, ro3, g) : ro2;
  const shield = m3
    ? ro3 === Infinity
      ? 0
      : 1 / (1 + g * ro3 + ro3 / ro2)
    : 1;
  return {
    m2,
    m3,
    y,
    margin,
    i,
    eps,
    rout,
    shield,
    valid:
      !r.errors.length &&
      rail >= 0 &&
      rail <= d.vdd &&
      margin >= -1e-8 &&
      m2.overdrive > 0 &&
      (!m3 || m3.overdrive > 0),
  };
}
export function solveMirror(d: Design) {
  const r = reference(d),
    o = output(d, r);
  const errors = r.errors.slice();
  if (o.m2.overdrive <= 0 || (o.m3 && o.m3.overdrive <= 0))
    errors.push("输出管截止");
  else if (o.margin < -1e-8) errors.push("输出进入线性区");
  const signed = (v: number) => (d.pmos ? d.vdd - v : v);
  const at = (x: number) => output(d, r, signed(x));
  const min =
    d.circuit === "basic"
      ? Math.max(0, o.m2.overdrive)
      : root(0, Math.max(4, d.vdd), (x) => at(x).margin + 1e-9, 35);
  const rail = d.pmos ? d.vdd - d.out : d.out;
  const low = Math.max(0, rail - d.test),
    high = Math.min(d.vdd, rail + d.test);
  const di = at(high).i - at(low).i;
  const rt = Math.abs(di) < 1e-15 ? Infinity : (high - low) / di;
  const fixed = transistor(r.outDev, d.divider ? d.div * d.vdd : d.fixed, rail);
  const refG = d.small ? d.gm : r.bottom.gm,
    refRo = d.small ? d.ro : r.bottom.ro;
  const gm2 = d.small ? d.gm * r.n : o.m2.gm;
  const ai = refG + 1 / refRo > 0 ? gm2 / (refG + 1 / refRo) : 0;
  const iv =
    d.id === "distribution"
      ? d.branches.reduce((sum, n) => sum + (o.i * n) / r.n, 0)
      : o.i;
  const power = d.vdd * (d.ref + iv + r.aux);
  return {
    r,
    o,
    min,
    rt,
    di,
    delta: high - low,
    fixed,
    ai,
    totalOutput: iv,
    power,
    errors,
    signed,
  };
}
export type Mirror = ReturnType<typeof solveMirror>;
export function isolation(d: Design) {
  const w = 2 * Math.PI * d.freq * d.rb * d.cb;
  return {
    mag: w / Math.hypot(1, w),
    phase: Math.atan2(1, w),
    fc: 1 / (2 * Math.PI * d.rb * d.cb),
  };
}
