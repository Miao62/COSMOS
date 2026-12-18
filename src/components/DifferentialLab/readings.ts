import { fmt } from "../../amplifier/units";
import { sweepTailFrequencyResponse } from "../../differential/mna2x2";
import type { DiffAnalysis, DiffDesign } from "../../differential/types";
import { targets, type Field } from "./session";

export type Reading = [label: string, value: string, control: Field];

export function readings(
  d: DiffDesign,
  a: DiffAnalysis,
  tab: string,
): { title: string; items: Reading[] } {
  const { experiment: id, values: v, patches: p } = d;
  const { matrix: m, gilbert: g, eff: e, icmr: h, linear: l } = a;
  const k = targets(d);
  const adm: Reading = ["差模增益", fmt(m.aDmDm, "V/V"), k.output];
  const acm: Reading = ["共模增益", fmt(m.aCmCm, "V/V"), k.tail];
  const leak: Reading = ["CM → DM", fmt(m.aCmDm, "V/V"), k.mismatch];
  const se = d.cmrrMode === "single-ended";
  const cmrr: Reading = [
    se ? "单端 CMRR" : "CMRR",
    fmt(se ? m.cmrrSeDb : m.cmrrDiffDb, "dB"),
    k.mismatch,
  ];
  const trans: Reading = [
    "有效 Gₘ",
    fmt(m.gmBranchDiff, "S"),
    p.rs ? "rs" : k.device,
  ];
  const power: Reading = ["功耗", fmt(a.powerW, "W"), "vdd"];
  const swing: Reading = [
    "单端可用摆幅",
    fmt(h.singleEndedSwing, "Vpp"),
    "vcm",
  ];
  const gainTitle = "零差模小信号";
  if (id === "gilbert")
    return {
      title: "合成输出",
      items: [
        ["净增益", fmt(g.avNet, "V/V"), "rd"],
        ["电流 A", fmt(g.iss1, "A"), k.gilbert],
        ["电流 B", fmt(g.iss2, "A"), k.gilbert],
        power,
      ],
    };
  if (tab === "频响") {
    const f = sweepTailFrequencyResponse(d, e, 1, v.freqHz)[0];
    return {
      title: "频响 · " + fmt(v.freqHz, "Hz"),
      items: [
        ["差分 CMRR", fmt(f.cmrrDb, "dB"), "freqHz"],
        ["|Zₛₛ|", fmt(f.zssMag, "Ω"), p.cp ? "cp" : k.tail],
        ["CM → CM", fmt(f.aCmCmDb, "dB"), k.tail],
        ["CM → DM", fmt(f.aCmDmDb, "dB"), k.mismatch],
      ],
    };
  }
  if (tab === "余量")
    return {
      title: "零差模输入范围与摆幅",
      items: [
        [
          "共模下限",
          fmt(h.validForTopology ? h.vcmMinZeroDm : null, "V"),
          p.pseudoDiff ? "vcm" : "vovTail",
        ],
        [
          "共模上限",
          fmt(h.validForTopology ? h.vcmMaxZeroDm : null, "V"),
          "vdd",
        ],
        swing,
        ["差分可用摆幅", fmt(h.diffSwingSatBound, "Vpp"), k.output],
      ],
    };
  if (id === "vga")
    return {
      title: "尾电流调增益",
      items: [
        ["差模增益", fmt(a.vga.av, "V/V"), "rd"],
        ["跨导", fmt(a.vga.gm, "S"), "iss"],
        ["输出共模", fmt(a.vga.voutCm, "V"), "vdd"],
        power,
      ],
    };
  if (id === "vp")
    return {
      title: "公共源极",
      items: [
        ["直流 VP", fmt(a.point.vp, "V"), "vcm"],
        ["VOV₀", fmt(e.vov0, "V"), k.device],
        ["vₚ / vcm", fmt(m.vpOverVcm), k.tail],
        ["vₚ / vid", fmt(m.vpOverVid), "vdiff"],
      ],
    };
  if (id === "degenerated")
    return {
      title: "零差模与线性范围",
      items: [
        adm,
        trans,
        ["5% 窗口 ±", fmt(l.vdiff5Pct, "V"), "vdiff"],
        ["静态压降", fmt(l.vrsDcDrop, "V"), p.rs ? "rs" : "iss"],
      ],
    };
  if (id === "active-load" || id === "cascode")
    return {
      title: "增益与余量",
      items: [
        adm,
        [
          "半电路 Rₒ",
          fmt(m.routHalf, "Ω"),
          d.load === "resistor" ? "rd" : "roP",
        ],
        ["输出共模", fmt(a.point.vocm, "V"), k.output],
        swing,
      ],
    };
  if (p.mismatch && id === "mismatch")
    return {
      title: gainTitle,
      items: [
        adm,
        leak,
        cmrr,
        ["输入失调", fmt(a.dcZeroDm.vOsIn, "V"), "deltaVthMv"],
      ],
    };
  return {
    title: gainTitle,
    items: [
      adm,
      acm,
      cmrr,
      tab === "波形" || id === "common-mode" ? leak : trans,
    ],
  };
}
