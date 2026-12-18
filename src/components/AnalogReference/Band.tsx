import {
  action,
  choice,
  slider,
  toggle,
  trace,
  blue,
  mint,
  gold,
  red,
  violet,
  fmt,
  type Params,
  type Graph,
  type Control,
  type Action,
} from "../../studio/types";
import { bandPoint } from "../../analog/reference/bandgap";
import { referenceLoop } from "../../analog/reference/dynamics";
import {
  calibrated,
  fullParams,
  idealReference,
} from "../../analog/reference/defaults";
import {
  sweep,
  trim,
  trimHigh,
  trimLow,
  idealWeight,
} from "../../analog/reference/temperature";
import {
  lab,
  link,
  otaLinks,
  current,
  voltage,
  rail,
  temp,
  mirror,
  optional,
  range,
  degreeAxis,
  atK,
} from "./common";
import { BandCircuit, bandViews } from "./BandCircuit";

export const network = choice("bgLow", "相加方式", ["电压", "电流"]);
export const startBG = toggle("bgStart", "独立启动支路");
export const selfLoop = toggle("refSelfLoop", "运放依赖本基准");
const reverse = toggle("bgReverse", "反接运放两端");
const area = slider("bgN", "面积 A₂ / A₁", 1, 32, "倍", 0.05);
const density = slider("bgRatio", "电流 I₁ / I₂", 0.5, 8, "倍", 0.05);
const refR = slider("bgR", "电阻 R₁", 1e3, 50e3, "Ω", 10, { log: true });
const scale = slider("bgScale", "缩放 R₄ / R₂", 0.1, 1.5, "倍", 0.005);
const lockM = toggle("bgLockM", "锁定 m");
const lockVos = toggle("bgLockVos", "锁定失调");
const lockProcess = toggle("bgLockProcess", "锁定工艺误差");
const locked = (c: Control, flag: number) => ({ ...c, disabled: !!flag });
const weight = (p: Params) =>
  locked(
    slider("bgM", "标称 m · R₂ / R₁", trimLow, trimHigh, "倍", 0.001, {
      log: true,
    }),
    p.bgLockM,
  );
const vos = (p: Params) =>
  locked(
    slider("bgVos", "输入失调 VOS", -0.005, 0.005, "V", 1e-5),
    p.bgLockVos,
  );
const tc = (p: Params) =>
  locked(
    slider("bgTc", "共同温系数 / K", -0.004, 0.004, "", 0.00001),
    p.bgLockProcess,
  );
const bend = (p: Params) =>
  locked(
    slider("bgB", "结压曲率 b", -8e-6, 8e-6, "V/K²", 1e-8),
    p.bgLockProcess,
  );
const slope = (p: Params) =>
  locked(
    slider("bgA", "斜率 a", -2.5e-3, -0.5e-3, "V/K", 1e-5),
    p.bgLockProcess,
  );
const junction = (p: Params) =>
  locked(slider("bgVbe", "300 K 结压", 0.6, 0.86, "V", 0.001), p.bgLockProcess);
const cmLo = slider("bgInMin", "共模下限", 0, 1, "V", 0.005);
const cmTop = slider("bgInTop", "共模距顶轨", 0.02, 0.6, "V", 0.005);
const terms = {
  ΔVBE: "bgN",
  Vₜ: "temp",
  n: "bgN",
  "R₁": "bgR",
  "R₂": "bgM",
  "R₄": "bgScale",
  m: "bgM",
  "|VBE₁|": "bgVbe",
  "|VBE₃|": "bgVbe",
  VOS: "bgVos",
  X: "bgX",
  Y: "bgY",
  IPTAT: "bgR",
  VBG: "bgScale",
  VREF: "bgM",
};
const toLink = link("接入 OTA", "ref-link");
const feedback = (p: Params) =>
  p.bgReverse
    ? "正反馈会放大偏离，手算的理想根无法维持。"
    : "Y 上升使 P 上升，PMOS 电流减小。R₁ 压降随之减小，Y − X 回落。";
