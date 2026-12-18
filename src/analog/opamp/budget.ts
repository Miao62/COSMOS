import { TAU, db, par } from "../../spectral/math";
import type { Params } from "../../studio/types";
import { nominal } from "../design";

export const specDefaults: Params = {
  targetGain: 10,
  errDC: 0.01,
  errDyn: 0.01,
  ts: 5e-9,
  stepV: 0.01,
  cl: 5e-12,
  opA: 1000,
  opGm: 0.0461,
  opTotal: 0,
};

export function specification(values: Params = specDefaults) {
  const p: Params = { ...specDefaults, ...values };
  const { opA: a0, opGm: gm, cl, targetGain, ts, stepV, errDC, errDyn } = p;
  if (!(
    targetGain >= 1 &&
    errDC > 0 &&
    errDC < 1 &&
    errDyn > 0 &&
    errDyn < 1 &&
    ts > 0 &&
    stepV > 0 &&
    cl > 0 &&
    a0 > 0 &&
    gm > 0
  ))
    throw RangeError(
      "请设置正的阶跃、负载、建立时间和增益，误差比例须在 0 与 1 之间。",
    );
  const beta = 1 / targetGain,
    loop = beta * a0,
    acl = a0 / (1 + loop),
    ideal = targetGain * stepV,
    final = acl * stepV;
  const exact = (1 / errDC - 1) / beta,
    approx = 1 / (errDC * beta),
    dc = 1 / (1 + loop);
  const gbw = gm / (TAU * cl),
    fp = gbw / a0,
    tau = 1 / ((1 + loop) * TAU * fp);
  const dynamic = (t: number) => Math.exp(-Math.max(0, t) / tau);
  const total = (t: number) => dc + (1 - dc) * dynamic(t);
  const value = (t: number) => -final * Math.expm1(-Math.max(0, t) / tau);
  const available = p.opTotal ? (errDyn - dc) / (1 - dc) : errDyn;
  // At equality a residual exponential is strictly positive for finite t.
  const feasible =
    !p.opTotal || errDyn - dc > 16 * Number.EPSILON * Math.max(dc, errDyn);
  const logBudget = feasible ? -Math.log(available) : NaN;
  const gbwLimit = logBudget / (TAU * beta * ts);
  const exactLimit = (logBudget * a0) / (TAU * (1 + loop) * ts);
  const settle = logBudget * tau;
  return {
    a0,
    gm,
    beta,
    loop,
    acl,
    ideal,
    final,
    exact,
    approx,
    dc,
    db: db(exact),
    gbw,
    fp,
    tau,
    value,
    dynamic,
    total,
    feasible,
    gbwLimit,
    exactLimit,
    settle,
    selectedError: p.opTotal ? total(ts) : dynamic(ts),
    passesDC: dc <= errDC * (1 + 1e-12),
    passesTime: feasible && settle <= ts * (1 + 1e-12),
    target: p.opTotal ? ideal : final,
    gmMin: TAU * exactLimit * cl,
  };
}

export const telescopeDefaults: Params = {
  vdd: 3,
  iss: 0.003,
  opBias: 0.00015,
  opTail: 0.5,
  opN: 0.2,
  opP: 0.3,
  outCm: 1.65,
  kn: 60e-6,
  kp: 30e-6,
  vth: 0.7,
  lambdaN: 0.1,
  lambdaP: 0.2,
  lambdaScale: 1,
  opLength: 1,
  opWidth: 1,
  parasitics: 0,
  cl: 5e-12,
  pMax: 0.01,
  opGainGoal: 2000,
  opSwingGoal: 3,
};

