import { device, physics } from "../device/physics";
import { degeneration, casResistance } from "../amplifier/topologies";
import { cond, solveTransferMatrix } from "./mna2x2";
import type {
  DiffAnalysis,
  DiffDesign,
  DiffExperimentId,
  EffectiveParams,
  GilbertAnalysis,
  IcmrSwingAnalysis,
  LargeSignalPoint,
  LinearRangeMetrics,
  TransistorSatCheck,
} from "./types";

export function defaultDiffDesign(
  experiment: DiffExperimentId = "basic",
): DiffDesign {
  const base: DiffDesign = {
    experiment,
    interference: "input",
    paramMode: "device",
    load: "resistor",
    cascodeMode: "none",
    degenTopo: "classic",
    patches: {
      rs: false,
      rss: false,
      mismatch: false,
      clm: false,
      body: false,
      cp: false,
      pseudoDiff: false,
    },
    bodyTie: "ground",
    cmrrMode: "differential",
    inputPattern: "pure-dm",
    gilbertMode: "differential",
    values: {
      vdd: 1.8,
      vBias: 0.95,
      vtP: 0.42,
      vcm: 0.95,
      vdiff: 0,
      iss: 200e-6,
      wUm: 10,
      lUm: 0.5,
      muCoxUaV2: 220,
      vth0: 0.45,
      lambda: 0.08,
      gamma: 0.4,
      vovTail: 0.2,
      gm: 0.938e-3,
      ro: 125e3,
      gmb: 0.21e-3,
      rd: 4e3,
      rs: 1.2e3,
      rss: 40e3,
      cp: 200e-15,
      gmP: 0.5e-3,
      roP: 100e3,
      alpha: 0.5,
      gmCasN: 0.9e-3,
      roCasN: 110e3,
      gmCasP: 0.55e-3,
      roCasP: 95e3,
      vovCasN: 0.18,
      vovCasP: 0.2,
      deltaRdPct: 5,
      deltaGmPct: 0,
      deltaRoPct: 0,
      deltaVthMv: 0,
      deltaWlPct: 0,
      dmSigAmp: 0.02,
      cmNoiseAmp: 0.12,
      randNoiseAmp: 0,
      freqHz: 1e6,
      gilbertVctrl: 0.08,
      gilbertRatio: 0.72,
      gilbertVinAmp: 0.03,
      gilbertVctrlAmp: 0.08,
    },
  };

  if (experiment === "degenerated") {
    base.patches.rs = true;
    base.values.vcm = 1.1;
  } else if (experiment === "common-mode") {
    base.patches.rss = true;
    base.patches.cp = false;
    base.inputPattern = "pure-cm";
  } else if (experiment === "mismatch") {
    base.patches.rss = true;
    base.patches.mismatch = true;
    base.inputPattern = "mixed";
  } else if (experiment === "icmr") {
    base.values.vcm = 0.95;
  } else if (experiment === "active-load") {
    base.load = "hybrid";
    base.patches.clm = true;
  } else if (experiment === "cascode") {
    base.load = "pmos-cs";
    base.patches.clm = true;
    base.cascodeMode = "both";
  } else if (experiment === "gilbert") {
    base.values.rd = 3e3;
  }
  if (experiment === "frequency") {
    base.patches.cp = true;
    base.patches.rss = true;
    base.patches.mismatch = true;
    base.values.freqHz = 1e8;
  }
  if (experiment === "signals") base.inputPattern = "mixed";
  return base;
}

/**
 * Resolves effective small-signal and large-signal parameters strictly respecting
 * Device Mode vs Small-Signal Mode (never over-constraining coupled parameters).
 */
