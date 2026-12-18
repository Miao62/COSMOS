import {
  type Lesson,
  type Params,
  type Graph,
  type Control,
  type Ctx,
  type Metric,
  type Model,
  action,
  choice,
  slider,
  toggle,
  trace,
  grid,
  mint,
  gold,
  dim,
  blue,
  red,
  violet,
  fmt,
} from "../../studio/types";
import { sharedLesson, topologyNames, devicePreset } from "../../analog/design";
import { operating } from "../../analog/operating";
import { forward } from "../../analog/network";
import { analyzeLoop } from "../../analog/loop";
import { branchPoint, terminalTable } from "../../analog/opamp/stages";
import { StageCircuit, Equivalent, DeviceTable, deviceProbe } from "./Circuit";
import {
  adv,
  withSamples,
  branch,
  biasControl,
  edge,
  mode,
  topo,
  feedback,
  inputCM,
  outputCM,
  power,
  loading,
  second,
  foldCurrent,
  cc,
  rz,
  opStatus,
  send,
  status,
  pct,
  i,
  v,
  r,
  f,
  num,
  none,
  deviceLinks,
} from "./shared";

const sizeControl = (key: string, label: string, focus: string) =>
  slider(key, label, 0.05, 2e6, "", undefined, {
    log: true,
    focus,
    advanced: true,
  });
const eq = (key: string, label: string, focus: string, conductance = false) =>
  slider(
    key,
    label,
    conductance ? 1e-8 : 1,
    conductance ? 2 : 1e14,
    conductance ? "S" : "Ω",
    undefined,
    { focus, log: true },
  );
const parasitic = (key: string, label: string, focus: string) =>
  slider(key, label, 1e-15, 1e-9, "F", undefined, {
    focus,
    log: true,
    advanced: true,
  });

