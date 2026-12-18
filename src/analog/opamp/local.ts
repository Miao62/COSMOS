import type { Params } from "../../studio/types";
import {
  add,
  at,
  c,
  db,
  div,
  mul,
  scale,
  sub,
  abs,
  series,
  tf,
  TAU,
  par,
  type TransferFunction,
} from "../../spectral/math";
import { operating } from "../operating";
import { otaDefaults } from "../design";
import { assessLoop } from "../loop";

const pole = (f: number) => tf(1, [1, 1 / (TAU * f)]);
const bound = (a: number, l: number, h: number) => Math.min(h, Math.max(l, a));
export const boostDefaults: Params = {
  opBoostN: 1,
  opBoostP: 0,
  opAux: 20,
  opAuxF: 2e6,
  opAuxSecond: 0,
  opAuxFp: 40e6,
  opAuxI: 10e-6,
  opAuxSide: 0,
};
export function gainBoost(values: Params) {
  const p: Params = { ...otaDefaults, ...boostDefaults, ...values };
  const transitioned = (p.topo !== 2 && p.topo !== 3) || !!p.mode || !p.linkR;
  const design: Params = {
    ...p,
    topo: p.topo === 3 ? 3 : 2,
    mode: 0,
    linkR: 1,
  };
  const o = operating(design);
  if (!(p.opAux >= 0 && p.opAuxF > 0 && p.opAuxFp > 0 && o.cx > 0))
    throw RangeError("辅助增益不能为负，频率和内部电容须为正。");
  const branch = (upper: boolean) => {
    const on = !!(upper ? p.opBoostP : p.opBoostN);
    const gm = upper ? o.gmP : o.gmCas;
    const r2 =
      1 / ((upper ? o.lambdaP : o.lambdaN) * (o.folded ? o.ifold : o.id));
    const r1 = upper ? r2 : o.folded ? o.rFold : o.roN;
    const gmBody = gm * (1 + p.eta);
    const cx = upper ? p.cx : o.cx;
    const g = 1 / r1 + 1 / r2 + gmBody;
    const nodePole = g / (TAU * cx);
    const aux = series(
      tf(on ? p.opAux : 0),
      p.opAuxSecond ? series(pole(p.opAuxF), pole(p.opAuxFp)) : pole(p.opAuxF),
    );
    // Driving-point impedance of one cascode: solve source-node KCL first.
    // Gate perturbation is -Aaux*Vs. Body remains at ac ground.
    const z = (f: number, enabled = true) => {
      const fb = enabled ? scale(at(aux, f), gm) : c();
      return add(
        c(r2),
        div(add(c(1 + gmBody * r2), scale(fb, r2)), c(1 / r1, TAU * f * cx)),
      );
    };
    // Local return ratio with output drain held at ac ground.
    const T = series(aux, tf(gm / g, [1, cx / g]));
    return {
      on,
      gm,
      r1,
      r2,
      cx,
      nodePole,
      T,
      z,
      dc: z(0).re,
      base: z(0, false).re,
      loop: assessLoop(T, 1),
    };
  };
  const n = branch(false),
    upper = branch(true);
  const resistance = par(n.dc, upper.dc),
    rBase = par(n.base, upper.base);
  const gain = o.gm1 * resistance,
    baseGain = o.gm1 * rBase;
  const sample = (freq: number) => {
    const loaded = (boost: boolean) =>
      div(
        c(o.gm1),
        add(
          add(div(c(1), n.z(freq, boost)), div(c(1), upper.z(freq, boost))),
          c(0, TAU * freq * o.cout),
        ),
      );
    return {
      boosted: db(abs(loaded(true))),
      base: db(abs(loaded(false))),
      low: db(abs(at(n.T, freq))),
      high: db(abs(at(upper.T, freq))),
    };
  };
  const power = o.power + 2 * (p.opBoostN + p.opBoostP) * p.opAuxI * p.vdd;
  const localOK = (!n.on || n.loop.stable) && (!upper.on || upper.loop.stable);
  return {
    p,
    design,
    o,
    transitioned,
    n,
    upper,
    resistance,
    rBase,
    gain,
    baseGain,
    sample,
    power,
    localOK,
  };
}

