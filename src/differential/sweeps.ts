import { solveTransferMatrix } from "./mna2x2";
import {
  analyzeDifferential,
  resolveEffective,
  operatingPoint,
  solveLargeSignalPoint,
} from "./solver";
import type { DiffDesign, DiffLoadType, EffectiveParams } from "./types";

export interface SteeringCurvePoint {
  vdiff: number;
  id1Ua: number;
  id2Ua: number;
  idiffUa: number;
  gmMs: number;
  vp: number;
  vout1: number;
  vout2: number;
  vod: number;
}

export function sweepSteeringCurves(
  d: DiffDesign,
  eff: EffectiveParams,
  rsOverride?: number,
  samples = 96,
): { points: SteeringCurvePoint[]; xMax: number } {
  const v = d.values;
  const rs = rsOverride !== undefined ? rsOverride : eff.rs;
  const vdiffFull = Math.SQRT2 * eff.vov0 + v.iss * rs;
  const xMax = Math.max(0.45, vdiffFull * 1.35, Math.abs(v.vdiff) * 1.1);
  const vthAvg = 0.5 * (eff.vth1 + eff.vth2);

  const points: SteeringCurvePoint[] = [];
  for (let i = 0; i <= samples; i++) {
    const vd = -xMax + (2 * xMax * i) / samples;
    const pt = operatingPoint(d, { ...eff, rs }, vd);
    points.push({
      vdiff: vd,
      id1Ua: pt.id1 * 1e6,
      id2Ua: pt.id2 * 1e6,
      idiffUa: pt.idiff * 1e6,
      gmMs: pt.gmLarge * 1e3,
      vp: pt.vp,
      vout1: pt.vout1,
      vout2: pt.vout2,
      vod: pt.vod,
    });
  }
  return { points, xMax };
}

export interface HeatmapCell {
  rss: number;
  misPct: number;
  cmrrDb: number | null;
}

/**
 * Computes a log-log CMRR heatmap over RSS (2 kΩ .. 500 kΩ) × relative mismatch (0.2% .. 20%).
 */
export function buildCmrrHeatmap(
  d: DiffDesign,
  cols = 12,
  rows = 8,
): {
  rssValues: number[];
  misValues: number[];
  cells: HeatmapCell[];
} {
  const rssValues: number[] = [];
  const misValues: number[] = [];
  for (let c = 0; c < cols; c++) {
    rssValues.push(2e3 * Math.pow(500e3 / 2e3, c / (cols - 1)));
  }
  for (let r = 0; r < rows; r++) {
    misValues.push(0.2 * Math.pow(20 / 0.2, r / (rows - 1)));
  }

  const cells: HeatmapCell[] = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const probe: DiffDesign = {
        ...d,
        patches: { ...d.patches, rss: true, mismatch: true, pseudoDiff: false },
        values: {
          ...d.values,
          rss: rssValues[c],
          deltaGmPct: 0,
          deltaVthMv: 0,
          deltaRoPct: 0,
          deltaRdPct: misValues[r],
          deltaWlPct: 0,
        },
      };
      const eff = resolveEffective(probe);
      const m = solveTransferMatrix(probe, eff);
      cells.push({
        rss: rssValues[c],
        misPct: misValues[r],
        cmrrDb: m.cmrrDiffDb,
      });
    }
  }
  return { rssValues, misValues, cells };
}

export interface LoadComparisonItem {
  load: DiffLoadType;
  label: string;
  adm: number | null;
  routSe: number;
  voutCm: number;
  swing: number;
  icmrSpan: number;
  biasNote: string;
}

export function compareActiveLoads(d: DiffDesign): LoadComparisonItem[] {
  const list: { load: DiffLoadType; label: string; biasNote: string }[] = [
    {
      load: "resistor",
      label: "Resistor RD",
      biasNote: "直流 Vout=VDD−ISS·RD/2",
    },
    {
      load: "diode",
      label: "Diode PMOS",
      biasNote: "自偏置 VDD−|VSGP|，低敏感",
    },
    {
      load: "pmos-cs",
      label: "PMOS Current Source",
      biasNote: "高阻高增益，必须配 CMFB",
    },
    {
      load: "hybrid",
      label: `Hybrid (α=${Math.round(d.values.alpha * 100)}%)`,
      biasNote: "分流降 gmP 抬增益，保留自偏置",
    },
  ];
  return list.map((item) => {
    const probe: DiffDesign = {
      ...d,
      experiment: "active-load",
      load: item.load,
      patches: { ...d.patches },
    };
    const an = analyzeDifferential(probe);
    return {
      load: item.load,
      label: item.label,
      adm: an.matrix.aDmDm,
      routSe: an.matrix.routHalf,
      voutCm: an.dcZeroDm.voutCm,
      swing: an.icmr.singleEndedSwing,
      icmrSpan: Math.max(0, an.icmr.vcmMaxZeroDm - an.icmr.vcmMinZeroDm),
      biasNote: item.biasNote,
    };
  });
}