const clamped = (p: Params) => !!(p.bgLockM || p.bgLockProcess || p.bgLockVos);
const norm = (p: Params): Action => ({
  ...action("300 K 标称", idealReference),
  disabled: clamped(p),
  title: clamped(p)
    ? "先解除电阻比、工艺和失调锁定"
    : "带入 n = 8 与一阶补偿权重",
});
const toTemp = (p: Params) =>
  p.bgLow ? "VBG = R₄ (ΔVBE / R₁ + |VBE₁| / R₂)" : "VREF = |VBE₃| + m ΔVBE";
const notes = (p: Params) =>
  p.bgLow
    ? "低压网络的 R₃ = R₂ / (I₁/I₂)，分流后仍保持要求的电流密度比。"
    : "标称 M5 复制 I₄。Q₃ 按与 Q₁ 同密度定尺寸，近似沿用相同结压温漂律，输出再加 R₂ 压降。";
const summary = (p: Params) =>
  "T = " + fmt(p.temp, "K") + "，即 " + atK(p.temp) + "。";
const common = (p: Params) => ({
  width: 760,
  height: 327,
  views: bandViews,
  diagram: (ctx: import("../../studio/types").Ctx) => (
    <BandCircuit p={p} g={bandPoint(p)} ctx={ctx} />
  ),
});

export const ptatLesson = lab({
  id: "ref-ptat",
  title: "热电压与 PTAT",
  group: "温度补偿",
  question: "点运放两端，找出 R₁ 上的压降",
  solve(p) {
    const s = sweep(p),
      g = bandPoint(p);
    const base = { ...degreeAxis(s.t, p) };
    const r = s.points.map((q) => (q.coreValid ? q.iptat : NaN));
    const fixed = s.t.map((temp) => {
      const q = bandPoint({ ...p, temp, bgTc: 0 });
      return q.coreValid ? q.iptat : NaN;
    });
    return {
      ...common(p),
      model: "寄生 PNP · 密度比模型",
      actions: [
        action(
          "面积 ×8",
          { bgN: 8, bgRatio: 1 },
          p.bgN === 8 && p.bgRatio === 1,
        ),
        action(
          "面积 ×2 · 电流 ×4",
          { bgN: 2, bgRatio: 4 },
          p.bgN === 2 && p.bgRatio === 4,
        ),
        action("n = 1", { bgN: 1, bgRatio: 1 }, g.n === 1),
        action(
          p.bgReverse ? "恢复反馈" : "反接反馈",
          { bgReverse: +!p.bgReverse },
          !!p.bgReverse,
        ),
      ],
      metrics: [
        ["Vₜ · 热电压", g.vt, "V", "temp"],
        ["密度比 n", g.n, "倍", "bgN", g.n <= 1 ? "bad" : "ok"],
        ["ΔVBE", g.delta, "V", "bgN"],
        ["R₁ 支路", g.coreValid ? g.iptat : null, "A", "bgR"],
        ["R₁(T)", g.r1, "Ω", "bgR"],
        ["X − Y", g.coreValid ? g.error : null, "V", "bgSense"],
        ["取样电流", g.coreValid ? g.iptat * p.mirror : null, "A", "mirror"],
      ],
      controls: [
        temp,
        area,
        density,
        refR,
        tc(p),
        ...optional(reverse, startBG, rail, mirror, junction(p), lockProcess),
      ],
      plots: [
        {
          ...base,
          title: "PTAT 电流",
          unit: "A",
          lines: [
            trace("Iᵣ₁", r, mint, "bgR"),
            { ...trace("固定 R₁", fixed, gold, "bgTc"), dash: true },
          ],
          caption: summary(p) + "拖动游标改变温度。虚线去掉共同电阻温漂。",
        },
        {
          ...base,
          title: "两端结压",
          unit: "V",
          lines: [
            trace(
              "|VBE₁|",
              s.points.map((q) => (q.coreValid ? q.x : NaN)),
              blue,
              "bgVbe",
            ),
            trace(
              "|VBE₂|",
              s.points.map((q) => (q.coreValid ? q.x - q.delta : NaN)),
              gold,
              "bgN",
            ),
            {
              ...trace(
                "Y",
                s.points.map((q) => (q.coreValid ? q.y : NaN)),
                mint,
                "bgSense",
              ),
              dash: true,
            },
          ],
        },
        {
          ...base,
          title: "热电压",
          unit: "V",
          lines: [
            trace(
              "Vₜ",
              s.points.map((q) => q.vt),
              blue,
              "temp",
            ),
            trace(
              "ΔVBE",
              s.points.map((q) => q.delta),
              gold,
              "bgN",
            ),
          ],
        },
      ],
      diagram: (ctx) => <BandCircuit g={g} p={p} ctx={ctx} only />,
      formula: "ΔVBE = Vₜ ln n　·　IPTAT = (ΔVBE − X + Y) / R₁",
      terms,
      steps: [
        feedback(p) + " 负反馈且高增益时 X ≈ Y。",
        "寄生 PNP 取 |VBE|。密度比 n = (A₂/A₁)(I₁/I₂)，当前为 " +
          fmt(g.n) +
          "。较高的电流密度对应较大的结压。",
        "用 Vₜ = kBT/q，T 以 K 计。这里 Vₜ 是热电压，VTH 才是 MOS 阈值。两个结压之差为 " +
          voltage(g.delta) +
          "。",
        "X = |VBE₁|，Y = |VBE₂| + Iᵣ R₁。忽略输入误差后 Iᵣ = ΔVBE / R₁。" +
          (g.coreValid ? "当前 R₁ 电流为 " + current(g.iptat) + "。" : ""),
        "取样口用理想电流复制。" +
          (p.bgLow
            ? "启用低压分流时 M4 还提供 Y/R₂，该分量未送入 PTAT 端口。"
            : "固定电阻时 Iᵣ 正比于绝对温度。"),
      ],
      warning: g.coreReason || undefined,
      insight: "相同 n 可用版图面积或电流来换，前者占面积，后者增加功耗。",
      links: [link("叠加 CTAT", "ref-band"), ...otaLinks(p, 3)],
    };
  },
});

