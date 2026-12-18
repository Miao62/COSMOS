import { defaultDiffDesign } from "../../differential/solver";
import type {
  CircuitViewMode,
  DiffDesign,
  DiffExperimentId,
  DiffValues,
} from "../../differential/types";

export type Field = keyof DiffValues | "vin1" | "vin2";
export type Group =
  | "input"
  | "bias"
  | "degeneration"
  | "tail"
  | "mismatch"
  | "load"
  | "stack"
  | "wave"
  | "device"
  | "supply"
  | "gilbert"
  | "multiplier";
export type Display = {
  view: CircuitViewMode;
  level: string;
  zoom: boolean;
  tab?: string;
  wave: string;
  frequency: string;
  tolerance: string;
  overlay: "A" | "B" | null;
  input: "both" | "legs";
  groups: Partial<Record<Group, boolean>>;
};

export const freshDisplay = (): Display => ({
  level: "精简",
  zoom: false,
  view: "original",
  wave: "输入",
  frequency: "CMRR",
  tolerance: "5%",
  overlay: null,
  input: "both",
  groups: {},
});

// Ordinary parameter edits leave the selected chart intact. Switching in a
// design, including a cross-lab bias, also preserves the previous workspace.
type Frame = { d: DiffDesign; display?: Display };
export type Session = {
  d: DiffDesign;
  display: Display;
  past: Frame[];
  future: Frame[];
  batch?: number;
  beforeTransfer?: Required<Frame>;
};
export const createSession = (id: DiffExperimentId): Session => ({
  d: defaultDiffDesign(id),
  display: freshDisplay(),
  past: [],
  future: [],
});

function equal<T extends object>(a: T, b: T) {
  const keys = Object.keys(a) as (keyof T)[];
  return (
    keys.length === Object.keys(b).length &&
    keys.every((key) => Object.is(a[key], b[key]))
  );
}
export function sameDesign(a: DiffDesign, b: DiffDesign) {
  if (a === b) return true;
  const { values: av, patches: ap, ...as } = a,
    { values: bv, patches: bp, ...bs } = b;
  return equal(av, bv) && equal(ap, bp) && equal(as, bs);
}

export function editSession(
  s: Session,
  d: DiffDesign,
  batch?: number,
  display?: Display,
): Session {
  if (sameDesign(s.d, d)) {
    if (!display) return s;
    const { groups: before, ...prev } = s.display;
    const { groups: after, ...next } = display;
    if (equal(before, after) && equal(prev, next)) return s;
  }
  const grouped = batch !== undefined && s.batch === batch;
  const prior: Frame = { d: s.d, ...(display ? { display: s.display } : {}) };
  return {
    ...s,
    d,
    display: display ?? s.display,
    batch,
    past: grouped ? s.past : [...s.past.slice(-49), prior],
    future: [],
  };
}
export function transfer(s: Session, d: DiffDesign): Session {
  if (sameDesign(s.d, d)) return s;
  return {
    ...editSession(s, d, undefined, freshDisplay()),
    beforeTransfer: { d: s.d, display: s.display },
  };
}
export function travel(s: Session, redo = false): Session {
  const from = redo ? s.future : s.past;
  const target = from.at(-1);
  if (!target) return s;
  const back = { d: s.d, ...(target.display ? { display: s.display } : {}) };
  const to = [...(redo ? s.past : s.future), back];
  const remainder = from.slice(0, -1);
  return {
    ...s,
    d: target.d,
    display: target.display ?? s.display,
    batch: undefined,
    past: redo ? to : remainder,
    future: redo ? remainder : to,
  };
}

