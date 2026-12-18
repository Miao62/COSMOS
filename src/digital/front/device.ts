import { bisect, mos, pass, type Circuit, type Options } from "../mos";
import { positive, requireRange } from "./math";
export type DeviceParams = {
  pmos: number;
  vdd: number;
  vt: number;
  vtp: number;
  wn: number;
  wp: number;
  muN: number;
  muP: number;
  vgs: number;
  vds: number;
  vsb?: number;
  gamma?: number;
  lambda?: number;
  phi?: number;
  vcrit?: number;
  unitCin?: number;
  unitCd?: number;
};
export const deviceDefaults = {
  pmos: 0,
  vdd: 1.2,
  vt: 0.4,
  vtp: 0.4,
  wn: 1,
  wp: 2,
  muN: 200e-6,
  muP: 100e-6,
  vgs: 1.2,
  vds: 0.1,
};
export function devicePoint(p: DeviceParams) {
  const {
    vdd,
    vgs,
    vds,
    vsb = 0,
    lambda = 0,
    gamma = 0,
    phi = 0.6,
    vcrit,
    unitCin = 1e-15,
    unitCd = 0.5e-15,
  } = p;
  positive("VDD", vdd);
  requireRange("栅压幅值", vgs, 0, vdd);
  requireRange("漏压幅值", vds, 0, vdd);
  requireRange("体反偏", vsb, 0);
  positive("单位 Cin", unitCin);
  positive("单位 Cd", unitCd);
  for (const w of [p.wn, p.wp]) requireRange("W/L", w, 0.25, 32);
  positive("μnCox", p.muN);
  positive("μpCox", p.muP);
  positive("Vtn", p.vt);
  positive("|Vtp|", p.vtp);
  const sign = p.pmos ? -1 : 1,
    s = p.pmos ? vdd : 0,
    g = s + sign * vgs,
    d = s + sign * vds,
    b = s - sign * vsb;
  const bn = p.muN * p.wn,
    bp = p.muP * p.wp;
  const w = p.pmos ? p.wp : p.wn,
    vt = p.pmos ? p.vtp : p.vt,
    beta = p.pmos ? bp : bn;
  const m = mos(vgs, vds, beta, vt, { lambda, gamma, phi, vsb, vcrit });
  const ron = m.u > 0 ? 1 / (beta * m.u) : Infinity;
  const tangent = m.gds > 0 ? 1 / m.gds : Infinity;
  const chord = vds === 0 ? ron : m.i > 0 ? vds / m.i : Infinity;
  return {
    ...m,
    bn,
    bp,
    beta,
    vt,
    w,
    s,
    g,
    d,
    b,
    ron,
    tangent,
    chord,
    cin: w * unitCin,
    cd: w * unitCd,
  };
}
export function deviceCircuit(p: DeviceParams): Circuit {
  const { w, s, g, d, b, cin, cd } = devicePoint(p);
  const nodes = Object.entries({ S: s, G: g, D: d, B: b }).map(
    ([id, initial]) => ({
      id,
      name: id,
      initial,
      c: id === "D" ? cd : id === "G" ? cin : 0,
    }),
  );
  return {
    devices: [
      {
        id: "M",
        type: p.pmos ? "p" : "n",
        g: "G",
        d: "D",
        s: "S",
        b: "B",
        wl: w,
        model: "digital-switch",
      },
    ],
    nodes,
    sources: nodes.map((n) => ({ node: n.id, value: n.initial })),
  };
}
/** Separate low-current model. I0 is referenced to Vg=0, unshifted Vt and
 * drain voltage large against thermal voltage in this *off-state* study. */
