import { Gnd, Group, Source, Supply, T } from "../../studio/svg";
import {
  action,
  blue,
  choice,
  dim,
  fmt,
  gold,
  mint,
  red,
  slider,
  toggle,
  trace,
  violet,
  type Control,
  type Ctx,
  type Graph,
  type Lesson,
  type Metric,
  type Model,
  type Params,
} from "../../studio/types";
import {
  rcProbe,
  switching,
  switchingDefaults,
  type Run,
  type Switching,
  type WavePoint,
} from "../../digital/front/transient";
import { inverterCircuit } from "../../digital/front/dc";
import { interpolate, ordered } from "../../digital/front/math";
import {
  powerMetrics,
  pareto,
  scaleDesign,
  type EnergyDesign,
} from "../../digital/front/energy";
import {
  Aux,
  DataTable,
  dash,
  eventTime,
  logic,
  nonzero,
  scalar,
  send,
  tone,
  volts,
} from "./shared";
import { InverterDrawing, topologies } from "./circuit";

const initial = {
  ...switchingDefaults,
  wn: 1,
  wp: 2,
  muN: 200e-6,
  muP: 100e-6,
  lambda: 0,
  gamma: 0,
  vbn: 0,
  bpBias: 0,
  gl: 0,
  vtLoad: 0.4,
  r: 10e3,
  parasitic: 0,
  unitCd: 0.5e-15,
  unitCin: 1e-15,
  intrinsic: 1e-15,
  fanout: 1,
  overlay: 1,
  leak: 0,
  leaky: 0,
  alpha: 0.25,
  freq: 1e9,
  sequence: 0,
  pattern: 0b10110101,
  scale: 1,
  scan: 0,
  fixedEnergy: 0,
  limit: 130e-12,
  maxArea: 9,
  minHigh: 1,
  driver: 2e3,
};
function adjust(p: Params, change: Params) {
  const v = { ...p, ...change };
  if (change.mode === 0) v.scan = 0;
  if (change.bn !== undefined && !Object.hasOwn(change, "wn"))
    v.wn = v.bn / v.muN;
  if (change.bp !== undefined && !Object.hasOwn(change, "wp"))
    v.wp = v.bp / (v.topo === 1 ? v.muN : v.muP);
  if (change.wn !== undefined && change.bn === undefined) v.bn = v.muN * v.wn;
  if (change.wp !== undefined && change.bp === undefined)
    v.bp = (v.topo === 1 ? v.muN : v.muP) * v.wp;
  if (change.leaky !== undefined && change.leak === undefined)
    v.leak = v.leaky ? 1e-9 : 0;
  if (change.leak !== undefined) v.leaky = Number(v.leak > 0);
  if (change.sequence !== undefined && v.sequence) v.scan = 0;
  if (change.scan === 1) {
    v.mode = 1;
    v.topo = 3;
    v.gl = 0;
    v.sequence = 0;
    v.parasitic = 0;
    v.fixedEnergy = 0;
  }
  if (change.topo !== undefined && v.topo !== 3) v.scan = 0;
  return v;
}

export function switchingSettings(p: Params, energy = false) {
  const {
    vdd,
    vt,
    vtp,
    vtLoad,
    bn,
    bp,
    lambda,
    gamma,
    vbn,
    bpBias,
    gl,
    topo,
    r,
    mode,
    cl,
    rn,
    rp,
    slew,
    width,
    leak,
  } = p;
  const q: Switching = {
    vdd,
    vt,
    vtp,
    vtLoad,
    bn,
    bp,
    lambda,
    gamma,
    vbn,
    bpBias,
    gl,
    topo,
    r,
    mode,
    cl,
    rn,
    rp,
    slew,
    width,
    leak,
  };
  const base: EnergyDesign = {
    ...q,
    wn: p.wn,
    wp: p.wp,
    scale: p.scale,
    cinUnit: p.unitCin,
    cdUnit: energy && p.fixedEnergy ? 0 : p.unitCd,
  };
  const widths = p.wn + (topo === 0 ? 0 : p.wp);
  const cin = (topo === 3 ? widths : p.wn) * p.unitCin;
  const diff = widths * p.unitCd,
    driven = p.fanout * cin;
  if (energy && mode === 1 && topo === 3)
    return { q: scaleDesign(base), cin, diff, driven, base };
  if (mode === 1 && p.parasitic) q.cl += p.intrinsic + diff + driven;
  return { q, cin, diff, driven, base };
}
const pulseBits = (p: Params) =>
  p.sequence
    ? Array.from({ length: 8 }, (_, i) => (p.pattern >> (7 - i)) & 1)
    : [1, 0, 1];