function tempPlots(p: Params, s = sweep(p)): Graph[] {
  const axis = { ...degreeAxis(s.t, p) };
  const line = (key: "ptat" | "ctat" | "vo") =>
    s.points.map((q) => (q.valid ? q[key] : NaN));
  return [
    {
      ...axis,
      title: "温度补偿",
      unit: "V",
      lines: [
        trace("CTAT", line("ctat"), blue, "bgVbe"),
        trace("加权 PTAT", line("ptat"), gold, "bgM"),
        trace("合成", line("vo"), mint, p.bgLow ? "bgScale" : "bgM"),
      ],
      caption: summary(p) + "拖动温度游标，切换残差查看曲率。",
    },
    {
      ...axis,
      title: "电压残差",
      unit: "V",
      lines: [trace("ΔV", s.diff, mint, "bgB")],
      caption: "以本设计 300 K 的输出为零点，显示实际偏差。",
    },
    {
      ...axis,
      title: "相对残差",
      unit: "ppm",
      lines: [trace("ΔV / V₀", s.ppm, violet, "bgB")],
      caption: "以 300 K 输出为分母。1 ppm = 10⁻⁶。",
    },
  ];
}
export const bandLesson = lab({
  id: "ref-band",
  title: "带隙与温漂",
  group: "温度补偿",
  question: "加入曲率，再比较两种调节目标",
  solve(p) {
    const s = sweep(p),
      g = bandPoint(p),
      bent = p.bgB !== 0;
    const localMissing =
      !p.bgLockM &&
      g.coreValid &&
      Math.abs(s.local) > 1e-9 &&
      trim(p, true) === p.bgM;
    const aim = (local: boolean): Action => ({
      label: local ? "300 K 斜率归零" : "全温区峰峰最小",
      set: (v) => ({ bgM: trim(fullParams(v), local) }),
      focus: "bgM",
      plot: "电压残差",
      disabled: !!p.bgLockM || !g.coreValid || (local && localMissing),
      title: p.bgLockM
        ? "需要先解除 m 锁定"
        : !g.coreValid
          ? g.coreReason
          : local && localMissing
            ? "局部零斜率需要的 m 超出可调范围"
            : "只改变标称 R₂ / R₁，保持失调和工艺不动",
    });
    const m = idealWeight(p);
    const noRange = !s.valid ? "未覆盖完整温区。" + s.reason : "";
    const lock = p.bgLockM ? "m 已锁定，两个自动调节按钮暂停。" : "";
    return {
      ...common(p),
      model: p.bgLow ? "Fig. 12.32(c) · 电流相加" : "Fig. 12.20 · 电压相加",
      actions: [
        {
          ...action(
            bent ? "移除曲率" : "加入曲率",
            { bgB: bent ? 0 : -2e-6 },
            bent,
          ),
          disabled: !!p.bgLockProcess,
          plot: "电压残差",
        },
        aim(true),
        aim(false),
        norm(p),
      ],
      metrics: [
        [
          p.bgLow ? "VBG" : "VREF",
          g.valid ? g.vo : null,
          "V",
          p.bgLow ? "bgScale" : "bgM",
        ],
        ["300 K 斜率", s.local, "V/°C", "bgA"],
        ["全温区峰峰", s.span, "V", "bgB"],
        ["全温区 TC", s.valid ? fmt(s.tc) + " ppm/°C" : null, "", "bgM"],
        ["标称权重", p.bgM, "倍", "bgM"],
        ["理想 m*", m, "倍", "bgM"],
        ["300 K 电压", s.vo, "V", "bgVbe"],
        ["有效 R₂ / R₁", g.ratio, "倍", "bgM"],
      ],
      controls: [
        weight(p),
        bend(p),
        slope(p),
        temp,
        area,
        ...optional(
          lockM,
          lockVos,
          lockProcess,
          junction(p),
          density,
          refR,
          tc(p),
          vos(p),
          network,
          ...(p.bgLow ? [scale] : []),
          rail,
          reverse,
          startBG,
        ),
      ],
      plots: tempPlots(p, s),
      formula: toTemp(p),
      terms,
      warning:
        g.reason ||
        noRange ||
        lock ||
        (localMissing ? "局部零斜率需要的 m 超出可调范围。" : undefined),
      steps: [
        "把 |VBE| 写成 VBE₀ + a(T − 300 K) + b(T − 300 K)²。a 为负，取 CTAT 分量。" +
          notes(p),
        "固定 n、理想镜像且电阻比不漂移时，在 300 K 令 a + m(kB/q) ln n = 0。" +
          (g.n > 1
            ? "理想权重为 " + fmt(m, "倍", 6) + "。"
            : "n ≤ 1 时不存在正权重。"),
        "当前输出来自各支路压降。" +
          (g.valid
            ? voltage(g.ctat) +
              " + " +
              voltage(g.ptat) +
              " = " +
              voltage(g.vo) +
              "。"
            : "工作点未建立。") +
          "教材约 1.25 V 对应另一组结压与偏置。",
        "局部斜率在 300 K 取导。全温区用 (Vmax − Vmin) / [V(300 K) × 165 °C] × 10⁶ ppm/°C。两种调节都只改 m。",
        "二次模型的最小峰峰误差出现在两端等高时。对有限增益或差分温漂，用 1 °C 网格搜索 m。" +
          (s.valid
            ? "当前峰峰误差 " + voltage(s.span) + "。"
            : "失效区段留空。"),
      ],
      insight: bent
        ? "温区中点在 42.5 °C。让 26.85 °C 处水平仍会留下二次弯曲。"
        : "标称的一阶抵消无法消除真实结压曲率。打开曲率再切换补偿目标。",
      links: [link("低压相加", "ref-low"), link("加误差", "ref-error"), toLink],
    };
  },
});

