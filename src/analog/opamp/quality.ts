import {
  abs,
  add,
  at,
  c,
  db,
  div,
  grid,
  scale,
  TAU,
} from "../../spectral/math";
import {
  budget,
  flicker,
  mosThermal,
  spectrum,
  type NoiseSource,
} from "../../spectral/noise";
import { forward } from "../network";
import { operating, type OperatingPoint } from "../operating";
import type { Params } from "../../studio/types";

export const errorDefaults: Params = {
  opGamma: 2 / 3,
  opKf: 1e-24,
  opImbalance: 0.01,
  opSupplyG: 1e-6,
  opSupplyC: 2e-15,
  opInject: 0,
  opCox: 6e-3,
};

// Per-output-pin limits. A differential signal uses two equal, opposite slopes.
// Miller estimate presumes the output follows with the first stage pin nearly fixed.
export function outputLimits(p: Params, o: OperatingPoint = operating(p)) {
  const single = !o.differential;
  const factor = single ? 1 : 2;
  const current = o.folded ? Math.min(o.id, o.ifold) : single ? o.itail : o.id;
  const first = o.two && p.cc > 0 ? o.itail / p.cc : Infinity;
  const second = (o.two ? o.i2 : current) / o.cout;
  const positive = o.valid ? Math.min(first, second) : NaN;
  const negative = positive;
  return {
    single,
    factor,
    current,
    positive,
    negative,
    first,
    second,
    differential: o.differential ? factor * positive : NaN,
    limit: o.two
      ? Math.abs(first - second) <= 1e-10 * second
        ? "两级共同"
        : first < second
          ? "Miller 支路"
          : "第二级"
      : o.folded && o.ifold < o.id
        ? "折叠上支"
        : single
          ? "尾电流"
          : "每端半尾流",
  };
}

// Low-frequency, input-referred budget. The first-stage input pair and the
// active load are uncorrelated. Sources in stage two are referred through A1.
// No hidden noise contribution is assigned to unmodelled bias generators.
export function inputNoise(
  values: Params,
  o: OperatingPoint = operating(values),
) {
  const p: Params = { ...errorDefaults, ...values };
  const valid =
    o.valid &&
    p.noiseL > 0 &&
    p.noiseH > p.noiseL &&
    p.opGamma > 0 &&
    p.opKf >= 0 &&
    p.temp > 0 &&
    p.opCox > 0;
  const src: NoiseSource[] = [];
  const device = (
    name: string,
    gm: number,
    weight: number,
    wl: number,
    L: number,
    count: number,
  ) => {
    if (!(gm > 0 && weight >= 0 && wl > 0 && L > 0)) return;
    const h = () => c(Math.sqrt(count) * weight);
    const d = {
      device: name,
      from: name,
      to: "输入",
      unit: "V²/Hz" as const,
      h,
    };
    src.push({
      ...d,
      kind: "thermal",
      psd: () => mosThermal(p.temp, p.opGamma, gm),
    });
    src.push({
      ...d,
      kind: "flicker",
      psd: (f) => flicker(p.opKf, p.opCox, wl * L, L, f),
    });
  };
  if (valid) {
    device(
      "输入对",
      o.gm1,
      1,
      o.folded ? p.wlP : p.wlN,
      o.folded ? p.lp : p.ln,
      2,
    );
    device("上支负载", o.gmP, o.gmP / o.gm1, p.wlP, p.lp, 2);
    if (o.folded) {
      const g = (2 * (o.id + o.ifold)) / o.vovFold;
      device("折叠下拉", g, g / o.gm1, p.wlN, p.ln, 2);
    }
    if (o.two) {
      const a1 = o.gm1 * o.r1,
        g = (2 * o.i2) / o.vovSink;
      device("驱动管", o.gm2, 1 / a1, p.wlDrive, p.lp, 1);
      device("下拉管", g, g / (o.gm2 * a1), p.wlSink, p.ln, 1);
    }
  }
  const f = valid ? grid(p.noiseL, p.noiseH, 241) : [1, 10];
  const byKind = (kind: "thermal" | "flicker") =>
    spectrum(
      src.filter((s) => s.kind === kind),
      1,
    ).total;
  const white = valid ? byKind("thermal") : NaN;
  const coefficient = valid ? byKind("flicker") : NaN;
  const corner = coefficient / white;
  if (
    corner > p.noiseL &&
    corner < p.noiseH &&
    !f.some((v) => Math.abs(v - corner) < 1e-12 * corner)
  ) {
    f.push(corner);
    f.sort((a, b) => a - b);
  }
  const rows = f.map((x) => spectrum(src, x));
  const total = budget(src, f, rows);
  const rms = valid
    ? Math.hypot(...total.contributions.map((c) => Math.sqrt(c.variance)))
    : NaN;
  return {
    valid,
    f,
    white,
    coefficient,
    corner,
    rms,
    contributions: total.contributions,
    psd: rows.map((r) => (valid ? r.total : NaN)),
    asd: (x: number) => Math.sqrt(white + coefficient / x),
  };
}

