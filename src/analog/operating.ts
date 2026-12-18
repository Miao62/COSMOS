import type { Params } from "../studio/types";
import { par, TAU } from "../spectral/math";
import { casResistance } from "../amplifier/topologies";
import { mobility, nominal, otaDefaults } from "./design";
import { referencePorts } from "./reference/ports";
export type OperatingPoint = ReturnType<typeof operating>;
// Matched, balanced bias. Upper limits for cascodes assume the common-gate
// biases are reset to the edges of saturation at each operating point.
export function operating(values: Params = otaDefaults) {
  const p: Params = { ...otaDefaults, ...values };
  const { vdd, topo, mode, vth, vthp, vcm } = p;
  const two = topo === 4,
    folded = topo === 3,
    telescope = topo === 2,
    differential = topo >= 1 && topo <= 3;
  // Keep the user's disconnected reference settings in the session. Only
  // connected ports deliver current, constrain the operating point and draw power.
  const driven = mode === 0 && p.bias !== 0,
    usesReferenceCM = differential && !!p.useCM;
  const ports = referencePorts({
    ...p,
    bias: driven ? p.bias : 0,
    useCM: usesReferenceCM ? 1 : 0,
  });
  const itail = driven ? ports.ref * p.mirror : p.iss;
  const id = itail / 2,
    i2 = p.linkSecond && mode === 0 ? p.i2 * (itail / 20e-6) : p.i2,
    ifold = p.ifold;
  const bIn = (folded ? p.kp * p.wlP : p.kn * p.wlN) * mobility(p);
  const bP = p.kp * p.wlP,
    bN = p.kn * p.wlN,
    bTail = folded ? p.kp * p.wlTail : p.kn * p.wlTail;
  const over = (i: number, b: number) =>
    b > 0 && i > 0 ? Math.sqrt((2 * i) / b) : 0;
  const gm = (i: number, u: number) => (u > 0 ? (2 * i) / u : 0);
  const vov = over(id, bIn),
    vovP = over(folded ? ifold : id, bP),
    vovTail = over(itail, bTail);
  const vov2 = over(i2, p.kp * p.wlDrive),
    vovSink = over(i2, p.kn * p.wlSink);
  const vovFold = over(id + ifold, bN),
    vovCas = folded ? over(ifold, bN) : vov;
  const gmN = gm(id, vov),
    gmP = gm(folded ? ifold : id, vovP),
    gmCas = gm(folded ? ifold : id, vovCas);
  const gm1 = mode ? p.gm1 : gmN,
    gm2 = mode ? p.gm2 : gm(i2, vov2);
  const lambdaN = p.lambdaN * (p.lambdaScale ? nominal / p.ln : 1),
    lambdaP = p.lambdaP * (p.lambdaScale ? nominal / p.lp : 1);
  const resistance = (i: number, lambda: number) =>
    i * lambda > 0 ? 1 / (i * lambda) : Infinity;
  const roN = resistance(id, lambdaN),
    roP = resistance(id, lambdaP);
  const rDrive = resistance(i2, lambdaP),
    rSink = resistance(i2, lambdaN);
  const rFold = par(roP, resistance(id + ifold, lambdaN));
  const rN = folded
    ? casResistance(rFold, resistance(ifold, lambdaN), gmCas * (1 + p.eta))
    : telescope
      ? casResistance(roN, roN, gmCas * (1 + p.eta))
      : roN;
  const rP =
    folded || telescope
      ? casResistance(
          resistance(folded ? ifold : id, lambdaP),
          resistance(folded ? ifold : id, lambdaP),
          gmP * (1 + p.eta),
        )
      : roP;
  const r1 = mode || !p.linkR ? p.r1 : par(rN, rP),
    r2 = mode || !p.linkR ? p.r2 : par(rDrive, rSink);
  const rout = two ? r2 : r1,
    ocm = differential && p.useCM ? ports.vref * p.cmScale : p.outCm;
  const vp = folded ? vcm + vthp + vov : vcm - vth - vov;
  const nodeE = two
    ? vdd - vthp - vov2
    : telescope
      ? vp + vov
      : folded
        ? vovFold
        : vdd - vthp - vovP;
  const vmin = two
    ? vovSink
    : folded
      ? vovFold + vovCas
      : vp + vov * (telescope ? 2 : 1);
  const vmax = vdd - (two ? vov2 : vovP * (folded || telescope ? 2 : 1));
  const icmrLo = folded ? Math.max(0, vovFold - vthp) : vov + vth + vovTail;
  const icmrHi = Math.min(
    vdd,
    folded
      ? vdd - vovTail - vthp - vov
      : telescope
        ? ocm + vth - vov
        : topo === 1
          ? ocm + vth
          : Math.min(nodeE, two ? vdd - vthp - vovP : ocm) + vth,
  );
  const span = Math.min(ocm - vmin, vmax - ocm);
  const margin = Math.min(
    span,
    vcm - icmrLo,
    icmrHi - vcm,
    two ? vdd - nodeE - vovP : Infinity,
  );
  const swing = Math.max(0, 2 * span),
    swingDiff = differential ? 2 * swing : NaN;
  // Simple area and diffusion budgets are separate from the external load.
  // 6 fF/µm² oxide and 0.35 fF/µm drain fringe, no extracted interconnect.
  const wN = p.wlN * p.ln,
    wP = p.wlP * p.lp;
  const cgs = (wl: number, L: number) => (2 / 3) * 6e-3 * wl * L ** 2,
    cd = (w: number) => 0.35e-9 * w;
  const d1 = cd(wN + wP),
    d2 = cd(p.wlDrive * p.lp + p.wlSink * p.ln);
  const inputC = cgs(folded ? p.wlP : p.wlN, folded ? p.lp : p.ln);
  const c1 = p.c1 + (p.parasitics ? d1 + cgs(p.wlDrive, p.lp) : 0);
  const cout =
    p.cl * (p.crossLoad && differential ? 2 : 1) +
    (p.parasitics ? (two ? d2 : d1) : 0);
  const cx =
    p.cx +
    (p.parasitics ? cgs(p.wlN, p.ln) + cd(2 * wN + (folded ? wP : 0)) : 0);
  const cm = p.cmirror + (p.parasitics ? 2 * cgs(p.wlP, p.lp) + d1 : 0);
  const fX = (gmCas * (1 + p.eta) + 1 / (folded ? rFold : roN)) / (TAU * cx),
    fMirror = gmP / (TAU * cm);
  const a0 = gm1 * r1 * (two ? gm2 * r2 : 1);
  const fp = two
    ? 1 /
      (TAU *
        (r1 * (c1 + (1 + gm2 * r2) * p.cc) + r2 * (cout + p.cc) + p.rz * p.cc))
    : 1 / (TAU * rout * cout);
  // GBW here names the textbook dominant-pole estimate. Find actual unity
  // gain and closed-loop bandwidth from the complete TF separately.
  const gbw =
    two && p.cc > 0 ? gm1 / (TAU * p.cc) : two ? a0 * fp : gm1 / (TAU * cout);
  const limit = folded ? Math.min(id, ifold) : differential ? id : itail;
  const srPlus = two
    ? Math.min(p.cc ? itail / p.cc : Infinity, i2 / cout)
    : limit / cout;
  const srMinus = srPlus;
  const corePower = vdd * (itail + (two ? i2 : folded ? 2 * ifold : 0));
  const power = corePower + vdd * p.ibExtra + ports.power;
  const errors: string[] = [];
  if (![0, 1, 2, 3, 4].includes(topo)) errors.push("未知拓扑");
  if (driven && !ports.valid) errors.push(ports.reason || "偏置源未建立");
  if (p.useCM && differential && !ports.voltageValid)
    errors.push(ports.reason || "输出共模基准无效");
  if (!(itail > 0 && bIn > 0 && vdd > 0 && p.temp > 0))
    errors.push("电源、电流、温度和跨导因子须为正");
  if (!(p.cl > 0 && cout > 0 && p.cc >= 0 && p.rz >= 0 && (!two || c1 > 0)))
    errors.push("请检查负载和补偿支路");
  if (!(
    gm1 > 0 &&
    r1 > 0 &&
    (!two || (gm2 > 0 && r2 > 0)) &&
    Number.isFinite(a0)
  ))
    errors.push("没有有限的小信号工作点");
  if (mode === 0) {
    if (vcm < icmrLo - 1e-10)
      errors.push(
        folded ? "折叠输入对饱和余量不足" : "输入共模过低，尾管失饱和",
      );
    if (vcm > icmrHi + 1e-10)
      errors.push(
        folded ? "输入共模过高，PMOS 尾源失饱和" : "输入共模过高，输入对失饱和",
      );
    if (span < -1e-10) errors.push("输出共模超出可用摆幅");
    if (two && vdd - nodeE < vovP - 1e-10)
      errors.push("级间节点 E 的负载余量不足");
  }
  return {
    valid: !errors.length,
    reason: errors.join(" · "),
    two,
    differential,
    folded,
    telescope,
    ref: ports.ref,
    vref: ports.vref,
    itail,
    id,
    i2,
    ifold,
    power,
    corePower,
    bIn,
    vov,
    vovTail,
    vovP,
    vov2,
    vovSink,
    vovCas,
    vovFold,
    gm1,
    gm2,
    gmP,
    gmCas,
    gmN,
    roN,
    roP,
    rN,
    rP,
    rFold,
    r1,
    r2,
    rout,
    rDrive,
    rSink,
    c1,
    cout,
    cx,
    cm,
    inputC,
    a0,
    gbw,
    fp,
    fX,
    fMirror,
    vmin,
    vmax,
    ocm,
    swing,
    swingDiff,
    icmrLo,
    icmrHi,
    margin,
    srPlus,
    srMinus,
    nodeE,
    vp,
    lambdaN,
    lambdaP,
  };
}
