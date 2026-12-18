import type { Design } from "../../spectral/interaction";
import type { Params } from "../../spectral/frequency";
type Layout = [string, string, string?, string?];
// Order controls by the current experiment. Each visible control is emitted
// exactly once. Less frequently changed quantities keep their physical group.
const layouts: Record<string, Layout> = {
  rc: ["取样与时间常数", "high rd cl"],
  pz: ["增益与参考", "gain asym"],
  miller: ["跨接电容", "local gd rs rd"],
  cs: ["前馈与负载", "method gd cl gm rs", "其余小信号参数", "rd ro gs dbCap"],
  sf: ["跟随与自举", "rs gm gs cl", "漏端寄生", "gd"],
  cg: ["输入极点", "rs gm gmb gs sb", "输出极点", "rd gd dbCap cl"],
  cas: ["内部节点 X", "approx gm2 gm gd cl", "偏置与负载", "gmb ro ro2 rd rs"],
  diff: ["共模泄漏", "mis rss cp", "差模半电路", "gm rd cl"],
  ota: ["镜像与负载", "cf cl gm2 gm", "两侧输出阻抗", "ro ro2"],
  gbw: ["级联与驱动", "stages gm rd cl"],
  resistor: ["电阻与温度", "norton rd temp"],
  ktc: ["电荷建立", "rd cl sample temp"],
  stats: ["相关性与振幅", "pink rho sigma", "离散采样", "fs seed"],
  psd: ["噪声与滤波", "pink corner rd cl"],
  mos: [
    "器件与偏置",
    "flickerOn bias gm id ov w l",
    "工艺与温度",
    "K gamma cox temp",
  ],
  flicker: ["沟道面积", "w l K gm", "工艺与温度", "cox gamma temp"],
  refer: [
    "源阻抗与相关性",
    "rho inoise zs cs",
    "放大级",
    "gm rd cl gamma temp",
  ],
  single: [
    "放大级",
    "amp full gm gm2 rd cl",
    "小信号网络",
    "ro ro2 gmb gs zs cs",
  ],
  mirrorNoise: ["参考支路", "ratio rb cb gm", "工艺与温度", "gamma temp"],
  pairNoise: ["差分与失配", "mis vid ov tail gm rd", "尾源与负载", "rss cp cl"],
  trade: ["尺寸和偏置", "m id gm rd w l", "负载与供电", "vdd cl"],
  enbw: ["带宽与积分", "rd cl temp"],
  loop: ["环路增益", "a b x sign", "频率响应", "fp multi fp2 dynamic fb"],
  sensitivity: ["灵敏度", "a b proc dt", "参数偏移", "dg dr dbeta"],
  virtual: ["工作范围", "virtual a b x rail"],
  degen: ["局部反馈", "rs gm rd ro gmb", "偏置与热噪声", "id ov temp gamma"],
  topology: ["检测与返回", "sense ret a b", "端口条件", "rin rout x"],
  capacitive: ["电容分压", "inv c1 c2 cl", "OTA 工作点", "gm gm2 ro ro2 cf"],
  breaking: [
    "断环与返回",
    "broken injection a b x",
    "频率响应",
    "fp multi fp2 dynamic fb",
  ],
  band: ["环路与极点", "a b fp multi fp2"],
  linearity: ["非线性与摆幅", "a b x rail"],
  fbNoise: ["环路和噪声源", "a b gm rf", "偏置与输入", "gamma temp fp x"],
  loading: ["加载与返回", "a b g11 g22", "放大器端口", "rin rout"],
  two: ["测量条件", "basis form test", "双端口矩阵", "m11 m12 m21 m22"],
};
export type Section = { name: string; keys: string[]; fold: boolean };
export function organize(id: string, controls: string[]): Section[] {
  const [name, keys, second, rest] = layouts[id] ?? [
    "电路参数",
    controls.join(" "),
  ];
  const result: Section[] = [];
  const unused = new Set(controls);
  function take(title: string, order: string, fold = false) {
    const items = order.split(" ").filter((k) => unused.delete(k));
    if (items.length) result.push({ name: title, keys: items, fold });
  }
  take(name, keys);
  if (second && rest)
    take(
      second,
      rest,
      controls.length > 7 && id !== "two" && id !== "topology",
    );
  take("测量频带", "low highF");
  take("信号与预算", "sig budget", true);
  if (unused.size) take("器件与寄生", Array.from(unused).join(" "), true);
  return result;
}
const titles: Record<string, string> = {
  gs: "栅源",
  gd: "栅漏",
  cl: "负载",
  dbCap: "漏结",
  sb: "源结",
  rs: "信号源",
  gm: "跨导",
  ro: "输出阻抗",
  gmb: "体跨导",
  rd: "负载",
  cp: "尾结",
  rss: "尾阻",
  cf: "镜像节点",
  cb: "旁路",
  rb: "偏置",
  a: "前向",
  b: "返回",
  fp: "主极点",
  fp2: "次极点",
  fb: "返回极点",
  temp: "温度",
  gamma: "热噪声系数",
  K: "闪烁系数",
  id: "漏电流",
  vid: "差分输入",
  ov: "过驱动",
  w: "宽度",
  l: "长度",
  low: "下限",
  highF: "上限",
  ratio: "",
  sig: "",
  corner: "拐角",
  fs: "采样率",
  zs: "源电阻",
  cs: "源电容",
};
export function explainLabel(id: string, k: string, name: string) {
  if (
    (k === "rd" && name.includes("电阻")) ||
    (k === "cl" && name.includes("电容"))
  )
    return name;
  const label =
    k === "gm2"
      ? id === "ota"
        ? "镜像管"
        : id === "cas"
          ? "共栅管"
          : "第二管"
      : k === "rs" && id === "degen"
        ? "源极退化"
        : k === "cf" && id === "capacitive"
          ? "寄生"
          : titles[k];
  return label ? label + " " + name : name;
}
export function metricAction(id: string, label: string, controls: string[]) {
  const candidates: Record<string, string> = {
    "Ci · DC": "local gd",
    "Co · DC": "local gd",
    "Ci · Cas": "gm2 gd",
    "Ci · CS": "gd",
    Ci: "gd",
    "f₂ · F": "cf",
    零点: "cf gd gs",
    fX: "rs",
    fY: "cl",
    Rin: "gm",
    "X / G": "gm2",
    "Zout · 低频": "gm",
    "Zout · 高频": "rs",
    带宽比: "stages",
    级数: "stages",
    "单级 BW": "cl",
    "A₀ · CS": "gm",
    "b² / 4a": "gd",
    R: "rd",
    "−3 dB": "cl gd fp rd",
    "A₀": "gm a gain",
    Unity: "gm cl a",
    "|A₀| × BW": "gm cl",
    "f꜀": "rd cl",
    τ: "cl rd",
    "单级 GBW": "gm cl",
    "A꜀ₗ": "b a gm",
    D: "b rs",
    "T₀": "a b",
    "1 / D": "b",
    "Zin · CL": "rin",
    "Zout · CL": "rout",
    "√Sv": "rd",
    "√Si": "temp",
    Nyquist: "fs",
    Δf: "fs",
    截止频率: "rd cl",
    ENBW: "cl fp",
    采样后: "sample",
    gₘ: "gm id",
    ID: "id gm",
    "Cox WL": "w",
    τB: "cb",
    "gₘ₂": "ratio",
    "√Si · 热": "gm id",
    "理论 RMS": "rho",
    "实测 RMS": "rho",
    "平衡 RMS": "cl",
    带内解析: "highF low",
    "输出 RMS": "highF rd",
    逐频折算: "gm",
    "SNR · 输出": "sig",
    预算占用: "budget",
    "√Sv · 热": "gm id",
    拐角频率: "w K corner",
    "完整 D": "rs",
    "理想 D": "rs",
    "1 / β": "b",
    "误差 E": "x",
    注入: "x",
    返回: "b",
    "V+": "x",
    Vout: "rail x",
    理想增益: "c2",
    "Noise Gain": "c1",
    β: "c1 b",
    Lin: "g22",
    Lout: "g11",
    ΔA: "proc",
    ΔAcl: "dbeta proc",
    "THD · OL": "x",
    "THD · CL": "b",
    "5% · OL": "rail",
    "5% · CL": "b",
    "闭环 BW": "b",
    "开环 BW": "fp",
    高频斜率: "hz",
    功耗: "m id",
    "CMRR · 低频": "mis",
    高频端: "cp",
  };
  const best = (candidates[label] ?? "")
    .split(" ")
    .find((k) => controls.includes(k));
  if (id === "trade" && label === "逐频折算") return "m";
  if (id === "rc" && label === "A₀") return "high";
  if (id === "miller" && label === "A₀") return "local";
  if (id === "pz" && label === "高频斜率") return undefined;
  if (id === "mos" && label === "ID" && !controls.includes("id")) return "gm";
  return best;
}
export function formulaMap(id: string, keys: string[], p: Params) {
  const map: Record<string, string> = {
    gₘ: "gm",
    "gₘ₁": "gm",
    "gₘ₂": "gm2",
    gₘᵦ: "gmb",
    "gₘᵦ₂": "gmb",
    rₒ: "ro",
    Cgs: "gs",
    Cgd: "gd",
    Cdb: "dbCap",
    Csb: "sb",
    CL: "cl",
    Cʟ: "cl",
    RD: "rd",
    RS: "rs",
    Rss: "rss",
    Cp: "cp",
    RB: "rb",
    CB: "cb",
    "C₁": "c1",
    "C₂": "c2",
    Aᵥ: "local",
    A: "a",
    β: "b",
    X: "x",
    ρ: "rho",
    "σ₁": "sigma",
    "σ₂": "sigma",
    γ: "gamma",
    W: "w",
    L: "l",
    K: "K",
    Cox: "cox",
    T: "temp",
    N: "stages",
    m: "m",
    Vₘₐₓ: "rail",
    Aₒ: "a",
    "A₀": "a",
    Zin: "rin",
    Zout: "rout",
  };
  if (id === "mirrorNoise") map.N = "ratio";
  if (id === "rc" || id === "ktc" || id === "resistor") {
    map.R = "rd";
    map.C = "cl";
  }
  if (id === "miller") map.C = "gd";
  if (id === "pz") {
    map.K = "gain";
    map["A₀"] = "gain";
  }
  if (id === "mos" && p.bias) map["gₘ"] = "id";
  if (id === "sensitivity") delete map.T;
  if (id === "degen") map.RS = "rs";
  if (id === "topology") {
    map["Gₘ"] = "a";
    map["Rₘ"] = "a";
    map["Aᵢ"] = "a";
    map["Gᵦ"] = "b";
    map["RF"] = "b";
  }
  if (id === "cs" && keys.includes("rd")) map.R = "rd";
  if (id === "cas" && keys.includes("gmb")) map["gₘᵦ₂"] = "gmb";
  if (id === "cg") {
    map.G = "gm";
  }
  if (id === "trade") map.m = "m";
  return Object.fromEntries(
    Object.entries(map).filter(([, k]) => keys.includes(k)),
  );
}
// Overlay only quantities with the same physical meaning. Separate scopes do
// the remaining axis/title checks; a port switch can retain the label "D".
export function canOverlay(
  id: string,
  before: Design | undefined,
  now: Design,
) {
  if (!before || before === now) return false;
  const p = before.p,
    q = now.p;
  const keys =
    id === "topology"
      ? ["ret", "sense"]
      : id === "two"
        ? ["basis", "form", "test"]
        : id === "breaking"
          ? ["injection"]
          : id === "stats"
            ? ["seed"]
            : id === "virtual"
              ? ["virtual"]
              : [];
  return !keys.some((k) => p[k] !== q[k]);
}

