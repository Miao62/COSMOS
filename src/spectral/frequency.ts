import {
  abs,
  at,
  c,
  db,
  par,
  phase,
  plus,
  series,
  sub,
  TAU,
  tf,
  times,
  type Complex,
  type TransferFunction as TF,
} from "./math";
import { defaultDiffDesign, resolveEffective } from "../differential/solver";
import {
  buildDifferentialNetlist,
  solveNetworkWithSources,
} from "../differential/mna2x2";
import { casResistance } from "../amplifier/topologies";
export type Params = Record<string, number>;
export type FrequencyPatch = {
  pole: boolean;
  right: boolean;
  hz: number;
  pair?: boolean;
  zeta?: number;
  origin?: boolean;
};
export function element(p: FrequencyPatch) {
  const t = (1 / (TAU * p.hz)) * (p.right ? -1 : 1),
    a = p.origin
      ? [0, Math.abs(t)]
      : p.pair
        ? [1, 2 * (p.zeta ?? 0.5) * t, t * t]
        : [1, t];
  return p.pole ? tf(1, a) : tf(a);
}
export function patchSweep(
  f: number[],
  a: number,
  ps: FrequencyPatch[],
  asym = false,
) {
  const mag = f.map(() => db(a)),
    angle = f.map(() => (a < 0 ? 180 : 0));
  for (const p of ps) {
    const h = element(p),
      sign = p.pole ? -1 : 1,
      n = p.pair ? 2 : 1;
    f.forEach((v, i) => {
      const z = at(h, v),
        x = Math.log10(v / p.hz);
      mag[i] += asym && !p.origin ? sign * n * 20 * Math.max(x, 0) : db(abs(z));
      angle[i] +=
        asym && !p.origin
          ? (p.right ? -1 : 1) * sign * n * 45 * Math.max(0, Math.min(2, x + 1))
          : phase(z);
    });
  }
  return {
    f,
    mag: mag.map((x) => (Math.abs(x) < 1e-12 ? 0 : x)),
    angle: angle.map((x) => (Math.abs(x) < 1e-12 ? 0 : x)),
  };
}
export function rc(r: number, cap: number, high = false) {
  return tf(high ? [0, r * cap] : 1, [1, r * cap]);
}
export function miller(cap: number, gain: number) {
  return {
    cin: cap * (1 - gain),
    cout: Math.abs(gain) < 1e-6 ? null : cap * (1 - 1 / gain),
  };
}
export function commonSource({ gm, ro, rd, rs, gs, gd, dbCap, cl }: Params) {
  const R = par(rd, ro),
    co = dbCap + cl,
    g = -gm * R,
    ci = gs + (1 - g) * gd;
  const b = rs * ci + R * (gd + co),
    a = rs * R * (gs * gd + gs * co + gd * co);
  const exact = tf([g, R * gd], [1, b, a]),
    approx = series(rc(rs, ci), tf(g, [1, R * (co + gd * (1 - 1 / g))])),
    dominant = tf(g, [1, b]);
  return {
    exact,
    approx,
    dominant,
    a,
    b,
    ci,
    R,
    g,
    local: tf([g, R * gd], [1, R * (gd + co)]),
  };
}
export function follower({ gm, rs, gs, gd, cl }: Params) {
  const exact = tf(
    [gm, gs],
    [gm, gm * rs * gd + cl + gs, rs * (cl * gd + gd * gs + gs * cl)],
  );
  return {
    exact,
    zout: tf([1, rs * gs], [gm, gs]),
    zin: tf([gm, cl + gs], [0, gm * gd, gd * (cl + gs) + gs * cl]),
  };
}
export function commonGate({ gm, gmb, rd, rs, gs, sb, gd, dbCap, cl }: Params) {
  const G = gm + gmb,
    X = par(rs, 1 / G) * (gs + sb),
    Y = rd * (gd + dbCap + cl);
  return { X, Y, exact: series(rc(1, X), tf((G * rd) / (1 + G * rs), [1, Y])) };
}
// Gate row multiplied by Rs, allowing an ideal voltage source at Rs = 0.
export function cascode(p: Params) {
  const { gm, gm2, gmb, rs, ro, ro2, rd, gs, gd, dbCap, cl } = p,
    G = gm2 + gmb,
    k = G + 1 / ro2;
  const gg = [1, rs * (gs + gd)],
    gx = [0, -rs * gd],
    xg = [gm, -gd],
    xx = [1 / ro + k, gd + dbCap + gs],
    yy = [1 / ro2 + 1 / rd, gd + dbCap + cl];
  const minor = plus(times(xx, yy), [-k / ro2]),
    den = plus(times(gg, minor), times([-1], times(gx, times(xg, yy))));
  const exact = tf(times([-k], xg), den),
    local = tf(times([-1], times(xg, yy)), minor);
  const ci = gs + gd * (1 + gm / G),
    R = par(rd, casResistance(ro, ro2, G)),
    tx = (gd + dbCap + gs) / k,
    ty = R * (gd + dbCap + cl);
  return {
    exact,
    local,
    ci,
    tx,
    ty,
    approx: series(series(rc(rs, ci), rc(1, tx)), tf(-gm * R, [1, ty])),
  };
}
export function ota({ gm, gm2, ro, ro2, cl, cf }: Params) {
  const R = par(ro, ro2),
    t = cf / gm2,
    fast = tf(0.5 * gm * R, [1, R * cl]),
    mirror = tf([1, t / 2], [1, t]);
  return {
    fast,
    slow: series(fast, rc(1, t)),
    mirror,
    exact: series(tf(gm * R, [1, R * cl]), mirror),
    R,
    t,
  };
}
export function differential(p: Params) {
  const d = defaultDiffDesign("frequency");
  d.paramMode = "small-signal";
  Object.assign(d.values, {
    gm: p.gm,
    rd: p.rd,
    deltaRdPct: p.mis * 100,
    rss: p.rss,
    cp: p.cp,
  });
  const e = resolveEffective(d),
    net = buildDifferentialNetlist(d, e);
  for (const a of ["out1", "out2"])
    net.branches.push({ a, b: "0", g: 0, c: p.cl });
  function response(f: number, cm = false, tail = 0) {
    if (cm && !p.mis) return c();
    const y = solveNetworkWithSources(
      net,
      { in1: c(tail ? 0 : cm ? 1 : 0.5), in2: c(tail ? 0 : cm ? 1 : -0.5) },
      tail ? { vp: c(tail) } : {},
      TAU * f,
    );
    return y ? sub(y.out1, y.out2) : c(NaN);
  }
  return {
    response,
    zss: tf(p.rss, [1, p.rss * p.cp]),
    half: tf(-p.gm * p.rd, [1, p.rd * p.cl]),
  };
}
export function cascade(gm: number, r: number, cl: number, n: number) {
  let h = tf(1);
  for (let i = 0; i < n; i++) h = series(h, tf(gm * r, [1, r * cl]));
  return {
    exact: h,
    single: 1 / (TAU * r * cl),
    gbw: gm / (TAU * cl),
    ratio: Math.sqrt(2 ** (1 / n) - 1),
  };
}