export const fieldGroups: Record<Field, Group> = {
  vin1: "input",
  vin2: "input",
  vdiff: "input",
  vcm: "input",
  iss: "bias",
  rd: "bias",
  rs: "degeneration",
  rss: "tail",
  cp: "tail",
  freqHz: "tail",
  deltaRdPct: "mismatch",
  deltaGmPct: "mismatch",
  deltaRoPct: "mismatch",
  deltaVthMv: "mismatch",
  deltaWlPct: "mismatch",
  vBias: "load",
  vtP: "load",
  gmP: "load",
  roP: "load",
  alpha: "load",
  gmCasN: "stack",
  roCasN: "stack",
  vovCasN: "stack",
  gmCasP: "stack",
  roCasP: "stack",
  vovCasP: "stack",
  dmSigAmp: "wave",
  cmNoiseAmp: "wave",
  randNoiseAmp: "wave",
  wUm: "device",
  lUm: "device",
  muCoxUaV2: "device",
  vth0: "device",
  lambda: "device",
  gamma: "device",
  gm: "device",
  ro: "device",
  gmb: "device",
  vdd: "supply",
  vovTail: "supply",
  gilbertRatio: "gilbert",
  gilbertVctrl: "gilbert",
  gilbertVinAmp: "multiplier",
  gilbertVctrlAmp: "multiplier",
};
export function reveal(display: Display, key: Field): Display {
  const input =
    key === "vin1" || key === "vin2"
      ? "legs"
      : key === "vdiff" || key === "vcm"
        ? "both"
        : display.input;
  return {
    ...display,
    input,
    groups: { ...display.groups, [fieldGroups[key]]: true },
  };
}

const priorities: Record<DiffExperimentId, Group[]> = {
  basic: ["input", "bias"],
  signals: ["wave", "input"],
  vp: ["input", "bias"],
  degenerated: ["degeneration", "input", "bias"],
  "common-mode": ["tail", "input", "bias"],
  mismatch: ["tail", "mismatch"],
  icmr: ["input", "supply", "bias"],
  "active-load": ["load", "bias"],
  cascode: ["stack", "load"],
  frequency: ["tail", "mismatch"],
  vga: ["bias", "input"],
  gilbert: ["gilbert", "bias"],
};
export function primaryGroups(d: DiffDesign, tab: string): Group[] {
  if (tab === "波形") return ["wave", "input"];
  if (tab === "阶跃") return ["tail", "input", "bias"];
  if (tab === "乘法" || tab === "频谱") return ["multiplier", "gilbert"];
  if (tab === "频响") return ["tail", "mismatch"];
  if (tab === "余量") return ["input", "supply", "bias"];
  if (tab === "负载") return ["load", "bias"];
  if (tab === "退化对比") return ["degeneration", "bias"];
  if (
    tab === "矩阵" &&
    (d.patches.mismatch || d.patches.rss) &&
    d.experiment !== "common-mode"
  )
    return ["tail", "mismatch", "bias"];
  if (["电流", "电流差", "输出", "Gm", "VP"].includes(tab)) {
    return d.patches.rs ? ["degeneration", "input", "bias"] : ["input", "bias"];
  }
  return priorities[d.experiment];
}

export function targets(d: DiffDesign) {
  const { patches: p, load, paramMode } = d;
  const small = paramMode === "small-signal";
  const device: Field = small ? "gm" : "wUm";
  const output: Field =
    load === "resistor"
      ? "rd"
      : load === "hybrid"
        ? "alpha"
        : load === "diode"
          ? "gmP"
          : "vBias";
  const right: Field =
    p.mismatch && load === "resistor" ? "deltaRdPct" : output;
  const patches =
    !p.pseudoDiff && d.experiment !== "vga" && d.experiment !== "gilbert";
  const tail: Field = p.pseudoDiff ? "vcm" : patches ? "rss" : "iss";
  const mismatch: Field = patches
    ? load === "resistor"
      ? "deltaRdPct"
      : "deltaGmPct"
    : tail;
  const gilbert: Field =
    d.gilbertMode === "manual" ? "gilbertRatio" : "gilbertVctrl";
  const body: Field = p.body
    ? small
      ? "gmb"
      : "gamma"
    : small
      ? "ro"
      : "lambda";
  return { device, output, right, tail, mismatch, gilbert, body };
}