// Preserve the actual mathematical string and match complete device symbols.
// Products such as sRC, Aβ and WL intentionally have no separators.
const symbols = [
  "A꜀ₗ",
  "Acl",
  "A₀",
  "Aₒ",
  "Aᵥ",
  "Aᵢ",
  "gₘᵦ₂",
  "gₘᵦ",
  "gₘ₁",
  "gₘ₂",
  "gₘ",
  "rₒ",
  "Gᵦ",
  "Gₘ",
  "Rₘ",
  "Vₘₐₓ",
  "Cox",
  "Cgs",
  "Cgd",
  "Cdb",
  "Csb",
  "Cʟ",
  "CL",
  "C₁",
  "C₂",
  "Ci",
  "Cᵢ",
  "Cₒ",
  "Co",
  "Cp",
  "Rss",
  "Zin",
  "Zout",
  "RB",
  "CB",
  "RS",
  "RD",
  "RF",
  "σ₁",
  "σ₂",
  "Xᵣ",
  "Xₜ",
  "NG",
  "Lᵢ",
  "Lₒ",
  "β",
  "γ",
  "ρ",
  "T",
  "K",
  "A",
  "R",
  "C",
  "G",
  "X",
  "L",
  "W",
  "m",
  "N",
];
const symbolPattern = new RegExp("(" + symbols.join("|") + ")", "g");
export function terms(equation: string, links: Record<string, string>) {
  return equation
    .split(symbolPattern)
    .filter(Boolean)
    .map((t) => ({ t, key: links[t] }));
}
export function rcSlope(ratio: number, high: boolean) {
  return (high ? 20 : -20 * ratio * ratio) / (1 + ratio * ratio);
}