function otaControls(p: Params, o: ReturnType<typeof operating>): Control[] {
  return [
    topo(),
    mode(),
    slider("vdiff", "输入差分 vᵢd", -p.vdd, p.vdd, "V", undefined, {
      focus: "M1",
      hint: "在尾流曲线上拖动，可以直接观察两支路分流。",
    }),
    ...(!p.mode
      ? [inputCM(), branch(p), biasControl(p, true)]
      : [eq("gm1", "一级 Gₘ₁", "M1", true)]),
    ...(o.differential ? [outputCM(p)] : []),
    ...(o.folded ? [foldCurrent()] : []),
    ...(!p.mode && o.two ? [second(p)] : []),
    ...(p.mode || !p.linkR ? [eq("r1", "一级 R₁", "r1")] : []),
    ...(p.mode && o.two ? [eq("gm2", "第二级 gₘ₂", "M6", true)] : []),
    ...((p.mode || !p.linkR) && o.two ? [eq("r2", "第二级 R₂", "r2")] : []),
    loading(),
    ...(o.differential
      ? [
          toggle("crossLoad", "Cᴸ 跨两端", { focus: "CL" }),
          toggle("useCM", "用带隙缓冲输出定共模", {
            advanced: true,
            focus: "CM",
          }),
        ]
      : []),
    ...(o.two
      ? [cc(), ...(p.cc ? [rz(true)] : []), parasitic("c1", "E 节点 C₁", "E")]
      : []),
    ...(o.folded || o.telescope ? [parasitic("cx", "内部节点 Cₓ", "cx")] : []),
    ...(!o.differential
      ? [
          toggle("mirrorPole", "加入镜像极点", { focus: "F" }),
          ...(p.mirrorPole ? [parasitic("cmirror", "镜像节点电容", "F")] : []),
        ]
      : []),
    toggle("parasitics", "计入尺寸寄生", { focus: "CL" }),
    ...(!p.mode
      ? [
          toggle("linkR", "本征电阻随电流联动", {
            advanced: true,
            focus: "r1",
          }),
          power(true),
          ...(!o.differential ? [outputCM(p, true)] : []),
          slider("mu", "输入迁移率倍率", 0.2, 2, "", 0.01, {
            ...adv,
            focus: "M1",
            group: "器件与工艺",
          }),
          slider("kn", "μₙ Cₒₓ", 1e-6, 1e-3, "A/V²", 1e-6, {
            ...adv,
            focus: o.folded ? "M3" : "M1",
          }),
          slider("kp", "μₚ Cₒₓ", 1e-6, 1e-3, "A/V²", 1e-6, {
            ...adv,
            focus: o.folded ? "M1" : o.telescope ? "M7" : "M3",
          }),
          sizeControl(
            "wlN",
            o.folded ? "n 管 W/L" : "输入 n 管 W/L",
            o.folded ? "M3" : "M1",
          ),
          sizeControl(
            "wlP",
            o.folded ? "输入 p 管 W/L" : "上支 p 管 W/L",
            o.folded ? "M1" : o.telescope ? "M7" : "M3",
          ),
          sizeControl("wlTail", "尾管 W/L", "tail"),
          ...(o.two
            ? [
                sizeControl("wlDrive", "驱动管 W/L", "M6"),
                sizeControl("wlSink", "下拉管 W/L", "M7"),
                toggle("linkSecond", "第二级跟随尾电流", {
                  ...adv,
                  focus: "M6",
                }),
              ]
            : []),
          slider("lambdaN", "λₙ 参考值", 0.001, 0.5, "V⁻¹", 0.001, {
            ...adv,
            focus: "r1",
          }),
          slider("lambdaP", "λₚ 参考值", 0.001, 0.5, "V⁻¹", 0.001, {
            ...adv,
            focus: "rP",
          }),
          toggle("lambdaScale", "λ 随 1/L", { ...adv, focus: "r1" }),
          slider("ln", "Lₙ", 0.1e-6, 5e-6, "m", 0.05e-6, {
            ...adv,
            focus: "M1",
          }),
          slider("lp", "Lₚ", 0.1e-6, 5e-6, "m", 0.05e-6, {
            ...adv,
            focus: "rP",
          }),
          slider("vth", "Vₜₙ", 0.1, 1.5, "V", 0.01, { ...adv, focus: "inCM" }),
          slider("vthp", "|Vₜₚ|", 0.1, 1.5, "V", 0.01, {
            ...adv,
            focus: "inCM",
          }),
          ...(o.folded || o.telescope
            ? [
                slider("eta", "gₘᵦ / gₘ", 0, 0.5, "", 0.01, {
                  ...adv,
                  focus: "M3",
                }),
              ]
            : []),
          slider("ibExtra", "附加偏置电流", 0, 0.01, "A", 1e-6, {
            ...adv,
            focus: "tail",
          }),
        ]
      : [
          branch(p, true),
          ...(o.two ? [second(p, true)] : []),
          power(true),
          inputCM(true),
        ]),
    feedback(true),
  ];
}

