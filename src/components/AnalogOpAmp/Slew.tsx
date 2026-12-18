import {
  T,
  Dot,
  Wire,
  Gnd,
  Source,
  R,
  Cap,
  Group,
  Box,
} from "../../studio/svg";
import {
  type Ctx,
  type Graph,
  type Model,
  type Params,
  action,
  choice,
  toggle,
  slider,
  trace,
  blue,
  mint,
  gold,
  dim,
  red,
  violet,
  fmt,
} from "../../studio/types";
import { sharedLesson } from "../../analog/design";
import { operating } from "../../analog/operating";
import { stepAnalysis, assessLoop } from "../../analog/loop";
import { forward } from "../../analog/network";
import { slewStep } from "../../analog/opamp/slew";
import { TAU, grid, db } from "../../spectral/math";
import { StageCircuit } from "./Circuit";
import {
  topo,
  withSamples,
  branch,
  loading,
  second,
  foldCurrent,
  feedback,
  freq,
  edge,
  cc,
  rz,
  adv,
  send,
  i,
  v,
  f,
  s,
  pct,
  status,
  Readout,
} from "./shared";

type Wave = ReturnType<typeof slewStep>;
type Point = ReturnType<typeof operating>;
const rate = (a: number) =>
  Number.isFinite(a) ? fmt(a * 1e-6, "", 4) + " V/µs" : "—";
const row = (w: Wave, ctx: Ctx) =>
  ctx.plot === "正弦上限"
    ? w.t.length - 1
    : Math.min(ctx.index, w.t.length - 1);
