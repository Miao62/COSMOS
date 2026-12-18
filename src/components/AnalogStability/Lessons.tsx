import type { Params, Action, Model, Lesson, Ctx } from "../../studio/types";
import { sharedLesson, topologyNames } from "../../analog/design";
import {
  analyzeDesign,
  independentDefaults,
  stabilityDefaults,
  type Analysis,
} from "../../analog/stability/analysis";
import { stepResult } from "../../analog/stability/step";
import {
  snapAdjustment,
  millerEstimates,
} from "../../analog/stability/physics";
import { bodeGraph } from "./Bode";
import { locusGraph } from "./Locus";
import { stepGraph } from "./Step";
import {
  LoopCircuit,
  MillerCircuit,
  PMOSCircuit,
  SingleCircuit,
  SingleSmall,
} from "./Circuit";
import { designControls, quickActions, type Laboratory } from "./Controls";
import { Explanation, Extras, readouts, probe } from "./Explanation";
import { hz, margin, num, unit } from "./shared";

const terms = {
  β: "beta",
  "A₀": "stGain",
  K: "stGain",
  fp: "stPole1",
  ωp: "stPole1",
  ωz: "stZeroHz",
  "A(s)": "gm1",
  PM: "targetPM",
  Cc: "cc",
  Rz: "rz",
  "gm₂": "gm2",
  "gm₁": "gm1",
  CL: "cl",
  Rₒ: "r1",
  Gm: "gm1",
  CM: "cmirror",
  CX: "cx",
  ts: "errDyn",
};
type Copy = Pick<Model, "formula" | "steps" | "insight">;
function guide(a: Analysis, lab: Laboratory): Copy {
  const { p, o, q } = a;
  if (a.reason)
    return {
      formula: "e = vᵢ − β vₒ　·　T = β A(s)",
      steps: [
        a.reason,
        "小信号模型要先有有效工作点。检查电源与共模范围，或恢复自动扫频。",
      ],
    };
  if (lab === "factors") {
    const identical = p.stTogether || p.stOrder === 0;
    const exponent = ["", "²", "³"][p.stOrder];
    const z = p.stZero === 1 ? " (1+s/ωz)" : p.stZero === 2 ? " (1−s/ωz)" : "";
    return {
      formula:
        "T = βA₀" +
        z +
        " / " +
        (identical ? "(1+s/ωp)" + exponent : "∏ (1+s/ωpᵢ)"),
      steps: [
        "每个一阶极点在自身频率滞后 45°。零点从左移到右半平面，幅频完全相同，附加相位从 +arctan(f/fz) 变成负值。",
        "保持三极点相同且无零点，令 K = βA₀。闭环特征方程为 (1+s/ωp)³ = −K。",
        "一根为 −(1+∛K)ωp，一对为 (−1+∛K/2 ± j√3∛K/2)ωp。K = 8 时这一对恰好落在虚轴。",
        "当前 K = " +
          num(a.k, 5) +
          "，PM " +
          margin(q.pm) +
          "，GM " +
          margin(q.gm, " dB") +
          "。" +
          q.status +
          "。",
      ],
      insight: "保持极点数相同，只改 K，就能从衰减振铃跨过等幅振荡进入发散。",
    };
  }
  if (lab === "single" && !o.two) {
    const internal = o.telescope || o.folded;
    return {
      formula: "fₚ = 1/(2π Rₒ CL)　·　fᵤ ≈ Gm/(2π CL)",
      steps: [
        "单级的输出节点把电流换成电压。CL 是每端的总电容，包含已启用的寄生。",
        "A₀ = Gm Rₒ，输出极点 fₚ = 1/(2π Rₒ CL)。把它们相乘，Rₒ 消去。",
        internal
          ? "共栅源端 X 另有高频极点，当前为 " +
            hz(o.fX) +
            "。拉低 GX 通常可减少 X 在交越附近的相位滞后。"
          : p.topo === 0
            ? "镜像开启时使用 HM = (1 + sτM/2)/(1 + sτM)，τM = CM/gmP。它保留直达路径，并引入镜像极点及一个零点。"
            : "当前差模半电路只保留输出极点，忽略镜像及共栅内部极点。",
        "输出极点 " +
          hz(o.fp) +
          "，单极点 fᵤ 估计 " +
          hz(o.gbw) +
          "，完整模型 fᵤ " +
          hz(q.unity) +
          "。PM " +
          margin(q.pm) +
          "。",
      ],
      insight:
        "加大负载通常减慢响应。提高 Rₒ 主要增加直流增益，对交越频率的影响更小。",
    };
  }
  if (lab === "miller" && o.two) {
    const e = millerEstimates(p, o, q.unity);
    return {
      formula: "s_z = 1 / [Cc (1/gm₂ − Rz)]",
      steps: [
        "E 与 A 各有一组对地 RC。接入 Cc 后，二级反相增益放大了 E 看到的等效电容，低频极点下移，另一极点通常上移。",
        "从 E 指向 A 的净电流为 Yc(vE − vₒ)。图上把它分成方向相反的两项，不能直接相加两个幅值。输出方程里的 gm₂ − Yc 决定零点。",
        "Cc = 0 时移除整条支路。Cc > 0 且 Rz = 1/gm₂ 时分子的一次项精确消失。继续增大 Rz 可把零点移到左半平面，同时还要检查新增极点。",
        "当前 CE,eff 约为 " +
          unit(e.ce, "F") +
          "。完整开环 fᵤ " +
          hz(q.unity) +
          "，环路 GX " +
          hz(q.gx) +
          "，PM " +
          margin(q.pm) +
          "。",
      ],
      insight:
        "较大的 Cc 往往改善 PM，但会降低交越频率，也会提高压摆所需的电流。",
    };
  }
  if (lab === "opt" && o.two) {
    return {
      formula: "min ts(Cc, Rz)　·　PM ≥ " + num(p.targetPM, 1) + "°",
      steps: [
        "固定当前 OTA、β、偏置和 CL。扫描 Cc = 0 及 0.08–12 pF 的对数网格，同时纳入当前设计。",
        "每个正 Cc 配合若干 gm₂Rz 值、当前 Rz 和次极点抵消估计。先重建节点方程，淘汰闭环失稳、无 GX 或任一交越 PM 不达标的组合。",
        "余下组合逐个求闭环小信号阶跃。检查最后一次进入 ±" +
          num(p.errDyn * 100, 4) +
          "% 误差带并保持的时刻，未确认建立的组合不入选。",
        "在首轮最快点周围再细扫一次。采用方案后，可在阶跃图增大输入，检查限流与输出摆幅。",
      ],
      insight:
        "结果是已扫描有限网格内的最快可行点。目标 PM 是设计约束，不能代替极点判稳。",
    };
  }
  return {
    formula: "T = β A(s)　·　A闭 = N / (D + β N)",
    steps: [
      "从求差点注入一个小扰动，绕行一圈得到 −T 倍的返回量。箭头长度采用同一比例。相位接近同向、幅度大于一时，返回会增强原扰动。",
      "e = vᵢ − βvₒ，vₒ = A(s)e。代回得 A闭 = A/(1 + βA)。因此闭环极点来自 D + βN。",
      "当前 " +
        topologyNames[p.topo] +
        " 的直流环路增益 βA₀ = " +
        unit(a.k, "V/V") +
        "。GX " +
        hz(q.gx) +
        "，PM " +
        margin(q.pm) +
        "，GM " +
        margin(q.gm, " dB") +
        "。",
      "增益裕度和相位裕度帮助解释反馈还剩多少余量。判稳看全部闭环根。" +
        q.status +
        "。",
    ],
    insight: "降低反馈系数常让交越下移，也会提高闭环增益并改变误差预算。",
  };
}