function commonControls(p: Params, energy: boolean): Control[] {
  return [
    choice("mode", "模型", ["等效 RC", "MOS 积分"], { group: "开关" }),
    slider("vdd", "供电 VDD", 0.8, 3.3, "V", 0.025, { focus: "VDD" }),
    slider(
      "cl",
      p.mode && (p.parasitic || (energy && !p.fixedEnergy && p.topo === 3))
        ? "外载 Cext"
        : "负载 CL",
      Math.min(1e-15, p.cl),
      Math.max(200e-15, p.cl),
      "F",
      0.25e-15,
      { focus: "C", log: true },
    ),
    ...(!p.mode
      ? [
          slider("rn", "下拉 Rn", Math.min(200, p.rn), 20000, "Ω", 25, {
            focus: "down",
            log: true,
          }),
          slider("rp", "上拉 Rp", 200, 20000, "Ω", 25, {
            focus: "up",
            log: true,
          }),
        ]
      : []),
    slider(
      "width",
      p.sequence ? "每位保持" : "脉冲平顶宽度",
      1e-11,
      1e-8,
      "s",
      1e-12,
      { log: true, focus: "Vin", group: "输入" },
    ),
    slider("slew", "边沿时长", 0, 500e-12, "s", 1e-12, { focus: "Vin" }),
    ...(p.mode
      ? [
          ...(!energy
            ? [
                toggle("overlay", "叠加等效 RC", { focus: "C" }),
                toggle("parasitic", "加入寄生和扇出", {
                  group: "负载",
                  focus: "C",
                }),
                ...(p.parasitic
                  ? [
                      slider("intrinsic", "本征电容", 0, 10e-15, "F", 0.1e-15, {
                        focus: "C",
                      }),
                      slider("fanout", "后级扇出", 0, 32, "个", 1, {
                        focus: "C",
                      }),
                    ]
                  : []),
              ]
            : []),
          ...((!energy && p.parasitic) ||
          (energy && p.topo === 3 && !p.fixedEnergy)
            ? [
                slider(
                  "unitCd",
                  "每单位扩散电容",
                  0.1e-15,
                  3e-15,
                  "F",
                  0.1e-15,
                  { focus: "C", advanced: true, group: "寄生" },
                ),
              ]
            : []),
          ...((!energy && p.parasitic && p.fanout > 0) || (energy && p.scan)
            ? [
                slider(
                  "unitCin",
                  "每单位栅电容",
                  0.1e-15,
                  3e-15,
                  "F",
                  0.1e-15,
                  { focus: "Vin", advanced: true },
                ),
              ]
            : []),
          ...(energy && p.topo === 3
            ? [
                slider("scale", "尺寸倍率", 0.25, 6, "倍", 0.05, {
                  focus: "up",
                  group: "器件",
                }),
              ]
            : []),
          slider(
            "wn",
            "Wn/L",
            Math.min(0.05, p.wn),
            Math.max(64, p.wn),
            "",
            0.05,
            { focus: "down", group: "器件", log: true, advanced: energy },
          ),
          ...(p.topo !== 0
            ? [
                slider(
                  "wp",
                  p.topo === 1 ? "WL/L" : "Wp/L",
                  Math.min(0.05, p.wp),
                  Math.max(64, p.wp),
                  "",
                  0.05,
                  { focus: "up", log: true, advanced: energy },
                ),
              ]
            : [
                slider("r", "电阻上拉 R", 1e3, 100e3, "Ω", 100, {
                  focus: "up",
                  log: true,
                }),
              ]),
          slider("vt", "VTn", 0.1, 0.8, "V", 0.005, {
            focus: "down",
            advanced: true,
            group: "器件模型",
          }),
          ...(p.topo >= 2
            ? [
                slider("vtp", "|VTp|", 0.1, 0.8, "V", 0.005, {
                  focus: "up",
                  advanced: true,
                }),
              ]
            : []),
          slider("lambda", "λ", 0, 0.3, "V⁻¹", 0.01, {
            advanced: true,
            focus: "up",
          }),
          ...(!energy && p.overlay
            ? [
                slider("rn", "对照 Rn", 200, 20000, "Ω", 25, {
                  log: true,
                  advanced: true,
                  group: "RC 对照",
                }),
                slider("rp", "对照 Rp", 200, 20000, "Ω", 25, {
                  log: true,
                  advanced: true,
                }),
              ]
            : []),
        ]
      : []),
  ];
}

