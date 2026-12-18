import type { Params, FrequencyPatch } from "./frequency";
import type { Complex, BodeResponse } from "./math";
export type Chapter = "frequency" | "noise" | "feedback";
export const labs: Record<Chapter, string[][]> = {
  frequency: [
    [
      "pz",
      "Pole & Zero",
      "零极点工作台",
      "gain asym",
      "H(s) = ∏ Zᵢ(s) / ∏ Pⱼ(s)",
      "左半平面极点在高频贡献 −20 dB/dec 和 −90°。右半平面零点也滞后 90°。用同频全通预设观察相位。原点因子直接按 s/ω 求值，增益旋钮为比例系数。",
    ],
    [
      "rc",
      "RC Network",
      "RC 低通与高通",
      "high rd cl",
      "H(s) = 1 / (1 + sRC)",
      "低通输出取电容两端，高通取电阻两端。高通直流增益为零，截止点以通带定义。",
    ],
    [
      "miller",
      "Miller Effect",
      "米勒效应",
      "local gd rs rd",
      "Cᵢ = C(1 − Aᵥ)   ·   Cₒ = C(1 − 1/Aᵥ)",
      "局部增益随频率变化时等效导纳为 sC[1−Aᵥ(s)]。负增益放大输入电容，跟随器自举降低输入电容，共源共栅限制局部摆幅。",
    ],
    [
      "cs",
      "Common Source",
      "共源级",
      "method gm ro rd rs gs gd dbCap cl",
      "A(s) = −gₘR(1 − sCgd/gₘ) / (1 + bs + as²)",
      "令输出短路，gₘvᵍ 与 sCgd vᵍ 抵消得到右半平面零点。R = RD ∥ rₒ，Co = Cdb + CL。只有 b² ≫ 4a 时两极点才接近 1/b 与 b/a。RS 表示信号源电阻。",
    ],
    [
      "sf",
      "Source Follower",
      "源极跟随器",
      "gm rs gs gd cl",
      "A(s) = (gₘ + sCgs) / D(s)",
      "漏极交流接地。Cgd 直接加载输入，Cgs 两端同向摆动并形成左半平面零点。简化 Zout 忽略 Cgd、CL 和体效应，RS > 1/gₘ 时呈感性，带容性负载可能振铃。",
    ],
    [
      "cg",
      "Common Gate",
      "共栅级",
      "gm gmb rd rs gs sb gd dbCap cl",
      "A₀ = GRD / (1 + GRS)   ·   G = gₘ + gₘᵦ",
      "栅极交流接地，Cgd 只并入输出电容。忽略 rₒ，源端和漏端分别产生一个极点。",
    ],
    [
      "cas",
      "Cascode",
      "共源共栅",
      "approx gm gm2 gmb ro ro2 rd rs gs gd dbCap cl",
      "Cᵢ ≈ Cgs + Cgd[1 + gₘ₁/(gₘ₂ + gₘᵦ₂)]",
      "上管共栅输入阻抗较低，限制 X 摆幅。精确档解 G、X、Y 三节点，保留下管 Cgd 前馈。两管寄生参数取相同值。",
    ],
    [
      "diff",
      "Differential Pair",
      "差分与共模抑制",
      "mis rss cp gm rd cl",
      "Zss = Rss / (1 + sRssCp)",
      "在第四章的差分网络两端并入 CL。CMRR 的分母取共模转差模增益。完全匹配时抵消，即使共模输出会变。",
    ],
    [
      "ota",
      "Five-Transistor OTA",
      "五管运放",
      "gm gm2 ro ro2 cl cf",
      "A(s) ≈ A₀(1 + s/2ω₂) / [(1 + s/ω₁)(1 + s/ω₂)]",
      "快支路直接到输出，慢支路多经过电流镜节点 F。两支路先按复数相加。镜像修正因子高频趋于 1/2，完整增益仍趋于零。",
    ],
    [
      "gbw",
      "Gain–Bandwidth",
      "增益与带宽",
      "stages gm rd cl",
      "BWₙ / BW₁ = √(2¹⁄ᴺ − 1)",
      "级间无加载，单级 GBW = gₘ/(2πCL)。单位增益频率取实际 0 dB 交点，多级增益带宽积单独计算。",
    ],
  ],
  noise: [
    [
      "stats",
      "Noise Statistics",
      "噪声统计",
      "seed pink rho sigma fs",
      "σ²Σ = σ₁² + σ₂² + 2ρσ₁σ₂",
      "两路等幅高斯样本按相关系数组合。粉红噪声按 1/√f 加权并归一化，最低频点为 fs/N。单边周期图有统计起伏。",
    ],
    [
      "psd",
      "PSD & Integration",
      "谱密度与积分",
      "pink corner rd cl",
      "σ² = ∫ S(f) df",
      "使用单边谱。先加功率谱密度，再对线性频率积分，最后开平方。PSD 用 10 log₁₀，ASD 用 20 log₁₀。",
    ],
    [
      "resistor",
      "Resistor Thermal",
      "电阻热噪声",
      "norton rd",
      "Sv = 4kTR   ·   Si = 4kT / R",
      "开路测量时，诺顿电流乘以 R 转为电压。两种模型的输出电压谱完全相同。",
    ],
    [
      "ktc",
      "kT / C",
      "采样电容",
      "cl rd sample",
      "σ² = (2kT/πC) Δatan(2πfRC)",
      "改变 R 会同时改变谱高和带宽。ADC 初始无噪声，采样时间 t 内仅建立 kT/C 的 1−exp(−2t/RC) 部分。",
    ],
    [
      "mos",
      "MOS Thermal",
      "MOS 管噪声",
      "flickerOn bias gm id ov w l gamma cox K",
      "Si = 4kTγgₘ   ·   Sv = 4kTγ/gₘ",
      "长沟道饱和模型可由偏置反算 gₘ。rₒ 只影响传递，不另加电阻热噪声。",
    ],
    [
      "flicker",
      "Flicker Noise",
      "闪烁噪声",
      "w l K cox gm gamma",
      "S₁∕f = K / (Cox WL f)",
      "固定 W/L 同比放大尺寸会降低闪烁噪声，同时增大栅电容。拐角处热噪声与闪烁噪声谱相等。",
    ],
    [
      "refer",
      "Input-Referred",
      "输入折算与相关性",
      "zs cs inoise rho gm rd cl gamma",
      "Sᵢ = Sₒ / |A(f)|²",
      "输入噪声模型含电压和电流。电流经 Zs = Rs ∥ Cs 转换，交叉项为 2ρ√(Se Si) Re(Zs)。这里不含外部信号源自身热噪声。",
    ],
    [
      "single",
      "Single Stage",
      "单级放大器",
      "amp full gm gm2 gmb ro ro2 rd cl gs gamma w l K cox",
      "Sₒ = Σ |Hᵢ(jω)|² Sᵢ",
      "每支路分别向小信号网络注入 1 A，求输出电压。教材档只保留指定热噪声及电阻共源的 1/f。节点档含有限 rₒ、输入管 1/f 和共栅级内部电容。",
    ],
    [
      "mirrorNoise",
      "Current Mirror",
      "镜像噪声",
      "ratio rb cb gm gamma",
      "τB ≈ (RB + 1/gₘ) CB",
      "参考噪声 PSD 按 N² 放大后低通，输出管按 N 增长。真实 RB 的串联热噪声也通过偏置节点。输出量为电流。",
    ],
    [
      "pairNoise",
      "Differential Pair",
      "差分噪声",
      "mis vid ov tail gm rd rss cp cl gamma K cox w l",
      "Sᵢ ≈ 8kT(γ/gₘ + 1/gₘ²RD) + 2S₁∕f",
      "独立输入管噪声按功率相加。对称零差模时尾源噪声在差分端抵消。小差模信号用 gₘ(1 ± vid/2Vov) 近似跨导调制。",
    ],
    [
      "trade",
      "Noise vs Power",
      "噪声功耗权衡",
      "m id vdd gm rd w l cl cox K gamma",
      "σ → σ / √m   ·   P → mP",
      "固定 L、Vov 与测量频带，ID、W 和 gₘ 按 m 缩放，RD 除以 m。带内输入折算适用此比例，外接 CL 固定时输出带宽会改变。",
    ],
    [
      "enbw",
      "Noise Bandwidth",
      "等效噪声带宽",
      "rd cl",
      "Bₙ = ∫ |H(f)/H(0)|² df",
      "单极点全频带矩形宽度为 πfc/2。逐频折算后积分与输出积分后除以直流增益，通常有不同结果。",
    ],
  ],
  feedback: [
    [
      "loop",
      "Universal Feedback",
      "开环与闭环增益",
      "a b x sign fp multi fp2 dynamic fb",
      "A꜀ₗ = A / (1 + Aβ)    ·    Y = A(X − βY)",
      "从 X 中减去返回量 βY 得到误差 E。把 E 代入 Y = AE，移项得到 (1 + Aβ)Y = AX。在稳定负反馈下，若 Aβ ≫ 1，闭环增益接近 1/β。反转返回符号可观察闭环极点越过虚轴。",
    ],
    [
      "sensitivity",
      "Desensitization",
      "增益灵敏度",
      "a b proc dt dg dr dbeta",
      "δAcl/Acl ≈ δA/(AD) − T δβ/(Dβ)",
      "工艺、gₘ、rₒ 按相对变化相乘，温度用迁移率 T⁻¹·⁵ 示意。微分式只适用于小扰动。反馈系数误差在大环路增益下仍然重要。",
    ],
    [
      "virtual",
      "Virtual Short",
      "虚短与虚地",
      "virtual a b x rail",
      "E = X / (1 + Aβ)",
      "稳定负反馈和高环路增益使输入电位接近。高输入阻抗形成虚断。正端接地的反相结构中负端近似虚地。饱和后需按限幅重算。",
    ],
    [
      "band",
      "Bandwidth Trade-off",
      "带宽与阶跃",
      "a b fp multi fp2",
      "A꜀ₗ = A / (1 + Aβ)",
      "单极点时增益除以 D，带宽乘以 D。多极点通过完整特征多项式求解。阶跃按闭环极点与留数计算。",
    ],
    [
      "linearity",
      "Linearity",
      "线性与谐波",
      "a b x rail",
      "Y = Vₘₐₓ tanh[A(X − βY)/Vₘₐₓ]",
      "每个输入点独立二分求根。THD 采用整周期 1024 点相干采样，累加第 2 至 511 次谐波。静态模型忽略压摆率和动态失真。",
    ],
    [
      "topology",
      "Four Topologies",
      "四种反馈组态",
      "sense ret a b rin rout x",
      "D = 1 + Aβ",
      "按输出检测、输入返回命名。串联混合提高输入阻抗，并联混合降低输入阻抗。电压检测降低输出阻抗，电流检测提高输出阻抗。",
    ],
    [
      "degen",
      "Degeneration",
      "源极退化",
      "gm rs ro gmb rd id ov temp gamma",
      "D = 1 + (gₘ + gₘᵦ)RS + RS/rₒ",
      "复用第三章 D 修正。标准跨导反馈仅取 β = RS。有限 rₒ 与体效应会改变具体电路的修正量。线性度按静态 tanh 代理模型估计。",
    ],
    [
      "capacitive",
      "OTA Capacitive",
      "电容反馈",
      "inv c1 c2 gm gm2 ro ro2 cl cf",
      "β = C₁/(C₁+C₂)   ·   NG = 1/β",
      "电容分压改变输入系数。两种接法具有相同环路和噪声增益。这里只分析已建立直流工作点后的交流响应，需独立直流偏置。",
    ],
    [
      "fbNoise",
      "Feedback & Noise",
      "噪声与信噪比",
      "a b gm gamma temp rf fp x",
      "Y = A(X + N) / D",
      "无噪声反馈同时缩小同频信号与输入噪声的输出。反馈分压器总电阻 RF 非零时加入两电阻的等效热噪声。带宽变宽会影响积分结果。",
    ],
    [
      "breaking",
      "Loop Breaking",
      "断环与注入",
      "broken injection a b x fp multi fp2 dynamic fb",
      "T = −Xᵣ / Xₜ",
      "输入置零，在单向模型中断环并保持偏置和负载。返回信号含求和端负号。多环路或双向加载需用返回比或 Middlebrook 等方法。",
    ],
    [
      "loading",
      "Loading Effect",
      "双端口加载",
      "a b rin rout g11 g22",
      "Aₒ = A₀ / (Lᵢ Lₒ)   ·   A꜀ₗ = Aₒ / (1 + βAₒ)",
      "限定单向电压反馈。先算 Lᵢ = 1 + g₂₂/Zin 与 Lₒ = 1 + g₁₁Zout，再应用环路修正。",
    ],
    [
      "two",
      "Two-Port Network",
      "双端口矩阵",
      "basis form test m11 m12 m21 m22",
      "[ I₁, V₂ ]ᵀ = G [ V₁, I₂ ]ᵀ",
      "规定两端电流均流入网络。对目标自变量组成的矩阵求逆。电流置零即开路，电压置零即短路。G₁₁ 为输入电导，G₂₁ 为正向电压增益，G₁₂ 为反传，G₂₂ 为输出阻抗。",
    ],
  ],
};
export const defaults: Params = {
  gain: 10,
  asym: 0,
  gm: 0.002,
  gm2: 0.001,
  gmb: 0.0002,
  ro: 100e3,
  ro2: 80e3,
  rd: 1e4,
  rs: 5000,
  gs: 150e-15,
  gd: 40e-15,
  dbCap: 70e-15,
  sb: 80e-15,
  cl: 1e-12,
  cf: 150e-15,
  cp: 300e-15,
  rss: 100e3,
  mis: 0.03,
  stages: 1,
  local: -10,
  high: 0,
  approx: 0,
  method: 0,
  temp: 300,
  gamma: 2 / 3,
  seed: 37,
  sigma: 1e-3,
  fs: 48000,
  rho: 0,
  pink: 0,
  flickerOn: 1,
  low: 10,
  highF: 1e7,
  norton: 0,
  sample: 5e-9,
  corner: 10000,
  w: 10e-6,
  l: 500e-9,
  cox: 0.006,
  K: 1e-25,
  bias: 0,
  id: 200e-6,
  ov: 0.2,
  vdd: 1.8,
  inoise: 1e-12,
  zs: 5000,
  cs: 1e-12,
  ratio: 4,
  rb: 1e3,
  cb: 50e-12,
  full: 0,
  amp: 0,
  tail: 0.001,
  vid: 0,
  m: 1,
  sig: 0.01,
  budget: 0.001,
  a: 1000,
  b: 0.1,
  x: 0.02,
  sign: 0,
  fp: 1e4,
  fp2: 1e6,
  fb: 1e5,
  multi: 0,
  dynamic: 0,
  proc: 0.1,
  dt: 0,
  dg: 0,
  dr: 0,
  dbeta: 0,
  virtual: 0,
  rail: 1.2,
  sense: 0,
  ret: 0,
  rin: 1e5,
  rout: 1000,
  inv: 0,
  c1: 1e-12,
  c2: 4e-12,
  rf: 0,
  broken: 1,
  injection: 0,
  g11: 0.001,
  g22: 1e4,
  basis: 3,
  form: 3,
  test: 0,
  m11: 0.001,
  m12: -0.1,
  m21: 5,
  m22: 1000,
};
export const init = (id: string) =>
  ({
    ...defaults,
    ...(
      {
        pz: { gain: 1 },
        degen: { rs: 500 },
        linearity: { a: 10, b: 0.4, x: 0.5 },
        resistor: { rd: 1000 },
        ktc: { rd: 1000, highF: 1e10 },
        pairNoise: { mis: 0, budget: 0.001 },
        psd: { pink: 1 },
        band: { multi: 0 },
      } as Record<string, Params>
    )[id],
  }) as Params;