export function rejection(
  values: Params,
  o: OperatingPoint = operating(values),
) {
  const p: Params = { ...errorDefaults, ...values };
  const tailLambda = o.folded ? o.lambdaP : o.lambdaN;
  const tailR = 1 / (o.itail * tailLambda);
  const residual = p.opImbalance / (1 + 2 * o.gm1 * tailR);
  const A = forward(p, o);
  const sample = (f: number) => {
    const ad = at(A, f);
    const ac = scale(ad, residual);
    // Norton supply disturbance injected directly at the output. Cdd is the
    // feedthrough coefficient of a controlled current source, not a shunt CL.
    const supply = div(
      c(p.opSupplyG, TAU * f * p.opSupplyC),
      c(1 / o.rout, TAU * f * o.cout),
    );
    const cmrr = abs(ac) > 0 ? abs(ad) / abs(ac) : NaN;
    const psrr = abs(supply) > 0 ? abs(ad) / abs(supply) : NaN;
    const od = scale(ad, p.vdiff),
      oc = scale(ac, p.commonDrive),
      os = scale(supply, p.supplyDrive);
    const amplitude = abs(add(add(od, oc), os));
    const dc = o.a0 * p.offset;
    const factor = o.differential ? 2 : 1;
    const perPin = amplitude / factor;
    // A DC offset shifts a single-ended bias in one direction. Differential
    // outputs move in opposite directions, so the weaker pin sets the limit.
    const saturated = o.differential
      ? perPin + Math.abs(dc) / factor > o.swing / 2
      : o.ocm + dc - perPin < o.vmin || o.ocm + dc + perPin > o.vmax;
    const commonOK =
      p.vcm - Math.abs(p.commonDrive) >= o.icmrLo &&
      p.vcm + Math.abs(p.commonDrive) <= o.icmrHi;
    const peakInput = Math.abs(p.vdiff) + Math.abs(p.offset);
    // Normalize the steered current by gm*vid. When fully steered a whole
    // tail current still reaches the output, so loss is continuous at cutoff.
    const compression = !(o.vov > 0)
      ? NaN
      : peakInput >= Math.SQRT2 * o.vov
        ? 1 - o.vov / peakInput
        : 1 - Math.sqrt(1 - (peakInput / (2 * o.vov)) ** 2);
    const demanded = TAU * f * perPin;
    return {
      ad,
      ac,
      supply,
      cmrr,
      psrr,
      cmDb: db(cmrr),
      psDb: db(psrr),
      od,
      oc,
      os,
      amplitude,
      perPin,
      dc,
      saturated,
      commonOK,
      compression,
      demanded,
      driveOK: demanded <= Math.min(o.srPlus, o.srMinus),
      current: demanded * o.cout,
      fullSteering: peakInput >= Math.SQRT2 * o.vov,
    };
  };
  return { sample, tailR, residual };
}
