import {
  type Lesson,
  type Ctx,
  action,
  slider,
  trace,
  choice,
  grid,
  blue,
  mint,
  gold,
  dim,
  red,
  violet,
  fmt,
} from "../../studio/types";
import { T, Wire, Dot, R, Cap, Gnd, Group } from "../../studio/svg";
import { specDefaults, specification } from "../../analog/opamp/budget";
import {
  Triangle,
  withSamples,
  Readout,
  send,
  pct,
  v,
  s,
  num,
  f,
  r,
  status,
  adv,
  log,
  loading,
} from "./shared";

function SpecCircuit({
  ctx,
  q,
}: {
  ctx: Ctx;
  q: ReturnType<typeof specification>;
}) {
  const { p } = ctx;
  const rf = 1e4 * (p.targetGain - 1),
    t = ctx.plot === "阶跃建立" ? ctx.x : p.ts;
  const actual = q.value(t);
  const good = p.opTotal ? q.total(t) <= p.errDyn : q.dynamic(t) <= p.errDyn;
  return (
    <>
      <Wire d="M91 161V99H287" color={blue} id="stepV" />
      <Group id="stepV">
        <circle
          cx={91}
          cy={185}
          r={24}
          fill="#0d1c2b"
          stroke={blue}
          strokeWidth={1.9}
        />
        <path
          d="M77 191h12v-13h15"
          fill="none"
          stroke={blue}
          strokeWidth={2.4}
          strokeLinejoin="round"
        />
        <T x={91} y={131} color={blue}>
          Vᵢₙ
        </T>
        <T x={91} y={254} color={blue} bold>
          {v(p.stepV)}
        </T>
      </Group>
      <Wire d="M91 209V218" />
      <Gnd x={91} y={218} />
      <Triangle x={287} y={134} w={137} h={140} id="opA" label="A(s)" />
      <T x={331} y={40} color={blue} bold id="opA">
        A₀ {num(q.a0)} V/V
      </T>
      <Wire d="M424 134H683" color={mint} id="out" />
      <Dot x={475} y={134} color={mint} id="out" />
      <Readout
        x={506}
        y={61}
        id="out"
        label={"vₒ @ " + s(t)}
        value={v(actual)}
        color={good ? mint : gold}
      />
      <Wire d="M475 134V231H379" color={gold} id="beta" />
      {rf > 0 ? (
        <R horizontal x={347} y={231} id="beta" color={gold} />
      ) : (
        <Wire d="M315 231H379" color={gold} id="beta" />
      )}
      <Wire d="M315 231H224V169H287" color={gold} id="beta" />
      <T x={347} y={260} color={gold} id="beta">
        {rf > 0 ? "Rꜰ " + r(rf) : "直接反馈"}
      </T>
      <Dot x={224} y={198} color={gold} id="beta" />
      <Wire d="M224 198H180V206" color={gold} id="beta" />
      <R x={180} y={238} color={gold} id="beta" />
      <Gnd x={180} y={270} />
      <T x={199} y={264} size={12} anchor="start" color={gold} id="beta">
        Rɢ 10 kΩ
      </T>
      <T x={204} y={149} color={gold} id="beta">
        β {num(q.beta)}
      </T>
      <Dot x={616} y={134} color={mint} id="CL" />
      <Wire
        d="M616 134V166"
        color={mint}
        flow={p.opGm * (p.stepV - q.beta * actual) - (actual * p.opGm) / p.opA}
        id="CL"
      />
      <Cap x={616} y={198} color={mint} id="CL" />
      <Gnd x={616} y={230} />
      <T x={638} y={190} color={mint} anchor="start" id="CL">
        Cᴸ
      </T>
      <T x={638} y={211} color={mint} anchor="start" size={13} id="CL">
        {fmt(p.cl, "F", 3)}
      </T>
      <T x={495} y={275} size={13} color={dim} id="opGm">
        GBW {f(q.gbw)}
      </T>
      <T x={690} y={134} bold anchor="start" color={mint} id="out">
        vₒ
      </T>
    </>
  );
}

