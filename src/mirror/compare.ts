import {
  design,
  solveMirror,
  setRatio,
  type Design,
  type Lesson,
} from "./model";
import { otaDC, otaLinear, differentialBias } from "./ota";
import { analyzeDifferential } from "../differential/solver";
import { fmt, db } from "../amplifier/units";
export type Alternative = "fixed" | "se" | "dm" | "actual";
export type Preset = [string, Design, Design, string, Alternative?];
function configure(id: Lesson, k: Partial<Design> = {}): Design {
  return { ...design(id), ...k };
}
export function presets(): Preset[] {
  const b = design(),
    c = design("cascode"),
    w = configure("wide", { clm: true, extra: 0.025 }),
    o = design("ota");
  return [
    [
      "固定栅压 / 镜像",
      configure("pvt", { mis: false, vt: 0.35 }),
      configure("pvt", { mis: false, vt: 0.35 }),
      "阈值降低 50 mV。相同工艺变化会被共栅电压的自适应抵消。",
      "fixed",
    ],
    [
      "理想 / 有限 λ",
      b,
      { ...b, clm: true },
      "输出阻抗与静态复制误差衡量不同的性质。",
    ],
    [
      "匹配 / 局部失配",
      b,
      { ...b, mis: true, dv: 0.01 },
      "只改变输出管的阈值，参考节点无法补偿。",
    ],
    [
      "基础 / Cascode",
      { ...b, clm: true },
      c,
      "屏蔽输出扰动需要额外电压余量。",
    ],
    [
      "传统 / 低压 Cascode",
      c,
      w,
      "低压结构重排了参考支路的连接，保留 25 mV 设计裕量。",
    ],
    [
      "缩放 / 电阻自偏",
      configure("generator", { clm: true }),
      configure("generator", { bias: "resistor", clm: true }),
      "尺寸比偏置需要额外电流。电阻偏置对工艺和参考电流更敏感。",
    ],
    [
      "单侧输出 / 镜像负载",
      o,
      o,
      "左侧变化被复制到右侧，单端信号电流加倍。对照使用第四章电阻负载。",
      "se",
    ],
    ["全差分 / 五管 OTA", o, o, "两种 CMRR 的分母分别测差分和单端输出。", "dm"],
    [
      "输出阻抗 / 电压余量",
      c,
      { ...b, clm: true, out: 0.35 },
      "相同器件的普通镜可在更低输出电压下保持饱和。",
    ],
    [
      "偏置网络缩放",
      setRatio(design("network"), 0.5),
      setRatio(design("network"), 3),
      "更大的偏置电流会增大供电功耗。",
    ],
  ];
}
export function measures(d: Design, alt: Alternative = "actual") {
  const m = solveMirror(d),
    q = d.id === "ota" ? otaDC(d) : null,
    a = q ? otaLinear(d, q) : null;
  const sym =
    alt === "dm" || alt === "se"
      ? analyzeDifferential(differentialBias(d))
      : null;
  const fixed = alt === "fixed",
    i = fixed ? m.fixed.current : m.o.i;
  const ideal = m.r.n * d.ref;
  const current = d.id === "distribution" ? m.power / d.vdd - d.ref : i;
  const valid = !m.r.errors.length && m.o.valid;
  const se = alt === "se";
  const values: [string, number | null, string][] = [
    ["复制误差", q ? null : (100 * (i - ideal)) / ideal, "%"],
    [
      "输出阻抗",
      sym
        ? se
          ? sym.matrix.routSe2
          : sym.matrix.routDm
        : a
          ? a.rout
          : fixed
            ? m.fixed.ro
            : m.o.rout,
      "Ω",
    ],
    [
      "最低电压余量",
      sym
        ? sym.icmr.voutMinSatRight
        : q
          ? q.lo
          : fixed
            ? m.fixed.overdrive
            : m.min,
      "V",
    ],
    [
      "最小饱和余量",
      sym
        ? Math.min(...sym.icmr.satChecks.map((c) => c.marginV))
        : q
          ? q.unique
            ? Math.min(...q.devices.map((t) => t.margin))
            : null
          : fixed
            ? m.fixed.margin
            : m.o.margin,
      "V",
    ],
    ["镜像电流增益", q || fixed ? null : m.ai, "A/A"],
    [
      "有效跨导",
      sym ? (sym.matrix.gmBranchDiff ?? 0) / (se ? 2 : 1) : (a?.gm ?? null),
      "S",
    ],
    [
      "电压增益",
      sym ? (se ? sym.matrix.avSe2Dm : sym.matrix.aDmDm) : (a?.gain ?? null),
      "V/V",
    ],
    [
      "CMRR",
      sym
        ? se
          ? sym.matrix.cmrrSeDb
          : sym.matrix.cmrrDiffDb
        : db(a?.cmrr ?? null),
      "dB",
    ],
    [
      "供电功耗",
      sym
        ? sym.powerW
        : q
          ? d.vdd * (q.m3.current + q.m4.current)
          : fixed
            ? i * d.vdd
            : m.power,
      "W",
    ],
    [
      "输出窗口宽度",
      sym
        ? se
          ? sym.icmr.singleEndedSwing
          : sym.icmr.diffSwingSatBound
        : q
          ? Math.max(0, q.hi - q.lo)
          : Math.max(0, d.vdd - (fixed ? m.fixed.overdrive : m.min)),
      "V",
    ],
    ["输出支路电流", q ? null : current, "A"],
  ];
  return {
    rows: values.map(([k, n, u]) => [k, fmt(n, u)]),
    status: sym
      ? "对称电阻负载"
      : q
        ? [...q.failures, ...q.regions].join(" · ") || "饱和区"
        : fixed
          ? "固定 VB"
          : valid
            ? "饱和区"
            : (m.errors[0] ?? "检查偏置"),
  };
}