export type Trace = {
  name: string;
  y: number[];
  area?: boolean;
  bar?: boolean;
};
export type Plot = {
  title: string;
  x: number[];
  unit: string;
  lines: Trace[];
  log?: boolean;
  xunit?: string;
  bottom?: Trace[];
  bottomUnit?: string;
};
export type Readout = [string, string];
export type Root = Complex & { pole: boolean; index?: number; node?: string };
export type Result = {
  plots: Plot[];
  metrics: Readout[];
  notes: string[];
  roots: Root[];
  warnings: string[];
  labels: string[];
  parts?: { name: string; value: number; share: number; input: number }[];
  formula?: string;
  table?: string[][];
};
export const result = (): Result => ({
  plots: [],
  metrics: [],
  notes: [],
  warnings: [],
  roots: [],
  labels: [],
});
export const line = (
  name: string,
  y: number[],
  area = false,
  bar = false,
): Trace => ({ name, y, area, bar });
export function bodePlot(
  title: string,
  ...curves: [string, BodeResponse][]
): Plot {
  return {
    title,
    x: curves[0][1].f,
    unit: "dB",
    log: true,
    lines: curves.map(([n, b]) => line(n, b.mag)),
    bottom: curves.map(([n, b]) => line(n, b.angle)),
    bottomUnit: "°",
  };
}
export const initialPatches = (): FrequencyPatch[] => [
  { pole: true, hz: 1e4, right: false },
];