export function resolveEffective(d: DiffDesign): EffectiveParams {
  const v = d.values;
  const mis = d.patches.mismatch;
  const dRd = mis ? v.deltaRdPct / 100 : 0;
  const dGm = mis ? v.deltaGmPct / 100 : 0;
  const dRo = mis ? v.deltaRoPct / 100 : 0;
  const dVth = mis ? v.deltaVthMv * 1e-3 : 0;
  const dWl = mis ? v.deltaWlPct / 100 : 0;

  const model = {
    ...device(),
    width: v.wUm,
    length: v.lUm,
    mobility: v.muCoxUaV2,
    vth0: v.vth0,
    gamma: v.gamma,
    bodyEffect:
      d.paramMode === "device" && d.patches.body && d.bodyTie === "ground",
  };
  const kNom = physics(model).k;
  const kN1 = kNom * (1 + dWl / 2),
    kN2 = kNom * (1 - dWl / 2);
  const vovNom = Math.sqrt(v.iss / kNom);
  let body = 0;
  for (let n = 0; n < 14 && model.bodyEffect; n++)
    body = Math.max(0, v.vcm - physics({ ...model, body }).threshold - vovNom);
  const { eta, threshold: vthBase } = physics({ ...model, body });
  const vth1 = vthBase + dVth / 2;
  const vth2 = vthBase - dVth / 2;

  let gm1: number;
  let gm2: number;
  let ro1: number;
  let ro2: number;
  let gmb1: number;
  let gmb2: number;
  let vov0: number;
  let kEffForSteering: number;

  if (d.paramMode === "device") {
    vov0 = vovNom;
    kEffForSteering = kNom;
    const gmBase = Math.sqrt(Math.max(0, kNom * v.iss));
    // In Device Mode, W/L mismatch scales sqrt(K1/K2) plus optional explicit dGm
    gm1 = Math.sqrt(Math.max(0, kN1 * v.iss)) * Math.max(0.2, 1 + dGm / 2);
    gm2 = Math.sqrt(Math.max(0, kN2 * v.iss)) * Math.max(0.2, 1 - dGm / 2);
    if (!mis) {
      gm1 = gmBase;
      gm2 = gmBase;
    }
    const idBranch = v.iss / 2;
    const roNom =
      d.patches.clm && v.lambda > 0 && idBranch > 0
        ? 1 / (v.lambda * idBranch)
        : Infinity;
    ro1 = Number.isFinite(roNom)
      ? roNom * Math.max(0.2, 1 + dRo / 2)
      : Infinity;
    ro2 = Number.isFinite(roNom)
      ? roNom * Math.max(0.2, 1 - dRo / 2)
      : Infinity;
    gmb1 = gm1 * eta;
    gmb2 = gm2 * eta;
  } else {
    // Small-Signal Mode: gm, ro, gmb are direct independent inputs!
    // Derive consistent Vov0 = Iss / gm and K = gm^2 / Iss for large-signal plots.
    const gmNom = Math.max(1e-9, v.gm);
    gm1 = gmNom * Math.max(0.2, 1 + dGm / 2);
    gm2 = gmNom * Math.max(0.2, 1 - dGm / 2);
    vov0 = v.iss / gmNom;
    kEffForSteering = (gmNom * gmNom) / Math.max(1e-12, v.iss);
    const roNom = d.patches.clm ? v.ro : Infinity;
    ro1 = Number.isFinite(roNom)
      ? roNom * Math.max(0.2, 1 + dRo / 2)
      : Infinity;
    ro2 = Number.isFinite(roNom)
      ? roNom * Math.max(0.2, 1 - dRo / 2)
      : Infinity;
    const gmbNom = d.patches.body && d.bodyTie === "ground" ? v.gmb : 0;
    gmb1 = gmbNom * (gm1 / gmNom);
    gmb2 = gmbNom * (gm2 / gmNom);
  }

  if (d.paramMode === "device" && (mis || d.patches.pseudoDiff)) {
    const pair = solveLargeSignalPoint(
      0,
      v.vcm,
      v.iss,
      kN1,
      vth1,
      v.vdd,
      v.rd,
      v.rd,
      d.patches.rs ? v.rs : 0,
      d.degenTopo,
      kN2,
      vth2,
    );
    const currents = d.patches.pseudoDiff
      ? [
          (kN1 * Math.max(0, v.vcm - vth1) ** 2) / 2,
          (kN2 * Math.max(0, v.vcm - vth2) ** 2) / 2,
        ]
      : [pair.id1, pair.id2];
    gm1 = Math.sqrt(2 * kN1 * currents[0]) * (1 + dGm / 2);
    gm2 = Math.sqrt(2 * kN2 * currents[1]) * (1 - dGm / 2);
    gmb1 = gm1 * eta;
    gmb2 = gm2 * eta;
    if (d.patches.clm) {
      ro1 = (1 + dRo / 2) / (v.lambda * currents[0]);
      ro2 = (1 - dRo / 2) / (v.lambda * currents[1]);
    }
  }
  const gmAvg = 0.5 * (gm1 + gm2);
  const rd1 = v.rd;
  const rd2 = v.rd * Math.max(0.1, 1 + dRd);
  const rs = d.patches.rs ? Math.max(0, v.rs) : 0;

  let rss = Infinity;
  if (d.patches.pseudoDiff) {
    rss = 0;
  } else if (d.patches.rss) {
    rss = v.rss;
  }

  const cp = d.patches.cp ? Math.max(0, v.cp) : 0;

  const alpha = d.load === "hybrid" ? Math.max(0, Math.min(1, v.alpha)) : 0;
  const gmPDiode = v.gmP * Math.sqrt(1 - alpha);
  const roP1 = alpha === 1 ? Infinity : v.roP / (1 - alpha),
    roP2 = roP1,
    roPBoost = alpha === 0 ? Infinity : v.roP / alpha;
  const gmbAvg = 0.5 * (gmb1 + gmb2);
  const gdsAvg = 0.5 * (cond(ro1) + cond(ro2));
  const dApprox = 1 + gmAvg * rs;
  const dFactor = degeneration(gmAvg, gmbAvg, 1 / gdsAvg, rs).D;

  return {
    kN: kEffForSteering,
    kN1: d.paramMode === "device" ? kN1 : kEffForSteering,
    kN2: d.paramMode === "device" ? kN2 : kEffForSteering,
    vth1,
    vth2,
    vov0,
    gm1,
    gm2,
    gmAvg,
    ro1,
    ro2,
    gmb1,
    gmb2,
    rd1,
    rd2,
    rs,
    rss,
    cp,
    gmPDiode,
    roP1,
    roP2,
    roPBoost,
    dFactor,
    dApprox,
  };
}

