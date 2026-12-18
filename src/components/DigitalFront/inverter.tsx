import {
  action,
  blue,
  choice,
  dim,
  fmt,
  gold,
  grid,
  mint,
  slider,
  toggle,
  trace,
  violet,
  type Chapter,
  type Control,
  type Ctx,
  type Graph,
  type Lesson,
  type Metric,
  type Model,
  type Params,
  type Trace,
} from "../../studio/types";
import { Group, T, Wire } from "../../studio/svg";
import {
  branches,
  cascade,
  defaultCMOS,
  inverterBudget,
  inverterCircuit,
  inverterDC,
  inverterVTC,
  ratioForVM,
  retain,
  sweepVTC,
  type Inverter,
} from "../../digital/front/dc";
import { restore } from "../../digital/front/transient";
import { ordered } from "../../digital/front/math";
import {
  Aux,
  DataTable,
  dash,
  logic,
  nonzero,
  reg,
  scalar,
  send,
  VoltageHandle,
  volts,
} from "./shared";
import {
  formatRoot,
  InverterDrawing,
  NoiseStage,
  topologies,
  type Operating,
} from "./circuit";

const initial = {
  ...defaultCMOS,
  topo: 0,
  vin: 0,
  y0: 0.45,
  probe: 0,
  r: 1e4,
  cl: 1e-14,
  wn: 1,
  wp: 2.5,
  muN: 2e-4,
  muP: 8e-5,
  fit: 0,
  ratio: 1,
  target: 0.9,
  noise: 0,
  conservative: 0,
  body: 0,
  gamma: 0.4,
  bias: 0.25,
  mismatch: 0,
  delta: 0.05,
  clm: 0,
  loaded: 0,
  rload: 1e5,
  duration: 1.5e-9,
  overlay: 0,
  cursorY: 1.8,
  verify: 0,
  minLow: 0.3,
  minHigh: 0.3,
  maxPower: 150e-6,
};
function adjust(p: Params, e: Params) {
  const v = { ...p, ...e };
  if (e.bn !== undefined && e.bp !== undefined) {
    if (e.topo === undefined) v.topo = 3;
    if (e.mismatch === undefined) v.mismatch = 0;
    if (e.body === undefined) v.body = 0;
    if (e.loaded === undefined) v.loaded = 0;
    if (e.probe === undefined) v.probe = 0;
  }
  if (e.gl !== undefined) {
    v.loaded = Number(e.gl > 0);
    if (v.loaded) v.rload = 1 / e.gl;
  }
  if (e.vdd !== undefined) {
    v.vin = Math.min(
      v.vdd,
      p.vin === p.vdd && e.vin === undefined ? v.vdd : v.vin,
    );
    v.y0 = Math.min(v.vdd, v.y0);
    v.noise = Math.max(-v.vdd, Math.min(v.vdd, v.noise));
    v.target = Math.min(v.vdd, v.target);
  }
  if (e.clm !== undefined && e.lambda === undefined) v.lambda = e.clm ? 0.1 : 0;
  if (e.lambda !== undefined) v.clm = Number(e.lambda > 0);
  if (e.y0 !== undefined && e.probe === undefined) v.probe = 1;
  if (e.vin !== undefined && e.probe === undefined) v.probe = 0;
  if (e.topo !== undefined && p.topo !== v.topo && e.bp === undefined) {
    v.bp = v.topo === 1 || v.topo === 2 ? 50e-6 : v.bn;
    v.probe = 0;
  }
  if (e.wn !== undefined && e.bn === undefined) {
    v.bn = v.wn * v.muN;
    if (v.topo === 3 && e.bp === undefined) v.bp = v.bn / p.ratio;
  }
  if (e.bn !== undefined && e.wn === undefined) v.wn = v.bn / v.muN;
  if (e.ratio !== undefined) v.bp = v.bn / v.ratio;
  if (e.wp !== undefined && e.bp === undefined) v.bp = v.wp * v.muP;
  if (e.muP !== undefined && e.bp === undefined) v.bp = v.wp * v.muP;
  if (v.fit && v.topo === 3 && e.muP === undefined) v.muP = v.bp / v.wp;
  else if (e.wp === undefined) v.wp = v.bp / (v.topo === 1 ? v.muN : v.muP);
  v.ratio = v.bn / v.bp;
  if (!(
    v.vin >= 0 &&
    v.vin <= v.vdd &&
    v.vt > 0 &&
    v.vtp > 0 &&
    v.bn > 0 &&
    v.bp > 0
  ))
    return v;
  const solution = inverterDC(dcParameters(v), v.vin);
  const y = solution.kind === "ceiling" ? solution.lo : retain(solution, v.y0);
  if (e.cursorY !== undefined && Object.keys(e).length === 1) {
    v.probe = Number(Math.abs(e.cursorY - y) >= v.vdd * 0.011);
    if (v.probe) v.y0 = e.cursorY;
  }
  v.cursorY = v.probe ? v.y0 : y;
  return v;
}
export function dcParameters(p: Params): Inverter {
  const dv = p.mismatch ? p.delta : 0;
  const reverse = p.body && p.topo >= 2 ? p.bias : 0;
  return {
    topo: p.topo,
    vdd: p.vdd,
    r: p.r,
    gl: p.loaded ? 1 / p.rload : 0,
    vt: p.vt + dv,
    vtp: p.vtp - dv,
    vtLoad: p.vt,
    bn: p.bn,
    bp: p.bp,
    lambda: p.lambda,
    gamma: p.body && p.topo !== 0 ? p.gamma : 0,
    vbn: reverse,
    bpBias: reverse,
  };
}
const colors = [violet, blue, gold, mint];
const regions = [
  "cutoff/triode",
  "saturation/triode",
  "saturation/saturation",
  "triode/saturation",
  "triode/cutoff",
];
const regionName = [
  "n 截止 · p 线性",
  "n 饱和 · p 线性",
  "双饱和",
  "n 线性 · p 饱和",
  "n 线性 · p 截止",
];
const roman = ["A", "B", "C", "D", "E"];
function comparison(p: Params, v: number[]) {
  return topologies.map((_, topo) => {
    const q = dcParameters(adjust(p, { topo }));
    const y = v.map((x) => {
      const r = inverterDC(q, x);
      return r.kind === "floating"
        ? NaN
        : r.kind === "ceiling"
          ? r.lo
          : r.value;
    });
    const ip = v.map((x, i) =>
      Number.isFinite(y[i]) ? branches(q, x, y[i]).ip : NaN,
    );
    return { y, ip, topo };
  });
}
function controls(p: Params, noise: boolean): Control[] {
  const { vdd, topo } = p;
  const upper = topo === 1 ? "负载 βL" : "上拉 βp";
  return [
    slider("vin", "输入 Vin", 0, vdd, "V", undefined, {
      group: "工作点",
      focus: "Vin",
    }),
    ...(topo === 0
      ? [slider("r", "上拉 R", 1e3, 1e5, "Ω", 100, { log: true, focus: "up" })]
      : topo === 3
        ? [
            slider(
              "ratio",
              "βn / βp",
              Math.min(0.25, p.ratio),
              Math.max(8, p.ratio),
              "",
              0.01,
              {
                log: true,
                focus: "up",
                hint: p.fit
                  ? "固定两管几何，调整 μpCox"
                  : "固定迁移率，调整 Wp/L",
              },
            ),
            choice("fit", "改变", ["Wp/L", "μpCox"], { focus: "up" }),
          ]
        : [
            slider("bp", upper, 5e-6, 2e-3, "A/V²", 1e-6, {
              focus: "up",
              log: true,
            }),
          ]),
    ...(noise || topo === 3 || p.conservative || p.noise
      ? [
          choice("conservative", "输出定义", ["端点", "保守"], {
            focus: "Y",
            group: "噪声裕量",
          }),
          slider("noise", "级间噪声", -vdd, vdd, "V", 0.005, {
            focus: "noise",
            hint: "在两级级联图中叠加到 Y",
          }),
        ]
      : []),
    ...(topo === 3
      ? [slider("target", "目标 VM", 0, vdd, "V", 0.005, { focus: "up" })]
      : []),
    ...(topo !== 0
      ? [toggle("body", "体效应", { focus: "up", group: "模型补丁" })]
      : []),
    ...(p.body && topo !== 0
      ? [
          slider("gamma", "体效应 γ", 0, 0.8, "√V", 0.01, {
            focus: "up",
            advanced: true,
          }),
          ...(topo !== 1
            ? [
                slider("bias", "体反偏", 0, 0.8, "V", 0.01, {
                  focus: "down",
                  advanced: true,
                }),
              ]
            : []),
        ]
      : []),
    toggle("clm", "沟道长度调制", {
      focus: "up",
      group: topo === 0 ? "模型补丁" : undefined,
    }),
    ...(p.clm
      ? [slider("lambda", "λ", 0.01, 0.3, "V⁻¹", 0.01, { focus: "up" })]
      : []),
    toggle("mismatch", "阈值失配", { focus: "down" }),
    ...(p.mismatch
      ? [
          slider("delta", "ΔVTn = −Δ|VTp|", -0.05, 0.05, "V", 0.005, {
            focus: "down",
          }),
        ]
      : []),
    toggle("loaded", "直流负载", { focus: "gl" }),
    ...(p.loaded
      ? [
          slider("rload", "Y 对地 RL", 1e3, Math.max(1e9, p.rload), "Ω", 1e3, {
            log: true,
            focus: "gl",
          }),
        ]
      : []),
    toggle("overlay", "四种上拉对照", { focus: "Y" }),
    toggle("verify", "检查设计约束", { focus: "Y", group: "设计检查" }),
    ...(p.verify
      ? [
          slider("minLow", "最低 NML", 0, 3.3, "V", 0.005, { focus: "down" }),
          slider("minHigh", "最低 NMH", 0, 3.3, "V", 0.005, { focus: "up" }),
          slider("maxPower", "端点功耗上限", 0, 0.001, "W", 1e-6, {
            focus: "VDD",
            hint: "只检查 Vin 为 0、VDD 的静态功耗",
          }),
        ]
      : []),
    slider("y0", "初始 Y", 0, vdd, "V", 0.005, {
      focus: "Y",
      group: "释放探针",
    }),
    slider("cl", "节点 Cᵧ", 1e-15, 200e-15, "F", 1e-15, {
      focus: "C",
      log: true,
    }),
    slider("duration", "恢复时长", 5e-12, 100e-9, "s", 5e-12, {
      focus: "C",
      advanced: true,
      log: true,
    }),
    slider("vdd", "供电 VDD", 0.8, 3.3, "V", 0.05, {
      focus: "VDD",
      advanced: true,
      group: "器件",
    }),
    slider("vt", "VTn", 0.15, 0.7, "V", 0.005, {
      focus: "down",
      advanced: true,
    }),
    ...(topo >= 2
      ? [
          slider("vtp", "|VTp|", 0.15, 0.7, "V", 0.005, {
            focus: "up",
            advanced: true,
          }),
        ]
      : []),
    slider(
      "wn",
      topo === 3 ? "同比例调宽 · Wn/L" : "Wn/L",
      0.25,
      32,
      "",
      0.25,
      {
        log: true,
        focus: "down",
        advanced: true,
        disabled: topo === 3 && !!p.fit,
      },
    ),
    ...(topo === 3
      ? [
          slider(
            "muP",
            "μpCox",
            Math.min(p.muP, p.bn / (8 * p.wp)),
            Math.max(p.muP, p.bn / (0.25 * p.wp)),
            "A/V²",
            undefined,
            { focus: "up", advanced: true, log: true, disabled: !p.fit },
          ),
        ]
      : []),
  ];
}