function eventPoints(run: Run) {
  return ordered(
    run.measurements.flatMap((e) => [
      e.start,
      e.input50,
      e.t10,
      e.t50,
      e.t90,
      e.end,
    ]),
  );
}
function timePlots(
  run: Run,
  p: Params,
  q: Switching,
  reference?: Run,
): Graph[] {
  const x = run.points.map((s) => s.t),
    vals = (key: keyof WavePoint) => run.points.map((s) => s[key]);
  const c = run.measurements[0]?.t50;
  const cursor = Number.isFinite(c) ? c : run.last.t * 0.5;
  const all = { xUnit: "s", play: true, x, events: eventPoints(run), cursor };
  const markers = run.measurements
    .slice(0, 2)
    .flatMap((e) => [
      { x: e.input50, label: e.rising ? "入↓" : "入↑", color: blue },
      ...(Number.isFinite(e.t50)
        ? [{ x: e.t50, label: e.rising ? "出↑" : "出↓", color: mint }]
        : []),
    ]);
  const amp = run.high - run.low;
  const comparison =
    reference && p.overlay
      ? run.points.map((s) => rcProbe(q, reference, s))
      : null;
  const equiv = comparison
    ? [
        dash(
          "RC",
          comparison.map((s) => s.y),
          violet,
          "C",
        ),
      ]
    : [];
  return [
    {
      ...all,
      title: "响应",
      unit: "V",
      yMin: 0,
      yMax: q.vdd * 1.04,
      lines: [
        trace("Vin", vals("x"), blue, "Vin"),
        trace("Y", vals("y"), mint, "Y"),
        ...equiv,
      ],
      markers: [
        ...markers,
        ...[10, 50, 90].map((f) => ({
          y: run.low + (amp * f) / 100,
          label: f + "%",
          color: dim,
        })),
      ],
      caption: run.full
        ? "输入与输出按 50% 交越计延时。10% 到 90% 计边沿。"
        : "输出按 " +
          volts(run.low) +
          " 至 " +
          volts(run.high) +
          " 的实际静态摆幅计交越。",
    },
    {
      ...all,
      title: "电流",
      unit: "A",
      lines: [
        trace("I↑", vals("ip"), gold, "up"),
        trace("I↓", vals("in"), mint, "down"),
        trace("CL·dY/dt", vals("net"), blue, "C"),
        trace("同导", vals("short"), red, "up"),
        ...(comparison
          ? [
              dash(
                "RC 净电流",
                comparison.map((s) => s.net),
                violet,
                "C",
              ),
            ]
          : []),
        ...(q.gl ? [trace("负载", vals("il"), dim, "gl")] : []),
        ...(q.leak
          ? [
              dash(
                "漏电",
                x.map(() => q.leak!),
                violet,
                "leak",
              ),
            ]
          : []),
      ],
      caption: "节点净电流向内为正。同导分量取 min(I↑, I↓)，额外漏电另计。",
    },
    {
      ...all,
      title: "供电功率",
      unit: "W",
      lines: [
        trace("VDD·IDD", vals("power"), gold, "VDD"),
        trace(
          "同导",
          vals("short").map((i) => i * q.vdd),
          red,
          "up",
        ),
      ],
      caption: "每一时刻按 VDD × (I↑ + I漏) 计算供电功率。",
    },
    {
      ...all,
      title: "能量",
      unit: "J",
      lines: [
        trace("供电", vals("supply"), gold, "VDD"),
        trace("储能", vals("stored"), mint, "C"),
        trace("耗散", vals("loss"), blue, "down"),
        ...(q.slew || (q.mode && q.topo !== 3)
          ? [trace("同导", vals("direct"), red, "up")]
          : []),
        ...(q.leak ? [trace("漏电", vals("leakage"), violet, "leak")] : []),
      ],
      caption: "储能为瞬时 ½CL·Y²。累计耗散等于供电能量减去储能变化。",
    },
  ];
}
const modelName = (q: Switching) =>
  q.mode
    ? topologies[q.topo ?? 3] + " · MOS 数值积分"
    : q.slew
      ? "线性电导斜坡 · 数值积分"
      : "一阶 RC · 解析解";