// Invert the monotone current fraction only while both branches conduct.
// VP denotes the midpoint of the bridge for a split tail, even after cutoff.
export function solveLargeSignalPoint(
  vdiff: number,
  vcm: number,
  iss: number,
  k: number,
  vth: number,
  vdd: number,
  rd1: number,
  rd2: number,
  rs: number,
  degenTopo: DiffDesign["degenTopo"] = "classic",
  k2 = k,
  vt2 = vth,
): LargeSignalPoint {
  const vin1 = vcm + vdiff / 2,
    vin2 = vcm - vdiff / 2;
  const a = Math.sqrt(iss / k),
    b = Math.sqrt(iss / k2),
    drop = iss * rs,
    x = vdiff - (vth - vt2);
  let q = 0,
    gmLarge = 0;
  if (iss <= 0) q = 0;
  else if (x >= Math.SQRT2 * a + drop) q = 1;
  else if (x <= -Math.SQRT2 * b - drop) q = -1;
  else {
    if (rs === 0 && k === k2)
      q = (x * Math.sqrt(Math.max(0, 4 * a * a - x * x))) / (2 * a * a);
    else {
      let lo = -1,
        hi = 1;
      for (let i = 0; i < 54; i++) {
        q = (lo + hi) / 2;
        const u = a * Math.sqrt(1 + q) - b * Math.sqrt(1 - q) + drop * q;
        if (u === x) break;
        if (u < x) lo = q;
        else hi = q;
      }
    }
    q = Math.max(-1, Math.min(1, q));
    gmLarge =
      iss / (a / (2 * Math.sqrt(1 + q)) + b / (2 * Math.sqrt(1 - q)) + drop);
  }
  const id1 = (iss * (1 + q)) / 2,
    id2 = iss - id1,
    idiff = id1 - id2;
  const split = degenTopo === "split-tail";
  const ds1 = (id1 - (split ? iss / 2 : 0)) * rs,
    ds2 = (id2 - (split ? iss / 2 : 0)) * rs;
  const vp =
    q >= 0
      ? vin1 - vth - Math.sqrt((2 * id1) / k) - ds1
      : vin2 - vt2 - Math.sqrt((2 * id2) / k2) - ds2;
  const vout1 = vdd - rd1 * id1,
    vout2 = vdd - rd2 * id2;
  return {
    vdiff,
    vin1,
    vin2,
    id1,
    id2,
    idiff,
    gmLarge,
    vp,
    vgs1: vin1 - vp - ds1,
    vgs2: vin2 - vp - ds2,
    vout1,
    vout2,
    vod: vout1 - vout2,
    vocm: (vout1 + vout2) / 2,
    fullySteered: Math.abs(q) === 1,
    steeredSide: q === 1 ? "left" : q === -1 ? "right" : "both",
  };
}

