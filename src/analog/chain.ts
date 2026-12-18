import type { Metric, Params } from "../studio/types";
import { fmt } from "../studio/types";
import { assessLoop } from "./loop";
import { forward } from "./network";
import { operating } from "./operating";
import { otaDefaults, biasNames, topologyNames } from "./design";
import { constantGmPreset } from "./reference/defaults";
import { inputNoise, outputLimits } from "./opamp/quality";
import { slewStep } from "./opamp/slew";

export const jointDefaults: Params = {
  otaSwingMin: 1,
  otaNoiseMax: 100e-6,
  otaBWMin: 10e6,
  otaSrMin: 10e6,
};
export const caseNames = ["原始尺寸", "半 μ · 恒流", "半 μ · 恒 gm"];
// Loading a named case resets ONLY the electrical test fixture. A free sweep
// below keeps the user's geometry, bias source, extra poles and compensation.
export function fixture(i: number): Params {
  return {
    ...constantGmPreset,
    ...otaDefaults,
    mode: 0,
    mu: i === 0 ? 1 : 0.5,
    bias: i === 2 ? 2 : 0,
  };
}
// Compare transistor and compensation changes under the same targets.
// The user's acceptance criteria, stimulus and noise band are not presets.
export function loadCase(p: Params, i: number) {
  const next: Params = i < 0 ? { ...otaDefaults, mode: 1 } : fixture(i);
  for (const key of [
    "targetPM",
    "targetGain",
    "errDC",
    "errDyn",
    "ts",
    "stepV",
    "ampPk",
    "sineHz",
    "pMax",
    "noiseL",
    "noiseH",
  ])
    if (Number.isFinite(p[key])) next[key] = p[key];
  return next;
}
const exact = (a: number, b: number) =>
  Number.isFinite(a) && Math.abs(a - b) <= Math.max(1e-24, Math.abs(b) * 1e-9);
export function controlled(p: Params) {
  const groups: [string, string][] = [
    ["两级器件模型", "topo mode"],
    ["温度或供电", "vdd temp ambient"],
    ["输入级尺寸与电流", "iss kn kp wlN wlP wlTail ln lp vth vthp vcm outCm"],
    [
      "参考支路或镜像比",
      "bRef refK refRs refTc refSC mirror refStart refSelfLoop",
    ],
    ["输出电阻模型", "lambdaN lambdaP linkR lambdaScale"],
    ["输出级尺寸或偏置", "i2 wlDrive wlSink"],
    ["补偿、负载或反馈", "cc rz c1 cl beta"],
    ["镜像节点极点", "mirrorPole"],
    ["尺寸寄生电容", "parasitics"],
    ["第二级电流联动", "linkSecond"],
    ["额外偏置支路", "ibExtra useCM"],
  ];
  const def = fixture(0);
  const reasons = groups
    .filter(([, keys]) => keys.split(" ").some((k) => !exact(p[k], def[k])))
    .map(([reason]) => reason);
  const id = caseNames.findIndex((_, i) => {
    const x = fixture(i);
    return exact(p.mu, x.mu) && exact(p.bias, x.bias);
  });
  if (id < 0) reasons.push("自选迁移率或偏置");
  if (!operating(p).valid) reasons.push("工作点无效");
  return { id: reasons.length ? -1 : id, reasons };
}
export function stages(p: Params) {
  const o = operating(p);
  const a = forward(p, o),
    l = assessLoop(a, p.beta);
  return { o, l, a };
}
export const cases = () =>
  caseNames.map((label, i) => ({
    label,
    p: fixture(i),
    ...stages(fixture(i)),
  }));
