import type { Region } from "../device/physics";
import { channelCurrent } from "../device/channel";

export type Fet = {
  id: string;
  type: "n" | "p";
  g: string;
  d: string;
  s: string;
  b: string;
  wl: number;
  model: string;
};
export type Net = { id: string; name: string; initial: number; c: number };
export type Drive = { node: string; value: number | ((t: number) => number) };
export type Circuit = { devices: Fet[]; nodes: Net[]; sources: Drive[] };
export type Options = {
  lambda?: number;
  gamma?: number;
  phi?: number;
  vsb?: number;
  vcrit?: number;
};
export type Branch = {
  i: number;
  gm: number;
  gds: number;
  vth: number;
  u: number;
  sat: number;
  region: Region;
};
/** Normalized terminal voltages. Digital CLM starts at pinch-off; unlike the
 * legacy analog convention, the multiplier is exactly 1 at the join. */
export function mos(
  vgs: number,
  vds: number,
  beta = 200e-6,
  vt = 0.4,
  options: Options = {},
): Branch {
  const {
    lambda = 0,
    gamma = 0,
    phi = 0.6,
    vsb = 0,
    vcrit = Infinity,
  } = options;
  if (
    !(
      beta >= 0 &&
      vds >= 0 &&
      phi > 0 &&
      vsb >= -phi &&
      vcrit > 0 &&
      lambda >= 0 &&
      gamma >= 0
    ) ||
    !Number.isFinite(vgs + vds + beta + vt + lambda + gamma + phi + vsb)
  )
    throw RangeError("请检查器件参数及端口电压");
  const vth = vt + gamma * (Math.sqrt(phi + vsb) - Math.sqrt(phi)),
    u = vgs - vth,
    sat = Math.max(0, Math.min(u, vcrit));
  if (u <= 0) return { i: 0, gm: 0, gds: 0, vth, u, sat, region: "cutoff" };
  const x = Math.min(sat, vds);
  const i = channelCurrent(beta, u, x);
  if (vds < sat)
    return {
      i,
      gm: beta * x,
      gds: beta * (u - vds),
      vth,
      u,
      sat,
      region: "triode",
    };
  const scale = 1 + lambda * (vds - sat);
  return {
    i: i * scale,
    gm: beta * sat * scale - (u <= vcrit ? lambda * i : 0),
    gds: i * lambda,
    vth,
    u,
    sat,
    region: "saturation",
  };
}
/** i > 0 is conventional current from a to b, regardless of polarity. */
export function pass(
  type: "n" | "p",
  gate: number,
  a: number,
  b: number,
  body: number,
  beta = 200e-6,
  vt = 0.4,
  options: Options = {},
) {
  const k = type === "n" ? 1 : -1,
    source = (a - b) * k >= 0 ? b : a,
    drain = source === b ? a : b;
  const vgs = k * (gate - source),
    vds = Math.abs(a - b),
    vsb = k * (source - body);
  const q = mos(vgs, vds, beta, vt, { ...options, vsb: Math.max(0, vsb) });
  return {
    ...q,
    i: a === b || !q.i ? 0 : Math.sign(a - b) * q.i,
    source,
    drain,
    vgs,
    vds,
    vsb,
    valid: vsb >= -1e-9,
  };
}
export function bisect(
  fn: (x: number) => number,
  lo: number,
  hi: number,
  tol = 1e-12,
) {
  if (!(tol > 0 && hi >= lo)) return NaN;
  const a = fn(lo),
    b = fn(hi);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return NaN;
  if (!a) return lo;
  if (!b) return hi;
  if (Math.sign(a) === Math.sign(b)) return NaN;
  for (let j = 0; j < 120 && hi - lo > tol; j++) {
    const x = (lo + hi) / 2,
      f = fn(x);
    if (!Number.isFinite(f)) return NaN;
    if (!f || x === lo || x === hi) return x;
    if (Math.sign(f) === Math.sign(a)) lo = x;
    else hi = x;
  }
  return (lo + hi) / 2;
}
/** Monotone net current. Zero-current plateaus are sets of operating points.
 * Use one-sided searches; roundoff floor scales with available current. */
export function dc(fn: (x: number) => number, lo: number, hi: number) {
  const invalid = { lo: NaN, hi: NaN, value: NaN, valid: false, unique: false };
  const a = fn(lo),
    b = fn(hi);
  if (!(lo <= hi) || !Number.isFinite(a + b)) return invalid;
  const tol = Math.max(Math.abs(a), Math.abs(b), 1e-12) * 3e-15;
  if (a < -tol || b > tol) return invalid;
  function edge(left: boolean) {
    let l = lo,
      r = hi;
    for (let j = 0; j < 55; j++) {
      const x = l + (r - l) / 2,
        q = fn(x);
      if (!Number.isFinite(q)) return NaN;
      if (x === l || x === r) break;
      if (left ? q > tol : q >= -tol) l = x;
      else r = x;
    }
    return left ? r : l;
  }
  let lower = Math.abs(a) <= tol ? lo : edge(true),
    upper = Math.abs(b) <= tol ? hi : edge(false);
  if (!Number.isFinite(lower + upper)) return invalid;
  const unique = upper - lower < 2e-7 * Math.max(1, hi - lo);
  if (unique) {
    const v = bisect(fn, lo, hi, 1e-14);
    lower = upper = Number.isFinite(v) ? v : (lower + upper) * 0.5;
  }
  const value = (lower + upper) / 2;
  if (!(Math.abs(fn(value)) <= Math.max(tol * 5000, 1e-21))) return invalid;
  return { lo: lower, hi: upper, value, unique, valid: true };
}
export function rk4(
  state: number[],
  t: number,
  dt: number,
  fn: (t: number, s: number[]) => number[],
) {
  const add = (k: number[], a: number) => state.map((v, j) => v + a * k[j]);
  const k1 = fn(t, state),
    k2 = fn(t + dt / 2, add(k1, dt / 2)),
    k3 = fn(t + dt / 2, add(k2, dt / 2)),
    k4 = fn(t + dt, add(k3, dt));
  return state.map(
    (v, j) => v + (dt * (k1[j] + 2 * (k2[j] + k3[j]) + k4[j])) / 6,
  );
}
export function validateCircuit(c: Circuit) {
  const ids = new Set(c.nodes.map((n) => n.id));
  const errors: string[] = [];
  if (ids.size !== c.nodes.length) errors.push("节点 ID 重复");
  if (new Set(c.devices.map((f) => f.id)).size !== c.devices.length)
    errors.push("器件 ID 重复");
  for (const n of c.nodes)
    if (!Number.isFinite(n.initial + n.c) || n.c < 0)
      errors.push(n.id + " 初值或电容无效");
  for (const f of c.devices) {
    if (!(f.wl > 0 && Number.isFinite(f.wl))) errors.push(f.id + " W/L 无效");
    for (const net of [f.g, f.d, f.s, f.b])
      if (!ids.has(net)) errors.push(f.id + " 未定义网络 " + net);
  }
  for (const s of c.sources)
    if (!ids.has(s.node)) errors.push("驱动节点不存在 " + s.node);
  return errors;
}
