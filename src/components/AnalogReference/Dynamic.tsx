import {
  action,
  slider,
  toggle,
  trace,
  blue,
  mint,
  gold,
  red,
  dim,
  violet,
  fmt,
  type Params,
  type Ctx,
  type Graph,
  type Metric,
} from "../../studio/types";
import {
  Wire,
  Mos,
  Supply,
  Source,
  R,
  Cap,
  Gnd,
  T,
  Dot,
  Group,
} from "../../studio/svg";
import {
  referenceLoop,
  loadPulse,
  referenceNoise,
} from "../../analog/reference/dynamics";
import { lab, link, current, voltage, temp, optional, Meter } from "./common";

const eq = () => [
  slider("bgRo", "输出电阻 Rₒ", 1e3, 100e3, "Ω", 100, { log: true }),
  slider("bgLoop", "低频环路增益", 0.1, 100, "倍", 0.1, { log: true }),
  slider("bgPole", "运放极点 fₐ", 1e3, 1e6, "Hz", 1e3, { log: true }),
  slider("bgPar", "固有电容 Cₚ", 0.2e-12, 50e-12, "F", 0.1e-12, { log: true }),
  slider("bgCopyGm", "旁支 gₘ₆", 20e-6, 500e-6, "S", 1e-6, { log: true }),
];
const bypass = (p: Params) => [
  toggle("bgBypass", "接入旁路"),
  ...(p.bgBypass
    ? [slider("bgCL", "旁路电容 Cᵦ", 1e-12, 1e-9, "F", 1e-12, { log: true })]
    : []),
];
const presets = (p: Params) => [
  action("断开旁路", { bgBypass: 0 }, !p.bgBypass),
  action(
    "并联 22 pF",
    { bgBypass: 1, bgCL: 22e-12 },
    !!p.bgBypass && p.bgCL === 22e-12,
  ),
  action(
    "并联 220 pF",
    { bgBypass: 1, bgCL: 220e-12 },
    !!p.bgBypass && p.bgCL === 220e-12,
  ),
];
const jumps = [link("带隙电路", "ref-band"), link("直流误差", "ref-error")];
const terms = {
  Rₒ: "bgRo",
  τₐ: "bgPole",
  CΣ: "bgBypass",
  "L₀": "bgLoop",
  Vₚ: "bgLoad",
  "gₘ₆": "bgCopyGm",
  Sₚ: "bgEn",
  Rₚ: "bgR",
  fₗ: "noiseL",
  fₕ: "noiseH",
  Zₚ: "bgRo",
};
const names = ["Rₒ", "R 检测", "运放白噪声", "运放 1/f"];
const colors = [blue, gold, mint, violet];
const keys = ["bgRo", "bgR", "bgEn", "bgCorner"];
type Response = ReturnType<typeof referenceLoop>;
type Pulse = ReturnType<typeof loadPulse>;
type Spectrum = ReturnType<typeof referenceNoise>;
function SmallSignal({
  p,
  m,
  d,
  ctx,
  n,
}: {
  p: Params;
  m: Response;
  d: Pulse;
  ctx: Ctx;
  n?: Spectrum;
}) {
  const time = ctx.plot === "栅压扰动" || ctx.plot === "旁支电流";
  const i = time
    ? Math.min(ctx.index, d.t.length - 1)
    : Math.max(0, d.vp.indexOf(Math.min(...d.vp)));
  const on = !!p.bgBypass,
    ok = m.valid,
    rev = !!p.bgReverse,
    noise = !!n;
  const c = ok ? mint : red;
  const label = noise
    ? "总噪声 RMS"
    : time
      ? "ΔVₚ · " + fmt(d.t[i], "s", 3)
      : "ΔVₚ · 最大负偏";
  const value = noise ? n?.rms : d.vp[i];
  const load = noise ? 0 : d.input[i];
  const last = noise ? (n?.rms ?? NaN) * p.bgCopyGm : d.coupled[i];
  return (
    <>
      <Group id={noise ? "bgEn" : "bgPole"} title="检测放大器 · 等效单极点">
        <path
          d="M67 69L154 114L67 159Z"
          fill="#102035"
          stroke={c}
          strokeWidth={1.8}
        />
        <T x={79} y={94} color={c} size={20}>
          {rev ? "+" : "−"}
        </T>
        <T x={79} y={134} color={c} size={20}>
          {rev ? "−" : "+"}
        </T>
        <T x={105} y={114} color={c}>
          A(s)
        </T>
      </Group>
      <Wire d="M67 94H42V106" />
      <Gnd x={42} y={106} />
      <Wire d="M154 114H175" />
      <R x={207} y={114} horizontal label="Rₒ" id="bgRo" color={blue} />
      <Wire d="M239 114H516" color={c} id="bgLoad" />
      <Dot x={274} y={114} id={noise ? "bgRo" : "bgLoad"} color={c} />
      <Dot x={364} y={114} id="bgPar" color={c} />
      <Wire
        d="M274 114V163M274 227V247"
        color={noise ? blue : gold}
        id={noise ? "bgRo" : "bgLoad"}
      />
      <Source
        x={274}
        y={195}
        id={noise ? "bgRo" : "bgLoad"}
        color={noise ? blue : gold}
      />
      <Gnd x={274} y={247} />
      <T
        x={249}
        y={195}
        size={13}
        color={noise ? blue : gold}
        anchor="end"
        id={noise ? "bgRo" : "bgLoad"}
      >
        {noise ? "iₙ · Rₒ" : "iₓ"}
      </T>
      {!noise && (
        <T x={249} y={217} size={13} anchor="end" color={gold} id="bgLoad">
          {current(load)}
        </T>
      )}
      <Wire d="M364 114V163M364 227V247" id="bgPar" />
      <Cap x={364} y={195} label="Cₚ" id="bgPar" />
      <Gnd x={364} y={247} />
      {on && <Dot x={454} y={114} id="bgCL" color={c} />}
      <Wire
        d="M454 114V125L454 134M454 156V163M454 227V247"
        color={on ? mint : dim}
        dash={!on}
      />
      <Group
        id="bgBypass"
        title={on ? "断开旁路" : "接通旁路"}
        onClick={() => ctx.set({ bgBypass: +!on })}
      >
        <rect x={429} y={119} width={49} height={51} fill="transparent" />
        <path
          d={on ? "M454 134V156" : "M454 156L438 135"}
          stroke={on ? mint : dim}
          strokeWidth={2.3}
        />
        <Dot x={454} y={134} color={on ? mint : dim} />
        <Dot x={454} y={156} color={on ? mint : dim} />
      </Group>
      <Cap
        x={454}
        y={195}
        label="Cᵦ"
        id={on ? "bgCL" : "bgBypass"}
        color={on ? mint : dim}
      />
      <Gnd x={454} y={247} />
      <T x={454} y={92} color={c} bold id="bgLoad">
        P
      </T>
      <Meter
        x={343}
        y={39}
        center
        label={label}
        value={ok && value !== undefined ? voltage(value) : "—"}
        id={noise ? "bgEn" : "bgLoad"}
        color={c}
      />
      <Meter
        x={113}
        y={199}
        center
        label="低频环路增益 L₀"
        value={fmt(p.bgLoop, "倍")}
        id="bgLoop"
        color={mint}
      />
      <Supply x={558} y={60} />
      <Wire d="M558 60V82" />
      <Mos
        x={558}
        y={114}
        p
        name="M4"
        id="bgR"
        color={blue}
        current={ok ? m.g.i4 : 0}
      />
      <Wire d="M558 146V167M558 231V247" color={blue} />
      <R x={558} y={199} id="bgR" label="Rₚ" color={blue} />
      <Gnd x={558} y={247} />
      <Dot x={558} y={156} color={blue} id="bgR" />
      <Wire d="M558 156H526V294H20V134H67" color={blue} id="bgR" />
      <T x={274} y={277} color={blue} size={13} id="bgR">
        Y − X · 小信号取样
      </T>
      <Supply x={685} y={60} />
      <Wire d="M685 60V82" />
      <Mos x={685} y={114} p gate="P" name="M6" id="bgCopyGm" color={gold} />
      <Wire
        d="M685 146V199"
        color={gold}
        flow={ok && last ? last : 0}
        id="bgCopyGm"
      />
      {(!ok || !last) && <path d="M679 198H691L685 205Z" fill={gold} />}
      <Meter
        x={683}
        y={232}
        center
        label={noise ? "i₆ · RMS" : "ΔI₆"}
        value={ok ? current(last) : "—"}
        id="bgCopyGm"
        color={gold}
      />
    </>
  );
}
function bodePlots(m: Response): Graph[] {
  const base = { x: m.f, xUnit: "Hz", log: true };
  const marks = m.loop.gainCrossovers.map((x) => ({
    x,
    label: "|L| = 1",
    color: mint,
    focus: "bgLoop",
  }));
  const masked = (v: number[]) => (m.g.coreValid ? v : v.map(() => NaN));
  return [
    {
      ...base,
      title: "输出阻抗",
      unit: "Ω",
      lines: [trace("|Zₚ|", masked(m.z), gold, "bgRo")],
      caption: "P 对负载的闭环输出阻抗。中频可能出现峰值。",
    },
    {
      ...base,
      title: "环路增益",
      unit: "dB",
      lines: [trace("|L|", masked(m.loop.loop.mag), mint, "bgLoop")],
      markers: marks,
      caption: "环路返回比的幅值。低频负反馈采用正 L₀。",
    },
    {
      ...base,
      title: "环路相位",
      unit: "°",
      lines: [trace("∠L", masked(m.loop.loop.angle), violet, "bgPole")],
      markers: marks,
      caption: "在交越处比较相位与 −180°。",
    },
  ];
}
function warning(m: Response) {
  return (
    m.g.coreReason ||
    (!m.loop.stable
      ? "偏置环路" + m.loop.status + "，停止计算纹波和积分噪声。"
      : !m.loop.gainCrossovers.length
        ? "当前频段没有 0 dB 交越，PM 无定义。"
        : "")
  );
}
const explain =
  "采用第 10 章的环路求解器。把检测结的共模变化约去，Rₚ = 1/G，等效 L₀ 与 fₐ 单独设置，未与直流失调实验的 A 绑定。";