export interface GilbertWaveBundle {
  gainCurve: { vctrl: number; av: number }[];
  xMax: number;
  timeSeries: {
    t: number;
    idealMult: number;
    smallSignalGilbert: number;
    nonlinearGilbert: number;
  }[];
  spectrum: { bin: number; label: string; idealMag: number; nlMag: number }[];
}

/**
 * Generates Gilbert Cell gain-vs-Vctrl curve plus 3-model analog multiplication
 * comparison (Ideal Math Product vs Small-Signal Gilbert vs Nonlinear 3-Pair Gilbert)
 * and discrete harmonic spectrum for f_in = 5 cycles, f_ctrl = 1 cycle.
 */
export function buildGilbertVisualData(
  d: DiffDesign,
  eff: EffectiveParams,
): GilbertWaveBundle {
  const v = d.values;
  const xMax = Math.max(0.35, Math.SQRT2 * eff.vov0 * 1.35);
  const gainCurve: { vctrl: number; av: number }[] = [];
  for (let i = 0; i <= 72; i++) {
    const vc = -xMax + (2 * xMax * i) / 72;
    const bot = solveLargeSignalPoint(
      vc,
      v.vcm,
      v.iss,
      eff.kN,
      v.vth0,
      v.vdd,
      v.rd,
      v.rd,
      0,
    );
    const gmA = Math.sqrt(Math.max(0, eff.kN * bot.id1));
    const gmB = Math.sqrt(Math.max(0, eff.kN * bot.id2));
    gainCurve.push({ vctrl: vc, av: -v.rd * (gmA - gmB) });
  }

  // Two-tone multiplication: vin = A_in * sin(2pi * 5 * t), vctrl = A_c * sin(2pi * 1 * t)
  // Ideal product produces clean sidebands at bins 4 (f_in - f_c) and 6 (f_in + f_c)!
  const N = 128;
  const fIn = 5;
  const fCtrl = 1;
  const gmHalf = Math.sqrt(Math.max(0, eff.kN * (v.iss / 2)));
  const kMult = eff.vov0 > 1e-6 ? (-v.rd * gmHalf) / eff.vov0 : 0;

  const timeSeries: GilbertWaveBundle["timeSeries"] = [];
  for (let n = 0; n < N; n++) {
    const t = n / N;
    const vin = v.gilbertVinAmp * Math.sin(2 * Math.PI * fIn * t);
    const vctrl = v.gilbertVctrlAmp * Math.sin(2 * Math.PI * fCtrl * t);

    // 1. Ideal mathematical product
    const idealMult = kMult * vin * vctrl;

    // 2. Small-signal linearized Gilbert (exact bottom gain * vin)
    const bot = solveLargeSignalPoint(
      vctrl,
      v.vcm,
      v.iss,
      eff.kN,
      v.vth0,
      v.vdd,
      v.rd,
      v.rd,
      0,
    );
    const gmA = Math.sqrt(Math.max(0, eff.kN * bot.id1));
    const gmB = Math.sqrt(Math.max(0, eff.kN * bot.id2));
    const smallSignalGilbert = -v.rd * (gmA - gmB) * vin;

    // 3. Idealized square-law 3-pair Gilbert (both bottom & top large-signal steering!)
    const topA = solveLargeSignalPoint(
      vin,
      v.vcm,
      bot.id1,
      eff.kN,
      v.vth0,
      v.vdd,
      v.rd,
      v.rd,
      0,
    );
    const topB = solveLargeSignalPoint(
      vin,
      v.vcm,
      bot.id2,
      eff.kN,
      v.vth0,
      v.vdd,
      v.rd,
      v.rd,
      0,
    );
    // Cross-coupled drains: Iout1 = I_A1 + I_B2, Iout2 = I_A2 + I_B1 -> Idiff_out = idiffA - idiffB
    const nonlinearGilbert = -v.rd * (topA.idiff - topB.idiff);

    timeSeries.push({
      t,
      idealMult,
      smallSignalGilbert,
      nonlinearGilbert,
    });
  }

  // Compute DFT magnitudes for harmonic bins 1..12
  const spectrum: GilbertWaveBundle["spectrum"] = [];
  for (let k = 1; k <= 12; k++) {
    let reI = 0,
      imI = 0,
      reN = 0,
      imN = 0;
    for (let n = 0; n < N; n++) {
      const ang = (2 * Math.PI * k * n) / N;
      const cs = Math.cos(ang);
      const sn = Math.sin(ang);
      reI += timeSeries[n].idealMult * cs;
      imI -= timeSeries[n].idealMult * sn;
      reN += timeSeries[n].nonlinearGilbert * cs;
      imN -= timeSeries[n].nonlinearGilbert * sn;
    }
    const label =
      k === fIn - fCtrl ? "f1−f2" : k === fIn + fCtrl ? "f1+f2" : `${k}f2`;
    spectrum.push({
      bin: k,
      label,
      idealMag: (2 / N) * Math.hypot(reI, imI),
      nlMag: (2 / N) * Math.hypot(reN, imN),
    });
  }

  return { gainCurve, xMax, timeSeries, spectrum };
}