export const cmDefaults: Params = {
  opCM: 1,
  opDetector: 0,
  opPolarity: 0,
  opCmI: 1.8e-6,
  opVod: 0.2,
  opSenseR: 10e6,
  opSenseC: 10e-15,
  opCmp: 25e-6,
  opCmpF: 5e6,
  opFollower: 0.18,
  opFollowerI: 10e-6,
  opTriode: 0.05,
  opSenseB: 500e-6,
  opDuration: 24e-6,
};

export function commonFeedback(values: Params) {
  const p: Params = { ...otaDefaults, ...cmDefaults, ...values };
  const transitioned = p.topo < 1 || p.topo > 3;
  const design: Params = { ...p, topo: transitioned ? 1 : p.topo };
  const o = operating(design);
  const resistor = p.opDetector === 0,
    follower = p.opDetector === 1,
    mos = p.opDetector === 2;
  if (!(
    p.opDuration > 0 &&
    p.opSenseC > 0 &&
    p.opSenseR > 0 &&
    p.opCmp >= 0 &&
    p.opCmpF > 0 &&
    p.opFollower > 0 &&
    p.opFollowerI > 0 &&
    p.opTriode > 0 &&
    p.opSenseB > 0
  ))
    throw RangeError("检测电路和时间参数须为正。");
  const vref = o.ocm,
    drop = p.vth + p.opFollower,
    d = p.opTriode;
  const cmR = o.rout;
  const diffR = resistor ? par(o.rout, p.opSenseR) : o.rout;
  const senseG = resistor
    ? 2 / p.opSenseR
    : follower
      ? 2 * ((2 * p.opFollowerI) / p.opFollower)
      : 2 * p.opSenseB * Math.max(0, vref - p.vth - d);
  const tauS = p.opSenseC / Math.max(senseG, 1e-15);
  const tauF = 1 / (TAU * p.opCmpF);
  // A capacitor bridging the two outputs has zero common-mode current.
  // Include the detector's two input gates in the active-detector models.
  const cPin =
    o.cout - (p.crossLoad ? 2 * p.cl : 0) + (resistor ? 0 : p.opSenseC);
  const pinCap = Math.max(0, cPin);
  const noCap = pinCap <= 0;
  const tauO = cmR * pinCap;
  const limit = o.folded ? Math.min(o.id, o.ifold) : o.id;
  const sign = p.opPolarity ? -1 : 1;
  const senseLow = follower ? drop + 0.12 : mos ? p.vth + d : 0;
  const senseOK = vref - Math.abs(p.opVod) / 2 >= senseLow;
  const detector = (a: number, b: number) => {
    if (resistor) return (a + b) / 2;
    if (follower)
      return (Math.max(0.12, a - drop) + Math.max(0.12, b - drop)) / 2;
    const current = (gate: number) => {
      const u = Math.max(0, gate - p.vth),
        ds = Math.min(d, u);
      return p.opSenseB * (u * ds - (ds * ds) / 2);
    };
    // Decode current to equivalent input voltage, retaining the finite Vds/2 term.
    return (current(a) + current(b)) / (2 * p.opSenseB * d) + p.vth + d / 2;
  };
  const reference = follower ? vref - drop : vref;
  const sense = (z: number) =>
    detector(
      bound(z + p.opVod / 2, 0, p.vdd),
      bound(z - p.opVod / 2, 0, p.vdd),
    );
  const valid = o.valid && !noCap;
  const T = series(
    tf(sign * p.opCmp * cmR, [1, tauO]),
    series(tf(1, [1, tauS]), tf(1, [1, tauF])),
  );
  const loop = assessLoop(T, 1);
  const span = p.opDuration,
    start = 0.3 * span;
  const t: number[] = [],
    a: number[] = [],
    b: number[] = [],
    avg: number[] = [],
    vod: number[] = [],
    detected: number[] = [],
    corr: number[] = [],
    open: number[] = [];
  const clamped: boolean[] = [],
    limited: boolean[] = [];
  const n = 600,
    sub = 6,
    dt = span / n / sub;
  let z = vref,
    g = sense(z),
    u = 0,
    enabled = false;
  const capture = (time: number) => {
    const plus = bound(z + p.opVod / 2, 0, p.vdd),
      minus = bound(z - p.opVod / 2, 0, p.vdd);
    t.push(time);
    a.push(plus);
    b.push(minus);
    avg.push((plus + minus) / 2);
    vod.push(plus - minus);
    detected.push(g);
    corr.push(u);
    const zOpen = bound(
      vref + p.opCmI * cmR * -Math.expm1(-time / tauO),
      0,
      p.vdd,
    );
    open.push(
      (bound(zOpen + p.opVod / 2, 0, p.vdd) +
        bound(zOpen - p.opVod / 2, 0, p.vdd)) /
        2,
    );
    clamped.push(
      Math.min(plus, minus) < o.vmin || Math.max(plus, minus) > o.vmax,
    );
    limited.push(Math.abs(u) >= limit * (1 - 1e-9));
  };
  const step = (j: number) => {
    enabled = !!p.opCM && j >= Math.round(n * sub * 0.3);
    const theta = j < 2 || j === Math.round(n * sub * 0.3) ? 1 : 0.5;
    const dT = theta * dt;
    // Implicit update of the three KCL equations; eliminate sensor and
    // actuator before projecting the output on the two physical rails.
    const hO = dT / (tauO + dT),
      hS = dT / (tauS + dT),
      hF = dT / (tauF + dT);
    const zi = z + hO * (vref + cmR * p.opCmI - z),
      k = hO * cmR;
    let zNew = z,
      uNew = 0,
      gNew = g;
    for (let j = 0; j < 4; j++) {
      const v = sense(zNew),
        slope = (sense(zNew + 1e-6) - sense(zNew - 1e-6)) / 2e-6;
      const v0 = (1 - hS) * g + hS * (v - slope * zNew),
        v1 = hS * slope;
      const u0 = enabled
        ? (1 - hF) * u + hF * sign * p.opCmp * (v0 - reference)
        : 0;
      const u1 = enabled ? hF * sign * p.opCmp * v1 : 0;
      const den = 1 + k * u1;
      const zn = den > 0 ? (zi - k * u0) / den : zi - k * u;
      uNew = bound(u0 + u1 * zn, -limit, limit);
      zNew = bound(
        zi - k * uNew,
        (1 - theta) * z,
        (1 - theta) * z + theta * p.vdd,
      );
      gNew = (1 - hS) * g + hS * sense(zNew);
    }
    z = bound(z + (zNew - z) / theta, 0, p.vdd);
    u = bound(u + (uNew - u) / theta, -limit, limit);
    g += (gNew - g) / theta;
  };
  if (valid) {
    capture(0);
    for (let j = 0; j < n * sub; j++) {
      step(j);
      if ((j + 1) % sub === 0) capture((j + 1) * dt);
    }
  } else {
    t.push(0, span);
    for (const q of [a, b, avg, vod, detected, corr, open]) q.push(NaN, NaN);
    clamped.push(false, false);
    limited.push(false, false);
  }
  const triResistance = 1 / senseG;
  const excursion = avg.at(-1)! - vref;
  const power = o.power + (follower ? 2 * p.opFollowerI * p.vdd : 0);
  const detectorLost = valid && a.some((v, j) => Math.min(v, b[j]) < senseLow);
  return {
    p,
    o,
    design,
    transitioned,
    resistor,
    follower,
    mos,
    valid,
    noCap,
    senseOK,
    detectorLost,
    senseLow,
    detector,
    reference,
    vref,
    pinCap,
    cmR,
    diffR,
    tauS,
    tauO,
    tauF,
    triResistance,
    limit,
    T,
    loop,
    span,
    start,
    t,
    a,
    b,
    avg,
    vod,
    detected,
    corr,
    open,
    clamped,
    limited,
    excursion,
    power,
  };
}