function waveformFigure(
  ctx: Ctx,
  q: Switching,
  s: WavePoint,
  energy: boolean,
  ref?: Run,
) {
  const equiv = ctx.view === "等效 RC";
  const compare = !!ref && equiv;
  const obs = compare ? rcProbe(q, ref, s) : s;
  const schematic =
    !q.mode || equiv
      ? { ...q, topo: 3, gl: 0, vbn: 0, bpBias: 0, gamma: 0 }
      : q;
  const v = obs.y;
  const ink = tone(v, q.vdd),
    percent = (100 * v) / q.vdd;
  const status = obs.net > 1e-13 ? "充电" : obs.net < -1e-13 ? "放电" : "平衡";
  const leak = q.leak ?? 0;
  return (
    <InverterDrawing
      ctx={ctx}
      op={obs}
      q={schematic}
      cl={q.cl}
      automatic={true}
      equivalent={equiv ? { rn: q.rn, rp: q.rp } : undefined}
      idealSwitches={!q.mode}
      level={logic(v, q.vdd)}
      tail={
        <>
          {leak > 0 && (
            <>
              <Supply x={50} y={36} id="leak" color={violet} />
              <Source id="leak" x={50} y={68} color={violet} />
              <Gnd x={50} y={100} />
              <T
                id="leak"
                x={73}
                y={68}
                anchor="start"
                color={violet}
                size={13}
              >
                {fmt(leak, "A")}
              </T>
            </>
          )}
          <Group id="C">
            <T x={588} y={43} color={dim} size={13}>
              {compare ? "RC 对照" : energy ? "储能与耗散" : "负载电容"}
            </T>
            <rect
              x={518}
              y={74}
              width={18}
              height={144}
              fill="#101e2b"
              stroke="#43596f"
              strokeWidth={1.1}
              rx={4}
            />
            <rect
              x={519}
              y={217 - percent * 1.42}
              width={16}
              height={percent * 1.42}
              fill={ink}
              fillOpacity=".62"
              rx={3}
            />
            {[10, 50, 90].map((n) => (
              <path
                key={n}
                d={`M514 ${217 - 1.42 * n}h26`}
                stroke="#92a5bb"
                strokeDasharray="2 3"
              />
            ))}
            <T x={606} y={91} color={ink} size={16} bold>
              {status}
            </T>
            <T x={606} y={119} color={ink} bold>
              {scalar(percent, 1)} %
            </T>
            <T x={606} y={153} color={dim} size={13}>
              ½ CL · Y²
            </T>
            <T x={606} y={175} color={mint} bold>
              {fmt(obs.stored, "J")}
            </T>
            <T x={606} y={209} color={dim} size={13}>
              {energy ? "累计耗散" : "净电流"}
            </T>
            <T x={606} y={231} color={blue} bold>
              {energy ? fmt(s.loss, "J") : fmt(nonzero(obs.net), "A")}
            </T>
          </Group>
          <T x={581} y={264} color={dim} size={12}>
            0 / 1 指示取 30% / 70%
          </T>
        </>
      }
    />
  );
}

function timeWarning(run: Run, q: Switching) {
  if (
    run.maxKCL > 1e-7 ||
    run.maxError > 0.001 * q.vdd ||
    run.timingError > Math.abs(run.average) * 0.01
  )
    return "步长减半误差偏大，请缩短时间窗口或检查极限参数。";
  if (q.mode && q.topo === 3 && q.vdd <= q.vt + (q.vtp ?? q.vt))
    return "供电不足以覆盖两管阈值之和。斜坡中可能出现浮置。";
  if (!run.measurements.length) return "输入未翻转。没有可测的传播延时。";
  if (!Number.isFinite(run.average))
    return "没有完整的双边 50% 交越。请检查脉宽与负载。";
  if (!Number.isFinite(run.tr + run.tf))
    return "边沿未完成 10% 和 90% 两次交越。";
  if (!run.complete) return "尚未完成充放电。禁用完整周期 CV² 估算。";
  if (!run.full) return "按实际静态电平测量。非满摆幅不套用 CV²。";
}

