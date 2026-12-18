import { Bar, type Action } from "./Bar";
import type {
  DiffDesign,
  DiffAnalysis,
  LargeSignalPoint,
} from "../../differential/types";
import { fmt } from "../../amplifier/units";
import { setRatio, type Design, type Mirror } from "../../mirror/model";
import { mirrorLimits, mirrorStructure } from "./operations";
import { useMemo } from "react";
import type { Field } from "../DifferentialLab/session";
import { branchKey, ratioKey, type Knob } from "../MirrorLab/Links";

export type PairTarget = Field | "load" | "stack" | "pseudoDiff";

export function PairActions({
  d,
  a,
  t,
  set,
  running,
  locate,
}: {
  locate: (key: PairTarget, plot: string) => void;
  d: DiffDesign;
  a: DiffAnalysis;
  t: LargeSignalPoint;
  set: (n: DiffDesign) => void;
  running: boolean;
}) {
  const { values: v, patches: p, experiment: id } = d;
  const patch = (
    values: Partial<DiffDesign["values"]>,
    patches: Partial<DiffDesign["patches"]> = {},
  ) =>
    set({ ...d, values: { ...v, ...values }, patches: { ...p, ...patches } });
  const volt = (n: number) => fmt(n, "V");
  function values(
    k: keyof DiffDesign["values"],
    list: [number, string][],
    enable?: keyof DiffDesign["patches"],
  ): Action[] {
    return list.map(([x, label]) => [
      label,
      () => patch({ [k]: x }, enable ? { [enable]: true } : {}),
      !running &&
        (!enable || p[enable]) &&
        Math.abs(v[k] - x) < Math.max(Math.abs(x) * 1e-8, 1e-15),
    ]);
  }
  function render(
    key: PairTarget,
    plot: string,
    hint: string,
    reading: string,
    actions: Action[],
  ) {
    return (
      <Bar
        {...{ hint, reading, actions }}
        start={{ key, plot, run: () => locate(key, plot) }}
      />
    );
  }
  const common = values("vcm", [
    [0.95, "0.95 V"],
    [1.15, "1.15 V"],
    [1.35, "1.35 V"],
  ]);
  if (id === "gilbert") {
    const ratio = d.gilbertMode === "manual";
    return render(
      ratio ? "gilbertRatio" : "gilbertVctrl",
      "增益",
      ratio
        ? "改变[A 支路占比]，看增益怎样反号"
        : "调[下层控制电压]，看增益怎样反号",
      "Aᵥ = " + fmt(a.gilbert.avNet),
      ratio
        ? values("gilbertRatio", [
            [0.25, "A 占 25%"],
            [0.5, "均分"],
            [0.75, "A 占 75%"],
          ])
        : values("gilbertVctrl", [
            [-0.1, "−100 mV"],
            [0, "均分"],
            [0.1, "+100 mV"],
          ]),
    );
  }
  if (id === "vga")
    return render(
      "iss",
      "增益",
      "调[尾电流]，比较跨导和功耗",
      "gₘ = " + fmt(a.vga.gm, "S"),
      values("iss", [
        [50e-6, "50 µA"],
        [100e-6, "100 µA"],
        [200e-6, "200 µA"],
      ]),
    );
  if (p.pseudoDiff)
    return render(
      "pseudoDiff",
      "输出",
      "比较独立支路和[共用尾源]",
      "电流和 " + fmt(t.id1 + t.id2, "A"),
      [["共用尾源", () => patch({}, { pseudoDiff: false })]],
    );
  if (id === "signals")
    return render(
      "cmNoiseAmp",
      "波形",
      "增加[相关干扰]，观察两路输出相减",
      d.interference === "input" ? "输入端" : "输出端",
      [
        [
          "输入干扰",
          () => set({ ...d, interference: "input" }),
          d.interference === "input",
        ],
        [
          "输出干扰",
          () => set({ ...d, interference: "output" }),
          d.interference === "output",
        ],
        [
          "加独立噪声",
          () => patch({ randNoiseAmp: v.randNoiseAmp ? 0 : 0.01 }),
          v.randNoiseAmp > 0,
        ],
      ],
    );
  if (id === "vp")
    return render(
      "vcm",
      "VP",
      "抬高[共模电压]，观察公共节点跟随",
      "VP = " + volt(t.vp),
      common,
    );
  if (id === "common-mode")
    return render(
      "rss",
      "矩阵",
      p.rss ? "改变[尾阻]，比较共模与差模增益" : "先开[有限尾阻]，比较两种增益",
      "Acm = " + fmt(a.matrix.aCmCm),
      [
        ["理想尾源", () => patch({}, { rss: false }), !p.rss],
        ...values(
          "rss",
          [
            [1000, "1 kΩ"],
            [40000, "40 kΩ"],
            [400000, "400 kΩ"],
          ],
          "rss",
        ),
      ],
    );
  if (id === "mismatch") {
    const isR = d.load === "resistor";
    return render(
      isR ? "deltaRdPct" : "deltaGmPct",
      isR ? "热力图" : "矩阵",
      (!p.mismatch
        ? "先开[器件失配]"
        : isR
          ? "改变[负载电阻差]"
          : "改变[两管跨导差]") + "，看共模泄漏",
      a.matrix.aCmDm === 0 ? "共模泄漏为零" : "CM→DM " + fmt(a.matrix.aCmDm),
      values(
        isR ? "deltaRdPct" : "deltaGmPct",
        [
          [0, isR ? "ΔRD = 0" : "Δgₘ = 0"],
          [5, "+5%"],
          [-5, "−5%"],
        ],
        "mismatch",
      ),
    );
  }
  if (id === "degenerated")
    return render(
      "rs",
      "Gm",
      p.rs
        ? "增大[源极电阻]，比较增益与线性范围"
        : "先开[源极退化]，比较线性范围",
      "5% 估算 ±" + volt(a.linear.vdiff5Pct),
      [
        ["无退化", () => patch({}, { rs: false }), !p.rs],
        ...values(
          "rs",
          [
            [500, "500 Ω"],
            [1500, "1.5 kΩ"],
          ],
          "rs",
        ),
      ],
    );
  if (id === "icmr")
    return render(
      "vcm",
      "余量",
      "改变[共模电压]，看哪只管先退出饱和",
      "VP = " + volt(t.vp),
      values("vcm", [
        [0.7, "0.7 V"],
        [1.1, "1.1 V"],
        [1.8, "1.8 V"],
      ]),
    );
  if (id === "active-load")
    return render(
      d.load === "hybrid" ? "alpha" : "load",
      "负载",
      d.load === "hybrid"
        ? "增大[恒流分担 α]，观察差模增益"
        : "选择[混合负载]，再调恒流分担比例",
      "Aᴅᴍ = " + fmt(a.matrix.aDmDm),
      [0, 0.5, 0.9].map((alpha) => [
        "α = " + alpha,
        () => set({ ...d, load: "hybrid", values: { ...v, alpha } }),
        d.load === "hybrid" && v.alpha === alpha,
      ]),
    );
  if (id === "cascode")
    return render(
      "stack",
      "叠接",
      "改变[叠接位置]，比较增益和余量",
      "Aᴅᴍ = " + fmt(a.matrix.aDmDm),
      (["none", "nmos", "pmos", "both"] as const).map((cascodeMode, j) => [
        ["不叠接", "下侧", "上侧", "两侧"][j],
        () => set({ ...d, cascodeMode }),
        d.cascodeMode === cascodeMode,
      ]),
    );
  if (id === "frequency")
    return render(
      "cp",
      "频响",
      p.cp
        ? "改变[尾电容]，观察高频共模抑制"
        : "先开[尾寄生电容]，再看频率响应",
      "Cₚ = " + fmt(a.eff.cp, "F"),
      values(
        "cp",
        [
          [0, "0 fF"],
          [200e-15, "200 fF"],
          [1e-12, "1 pF"],
        ],
        "cp",
      ),
    );
  return render(
    "vdiff",
    "电流",
    "调[差模输入]，" +
      (t.vdiff === 0
        ? "观察两支路分流"
        : t.id1 === t.id2
          ? "两支路电流相等"
          : t.id1 > t.id2
            ? "左支路分得更多尾电流"
            : "右支路分得更多尾电流"),
    "I₁ + I₂ = " + fmt(t.id1 + t.id2, "A"),
    values("vdiff", [
      [-0.12, "−120 mV"],
      [0, "差模归零"],
      [0.12, "+120 mV"],
    ]),
  );
}