function makeDC(p: Params, noise: boolean): Model {
  const q = dcParameters(p);
  const { vdd, vin, cl, topo } = p;
  const m = inverterVTC(q, !!p.conservative);
  const budget = p.verify
    ? inverterBudget(
        q,
        { minLow: p.minLow, minHigh: p.minHigh, maxPower: p.maxPower },
        m,
      )
    : null;
  const point = inverterDC(q, vin);
  const fixedY = point.kind === "ceiling" ? point.lo : retain(point, p.y0);
  const y = p.probe ? p.y0 : fixedY;
  const op = branches(q, vin, y);
  const staticOp = branches(q, vin, fixedY);
  const lowOp = branches(q, vdd, Number.isFinite(m.endLow) ? m.endLow : vdd);
  const hasDC = Number.isFinite(m.endLow);
  const staticLow = hasDC ? lowOp.ip * vdd : NaN;
  const controlled = Math.LN2 * p.r * cl;
  const output =
    point.unique || point.kind === "ceiling" ? fixedY : formatRoot(point);
  const current = nonzero(op.net);
  const level = (v: number) => (!m.valid ? "X" : logic(v, vdd, m.vil, m.vih));
  const rest = restore(q, vin, p.y0, cl, p.duration);
  const actual = (ctx: Ctx): Operating =>
    ctx.plot === "节点恢复" ? rest.points[ctx.index] : { x: vin, y, ...op };
  const stage = (ctx: Ctx) => cascade(q, actual(ctx).y, p.noise, m);
  const sampleX = ordered([...grid(0, vdd, 161), point.lo, point.hi, y]);
  const branchSamples = sampleX.map((v) => branches(q, vin, v));
  const curve = sweepVTC(q, 181, [vin]),
    v = curve.x;
  const examples = regions.map((region) => {
    const hits = v.filter((_, index) => curve.states[index] === region);
    return hits[Math.floor(hits.length / 2)];
  });
  const curveGroup = p.overlay
    ? comparison(p, v).filter((i) => i.topo !== topo)
    : [];
  const overlays = (key: "ip" | "y"): Trace[] =>
    curveGroup.map((z) =>
      dash(topologies[z.topo], z[key], colors[z.topo], "Y"),
    );
  const yStart = Number.isFinite(point.lo) ? point.lo : y;
  const time = rest.points.map((v) => v.t);
  const iPlot: Graph = {
    title: "电流交点",
    x: sampleX,
    unit: "A",
    xUnit: "V",
    cursor: y,
    key: "cursorY",
    lines: [
      trace(
        "I↑",
        branchSamples.map((s) => s.ip),
        gold,
        "up",
      ),
      trace(
        q.gl ? "I↓ + IL" : "I↓",
        branchSamples.map((s) => s.in + s.il),
        mint,
        "down",
      ),
    ],
    markers: [
      { x: yStart, label: point.unique ? "工作点" : "下界", color: blue },
      ...(!point.unique ? [{ x: point.hi, label: "上界", color: blue }] : []),
      ...(p.probe ? [{ x: p.y0, key: "y0", label: "Y₀", color: violet }] : []),
    ],
    bands: point.unique ? [] : [{ from: point.lo, to: point.hi, color: blue }],
    caption: "横轴为 Y。拖动探针改变 Y₀，点击交点回到直流工作点。",
  };
  const regionsByVin = [0, vdd];
  for (let j = 1; j < v.length; j++)
    if (curve.states[j] !== curve.states[j - 1]) regionsByVin.push(v[j]);
  const bands = ordered(regionsByVin);
  const kneeLabels = Number.isFinite(m.vm)
    ? [{ x: m.vm, label: "VM", color: blue }]
    : [];
  const markers = m.valid
    ? [
        { x: m.vil, label: "VIL", color: gold },
        ...kneeLabels,
        { x: m.vih, label: "VIH", color: gold },
        { y: m.vol, label: "VOL", color: mint },
        { y: m.voh, label: "VOH", color: mint },
      ]
    : kneeLabels;
  const tangent = (x: number, start: number, y: number) =>
    Math.abs(x - start) <= vdd * 0.095 ? y + start - x : NaN;
  const guide = curveGroup.length
    ? []
    : [
        dash("Y = Vin", v, dim, "Vin"),
        ...(m.valid
          ? [
              dash(
                "−1 切线",
                v.map((x) =>
                  x === m.vm
                    ? NaN
                    : x < m.vm
                      ? tangent(x, m.vil, m.yIL)
                      : tangent(x, m.vih, m.yIH),
                ),
                gold,
                "Y",
              ),
            ]
          : []),
      ];
  const vtcPlot: Graph = {
    title: "VTC",
    x: v,
    unit: "V",
    xUnit: "V",
    key: "vin",
    yMin: 0,
    yMax: vdd,
    lines: [trace("Y", curve.y, blue, "Y"), ...overlays("y"), ...guide],
    markers,
    bands: [
      ...(m.valid ? [{ from: m.vil, to: m.vih, color: gold }] : []),
      ...(topo === 3 && !p.overlay
        ? bands
            .slice(1)
            .map((to, j) => ({
              from: bands[j],
              to,
              color: j % 2 ? blue : "#263445",
            }))
        : []),
    ],
    caption: m.valid
      ? "横轴为 Vin。金色区间内的输入无法保证下一级电平。"
      : "横轴为 Vin。双截止处留白，双饱和的合法输出画为竖线。",
  };
  const staticPlot: Graph = {
    title: "静态电流",
    x: v,
    key: "vin",
    unit: "A",
    xUnit: "V",
    lines: [trace("IDD", curve.ip, gold, "up"), ...overlays("ip")],
    markers: kneeLabels,
    caption: "每个 Vin 都先求直流平衡。静态功耗为 VDD × IDD。",
  };
  const restorePlot: Graph = {
    title: "节点恢复",
    x: time,
    unit: "V",
    xUnit: "s",
    play: true,
    cursor: 0,
    lines: [
      trace(
        "Y",
        rest.points.map((v) => v.y),
        blue,
        "Y",
      ),
    ],
    markers: [{ y: fixedY, label: "平衡", color: mint }],
    yMin: 0,
    yMax: vdd,
    events: [
      ...time.filter(
        (_, i) => i % Math.max(1, Math.floor(time.length / 8)) === 0,
      ),
    ],
    caption:
      "从 Y₀ = " +
      volts(p.y0) +
      " 释放。输入保持不变，按上下支路净电流对 Cᵧ 积分。",
  };
  const ratio = ratioForVM({ ...q, vt: op.n.vth, vtp: op.up?.vth }, p.target);
  const canFit =
    topo === 3 &&
    !q.gl &&
    Number.isFinite(ratio) &&
    ratio >= 0.25 &&
    ratio <= 8;
  const boundary =
    point.kind === "plateau"
      ? "双饱和，允许 " + formatRoot(point) + "，探针保留原电压。"
      : point.kind === "floating"
        ? "上下管均截止，Y 浮置。电压由初值与漏电决定。"
        : point.kind === "ceiling"
          ? "高电平按从低端充电到截止计算。更高的初值可被保留。"
          : "";
  const linkValues = {
    vdd,
    vt: q.vt,
    vtp: q.vtp!,
    bn: q.bn,
    bp: q.bp,
    lambda: p.lambda,
  };
  const storedValues = {
    ...linkValues,
    vt: branches(q, 0, 0).n.vth,
    vtp: branches(q, 0, 0).up?.vth ?? q.vtp!,
  };
  const metadata = {
    ...linkValues,
    cl,
    topo,
    r: p.r,
    wn: p.wn,
    wp: p.wp,
    muN: p.muN,
    muP: p.muP,
    gamma: q.gamma ?? 0,
    vbn: q.vbn ?? 0,
    bpBias: q.bpBias ?? 0,
    gl: q.gl ?? 0,
    vtLoad: q.vtLoad!,
    mode: 1,
    parasitic: 0,
  };
  const cmosNote =
    "复制互补反相器的供电、有效阈值、两种 β 与 λ。移除外部直流负载。";
  const network = inverterCircuit(q, vin, y, cl, p.wn, p.wp);
  const metrics: Metric[] =
    topo === 3 || noise
      ? [
          ["翻转 VM", m.vm, "V", "Vin"],
          ["直流 Y", output, "V", "Y"],
          ["低裕度 NML", m.nml, "V", "down"],
          ["高裕度 NMH", m.nmh, "V", "up"],
          ["VIL", m.vil, "V", "Vin"],
          ["VIH", m.vih, "V", "Vin"],
          ["VOL", m.vol, "V", "Y"],
          ["VOH", m.voh, "V", "Y"],
          ["静态功耗", staticOp.ip * vdd, "W", "up"],
          ["Wp / Wn", p.wp / p.wn, "倍", "up"],
        ]
      : [
          ["直流 Y", output, "V", "Y"],
          ["低电平 VOL", m.endLow, "V", "down"],
          ["输出低时功耗", staticLow, "W", "up"],
          topo === 0
            ? ["RC 半幅延时", controlled, "s", "C"]
            : ["高电平 VOH", m.endHigh, "V", "up"],
          ["VIL", m.vil, "V", "Vin"],
          ["VIH", m.vih, "V", "Vin"],
          ["NML", m.nml, "V", "down"],
          ["NMH", m.nmh, "V", "up"],
          ["低态 IDD", hasDC ? lowOp.ip : NaN, "A", "up"],
        ];
  if (budget)
    metrics.unshift(
      [
        "设计约束",
        budget.ok ? "通过" : "未通过",
        "",
        "Y",
        budget.ok ? "ok" : "bad",
      ],
      ["端点最大功耗", budget.worstPower, "W", "VDD"],
    );
  const formula =
    topo === 0
      ? "Cᵧ dY/dt = (VDD − Y) / R − In" + (q.gl ? " − IL" : "")
      : "Cᵧ dY/dt = I↑ − I↓" + (q.gl ? " − IL" : "") + "   ·   F(Vin, Y) = 0";
  return {
    model: "四端 MOS · 直流 KCL",
    views: noise ? ["两级级联", "单级"] : ["单级", "两级级联"],
    actions: topologies.map((label, t) =>
      action(label, { topo: t }, topo === t),
    ),
    links: [
      {
        label: "释放探针",
        set: { probe: 0 },
        plot: "节点恢复",
        cursor: 0,
        title: "从设定的初始 Y 计算完整恢复曲线",
      },
      send(
        "瞬态",
        "switching",
        metadata,
        "保持本页器件几何、阈值、负载网络、供电与显式 Cᵧ。先关闭额外寄生。",
      ),
      send(
        noise ? "电流工作点" : "噪声与级联",
        noise ? "inverter" : "dc-noise",
        { ...p, probe: 0 },
        "复制当前拓扑及完整偏置，保留原设计。",
      ),
      ...(topo === 3
        ? [
            send("双稳态", "bistable", { ...storedValues, cl }, cmosNote),
            send("SRAM", "sram", storedValues, cmosNote),
            send("一位存储", "one-bit", storedValues, cmosNote),
          ]
        : []),
    ],
    controls: controls(p, noise),
    lead: noise ? ["vin","noise","ratio","fit","conservative"] : undefined,
    metrics,
    plots: noise
      ? [vtcPlot, iPlot, staticPlot, restorePlot]
      : [iPlot, vtcPlot, staticPlot, restorePlot],
    warning: (!m.valid ? m.reason : "") || boundary || undefined,
    extras: (ctx) => (
      <>
        <Aux>
          <button type="button" onClick={() => ctx.set({ vin: 0 })}>
            输入 0
          </button>
          <button type="button" onClick={() => ctx.set({ vin: vdd })}>
            输入 1
          </button>
          <button
            type="button"
            disabled={!Number.isFinite(m.vm)}
            onClick={() => ctx.set({ vin: m.vm })}
          >
            到 VM
          </button>
          {p.probe === 1 && (
            <button type="button" onClick={() => ctx.set({ probe: 0 })}>
              回稳态
            </button>
          )}
        </Aux>
        {topo === 0 && (
          <Aux>
            {[10, 20].map((r) => (
              <button
                key={r}
                type="button"
                aria-pressed={p.r === r * 1e3}
                onClick={() => ctx.set({ vin: vdd, r: r * 1e3 })}
              >
                {r} kΩ · 低态
              </button>
            ))}
          </Aux>
        )}
        {topo === 2 && (
          <Aux>
            {[50, 25].map((bp) => (
              <button
                key={bp}
                type="button"
                aria-pressed={p.bp === bp * 1e-6}
                onClick={() => ctx.set({ vin: vdd, bp: bp * 1e-6 })}
              >
                βp = {bp} μA/V²
              </button>
            ))}
          </Aux>
        )}
        {topo === 3 && (
          <>
            {ctx.plot === "VTC" && (
              <>
                <Aux>
                  {examples.map((x, i) => {
                    const selected =
                      regions[i] === op.n.region + "/" + op.up?.region;
                    return (
                      <button
                        type="button"
                        key={i}
                        title={regionName[i]}
                        disabled={!Number.isFinite(x)}
                        aria-pressed={selected}
                        onClick={() => ctx.set({ vin: x })}
                      >
                        {roman[i]}
                      </button>
                    );
                  })}
                </Aux>
                <p className="st-note">
                  选 A–E 看实际工作区。当前 n {reg(op.n)}，p{" "}
                  {op.up ? reg(op.up) : "—"}。
                </p>
              </>
            )}
            <Aux>
              <button type="button" onClick={() => ctx.set({ ratio: 4 })}>
                β 比 = 4
              </button>
              <button
                type="button"
                disabled={!canFit}
                onClick={() => ctx.set({ ratio, vin: p.target })}
              >
                反解 VM
              </button>
            </Aux>
            <p className="st-note">
              {canFit
                ? "目标 " +
                  volts(p.target) +
                  " 需要 βn/βp = " +
                  scalar(ratio, 4) +
                  "。"
                : q.gl || p.lambda
                  ? "反解前请关闭直流负载和沟道调制。"
                  : "目标须在两管阈值之间，β 比限 0.25 至 8。"}{" "}
              当前 Wp/Wn = {scalar(p.wp / p.wn, 4)}。
            </p>
          </>
        )}
        {budget && (
          <p className="st-note">
            {budget.ok
              ? "两侧裕量与功耗均通过。"
              : budget.failures.join("，") + "。"}{" "}
            输入 0、1 时分别消耗 {fmt(budget.ph, "W")}、{fmt(budget.pl, "W")}。
          </p>
        )}
        {ctx.view === "两级级联" && m.valid && (
          <>
            <Aux>
              {[false, true].map((high) => {
                const eps = Math.min(
                  0.02 * vdd,
                  (m.vih - m.vil) / 4,
                  m.nml / 2,
                  m.nmh / 2,
                );
                const vin = high ? 0 : vdd;
                const boundary = high ? m.vih - m.endHigh : m.vil - m.endLow;
                return [-1, 1].map((sign) => (
                  <button
                    type="button"
                    key={String(high) + sign}
                    onClick={() =>
                      ctx.set({
                        vin,
                        noise: boundary + (high ? -1 : 1) * sign * eps,
                      })
                    }
                  >
                    {high ? "高" : "低"}态{sign < 0 ? "界内" : "越界"}
                  </button>
                ));
              })}
            </Aux>
            <p className="st-note">
              以一级端点为起点，将二级输入移到 VIL 或 VIH
              两侧。越界时是否仍能恢复，取决于实际 VTC。
            </p>
          </>
        )}
        {ctx.view === "两级级联" && stage(ctx).level === "越轨" && (
          <p className="st-note">叠加后超出电源轨，已停用二级强反型解。</p>
        )}
      </>
    ),
    formula,
    terms: {
      Cᵧ: "C",
      Y: "Y",
      VDD: "VDD",
      "I↑": "up",
      "I↓": "down",
      IL: "gl",
      In: "down",
      Vin: "Vin",
      R: "up",
    },
    steps: [
      "电容净注入 = " +
        fmt(op.ip, "A") +
        " − " +
        fmt(op.in, "A") +
        (q.gl ? " − " + fmt(op.il, "A") : "") +
        " = " +
        fmt(current, "A") +
        "。" +
        (current > 0
          ? "Y 上升。"
          : current < 0
            ? "Y 下降。"
            : "节点已达到平衡。"),
      topo === 0
        ? "若低态 NMOS 在线性区，解 (VDD − Y)/R = βn[(Vin − VTn)Y − Y²/2]。实际低态为" +
          reg(lowOp.n) +
          "区。半幅时间 ln(2)·R·Cᵧ 另按零电压起充。"
        : topo === 1
          ? "负载栅漏均接 VDD，源接 Y。没有外载时，强反型充电上限满足 Y = VDD − VT,L(Y)，体端保持接地。"
          : topo === 2
            ? "上管栅极固定接地。输出低时仍有 " +
              fmt(lowOp.ip, "A") +
              " 竞争电流，必须联立两支的实际工作区。"
            : "双饱和且没有 λ 与直流外载时，VM = (VDD − |VTp| + √(βn/βp)·VTn)/(1 + √(βn/βp))。其余情况对 F(Vin, Vin) 求根。",
      "斜率 −Fᵥᵢₙ/Fᵧ = −1 给出输入边界。" +
        (m.valid
          ? "f(VIL) = " +
            volts(m.yIL, 4) +
            "，f(VIH) = " +
            volts(m.yIH, 4) +
            "。"
          : m.reason),
      "本次取" +
        (p.conservative ? "保守输出 f(VIL)、f(VIH)" : "输入端点 f(0)、f(VDD)") +
        "。NML = VIL − VOL，NMH = VOH − VIH。只有满足级联条件才报告裕量。",
      "Cᵧ 不进入静态方程。释放探针后积分 Cᵧ·dY/dt，步长减半时最大电压差为 " +
        fmt(rest.maxError, "V") +
        "。",
    ],
    insight:
      topo === 0
        ? "增大 R 通常可压低 VOL 和静态电流，同时延长上拉时间。"
        : topo === 1
          ? "体端固定接地。Y 升高会加大反偏，降低强反型充电上限。"
          : topo === 2
            ? "减弱常导通上管可以降低竞争电流和 VOL，也会拖慢输出上升。"
            : "两级级联时，进入不确定区只意味着失去保证。实际输出仍由二级 VTC 决定。",
    probe: (ctx) => {
      const a = actual(ctx);
      return [
        ["Vin", a.x, "V", "Vin"],
        ["Y", a.y, "V", "Y"],
        ["I↑", nonzero(a.ip), "A", "up"],
        ["I↓", nonzero(a.in), "A", "down"],
        ["净注入", nonzero(a.net), "A", "C"],
      ];
    },
    details: (ctx) => (
      <>
        <DataTable
          labels={["器件", "G", "D", "S", "B", "W/L"]}
          rows={network.devices.map((t) => [
            t.id,
            t.g,
            t.d,
            t.s,
            t.b,
            scalar(t.wl),
          ])}
        />
        <DataTable
          labels={["节点", "初值", "显式 C"]}
          rows={network.nodes
            .filter((n) => n.id === "Y" || n.id === "Vin")
            .map((n) => [n.id, volts(n.initial), fmt(n.c, "F")])}
        />
        <DataTable
          labels={["工作点", "Vin", "Y", "斜率"]}
          rows={[
            [
              "当前平衡",
              volts(vin, 4),
              formatRoot(point),
              Number.isFinite(staticOp.slope)
                ? scalar(staticOp.slope, 4)
                : point.kind === "plateau"
                  ? "竖直段"
                  : "未定义",
            ],
            ...(m.valid
              ? [
                  ["VIL", volts(m.vil, 4), volts(m.yIL, 4), "−1"],
                  ["VIH", volts(m.vih, 4), volts(m.yIH, 4), "−1"],
                ]
              : []),
          ]}
        />
        {topo === 3 && (
          <p>
            按实际端电压判区。NMOS 导通时 Y ≥ Vin − VTn 饱和，PMOS 导通时 Y ≤
            Vin + |VTp| 饱和。等号计入饱和支路。PMOS 以正的 VSG、VSD 和 |VTp|
            表示。
          </p>
        )}
        {ctx.view === "两级级联" && (
          <p>
            二级输入 {volts(stage(ctx).nextInput)}，输出{" "}
            {formatRoot(stage(ctx).output)}。
          </p>
        )}
      </>
    ),
    width: 704,
    height: 296,
    diagram: (ctx) => {
      const s = actual(ctx),
        b = branches(q, vin, s.y),
        next = stage(ctx);
      const automatic = ctx.plot === "节点恢复" || !p.probe;
      const state = regions.indexOf(b.n.region + "/" + b.up?.region);
      const badge = point.kind === "floating" ? "Z · 保留" : level(s.y);
      const upperN = topo === 1;
      const upperGate = upperN ? vdd - s.y : topo === 3 ? vdd - vin : vdd;
      return (
        <InverterDrawing
          ctx={ctx}
          q={q}
          op={s}
          cl={cl}
          automatic={automatic}
          level={badge}
          vague={point.kind === "floating"}
          inputAction={() => ctx.set({ vin: vin === 0 ? vdd : 0 })}
          outputAction={() => ctx.set({ probe: +!p.probe })}
          tail={
            ctx.view === "两级级联" ? (
              <NoiseStage
                ctx={ctx}
                noise={p.noise}
                input={next.nextInput}
                output={next.output}
                level={next.level}
                correct={next.correct}
              />
            ) : (
              <>
                <VoltageHandle
                  x={500}
                  y={60}
                  height={175}
                  value={s.y}
                  vdd={vdd}
                  label="Y"
                  id="Y"
                  marks={[point.lo, point.hi]}
                  set={(y0) => {
                    ctx.set({ y0 });
                    if (ctx.plot === "节点恢复") ctx.seek(0);
                  }}
                />
                <Group id="up">
                  <T x={610} y={52} color={gold} bold>
                    {b.up
                      ? (upperN ? "ML" : "Mp") + " · " + reg(b.up)
                      : "R · " + fmt(p.r, "Ω")}
                  </T>
                  <T x={610} y={75} size={13} color={dim}>
                    {b.up
                      ? (upperN ? "VGS " : "VSG ") + volts(upperGate)
                      : "压降 " + volts(vdd - s.y)}
                  </T>
                  {b.up && (
                    <>
                      <T x={610} y={94} size={13} color={dim}>
                        {upperN ? "VDS " : "VSD "}
                        {volts(vdd - s.y)}
                      </T>
                      <T x={610} y={113} size={13} color={dim}>
                        u {volts(b.up.u)}
                      </T>
                    </>
                  )}
                </Group>
                <Wire d="M551 145H666" color="#354558" />
                <Group id="down">
                  <T x={610} y={174} color={mint} bold>
                    Mn · {reg(b.n)}
                  </T>
                  <T x={610} y={197} size={13} color={dim}>
                    VGS {volts(vin)}
                  </T>
                  <T x={610} y={216} size={13} color={dim}>
                    VDS {volts(s.y)}
                  </T>
                  <T x={610} y={235} size={13} color={dim}>
                    u {volts(b.n.u)}
                  </T>
                </Group>
                {topo === 3 && state >= 0 && (
                  <T x={609} y={264} color={blue} size={13}>
                    {roman[state]} · {regionName[state]}
                  </T>
                )}
              </>
            )
          }
        />
      );
    },
  };
}
const inverter: Lesson = {
  id: "inverter",
  title: "四种上拉",
  group: "直流工作点",
  question: "换上拉支路，看交点怎样移动",
  initial,
  adjust,
  solve: (p) => makeDC(p, false),
};
const margins: Lesson = {
  id: "dc-noise",
  title: "噪声与级联",
  group: "直流工作点",
  question: "改变尺寸比，再给第一级叠加噪声",
  initial: { ...initial, topo: 3, vin: 1.8, noise: 0.3, cursorY: 0 },
  adjust,
  solve: (p) => makeDC(p, true),
};
export const inverterChapter: Chapter = {
  code: "05",
  title: "反相器静态特性",
  subtitle: "Inverter DC",
  lessons: [inverter, margins],
};
