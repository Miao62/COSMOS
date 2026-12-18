import {
  action,
  choice,
  slider,
  toggle,
  type Params,
  type Action,
  type Control,
} from "../../studio/types";
import { topologyNames, modeNames } from "../../analog/design";
import type { Analysis } from "../../analog/stability/analysis";
import { stabilityDefaults } from "../../analog/stability/analysis";
import { equalPoles } from "../../analog/stability/factors";
import { cancelResistance } from "../../analog/stability/physics";
import { unit, BODE } from "./shared";

export type Laboratory = "loop" | "factors" | "single" | "miller" | "opt";
const extra = { advanced: true };
const log = { log: true };
export const β = (p: Params) =>
  slider("beta", "反馈 β", 0, Math.max(1, p.beta), "", 0.001);
export const target = () =>
  slider("targetPM", "目标 PM", 10, 100, "°", 0.5, {
    hint: "60°–70° 是常见参考，判稳仍看闭环根。",
  });
export const load = (p: Params, label = "外接 CL") =>
  slider(
    "cl",
    label,
    Math.min(0.1e-12, p.cl),
    Math.max(100e-12, p.cl),
    "F",
    undefined,
    log,
  );
export function compensationFields(p: Params, gm2: number): Control[] {
  const g = gm2 > 0 && Number.isFinite(gm2) ? gm2 : 0.001;
  return [
    slider("cc", "补偿 Cc", 0, Math.max(12e-12, p.cc), "F", undefined),
    slider("rz", "调零 Rz", 0, Math.max(4 / g, p.rz), "Ω", undefined, {
      disabled: p.cc <= 0,
      hint: !p.cc
        ? "Cc 已断开，Rz 不参与方程。"
        : p.stSnap
          ? "卡位 0、" + unit(1 / g, "Ω") + "、" + unit(2 / g, "Ω")
          : "",
    }),
    toggle("stSnap", "Rz 滑块卡位", { ...extra, defaultValue: 1 }),
  ];
}
function devices({ p, o }: Analysis, lab: Laboratory): Control[] {
  const many = lab === "single";
  const manual = p.mode === 1 || !p.linkR;
  const showInput = lab === "single" || lab === "miller";
  const values: Control[] = [
    choice("mode", "参数来源", modeNames, {
      group: "工作点",
      advanced: !many,
      hint: p.mode
        ? "gm 与各级输出电阻独立设定。"
        : "gm 来自工作点。" +
          (p.linkR ? "电阻由器件推导。" : "电阻已解除联动。"),
    }),
  ];
  if (p.mode) {
    values.push(
      slider(
        "gm1",
        o.two ? "一级 gm₁" : "跨导 Gm",
        Math.min(2e-6, p.gm1),
        Math.max(5e-3, p.gm1),
        "S",
        undefined,
        { ...log, advanced: !showInput },
      ),
    );
    if (o.two)
      values.push(
        slider(
          "gm2",
          "二级 gm₂",
          Math.min(10e-6, p.gm2),
          Math.max(0.02, p.gm2),
          "S",
          undefined,
          { ...log, advanced: lab !== "miller" },
        ),
      );
    if (p.stLimit) {
      values.push(
        slider(
          "iss",
          "尾电流 ISS",
          Math.min(1e-6, p.iss),
          Math.max(5e-4, p.iss),
          "A",
          undefined,
          {
            ...log,
            ...extra,
            hint: "等效跨导独立。电流影响限流和内部节点估计。",
          },
        ),
      );
      if (o.two)
        values.push(
          slider(
            "i2",
            "二级电流 I₂",
            Math.min(1e-6, p.i2),
            Math.max(2e-3, p.i2),
            "A",
            undefined,
            { ...log, ...extra },
          ),
        );
    }
  } else {
    if (!p.bias)
      values.push(
        slider(
          "iss",
          "尾电流 ISS",
          Math.min(1e-6, p.iss),
          Math.max(5e-4, p.iss),
          "A",
          undefined,
          { ...log, advanced: !showInput, focus: "gm1" },
        ),
      );
    else
      values.push(
        slider(
          "mirror",
          "尾源镜像比",
          0.1,
          Math.max(15, p.mirror),
          "倍",
          undefined,
          { ...log, advanced: !showInput, focus: "gm1" },
        ),
      );
    if (o.two)
      values.push(
        slider(
          "i2",
          p.linkSecond ? "二级基准 I₂" : "二级电流 I₂",
          Math.min(1e-6, p.i2),
          Math.max(2e-3, p.i2),
          "A",
          undefined,
          { ...log, advanced: lab !== "miller", focus: "gm2" },
        ),
      );
    values.push(toggle("linkR", "器件决定 rₒ", { advanced: !many }));
    values.push(
      slider(
        "vdd",
        "电源 VDD",
        Math.min(0.5, p.vdd),
        Math.max(5, p.vdd),
        "V",
        0.01,
        { advanced: o.valid },
      ),
    );
    values.push(
      slider("vcm", "输入共模", 0, Math.max(p.vdd, p.vcm), "V", 0.01, {
        advanced: o.valid,
      }),
    );
    if (!p.useCM || !o.differential)
      values.push(
        slider("outCm", "输出共模", 0, Math.max(p.vdd, p.outCm), "V", 0.01, {
          advanced: o.valid,
        }),
      );
  }
  if (manual) {
    values.push(
      slider(
        "r1",
        o.two ? "一级 R₁" : "输出 Rₒ",
        Math.min(1e3, p.r1),
        Math.max(1e10, p.r1),
        "Ω",
        undefined,
        { ...log, advanced: !many },
      ),
    );
    if (o.two)
      values.push(
        slider(
          "r2",
          "二级 R₂",
          Math.min(1e3, p.r2),
          Math.max(1e8, p.r2),
          "Ω",
          undefined,
          { ...log, ...extra },
        ),
      );
  }
  if (o.two)
    values.push(
      slider(
        "c1",
        "级间 C₁",
        Math.min(0.01e-12, p.c1),
        Math.max(5e-12, p.c1),
        "F",
        undefined,
        { ...extra, ...log },
      ),
    );
  if (o.differential)
    values.push(
      toggle("crossLoad", "CL 跨差分端", {
        ...extra,
        hint: "跨端时，差模半电路每端看见 2CL。",
      }),
    );
  if (o.telescope || o.folded) {
    values.push(
      slider(
        "cx",
        "内部 CX",
        Math.min(0.01e-12, p.cx),
        Math.max(5e-12, p.cx),
        "F",
        undefined,
        { ...log, advanced: !many },
      ),
    );
    values.push(slider("eta", "体效应 η", 0, 1, "", 0.01, extra));
  } else if (o.two || p.topo === 0) {
    values.push(toggle("mirrorPole", "计入镜像节点", { advanced: !many }));
    if (p.mirrorPole)
      values.push(
        slider(
          "cmirror",
          "镜像 CM",
          Math.min(0.01e-12, p.cmirror),
          Math.max(5e-12, p.cmirror),
          "F",
          undefined,
          { ...log, advanced: !many },
        ),
      );
  }
  values.push(toggle("parasitics", "计入器件寄生", extra));
  return values;
}
function factorFields(p: Params): Control[] {
  const list = [
    choice("stOrder", "极点数", ["一阶", "二阶", "三阶"]),
    slider("stGain", "前向 A₀", 0.1, 200, "V/V", undefined, log),
    β(p),
    choice("stZero", "零点", ["无", "左半平面", "右半平面"]),
  ];
  if (p.stZero)
    list.push(slider("stZeroHz", "零点 fz", 1e3, 1e9, "Hz", undefined, log));
  if (p.stOrder > 0) list.push(toggle("stTogether", "统一极点频率"));
  for (let i = 0; i <= (p.stTogether ? 0 : p.stOrder); i++)
    list.push(
      slider(
        "stPole" + (i + 1),
        p.stTogether ? "极点 fp" : "极点 fp" + (i + 1),
        1e3,
        1e9,
        "Hz",
        undefined,
        log,
      ),
    );
  return list;
}

