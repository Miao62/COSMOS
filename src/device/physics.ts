import { channelCurrent } from "./channel";
/** Long-channel teaching model. Forward bias magnitudes in V, geometry in µm,
 * process transconductance in µA/V². Returned currents and conductances use SI.
 * Terminal currents use the passive sign convention (positive into the drain).
 */
export type Polarity = "NMOS" | "PMOS";
export type Region = "cutoff" | "triode" | "saturation";
export type Device = {
  polarity: Polarity;
  gate: number;
  drain: number;
  body: number;
  width: number;
  length: number;
  vth0: number;
  mobility: number;
  lambda: number;
  gamma: number;
  temperature: number;
  clm: boolean;
  bodyEffect: boolean;
  target: number | null;
};
export type Numeric = Exclude<
  keyof Device,
  "polarity" | "clm" | "bodyEffect" | "target"
>;
export type Variable = Numeric | "threshold" | "overdrive" | "muEff";
export const limits: Record<Numeric, readonly [number, number]> = {
  gate: [0, 2.5],
  drain: [0, 2.5],
  body: [0, 1.5],
  width: [0.2, 80],
  length: [0.18, 4],
  vth0: [0.18, 1.1],
  mobility: [15, 700],
  lambda: [0, 0.3],
  gamma: [0, 1],
  temperature: [250, 400],
};
export const clamp = (n: number, a: number, b: number) =>
  Math.min(b, Math.max(a, n));
export function device(polarity: Polarity = "NMOS"): Device {
  return {
    polarity,
    gate: 0.9,
    drain: 0.85,
    body: 0,
    width: 4,
    length: 1,
    vth0: 0.45,
    mobility: polarity === "NMOS" ? 220 : 95,
    lambda: 0.08,
    gamma: 0.42,
    temperature: 300,
    clm: true,
    bodyEffect: true,
    target: null,
  };
}
export function physics(p: Device) {
  const sign = p.polarity === "NMOS" ? 1 : -1;
  const mobility = p.mobility * (p.temperature / 300) ** -1.5;
  const phi = 0.7,
    eta = p.bodyEffect ? p.gamma / (2 * Math.sqrt(phi + p.body)) : 0;
  const threshold =
    p.vth0 -
    0.0015 * (p.temperature - 300) +
    (p.bodyEffect ? p.gamma * (Math.sqrt(phi + p.body) - Math.sqrt(phi)) : 0);
  const overdrive = p.gate - threshold,
    d = p.drain,
    k = (mobility * 1e-6 * p.width) / p.length;
  const lambda = p.clm ? p.lambda : 0;
  const region: Region =
    overdrive <= 0 ? "cutoff" : d < overdrive ? "triode" : "saturation";
  let current = 0,
    gm = 0,
    gds = 0;
  if (region === "triode") {
    current = channelCurrent(k, overdrive, d);
    gm = k * d;
    gds = k * (overdrive - d);
  }
  if (region === "saturation") {
    const ideal = 0.5 * k * overdrive ** 2;
    current = ideal * (1 + lambda * d);
    gm = k * overdrive * (1 + lambda * d);
    gds = ideal * lambda;
  }
  const ro = gds === 0 ? Infinity : 1 / gds;
  return {
    region,
    current,
    id: sign * current,
    gm,
    gds,
    ro,
    gain: gm === 0 && gds === 0 ? null : gm * ro,
    gmb: gm * eta,
    eta,
    threshold,
    overdrive,
    k,
    mobility,
    sign,
    vg: sign * p.gate,
    vd: sign * d,
    vs: 0,
    vb: -sign * p.body,
    vth: sign * threshold,
  };
}
export type Point = ReturnType<typeof physics>;
export function readValue(p: Device, key: Variable) {
  return key === "muEff"
    ? physics(p).mobility
    : key === "threshold" || key === "overdrive"
      ? physics(p)[key]
      : p[key];
}
export function range(p: Device, key: Variable): readonly [number, number] {
  if (key === "muEff") {
    const scale = (p.temperature / 300) ** -1.5;
    return [limits.mobility[0] * scale, limits.mobility[1] * scale];
  }
  if (key === "threshold") {
    const offset = physics(p).threshold - p.vth0;
    return limits.vth0.map((v) => v + offset) as [number, number];
  }
  if (key === "overdrive") {
    const th = physics(p).threshold;
    return [-th, limits.gate[1] - th];
  }
  return limits[key];
}
// Exactly one dependent variable in design mode. An infeasible proposal leaves
// the last feasible operating point intact, including its captured current.
export function constrained(p: Device, patch: Partial<Device>): Device {
  const q = { ...p, ...patch };
  if (q.target === null) return q;
  const unit = physics({ ...q, width: 1 }).current;
  const width = q.target / unit;
  if (!(
    q.target > 0 &&
    Number.isFinite(width) &&
    width >= limits.width[0] - 1e-9 &&
    width <= limits.width[1] + 1e-9
  ))
    return p;
  return { ...q, width: clamp(width, ...limits.width) };
}
export function setValue(p: Device, key: Variable, value: number): Device {
  if (!Number.isFinite(value) || (key === "width" && p.target !== null))
    return p;
  const val = clamp(value, ...range(p, key)),
    op = physics(p);
  if (key === "muEff")
    return constrained(p, { mobility: val * (p.temperature / 300) ** 1.5 });
  if (key === "threshold")
    return constrained(p, { vth0: p.vth0 + val - op.threshold });
  if (key === "overdrive") return constrained(p, { gate: val + op.threshold });
  return constrained(p, { [key]: val });
}
export function toggleLock(p: Device): Device {
  if (p.target !== null) return { ...p, target: null };
  const target = physics(p).current;
  return target > 0 ? { ...p, target } : p;
}
export function changePolarity(p: Device, polarity: Polarity) {
  if (p.polarity === polarity) return p;
  return constrained(p, { polarity, mobility: device(polarity).mobility });
}
export type Demo = "formation" | "pinch" | "scaling" | "efficiency";
export function demoFrame(origin: Device, demo: Demo, t: number): Device {
  const smooth = clamp(t, 0, 1) ** 2 * (3 - 2 * clamp(t, 0, 1));
  const base = { ...origin, target: null, body: 0 };
  if (demo === "formation") {
    const q = { ...base, vth0: 0.45, drain: 0.85 };
    return { ...q, gate: 0.9 * smooth };
  }
  if (demo === "pinch") {
    const q = { ...base, vth0: 0.45 };
    return { ...q, gate: physics(q).threshold + 0.5, drain: 1.4 * smooth };
  }
  const q = {
    ...origin,
    target: null,
    width: Math.min(origin.width, demo === "efficiency" ? 20 : 40),
  };
  const previous = physics(q);
  const valid =
    previous.overdrive > 0 &&
    previous.current > 0 &&
    (demo === "scaling" || previous.region === "saturation");
  const u = valid ? previous.overdrive : clamp(previous.overdrive, 0.3, 0.7);
  if (!valid) {
    q.gate = physics(q).threshold + u;
    q.drain = Math.max(q.drain, u + 0.15);
  }
  if (demo === "scaling" && physics(q).gds === 0) {
    q.clm = true;
    q.lambda = q.lambda || 0.08;
  }
  if (demo === "scaling") return { ...q, width: q.width * (1 + smooth) };
  return setValue(toggleLock(q), "overdrive", u * (1 - 0.5 * smooth));
}