export function MirrorActions({
  d,
  m,
  set,
  locate,
  branch,
}: {
  locate: (key: Knob, plot: string) => void;
  branch: number;
  d: Design;
  m: Mirror;
  set: (d: Design) => void;
}) {
  const { id } = d;
  const limits = useMemo(
    () => (id === "wide" ? mirrorLimits(d) : null),
    [d, id],
  );
  const put = (p: Partial<Design>) => set({ ...d, ...p });
  const bar = (
    key: Knob,
    plot: string,
    hint: string,
    reading: string,
    actions: Action[],
  ) => (
    <Bar
      {...{ hint, reading, actions }}
      start={{ key, plot, run: () => locate(key, plot) }}
    />
  );
  if (id === "wide" && limits) {
    const wide = d.circuit === "wide";
    const rail = d.pmos ? d.vdd - d.out : d.out;
    return bar(
      "out",
      "余量",
      "调[输出电压]，比较两种偏置的最低压降",
      limits.valid ? "节省 " + fmt(limits.delta, "V") : "检查偏置及供电",
      [
        ["普通偏置", () => set(mirrorStructure(d, "cascode")), !wide],
        ["低压偏置", () => set(mirrorStructure(d, "wide")), wide],
        [
          "压降 0.6 V",
          () => put({ out: m.signed(0.6) }),
          Math.abs(rail - 0.6) < 1e-8,
          d.vdd < 0.6,
        ],
      ],
    );
  }
  if (id === "cascode")
    return bar(
      "out",
      "电流",
      "调[输出电压]，比较叠接前后的电流斜率",
      "Rout " + fmt(m.o.rout, "Ω"),
      [
        [
          "普通镜",
          () => set(mirrorStructure(d, "basic")),
          d.circuit === "basic",
        ],
        [
          "加叠接管",
          () => set(mirrorStructure(d, "cascode")),
          d.circuit === "cascode",
        ],
        ["计入 λ", () => put({ clm: !d.clm }), d.clm],
      ],
    );
  if (id === "distribution")
    return bar(
      branchKey(branch),
      "分配",
      "改[第 " + (branch + 1) + " 路的倍数]，观察各路分配",
      "I" +
        (branch + 1) +
        " = " +
        fmt((m.o.i * d.branches[branch]) / m.r.n, "A"),
      [
        [
          "− 末路",
          () => put({ branches: d.branches.slice(0, -1) }),
          undefined,
          d.branches.length <= 1,
        ],
        [
          "＋ 1 倍",
          () => put({ branches: [...d.branches, 1] }),
          undefined,
          d.branches.length >= 6,
        ],
        [
          "＋ 2 倍",
          () => put({ branches: [...d.branches, 2] }),
          undefined,
          d.branches.length >= 6,
        ],
      ],
    );
  if (id === "ota")
    return bar(
      "vid",
      "转向",
      "改变[差模输入]，观察镜像电流合成",
      "尾电流 " + fmt(d.iss, "A"),
      [-0.01, 0, 0.01].map((vid) => [
        vid === 0 ? "零差模" : fmt(vid, "V"),
        () => put({ vid }),
        d.vid === vid,
      ]),
    );
  if (id === "generator")
    return bar(
      "bias",
      "偏置",
      "切换[偏置方法]，比较上管栅压",
      "VB " + fmt(m.signed(m.r.bias), "V"),
      (["auto", "scale", "resistor"] as const).map((bias, i) => [
        ["自动", "尺寸法", "电阻法"][i],
        () => put({ bias }),
        d.bias === bias,
      ]),
    );
  if (id === "network")
    return bar(
      "application",
      "应用",
      "切换[放大器]，比较相同偏置的作用",
      "IREF " + fmt(d.ref, "A"),
      (["cs", "sf", "cg", "tail"] as const).map((application, i) => [
        ["共源", "跟随", "共栅", "尾源"][i],
        () => put({ application }),
        d.application === application,
      ]),
    );
  if (id === "pvt")
    return bar(
      d.mis ? "dv" : "mis",
      "工艺",
      d.mis ? "改变[阈值偏差]，观察复制误差" : "先开[器件失配]，再看复制误差",
      "ΔVTH " + fmt(d.mis ? d.dv : 0, "V"),
      [-0.005, 0, 0.005].map((dv) => [
        fmt(dv, "V"),
        () => put({ mis: true, dv }),
        d.mis && d.dv === dv,
      ]),
    );
  if (id === "active")
    return bar(
      "amplitude",
      "信号",
      "改变[输入调制幅度]，看输出如何响应",
      "Aᵢ = " + fmt(m.ai),
      [0.02, 0.1, 0.2].map((amplitude) => [
        fmt(100 * amplitude, "%"),
        () => put({ amplitude }),
        d.amplitude === amplitude,
      ]),
    );
  if (d.array)
    return bar(
      ratioKey(d),
      "阵列",
      "调整[并联单元数]，观察镜像比例",
      "n = " + fmt(m.r.n),
      [1, 2, 4, 8].map((copies) => [
        "并 " + copies,
        () => put({ copies }),
        d.copies === copies,
      ]),
    );
  return bar(
    ratioKey(d),
    "电流",
    "改变[输出管尺寸比]，观察镜像电流",
    "n = " + fmt(m.r.n),
    [0.5, 1, 2, 4].map((n) => [
      n + " ×",
      () => set(setRatio(d, n)),
      Math.abs(n - m.r.n) < 1e-8,
    ]),
  );
}
