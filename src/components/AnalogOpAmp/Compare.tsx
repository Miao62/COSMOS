import { T, Wire, Dot, Group } from "../../studio/svg";
import {
  type Ctx,
  type Params,
  type Model,
  action,
  choice,
  slider,
  trace,
  toggle,
  blue,
  mint,
  gold,
  red,
  dim,
  fmt,
} from "../../studio/types";
import { sharedLesson, topologyNames } from "../../analog/design";
import { budgetCase } from "../../analog/opamp/compare";
import { sizingDefaults } from "../../analog/opamp/stages";
import { at, abs, db, grid } from "../../spectral/math";
import { StageCircuit } from "./Circuit";
import {
  send,
  Rows,
  Readout,
  loading,
  power,
  inputCM,
  outputCM,
  cc,
  rz,
  adv,
  feedback,
  pct,
  v,
  i,
  f,
  s,
  r,
  num,
} from "./shared";

type Run = ReturnType<typeof budgetCase>;
const names = ["A", "B"];
function Allocation({ ctx, runs }: { ctx: Ctx; runs: Run[] }) {
  const { p } = ctx;
  return (
    <>
      <T x={56} y={27} size={14} color={dim} anchor="start">
        同一电源 {v(p.vdd)}　·　同一功耗 {fmt(p.pMax, "W", 3)}　·　每端外接{" "}
        {fmt(p.cl, "F", 3)}
      </T>
      {runs.map((z, j) => {
        const d = z.design,
          o = z.o,
          y = 83 + j * 159,
          total = p.pMax / p.vdd;
        const t = (510 * o.itail) / total,
          normal = o.valid && z.validPower;
        const extra = o.folded ? 2 * o.ifold : o.two ? o.i2 : 0;
        const ink = j ? blue : mint;
        return (
          <g key={j}>
            <Group id={j ? "opSecond" : "opFirst"}>
              <T x={57} y={y} bold color={ink} anchor="start">
                {names[j]} · {topologyNames[d.topo]}
              </T>
              <T x={563} y={y} color={dim} anchor="end">
                {i(total)}
              </T>
            </Group>
            <Group id="opFraction">
              <rect
                x={56}
                y={y + 20}
                width={t}
                height={13}
                rx={3}
                fill={ink}
                fillOpacity=".78"
              />
              {extra > 0 && (
                <rect
                  x={56 + t}
                  y={y + 20}
                  width={(510 * extra) / total}
                  height={13}
                  rx={3}
                  fill={gold}
                  fillOpacity=".75"
                />
              )}
              <T x={58} y={y + 53} color={ink} anchor="start" size={13}>
                尾流 {i(o.itail)}
              </T>
              {extra > 0 && (
                <T x={562} y={y + 53} color={gold} anchor="end" size={13}>
                  {o.two ? "第二级 " : "两路上支 "}
                  {i(extra)}
                </T>
              )}
            </Group>
            <T
              x={58}
              y={y + 90}
              color={normal ? dim : red}
              anchor="start"
              size={13}
            >
              {normal
                ? "输入 W/L " +
                  num(o.folded ? d.wlP : d.wlN) +
                  "　·　尾管 " +
                  num(d.wlTail) +
                  "　·　A₀ " +
                  num(o.a0) +
                  " V/V"
                : o.reason || "预算不一致"}
            </T>
            <Readout
              x={640}
              y={y + 5}
              label="静态误差"
              value={normal ? pct(z.dcError) : "—"}
              color={normal && z.dcError <= p.errDC ? ink : gold}
              id="beta"
            />
            <Readout
              x={640}
              y={y + 65}
              label="估算 GBW"
              value={normal ? f(o.gbw) : "—"}
              color={normal ? ink : red}
              id="CL"
            />
          </g>
        );
      })}
    </>
  );
}