const waveform: Lesson = {
  id: "switching",
  title: "瞬态与延时",
  group: "反相器",
  question: "拖动时间游标，测量输入到输出的延时",
  initial,
  adjust,
  solve(p) {
    const { q, cin, diff, driven } = switchingSettings(p);
    const run = switching(q);
    const rc = q.mode ? switching({ ...q, mode: 0 }) : undefined;
    const branch = (ctx: Ctx) => run.points[ctx.index];
    const worst = Math.max(run.tphl, run.tplh),
      average = run.average;
    const valid = Number.isFinite(average) && Math.min(run.tplh, run.tphl) > 0;
    const delta =
      rc && valid && Number.isFinite(rc.average)
        ? (100 * (rc.average - average)) / average
        : NaN;
    const elements = inverterCircuit(
      q,
      (t) =>
        interpolate(
          run.points.map((s) => s.t),
          run.points.map((s) => s.x),
          t,
        ),
      run.low,
      q.cl,
      p.wn,
      p.wp,
    );
    const total = !!(q.mode && p.parasitic);
    const events = run.measurements;
    const transfer: Params = {
      vdd: q.vdd,
      cl: q.cl,
      mode: q.mode,
      width: q.width,
      slew: q.slew,
      parasitic: 0,
      sequence: 0,
      scale: 1,
      scan: 0,
      fixedEnergy: 1,
    };
    if (q.mode)
      for (const k of [
        "topo",
        "wn",
        "wp",
        "bn",
        "bp",
        "muN",
        "muP",
        "vt",
        "vtp",
        "lambda",
        "gamma",
        "vbn",
        "bpBias",
        "gl",
        "vtLoad",
        "r",
        "unitCd",
        "unitCin",
      ])
        transfer[k] = p[k];
    else Object.assign(transfer, { rn: p.rn, rp: p.rp });
    return {
      model: modelName(q),
      views: q.mode ? ["反相器", "等效 RC"] : ["等效 RC", "开关示意"],
      controls: commonControls(p, false),
      actions: [
        {
          label: "输出上升",
          plot: "响应",
          cursor: Number.isFinite(events[0].t50)
            ? events[0].t50
            : events[0].end,
        },
        {
          label: "输出下降",
          plot: "响应",
          cursor: Number.isFinite(events[1].t50)
            ? events[1].t50
            : events[1].end,
        },
        action("窄脉冲", { width: 10e-12, slew: 0 }, p.width === 10e-12),
        action(
          "有限边沿",
          { mode: 1, slew: 100e-12, width: 1.5e-9 },
          p.mode === 1 && p.slew > 0,
        ),
      ],
      links: [
        send(
          "功耗积分",
          "sw-power",
          transfer,
          "传递当前器件、负载和输入边沿。功耗页的互补 MOS 扫描按单位扩散电容重建面积代价。",
        ),
        send(
          "环形振荡",
          "sw-ring",
          { delay: average },
          "以本次两种边沿的平均延时作为环中每级事件延时。",
          !valid,
        ),
        send(
          "时序预算",
          "timing",
          { tpd: worst, locked: 1 },
          "取两种边沿实测延时的较大者作为组合路径上界，仅更新最大延时。",
          !valid,
        ),
        send(
          "时钟树",
          "clock-tree",
          { ca: q.cl, vdd: q.vdd },
          "复制实际总电容到接收端 A。",
        ),
      ],
      metrics: [
        eventTime("tPLH", run.tplh, "up"),
        eventTime("tPHL", run.tphl, "down"),
        eventTime("平均延时", average, "Y"),
        ["总负载", q.cl, "F", "C"],
        eventTime("上升 tr", run.tr, "up"),
        eventTime("下降 tf", run.tf, "down"),
        ["供电能量", run.last.supply, "J", "VDD"],
        ...(q.mode
          ? ([
              ["RC 相对误差", delta, "%", "C"],
              ["半步最大差", run.maxError, "V", "Y"],
            ] as Metric[])
          : []),
      ],
      plots: timePlots(run, p, q, rc),
      warning: timeWarning(run, q),
      extras: () =>
        q.mode ? (
          <div className="st-note">
            {topologies[p.topo]} · βn {fmt(q.bn, "A/V²")}
            {q.topo === 0 ? "" : " · β上 " + fmt(q.bp, "A/V²")}
            {total && (
              <div>
                CL = 外载 + {fmt(p.intrinsic, "F")} 本征 + {fmt(diff, "F")} 扩散
                + {fmt(driven, "F")} 扇出
              </div>
            )}
          </div>
        ) : null,
      width: 704,
      height: 296,
      diagram: (ctx) => waveformFigure(ctx, q, branch(ctx), false, rc),
      probe: (ctx) => {
        const b = branch(ctx);
        if (rc && ctx.view === "等效 RC") {
          const a = rcProbe(q, rc, b);
          return [
            ["t", b.t, "s"],
            ["Vin", b.x, "V", "Vin"],
            ["RC Y", a.y, "V", "Y"],
            ["MOS Y", b.y, "V", "Y"],
            ["RC 净电流", nonzero(a.net), "A", "C"],
          ];
        }
        return [
          ["t", b.t, "s"],
          ["Vin", b.x, "V", "Vin"],
          ["Y", b.y, "V", "Y"],
          ["I↑", nonzero(b.ip), "A", "up"],
          ["I↓", nonzero(b.in), "A", "down"],
        ];
      },
      formula: q.mode
        ? "CL dY/dt = I↑ − I↓" + (q.gl ? " − IL" : "")
        : q.slew
          ? "CL dY/dt = gp (VDD − Y) − gn Y"
          : "tPLH = ln(2) Rp CL   ·   tPHL = ln(2) Rn CL",
      terms: {
        CL: "C",
        Y: "Y",
        "I↑": "up",
        "I↓": "down",
        gp: "up",
        gn: "down",
        Rp: "up",
        Rn: "down",
        VDD: "VDD",
      },
      steps: [
        "从 Vin = VDD 的稳态 " +
          volts(run.low, 4) +
          " 开始。每个边沿占 " +
          fmt(q.slew, "s") +
          "，随后平顶保持 " +
          fmt(q.width, "s") +
          "。",
        q.mode
          ? "按栅压斜坡在每个事件边界切分，隐式二阶积分 C·dY/dt。电流和电荷更新使用相同采样权重。"
          : q.slew
            ? "等效斜坡约定 gp = (1−Vin/VDD)/Rp、gn = (Vin/VDD)/Rn，边沿期间两路部分导通。"
            : "充电 Y = VDD − (VDD − Y₀) exp[−t/(Rp CL)]，放电 Y = Y₀ exp[−t/(Rn CL)]。全摆幅 tr 与 tf 分别为 ln(9) Rp CL、ln(9) Rn CL。",
        "先求输出 10%、50%、90% 到达时刻。输出 50% 时刻减去输入 50% 时刻得到传播延时。未交越的边沿不外推。",
        q.mode || q.slew
          ? "步长减半时最大电压差 " +
            fmt(run.maxError, "V") +
            "，50% 时刻差 " +
            fmt(run.timingError, "s") +
            "，最大归一化电荷残差 " +
            run.maxKCL.toExponential(1) +
            "。"
          : "理想阶跃用解析指数，无时间步长误差。",
        total
          ? "下一级 Cin = " +
            fmt(cin, "F") +
            "。所有寄生按固定电容处理，省略电压相关电荷和输入耦合。"
          : "当前 CL 固定。MOS 模式打开寄生与扇出后才随尺寸变化。",
      ],
      insight: q.mode
        ? Number.isFinite(delta)
          ? "相同输入与 CL 下，RC 的平均延时相对 MOS 为 " +
            scalar(delta, 2) +
            "%。"
          : "RC 与 MOS 的交越条件不同，暂不能比较平均延时。"
        : "Rp 较大时，输出上升慢。固定 R 时，传播延时与负载电容成正比。",
      details: () => (
        <>
          <DataTable
            labels={["输出", "输入 50%", "输出 50%", "10%", "90%"]}
            rows={events.map((e) => [
              e.rising ? "上升" : "下降",
              ...[e.input50, e.t50, e.t10, e.t90].map((t) =>
                Number.isFinite(t) ? fmt(t, "s") : "未完成",
              ),
            ])}
          />
          {q.mode === 1 && (
            <DataTable
              labels={["管", "G", "D", "S", "B", "W/L"]}
              rows={elements.devices.map((d) => [
                d.id,
                d.g,
                d.d,
                d.s,
                d.b,
                scalar(d.wl),
              ])}
            />
          )}
        </>
      ),
    };
  },
};