export function telescopeBudget(values: Params = telescopeDefaults) {
  const p: Params = { ...telescopeDefaults, ...values };
  const {
    opTail: tail,
    opN: n,
    opP: u,
    opLength: s,
    opWidth: k,
    vdd,
    outCm: cm,
    vth,
  } = p;
  if (
    ![
      tail,
      n,
      u,
      s,
      k,
      vdd,
      p.iss,
      p.kn,
      p.kp,
      p.lambdaN,
      p.lambdaP,
      p.cl,
    ].every((a) => a > 0 && Number.isFinite(a)) ||
    p.opBias < 0
  )
    throw RangeError("电源、电容、电流、过驱动和尺寸倍率必须为正。");
  const itail = p.iss * k,
    ib = p.opBias * k,
    id = itail / 2,
    power = vdd * (itail + 2 * ib);
  const wlN = (2 * id) / (p.kn * n * n),
    wlP = (2 * id) / (p.kp * u * u),
    wlTail = (2 * itail) / (p.kn * tail * tail);
  const wlBN = (2 * ib) / (p.kn * tail * tail),
    wlBP = (2 * ib) / (p.kp * u * u);
  const gmN = (2 * id) / n,
    gmP = (2 * id) / u;
  const lambdaP = p.lambdaP / (p.lambdaScale ? s : 1);
  const roN = 1 / (p.lambdaN * id),
    roP = 1 / (lambdaP * id);
  const down = gmN * roN ** 2,
    up = gmP * roP ** 2,
    ro = par(down, up);
  const gain = gmN * ro;
  const lo = tail + 2 * n,
    hi = vdd - 2 * u;
  const vb1 = lo + vth,
    vb2 = hi - vth,
    vin = tail + n + vth;
  const headroom = Math.min(cm - lo, hi - cm);
  const valid =
    headroom >= -1e-12 &&
    vb1 <= vdd &&
    vb2 >= 0 &&
    vth + tail <= vdd &&
    vth + u <= vdd;
  const pp = valid ? Math.max(0, 2 * headroom) : 0,
    diff = pp * 2;
  const ln = nominal,
    lp = s * nominal,
    wn = wlN * ln,
    wp = wlP * lp,
    wt = wlTail * ln;
  // Area includes the two diode-connected reference devices. The load
  // estimate includes only the two output drain fringes in each half.
  const area = (4 * wlN + wlTail + wlBN) * ln ** 2 + (4 * wlP + wlBP) * lp ** 2;
  const parasitic = 0.35e-9 * (wn + wp);
  const cout = p.cl + (p.parasitics ? parasitic : 0);
  const gbw = gmN / (TAU * cout),
    fp = 1 / (TAU * ro * cout);
  return {
    n,
    u,
    tail,
    itail,
    id,
    ib,
    power,
    wlN,
    wlP,
    wlTail,
    wlBN,
    wlBP,
    gmN,
    gmP,
    lambdaP,
    roN,
    roP,
    down,
    up,
    ro,
    gain,
    lo,
    hi,
    vb1,
    vb2,
    vin,
    headroom,
    valid,
    pp,
    diff,
    ln,
    lp,
    wn,
    wp,
    wt,
    area,
    parasitic,
    cout,
    gbw,
    fp,
    okGain: valid && gain >= p.opGainGoal,
    okSwing: valid && diff + 1e-12 >= p.opSwingGoal,
    okPower: power <= p.pMax * (1 + 1e-12),
  };
}

export function telescopeDesign(values: Params) {
  const p: Params = { ...telescopeDefaults, ...values },
    q = telescopeBudget(p);
  return {
    topo: 2,
    mode: 0,
    bias: 0,
    linkR: 1,
    useCM: 0,
    ambient: 0,
    mu: 1,
    temp: 300,
    eta: 0,
    crossLoad: 0,
    vdd: p.vdd,
    iss: q.itail,
    ibExtra: q.ib * 2,
    kn: p.kn,
    kp: p.kp,
    wlN: q.wlN,
    wlP: q.wlP,
    wlTail: q.wlTail,
    vcm: q.vin,
    outCm: p.outCm,
    vdiff: 0,
    vth: p.vth,
    vthp: p.vth,
    lambdaN: p.lambdaN,
    lambdaP: p.lambdaP,
    ln: q.ln,
    lp: q.lp,
    lambdaScale: p.lambdaScale,
    parasitics: p.parasitics,
    cl: p.cl,
    pMax: p.pMax,
  };
}