export const compareLesson = sharedLesson({
  id: "op-compare",
  title: "同功耗选型",
  group: "从工作点设计",
  question: "固定电源、功耗和负载，尺寸怎样分配？",
  initial: { ...sizingDefaults, mode: 0, topo: 0 },
  solve(input): Model {
    const p: Params = { ...sizingDefaults, ...input };
    // A bridge capacitor has no single-ended counterpart. Use identical
    // per-pin loads in both candidates and announce this in the UI.
    const values = { ...p, crossLoad: 0, opAuxBudget: 0 };
    const a = budgetCase(values, p.opFirst),
      b = budgetCase(values, p.opSecond);
    const runs = [a, b],
      col = [mint, blue];
    const labels = runs.map(
      (z, j) => names[j] + " " + topologyNames[z.design.topo],
    );
    const x = grid(1, 1e13, 303);
    const both = runs.every((q) => q.o.valid && q.validPower);
    const hasSecond = runs.some((z) => z.o.two),
      hasFold = runs.some((z) => z.o.folded);
    const time = Array.from(new Set(runs.flatMap((z) => z.linear.t)))
      .filter(Number.isFinite)
      .sort((a, b) => a - b);
    const rows: [string, (z: Run) => string][] = [
      ["核心功耗", (z) => fmt(z.o.power, "W")],
      ["每端 Cₒᵤₜ", (z) => fmt(z.o.cout, "F")],
      ["输入 W/L", (z) => num(z.o.folded ? z.design.wlP : z.design.wlN)],
      ["总栅面积", (z) => num(z.area * 1e12) + " µm²"],
      ["Gₘ₁", (z) => fmt(z.o.gm1, "S")],
      ["开环 Rₒ", (z) => r(z.o.rout)],
      ["开环 A₀", (z) => num(z.o.a0) + " V/V"],
      ["静态误差", (z) => pct(z.dcError)],
      ["每端 Vpp", (z) => v(z.o.swing)],
      ["差分 Vpp", (z) => (z.o.differential ? v(z.o.swingDiff) : "单端")],
      ["GBW ≈", (z) => f(z.o.gbw)],
      ["交越频率", (z) => f(z.loop.gx)],
      ["相位裕度", (z) => fmt(z.loop.pm, "°")],
      ["每端 SR", (z) => num(z.limits.positive * 1e-6) + " V/µs"],
      [
        "线性建立",
        (z) =>
          z.large
            ? "超出线性范围"
            : z.loop.stable
              ? s(z.linear.settling)
              : z.loop.status,
      ],
      ["输入噪声", (z) => v(z.noise.rms)],
    ];
    const table = (
      <Rows
        heads={["同负载", ...labels]}
        rows={rows.map(([name, value]) => [
          name,
          ...runs.map((z) => (z.o.valid ? value(z) : "无工作点")),
        ])}
      />
    );
    return {
      views: ["电流分配", "A 电路", "B 电路"],
      width: 824,
      height: 404,
      diagram: (ctx) => {
        const z = ctx.view === "A 电路" ? a : b;
        return ctx.view === "电流分配" ? (
          <Allocation ctx={ctx} runs={runs} />
        ) : (
          <StageCircuit ctx={ctx} o={z.o} design={z.design} />
        );
      },
      actions: [
        action("五管与套筒", { opFirst: 0, opSecond: 2 }),
        action("套筒与折叠", { opFirst: 2, opSecond: 3 }),
        action("五管与两级", { opFirst: 0, opSecond: 4 }),
        action("互换", { opFirst: p.opSecond, opSecond: p.opFirst }),
      ],
      controls: [
        choice("opFirst", "方案 A", topologyNames),
        choice("opSecond", "方案 B", topologyNames),
        power(),
        slider("pMax", "核心功耗预算", 1e-5, 0.03, "W", undefined, {
          log: true,
        }),
        loading(),
        ...(hasSecond || hasFold
          ? [slider("opFraction", "输入级电流份额", 0.1, 0.9, "", 0.01)]
          : []),
        slider("opVn", "n 管目标过驱动", 0.08, 0.6, "V", 0.01),
        slider("opVp", "p 管目标过驱动", 0.08, 0.6, "V", 0.01),
        slider("opVtail", "尾管过驱动", 0.08, 0.6, "V", 0.01),
        toggle("parasitics", "计入尺寸寄生", { focus: "CL" }),
        inputCM(true),
        outputCM({ ...p, useCM: 0 }, true),
        feedback(true),
        ...(hasSecond ? [cc(true), rz(true)] : []),
      ],
      metrics: [
        ["A 开环增益", a.o.valid ? a.o.a0 : null, "V/V", "opFirst"],
        ["B 开环增益", b.o.valid ? b.o.a0 : null, "V/V", "opSecond"],
        ["A 每端 Vpp", a.o.valid ? a.o.swing : null, "V", "opFirst"],
        ["B 每端 Vpp", b.o.valid ? b.o.swing : null, "V", "opSecond"],
      ],
      warning: !both
        ? runs
            .map((q, j) => (q.o.valid ? "" : names[j] + " · " + q.o.reason))
            .filter(Boolean)
            .join(" / ")
        : runs.some((z) => !z.loop.stable)
          ? "有方案的闭环未稳定。其线性建立时间不能用于比较。"
          : p.crossLoad
            ? "为了同时比较单端与双端，两个候选均使用相同的每端对地负载。"
            : undefined,
      plots: [
        {
          title: "开环对比",
          x,
          xUnit: "Hz",
          unit: "dB",
          log: true,
          lines: runs.map((z, j) =>
            trace(
              labels[j],
              x.map((t) => (z.o.valid ? db(abs(at(z.A, t))) : NaN)),
              col[j],
              j ? "opSecond" : "opFirst",
            ),
          ),
          caption:
            "相同 VDD、功耗与每端外接 Cᴸ。打开寄生后，尺寸令两侧的实际 Cₒᵤₜ 发生变化。",
        },
        {
          title: "闭环对比",
          x,
          xUnit: "Hz",
          unit: "dB",
          log: true,
          lines: runs.map((z, j) =>
            trace(
              labels[j],
              x.map((t) =>
                z.loop.stable ? db(abs(at(z.loop.closed, t))) : NaN,
              ),
              col[j],
              j ? "opSecond" : "opFirst",
            ),
          ),
          caption: "相同反馈系数 β，未稳定的闭环不画稳态增益。",
        },
        {
          title: "线性阶跃",
          x: time,
          xUnit: "s",
          unit: "V",
          lines: runs.map((z, j) => ({
            ...trace(
              labels[j],
              z.linear.y.map((q) =>
                z.o.valid && z.loop.stable && !z.large ? q : NaN,
              ),
              col[j],
              j ? "opSecond" : "opFirst",
            ),
            x: z.linear.t,
          })),
          caption:
            "只比较可建立且未超出线性预算的阶跃。相同输入增量 " +
            v(p.stepV) +
            "，建立误差 " +
            pct(p.errDyn) +
            "。",
        },
      ],
      formula: "I总 = P预算 / VDD　　W/L = 2Iᴅ / (μCₒₓ Vₒᵥ²)",
      terms: { P预算: "pMax", I总: "opFraction", VDD: "VDD", Vₒᵥ: "opVn" },
      steps: [
        "两种方案都从理想电流源重新分配核心预算，不计偏置发生器。总电流为 " +
          i(p.pMax / p.vdd) +
          "。单级全部给尾源，折叠余量分给两路上支，两级余量给第二级。",
        "按每支 Iᴅ 和目标 Vₒᵥ 反推 W/L。折叠级给 p 型输入对和 n 型下拉源定尺寸，共栅管沿用同类 W/L，再由实际支流重算其过驱动。",
        "固定工艺和每端外接负载，开启寄生会随器件总宽变化。面积只计主管的 ΣWL，未包含匹配、走线或偏置网络。",
        "由相同的节点方程求开环、闭环与极点。总增益、带宽、功耗和噪声各有单位，按实际目标逐项权衡。",
      ],
      report: () => table,
      links: runs.map((q, j) => ({
        ...send(
          "载入 " + names[j] + " 设计",
          "op-ota",
          { ...q.edits, crossLoad: 0 },
          "使用当前核心功耗与尺寸，改为理想尾电流和每端独立负载。接收前的设计可撤销。",
        ),
        disabled: !q.o.valid,
      })),
      insight:
        "堆叠支路提高电阻但消耗压降。加第二级能分开分配电流，闭环相位也需重新检查。",
    };
  },
});