export function stacks(d: DiffDesign) {
  const cas = d.experiment === "cascode";
  return {
    n: cas && ["nmos", "both"].includes(d.cascodeMode),
    p: cas && ["pmos", "both"].includes(d.cascodeMode),
    biased:
      d.load === "pmos-cs" || (d.load === "hybrid" && d.values.alpha === 1),
  };
}

// DC: fixed total tail current and bias-point thresholds. For a high-Z load
// only a user-specified common-mode target plus local small-signal slopes exist.
export function operatingPoint(
  d: DiffDesign,
  e: EffectiveParams,
  x = d.values.vdiff,
  m?: DiffAnalysis["matrix"],
) {
  const v = d.values;
  const pt = solveLargeSignalPoint(
    x,
    v.vcm,
    v.iss,
    e.kN1,
    e.vth1,
    v.vdd,
    e.rd1,
    e.rd2,
    e.rs,
    d.degenTopo,
    e.kN2,
    e.vth2,
  );
  if (d.patches.pseudoDiff) {
    const leg = (vg: number, vt: number, k: number) => {
      const h = Math.max(0, vg - vt),
        ov = (2 * h) / (1 + Math.sqrt(1 + 2 * e.rs * k * h)),
        i = (k * ov * ov) / 2;
      return { i, gs: vg - e.rs * i, g: (k * ov) / (1 + e.rs * k * ov) };
    };
    const l = leg(pt.vin1, e.vth1, e.kN1),
      r = leg(pt.vin2, e.vth2, e.kN2);
    Object.assign(pt, {
      vp: 0,
      id1: l.i,
      id2: r.i,
      idiff: l.i - r.i,
      vgs1: l.gs,
      vgs2: r.gs,
      gmLarge: (l.g + r.g) / 2,
      fullySteered: false,
      steeredSide: "both",
      vout1: v.vdd - l.i * e.rd1,
      vout2: v.vdd - r.i * e.rd2,
    });
  } else if (stacks(d).biased) {
    const matrix = m ?? solveTransferMatrix(d, e);
    pt.vout1 = v.vBias + x * (matrix.avSe1Dm ?? 0);
    pt.vout2 = v.vBias + x * (matrix.avSe2Dm ?? 0);
  } else if (d.load !== "resistor") {
    const fixed = d.load === "hybrid" ? (v.alpha * v.iss) / 2 : 0;
    const vd = (i: number) =>
      v.vdd - v.vtP - Math.sqrt(2 * Math.max(0, i - fixed) * v.iss) / v.gmP;
    pt.vout1 = vd(pt.id1);
    pt.vout2 = vd(pt.id2);
  }
  pt.vod = pt.vout1 - pt.vout2;
  pt.vocm = (pt.vout1 + pt.vout2) / 2;
  return pt;
}

export function guard(d: DiffDesign, e: EffectiveParams, t: LargeSignalPoint) {
  const v = d.values,
    { n, p, biased } = stacks(d),
    split = d.degenTopo === "split-tail" && e.rs > 0;
  const extraN = n ? v.vovCasN : 0,
    extraP = p ? v.vovCasP : 0;
  const ceiling =
    v.vdd -
    extraP -
    (biased || (d.load === "hybrid" && v.alpha > 0) ? v.iss / v.gmP : 0);
  const sat: TransistorSatCheck[] = [];
  function add(
    name: string,
    role: string,
    vds: number,
    vov: number,
    off = false,
  ) {
    const marginV = vds - vov;
    sat.push({
      name,
      role,
      vds,
      vov,
      marginV,
      region: off ? "cutoff" : marginV >= -1e-10 ? "saturation" : "triode",
    });
  }
  const sources = [t.vin1 - t.vgs1, t.vin2 - t.vgs2];
  const margins = [
    t.vout1 - t.vin1 + e.vth1 - extraN,
    t.vout2 - t.vin2 + e.vth2 - extraN,
  ];
  const errors: string[] = [];
  if (!d.patches.pseudoDiff) {
    add(n ? "Mₜ" : "M3", "尾管", split ? sources[0] : t.vp, v.vovTail);
    if (split) add("Mₜ₂", "右尾管", sources[1], v.vovTail);
  }
  for (let j = 0; j < 2; j++) {
    const out = j ? t.vout2 : t.vout1,
      i = j ? t.id2 : t.id1;
    const gov = j ? t.vgs2 - e.vth2 : t.vgs1 - e.vth1;
    // In cascodes use the limiting stack voltage, not an invented gate bias.
    add(
      "M" + (j + 1),
      n ? "输入栈" : "输入管",
      out - sources[j],
      Math.max(0, gov) + extraN,
      i === 0,
    );
    if (d.load !== "resistor") {
      if (biased || (d.load === "hybrid" && v.alpha > 0))
        add(
          "P" + (j + 1),
          p ? "上负载栈" : "电流源",
          v.vdd - out,
          v.vdd - ceiling,
        );
      if (!biased) {
        const diode = i - (d.load === "hybrid" ? (v.iss * v.alpha) / 2 : 0);
        add(
          "D" + (j + 1),
          "二极管负载",
          v.vdd - out,
          v.vdd - out - v.vtP,
          diode <= 0,
        );
        if (diode <= 0) errors.push("二极管支路电流不足，输出偏置无唯一解");
      }
    }
  }
  for (const c of sat)
    if (c.region === "triode")
      errors.push(c.name + " " + c.role + " 余量不足，饱和预测失效");
  if (
    Math.max(t.vin1, t.vin2) > v.vdd + 1e-10 ||
    Math.min(t.vin1, t.vin2) < -1e-10
  )
    errors.push("输入超出供电范围");
  return { sat, errors, ceiling, margins };
}

