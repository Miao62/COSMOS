import { T, Dot, Wire, Group, Mos, Gnd, Supply } from "../../studio/svg";
import {
  blue,
  mint,
  gold,
  red,
  dim,
  violet,
  fmt,
  choice,
  action,
  slider,
  toggle,
  trace,
  type Ctx,
  type Lesson,
  type Model,
  type Params,
  type Graph,
  type Control,
} from "../../studio/types";
import {
  sram,
  sramDefaults as defaults,
  clamped,
  butterfly,
  sweepArea,
  pulseLimit,
  widths,
  type Sram,
} from "../../digital/memory/sram";
import { linear } from "../../digital/memory/numeric";
import { mos } from "../../digital/mos";
import { adv, SRAMCell, send, volts } from "./symbols";
type Butterfly = ReturnType<typeof butterfly>;
// oneStudy can require 6.25 ns of sharing and 25.2 ns of restoration.
// Keep this pulse range when switching the same cell between DRAM and SRAM.
export const maxCellPulse = 32e-9;
// Hide numerical roundoff only in plotted labels. KCL and latch tests use the unmodified state.
const voltage = (x: number) => (Math.abs(x) < 1e-10 ? 0 : x);
const current = (x: number) => (Math.abs(x) < 1e-16 ? 0 : x);
export function cellPlots(r: ReturnType<typeof sram>, p: Sram): Graph[] {
  const x = r.rows.map((z) => z.t);
  const g = {
    x,
    xUnit: "s",
    unit: "V",
    events: [r.startWL, r.close],
    cursor: r.startWL + p.pulse * 0.6,
    play: true,
    bands: p.mode === 2 ? [] : [{ from: r.startWL, to: r.close, color: blue }],
  };
  return [
    {
      ...g,
      title: "四节点",
      lines: [
        trace(
          "Q",
          r.rows.map((z) => voltage(z.q)),
          mint,
        ),
        trace(
          "QB",
          r.rows.map((z) => voltage(z.qb)),
          gold,
        ),
        trace(
          "BL",
          r.rows.map((z) => voltage(z.bl)),
          blue,
        ),
        trace(
          "BLB",
          r.rows.map((z) => voltage(z.blb)),
          violet,
        ),
      ],
      markers: [
        { x: r.startWL, label: p.mode === 2 ? "扰动" : "WL ↑" },
        { x: r.close, label: p.mode === 2 ? "保持" : "WL ↓" },
      ],
    },
    {
      ...g,
      title: "读扰动",
      lines: [
        trace(
          "低节点",
          r.rows.map((z) => (p.bit ? z.qb : z.q)),
          mint,
          p.bit ? "QB" : "Q",
        ),
        trace(
          "|ΔBL|",
          r.rows.map((z) => Math.abs(z.diff)),
          blue,
          "BL",
        ),
      ],
      markers:
        p.mode === 0
          ? [{ y: p.threshold, label: "感放门限", key: "threshold" }]
          : [],
    },
    {
      ...g,
      title: "支路电流",
      unit: "A",
      lines: [
        trace(
          "P1",
          r.rows.map((z) => current(z.p1)),
          gold,
        ),
        trace(
          "N1",
          r.rows.map((z) => current(z.n1)),
          mint,
        ),
        trace(
          "A1",
          r.rows.map((z) => current(z.a1)),
          blue,
        ),
        trace(
          "A2",
          r.rows.map((z) => current(z.a2)),
          violet,
        ),
        trace(
          "供电",
          r.rows.map((z) => current(z.idD)),
          red,
          "VDD",
        ),
      ],
    },
  ];
}
export const strengths: Control[] = [
  slider("bn", "下拉 βPD", 20e-6, 800e-6, "A/V²", 5e-6, {
    focus: "N1",
    group: "等效器件",
  }),
  slider("ax", "访问 βAX", 10e-6, 500e-6, "A/V²", 5e-6, { focus: "A1" }),
  slider("bp", "上拉 βPU", 10e-6, 500e-6, "A/V²", 5e-6, { focus: "P1" }),
];
function butterflyFigure(p: Sram, h: Butterfly, r: Butterfly, read: boolean) {
  const data = read ? r : h;
  const d = data.curve
    .map((z, i) => (i ? "L" : "M") + z.x + "," + z.y)
    .join("");
  const scale = 240 / p.vdd;
  return (
    <>
      <g transform={"translate(239 270) scale(" + scale + " " + -scale + ")"}>
        {[0, 0.25, 0.5, 0.75, 1].map((f) => (
          <path
            key={f}
            d={
              "M0 " + f * p.vdd + "H" + p.vdd + "M" + f * p.vdd + " 0V" + p.vdd
            }
            stroke="#2e4255"
            strokeWidth={1 / scale}
            fill="none"
          />
        ))}
        <path
          d={"M0 0L" + p.vdd + " " + p.vdd}
          stroke={dim}
          strokeDasharray={4 / scale}
          strokeWidth={1 / scale}
        />
        <Group id="Q">
          <path d={d} stroke={mint} fill="none" strokeWidth={2 / scale} />
        </Group>
        <Group id="QB">
          <path
            d={d}
            transform="matrix(0 1 1 0 0 0)"
            stroke={gold}
            fill="none"
            strokeWidth={2 / scale}
          />
        </Group>
        {data.boxes.map((sq, i) => (
          <rect
            key={i}
            x={sq.x}
            y={sq.y}
            width={sq.side}
            height={sq.side}
            fill={blue}
            fillOpacity={0.13}
            stroke={blue}
            strokeWidth={1.4 / scale}
          />
        ))}
      </g>
      <T x={238} y={284}>
        0
      </T>
      <T x={482} y={284}>
        {volts(p.vdd)}
      </T>
      <T x={228} y={30} anchor="end">
        {volts(p.vdd)}
      </T>
      <T x={358} y={284} color={mint}>
        Q / V
      </T>
      <T x={207} y={151} color={gold}>
        QB
      </T>
      <T x={98} y={73} color={read ? blue : mint}>
        {read ? "读取蝴蝶图" : "保持蝴蝶图"}
      </T>
      <T x={98} y={112} color={dim}>
        最小内接边长
      </T>
      <T x={98} y={148} size={22} bold color={blue}>
        {fmt(data.snm, "V")}
      </T>
      <T x={98} y={204} color={dim}>
        网格细化差
      </T>
      <T x={98} y={230}>
        {data.error < 1e-5 ? "＜ 10 µV" : fmt(data.error, "V", 3)}
      </T>
      <Wire d="M521 85H547" color={mint} />
      <T x={557} y={85} anchor="start" color={mint}>
        QB = f(Q)
      </T>
      <Wire d="M521 119H547" color={gold} />
      <T x={557} y={119} anchor="start" color={gold}>
        Q = f(QB)
      </T>
      <T x={521} y={176} anchor="start" color={dim}>
        保持 {fmt(h.snm, "V")}
      </T>
      <T x={521} y={205} anchor="start" color={dim}>
        读取 {fmt(r.snm, "V")}
      </T>
      <T x={521} y={234} anchor="start" color={blue}>
        λ = {p.lambda} V⁻¹
      </T>
    </>
  );
}
function clampFigure(p: Sram, read: boolean, operating: number) {
  const left = read ? "读 · 固定 QB = VDD" : "写 0 · 固定 QB = 0";
  const pu = mos(p.vdd, p.vdd - operating, p.bp, p.vtp, { lambda: p.lambda }).i;
  const pd = mos(p.vdd, operating, p.bn, p.vt, { lambda: p.lambda }).i;
  const ax = read
    ? mos(p.vdd - operating, p.vdd - operating, p.ax, p.vt, {
        lambda: p.lambda,
      }).i
    : mos(p.vdd, operating, p.ax, p.vt, { lambda: p.lambda }).i;
  return (
    <>
      <T x={38} y={43} anchor="start" bold color={mint}>
        {left}
      </T>
      <Supply x={330} y={44} label={read ? "BL = VDD" : "VDD"} />
      <Wire d="M330 44V58M330 122V179M330 243V259" />
      <Mos
        x={330}
        y={90}
        id={read ? "A1" : "P1"}
        p={!read}
        on={read ? p.vdd - operating > p.vt : true}
        name={read ? "A1" : "P1"}
        gate={read ? "WL = VDD" : "QB = 0"}
        current={read ? ax : pu}
      />
      <Mos
        x={330}
        y={211}
        id={read ? "N1" : "A1"}
        on
        name={read ? "N1" : "A1"}
        gate={read ? "QB = VDD" : "WL = VDD"}
        current={read ? pd : ax}
      />
      <Gnd x={330} y={259} />
      <Dot x={330} y={150} color={mint} />
      <Wire d="M330 150H415" id="Q" color={mint} />
      <T x={427} y={150} anchor="start" color={mint} bold id="Q">
        Q · {volts(operating)}
      </T>
      <T x={430} y={90} anchor="start" color={gold}>
        流入 {fmt(read ? ax : pu, "A")}
      </T>
      <T x={430} y={211} anchor="start" color={blue}>
        流出 {fmt(read ? pd : ax, "A")}
      </T>
      <T x={38} y={255} anchor="start" size={13} color={dim}>
        单节点工作点
      </T>
    </>
  );
}
function clampPlot(
  p: Sram,
  write: boolean,
  c: ReturnType<typeof clamped>,
): Graph {
  const x = linear(0, p.vdd, 301);
  const up = x.map((v) =>
    write
      ? mos(p.vdd, p.vdd - v, p.bp, p.vtp, { lambda: p.lambda }).i
      : mos(p.vdd - v, p.vdd - v, p.ax, p.vt, { lambda: p.lambda }).i,
  );
  const down = x.map(
    (v) => mos(p.vdd, v, write ? p.ax : p.bn, p.vt, { lambda: p.lambda }).i,
  );
  const at = write ? c.write.value : c.read;
  return {
    title: write ? "写争用" : "读钳位",
    x,
    unit: "A",
    xUnit: "V",
    lines: [
      trace(write ? "P1" : "A1", up, gold),
      trace(write ? "A1" : "N1", down, blue),
    ],
    markers: [
      { x: at, label: "平衡", color: mint },
      { x: c.vm, label: "VM" },
    ],
    cursor: at,
  };
}
function vtcPlot(p: Sram, b: Butterfly, read: boolean): Graph {
  const x = linear(0, p.vdd, b.curve.length);
  const l = b.curve.map((q) => q.x),
    r = b.curve.map((q) => q.y);
  const squares = b.boxes.flatMap(({ x, y, side: s }) => [
    { x, y },
    { x: x + s, y },
    { x: x + s, y: y + s },
    { x, y: y + s },
    { x, y },
    { x: NaN, y: NaN },
  ]);
  return {
    title: read ? "读 SNM" : "保持 SNM",
    unit: "V",
    xUnit: "V",
    x,
    legend: false,
    plane: {
      axes: ["Q", "QB"],
      readings: [
        [read ? "读 SNM" : "保持 SNM", b.snm, "V"],
        ["翻转点", b.center, "V"],
      ],
    },
    cursor: b.center,
    lines: [
      { ...trace("QB = f(Q)", r, mint), x: l },
      { ...trace("Q = f(QB)", l, gold), x: r },
      {
        ...trace(
          "SNM",
          squares.map((s) => s.y),
          blue,
        ),
        x: squares.map((s) => s.x),
        dash: true,
      },
    ],
    yMin: 0,
    yMax: p.vdd,
    caption: "Q 与 QB 等比例。两瓣内接正方形中，较小的边长就是 SNM。",
  };
}
export function sramExperiment(input: Params): Model {
  const p = input as Sram & Params;
  if (!p.power || !p.valid) {
    return {
      model: "供电与状态",
      formula: p.power
        ? "Q 与 QB 状态未知，需要重新写入"
        : "VDD 断开 → 正反馈消失 → 状态 X",
      metrics: [
        ["状态", "X", "", "VDD", "warn"],
        ["VDD", p.power ? p.vdd : 0, "V", "VDD"],
      ],
      actions: [
        action("写 0", { power: 1, valid: 1, mode: 1, target: 0, bit: 1 }),
        action("写 1", { power: 1, valid: 1, mode: 1, target: 1, bit: 0 }),
      ],
      steps: [
        "掉电后删除有效状态，重新供电不自动恢复旧数据。",
        "断电与上电均用事件表示，寄生放电及上电随机失配未建模。",
      ],
      controls: [toggle("power", "接通电源", { focus: "VDD" })],
      warning: "存储状态已失效，请重新写入。",
      diagram: () => (
        <SRAMCell p={p} off row={sram(defaults).rows[0]} powered={!!p.power} />
      ),
      plots: [
        {
          title: "供电事件",
          x: [0, 1, 2],
          unit: "V",
          lines: [
            {
              ...trace("VDD", [p.vdd, 0, p.power ? p.vdd : 0], gold),
              step: true,
            },
          ],
          caption: "事件序号，掉电后的 Q / QB 未知。",
        },
      ],
    };
  }
  const r = sram(p, 1, p.prior ? [p.seedQ, p.seedB] : undefined),
    c = clamped(p),
    hold = butterfly(p),
    read = butterfly(p, true);
  const write = p.mode === 1,
    keeping = p.mode === 2;
  const vdiff = r.atClose[2] - r.atClose[3];
  const senseHint =
    write || keeping
      ? "位线判读只接收读取时的差分小信号，请先切到读取。"
      : Math.abs(vdiff) > 0.45
        ? "位线判读只接收 |ΔBL| ≤ 450 mV 的读出信号，请缩短字线脉宽。"
        : undefined;
  const pulse = write ? pulseLimit(p) : null;
  const sweep = p.sweep ? sweepArea(p) : [],
    valid = sweep.filter((v) => v.possible);
  const timeline = cellPlots(r, p),
    plots = [
      timeline[0],
      ...(keeping ? [] : write ? [] : [timeline[1]]),
      timeline[2],
      clampPlot(p, false, c),
      clampPlot(p, true, c),
      vtcPlot(p, read, true),
      vtcPlot(p, hold, false),
    ];
  const row = (ctx: Ctx) =>
    timeline.some((g) => g.title === ctx.plot)
      ? (r.rows[ctx.index] ?? r.rows[r.rows.length - 1])
      : r.rows[r.rows.length - 1];
  const square = (ctx: Ctx) => (ctx.view === "保持 SNM" ? hold : read);
  const status =
    r.bit === null
      ? "未决"
      : (r.success ? "锁存 " : write ? "仍为 " : "翻转为 ") + r.bit;
  const controls: Control[] = [
    choice("mode", "操作", ["读取", "写入", "保持"], { focus: "WL" }),
    choice("bit", "初始 Q", ["0", "1"], { focus: "Q" }),
    ...(write ? [choice("target", "写入 Q", ["0", "1"], { focus: "BL" })] : []),
    slider(
      "pulse",
      keeping ? "观察时间" : "字线脉宽",
      2e-12,
      maxCellPulse,
      "s",
      1e-12,
      { focus: "WL", log: true },
    ),
    ...(keeping
      ? [
          slider("upsetQ", "扰动 Q", 0, p.vdd, "V", 0.01, { focus: "Q" }),
          slider("upsetB", "扰动 QB", 0, p.vdd, "V", 0.01, { focus: "QB" }),
        ]
      : []),
    ...strengths,
    slider("vdd", "电源 VDD", 0.95, 3.3, "V", 0.05, { focus: "VDD" }),
    toggle("power", "接通电源", { focus: "VDD" }),

    slider("lambda", "沟道调制 λ", 0, 0.4, "V⁻¹", 0.01, {
      ...adv,
      group: "器件与负载",
    }),
    slider("vt", "Vtn", 0.1, 0.7, "V", 0.01, adv),
    slider("vtp", "|Vtp|", 0.1, 0.7, "V", 0.01, adv),
    slider("cq", "内部电容", 1e-15, 100e-15, "F", 1e-15, {
      ...adv,
      focus: "Q",
    }),
    slider("cbl", "位线电容", 50e-15, 500e-15, "F", 5e-15, {
      ...adv,
      focus: "BL",
    }),
    slider("threshold", "差分门限", 0.01, 0.3, "V", 0.005, {
      ...adv,
      focus: "BL",
    }),
  ];
  return {
    views: ["四节点", "读 SNM", "保持 SNM", "读钳位", "写争用"],
    model: "平方律 · 4 节点 KCL",
    plots,
    controls,
    metrics: [
      ["释放后 Q", status, "", "Q", r.success ? "ok" : "bad"],
      write
        ? [
            "最小写脉宽",
            pulse && Number.isFinite(pulse.pulse) ? pulse.pulse : "范围内无解",
            "s",
            "WL",
          ]
        : keeping
          ? ["保持 SNM", hold.snm, "V", "QB"]
          : ["低节点峰值", r.peak, "V", p.bit ? "QB" : "Q"],
      write
        ? [
            "写争用 Q",
            c.write.unique
              ? c.write.value
              : volts(c.write.lo) + "–" + volts(c.write.hi),
            "V",
            "A1",
          ]
        : keeping
          ? ["恢复后 QB", r.state[1], "V", "QB"]
          : [
              "达差分门限",
              Number.isFinite(r.tRead) ? r.tRead : "未达到",
              "s",
              "BL",
            ],
      ["读取 SNM", read.snm, "V", "Q", read.snm ? "ok" : "bad"],
      ["读钳位 Q", c.read, "V", "N1"],
      ["翻转点 VM", c.vm, "V", "QB"],
      ["βPD / βAX", c.r, "", "N1"],
      ["βAX / βPU", c.rw, "", "A1"],
      ["关断前 ΔBL", vdiff, "V", "BL"],
      ["保持裕量", hold.snm, "V", "QB"],
    ],
    actions: keeping
      ? [
          action("扰动 Q", { upsetQ: 0.25 * p.vdd, upsetB: 0 }),
          action("扰动 QB", { upsetQ: 0, upsetB: 0.25 * p.vdd }),
          action("双侧翻转", { upsetQ: 0.9 * p.vdd, upsetB: 0.9 * p.vdd }),
          action("断电", { power: 0 }),
        ]
      : [
          write
            ? {
                label: "读回",
                set: { mode: 0 },
                plot: "四节点",
                cursor: r.startWL + p.pulse * 0.6,
              }
            : { label: "读 0", set: { mode: 0, bit: 0 }, plot: "四节点" },
          {
            label: "写 0",
            set: { mode: 1, target: 0, bit: 1 },
            plot: "四节点",
          },
          {
            label: "写 1",
            set: { mode: 1, target: 1, bit: 0 },
            plot: "四节点",
          },
          {
            label: "扰动",
            set: { mode: 2, upsetQ: 0.3 * p.vdd, upsetB: 0 },
            plot: "四节点",
          },
        ],
    warning: !r.success
      ? write
        ? "WL 关闭后未锁存目标位，请加宽脉冲或增强访问管。"
        : "原位未保持，检查初值与扰动。"
      : p.sweep && !valid.length
        ? "当前面积与脉宽扫描没有同时满足读写条件的组合。"
        : undefined,
    diagram: (ctx) =>
      ctx.view.includes("SNM") ? (
        butterflyFigure(p, hold, read, square(ctx) === read)
      ) : ctx.view === "读钳位" || ctx.view === "写争用" ? (
        clampFigure(
          p,
          ctx.view === "读钳位",
          ctx.plot === ctx.view
            ? ctx.x
            : ctx.view === "读钳位"
              ? c.read
              : c.write.value,
        )
      ) : (
        <SRAMCell p={p} row={row(ctx)} />
      ),
    probe: (ctx) =>
      ctx.view.includes("SNM")
        ? [
            ["保持 SNM", hold.snm, "V", "Q"],
            ["读 SNM", read.snm, "V", "QB"],
            ["翻转点", c.vm, "V"],
          ]
        : ctx.view === "读钳位" || ctx.view === "写争用"
          ? [
              ["读平衡 Q", c.read, "V", "N1"],
              ["写平衡 Q", c.write.value, "V", "A1"],
              ["VM", c.vm, "V", "QB"],
            ]
          : [
              ["Q", voltage(row(ctx).q), "V", "Q"],
              ["QB", voltage(row(ctx).qb), "V", "QB"],
              ["ΔBL", voltage(row(ctx).diff), "V", "BL"],
              [
                row(ctx).forced && !row(ctx).pre ? "写源 I₁" : "访问 I₁",
                current(row(ctx).forced ? row(ctx).driverA : row(ctx).a1),
                "A",
                "A1",
              ],
            ],
    formula: write
      ? "I_A1(Q) = I_P1(Q)     Q争用 < VM 有利翻转"
      : keeping
        ? "C_Q dQ/dt = I_P1 − I_N1     WL = 0"
        : "C_Q dQ/dt = I_P1 − I_N1 + I_A1     C_BL dBL/dt = −I_A1",
    terms: {
      I_P1: "P1",
      I_N1: "N1",
      I_A1: "A1",
      C_Q: "Q",
      C_BL: "BL",
      VM: "QB",
      WL: "WL",
    },
    steps: [
      (p.prior ? "从上次操作实际留下的 Q / QB 继续。" : "") +
        "先将 BL、BLB 预充至 VDD。读取时两线浮置，写入时施加互补的理想电压约束，访问电流由写驱动提供。",
      "按器件区间逐支路求流，四阶积分在 WL 边沿切段。WL 关闭后再观察 0.8 ns，Q 和 QB 必须分别越过 0.3、0.7 倍电源的相反边界。",
      "固定 BL = QB = VDD，λ = 0 时 Q读 = (VDD − VT)·(1 − √(r/(1+r)))，此时估值 " +
        volts(c.read0) +
        "。固定 QB = 0 求写争用，平衡点 " +
        (c.write.unique ? volts(c.write.value) : "为区间") +
        "，VM 为 " +
        volts(c.vm) +
        "。",
      "读蝴蝶图对两侧 BL 钳位至 VDD。沿 Q − QB 恒定的直线与两条 VTC 求交，再在每瓣内搜索最大正方形。对称器件使左右两瓣互为镜像，取边长较小者。" +
        (p.lambda
          ? "有限 λ 对应单值 VTC。"
          : "λ = 0 的双饱和解用完整竖线表示。"),
      "最小写脉宽从相反初值二分，分辨率 0.1 ps，搜索到 5 ns。面积代理以同 L 的 Σ(W/L) 计，μnCox = 100、μpCox = 50 µA/V²。扫描采用当前脉宽，需读出达到设定门限、SNM > 0、写 0 后保持。",
    ],
    insight:
      "加强访问管能压低写争用点，也会抬高读取时的低节点。固定面积后，可行组合还受读写脉宽限制。",
    extras: (ctx) => (
      <>
        {senseHint && <p className="st-note">{senseHint}</p>}
        <div className="st-inline">
          {(write ? [0.5, 1, 2] : [2, 1, 0.5]).map((ratio) => (
            <button
              key={ratio}
              type="button"
              disabled={
                write
                  ? p.bp * ratio > 500e-6 || p.bp * ratio < 10e-6
                  : p.ax * ratio > 800e-6 || p.ax * ratio < 20e-6
              }
              onClick={() =>
                ctx.set(write ? { ax: p.bp * ratio } : { bn: p.ax * ratio })
              }
            >
              {write ? "rw" : "r"} = {ratio}
            </button>
          ))}
        </div>
        <div className="st-inline" data-param="sweep">
          <button
            type="button"
            role="switch"
            aria-checked={!!p.sweep}
            onClick={() => ctx.set({ sweep: 1 - p.sweep })}
          >
            {p.sweep ? "收起尺寸扫描" : "固定总面积，扫 PD / AX / PU"}
          </button>
        </div>
        {p.sweep !== 0 && (
          <>
            <p className="st-note">
              面积 {fmt(sweep[0].total)} · 可行 {valid.length} / {sweep.length}
              。点尺寸载入。
            </p>
            <table className="st-table" aria-label="固定面积扫描">
              <thead>
                <tr>
                  <th>PD/AX/PU</th>
                  <th>mV</th>
                  <th>读/ns</th>
                  <th>写</th>
                </tr>
              </thead>
              <tbody>
                {sweep.map((q, i) => {
                  const w = widths({ ...p, ...q });
                  return (
                    <tr key={i}>
                      <td>
                        <button
                          type="button"
                          style={{ color: q.possible ? mint : dim }}
                          onClick={() =>
                            ctx.set({ bn: q.bn, ax: q.ax, bp: q.bp, sweep: 0 })
                          }
                        >
                          {[w.pd, w.ax, w.pu]
                            .map((n) => fmt(n, "", 2))
                            .join("/")}
                        </button>
                      </td>
                      <td>{fmt(q.snm * 1000, "", 3)}</td>
                      <td>{fmt(q.tRead * 1e9, "", 2)}</td>
                      <td>{q.write ? "✓" : "×"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </>
        )}
      </>
    ),
    links: [
      send("反相器 VTC", "inverter", {
        vdd: p.vdd,
        vt: p.vt,
        vtp: p.vtp,
        bn: p.bn,
        bp: p.bp,
        lambda: p.lambda,
        topo: 3,
      }),
      {
        ...send(
          "位线判读",
          "mem-sense",
          {
            vdd: p.vdd,
            cl: p.cbl,
            vdiff,
            vcm: (r.atClose[2] + r.atClose[3]) / 2,
          },
          "传递 WL 关断前的读出差模和共模。共模过高时需另设输入级。",
        ),
        disabled: !!senseHint,
        title: senseHint,
      },
      send("一位信息", "one-bit", {
        vdd: p.vdd,
        vt: p.vt,
        vtp: p.vtp,
        bn: p.bn,
        bp: p.bp,
        lambda: p.lambda,
      }),
    ],
  };
}
export const sramLesson: Lesson = {
  id: "sram",
  title: "6T SRAM",
  group: "单元机制",
  question: "增强访问管，写入和读取各会怎样？",
  initial: { ...defaults, power: 1, valid: 1, sweep: 0, prior: 0 },
  presets: [{}, { ax: 200e-6 }],
  adjust(p, e) {
    const out = { ...p, ...e };
    if (
      e.prior === undefined &&
      (e.mode !== undefined ||
        e.bit !== undefined ||
        e.power !== undefined ||
        e.vdd !== undefined)
    )
      out.prior = 0;
    if (
      e.mode === 0 &&
      p.mode !== 0 &&
      p.power &&
      p.valid &&
      e.bit === undefined &&
      e.power !== 0
    ) {
      const last = sram(p as Sram);
      out.bit = last.bit ?? -1;
      out.valid = Number(last.bit !== null);
      out.prior = out.valid;
      out.seedQ = last.state[0];
      out.seedB = last.state[1];
    }
    if (e.power === 0) {
      out.valid = 0;
      out.bit = -1;
    }
    if (
      e.mode === 1 &&
      e.target === undefined &&
      e.bit === undefined &&
      out.valid
    )
      out.target = 1 - p.bit;
    if (e.vdd !== undefined && e.vdd !== p.vdd) {
      out.upsetQ = 0;
      out.upsetB = 0;
    }
    return out;
  },
  solve: sramExperiment,
};