export type Handoff = {
  to: string;
  caption: string;
  keys: string[];
  extra?: Params;
};
export function lessonLink(id: string, p: Params): Handoff | undefined {
  const next: Record<string, [string, string, string]> = {
    rc: ["pz", "用这组 R、C 拆出 H(s)", ""],
    miller: ["cs", "将跨接电容放进共源级", "gd rs rd"],
    cs: ["cas", "加一只共栅管，比较米勒效应", "gm gd gs dbCap rs cl ro rd"],
    cas: ["cs", "去掉共栅管，返回共源级", "gm gd gs dbCap rs cl ro rd"],
    cg: ["cs", "换接共源级，保持跨导不变", "gm gd gs dbCap rs cl rd"],
    sf: ["cs", "同一组寄生电容改接共源级", "gm gd gs rs cl"],
    resistor: ["ktc", "接上电容，看总噪声", "rd temp low highF"],
    ktc: ["enbw", "用同一组 RC 看等效带宽", "rd cl temp low highF"],
    psd: ["enbw", "比较频谱面积与等效矩形", "rd cl temp low highF"],
    mos: [
      "flicker",
      "保留偏置，观察 1/f 拐角",
      "gm w l gamma cox K temp low highF",
    ],
    flicker: [
      "single",
      "放进电阻负载共源级",
      "gm w l gamma cox K temp low highF",
    ],
    single: [
      "trade",
      "保持低频增益，缩放功耗",
      "gm rd cl w l gamma cox K temp low highF",
    ],
    loop: ["band", "沿用 A、β，比较闭环带宽", "a b fp multi fp2"],
    band: ["loop", "返回同一工作点的闭环增益", "a b fp multi fp2"],
    virtual: ["loop", "回到环路，检查误差", "a b x"],
    sensitivity: ["loop", "带回标称增益与反馈系数", "a b"],
    topology: ["loop", "沿用电压反馈参数", "a b x"],
    breaking: ["loop", "在闭环里检查返回量", "a b fp multi fp2 dynamic fb"],
    linearity: ["loop", "查看小信号闭环增益", "a b x"],
    fbNoise: ["loop", "同一组 A、β 看环路", "a b fp x"],
  };
  if (
    !next[id] ||
    (id === "single" && p.amp !== 0) ||
    (id === "loop" && (p.sign || p.dynamic)) ||
    (id === "breaking" && p.injection) ||
    (id === "topology" && (p.sense || p.ret)) ||
    (id === "virtual" && p.virtual !== 1)
  )
    return undefined;
  const [to, caption, s] = next[id];
  return {
    to,
    caption,
    keys: s ? s.split(" ") : [],
    extra:
      to === "loop"
        ? {
            sign: 0,
            ...(id === "breaking" ? {} : { dynamic: 0 }),
            ...(["fbNoise"].includes(id) ? { multi: 0 } : {}),
          }
        : to === "single"
          ? { amp: 0 }
          : {},
  };
}