export const lowLesson = lab({
  id: "ref-low",
  title: "低压带隙",
  group: "温度补偿",
  question: "输出减半后，供电也能减半吗？",
  solve(p) {
    const g = bandPoint(p),
      low = !!p.bgLow;
    const grid = range(
      0.55,
      5,
      230,
      p.vdd,
      g.required,
      bandPoint({ ...p, bgLow: +!low }).required,
    );
    const vs = grid.map((vdd) => bandPoint({ ...p, vdd, bgLow: 0 })),
      is = grid.map((vdd) => bandPoint({ ...p, vdd, bgLow: 1 }));
    const ss = low ? is : vs,
      axis = { x: grid, xUnit: "V", key: "vdd", unit: "V" };
    return {
      ...common(p),
      model: low ? "Fig. 12.32(c) · R₄ 输出" : "Fig. 12.20 · Q₃ + R₂",
      actions: [
        action("电压相加", { bgLow: 0 }, !low),
        action(
          "电流相加 ×½",
          { bgLow: 1, bgScale: 0.5 },
          low && p.bgScale === 0.5,
        ),
        action("VDD = 0.6 V", { vdd: 0.6, bgLow: 1 }, p.vdd === 0.6),
        action("VDD = 1.1 V", { vdd: 1.1, bgLow: 1 }, p.vdd === 1.1),
      ],
      controls: [
        network,
        rail,
        ...(low ? [scale] : []),
        weight(p),
        startBG,
        ...optional(
          cmLo,
          cmTop,
          selfLoop,
          refR,
          area,
          density,
          temp,
          lockM,
          reverse,
        ),
      ],
      metrics: [
        [
          low ? "VBG" : "VREF",
          g.valid ? g.vo : null,
          "V",
          low ? "bgScale" : "bgM",
        ],
        [
          "M3 / M4 余量",
          g.mirrorMargin,
          "V",
          "bgRatio",
          g.mirrorMargin < 0 ? "bad" : "ok",
        ],
        [
          "输入共模余量",
          g.cmMargin,
          "V",
          "bgSense",
          g.cmMargin < 0 ? "bad" : "ok",
        ],
        [
          "M5 余量",
          g.outputMargin,
          "V",
          "bgMirrorErr",
          g.outputMargin < 0 ? "bad" : "ok",
        ],
        [
          "启动通路",
          p.bgStart ? "独立注入" : p.refSelfLoop ? "循环依赖" : "关断",
          "",
          "bgStart",
        ],
        ["P 到地余量", g.vg, "V", "vdd", g.vg < 0 ? "bad" : "ok"],
        ["I₄", g.coreValid ? g.i4 : null, "A", "bgR"],
        ["基准功耗", g.valid ? g.power : null, "W", "vdd"],
      ],
      plots: [
        {
          ...axis,
          title: "供电下限",
          lines: [
            trace(
              "电压相加",
              vs.map((q) => (q.valid ? q.vo : NaN)),
              blue,
              "bgM",
            ),
            trace(
              "电流相加",
              is.map((q) => (q.valid ? q.vo : NaN)),
              gold,
              "bgScale",
            ),
          ],
          caption: "仅绘出有工作点的区间。拖动电源观察哪条支路先失效。",
        },
        {
          ...axis,
          title: "余量",
          lines: [
            trace(
              "输入共模",
              ss.map((q) => q.cmMargin),
              violet,
              "bgSense",
            ),
            trace(
              "M3 / M4",
              ss.map((q) => q.mirrorMargin),
              blue,
              "bgRatio",
            ),
            trace(
              "M5",
              ss.map((q) => q.outputMargin),
              gold,
              "bgMirrorErr",
            ),
            trace(
              "P",
              ss.map((q) => q.vg),
              mint,
              "vdd",
            ),
          ],
          markers: [{ y: 0, label: "失效边界", color: red }],
          caption: "负值为按目标电流反推的压降缺口。",
        },
      ],
      formula: toTemp(p),
      terms,
      warning: g.reason || undefined,
      steps: [
        "传统结构使 I₄ R₂ 与 |VBE₃| 串联。低压结构改接 R₂ 与 R₃，先将两路电流相加。",
        "在 X ≈ Y、等流且 R₂ = R₃ 时，I₄ = ΔVBE/R₁ + |VBE₁|/R₂。M5 再将相同电流送入接地的 R₄。" +
          (p.bgRatio !== 1 ? "本例将 R₃ 按电流比例反向缩放。" : ""),
        "若 R₄ / R₂ = 0.5，两个分量一起减半。" +
          (g.valid
            ? "当前输出 " + voltage(g.vo) + "。"
            : "当前供电或启动条件不满足。"),
        "检查 VDD ≥ max(X,Y) + VOV₄，P ≥ 0，VDD ≥ VBG + VOV₅，两个输入还要落入运放共模窗口。启动支路只解决冷启动。",
      ],
      insight: "低压结构多出两条泄放支路，输出压降降低，静态电流增加。",
      links: [
        link("看失调", "ref-error"),
        link("负载脉冲", "ref-load"),
        toLink,
      ],
    };
  },
});