export function designControls(a: Analysis, lab: Laboratory): Control[] {
  const { o, p, independent } = a;
  const list: Control[] = [];
  if (independent) list.push(...factorFields(p));
  else {
    if (lab === "opt") list.push(target());
    if (lab === "loop") list.push(choice("topo", "拓扑", topologyNames));
    if (lab === "single" && !o.two)
      list.push(choice("topo", "拓扑", topologyNames));
    list.push(β(p));
    if (lab === "miller" && o.two) list.push(...compensationFields(p, o.gm2));
    list.push(
      load(
        p,
        o.differential ? (p.crossLoad ? "跨端 CL" : "每端 CL") : "外接 CL",
      ),
    );
    if (o.two && lab !== "miller" && lab !== "single")
      list.push(...compensationFields(p, o.gm2));
    if (o.two && lab === "single")
      list.push(
        ...compensationFields(p, o.gm2).map((c) => ({ ...c, advanced: true })),
      );
    list.push(...devices(a, lab));
  }
  if (lab !== "opt") list.push({ ...target(), ...extra, group: "裕度与阶跃" });
  if (!independent)
    list.push(
      toggle("stLimit", "限流大信号", {
        ...extra,
        hint: "切到阶跃图查看。PM 来自静态点线性化。",
      }),
    );
  list.push(
    slider(
      "stepV",
      "输入阶跃",
      Math.min(0.1e-3, p.stepV),
      Math.max(2, p.stepV),
      "V",
      undefined,
      { ...log, ...extra },
    ),
  );
  list.push(
    slider(
      "errDyn",
      "相对误差带",
      Math.min(1e-5, p.errDyn),
      Math.max(0.1, p.errDyn),
      "",
      undefined,
      { ...log, advanced: lab !== "opt", percent: true },
    ),
  );
  list.push(toggle("stManual", "指定扫频范围", { ...extra, group: "Bode" }));
  if (p.stManual) {
    list.push(
      slider("stLo", "下限", 1e-3, 1e12, "Hz", undefined, { ...extra, ...log }),
    );
    list.push(
      slider("stHi", "上限", 1e-2, 1e15, "Hz", undefined, { ...extra, ...log }),
    );
  }
  return list.map((c) =>
    c.key in stabilityDefaults
      ? { ...c, defaultValue: stabilityDefaults[c.key] }
      : c,
  );
}
export function compensationPatch(a: Analysis, n: number): Params {
  const { p, o } = a;
  const gm2 = o.gm2 > 0 ? o.gm2 : p.gm2;
  const cc = p.cc || 1e-12;
  return { topo: 4, cc: n < 0 ? 0 : cc, rz: n < 0 ? p.rz : n / gm2 };
}
export function cancelPatch(a: Analysis): Params {
  const cc = a.p.cc || 1e-12;
  return { topo: 4, cc, rz: cancelResistance(a.o, cc) };
}
export function quickActions(a: Analysis, lab: Laboratory): Action[] {
  const { p, o, q } = a;
  const jump = (name: string, f: number): Action => ({
    label: "定位 " + name,
    plot: BODE,
    cursor: f,
    disabled: !Number.isFinite(f),
    title: Number.isFinite(f)
      ? "跳至 " + unit(f, "Hz")
      : "范围内未找到 " + name,
  });
  if (lab === "factors")
    return [
      ...[4, 8, 16].map((k) =>
        action(
          "K = " + k,
          equalPoles(k),
          p.stTogether === 1 &&
            p.stOrder === 2 &&
            !p.stZero &&
            p.stPole1 === 1e6 &&
            p.beta === 1 &&
            p.stGain === k,
        ),
      ),
      { label: "回到 OTA", send: { target: "st-loop", values: {} } },
    ];
  if (lab === "single")
    return [
      action("五管", { topo: 0, mirrorPole: 1 }, p.topo === 0),
      action("套筒", { topo: 2 }, p.topo === 2),
      { label: "CL ×3", set: { cl: p.cl * 3 }, disabled: p.cl >= 100e-12 },
      {
        label: "Rₒ ×3",
        set: {
          r1: o.r1 * 3,
          ...(!p.mode && p.linkR ? { linkR: 0, r2: o.r2 } : {}),
        },
        disabled: !o.valid || o.two || o.r1 >= 1e10,
        title:
          !p.mode && p.linkR
            ? "切换为独立电阻，对输出电阻乘三"
            : "只提高输出电阻",
      },
    ];
  if (lab === "miller" || lab === "opt") {
    if (!o.two)
      return [
        action("切到两级", { topo: 4 }),
        { label: "按当前拓扑分析", send: { target: "st-loop", values: {} } },
      ];
    const n = p.rz * o.gm2;
    const selected = (k: number) => !!p.cc && Math.abs(n - k) < 1e-8;
    return [
      action("无补偿", compensationPatch(a, -1), !p.cc),
      action("只接 Cc", compensationPatch(a, 0), selected(0)),
      action("Rz = 1/gm₂", compensationPatch(a, 1), selected(1)),
      action("Rz = 2/gm₂", compensationPatch(a, 2), selected(2)),
    ];
  }
  return [
    jump("GX", q.gx),
    jump("PX", q.px),
    action(p.beta ? "断开反馈" : "单位反馈", { beta: p.beta ? 0 : 1 }),
    { label: "独立极零点", send: { target: "st-factors", values: {} } },
  ];
}