export function analyzeIcmrAndSwing(
  d: DiffDesign,
  e: EffectiveParams,
  pt: LargeSignalPoint,
  m = solveTransferMatrix(d, e),
): IcmrSwingAnalysis {
  const v = d.values,
    z = operatingPoint(d, e, 0, m),
    { n, biased } = stacks(d);
  const { sat, errors, ceiling } = guard(d, e, pt),
    zero = guard(d, e, z);
  const tail = zero.sat.filter((c) => c.role.includes("尾管"));
  const lo = v.vcm - Math.min(...tail.map((c) => c.marginV), v.vcm),
    hi = Math.min(v.vdd, v.vcm + Math.min(...zero.margins));
  const window =
    !d.patches.pseudoDiff &&
    hi >= lo &&
    m.status === "ok" &&
    zero.ceiling >= Math.max(z.vout1, z.vout2);
  const minLeft = pt.vin1 - e.vth1 + (n ? v.vovCasN : 0),
    minRight = pt.vin2 - e.vth2 + (n ? v.vovCasN : 0);
  // Find the continuous balanced swing envelope at fixed VCM in both directions.
  function edge(sign: number) {
    let left = 0,
      right =
        Math.SQRT2 * Math.sqrt(v.iss / (sign > 0 ? e.kN1 : e.kN2)) +
        v.iss * e.rs +
        sign * (e.vth1 - e.vth2);
    if (zero.errors.length || m.status !== "ok" || d.patches.pseudoDiff)
      return z;
    for (let i = 0; i < 31; i++) {
      const mid = (left + right) / 2,
        t = operatingPoint(d, e, sign * mid, m);
      if (guard(d, e, t).errors.length) right = mid;
      else left = mid;
    }
    return operatingPoint(d, e, sign * left, m);
  }
  const positive = edge(1),
    negative = edge(-1);
  return {
    validForTopology: window,
    topologyNote: biased
      ? "以指定输出共模为偏置目标，按小信号外推，栈余量为必要条件"
      : "固定阈值与尾电流的饱和区预测",
    vcmMinZeroDm: lo,
    vcmMaxZeroDm: hi,
    vcmValidZeroDm: window && v.vcm >= lo && v.vcm <= hi,
    allSaturated:
      !errors.length &&
      m.status === "ok" &&
      sat.every((c) => c.region === "saturation"),
    satChecks: sat,
    voutMax: ceiling,
    voutMinCurrent: v.vdd - v.iss * e.rd1,
    voutMinSatLeft: minLeft,
    voutMinSatRight: minRight,
    voutCm: pt.vocm,
    singleEndedSwing: Math.abs(negative.vout1 - positive.vout1),
    diffSwingSatBound: Math.abs(negative.vod - positive.vod),
    diffSwingCurrentBound: v.iss * (e.rd1 + e.rd2),
    warnings: errors,
  };
}
export function computeLinearRanges(
  iss: number,
  k: number,
  rs: number,
  degenTopo: DiffDesign["degenTopo"],
): LinearRangeMetrics {
  const vov0 = Math.sqrt(Math.max(1e-12, iss / Math.max(1e-12, k)));
  const vdiffMaxFull = Math.SQRT2 * vov0 + iss * rs;
  const gm0 = Math.sqrt(k * iss) / (1 + Math.sqrt(k * iss) * rs);

  function findDropVdiff(dropFrac: number): number {
    const target = gm0 * (1 - dropFrac);
    let lo = 0;
    let hi = vdiffMaxFull;
    for (let i = 0; i < 40; i++) {
      const mid = 0.5 * (lo + hi);
      const pt = solveLargeSignalPoint(
        mid,
        1,
        iss,
        k,
        0.45,
        1.8,
        1e3,
        1e3,
        rs,
        degenTopo,
      );
      if (pt.gmLarge > target) lo = mid;
      else hi = mid;
    }
    return 0.5 * (lo + hi);
  }

  return {
    vdiffMaxFull,
    vdiff1Pct: findDropVdiff(0.01),
    vdiff5Pct: findDropVdiff(0.05),
    vdiff10Pct: findDropVdiff(0.1),
    vrsDcDrop: degenTopo === "classic" ? 0.5 * iss * rs : 0,
  };
}

