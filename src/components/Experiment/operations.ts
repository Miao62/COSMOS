import {
  solveMirror,
  type Design as MirrorDesign,
  type Circuit,
} from "../../mirror/model";
import { labs, type Chapter } from "../../spectral/catalog";
import { parameter, type Design } from "../../spectral/interaction";
import { TAU } from "../../spectral/math";
import type { FrequencyPatch } from "../../spectral/frequency";

// The active experiment owns one design. A quick change only touches the same
// parameters that would be changed by the corresponding inspector controls.
export const mirrorStructure = (
  d: MirrorDesign,
  circuit: Circuit,
): MirrorDesign => ({ ...d, circuit });
export function mirrorLimits(d: MirrorDesign) {
  const a = solveMirror(mirrorStructure(d, "cascode")),
    b = solveMirror(mirrorStructure(d, "wide"));
  return {
    delta: a.min - b.min,
    valid:
      !a.r.errors.length &&
      !b.r.errors.length &&
      a.min <= d.vdd &&
      b.min <= d.vdd,
  };
}
export const order: Record<Chapter, [string, string[]][]> = {
  frequency: [
    ["频率补丁", ["rc", "pz", "miller"]],
    ["单级放大器", ["cs", "sf", "cg", "cas"]],
    ["组合与带宽", ["diff", "ota", "gbw"]],
  ],
  noise: [
    ["噪声源", ["resistor", "mos", "flicker", "stats"]],
    ["频谱与积分", ["psd", "ktc", "enbw"]],
    [
      "输入折算与电路",
      ["refer", "single", "mirrorNoise", "pairNoise", "trade"],
    ],
  ],
  feedback: [
    ["闭环增益", ["loop", "sensitivity", "virtual", "degen"]],
    ["检测与返回", ["topology", "capacitive", "breaking"]],
    ["性能与加载", ["band", "linearity", "fbNoise", "loading", "two"]],
  ],
};
export const ordered = (ch: Chapter) =>
  order[ch].flatMap(([name, items]) =>
    items.map((id, i) => ({
      lesson: labs[ch].find((t) => t[0] === id)!,
      group: i ? "" : name,
    })),
  );
export function changePorts(d: Design, sense: number, ret: number) {
  const first = parameter(d, "sense", sense)!;
  return parameter(first, "ret", ret)!;
}
export function scaleArea(d: Design, k: number) {
  const w = d.p.w * k,
    l = d.p.l * k;
  if (w < 1e-7 || w > 1e-3 || l < 0.05e-6 || l > 20e-6) return null;
  return { ...d, p: { ...d.p, w, l } };
}
export function factorsForPreset(
  patches: FrequencyPatch[],
  sel: number,
  key: string,
): FrequencyPatch[] {
  const chose = patches[sel],
    hz = chose?.hz ?? 1e4;
  const pole = { pole: true, right: false, hz };
  if (key === "单极点") return [pole];
  if (key === "双极点") return [pole, { ...pole, hz: Math.min(1e12, hz * 10) }];
  if (key === "共轭极点") return [{ ...pole, pair: true, zeta: 0.35 }];
  return [pole, { pole: false, right: key === "全通", hz }];
}
export const poleFrequency = (d: Design) => 1 / (TAU * d.p.rd * d.p.cl);
