import type { Device } from "../device/physics";
import type { TopologyId } from "../amplifier/types";

export type DiffExperimentId =
  | "basic"
  | "vp"
  | "vga"
  | "frequency"
  | "signals"
  | "degenerated"
  | "common-mode"
  | "mismatch"
  | "icmr"
  | "active-load"
  | "cascode"
  | "gilbert";

export type DiffLoadType = "resistor" | "diode" | "pmos-cs" | "hybrid";
export type CascodeMode = "none" | "nmos" | "pmos" | "both";
export type DegenerationTopology = "classic" | "split-tail";
export type ParamMode = "device" | "small-signal";
export type InputPattern = "pure-dm" | "pure-cm" | "mixed";
export type CmrrMode = "differential" | "single-ended";
export type GilbertControlMode = "differential" | "manual";
export type CircuitViewMode =
  "original" | "dm-half" | "cm-equiv" | "small-signal";

export interface DiffPatches {
  rs: boolean;
  rss: boolean;
  mismatch: boolean;
  clm: boolean;
  body: boolean;
  cp: boolean;
  pseudoDiff: boolean;
}

export interface DiffValues {
  // Supply & Bias Inputs
  vBias: number;
  vtP: number;
  vdd: number; // V
  vcm: number; // V
  vdiff: number; // V (Vin1 - Vin2)
  iss: number; // A (tail bias current)
  // Device Mode independent sizing & process
  wUm: number; // um
  lUm: number; // um
  muCoxUaV2: number; // uA/V^2
  vth0: number; // V
  lambda: number; // 1/V
  gamma: number; // V^0.5
  vovTail: number; // V (tail transistor M3 overdrive)
  // Small-Signal Mode independent parameters
  gm: number; // S
  ro: number; // Ohm (may be Infinity)
  gmb: number; // S
  // Load & Degeneration & Tail impedances
  rd: number; // Ohm
  rs: number; // Ohm (per side; split-tail uses 2*rs across sources)
  rss: number; // Ohm (may be Infinity)
  cp: number; // F (tail parasitic capacitance)
  // Active & Hybrid Load
  gmP: number; // S (PMOS diode/load baseline gm at full Iss/2)
  roP: number; // Ohm (may be Infinity)
  alpha: number; // 0..1 hybrid current-source share
  // Cascode devices
  gmCasN: number; // S (M3/M4)
  roCasN: number; // Ohm
  gmCasP: number; // S (M5/M6)
  roCasP: number; // Ohm
  vovCasN: number; // V
  vovCasP: number; // V
  // Mismatch controls
  deltaRdPct: number; // % (RD2 = RD1*(1 + deltaRdPct/100))
  deltaGmPct: number; // % (gm1 = gm*(1 + d/2), gm2 = gm*(1 - d/2))
  deltaRoPct: number; // %
  deltaVthMv: number; // mV (VTH1 - VTH2)
  deltaWlPct: number; // % (W/L mismatch in Device Mode)
  // Dynamic signal / interference amplitudes
  dmSigAmp: number; // V peak
  cmNoiseAmp: number; // V peak (correlated CM interference)
  randNoiseAmp: number; // V rms/peak (uncorrelated per-branch noise)
  freqHz: number; // Hz for HF CM / CMRR evaluation
  // Gilbert Cell & VGA
  gilbertVctrl: number; // V (control differential voltage)
  gilbertRatio: number; // 0..1 manual steering Iss1 / Iss
  gilbertVinAmp: number; // V peak RF/signal input
  gilbertVctrlAmp: number; // V peak LO/control sine
}

export interface DiffDesign {
  interference: "input" | "output";
  experiment: DiffExperimentId;
  paramMode: ParamMode;
  load: DiffLoadType;
  cascodeMode: CascodeMode;
  degenTopo: DegenerationTopology;
  patches: DiffPatches;
  bodyTie: "ground" | "source";
  cmrrMode: CmrrMode;
  inputPattern: InputPattern;
  gilbertMode: GilbertControlMode;
  values: DiffValues;
}

export interface EffectiveParams {
  kN: number; // A/V^2 (matched nominal)
  kN1: number; // A/V^2 (left)
  kN2: number; // A/V^2 (right)
  vth1: number;
  vth2: number;
  vov0: number; // zero-DM overdrive (V)
  gm1: number;
  gm2: number;
  gmAvg: number;
  ro1: number; // Infinity when CLM off
  ro2: number;
  gmb1: number;
  gmb2: number;
  rd1: number;
  rd2: number;
  rs: number; // 0 when patch off
  rss: number; // Infinity when ideal tail; 0 when pseudoDiff
  cp: number; // 0 when patch off
  gmPDiode: number; // diode-connected PMOS effective gm
  roP1: number;
  roP2: number;
  roPBoost: number; // parallel current source PMOS ro in hybrid load
  dFactor: number; // exact low-frequency degeneration factor D
  dApprox: number; // 1 + gm*RS
}

