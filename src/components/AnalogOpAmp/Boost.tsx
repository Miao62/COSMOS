import {
  Dot,
  Wire,
  R,
  T,
  Mos,
  Gnd,
  Supply,
  Group,
  Cap,
} from "../../studio/svg";
import {
  type Ctx,
  type Graph,
  type Model,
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
import { grid, at, phase, db, abs, unwrap } from "../../spectral/math";
import { gainBoost, boostDefaults } from "../../analog/opamp/local";
import {
  Readout,
  withSamples,
  Triangle,
  adv,
  send,
  loading,
  status,
  num,
  r,
  v,
  f,
} from "./shared";
import { StageCircuit } from "./Circuit";

type Boost = ReturnType<typeof gainBoost>;
function BoostCircuit({ q, ctx }: { q: Boost; ctx: Ctx }) {
  const { p, o } = q;
  return (
    <>
      <Supply x={419} y={34} color={gold} />
      <Mos
        x={419}
        y={66}
        name={o.folded ? "M9" : "M7"}
        flip
        p
        gate="BP"
        current={o.folded ? o.ifold : o.id}
        on={o.valid}
        id="M7"
      />
      {[false, true].map((upper, k) => {
        const y = upper ? 130 : 216,
          tap = upper ? 98 : 248,
          id = upper ? "opBoostP" : "opBoostN",
          enabled = !!p[id];
        const name = upper ? (o.folded ? "M7" : "M5") : "M3";
        const col = upper ? gold : blue;
        const ref = upper ? p.vdd - o.vovP : o.nodeE;
        const toggle = () => ctx.set({ [id]: +!enabled, opAuxSide: k });
        return (
          <g key={id}>
            <Mos
              x={419}
              y={y}
              p={upper}
              id={id}
              name={name}
              current={o.folded ? o.ifold : o.id}
              on={o.valid}
              color={enabled ? col : dim}
              onClick={toggle}
              title={
                name + " · " + (enabled ? "断开辅助放大器" : "接入辅助放大器")
              }
            />
            {enabled ? (
              <>
                <Triangle
                  x={174}
                  y={y}
                  w={99}
                  h={80}
                  id="opAux"
                  label="辅助"
                  color={col}
                  invert={upper}
                />
                <Wire d={"M273 " + y + "H377"} color={col} id={id} />
                <Wire
                  d={
                    "M419 " +
                    tap +
                    "H302V" +
                    (upper ? 71 : 275) +
                    "H137V" +
                    (upper ? 110 : 236) +
                    "H174"
                  }
                  color={col}
                  id={id}
                />
                <Dot x={419} y={tap} color={col} id={id} />
                <Wire
                  d={"M174 " + (upper ? 150 : 196) + "H99"}
                  color={col}
                  id={id}
                />
                <T
                  x={91}
                  y={upper ? 150 : 196}
                  anchor="end"
                  size={13}
                  color={col}
                  id={id}
                >
                  {v(ref)}
                </T>
                <T x={323} y={upper ? 57 : 290} color={col} size={13} id={id}>
                  {upper ? "U" : "X"} · 源端取样
                </T>
              </>
            ) : (
              <>
                <Wire d={"M377 " + y + "H308"} color={dim} id={id} />
                <T x={294} y={y} size={13} anchor="end" color={dim} id={id}>
                  {upper ? "BCP" : "BCN"} · 固定偏置
                </T>
              </>
            )}
            <Group
              id={id}
              onClick={toggle}
              title={enabled ? "关闭增强" : "打开增强"}
            >
              <rect
                x={296}
                y={y + (upper ? 9 : -32)}
                width={76}
                height={23}
                rx={5}
                stroke={enabled ? col : dim}
                fill="#101e2b"
              />
              <T
                x={334}
                y={y + (upper ? 20 : -21)}
                color={enabled ? col : dim}
                size={12}
              >
                {enabled ? "反馈已接" : "点击接入"}
              </T>
            </Group>
          </g>
        );
      })}
      <Wire d="M419 162V184M419 173H579" color={mint} id="out" />
      <Dot x={419} y={173} color={mint} />
      <T x={570} y={153} id="out" color={mint}>
        vₒ
      </T>
      <Wire d="M553 173V195" id="CL" color={mint} />
      <Dot x={553} y={173} color={mint} />
      <Cap x={553} y={227} id="CL" label="Cᴸ" color={mint} />
      <Gnd x={553} y={259} />
      <R x={419} y={280} label={o.folded ? "rₒ₁ ∥ rₒ₅" : "rₒ₁"} id="M1" />
      <Gnd x={419} y={312} />
      <Readout
        x={633}
        y={60}
        label="上支 Rₚ"
        value={r(q.upper.dc)}
        color={gold}
        id="opBoostP"
      />
      <Readout
        x={633}
        y={142}
        label="并联 Rₒ"
        value={r(q.resistance)}
        id="out"
      />
      <Readout
        x={633}
        y={224}
        label="下支 Rₙ"
        value={r(q.n.dc)}
        color={blue}
        id="opBoostN"
      />
      <T x={403} y={367} color={dim} size={13}>
        点共栅管切换局部反馈 · 源端偏离目标时，栅极向相反方向调节
      </T>
    </>
  );
}

export const boostLesson = sharedLesson({
  id: "op-boost",
  title: "增益增强",
  group: "局部反馈",
  question: "点共栅管加辅助放大器，哪一支仍限制总增益？",
  initial: { topo: 2, mode: 0, ...boostDefaults },
  solve(values): Model {
    const q = gainBoost(values),
      { o, p, n, upper } = q;
    const side = p.opAuxSide ? upper : n;
    const x = withSamples(
        grid(1, 1e13, 301),
        side.nodePole,
        side.loop.gx,
        p.opAuxF,
        p.opAuxSecond ? p.opAuxFp : NaN,
      ),
      samples = x.map(q.sample);
    const on = n.on || upper.on;
    const local = (z: typeof n) => x.map((t) => at(z.T, t));
    const data = local(side),
      phaseLocal = unwrap(data.map(phase));
    const complete = o.valid && q.localOK;
    const auxiliary = [
      { x: p.opAuxF, label: "辅助极点", key: "opAuxF", color: gold },
      ...(p.opAuxSecond
        ? [{ x: p.opAuxFp, label: "辅助 p₂", key: "opAuxFp", color: violet }]
        : []),
    ];
    const marks = [
      ...auxiliary,
      { x: side.nodePole, label: p.opAuxSide ? "U" : "X", color: blue },
      ...(Number.isFinite(side.loop.gx)
        ? [{ x: side.loop.gx, label: "交越", color: mint }]
        : []),
    ];
    const plots: Graph[] = [
      {
        title: "主级增益",
        x,
        xUnit: "Hz",
        unit: "dB",
        log: true,
        lines: [
          trace(
            "增强后",
            samples.map((a) => (o.valid ? a.boosted : NaN)),
            mint,
            "out",
          ),
          {
            ...trace(
              "未增强",
              samples.map((a) => (o.valid ? a.base : NaN)),
              dim,
              "M1",
            ),
            dash: true,
          },
        ],
        markers: on ? auxiliary : [],
        cursor: p.opAuxF,
        caption:
          "按两侧源端 KCL 计算驱动点阻抗，接入负载后乘输入跨导。高频处的辅助增益逐渐减弱。",
      },
      {
        title: "局部环路",
        x,
        xUnit: "Hz",
        unit: "dB",
        log: true,
        cursor: side.loop.gx || side.nodePole,
        lines: [
          trace(
            "下支",
            samples.map((s) => (o.valid && n.on ? s.low : NaN)),
            blue,
            "opBoostN",
          ),
          trace(
            "上支",
            samples.map((s) => (o.valid && upper.on ? s.high : NaN)),
            gold,
            "opBoostP",
          ),
        ],
        markers: on ? marks : [],
        caption: "局部环路将输出漏端交流接地。只给实际接入的一侧画返回比。",
      },
      {
        title: "局部相位",
        x,
        xUnit: "Hz",
        unit: "°",
        log: true,
        cursor: side.loop.gx || side.nodePole,
        lines: [
          trace(
            "返回比相位",
            phaseLocal.map((a) => (side.on && o.valid ? a : NaN)),
            violet,
            p.opAuxSide ? "opBoostP" : "opBoostN",
          ),
        ],
        markers: [{ y: -180, label: "−180°" }, ...(side.on ? marks : [])],
        caption: "负反馈约定 1 + T(s) = 0。相位裕度只表示当前所选支路。",
      },
    ];
    return {
      width: 815,
      height: 395,
      views: ["局部半电路", "原偏置级"],
      diagram: (ctx) =>
        ctx.view === "原偏置级" ? (
          <StageCircuit ctx={ctx} o={o} design={q.design} />
        ) : (
          <BoostCircuit q={q} ctx={ctx} />
        ),
      actions: [
        action("无增强", { opBoostP: 0, opBoostN: 0 }, !on),
        action(
          "只增强下支",
          { opBoostN: 1, opBoostP: 0, opAuxSide: 0 },
          n.on && !upper.on,
        ),
        action("双侧增强", { opBoostP: 1, opBoostN: 1 }, n.on && upper.on),
        {
          ...action("带宽过高", {
            opBoostN: 1,
            opAuxSide: 0,
            opAux: 100,
            opAuxF: 20e6,
            opAuxSecond: 1,
            opAuxFp: 40e6,
          }),
          plot: "局部相位",
        },
      ],
      metrics: [
        ["主级 A₀", o.valid ? q.gain : null, "V/V", "out", status(complete)],
        ["增强倍率", o.valid ? q.gain / q.baseGain : null, "倍", "opAux"],
        ["局部 PM", o.valid && side.on ? side.loop.pm : null, "°", "opAuxF"],
        [
          "当前支路",
          !side.on ? "未接入" : !o.valid ? "无工作点" : side.loop.status,
          "",
          p.opAuxSide ? "opBoostP" : "opBoostN",
          side.on ? status(side.loop.stable) : undefined,
        ],
        ["原始 A₀", o.valid ? q.baseGain : null, "V/V", "M1"],
        ["额外功耗", o.valid ? q.power - o.power : null, "W", "opAuxI"],
        ["上支 Rₚ", o.valid ? upper.dc : null, "Ω", "opBoostP"],
        ["下支 Rₙ", o.valid ? n.dc : null, "Ω", "opBoostN"],
      ],
      controls: [
        toggle("opBoostN", "下支共栅增强"),
        toggle("opBoostP", "上支共栅增强"),
        choice("opAuxSide", "局部探针", ["下支 X", "上支 U"]),
        slider("opAux", "辅助增益 Aᵤ", 1, 500, "V/V", undefined, { log: true }),
        slider("opAuxF", "辅助主极点", 1e3, 1e9, "Hz", undefined, {
          log: true,
        }),
        toggle("opAuxSecond", "增加辅助第二极点"),
        ...(p.opAuxSecond
          ? [
              slider("opAuxFp", "辅助第二极点", 0.1e6, 1e10, "Hz", undefined, {
                log: true,
              }),
            ]
          : []),
        loading(),
        slider("cx", "源节点电容", 1e-15, 1e-10, "F", undefined, {
          ...adv,
          log: true,
        }),
        slider("opAuxI", "每只辅助支路偏置", 0, 0.5e-3, "A", 1e-6, adv),
      ],
      plots,
      warning: !o.valid
        ? o.reason
        : !q.localOK
          ? "局部闭环存在不稳定极点。所列 A₀ 为形式上的低频值，不能当作可建立的增益。"
          : q.transitioned
            ? "按当前器件参数在" +
              (o.folded ? "折叠" : "套筒") +
              "半电路上试算。只检查局部环路，主设计保留原设定。"
            : !side.on
              ? "所选支路未接入辅助放大器。点对应共栅管或切换局部探针。"
              : undefined,
      probe: (ctx) => [
        ["频率", ctx.x, "Hz", "opAuxF"],
        ["主级", o.valid ? q.sample(ctx.x).boosted : null, "dB", "out"],
        ["局部交越", o.valid && side.on ? side.loop.gx : null, "Hz", "opAux"],
        ["内部极点", o.valid ? side.nodePole : null, "Hz", "cx"],
      ],
      formula: "Rₙ ≈ r₁ + r₃ + [(1 + Aᵤ)gₘ₃ + gₘᵦ₃] r₁r₃　　Rₒ = Rₙ ∥ Rₚ",
      terms: {
        Rₙ: "opBoostN",
        Rₚ: "opBoostP",
        Rₒ: "out",
        "gₘ₃": "opBoostN",
        Aᵤ: "opAux",
        "r₁": "M1",
      },
      steps: [
        "共栅源端 X 升高，辅助放大器将栅压降低，源端向原工作点回调。体保持交流接地，辅助增益只作用在 gₘ 项。",
        "支路阻抗 Z = r₃ + [1+r₃(gₘ+gₘᵦ+gₘAᵤ)] / (1/r₁+sCₓ)。" +
          (o.folded
            ? "折叠下支先将输入管和下拉源的 rₒ 并联。"
            : "套筒下支 r₁ 取输入管本征电阻。"),
        "低频两支并联。未增强时 Rₒ = " +
          r(q.rBase) +
          "，增强后 " +
          r(q.resistance) +
          "。只增强一支时，另一支电阻仍构成上界。",
        "固定漏端求局部返回比 T = Aᵤ(s)gₘ / (gₘ+gₘᵦ+gₒ₁+gₒ₃+sCₓ)。源端极点 " +
          f(side.nodePole) +
          "。检查 1+T 的根及全部交越，未验证外环稳定。",
        "辅助器件按带极点的受控源表示，实际输出余量、噪声和偏置耦合不在本模型内。每侧增强按两只辅助放大器计功耗。",
      ],
      insight:
        "扩大辅助带宽可以把增强作用延伸到更高频率，额外内部极点也可能使局部反馈失稳。",
      links: [
        send(
          "原偏置工作点",
          "op-ota",
          { topo: q.design.topo, mode: 0, linkR: 1 },
          "复核未经辅助放大的器件工作点。局部受控源只在本实验内建模。",
        ),
      ],
    };
  },
});