export const loadLesson = lab({
  id: "ref-load",
  title: "负载串扰",
  group: "基准精度",
  question: "接入旁路，比较栅压纹波与恢复时间",
  solve(p) {
    const m = referenceLoop(p),
      d = loadPulse(p, m),
      n = referenceNoise(p, m);
    const i = Math.max(0, d.vp.indexOf(Math.min(...d.vp)));
    const common = {
      x: d.t,
      xUnit: "s",
      events: d.events,
      play: true,
      cursor: d.t[i],
      markers: [
        { x: p.bgWidth, label: "负载撤去", color: gold, focus: "bgWidth" },
      ],
    };
    return {
      model: "Fig. 12.26 · 小信号等效",
      width: 760,
      height: 313,
      controls: [
        ...bypass(p),
        slider("bgLoad", "负载等效脉冲", 0.02e-6, 5e-6, "A", 0.01e-6, {
          log: true,
        }),
        slider("bgWidth", "脉冲宽度", 0.02e-6, 20e-6, "s", 0.01e-6, {
          log: true,
        }),
        eq()[0],
        ...optional(...eq().slice(1)),
      ],
      actions: presets(p),
      metrics: [
        ["ΔVₚ 峰峰", d.pp, "V", "bgBypass"],
        ["撤载后恢复", d.recovery, "s", "bgWidth"],
        ["邻支峰值", d.peak * p.bgCopyGm, "A", "bgCopyGm"],
        [
          "偏置环 PM",
          m.valid ? m.loop.pm : null,
          "°",
          "bgLoop",
          m.valid && m.loop.pm < 35 ? "warn" : undefined,
        ],
        ["P 噪声 RMS", n.rms, "V", "bgBypass"],
        ["P 总电容", m.cap, "F", "bgPar"],
        ["交越频率", m.valid ? m.loop.gx : null, "Hz", "bgLoop"],
        ["直流 |Zₚ|", m.valid ? p.bgRo / (1 + p.bgLoop) : null, "Ω", "bgRo"],
      ],
      plots: [
        {
          ...common,
          title: "栅压扰动",
          unit: "V",
          lines: [trace("ΔVₚ", d.vp, mint, "bgBypass")],
          caption: "正脉冲从 P 抽走电流。恢复指撤载后留在峰值 ±1% 内的时间。",
        },
        {
          ...common,
          title: "旁支电流",
          unit: "A",
          lines: [
            { ...trace("抽取 iₓ", d.input, gold, "bgLoad"), step: true },
            trace("ΔI₆", d.coupled, mint, "bgCopyGm"),
          ],
          caption: "旁支 M6 与 M4 共用 P，纵轴为电流增量。",
        },
        ...bodePlots(m),
      ],
      diagram: (ctx) => <SmallSignal p={p} m={m} d={d} ctx={ctx} />,
      formula: "Zₚ = Rₒ(1+sτₐ) / [(1+sτₐ)(1+sRₒCΣ) + L₀]",
      terms,
      warning:
        warning(m) ||
        (d.large
          ? "栅压变化超过过驱动的 20%，小信号结果仅供估算。"
          : undefined),
      steps: [
        "相邻支路经寄生耦合在 P 抽取电流 iₓ。这是折算到栅节点的脉冲，旁支电流按 ΔI₆ ≈ −gₘ₆ ΔVₚ 计算。",
        "CΣ = Cₚ + Cᵦ。对 P 写 KCL，运放内部极点 τₐ = 1/(2π fₐ)，得到上式。直流反馈把输出电阻降至 Rₒ/(1+L₀)。",
        explain,
        "把两次错开一个脉宽的单位阶跃响应相减，得到 ΔVₚ。" +
          (m.valid
            ? "当前峰峰值 " +
              voltage(d.pp) +
              "，1% 恢复用时 " +
              fmt(d.recovery, "s") +
              "。"
            : ""),
      ],
      insight:
        "旁路会再引入一个极点。高频即使衰减，环路仍可能出现振铃，需同时检查相位裕度和恢复时间。",
      links: [link("比较积分噪声", "ref-noise"), ...jumps],
    };
  },
});