export interface TransferMatrixResult {
  status: "ok" | "unbounded" | "floating";
  reason?: string;
  // 2x2 Differential / Common-Mode Matrix:
  // [vod; vocm] = [[aDmDm, aCmDm], [aDmCm, aCmCm]] * [vid; vicm]
  internal?: { vx: number; vy: number; rCommon: number };
  aDmDm: number | null;
  aCmDm: number | null;
  aDmCm: number | null;
  aCmCm: number | null;
  // Single-ended gains under DM & CM
  avSe1Dm: number | null;
  avSe2Dm: number | null;
  avSe1Cm: number | null;
  avSe2Cm: number | null;
  // Tail node VP small-signal transfer
  vpOverVcm: number | null;
  vpOverVid: number | null;
  // Port impedances & transconductances (explicitly disambiguated!)
  routHalf: number; // Differential half-circuit single-ended Rout = Rout,DM / 2 (= RD || ro)
  routSe1: number; // Actual single-ended port impedance at out1 alone (includes VP coupling)
  routSe2: number;
  routDm: number; // Differential port resistance between out1 and out2
  gmBranchDiff: number | null; // (id1 - id2) / vid (equals gm/D for matched pair)
  gmPortNorton: number | null; // True differential-port Norton Gm (= gmBranchDiff / 2)
  // CMRR (both full-differential and single-ended explicitly separated)
  cmrrDiff: number | null;
  cmrrDiffDb: number | null;
  cmrrSe: number | null;
  cmrrSeDb: number | null;
}

export interface LargeSignalPoint {
  vdiff: number;
  vin1: number;
  vin2: number;
  id1: number;
  id2: number;
  idiff: number; // id1 - id2
  gmLarge: number; // dIdiff / dVdiff
  vp: number;
  vgs1: number;
  vgs2: number;
  vout1: number;
  vout2: number;
  vod: number; // vout1 - vout2
  vocm: number; // (vout1 + vout2)/2
  fullySteered: boolean;
  steeredSide: "left" | "right" | "both";
}

export interface LinearRangeMetrics {
  vdiffMaxFull: number; // |Vdiff| at complete steering
  vdiff1Pct: number; // |Vdiff| where Gm drops by 1%
  vdiff5Pct: number; // |Vdiff| where Gm drops by 5%
  vdiff10Pct: number; // |Vdiff| where Gm drops by 10%
  vrsDcDrop: number; // DC voltage dropped across RS at zero-DM
}

export interface TransistorSatCheck {
  name: string;
  role: string;
  region: "saturation" | "triode" | "cutoff";
  marginV: number; // Vds - Vov (>= 0 means saturation)
  vds: number;
  vov: number;
}

export interface IcmrSwingAnalysis {
  validForTopology: boolean;
  topologyNote: string;
  vcmMinZeroDm: number;
  vcmMaxZeroDm: number;
  vcmValidZeroDm: boolean;
  allSaturated: boolean;
  satChecks: TransistorSatCheck[];
  // Output swing (explicitly distinguishing SE vs DM and saturation-bound vs current-bound)
  voutMax: number;
  voutMinCurrent: number; // VDD - ISS*RD
  voutMinSatLeft: number; // Vin1 - Vth1
  voutMinSatRight: number; // Vin2 - Vth2
  voutCm: number;
  singleEndedSwing: number;
  diffSwingSatBound: number;
  diffSwingCurrentBound: number;
  warnings: string[];
}

export interface GilbertAnalysis {
  iss1: number;
  iss2: number;
  gmA: number;
  gmB: number;
  avNet: number;
  polarity: "negative" | "zero" | "positive";
  steerFraction: number; // (Iss1 - Iss2)/Iss in [-1, 1]
  kMultApprox: number; // small-signal multiplier constant
}

export interface FreqPoint {
  freqHz: number;
  logF: number;
  aDmDb: number;
  aCmCmDb: number;
  aCmDmDb: number;
  cmrrDb: number | null;
  zssMag: number;
}

export interface DiffAnalysis {
  eff: EffectiveParams;
  matrix: TransferMatrixResult;
  dcZeroDm: {
    id1: number;
    id2: number;
    vp: number;
    vout1: number;
    vout2: number;
    voutCm: number;
    vOsIn: number; // input-referred DC offset estimate
    vOsOut: number; // output DC offset
  };
  point: LargeSignalPoint;
  linear: LinearRangeMetrics;
  icmr: IcmrSwingAnalysis;
  cascode: {
    rN: number;
    rP: number;
    rNApprox: number;
    rPApprox: number;
    avApprox: number | null;
    cmfbSensitivityVPerPct: number | null;
    minVoutHeadroom: number;
  };
  gilbert: GilbertAnalysis;
  vga: {
    gm: number;
    av: number;
    vdiffMax: number;
    powerW: number;
    voutCm: number;
  };
  powerW: number;
  warnings: string[];
}

export interface CrossLabTarget {
  workspace: "device-lab" | "amplifier-lab";
  label: string;
  hint: string;
  devicePatch?: Partial<Device>;
  ampTopology?: TopologyId;
  ampPatch?: {
    gm?: number;
    ro1?: number;
    gmb?: number;
    rd?: number;
    rs?: number;
    load?: "resistor" | "pmos" | "ideal";
    gm2?: number;
    ro2?: number;
    vdd?: number;
    id?: number;
    enableRs?: boolean;
    enableRo?: boolean;
    enableBody?: boolean;
  };
}

export interface DiffFormulaBlock {
  title: string;
  baseLatex: string;
  currentParts: { text: string; diff?: boolean; symbol?: string }[];
  approxLatex: string;
  condition: string;
  applicable: boolean;
  derivation: string[];
  insight: string;
  crossLinks: CrossLabTarget[];
}

export interface DiffComparePreset {
  id: string;
  name: string;
  note: string;
  a: DiffDesign;
  b: DiffDesign;
}