const links = (lab: Laboratory): Action[] => {
  const go = (label: string, target: string): Action => ({
    label,
    send: { target, values: {} },
  });
  const ota = go("回到 OTA 环路", "st-loop");
  if (lab === "factors") return [ota];
  if (lab === "loop")
    return [
      go("改工作点", "op-ota"),
      go("单级补偿", "st-single"),
      go("Miller 补偿", "st-miller"),
    ];
  if (lab === "single")
    return [go("对比相同负载", "st-load"), go("改工作点", "op-ota")];
  if (lab === "miller")
    return [
      go("寻找最快补偿", "st-opt"),
      go("缓冲路径", "st-buffer"),
      go("对比相同负载", "st-load"),
    ];
  return [go("验证大信号", "op-slew"), go("检查偏置", "ref-bias"), ota];
};
function solve(values: Params, lab: Laboratory): Model {
  const a = analyzeDesign(values, lab === "factors");
  const { q, p, o, reason } = a;
  const r = stepResult(a);
  const alternate =
    (lab === "single" && o.two) ||
    (!o.two && (lab === "miller" || lab === "opt"));
  const mismatch = alternate
    ? o.two
      ? "当前是两级 OTA。点“五管”或“套筒”切换到单级。"
      : "当前保留" + topologyNames[p.topo] + "。点“切到两级”后再接补偿支路。"
    : "";
  const valid = !reason;
  const views = a.independent
    ? ["反馈路径"]
    : o.two
      ? lab === "miller" || lab === "opt"
        ? ["补偿支路", "PMOS 共源", "反馈路径"]
        : ["反馈路径", "补偿支路", "PMOS 共源"]
      : lab === "single"
        ? p.topo === 0
          ? ["器件", "小信号", "反馈路径"]
          : p.topo === 2
            ? ["半电路", "小信号", "反馈路径"]
            : ["小信号", "反馈路径"]
        : ["反馈路径", "小信号"];
  const diagram = (ctx: Ctx) => {
    if (!valid)
      return (
        <g>
          <text x={360} y={98} textAnchor="middle" fill="#f1a398" fontSize={18}>
            当前模型无法给出有效曲线
          </text>
          <text
            x={360}
            y={144}
            textAnchor="middle"
            fill="#a3bcd4"
            fontSize={14}
          >
            {p.stManual
              ? "检查扫频范围或恢复自动扫频。"
              : a.independent
                ? "检查直通分量和反馈系数。"
                : "检查供电、共模与偏置，或切换为等效参数。"}
          </text>
        </g>
      );
    if (ctx.view === "补偿支路") return <MillerCircuit a={a} ctx={ctx} />;
    if (ctx.view === "PMOS 共源") return <PMOSCircuit a={a} />;
    if (ctx.view === "器件" || ctx.view === "半电路")
      return <SingleCircuit a={a} />;
    if (ctx.view === "小信号") return <SingleSmall a={a} />;
    return <LoopCircuit ctx={ctx} a={a} />;
  };
  const plots = valid
    ? lab === "opt"
      ? [stepGraph(a, r), bodeGraph(a), locusGraph(a)]
      : [bodeGraph(a), locusGraph(a), stepGraph(a, r)]
    : [];
  const warn =
    reason ||
    mismatch ||
    (!q.stable ? q.status + "，不报告建立时间。" : r.error);
  return {
    model: a.independent
      ? "独立参数 · 不改 OTA"
      : topologyNames[p.topo] + " · " + (p.mode ? "等效参数" : "器件联动"),
    height: 280,
    views,
    diagram,
    metrics: readouts(a, r, lab),
    plots,
    controls: designControls(a, lab),
    actions: quickActions(a, lab),
    links: links(lab),
    warning: warn || undefined,
    prompt:
      mismatch && valid
        ? o.two
          ? { text: "沿用两级 OTA。选单级结构看负载影响", primary: "五管" }
          : {
              text: topologyNames[p.topo] + " 只有一级。先接入第二级",
              primary: "切到两级",
            }
        : undefined,
    ...guide(a, lab),
    terms: { ...terms, ...(a.independent ? { β: "beta" } : { "A₀": "gm1" }) },
    details: (ctx) => (valid ? <Explanation a={a} r={r} ctx={ctx} /> : null),
    extras: (ctx) => <Extras a={a} r={r} ctx={ctx} lab={lab} />,
    probe: (ctx) => probe(a, r, ctx),
  };
}

