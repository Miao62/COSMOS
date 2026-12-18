import {
  type Params,
  type Model,
  type Ctx,
  type Metric,
  fmt,
} from "../../studio/types";
import { sharedLesson, topologyNames } from "../../analog/design";
import {
  dashboard,
  loadCase,
  jointDefaults,
  caseNames,
} from "../../analog/chain";
import { Circuit, Equivalent, CaseTable } from "./Diagram";
import { controls, plots, links, Settings } from "./panels";
import "./joint.css";

export function jointModel(p: Params): Model {
  const d = dashboard(p),
    { o, l, valid, step, settled } = d;
  const core = o.two ? "A₀ = gm₁ R₁ gm₂ R₂" : "A₀ = gm₁ R₁";
  const bias = p.mode
    ? "gm、R 独立指定"
    : p.bias === 2
      ? "Iref = 2(1 − 1/√K)² / (B₁ Rₛ²)"
      : p.bias
        ? "I尾 = N Iref"
        : "I尾 = 2ID";
  const gm = fmt(o.gm1, "S"),
    r1 = fmt(o.r1, "Ω");
  return {
    controls: controls(d),
    plots: plots(d),
    links: links(d),
    metrics: d.metrics,
    warning: d.warning,
    model: topologyNames[p.topo] + " · " + (p.mode ? "等效参数" : "器件设计"),
    views: [
      o.differential ? "差模半电路" : "电流路径",
      ...(o.differential ? [] : ["小信号"]),
      "三组对照",
    ],
    actions: [
      {
        label: "两级起点",
        title: "载入第 10 章等效参数与默认补偿，可撤销",
        set: loadCase(p, -1),
      },
      ...caseNames.map((label, i) => ({
        label: i ? label : "器件标称",
        title: "载入固定的两级受控参数，可撤销",
        set: loadCase(p, i),
        active: d.controlled.id === i,
      })),
    ],
    width: 854,
    height: 344,
    diagram: (ctx) =>
      ctx.view === "三组对照" ? (
        <CaseTable d={d} ctx={ctx} />
      ) : ctx.view === "小信号" ? (
        <Equivalent d={d} ctx={ctx} />
      ) : (
        <Circuit d={d} ctx={ctx} />
      ),
    lead: ["cl"],
    extras: (ctx) => <Settings d={d} ctx={ctx} />,
    probe: (ctx: Ctx): Metric[] =>
      ctx.plot.startsWith("μ")
        ? [
            ["I尾", o.itail, "A", p.bias ? "mirror" : "iss"],
            ["相对 μ", ctx.x, "×", "mu"],
            [
              "恒流",
              ctx.at("恒流"),
              ctx.plot.endsWith("gm") ? "S" : "V/V",
              "bias",
            ],
            [
              "恒 gm",
              ctx.at("恒 gm"),
              ctx.plot.endsWith("gm") ? "S" : "V/V",
              "refK",
            ],
          ]
        : [
            ["I尾", o.itail, "A", p.mode || !p.bias ? "iss" : "mirror"],
            [
              "一级 R₁",
              valid ? o.r1 : null,
              "Ω",
              p.mode || !p.linkR ? "r1" : "linkR",
            ],
            ["建立", settled, "s", "stepV"],
            ["总功耗", valid ? o.power : null, "W", "vdd"],
          ],
    formula: p.mode
      ? core + "　·　T = βA(s)"
      : (p.bias ? "I尾 = N Iref　·　" : "") + "gm₁ = √(Bᵢₙ I尾)　·　" + core,
    terms: {
      "gm₁": p.mode ? "gm1" : "mu",
      "R₁": p.mode || !p.linkR ? "r1" : "linkR",
      "gm₂": p.mode ? "gm2" : "i2",
      "R₂": p.mode || !p.linkR ? "r2" : "linkR",
      β: "beta",
      I尾: p.mode || !p.bias ? "iss" : "mirror",
      N: "mirror",
      Iref: "bias",
      Bᵢₙ: o.folded ? "wlP" : "wlN",
      "A₀": "topo",
    },
    steps: [
      bias +
        "。" +
        (p.mode
          ? "电流仍参与限流与功耗估计，跨导和电阻取直接输入值。"
          : "平衡时每支 " +
            fmt(o.id, "A") +
            "。几何尺寸固定，gm 随 Bᵢₙ 与尾流乘积的平方根变化。"),
      valid
        ? core +
          "。gm₁ = " +
          gm +
          "，R₁ = " +
          r1 +
          "，A₀ = " +
          fmt(o.a0, "V/V") +
          "。" +
          (p.mode || !p.linkR
            ? "目前 R 直接给定。"
            : "固定 λ 时每只管的 ro = 1/(λID)，电流提升会降低输出电阻。")
        : o.reason,
      o.two
        ? "节点 E 与 A 用 Yc = sCc/(1+sRzCc) 耦合。解两节点 KCL 得 A(s)，闭环极点来自 1 + βA(s) = 0。"
        : "从单端或每端半电路建立 A(s)，按当前拓扑加入内部节点和镜像支路。",
      "单位增益频率、环路交越与闭环带宽分别求根。" +
        (valid ? "闭环" + l.status + "。" : "") +
        "估算 GBW 仅供主极点判断。建立以进入终值 ±" +
        fmt(p.errDyn * 100, "%") +
        " 且此后不再越出为准。",
      "输入噪声由独立热噪声与闪烁噪声的低频折算模型积分，频带为 " +
        fmt(p.noiseL, "Hz") +
        " 到 " +
        fmt(p.noiseH, "Hz") +
        "。不含未建模基准源噪声。",
    ],
    insight:
      (p.mode
        ? "切到器件设计会保留 Cc 和 Rz，gm 与已联动的 ro 将由工作点接管。"
        : "虚线表示理想复制，具体镜像余量在第 5 章单独核验。") +
      (step?.anyLimit ? "当前阶跃触发限流，线性解仅作参照。" : "") +
      (d.controlled.reasons.length
        ? "参考条件变更涉及" + d.controlled.reasons.join("、") + "。"
        : "参考行只改变输入对和参考管的迁移率。"),
  };
}
export const chainLesson = sharedLesson({
  id: "ota-chain",
  title: "同一颗 OTA",
  group: "跨章联调",
  question: "恒 gm 能保持增益吗？",
  initial: jointDefaults,
  solve: jointModel,
});