export const specLesson: Lesson = {
  id: "op-spec",
  title: "从指标反推",
  group: "先定目标",
  question: "闭环放大 10 倍，开环增益至少要多大？",
  initial: specDefaults,
  presets: [{ opA: 990 }, { opA: 2000 }],
  solve(p) {
    const q = specification(p);
    const span = Math.max(1.3 * p.ts, 6 * q.tau);
    const x = Array.from(
      new Set([
        ...grid(0, span, 261),
        ...grid(0, Math.min(span, 10 * q.tau), 101),
        p.ts,
      ]),
    ).sort((a, b) => a - b);
    const a = withSamples(
      grid(0, 7, 281).map((n) => 10 ** n),
      q.exact,
      p.opA,
    );
    const tsLimit = q.target * (1 - p.errDyn);
    const dest = {
      targetGain: p.targetGain,
      errDC: p.errDC,
      errDyn: p.errDyn,
      beta: q.beta,
      ts: p.ts,
      stepV: p.stepV,
      cl: p.cl,
    };
    const one = {
      ...dest,
      topo: 0,
      mode: 1,
      gm1: q.gm,
      r1: q.a0 / q.gm,
      mirrorPole: 0,
      parasitics: 0,
      crossLoad: 0,
    };
    const fit = q.feasible && q.gmMin >= 1e-6 && q.gmMin <= 1;
    return {
      width: 744,
      height: 306,
      model: "同相反馈 · 单主极点",
      actions: [
        action("例 9.1 / 9.2", { ...specDefaults }),
        { ...action("静态边界", { opA: q.exact }), disabled: q.exact > 1e7 },
        {
          ...action("配足 Gₘ", { opGm: q.gmMin }),
          disabled: !fit,
          title: !q.feasible
            ? "静态误差已用尽总预算"
            : fit
              ? "按精确动态边界配置跨导"
              : "所需跨导超出实验范围",
        },
      ],
      metrics: [
        ["理想目标", q.ideal, "V", "beta"],
        ["最终值", q.final, "V", "opA", status(q.passesDC)],
        ["指定时刻", q.value(p.ts), "V", "out", status(q.passesTime)],
        [
          "所需 GBW ≈",
          q.feasible ? q.gbwLimit : "无有限解",
          "Hz",
          "opGm",
          status(q.passesTime),
        ],
        ["A₀ 精确下限", q.exact, "V/V", "opA"],
        ["高增益近似", q.approx, "V/V", "opA"],
        ["静态误差", 100 * q.dc, "%", "opA", status(q.passesDC)],
        [
          p.opTotal ? "总误差" : "动态误差",
          100 * q.selectedError,
          "%",
          "ts",
          status(q.passesTime),
        ],
        ["所需 GBW 精确", q.feasible ? q.exactLimit : null, "Hz", "opGm"],
        ["进入误差带", q.feasible ? q.settle : null, "s", "ts"],
      ],
      controls: [
        slider("targetGain", "目标闭环增益", 1, 100, "V/V", 0.1, {
          focus: "beta",
        }),
        slider("errDC", "允许静态误差", 0.0001, 0.2, "", undefined, {
          ...log,
          focus: "opA",
          percent: true,
        }),
        slider("ts", "指定时间 tₛ", 1e-10, 1e-4, "s", undefined, { ...log }),
        choice("opTotal", "误差参考", ["真实终值", "理想目标"]),
        slider(
          "errDyn",
          p.opTotal ? "允许总误差" : "允许动态误差",
          0.0001,
          0.2,
          "",
          undefined,
          { ...log, focus: "ts", percent: true },
        ),
        slider("opA", "开环增益 A₀", 1, 1e7, "V/V", undefined, {
          ...log,
          group: "候选运放",
        }),
        slider("opGm", "整级跨导 Gₘ", 1e-6, 1, "S", undefined, log),
        loading(),
        slider("stepV", "输入阶跃", 1e-6, 1, "V", undefined, log),
      ],
      warning: !q.feasible
        ? "静态误差已用尽总预算。只有先提高 A₀，才可能在有限时间内达到目标。"
        : !q.passesDC
          ? "静态增益不足，即使无限延长等待也达不到静态要求。"
          : !q.passesTime
            ? "指定时刻尚未进入误差带。可提高 Gₘ 或减小负载。"
            : undefined,
      extras: () => (
        <p className="st-note">
          A₀ ≥ {num(q.exact)} V/V，约 {fmt(q.db, "dB", 4)}。高增益近似取{" "}
          {num(q.approx)} V/V。当前 GBW {f(q.gbw)}。
        </p>
      ),
      plots: [
        {
          title: "阶跃建立",
          x,
          xUnit: "s",
          unit: "V",
          play: true,
          cursor: p.ts,
          events: [0, p.ts, q.settle]
            .filter((t) => Number.isFinite(t) && t <= span)
            .sort((a, b) => a - b),
          lines: [
            trace("输出", x.map(q.value), mint, "out"),
            {
              ...trace(
                "理想",
                x.map(() => q.ideal),
                dim,
                "beta",
              ),
              dash: true,
            },
            {
              ...trace(
                "真实终值",
                x.map(() => q.final),
                blue,
                "opA",
              ),
              dash: true,
            },
          ],
          markers: [
            { x: p.ts, label: "tₛ", key: "ts", focus: "ts" },
            { y: tsLimit, label: "下限", color: gold },
          ],
          caption:
            "拖动 tₛ 读取指定时刻的输出。下限相对" +
            (p.opTotal ? "理想目标" : "真实终值") +
            "，按单调单极点计算。",
        },
        {
          title: "增益预算",
          x: a,
          xUnit: "V/V",
          unit: "%",
          log: true,
          logY: true,
          curveKey: q.beta,
          key: "opA",
          cursor: p.opA,
          lines: [
            trace(
              "静态误差",
              a.map((n) => 100 / (1 + n * q.beta)),
              blue,
              "opA",
            ),
          ],
          markers: [
            { x: q.exact, label: "A₀ 下限", color: mint },
            { y: p.errDC * 100, label: "预算", color: gold },
          ],
          caption:
            "双对数坐标。横轴为开环增益 A₀（V/V），蓝线与误差预算的交点给出增益下限。",
        },
        {
          title: "误差分配",
          x,
          xUnit: "s",
          unit: "%",
          cursor: p.ts,
          lines: [
            trace(
              "总误差",
              x.map((t) => 100 * q.total(t)),
              gold,
              "ts",
            ),
            trace(
              "动态",
              x.map((t) => 100 * (1 - q.dc) * q.dynamic(t)),
              blue,
              "opGm",
            ),
            trace(
              "静态",
              x.map(() => 100 * q.dc),
              violet,
              "opA",
            ),
          ],
          markers: [{ x: p.ts, key: "ts", label: "tₛ" }],
          caption: "各项均折算到理想目标。总误差等于静态项加上剩余动态项。",
        },
      ],
      diagram: (ctx) => <SpecCircuit ctx={ctx} q={q} />,
      probe: (ctx) =>
        ctx.plot === "增益预算"
          ? [
              ["A₀", p.opA, "V/V", "opA"],
              ["静态误差", 100 * q.dc, "%", "opA"],
              ["近似下限", q.approx, "V/V", "beta"],
            ]
          : [
              ["时刻", ctx.x, "s", "ts"],
              ["输出", q.value(ctx.x), "V", "out"],
              ["动态", 100 * q.dynamic(ctx.x), "%", "opGm"],
              ["总误差", 100 * q.total(ctx.x), "%", "opA"],
            ],
      links: [
        send(
          "用单级复核",
          "op-ota",
          one,
          "将 Gₘ、R₁=A₀/Gₘ 和 Cᴸ 复制为单极点等效电路。",
        ),
        send(
          "从器件设计",
          "op-ota",
          { ...dest, topo: 0, mode: 0 },
          "只复制指标与负载，以器件工作点重新求增益和速度。",
        ),
        send(
          "10 闭环响应",
          "st-loop",
          one,
          "用同一单极点 A(s) 和反馈系数复核。",
        ),
      ],
      formula: "εᴅᴄ = 1/(1 + βA₀)　　GBW ≈ ln(1/ε) / (2πβtₛ)",
      terms: {
        "A₀": "opA",
        β: "beta",
        εᴅᴄ: "opA",
        GBW: "opGm",
        tₛ: "ts",
        ε: "ts",
      },
      steps: [
        "理想同相增益 1/β = 1 + Rꜰ/Rɢ。只计电压取样，忽略分压器的输出负载。",
        "Aᴄʟ = A₀/(1+βA₀) = " +
          num(q.acl) +
          "。令 1/(1+βA₀) ≤ " +
          pct(p.errDC) +
          "，得 A₀ ≥ " +
          num(q.exact) +
          "，高增益近似为 " +
          num(q.approx) +
          "。",
        "单极点 fₚ = Gₘ/(2πCᴸ A₀) = " +
          f(q.fp) +
          "。闭环 τ = 1/[2πfₚ(1+βA₀)] = " +
          s(q.tau) +
          "。相对真实终值的动态误差为 exp(−t/τ)。",
        "相对理想目标，总误差 εᴅᴄ + (1−εᴅᴄ)exp(−t/τ) = " +
          pct(q.total(p.ts)) +
          "。" +
          (q.feasible
            ? "当前误差口径允许的指数项为 " +
              pct(p.opTotal ? (p.errDyn - q.dc) / (1 - q.dc) : p.errDyn) +
              "。"
            : "指数项始终为正，有限等待无法达到要求。"),
        "GBW 在此定义为 A₀fₚ。高增益估计将 1+βA₀ 近似为 βA₀。多极点用 10 章的实际闭环，限流和削顶用压摆实验。",
      ],
      insight:
        "在固定跨导下，增大 Cᴸ 会拖慢建立，有限增益造成的终值误差保持不变。",
    };
  },
};