function model(p: Params): Model {
  const o = operating(p),
    b = branchPoint(p, o);
  const loop = analyzeLoop(forward(p, o), p.beta, {
    lo: 1,
    hi: 1e13,
    count: 303,
  });
  const { valid, two, differential, telescope, folded } = o;
  const table = terminalTable(p, o, b);
  const branchIssue = table.devices.find(
    (d) => d.region === "线性" || d.region === "反偏",
  );
  const extent = Math.min(
    p.vdd,
    Math.max(0.01, Math.abs(p.vdiff), 1.8 * (p.mode ? o.itail / o.gm1 : o.vov)),
  );
  const lim = Number.isFinite(extent) ? extent : 0.3;
  const x = Array.from(new Set([...grid(-lim, lim, 261), p.vdiff, 0])).sort(
    (a, b) => a - b,
  );
  const points = x.map((a) => branchPoint(p, o, a));
  const curves: Graph[] = [];
  if (valid) {
    curves.push({
      title: "尾电流分配",
      x,
      xUnit: "V",
      key: "vdiff",
      unit: "A",
      cursor: p.vdiff,
      lines: [
        trace(
          "M1",
          points.map((q) => q.iL),
          blue,
          "M1",
        ),
        trace(
          "M2",
          points.map((q) => q.iR),
          gold,
          "M2",
        ),
        trace(
          "差额",
          points.map((q) => q.signal),
          mint,
          differential ? "R" : "M4",
        ),
      ],
      caption: p.mode
        ? "以整级 Gₘ₁ 限流近似分配。等效模式不由尺寸推导跨导。"
        : folded
          ? "p 管输入转折到 n 管共栅支路，输出差额还受每侧上支电流限制。"
          : "拖动 vᵢd。两只输入管电流之和保持 Iₛₛ，过大时一侧截止。",
    });
    curves.push({
      title: "输出范围",
      x,
      xUnit: "V",
      key: "vdiff",
      unit: "V",
      cursor: p.vdiff,
      lines: [
        trace(
          differential ? "R＋" : "输出 A",
          points.map((q) => q.high),
          mint,
          differential ? "R" : "A",
        ),
        ...(differential
          ? [
              trace(
                "L−",
                points.map((q) => q.low),
                blue,
                "L",
              ),
              trace(
                "平均",
                points.map((q) => q.cm),
                gold,
                "CM",
              ),
            ]
          : []),
        ...(two
          ? [
              trace(
                "节点 E",
                points.map((q) => q.vE),
                gold,
                "E",
              ),
            ]
          : []),
      ],
      markers: [
        { y: o.vmax, label: "上界", color: dim },
        { y: o.vmin, label: "下界", color: dim },
      ],
      caption:
        "饱和电流与线性端口电阻的准静态估算。越过压降限制时截在可用边界，未解线性区电流。",
    });
    // Poles of the coupled E/A system move with Cc and Rz. Mark their
    // magnitudes directly rather than assigning each to an uncoupled RC.
    const poles = two
      ? loop.openPoles
          .filter((z) => z.im >= 0)
          .map((z) => Math.hypot(z.re, z.im) / (2 * Math.PI))
          .sort((a, b) => a - b)
      : [];
    if (two && p.mirrorPole) {
      const mirrorIndex = poles.findIndex(
        (v) => Math.abs(v / o.fMirror - 1) < 1e-5,
      );
      if (mirrorIndex >= 0) poles.splice(mirrorIndex, 1);
    }
    const m = two
      ? poles.map((x, j) => ({
          x,
          label: "p" + (j + 1),
          focus: ["E", "A", "Rz"][j] ?? "A",
          color: [mint, gold, violet][j] ?? blue,
        }))
      : [
          {
            x: o.fp,
            label: "输出极点",
            focus: differential ? "R" : "A",
            color: mint,
          },
        ];
    if (telescope || folded)
      m.push({ x: o.fX, label: "X", focus: "cx", color: gold });
    if (!differential && p.mirrorPole)
      m.push({ x: o.fMirror, label: "F", focus: "F", color: blue });
    curves.push({
      title: "开环增益",
      x: loop.f,
      unit: "dB",
      xUnit: "Hz",
      log: true,
      cursor: loop.unity || o.fp,
      markers: m,
      lines: [
        trace("|A|", loop.open.mag, mint, "r1"),
        trace("|βA|", loop.loop.mag, blue, "beta"),
      ],
      caption: two
        ? "p₁、p₂ 等按耦合开环极点的 |p| / 2π 排序。E、A 索引前两个极点，补偿支路会同时移动它们。"
        : "标记为节点估算极点。单位增益频率由完整开环幅频响应数值求出。",
    });
    if (!two) {
      const tau = o.rout * o.cout,
        limit = Math.min(
          Math.abs(((o.vmax - o.ocm) * o.cout) / b.icap),
          Math.abs(((o.vmin - o.ocm) * o.cout) / b.icap),
        );
      const span =
        Number.isFinite(limit) && limit > 0
          ? Math.min(6 * tau, 3 * limit)
          : 6 * tau;
      const t = grid(0, span, 241),
        row = t.map(b.currentHeld);
      curves.push({
        title: "负载充放电",
        x: t,
        unit: "V",
        xUnit: "s",
        play: true,
        cursor: span / 3,
        events: [0, span / 3, span],
        lines: [
          trace(
            differential ? "R＋" : "输出 A",
            row.map((q) => q.a),
            mint,
            "CL",
          ),
          ...(differential
            ? [
                trace(
                  "L−",
                  row.map((q) => q.b),
                  blue,
                  "L",
                ),
              ]
            : []),
        ],
        caption:
          "从静态点施加当前 vᵢd。只看输出 Rₒ ∥ Cₒᵤₜ 的充放电，忽略内部节点瞬态。",
      });
    }
  }
  const cm = withSamples(grid(0, p.vdd, 201), o.icmrLo, o.icmrHi, p.vcm);
  const ranges = cm.map((vcm) => operating({ ...p, vcm }));
  curves.push({
    title: "共模余量",
    x: cm,
    xUnit: "V",
    unit: "V",
    key: "vcm",
    cursor: p.vcm,
    lines: [
      trace(
        "输出下界",
        ranges.map((q) => q.vmin),
        blue,
        "inCM",
      ),
      trace(
        "输出上界",
        ranges.map((q) => q.vmax),
        gold,
        "VDD",
      ),
      trace(
        "静态点",
        cm.map(() => o.ocm),
        mint,
        "CM",
      ),
    ],
    bands: [
      { from: o.icmrLo, to: o.icmrHi, label: "输入可用", color: mint },
    ].filter((q) => q.to > q.from),
    caption:
      "横轴为输入共模。带状区来自输入对和尾管的压降，输出还需夹在两条边界之间。",
  });
  const read = (ctx: Ctx) => {
    if (ctx.plot !== "负载充放电") return b;
    const z = b.currentHeld(ctx.x);
    return {
      ...b,
      icap: z.ic,
      high: z.a,
      low: z.b,
      cm: differential ? (z.a + z.b) / 2 : o.ocm,
      out: z.a - z.b,
    };
  };
  const stageLink = two
    ? send("10 补偿支路", "st-miller")
    : send("10 闭环响应", "st-loop");
  const equivalent = !!p.mode;
  const formula = two
    ? "A₀ ≈ Gₘ₁ R₁ gₘ₂ R₂　　E → A"
    : (telescope || folded) && !equivalent && p.linkR
      ? "A₀ ≈ Gₘ₁ (Rₙ ∥ Rₚ)　　fₓ ≈ gₘc / (2π Cₓ)"
      : "A₀ ≈ Gₘ₁ Rₒ　　GBW ≈ Gₘ₁ / (2π Cₒᵤₜ)";
  const trouble = !valid
    ? o.reason
    : b.foldedStarved
      ? "折叠共栅支路要求反向电流，已超过单向转向范围。"
      : b.clipped
        ? "所需输出已越过饱和余量。图上只显示限幅估计，交流指标仍取平衡小信号。"
        : !equivalent && branchIssue
          ? branchIssue.id + " 离开饱和区，当前分流是外推值。交流指标取平衡点。"
          : opStatus(p, o);
  return {
    model: equivalent ? "独立等效" : "长沟道 · 平衡点",
    views: [
      "晶体管",
      "节点电压",
      "交流等效",
      ...(folded || telescope ? ["半电路"] : []),
    ],
    width: 824,
    height: 404,
    actions: [
      action("平衡输入", { vdiff: 0 }),
      {
        ...action("左右分流", {
          vdiff: Math.min(0.1, Math.max(0.001, o.vov * 0.45)),
        }),
        plot: "尾电流分配",
      },
      ...(two
        ? [
            {
              ...action(p.cc ? "断开补偿" : "接入补偿", {
                cc: p.cc ? 0 : 1e-12,
              }),
              plot: "开环增益",
            },
          ]
        : p.topo === 0 || p.topo === 1
          ? [
              {
                ...action("Rₒ ×2", { mode: 1, gm1: o.gm1, r1: 2 * o.r1 }),
                plot: "开环增益",
                disabled: !valid || o.r1 > 5e13,
                title: "转入等效实验，固定 Gₘ 与 Cₒᵤₜ，只将 Rₒ 翻倍。",
              },
            ]
          : []),
      { ...action("两级基准", { ...devicePreset }), plot: "开环增益" },
    ],
    controls: otaControls(p, o),
    metrics: [
      ["开环 A₀", none(valid, o.a0), "V/V", "r1"],
      ["Gₘ₁", none(valid, o.gm1), "S", "M1"],
      ["主极点 GBW ≈", none(valid, o.gbw), "Hz", "CL"],
      ["静态功耗", none(valid, o.power), "W", "tail"],
      ["开环 Rₒ", none(valid, o.rout), "Ω", two ? "r2" : "r1"],
      [
        "闭环端口 R",
        none(valid && loop.stable, o.rout / (1 + p.beta * o.a0)),
        "Ω",
        "beta",
      ],
      ["主极点 fₚ ≈", none(valid, o.fp), "Hz", two ? "E" : "A"],
      ["开环 0 dB", none(valid, loop.unity), "Hz", "A"],
      [
        differential ? "差分 Vpp" : "单端 Vpp",
        none(valid, differential ? o.swingDiff : o.swing),
        "V",
        "CM",
      ],
      ["最小余量", p.mode ? null : o.margin, "V", "inCM", status(valid)],
    ],
    plots: curves,
    warning: trouble,
    diagram: (ctx) =>
      ctx.view === "交流等效" || ctx.view === "半电路" ? (
        <Equivalent ctx={ctx} o={o} />
      ) : (
        <StageCircuit ctx={ctx} o={o} point={read(ctx)} allowStage />
      ),
    probe: (ctx) =>
      ctx.plot === "负载充放电" && !ctx.focus
        ? [
            ["充电电流", b.currentHeld(ctx.x).ic, "A", "CL"],
            ["当前输出", read(ctx).high, "V", "A"],
            ["每端负载", o.cout, "F", "CL"],
          ]
        : ctx.view === "交流等效" || ctx.view === "半电路"
          ? [
              ["R₁", none(valid, o.r1), "Ω", "r1"],
              [two ? "R₂" : "Rₒ", none(valid, o.rout), "Ω", two ? "r2" : "r1"],
              ["Cₒᵤₜ", none(valid, o.cout), "F", "CL"],
              [
                two ? "C₁" : "fₚ",
                none(valid, two ? o.c1 : o.fp),
                two ? "F" : "Hz",
                two ? "E" : "A",
              ],
            ]
          : deviceProbe(ctx, o, read(ctx)),
    extras: (ctx) => (
      <>
        <div className="st-inline">
          {["M1", two ? "E" : differential ? "R" : "A", "P"].map((id) => (
            <button type="button" key={id} onClick={() => ctx.select(id)}>
              {id}
            </button>
          ))}
          <button
            type="button"
            onClick={() => ctx.set({ vcm: (o.icmrHi + o.icmrLo) / 2 })}
            disabled={o.icmrHi < o.icmrLo}
          >
            输入居中
          </button>
        </div>
        <p className="st-note">
          {valid
            ? (p.mode ? "等效实验 · " : topologyNames[p.topo] + " · ") +
              (ctx.view === "节点电压" && !p.mode
                ? "管旁为饱和所需压降。"
                : "") +
              "每端 " +
              fmt(o.cout, "F", 3) +
              "，fₚ ≈ " +
              f(o.fp) +
              "。" +
              (two
                ? "E、A 两节点共同决定闭环。"
                : differential
                  ? "静态点按给定共模维持，漂移见 CMFB。"
                  : "点 E 可接入第二级。")
            : "优先检查偏置、输入共模和输出余量。"}
        </p>
      </>
    ),
    formula,
    terms: {
      "Gₘ₁": "M1",
      "A₀": "r1",
      "R₁": "E",
      "gₘ₂": "M6",
      "R₂": "r2",
      Rₒ: "r1",
      Rₙ: "M3",
      Rₚ: folded ? "M7" : "M5",
      Cₒᵤₜ: "CL",
      GBW: "CL",
      Cₓ: "cx",
      fₓ: "cx",
      E: "E",
      A: "A",
    },
    steps: [
      (equivalent
        ? "直接指定 Gₘ 和端口电阻，器件表与工作区推导暂停。"
        : "平衡时 M1、M2 各分得 " +
          i(o.id) +
          "。Vₒᵥ = √[2I/(μCₒₓ W/L)] = " +
          v(o.vov) +
          "，gₘ = 2I/Vₒᵥ。") +
        (two
          ? "左端接负输入，第二级再反相。"
          : folded
            ? "输入对为 p 管，经 n 型共栅转向。"
            : "左端接正输入。"),
      p.topo === 0 || two
        ? "M3 检测左支，M4 以单位比例复制。输出净电流为两支之差。开启镜像极点后，直接与镜像两条等权电流路径相加。"
        : folded
          ? "X 先并入输入管与额外恒流源的本征电阻，得 " +
            r(o.rFold) +
            "。每侧下拉电流是 " +
            i(o.id) +
            " 加 " +
            i(o.ifold) +
            "。先看内部极点，再看负载限制。"
          : telescope
            ? "上下支路分别用 rₒ₁+rₒ₂+(gₘ₂+gₘᵦ₂)rₒ₁rₒ₂。为各共栅管保留过驱动。输入范围扫描令栅偏置跟随，图中跟随器交集按当前 B₁ 固定。"
            : "两侧负载均为电流源，差模使两端反向变化。有限失配会使平均电压漂移，需另设共模环路。",
      valid
        ? "Rₒ = " +
          r(o.rout) +
          "，电压串联负反馈后低频端口约 Rₒ/(1+βA₀)。" +
          (two
            ? "一级增益 " +
              num(o.gm1 * o.r1) +
              "，二级 " +
              num(o.gm2 * o.r2) +
              "。"
            : "Cₒᵤₜ 含外部与已启用的寄生，跨端电容在差模半电路中加倍。")
        : "工作点不成立，增益、带宽及闭环结论暂停。",
      "电源电流按 " +
        (two ? "Iₛₛ + I₂" : folded ? "Iₛₛ + 2 I上支" : "Iₛₛ") +
        " 计算核心，再计入偏置和参考。串联管的电流只计一次。节点表的 I 为强反型饱和分流估计，输出按端口电阻与压降限幅。",
      "供电和输出静态点是给定偏置条件，未求完整直流伺服。器件工作点与交流增益针对平衡输入。下表可点管号反查电路。",
    ],
    details: (ctx) => <DeviceTable ctx={ctx} o={o} b={read(ctx)} />,
    links: [
      stageLink,
      send("12 偏置来源", "ref-bias"),
      send("按功耗配尺寸", "op-compare"),
      ...(differential ? [send("共模反馈", "op-cmfb")] : []),
      ...(telescope || folded ? [send("增益增强", "op-boost")] : []),
      ...deviceLinks(p, o),
    ],
    insight: two
      ? "两级低频增益可以相乘，内部极点和补偿零点却会改变相位裕度。"
      : "固定跨导与负载时，提高输出电阻会提高增益、降低主极点，增益带宽积近似不变。",
  };
}
export const otaLesson = sharedLesson({
  id: "op-ota",
  title: "五种运放",
  group: "从工作点设计",
  question: "拖动输入分流，点高阻节点 E 接第二级。",
  initial: { topo: 0, mode: 0 },
  presets: [
    { topo: 0, mode: 0 },
    { topo: 4, mode: 0 },
  ],
  solve: model,
});