export function analyzeGilbert(
  d: DiffDesign,
  eff: EffectiveParams,
): GilbertAnalysis {
  const v = d.values;
  let iss1: number;
  let iss2: number;

  if (d.gilbertMode === "manual") {
    const r = Math.max(0, Math.min(1, v.gilbertRatio));
    iss1 = v.iss * r;
    iss2 = v.iss * (1 - r);
  } else {
    // Use real bottom differential pair large-signal steering!
    const bot = solveLargeSignalPoint(
      v.gilbertVctrl,
      v.vcm,
      v.iss,
      eff.kN,
      v.vth0,
      v.vdd,
      v.rd,
      v.rd,
      0,
    );
    iss1 = bot.id1;
    iss2 = bot.id2;
  }

  const gmA = Math.sqrt(Math.max(0, eff.kN * iss1));
  const gmB = Math.sqrt(Math.max(0, eff.kN * iss2));
  const avNet = -v.rd * (gmA - gmB);
  const polarity =
    Math.abs(avNet) < 1e-6 ? "zero" : avNet < 0 ? "negative" : "positive";

  // Small-signal multiplier sensitivity around zero control:
  // At Iss1 = Iss2 = Iss/2, d(gmA - gmB)/dVctrl = gm_top / Vov_bot
  const gmHalf = Math.sqrt(Math.max(0, eff.kN * (v.iss / 2)));
  const kMultApprox = eff.vov0 > 1e-6 ? (-v.rd * gmHalf) / eff.vov0 : 0;

  return {
    iss1,
    iss2,
    gmA,
    gmB,
    avNet,
    polarity,
    steerFraction: v.iss > 0 ? (iss1 - iss2) / v.iss : 0,
    kMultApprox,
  };
}

/**
 * Full unified analysis of the Differential Lab state.
 */