function Band(w: Wave) {
  const bands: NonNullable<Graph["bands"]> = [];
  let start = 0;
  const tag = (j: number) => (w.clipped[j] ? 2 : w.limited[j] ? 1 : 0);
  for (let j = 1; j <= w.t.length; j++) {
    if (j < w.t.length && tag(j) === tag(start)) continue;
    const state = tag(start);
    if (state)
      bands.push({
        from: w.t[start],
        to: w.t[Math.min(j, w.t.length - 1)],
        color: state === 2 ? red : gold,
        label: bands.length < 2 ? (state === 2 ? "削顶" : "限流") : undefined,
      });
    start = j;
  }
  return bands;
}
function SlewCircuit({ ctx, o, w }: { ctx: Ctx; o: Point; w: Wave }) {
  const p = ctx.p,
    j = row(w, ctx),
    two = o.two;
  const a = w.y[j],
    b = w.nodeE[j];
  const ih = w.i1[j],
    il = w.i2[j],
    current = w.current[j],
    clip = w.clipped[j],
    first = w.firstLimited[j],
    second = w.secondLimited[j];
  const e = p.opSign ? -p.stepV : p.stepV;
  const mode = !w.valid
    ? "无工作点"
    : clip
      ? "压降边界"
      : w.limited[j]
        ? "限流爬坡"
        : "线性建立";
  const sourceX = two ? 84 : 216,
    far = two ? 274 : 708;
  const col = clip ? red : w.limited[j] ? gold : mint;
  return (
    <>
      <Readout
        x={61}
        y={28}
        label="误差 e = vᵢ − βvₒ"
        value={v(e - p.beta * a)}
        id="beta"
        color={blue}
      />
      <Readout
        x={357}
        y={28}
        label="当前阶段"
        value={mode}
        id="in"
        color={col}
      />
      <Readout
        x={641}
        y={28}
        label={o.differential ? "差分增量" : "单端增量"}
        value={v(a)}
        id="out"
        color={col}
      />
      <Wire
        d={"M" + sourceX + " 167H" + far}
        color={two ? gold : mint}
        id={two ? "E" : "out"}
        flow={ih}
      />
      <Source
        x={sourceX}
        y={199}
        up={ih >= 0}
        color={first ? gold : mint}
        id="tail"
      />
      <Gnd x={sourceX} y={231} />
      <T x={sourceX} y={271} id="tail" color={first ? gold : mint}>
        {i(ih)}
      </T>
      <T x={sourceX} y={144} size={13} color={dim} id="tail">
        {two ? "一级限流" : o.differential ? "每端驱动" : "镜像合流"}
      </T>
      {two ? (
        <>
          <R x={174} y={199} color={blue} label="R₁" id="r1" />
          <Dot x={174} y={167} id="r1" />
          <Gnd x={174} y={231} />
          <Cap x={274} y={199} color={gold} label="C₁" id="E" />
          <Dot x={274} y={167} color={gold} id="E" />
          <Gnd x={274} y={231} />
          <T x={260} y={269} color={gold} id="E">
            E {v(b)}
          </T>
          <T x={415} y={154} color={violet} id="Cc">
            {p.cc ? "i꜀ " + i(w.ic[j]) : "补偿断开"}
          </T>
          {p.cc > 0 && (
            <>
              <Wire
                d="M274 167V106H355M419 106H438M502 106H556V167"
                color={violet}
                id="Cc"
                flow={w.ic[j]}
              />
              {p.rz > 0 ? (
                <R
                  horizontal
                  x={387}
                  y={106}
                  id="Rz"
                  label="Rz"
                  color={violet}
                />
              ) : (
                <Wire d="M355 106H419" color={violet} />
              )}
              <Cap
                x={470}
                y={106}
                horizontal
                color={violet}
                id="Cc"
                label="C꜀"
              />
            </>
          )}
          <Wire d="M556 167H744" color={mint} id="out" flow={current} />
          <Dot x={556} y={167} color={mint} id="M6" />
          <Source
            x={556}
            y={199}
            up={il >= 0}
            color={second ? gold : mint}
            id="M6"
          />
          <Gnd x={556} y={231} />
          <T x={556} y={269} color={second ? gold : mint} id="M6">
            {i(il)}
          </T>
          <R x={650} y={199} color={blue} label="R₂" id="r2" />
          <Dot x={650} y={167} id="r2" />
          <Gnd x={650} y={231} />
          <T x={556} y={294} size={12} color={dim} id="M6">
            −gₘ₂ · ΔE
          </T>
        </>
      ) : (
        <>
          <R x={424} y={199} color={blue} id="r1" label="Rₒ" />
          <Dot x={424} y={167} id="r1" />
          <Gnd x={424} y={231} />
          <T x={420} y={137} id="tail" color={gold}>
            {o.differential ? "每端 · " : ""}限流 ±{i(w.limits.current)}
          </T>
          <T x={424} y={272} color={dim} id="r1">
            Δv / Rₒ
          </T>
        </>
      )}
      <Cap x={two ? 744 : 708} y={199} id="CL" label="Cₒ" color={col} />
      <Gnd x={two ? 744 : 708} y={231} />
      <T x={two ? 727 : 708} y={269} id="CL" color={col}>
        {i(current)}
      </T>
      <T x={two ? 727 : 708} y={294} id="CL" color={dim} size={12}>
        输出净电流
      </T>
      <T x={403} y={348} size={13.5} color={col} id="out">
        {w.limits.limit}设定上限 · 每端 SR ≈ {rate(w.srPositive)}
      </T>
    </>
  );
}