export function offLeak(
  vg: number,
  vds: number,
  shift: number,
  temp = 300,
  n = 1.5,
  i0 = 1e-9,
) {
  requireRange("温度", temp, 150, 600);
  positive("斜率系数", n);
  positive("关断电流", i0);
  requireRange("VDS", vds, 0);
  requireRange("阈值偏移", shift, -0.2, 0.2);
  requireRange("关断栅压", vg, -0.3, 0.3);
  const ut = (1.380649e-23 * temp) / 1.602176634e-19;
  const ratio = Math.exp(-shift / (n * ut));
  const current =
    i0 * Math.exp((vg - shift) / (n * ut)) * -Math.expm1(-vds / ut);
  if (!Number.isFinite(current + ratio))
    throw RangeError("弱反型近似超出数值范围");
  return { ut, ratio, current };
}
export function equivalentSwitch(
  vds: number,
  on: boolean,
  r: number,
  cin: number,
  cd: number,
) {
  positive("Ron", r);
  positive("Cin", cin);
  positive("Cd", cd);
  requireRange("VDS", vds, 0);
  return { i: on ? vds / r : 0, ron: on ? r : Infinity, cin, cd };
}
export type PassParameters = {
  vdd: number;
  vt: number;
  bn: number;
  cl: number;
  gamma?: number;
  lambda?: number;
  phi?: number;
  vcrit?: number;
};
export function transferPoint(p: PassParameters, a: number, x: number) {
  const { vdd, vt, bn, cl, gamma = 0, lambda = 0, phi = 0.6, vcrit } = p;
  positive("VDD", vdd);
  positive("Vt", vt);
  positive("βn", bn);
  positive("Cₓ", cl);
  requireRange("A", a, 0, vdd);
  requireRange("X", x, 0, vdd);
  const opts: Options = { gamma, lambda, phi, vcrit };
  const q = pass("n", vdd, a, x, 0, bn, vt, opts);
  const limit = bisect(
    (v) => vdd - v - vt - gamma * (Math.sqrt(phi + v) - Math.sqrt(phi)),
    0,
    vdd,
  );
  const end = Number.isFinite(limit)
    ? a <= limit
      ? a
      : x > limit
        ? x
        : limit
    : x;
  const source = a === x ? "A = X" : q.source === a ? "A" : "X";
  return { ...q, limit, end, sourceName: source, dx: q.i / cl };
}
export function scaleDevice(k: number, locked = false) {
  requireRange("κ", k, 1, 4);
  const c = 10e-15 / k,
    v = locked ? 1.2 : 1.2 / k;
  return {
    k,
    c,
    v,
    delay: locked ? NaN : 20e-12 / k,
    area: 1 / k ** 2,
    density: k ** 2,
    energy: c * v ** 2,
  };
}

/** Course die-yield model with clustering parameter 3. The baseline
 * defect count is dimensionless. Counted die slots ignore edge losses. */
export function unitCost(
  k: number,
  waferCost: number,
  slots: number,
  defects: number,
) {
  const { area } = scaleDevice(k);
  positive("每片价格", waferCost);
  requireRange("基准可排裸片数", slots, 1, 1e6);
  if (!Number.isInteger(slots)) throw RangeError("基准可排裸片数必须为整数");
  requireRange("基准缺陷数", defects, 0, 1e3);
  const idealCount = slots / area;
  const dieCount = Math.floor(idealCount + 4 * Number.EPSILON * idealCount);
  const yieldRate = (1 + (defects * area) / 3) ** -3;
  const good = yieldRate * dieCount;
  return { dieCount, yieldRate, good, cost: waferCost / good };
}

/** Compute elapsed time by quadrature of dt=C dX/I(X). Approach the
 * asymptotic cutoff only to 99%, avoiding the singularity at I=0. */
export function transferWave(p: PassParameters, a: number, x0: number) {
  const start = transferPoint(p, a, x0);
  if (!start.i || Math.abs(start.end - x0) < 1e-10)
    return [
      { t: 0, x: x0, i: start.i },
      { t: 100e-12, x: x0, i: start.i },
    ];
  const out = [{ t: 0, x: x0, i: start.i }];
  const point = (x: number) => transferPoint(p, a, x).i;
  for (let k = 1; k <= 125; k++) {
    const x = x0 + (start.end - x0) * (1 - 100 ** (-k / 125));
    const prev = out[k - 1],
      i = point(x),
      mid = point((x + prev.x) / 2);
    const dt = (p.cl * (x - prev.x) * (1 / prev.i + 4 / mid + 1 / i)) / 6;
    if (!Number.isFinite(dt) || dt <= 0)
      throw RangeError("电流已接近截止，无法继续积分");
    out.push({ t: prev.t + dt, x, i });
  }
  return out;
}