export type Diagnostic = {
  key: string;
  label: string;
  v: number;
  unit: string;
  pass: boolean;
  goal: string;
  tip: string;
  focus: string;
  target: string;
};
export function dashboard(values: Params) {
  const p: Params = { ...otaDefaults, ...jointDefaults, ...values };
  const { o, l, a } = stages(p);
  const valid = o.valid && l.state !== "invalid",
    stable = valid && l.stable;
  const limits = outputLimits(p, o);
  const noise = inputNoise(p, o);
  const step = valid ? slewStep(p, o, { count: 411 }) : null;
  const settled =
    stable && o.margin >= -1e-10 && step?.resolved && !step.anyClip
      ? step.settling
      : NaN;
  const accuracy = stable && p.beta > 0 ? 1 / (1 + o.a0 * p.beta) : NaN;
  const perPin = o.differential ? "每端" : "单端";
  const rated = (x: number) => (valid ? x : NaN);
  const headroom = Number.isFinite(o.margin) && o.margin >= -1e-10;
  const physical = (x: number) => (headroom ? rated(x) : NaN);
  const tests: Diagnostic[] = [];
  const add = (
    key: string,
    label: string,
    v: number,
    unit: string,
    goal: number,
    above: boolean,
    tip: string,
    focus: string,
    target: string,
  ) => {
    tests.push({
      key,
      label,
      v,
      unit,
      pass: Number.isFinite(v) && (above ? v >= goal : v <= goal),
      goal:
        (above ? "≥ " : "≤ ") +
        (unit === "V/µs"
          ? Number(goal.toPrecision(4)) + " " + unit
          : fmt(goal, unit)),
      tip,
      focus,
      target,
    });
  };
  add(
    "targetPM",
    "相位裕度",
    stable ? l.pm : NaN,
    "°",
    p.targetPM,
    true,
    o.two
      ? "先看交越点附近的第二极点，试调 Cc 与 Rz。"
      : "核对负载和非主极点，检查交越频率。",
    o.two ? "cc" : "cl",
    "st-loop",
  );
  add(
    "errDC",
    "静态误差",
    accuracy * 100,
    "%",
    p.errDC * 100,
    false,
    "在相同反馈下，提高第一级输出电阻或跨导。",
    p.mode ? "r1" : "wlN",
    "op-ota",
  );
  add(
    "ts",
    "建立时间",
    settled,
    "s",
    p.ts,
    false,
    step?.anyClip
      ? "减小阶跃，先让输入、输出都留在可用范围。"
      : "检查限流和振铃，再分配偏置或补偿。",
    "stepV",
    "op-slew",
  );
  add(
    "otaSwingMin",
    perPin + "摆幅",
    physical(o.swing),
    "V",
    p.otaSwingMin,
    true,
    "检查所需过驱动和输出共模位置。",
    p.useCM && o.differential ? "cmScale" : "outCm",
    "op-ota",
  );
  add(
    "otaBWMin",
    "估算 GBW",
    rated(o.gbw),
    "Hz",
    p.otaBWMin,
    true,
    "提高输入跨导或减小负载，同时检查相位裕度。",
    o.two ? "cc" : "cl",
    "st-loop",
  );
  add(
    "otaSrMin",
    perPin + "压摆率",
    physical(limits.positive) * 1e-6,
    "V/µs",
    p.otaSrMin * 1e-6,
    true,
    "受限于" + limits.limit + "，检查充放电电流和电容之比。",
    o.two && limits.first < limits.second ? "cc" : "cl",
    "op-slew",
  );
  add(
    "otaNoiseMax",
    "输入积分噪声",
    noise.rms,
    "V",
    p.otaNoiseMax,
    false,
    "检查输入对面积、跨导和同一积分带宽下的噪声源。",
    "noiseH",
    "op-error",
  );
  add(
    "pMax",
    "含基准功耗",
    rated(o.power),
    "W",
    p.pMax,
    false,
    "检查偏置源和镜像比，折叠支路与第二级单独计入。",
    p.mode || p.bias === 0 ? "iss" : "mirror",
    "ref-bias",
  );
  const warning = !valid
    ? o.reason || "请检查当前反馈参数"
    : !headroom
      ? "等效增益仍可求解，器件余量不足，摆幅、压摆率与建立时间不予验收。"
      : !stable
        ? "闭环" + l.status + "，不能报告建立时间"
        : step?.anyClip
          ? "阶跃触及电压限幅，不能以线性终值验收建立时间"
          : !step?.resolved
            ? "振荡过快，当前时域分辨率不足"
            : undefined;
  const status = (t: Diagnostic) =>
    Number.isFinite(t.v) ? (t.pass ? "ok" : "warn") : "bad";
  const metrics: Metric[] = [
    ["输入跨导 Gₘ₁", rated(o.gm1), "S", p.mode ? "gm1" : "mu"],
    ["直流增益 A₀", rated(o.a0), "V/V", p.mode || !p.linkR ? "r1" : "linkR"],
    ["交越 GX", l.gx, "Hz", o.two ? "cc" : "cl"],
    ["相位裕度", l.pm, "°", o.two && p.cc ? "rz" : "beta", status(tests[0])],
    ...tests
      .slice(1)
      .map((d): Metric => [d.label, d.v, d.unit, d.focus, status(d)]),
    ["拓扑", topologyNames[p.topo], "", "topo"],
    [
      "偏置",
      p.mode ? "独立等效" : biasNames[p.bias],
      "",
      p.mode ? "mode" : "bias",
    ],
    ["闭环状态", l.status, "", "beta", stable ? "ok" : "bad"],
    ["尾电流", o.itail, "A", p.mode || !p.bias ? "iss" : "mirror"],
    ["输入对每支", o.id, "A", p.mode ? "iss" : "mu"],
    ["一级 R₁", rated(o.r1), "Ω", p.mode || !p.linkR ? "r1" : "linkR"],
    ["余量下限", o.margin, "V", "vcm", o.margin < 0 ? "bad" : "ok"],
    ["核心功耗", rated(o.corePower), "W", o.two ? "i2" : "vdd"],
    ["环路系数 β", p.beta, "", "beta"],
    ["负载 Cʟ", p.cl, "F", "cl"],
    ["闭环带宽", l.bw, "Hz", "beta"],
    ["开环单位增益", l.unity, "Hz", "beta"],
    [
      "阶跃状态",
      !step
        ? "工作点无效"
        : step.anyClip
          ? "电压限幅"
          : step.anyLimit
            ? "电流受限"
            : step.resolved
              ? "线性区"
              : "未解析",
      "",
      "stepV",
    ],
    ["噪声下限", p.noiseL, "Hz", "noiseL"],
    ["噪声上限", p.noiseH, "Hz", "noiseH"],
  ];
  if (o.two)
    metrics.push(
      ["补偿 Cc", p.cc, "F", "cc"],
      ["调零 Rz", p.cc ? p.rz : null, "Ω", p.cc ? "rz" : "cc"],
      ["二级 gm₂", rated(o.gm2), "S", p.mode ? "gm2" : "i2"],
      ["二级 R₂", rated(o.r2), "Ω", p.mode || !p.linkR ? "r2" : "linkR"],
    );
  return {
    p,
    o,
    l,
    a,
    valid,
    stable,
    step,
    limits,
    noise,
    accuracy,
    settled,
    tests,
    metrics,
    warning,
    controlled: controlled(p),
  };
}
export type Analysis = ReturnType<typeof dashboard>;
