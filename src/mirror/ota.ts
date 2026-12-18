import {
  deviceOf,
  transistor,
  diode,
  root,
  type Mos,
  type Design,
} from "./model";
import {
  cond,
  solveNetworkWithSources,
  type DiffNetlist,
} from "../differential/mna2x2";
import {
  solveLargeSignalPoint,
  defaultDiffDesign,
} from "../differential/solver";

export function otaDevices(d: Design) {
  const n = { ...deviceOf(d, false), vth0: d.vt };
  const p = {
    ...deviceOf(d, true),
    vth0: d.vtP,
    width: d.wp,
    length: d.lp,
    mobility: d.muP,
    bodyEffect: false,
  };
  return { n, p };
}
// At fixed VP solve F by KCL. With no external load the second KCL
// determines Vo, except on a flat pair of ideal saturation characteristics.
export function otaDC(d: Design) {
  const { n, p } = otaDevices(d),
    dd = d.vdd,
    left = d.vcm + d.vid / 2,
    right = d.vcm - d.vid / 2;
  const ref = diode(p, d.iss / 2);
  const vF0 = dd - ref;
  const tail = {
    ...n,
    width: (2 * d.iss * n.length) / (n.mobility * 1e-6 * d.tailOv ** 2),
    clm: false,
    bodyEffect: false,
    temperature: 300,
  };
  function at(vp: number) {
    const f = root(
      vp,
      dd,
      (v) =>
        transistor(n, left - vp, v - vp, vp).current -
        transistor(p, dd - v, dd - v).current,
      39,
    );
    const m1 = transistor(n, left - vp, f - vp, vp),
      m3 = transistor(p, dd - f, dd - f);
    const balance = (vo: number) =>
      transistor(n, right - vp, vo - vp, vp).current -
      transistor(p, dd - f, dd - vo).current;
    const vo = d.clamped ? d.out : d.vid === 0 ? f : root(vp, dd, balance, 39);
    const m2 = transistor(n, right - vp, vo - vp, vp),
      m4 = transistor(p, dd - f, dd - vo);
    const m5 = transistor(tail, d.vt + d.tailOv, vp);
    return {
      vp,
      f,
      vo,
      m1,
      m2,
      m3,
      m4,
      m5,
      net: m4.current - m2.current,
      residual: m1.current + m2.current - m5.current,
    };
  }
  const vp = root(
    0,
    Math.max(0, Math.min(dd, left, right, d.clamped ? d.out : dd)),
    (x) => -at(x).residual,
    42,
  );
  const q = at(vp);
  const unique = d.clamped || q.m2.gds + q.m4.gds > 0;
  const devices = [q.m1, q.m2, q.m3, q.m4, q.m5];
  const failures: string[] = [];
  if (
    Math.abs(q.residual) > 1e-9 ||
    Math.abs(q.m1.current - q.m3.current) > 1e-9 ||
    (!d.clamped && Math.abs(q.net) > 1e-9) ||
    vp > q.vo ||
    q.m5.current < 1e-12
  )
    failures.push("直流 KCL 无有效解");
  if (left < 0 || right < 0 || Math.max(left, right) > dd)
    failures.push("输入越过电源轨");
  if (!unique) failures.push("理想模型输出电压不唯一");
  const regions = devices.flatMap((m, i) =>
    m.region === "cutoff" || m.margin < -1e-7
      ? ["M" + (i + 1) + (m.region === "cutoff" ? " 截止" : " 线性区")]
      : [],
  );
  const hi = dd - Math.max(0, q.m4.overdrive),
    lo = Math.max(0, right - q.m2.threshold);
  const min =
    d.tailOv +
    root(
      0,
      Math.max(dd, 4),
      (vg) =>
        transistor(n, vg, Math.max(0, vF0 - d.tailOv), d.tailOv).current -
        d.iss / 2,
    );
  const max = Math.min(dd, vF0 + n.vth0 - 0.0015 * (d.temp - 300));
  return { ...q, unique, devices, failures, regions, hi, lo, min, max, vF0 };
}
export type OtaPoint = ReturnType<typeof otaDC>;
export function otaLinear(d: Design, q: OtaPoint) {
  const mos = (
    t: Mos,
    drain: string,
    gate: string,
    source: string,
    pm = false,
  ) => ({
    d: drain,
    g: gate,
    s: source,
    b: "0",
    gm: d.small ? (pm ? d.gmP : d.gm) : t.gm,
    gmb: d.small ? (pm || !d.body ? 0 : d.gmb) : t.gmb,
    gds: d.small ? cond(pm ? d.roP : d.ro) : t.gds,
  });
  const [m1, m2, m3, m4] = [
    mos(q.m1, "f", "in1", "vp"),
    mos(q.m2, "out", "in2", "vp"),
    mos(q.m3, "f", "f", "0", true),
    mos(q.m4, "out", "f", "0", true),
  ];
  const net: DiffNetlist = {
    mos: [m1, m2, m3, m4],
    branches: [{ a: "vp", b: "0", g: q.m5.gds + (d.finite ? 1 / d.rss : 0) }],
  };
  const z = (re: number) => ({ re, im: 0 });
  function probe(v1: number, v2: number, vo?: number) {
    const r = solveNetworkWithSources(
      net,
      { in1: z(v1), in2: z(v2), ...(vo === undefined ? {} : { out: z(vo) }) },
      {},
    );
    if (!r) return null;
    const f = r.f.re,
      vp = r.vp.re,
      out = r.out.re;
    const i2 = m2.gm * (v2 - vp) - m2.gmb * vp + m2.gds * (out - vp);
    const i4 = -m4.gm * f - m4.gds * out;
    const i1 = m1.gm * (v1 - vp) - m1.gmb * vp + m1.gds * (f - vp);
    return { f, vp, out, i1, i2, i4, i: i4 - i2 };
  }
  const sc = probe(0.5, -0.5, 0),
    test = probe(0, 0, 1),
    dm = probe(0.5, -0.5),
    cm = probe(1, 1);
  const gm = sc?.i ?? null;
  const rout = test && test.i < 0 ? -1 / test.i : Infinity;
  const gain = dm?.out ?? null;
  const cmGain = cm ? (Math.abs(cm.out) < 1e-12 ? 0 : cm.out) : null;
  const cmrr =
    cmGain === null || gain === null
      ? null
      : cmGain === 0
        ? Infinity
        : Math.abs(gain / cmGain);
  const approxR = 1 / (m2.gds + m4.gds);
  const approxCM = !d.finite
    ? 0
    : m3.gm > 0
      ? -(m1.gm / m3.gm) / (1 + 2 * m1.gm * d.rss)
      : null;
  const reference = solveLargeSignalPoint(
    d.vid,
    d.vcm,
    d.iss,
    q.m1.k,
    q.m1.threshold,
    d.vdd,
    0,
    0,
    0,
  );
  return {
    net,
    gm,
    rout,
    gain,
    cmGain,
    cmrr,
    sc,
    dm,
    cm,
    test,
    approxR,
    approxCM,
    approxGm: m1.gm,
    approxGain: m1.gm * approxR,
    reference,
  };
}
export function differentialBias(d: Design, i = d.iss, r = d.rss) {
  const t = defaultDiffDesign("common-mode");
  t.values = {
    ...t.values,
    vdd: d.vdd,
    vcm: d.vcm,
    vdiff: d.vid,
    iss: i,
    wUm: d.w,
    lUm: d.l,
    muCoxUaV2: d.mob,
    vth0: d.vt,
    rss: r,
    vovTail: d.tailOv,
    lambda: d.lambda,
    gm: d.gm,
    ro: d.ro,
    gmb: d.gmb,
  };
  t.patches = {
    ...t.patches,
    rss: Number.isFinite(r),
    clm: d.clm || d.small,
    body: d.body,
  };
  t.paramMode = d.small ? "small-signal" : "device";
  return t;
}
