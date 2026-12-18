import { sharedLesson } from "../../analog/design";
import { analyzeDesign } from "../../analog/stability/analysis";
import { loadSweep, snapAdjustment } from "../../analog/stability/physics";
import {
  action,
  blue,
  choice,
  gold,
  slider,
  toggle,
  type Graph,
  type Metric,
  type Lesson,
} from "../../studio/types";
import { LoadCircuit } from "./Circuit";
import { β, compensationFields, load } from "./Controls";
import { hz, margin, unit } from "./shared";

export const loadLesson: Lesson = sharedLesson({
  id: "st-load",
  title: "同负载对照",
  group: "设计",
  question: "拖动同一只 CL，比较两条 PM 曲线的方向。",
  initial: { stCompare: 0 },
  adjust: snapAdjustment,
  solve: (values) => {
    const a = analyzeDesign(values);
    const { p, o } = a;
    const s = loadSweep(p);
    const single = p.stCompare ? "套筒" : "五管";
    const l = s.single[s.k],
      r = s.miller[s.k];
    const ok = Number.isFinite(l.a0) || Number.isFinite(r.a0);
    const plot = (
      key: "pm" | "gx" | "bw",
      title: string,
      unit: string,
    ): Graph => ({
      title,
      unit,
      x: s.xs,
      xUnit: "F",
      key: "cl",
      log: true,
      lines: [
        {
          label: single,
          color: blue,
          focus: "stCompare",
          y: s.single.map((v) => v[key]),
        },
        {
          label: "两级",
          color: gold,
          focus: "cc",
          y: s.miller.map((v) => v[key]),
        },
      ],
      caption:
        key === "pm"
          ? "曲线取首个增益交越。闭环稳定性仍由特征根决定。"
          : key === "gx"
            ? "环路增益 T 首次达到 0 dB 的频率。"
            : "相对闭环直流增益下降 3 dB。失稳和未交越处留空。",
      markers:
        key === "pm"
          ? [
              {
                y: p.targetPM,
                label: "目标 " + p.targetPM + "°",
                color: "#91b29e",
              },
            ]
          : [],
    });
    const status = (x: typeof l) =>
      Number.isFinite(x.a0) ? (x.stable ? "稳定" : "未收敛") : "无工作点";
    const fields: Metric[] = [
      [
        single + " PM",
        margin(l.pm),
        "",
        "stCompare",
        l.stable ? undefined : "bad",
      ],
      ["两级 PM", margin(r.pm), "", "cc", r.stable ? undefined : "bad"],
      [single + " GX", Number.isFinite(l.gx) ? l.gx : null, "Hz", "cl"],
      ["两级 GX", Number.isFinite(r.gx) ? r.gx : null, "Hz", "cl"],
      [single + " 闭环", status(l)],
      ["两级闭环", status(r)],
      [single + " 带宽", l.bw, "Hz", "cl"],
      ["两级带宽", r.bw, "Hz", "cl"],
      [single + " A₀", l.a0, "V/V", "gm1"],
      ["两级 A₀", r.a0, "V/V", "gm2"],
    ];
    const failed = [
      !Number.isFinite(l.a0) ? single + " · " + l.reason : "",
      !Number.isFinite(r.a0) ? "两级 · " + r.reason : "",
    ].filter(Boolean);
    return {
      model: "假设两种拓扑 · 每端 CL",
      height: 290,
      metrics: fields,
      warning: failed.length
        ? failed.join(" · ")
        : !p.cc
          ? "Cc 已断开。重新接入后比较 Miller 两级。"
          : undefined,
      plots: ok
        ? [
            plot("pm", "相位裕度", "°"),
            plot("gx", "交越频率", "Hz"),
            plot("bw", "闭环带宽", "Hz"),
          ]
        : [],
      actions: [
        ...([1, 5, 20] as const).map((v) =>
          action(
            v + " pF",
            { cl: v * 1e-12 },
            Math.abs(p.cl - v * 1e-12) < 1e-20,
          ),
        ),
        { label: "找最快方案", send: { target: "st-opt", values: {} } },
      ],
      diagram: () => <LoadCircuit a={a} />,
      probe: () => [
        [single, status(l), "", "stCompare"],
        ["同一 CL", p.cl, "F", "cl"],
        ["两级", status(r), "", "cc"],
      ],
      controls: [
        choice("stCompare", "对照单级", ["五管", "套筒"], {
          hint: "试算每端对地 CL，保留共享拓扑和跨端接法。",
        }),
        load(p, "每端 CL"),
        β(p),
        ...compensationFields(p, o.gm2),
        toggle("mirrorPole", "两级计入镜像节点", { advanced: true }),
        slider("targetPM", "目标 PM", 10, 100, "°", 0.5, { advanced: true }),
      ],
      formula: "ωA ≈ 1/(Rₒ CL)　·　ωp₂ ≈ gm₂/CL",
      terms: {
        CL: "cl",
        "gm₂": "cc",
        ωA: "stCompare",
        "ωp₂": "cc",
        Rₒ: "stCompare",
      },
      steps: [
        "两种假想 OTA 使用同一只外部 CL、相同反馈系数和同一组偏置输入。五管保留镜像节点，套筒保留共栅内极点。若打开寄生，实际总电容按各自结构重算。",
        "单级主极点下移会使 GX 远离内部高频极点。内部极点固定时，PM 常提高，闭环变慢。",
        "两级的主极点由 Miller 支路主导时，CL 增大会拉低次极点，附加相位滞后会侵蚀 PM。",
        "当前每端 " +
          unit(p.cl, "F") +
          "。" +
          single +
          " GX " +
          hz(l.gx) +
          "，两级 GX " +
          hz(r.gx) +
          "。PM 分别为 " +
          margin(l.pm) +
          " 和 " +
          margin(r.pm) +
          "。",
      ],
      insight: "当前拓扑与比较拓扑分开保存。拖 CL 会同步更新共享负载。",
      links: [
        { label: "检查当前 OTA", send: { target: "st-loop", values: {} } },
        { label: "观察单级节点", send: { target: "st-single", values: {} } },
      ],
    };
  },
});