export function analyzeDifferential(d: DiffDesign): DiffAnalysis {
  const eff = resolveEffective(d);
  const matrix = solveTransferMatrix(d, eff);
  const v = d.values;
  const vthAvg = 0.5 * (eff.vth1 + eff.vth2);

  const ptZero = operatingPoint(d, eff, 0, matrix),
    point = operatingPoint(d, eff, v.vdiff, matrix);
  const q0 =
    d.load === "resistor" ? (eff.rd2 - eff.rd1) / (eff.rd1 + eff.rd2) : 0;
  const vOsIn =
    eff.vth1 -
    eff.vth2 +
    Math.sqrt((v.iss * (1 + q0)) / eff.kN1) -
    Math.sqrt((v.iss * (1 - q0)) / eff.kN2) +
    v.iss * eff.rs * q0;
  const vOsOut = ptZero.vod;
  const linear = computeLinearRanges(v.iss, eff.kN, eff.rs, d.degenTopo);
  const icmr = analyzeIcmrAndSwing(d, eff, point, matrix);

  // Cascode analytical output resistances & CMFB sensitivity
  const rNApprox =
    d.cascodeMode === "nmos" || d.cascodeMode === "both"
      ? d.patches.clm
        ? v.gmCasN * v.roCasN * eff.ro1
        : Infinity
      : eff.ro1;
  const rN =
    d.cascodeMode === "nmos" || d.cascodeMode === "both"
      ? d.patches.clm
        ? casResistance(
            eff.ro1,
            v.roCasN,
            v.gmCasN * (1 + (eff.gmb1 / eff.gm1 || 0)),
          )
        : Infinity
      : eff.ro1;

  const rPApprox =
    d.cascodeMode === "pmos" || d.cascodeMode === "both"
      ? d.patches.clm
        ? v.gmCasP * v.roCasP * eff.roP1
        : Infinity
      : d.load === "resistor"
        ? v.rd
        : eff.roP1;
  const rP =
    d.cascodeMode === "pmos" || d.cascodeMode === "both"
      ? d.patches.clm
        ? eff.roP1 +
          v.roCasP +
          v.gmCasP *
            (d.patches.body && d.bodyTie === "ground" ? 1.2 : 1) *
            v.roCasP *
            eff.roP1
        : Infinity
      : d.load === "resistor"
        ? v.rd
        : eff.roP1;

  const gTotalApprox = cond(rNApprox) + cond(rPApprox);
  const rOutCasApprox = gTotalApprox > 0 ? 1 / gTotalApprox : Infinity;
  const avCasApprox = Number.isFinite(rOutCasApprox)
    ? -eff.gmAvg * rOutCasApprox
    : null;
  const rOutCasExact =
    cond(rN) + cond(rP) > 0 ? 1 / (cond(rN) + cond(rP)) : Infinity;
  // CMFB sensitivity: Delta Vout,CM caused by a 1% (0.01 * Iss/2) bias current mismatch
  const cmfbSensitivityVPerPct = Number.isFinite(rOutCasExact)
    ? 0.01 * (v.iss / 2) * (matrix.internal?.rCommon ?? rOutCasExact)
    : null;
  const minVoutHeadroom =
    (d.patches.pseudoDiff ? 0 : v.vovTail) +
    eff.vov0 +
    (d.cascodeMode === "nmos" || d.cascodeMode === "both" ? v.vovCasN : 0) +
    (d.cascodeMode === "pmos" || d.cascodeMode === "both" ? v.vovCasP : 0) +
    v.iss / v.gmP;

  const gilbert = analyzeGilbert(d, eff);

  // VGA metrics (tail-current-controlled gm = sqrt(K*Iss))
  const vgaGm = Math.sqrt(Math.max(0, eff.kN * v.iss));
  const vga = {
    gm: vgaGm,
    av: -v.rd * vgaGm,
    vdiffMax:
      Math.SQRT2 * Math.sqrt(Math.max(1e-12, v.iss / Math.max(1e-12, eff.kN))),
    powerW: v.vdd * v.iss,
    voutCm: v.vdd - 0.5 * v.iss * v.rd,
  };

  const warnings: string[] = [...icmr.warnings];
  if (matrix.status !== "ok" && matrix.reason) {
    warnings.unshift(matrix.reason);
  }
  if (d.degenTopo === "split-tail" && eff.rs > 0) {
    warnings.push(
      "无直流压降退化拓扑（双 ISS/2 + 2RS）：零差模时 2RS 无直流压降，但两只独立尾电流源会引入额外热噪声与静态失配。",
    );
  }
  if (
    d.experiment === "cascode" &&
    cmfbSensitivityVPerPct !== null &&
    cmfbSensitivityVPerPct > 0.3
  ) {
    warnings.push(
      `高输出阻抗导致仅 1% 偏置电流失配即可引发约 ${cmfbSensitivityVPerPct.toFixed(2)} V 输出共模漂移——实际全差分 Cascode 必须引入 CMFB（共模反馈）。`,
    );
  }

  return {
    eff,
    matrix,
    dcZeroDm: {
      id1: ptZero.id1,
      id2: ptZero.id2,
      vp: ptZero.vp,
      vout1: ptZero.vout1,
      vout2: ptZero.vout2,
      voutCm: ptZero.vocm,
      vOsIn,
      vOsOut,
    },
    point,
    linear,
    icmr,
    cascode: {
      rN,
      rP,
      rNApprox,
      rPApprox,
      avApprox: avCasApprox,
      cmfbSensitivityVPerPct,
      minVoutHeadroom,
    },
    gilbert,
    vga,
    powerW: v.vdd * (ptZero.id1 + ptZero.id2),
    warnings,
  };
}