export const noiseLesson = lab({
  id: "ref-noise",
  title: "旁路与噪声",
  group: "基准精度",
  question: "改变积分上限，谁在主导噪声？",
  solve(p) {
    const m = referenceLoop(p),
      d = loadPulse(p, m),
      n = referenceNoise(p, m);
    const parts = n.report.contributions;
    const high = parts.reduce(
      (j, row, i) => (row.variance > parts[j].variance ? i : j),
      0,
    );
    const detail: Metric[] = parts.map((o, i) => [
      names[i],
      n.good ? Math.sqrt(o.variance) : null,
      "V",
      keys[i],
    ]);
    return {
      model: "第 7 章 · 单边噪声谱",
      width: 760,
      height: 313,
      actions: presets(p),
      controls: [
        ...bypass(p),
        slider("noiseL", "积分下限", 1, 1e6, "Hz", 1, { log: true }),
        slider("noiseH", "积分上限", 10, 1e9, "Hz", 10, { log: true }),
        slider("bgEn", "运放白噪声", 1e-9, 100e-9, "V/√Hz", 1e-9, {
          log: true,
        }),
        slider("bgCorner", "1/f 转角", 1, 1e5, "Hz", 1, { log: true }),
        ...optional(temp, ...eq()),
      ],
      metrics: [
        ["P 噪声 RMS", n.rms, "V", "bgEn"],
        ["旁支电流 RMS", p.bgCopyGm * n.rms, "A", "bgCopyGm"],
        ["主要贡献", n.good ? names[high] : null, "", keys[high]],
        ["方差占比", n.good ? parts[high].share * 100 : null, "%", keys[high]],
        ...detail,
      ],
      plots: [
        {
          title: "总噪声",
          x: n.f,
          xUnit: "Hz",
          log: true,
          unit: "V/√Hz",
          lines: [trace("P · 单边谱", n.asd, mint, "bgBypass")],
          caption: "纵轴为幅度谱密度，平方后按 Hz 积分得到方差。",
        },
        {
          title: "源贡献",
          x: n.f,
          xUnit: "Hz",
          log: true,
          unit: "V/√Hz",
          lines: names.map((name, i) =>
            trace(name, n.curves[i], colors[i], keys[i]),
          ),
          caption: "各源均已折算到 P。白噪声与 1/f 假设互不相关。",
        },
        ...bodePlots(m),
      ],
      diagram: (ctx) => <SmallSignal p={p} m={m} d={d} ctx={ctx} n={n} />,
      warning:
        warning(m) ||
        (!n.good ? "积分频带无效，需满足 0 < 下限 < 上限。" : undefined),
      formula: "Vₚ,rms = √∫[fₗ,fₕ] Sₚ(f) df　·　I₆,rms = gₘ₆ Vₚ,rms",
      terms,
      steps: [
        "Rₒ 的诺顿电流噪声密度为 4kBT/Rₒ，经 |Zₚ|² 折算到 P。图中 iₙ 与 Rₒ 的戴维南等效互换后共用该传递函数。",
        "Rₚ 的热噪声为 4kBT Rₚ。运放输入噪声为 eₙ²(1 + fc/f)。两者均按误差输入至 P 的闭环增益幅度平方折算。" +
          explain,
        "调用第 7 章的单边谱与分段幂律积分算法。先对互不相关的功率谱求和，再积分并开方。" +
          (n.good
            ? "当前 " +
              fmt(p.noiseL, "Hz") +
              " 至 " +
              fmt(p.noiseH, "Hz") +
              " 内得到 " +
              voltage(n.rms) +
              "。"
            : ""),
        "检测支路仅含等效电阻，未计双极器件散粒噪声、镜像本征噪声与相关项。旁支只传递栅压扰动。",
      ],
      insight:
        "旁路改写的是噪声传递函数。若积分带覆盖共振峰，增加电容未必降低整带 RMS。",
      links: [
        link("回到负载脉冲", "ref-load"),
        link("看精度结构", "ref-precision"),
        ...jumps,
      ],
    };
  },
});