export const loopLesson: Lesson = sharedLesson({
  id: "st-loop",
  title: "负反馈与振铃",
  group: "判稳",
  question: "点 GX 或 PX，看扰动绕行一圈后如何变化。",
  initial: { ...stabilityDefaults },
  adjust: snapAdjustment,
  solve: (p) => solve(p, "loop"),
});
export const factorsLesson: Lesson = {
  id: "st-factors",
  title: "独立极零点",
  group: "判稳",
  question: "把 K 从 4 改到 16，观察闭环根如何穿过虚轴。",
  initial: { ...independentDefaults },
  solve: (p) => solve(p, "factors"),
};
export const singleLesson: Lesson = sharedLesson({
  id: "st-single",
  title: "单级负载",
  group: "补偿",
  question: "分别放大 CL 和 Rₒ，哪一个能显著改变 GX？",
  initial: { topo: 0, mirrorPole: 1 },
  adjust: snapAdjustment,
  solve: (p) => solve(p, "single"),
});
export const millerLesson: Lesson = sharedLesson({
  id: "st-miller",
  title: "Miller 补偿",
  group: "补偿",
  question: "依次接入 Cc、Rz，看零点移到哪一侧。",
  initial: { ...stabilityDefaults },
  adjust: snapAdjustment,
  solve: (p) => solve(p, "miller"),
});
export const optimizeLesson: Lesson = sharedLesson({
  id: "st-opt",
  title: "最快补偿",
  group: "设计",
  question: "设置目标 PM，找最后入带时间最短的组合。",
  initial: { ...stabilityDefaults },
  adjust: snapAdjustment,
  solve: (p) => solve(p, "opt"),
});