export const slewLesson = sharedLesson({
  id: "op-slew",
  title: "压摆与削顶",
  group: "非理想项",
  question: "切换大阶跃，找出先限流的支路。",
  initial: { topo: 0, mode: 0, opSign: 0 },
  solve(input): Model {
    const p: Params = { opSign: 0, ...input };
    const o = operating(p),
      amp = (p.opSign ? -1 : 1) * p.stepV;
    const w = slewStep(p, o, { amplitude: amp }),
      q = assessLoop(forward(p, o), p.beta);
    const linear = stepAnalysis(q.closed, {
      span: w.span,
      amplitude: amp,
      band: p.errDyn,
    });
    const cap = o.differential ? 2 : 1;
    const sine = TAU * p.sineHz * p.ampPk;
    const slope = Math.min(w.srPositive, w.srNegative) * cap;
    const fMax = slope / (TAU * p.ampPk);
    const x = withSamples(grid(1, 1e10, 241), fMax, p.sineHz);
    const marker = Number.isFinite(w.settling)
      ? [{ x: w.settling, color: mint, label: "建立" }]
      : [];
    const g = {
      x: w.t,
      xUnit: "s",
      events: w.events,
      play: true,
      cursor: Number.isFinite(w.limitEnd) ? w.limitEnd * 0.7 : w.span * 0.12,
      bands: Band(w),
    };
    const plots: Graph[] = [
      {
        ...g,
        title: "实际阶跃",
        unit: "V",
        lines: [
          trace(o.differential ? "差分输出" : "输出增量", w.y, mint, "out"),
          {
            ...trace("小信号外推", linear.y, dim, "beta"),
            x: linear.t,
            dash: true,
          },
        ],
        markers: marker,
        caption:
          "金色为限流，红色为节点越过可用压降。虚线直接按小信号闭环计算，不代表可实现的大阶跃。",
      },
      {
        ...g,
        title: "支路电流",
        unit: "A",
        lines: [
          trace("第一级", w.i1, blue, "tail"),
          ...(o.two
            ? [
                trace("第二级", w.i2, gold, "M6"),
                trace("补偿支路", w.ic, violet, "Cc"),
              ]
            : []),
          trace("每端净电流", w.current, mint, "CL"),
        ],
        caption:
          "流入节点为正，补偿电流从 E 流向输出为正。触及压降边界时，超额电流由限幅约束吸收。",
      },
      ...(o.two
        ? [
            {
              ...g,
              title: "两级节点",
              unit: "V",
              lines: [
                trace("ΔE", w.nodeE, gold, "E"),
                trace("ΔA", w.y, mint, "out"),
              ],
            },
          ]
        : []),
      {
        title: "正弦上限",
        x,
        xUnit: "Hz",
        unit: "V",
        log: true,
        key: "sineHz",
        cursor: p.sineHz,
        lines: [
          trace(
            "允许峰值",
            x.map((t) => Math.min((o.swing * cap) / 2, slope / (TAU * t))),
            blue,
            "freq",
          ),
          trace(
            "指定峰值",
            x.map(() => p.ampPk),
            gold,
            "ampPk",
          ),
        ],
        markers: Number.isFinite(fMax)
          ? [{ x: fMax, label: "SR 边界", color: dim }]
          : [],
        caption: "允许值取摆幅限制与 SR/(2πf) 中较小者，未包含闭环带宽限制。",
      },
    ];
    const valid = w.valid;
    return {
      views: ["限流支路", "晶体管"],
      width: 824,
      height: 404,
      diagram: (ctx) =>
        ctx.view === "晶体管" ? (
          <StageCircuit ctx={ctx} o={o} />
        ) : (
          <SlewCircuit ctx={ctx} w={w} o={o} />
        ),
      actions: [
        { ...action("小阶跃", { stepV: 0.001, opSign: 0 }), plot: "实际阶跃" },
        { ...action("大阶跃", { stepV: 0.7, opSign: 0 }), plot: "实际阶跃" },
        { ...action("反向", { opSign: 1 - p.opSign }), plot: "实际阶跃" },
        {
          ...action("触及摆幅", {
            stepV: Math.min(3, Math.max(0.5, p.beta * o.swing * cap)),
            opSign: 0,
          }),
          plot: "实际阶跃",
        },
      ],
      plots,
      controls: [
        topo(),
        edge(),
        choice("opSign", "方向", ["上升", "下降"]),
        feedback(),
        loading(),
        ...(o.differential
          ? [toggle("crossLoad", "跨两端负载", { focus: "CL" })]
          : []),
        branch(p),
        ...(o.two
          ? [second(p), cc(), ...(p.cc ? [rz(true)] : [])]
          : o.folded
            ? [foldCurrent()]
            : []),
        slider(
          "ampPk",
          o.differential ? "正弦差分峰值" : "正弦输出峰值",
          0.001,
          4,
          "V",
          0.001,
          { group: "正弦输出" },
        ),
        freq(),
        slider("errDyn", "建立误差带", 0.0001, 0.2, "", undefined, {
          percent:true,
          ...adv,
          log: true,
        }),
      ],
      metrics: [
        ["每端 SR+", rate(w.srPositive), "", "CL"],
        ["每端 |SR−|", rate(w.srNegative), "", "CL"],
        [
          "建立时间",
          Number.isFinite(w.settling) ? w.settling : "未建立",
          "s",
          "out",
        ],
        [
          "阶段",
          !valid
            ? "无工作点"
            : w.anyClip
              ? "削顶"
              : w.anyLimit
                ? "限流"
                : "线性",
          "",
          "in",
          status(valid && !w.anyClip),
        ],
        ["正弦需 SR", rate(sine), "", "freq", status(sine <= slope)],
        ["正弦频率上限", valid ? fMax : null, "Hz", "ampPk"],
        ["10–90%", w.rise, "s", "out"],
        ["超调", w.overshoot, "%", "beta"],
        ...(o.differential
          ? [
              ["差分 SR", rate(w.limits.differential), "", "CL"] as [
                string,
                string,
                string,
                string,
              ],
            ]
          : []),
      ],
      warning: !valid
        ? o.reason
        : !q.stable
          ? "线性闭环不稳定。限幅后的振荡不代表已经建立。"
          : !w.resolved
            ? "当前时窗无法可靠分辨振荡，建立时间与超调暂停。"
            : w.anyClip
              ? "节点出现削顶。边界处按电压约束处理，不能把平顶斜率当成压摆率。"
              : p.ampPk > (o.swing * cap) / 2
                ? "正弦所需峰值超出对称可用摆幅。"
                : sine > slope
                  ? "正弦所需斜率超过当前压摆上限。"
                  : undefined,
      probe: (ctx) => {
        const j = row(w, ctx);
        return [
          ["时刻", w.t[j], "s", "in"],
          ["增量", w.y[j], "V", "out"],
          ["净电流", w.current[j], "A", "CL"],
          [
            "限制",
            w.clipped[j]
              ? "余量"
              : w.firstLimited[j] && w.secondLimited[j]
                ? "两级"
                : w.firstLimited[j]
                  ? "一级"
                  : w.secondLimited[j]
                    ? "二级"
                    : "线性",
            "",
            "tail",
          ],
        ];
      },
      formula: o.two
        ? p.cc > 0
          ? "SR ≈ min(Iₛₛ/C꜀, I₂/Cₒ)　　SR需 = 2πfVₚₖ"
          : "SR ≈ I₂/Cₒ　　SR需 = 2πfVₚₖ"
        : o.differential
          ? "Cₒ dv/dt = clip(Gₘ e/2) − v/Rₒ　　SR需 = 2πfVₚₖ"
          : "Cₒ dv/dt = clip(Gₘ e) − v/Rₒ　　SR需 = 2πfVₚₖ",
      terms: {
        Cₒ: "CL",
        Iₛₛ: "tail",
        "I₂": "M6",
        "C꜀": "Cc",
        Gₘ: "tail",
        Rₒ: "r1",
        f: "freq",
        Vₚₖ: "ampPk",
      },
      steps: [
        "从静态点施加 " +
          v(amp) +
          " 输入增量，e = vᵢ − βvₒ。输出参考真实线性终值 " +
          v(w.final) +
          "，按 " +
          pct(p.errDyn) +
          " 误差带查找最后一次进入的时间。",
        o.two
          ? "C₁ dE/dt = clip(−Gₘ₁ e) − E/R₁ − i꜀，Cₒ dA/dt = clip(−gₘ₂ E) − A/R₂ + i꜀。若 C꜀ 接入，i꜀ = C꜀ dV꜀/dt，E − A = Rz i꜀ + V꜀。"
          : o.differential
            ? "按差模半电路积分，每端 Gₘ e/2，输出差模取两倍单端增量。跨端电容折到每端时加倍。"
            : "单位电流镜把两侧变化合并。完全转向时，最多用一股尾电流对外部负载和寄生充放电。",
        o.two
          ? "本例用 I₂ 作为对称的第二级增量电流上限。Miller 近似按 E 近似不动估算。实际曲线同时求两个节点，允许高频前馈。"
          : o.folded
            ? "每端取半尾流与上支电流中较小者。折叠支路先耗尽时，增加尾流不能继续按比例提高 SR。"
            : "每端可用电流为 " +
              i(w.limits.current) +
              "，除以 Cₒ = " +
              fmt(o.cout, "F", 3) +
              " 得到 " +
              rate(w.srPositive) +
              "。",
        "采用分段限流和隐式中点积分，开启的镜像低通或共栅内部极点随支流更新。削顶只表示压降约束，未求线性区失真。",
        "正弦斜率按输出峰值计算。" +
          (o.differential
            ? "当前指定差分峰值，与两倍单端 SR 比较。"
            : "当前指定单端峰值。") +
          "还需分别检查摆幅与闭环带宽。",
      ],
      insight:
        "提高偏置电流可能缩短爬坡时间，代价是更高功耗，输出来到限幅区后还可能无法达到目标。",
      links: [send("10 小信号闭环", "st-loop"), send("回到运放", "op-ota")],
    };
  },
});
