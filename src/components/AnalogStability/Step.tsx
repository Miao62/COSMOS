import {
  blue,
  gold,
  mint,
  red,
  type Graph,
  type Metric,
  type Ctx,
} from "../../studio/types";
import type { Analysis } from "../../analog/stability/analysis";
import type { StepResult } from "../../analog/stability/step";
import { STEP, num, unit, stateLabel } from "./shared";

export function stepGraph(a: Analysis, r: StepResult): Graph {
  const { shown, valid, width, limited, settling, error } = r;
  const { t, y, final } = shown;
  const guard = valid && width > 0;
  const preview = a.preview && !limited;
  const markers = [
    ...(guard
      ? [
          { y: final + width, label: "", color: mint },
          { y: final - width, label: "", color: mint },
        ]
      : []),
    ...(Number.isFinite(settling) && !preview
      ? [{ x: settling, label: "建立", color: mint }]
      : []),
    ...(limited?.anyClip && Number.isFinite(limited.clippedAt)
      ? [{ x: limited.clippedAt, label: "削顶", color: red }]
      : []),
    ...(limited?.anyLimit && Number.isFinite(limited.limitEnd)
      ? [{ x: limited.limitEnd, label: "限流止", color: gold }]
      : []),
  ];
  let caption = "";
  if (error) caption = error;
  else if (!valid)
    caption =
      a.q.state === "marginal"
        ? "虚轴单根维持振荡，未建立。"
        : "闭环不收敛，未建立。";
  else
    caption =
      (limited
        ? (limited.anyClip
            ? "触及摆幅"
            : limited.anyLimit
              ? "触发限流"
              : "未触发限流") + " · PM 只描述静态点附近。"
        : "") +
      "终值 " +
      unit(final, "V") +
      " ±" +
      num(100 * a.p.errDyn, 3) +
      "% · " +
      (r.ringing >= 2 ? "振铃" : "") +
      "超调 " +
      num(shown.overshoot) +
      "% · 上升 " +
      unit(shown.rise, "s") +
      " · 建立 " +
      (Number.isFinite(settling) ? unit(settling, "s") : "未确认");
  return {
    title: STEP,
    x: t,
    xUnit: "s",
    unit: "V",
    play: true,
    markers,
    lines: [
      {
        label: limited ? "限流 Δvₒ" : "线性 Δvₒ",
        y,
        color: !valid ? red : limited ? gold : blue,
        focus: "stepV",
      },
    ],
    cursor:
      Number.isFinite(settling) && !preview
        ? settling
        : t[Math.floor(0.38 * t.length)],
    caption: (preview ? "仅画前 24 周，指标按完整响应。" : "") + caption,
    events: [
      ...new Set(
        [
          0,
          ...(limited?.events ?? []),
          preview ? NaN : settling,
          t.at(-1)!,
        ].filter(Number.isFinite),
      ),
    ].sort((a, b) => a - b),
  };
}

export function stepProbe(a: Analysis, r: StepResult, ctx: Ctx): Metric[] {
  const { shown, limited } = r,
    i = ctx.index;
  if (limited)
    return [
      ["t", ctx.x, "s"],
      ["Δvₒ", limited.y[i], "V", "stepV"],
      ["i₁", limited.i1[i], "A", !a.p.mode && a.p.bias ? "mirror" : "iss"],
      ...(a.o.two ? [["i₂", limited.i2[i], "A", "i2"] as Metric] : []),
      [
        "状态",
        limited.clipped[i] ? "削顶" : limited.limited[i] ? "限流" : "线性",
        "",
        "stLimit",
      ],
    ];
  return [
    ["t", ctx.x, "s"],
    ["Δvₒ", shown.y[i], "V", "stepV"],
    ["闭环", stateLabel[a.q.state], "", "beta"],
    ...(r.valid
      ? [["偏差", shown.y[i] - shown.final, "V", "errDyn"] as Metric]
      : []),
  ];
}

export function StepTools({
  a,
  r,
  ctx,
}: {
  a: Analysis;
  r: StepResult;
  ctx: Ctx;
}) {
  const { p } = a;
  const limit = !!p.stLimit;
  const set = (stepV: number, large: number) =>
    ctx.set({ stepV, stLimit: large });
  return (
    <div className="stability-search">
      <div className="st-inline">
        <button type="button" onClick={() => set(0.001, 0)}>
          小信号 1 mV
        </button>
        {!a.independent && (
          <button type="button" onClick={() => set(0.5, 1)}>
            限流 0.5 V
          </button>
        )}
      </div>
      <div className="stability-board">
        <button type="button" onClick={() => ctx.select("stepV")}>
          输入 Δvᵢ {unit(p.stepV, "V")}
        </button>
        <button type="button" onClick={() => ctx.select("errDyn")}>
          误差 ±{num(p.errDyn * 100, 4)}%
        </button>
      </div>
      {limit && r.limited && (
        <p className="stability-note">
          静态点附近的 PM 不包含电流限幅。
          {a.o.differential ? "按差分输出显示。" : "按单端增量显示。"}
          {r.limited.anyClip
            ? "轨迹触及摆幅。"
            : r.limited.anyLimit
              ? "当前轨迹触发限流。"
              : "本次未触发限流。"}
        </p>
      )}
    </div>
  );
}