export const errorLesson = lab({
  id: "ref-error",
  title: "失调与电源耦合",
  group: "基准精度",
  question: "给运放 1 mV 失调，输出偏向哪一边？",
  solve(p) {
    const m = referenceLoop(p),
      g = m.g,
      low = !!p.bgLow;
    const supply = range(0.55, 5, 231, p.vdd, g.required);
    const supplyV = supply.map((vdd) => bandPoint({ ...p, vdd }));
    const xs = range(-0.005, 0.005, 241, p.bgVos),
      clear = bandPoint({ ...p, bgVos: 0 });
    const vs = xs.map((bgVos) => bandPoint({ ...p, bgVos }));
    const errors = (
      key: string,
      name: string,
      min: number,
      max: number,
      step: number,
    ) => locked(slider(key, name, min, max, "", step), p.bgLockProcess);
    const coupling = !!(p.bgLine || p.bgHF || p.bgFinite);
    const b = calibrated;
    const ideal = bandPoint({ ...p, ...b });
    const offset = g.valid && clear.valid ? g.vo - clear.vo : null;
    const gain = low
      ? "ΔVBG ≈ −R₄ (1/R₁ + 1/R₂) VOS"
      : "ΔVREF ≈ −(R₂ / R₁) VOS";
    const ac = !!(m.valid && g.valid && coupling);
    return {
      ...common(p),
      model: "Fig. 12.33 · 静态解 + 小信号",
      actions: [
        {
          ...action("失调 +1 mV", {
            ...idealReference,
            bgLow: 1,
            bgVos: 0.001,
          }),
          plot: "失调传递",
          disabled: clamped(p),
        },
        {
          ...action("有限增益", { bgFinite: +!p.bgFinite }, !!p.bgFinite),
          plot: "直流调整率",
        },
        {
          ...action(
            "供电耦合",
            { bgLine: p.bgLine ? 0 : 0.0005, bgHF: p.bgLine ? 0 : 0.002 },
            !!p.bgLine,
          ),
          plot: "交流 PSRR",
        },
        {
          ...action("移除非理想", b),
          disabled: !!(p.bgLockProcess || p.bgLockVos),
        },
      ],
      controls: [
        network,
        vos(p),
        rail,
        toggle("bgFinite", "有限运放增益"),
        ...(p.bgFinite
          ? [slider("bgGain", "直流增益 A", 100, 1e6, "V/V", 10, { log: true })]
          : []),
        errors("bgMirrorErr", "M5 相对误差", -0.05, 0.05, 0.0001),
        errors("bgRatioErr", "R₂/R₁ 相对误差", -0.05, 0.05, 0.0001),
        ...optional(
          tc(p),
          errors("bgDTc", "差分温系数 / K", -0.002, 0.002, 1e-5),
          slider("bgLine", "输入供电耦合", -0.005, 0.005, "V/V", 0.00001),
          slider("bgHF", "馈通电容 / Cₚ", 0, 0.1, "", 0.0001),
          temp,
          weight(p),
          ...(low ? [scale] : []),
          lockVos,
          lockProcess,
          lockM,
          reverse,
          startBG,
        ),
      ],
      metrics: [
        ["当前输出", g.valid ? g.vo : null, "V", low ? "bgScale" : "bgM"],
        ["仅失调偏差", offset, "V", "bgVos"],
        ["失调增益", g.valid ? g.vosGain : null, "V/V", "bgVos"],
        ["直流 dV/dVDD", g.valid ? g.line : null, "V/V", "bgLine"],
        [
          "总偏差",
          g.valid && ideal.valid ? g.vo - ideal.vo : null,
          "V",
          "bgRatioErr",
        ],
        ["X − Y", g.coreValid ? g.error : null, "V", "bgGain"],
        ["运放增益", p.bgFinite ? fmt(p.bgGain, "V/V") : "∞", "", "bgFinite"],
      ],
      plots: [
        {
          title: "失调传递",
          x: xs,
          xUnit: "V",
          unit: "V",
          ...(!p.bgLockVos ? { key: "bgVos" } : { cursor: p.bgVos }),
          lines: [
            trace(
              "相对 VOS = 0",
              vs.map((q) => (q.valid && clear.valid ? q.vo - clear.vo : NaN)),
              gold,
              "bgVos",
            ),
            {
              ...trace(
                "理想一阶",
                xs.map((v) => -(low ? g.r4 : g.r2) * g.G * v),
                blue,
                "bgM",
              ),
              dash: true,
            },
          ],
          caption: "纵轴只扣除零失调输出，其他误差保持不变。",
        },
        {
          title: "直流调整率",
          x: supply,
          xUnit: "V",
          unit: "V",
          key: "vdd",
          lines: [
            trace(
              "Vout",
              supplyV.map((q) => (q.valid ? q.vo : NaN)),
              mint,
              "bgLine",
            ),
          ],
          caption: "直流扫电源得到斜率 dVout/dVDD。有效区间外暂停输出。",
        },
        {
          title: "交流 PSRR",
          x: m.f,
          xUnit: "Hz",
          unit: "dB",
          log: true,
          lines: [
            trace(
              "PSRR",
              m.f.map((_, i) => (ac ? m.psrr[i] : NaN)),
              violet,
              "bgHF",
            ),
          ],
          caption: !coupling
            ? "没有供电耦合。PSRR 理想无穷大。"
            : "−20 log₁₀ |vout / vdd|，小信号等效路径与直流导数在零频一致。",
        },
        ...tempPlots(p).slice(1, 2),
      ],
      formula: gain,
      terms,
      warning: g.reason || undefined,
      steps: [
        "正失调放在运放同相端。有限增益下 P = A [Y + VOS + h(VDD − 3 V) − X]，与 M4 的平方律联立求 P。",
        "X − Y 增大使 R₁ 电流减小。低压网络还有 Y/R₂ 同时减小。令 A 足够大、单位镜像，忽略失调造成的密度比微扰，得到 " +
          gain +
          "。",
        "保持其余参数固定，取 VOS = 0 为对照。" +
          (offset !== null
            ? "当前偏移 " + voltage(offset) + "。"
            : "当前输出不可用。") +
          "镜像误差独立施加于 M5，电阻比误差作用于 R₂，R₃ 和 R₄ 按比例跟踪。",
        "交流路径使用偏置节点的两极点环路。直流按工作点导数校准，高频按 Cfeed = hF Cₚ 加入供电前馈。PSRR 与实际版图有关。",
      ],
      insight:
        "1 mV 输入偏差可被电阻网络放大数倍。失调与电阻误差的符号还可能相互抵消。",
      links: [
        link("温度补偿", "ref-band"),
        link("看供电与负载", "ref-load"),
        toLink,
      ],
    };
  },
});