export { waveform };

const scanCache = new Map<string, ReturnType<typeof pareto>>();
function scanDesign(p: Params, model: EnergyDesign) {
  const limits = {
    limit: p.limit,
    minHigh: p.minHigh,
    maxArea: p.maxArea,
    driver: p.driver,
    freq: p.freq,
  };
  const key = JSON.stringify([{ ...model, vdd: 0, scale: 0 }, limits]);
  const existing = scanCache.get(key);
  if (existing) return existing;
  const results = pareto(model, limits);
  if (scanCache.size >= 6) scanCache.delete(scanCache.keys().next().value!);
  scanCache.set(key, results);
  return results;
}
function paretoPlot(scan: ReturnType<typeof pareto>,point:Params): Graph {
  const data = scan.front;
  const x = data.map((q) => q.delay),
    y = data.map((q) => q.energy);
  if (x.length < 2) {
    x.unshift(0);
    y.unshift(NaN);
  }
  if (data.length === 0) {
    x.push(scan.target);
    y.push(NaN);
  }
  return {
    title: "Pareto",
    x,
    xUnit: "s",
    unit: "J",
    cursor: data.find(q=>Math.abs(q.vdd-point.vdd)<1e-8&&Math.abs(q.scale-point.scale)<1e-8)?.delay??scan.best?.delay,
    lines: [{ ...trace("最优边界", y, mint, "C"), dots: true }],
    markers: scan.best
      ? [{ x: scan.best.delay, label: "最低能耗", color: gold }]
      : [],
    pick: (delay, energy): Params | void => {
      if (!data.length) return;
      const spanX = x[x.length - 1] - x[0] || 1,
        spanY =
          Math.max(...data.map((d) => d.energy)) -
            Math.min(...data.map((d) => d.energy)) || 1;
      const dist = (q: (typeof data)[number]) =>
        Math.hypot((q.delay - delay) / spanX, (q.energy - energy) / spanY);
      const selected = data.reduce((a, b) => (dist(a) < dist(b) ? a : b));
      return { vdd: selected.vdd, scale: selected.scale };
    },
    caption: data.length
      ? "横轴为前级加本级延时。点选边界回载供电与尺寸。共 " +
        scan.feasible.length +
        " 个可行点。"
      : "没有可行点，调整路径时间、电平或面积约束。",
  };
}
const energy: Lesson = {
  id: "sw-power",
  title: "能量与功耗",
  group: "反相器",
  question: "充电结束后，电源的能量去了哪里？",
  initial,
  adjust,
  solve(p): Model {
    const { q, base } = switchingSettings(p, true);
    const bits = pulseBits(p),
      run = switching(q, bits);
    const stats = powerMetrics(q, run, p.alpha, p.freq),
      last = run.last;
    const scan = p.scan ? scanDesign(p, base) : undefined;
    const best = scan?.best;
    const wave = timePlots(run, p, q);
    const cost = scan ? paretoPlot(scan,p) : undefined;
    const read = (ctx: Ctx) =>
      ctx.plot === "Pareto" ? last : run.points[ctx.index];
    const activate: Params = { scan: 1, width: Math.max(2e-9, p.width) };
    const plotList = [
      wave[3],
      wave[0],
      wave[1],
      wave[2],
      ...(cost ? [cost] : []),
    ];
    const active = q.mode && q.topo === 3;
    const extras = (ctx: Ctx) => (
      <>
        {p.sequence === 1 && (
          <>
            <p className="st-note">点击输入位翻转。按顺序读，首位决定初态。</p>
            <Aux>
              {bits.map((b, i) => (
                <button
                  key={i}
                  type="button"
                  aria-label={"输入第 " + (i + 1) + " 位"}
                  aria-pressed={!!b}
                  onClick={() =>
                    ctx.set({ pattern: p.pattern ^ (1 << (7 - i)) })
                  }
                >
                  {b}
                </button>
              ))}
            </Aux>
          </>
        )}
        {scan && (
          <>
            <p className="st-note">
              检查 {scan.points.length} 个点，{scan.feasible.length}{" "}
              个满足要求。目标延时 ≤ {fmt(scan.target, "s")}。
            </p>
            <p className="st-note">
              {best
                ? "最低能量 " +
                  fmt(best.energy, "J") +
                  "，VDD = " +
                  volts(best.vdd) +
                  "，尺寸 " +
                  scalar(best.scale) +
                  " 倍。"
                : "失败项可重叠。"}
              {!best &&
                " 电平 " +
                  scan.points.filter((v) => v.low).length +
                  "，延时 " +
                  scan.points.filter((v) => v.late).length +
                  "，面积 " +
                  scan.points.filter((v) => v.large).length +
                  "，摆幅或收敛 " +
                  scan.points.filter((v) => v.failed).length +
                  "。"}
            </p>
            <Aux>
              <button
                type="button"
                disabled={!best}
                onClick={() =>
                  best && ctx.set({ vdd: best.vdd, scale: best.scale })
                }
              >
                用最低能量点
              </button>
              <button type="button" onClick={() => ctx.set({ scan: 0 })}>
                退出扫描
              </button>
            </Aux>
          </>
        )}
      </>
    );
    const activeControls: Control[] = [
      ...(scan
        ? [
            slider("limit", "最大路径", 1e-11, 1e-9, "s", 1e-12, {
              group: "约束",
              log: true,
            }),
            slider("minHigh", "高电平下限", 0.6, 1.8, "V", 0.025),
            slider("maxArea", "面积上限", 0.5, 50, "", 0.25),
            slider("driver", "前级电阻", 0, 1e4, "Ω", 100, {
              focus: "Vin",
              advanced: true,
            }),
          ]
        : []),
      slider("alpha", "每周期 0→1 次数", 0, 1, "", 0.01, { group: "活动率" }),
      slider("freq", "工作频率", 0, 5e9, "Hz", 1e7),
      ...commonControls(p, true),
      ...(active && !scan
        ? [
            toggle("fixedEnergy", "冻结总 CL", {
              focus: "C",
              hint: "关闭时额外计入两管扩散电容",
            }),
          ]
        : []),
      toggle("leaky", "独立漏电", { group: "功耗分量", focus: "leak" }),
      ...(p.leaky
        ? [
            slider("leak", "恒定 I漏", 1e-12, 1e-6, "A", 1e-12, {
              log: true,
              focus: "leak",
            }),
          ]
        : []),
      toggle("sequence", "八位输入序列", { focus: "Vin" }),
    ];
    const opCost = stats.operation;
    return {
      model: modelName(q),
      controls: activeControls,
      extras,
      actions: [
        {
          label: "完整周期",
          set: { sequence: 0, scan: 0, width: Math.max(p.width, 500e-12) },
          plot: "能量",
        },
        {
          label: "两管同导",
          set: {
            mode: 1,
            topo: 3,
            gl: 0,
            slew: 200e-12,
            width: 2e-9,
            sequence: 0,
            scan: 0,
          },
          plot: "电流",
        },
        {
          label: "输入序列",
          set: { sequence: +!p.sequence },
          active: !!p.sequence,
          plot: "响应",
        },
        { label: "能量扫描", set: activate, plot: "Pareto", active: !!p.scan },
      ],
      links: [
        send(
          "时序预算",
          "timing",
          { tpd: Math.max(run.tplh, run.tphl), locked: 1 },
          "仅复制本级实测最慢边沿。",
          !(run.tplh >= 0 && run.tphl >= 0),
        ),
      ],
      metrics: [
        ["供电能量", last.supply, "J", "VDD"],
        ["峰值储能", run.peakStored, "J", "C"],
        ["总耗散", last.loss, "J", "down"],
        ["平均功耗", stats.power, "W", "VDD"],
        ["同导能量", last.direct, "J", "up"],
        ["漏电能量", last.leakage, "J", "leak"],
        ["实际充电", run.charges, "次", "Y"],
        ["每操作能量", opCost, "J", "C"],
        ["PDP", stats.pdp, "J", "C"],
        [
          "EDP",
          Number.isFinite(stats.edp)
            ? scalar(stats.edp * 1e27, 3) + " fJ·ps"
            : "—",
          "",
          "C",
        ],
      ],
      plots: plotList,
      warning: scan && !best ? "没有满足全部约束的设计。" : timeWarning(run, q),
      width: 704,
      height: 296,
      diagram: (ctx) => waveformFigure(ctx, q, read(ctx), true),
      probe: (ctx) => {
        const s = read(ctx);
        return [
          ["供电", s.supply, "J", "VDD"],
          ["储能", s.stored, "J", "C"],
          ["耗散", s.loss, "J", "down"],
          ["同导", s.direct, "J", "up"],
          ["Y", s.y, "V", "Y"],
        ];
      },
      formula: "E供 = ∫ VDD·IDD dt   ·   E耗 = E供 − Δ(½ CL·Y²)",
      terms: {
        E供: "VDD",
        E耗: "down",
        VDD: "VDD",
        IDD: "up",
        CL: "C",
        Y: "Y",
      },
      steps: [
        "在输入 " +
          bits.join("") +
          " 下预计 " +
          run.requested +
          " 次输出充电，实测有 " +
          run.charges +
          " 次跨过 50%。首位确定稳态，最后一位决定是否闭合周期。",
        "总供电能量 " +
          fmt(last.supply, "J") +
          " 减去储能变化 " +
          fmt(run.deltaStorage, "J") +
          "，得到耗散 " +
          fmt(last.loss, "J") +
          "。步长减半时供电能量差 " +
          fmt(run.energyError, "J") +
          "。",
        q.gl
          ? "带直流外载时另算 IL。供电电流已包含负载电流。"
          : "单电容、无独立输出负载时 I↑ = max(CL·dY/dt, 0) + min(I↑, I↓)。同导能量属于供电积分的一部分。独立漏电只加一次。",
        stats.ideal
          ? "满摆幅参考 CV² = " +
            fmt(stats.ideal.energy, "J") +
            "。0→1 次数的期望值 α = " +
            scalar(p.alpha) +
            "，理想动态功耗 α f CV² = " +
            fmt(stats.ideal.power, "W") +
            "。"
          : "未在端点 0.1% 范围内完成满摆幅闭合周期，停用理想 CV² 和按次平均量。",
        "每次操作能量取测量窗口总供电量除以实际充电次数。平均功耗按扣除漏电后的每次能量乘 αf，再加 VDD·I漏。PDP = 平均功耗 × 平均延时，EDP = 每次操作能量 × 平均延时。",
      ],
      insight: scan
        ? "扫描时前级加本级，按半个时钟周期和手动路径预算中较小者筛选。面积按固定 L 的两管宽度和，能量计前级 Cin 与本级一次完整供电。"
        : "降低频率会减小平均动态功耗。若波形与负载不变，单次完整充电的 CV² 不变。",
      details: () => (
        <>
          <DataTable
            labels={["总 CL", "起点储能", "终点储能", "漏电功率"]}
            rows={[
              [
                fmt(q.cl, "F"),
                fmt(run.points[0].stored, "J"),
                fmt(last.stored, "J"),
                fmt(stats.staticPower, "W"),
              ],
            ]}
          />
          {scan && (
            <DataTable
              labels={["VDD", "尺寸", "路径延时", "每周期能量", "载入"]}
              rows={scan.front.map((v) => [
                volts(v.vdd),
                scalar(v.scale),
                fmt(v.delay, "s"),
                fmt(v.energy, "J"),
                v.vdd === p.vdd && v.scale === p.scale ? "当前" : "图上选点",
              ])}
            />
          )}
        </>
      ),
    };
  },
};
export { energy };
