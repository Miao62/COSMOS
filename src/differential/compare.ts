import { sweepTailFrequencyResponse } from "./mna2x2";
import { fmt } from "../amplifier/units";
import { analyzeDifferential, defaultDiffDesign } from "./solver";
import type { DiffComparePreset, DiffDesign } from "./types";

export interface DiffCompareRow {
  key: string;
  label: string;
  aText: string;
  bText: string;
  note: string;
}

export function buildComparePresets(): DiffComparePreset[] {
  const base = defaultDiffDesign("basic");

  // 1. 伪差分结构 vs 真正差分对
  const p1A: DiffDesign = {
    ...base,
    patches: { ...base.patches, pseudoDiff: true, rss: false },
    values: {
      ...base.values,
      vcm: base.values.vth0 + Math.sqrt(base.values.iss / 0.0044),
    },
    inputPattern: "pure-cm",
  };
  const p1B: DiffDesign = {
    ...base,
    patches: { ...base.patches, pseudoDiff: false, rss: true },
    values: { ...base.values, rss: 40e3 },
    inputPattern: "pure-cm",
  };

  // 2. 理想尾电流源 vs 非理想尾电流源
  const p2A: DiffDesign = {
    ...base,
    experiment: "common-mode",
    patches: { ...base.patches, rss: false, cp: false },
  };
  const p2B: DiffDesign = {
    ...base,
    experiment: "common-mode",
    patches: { ...base.patches, rss: true, cp: false },
    values: { ...base.values, rss: 20e3 },
  };

  // 3. 普通差分对 vs 源极退化差分对
  const p3A: DiffDesign = { ...base };
  const p3B: DiffDesign = {
    ...base,
    experiment: "degenerated",
    patches: { ...base.patches, rs: true },
    values: { ...base.values, rs: 1.5e3, vcm: 1.15 },
  };

  // 4. 完全匹配 vs 存在器件失配
  const p4A: DiffDesign = {
    ...base,
    experiment: "mismatch",
    patches: { ...base.patches, rss: true, mismatch: false },
  };
  const p4B: DiffDesign = {
    ...base,
    experiment: "mismatch",
    patches: { ...base.patches, rss: true, mismatch: true },
    values: { ...base.values, deltaRdPct: 6, deltaGmPct: 0, rss: 30e3 },
  };

  // 5. 电阻负载 vs PMOS 有源负载
  const p5A: DiffDesign = {
    ...base,
    experiment: "active-load",
    load: "resistor",
    patches: { ...base.patches, clm: true },
  };
  const p5B: DiffDesign = {
    ...base,
    experiment: "active-load",
    load: "pmos-cs",
    patches: { ...base.patches, clm: true },
  };

  // 6. 二极管负载 vs 混合有源负载
  const p6A: DiffDesign = {
    ...base,
    experiment: "active-load",
    load: "diode",
    patches: { ...base.patches, clm: true },
  };
  const p6B: DiffDesign = {
    ...base,
    experiment: "active-load",
    load: "hybrid",
    patches: { ...base.patches, clm: true },
    values: { ...base.values, alpha: 0.75 },
  };

  // 7. 普通差分对 vs Cascode 差分对
  const p7A: DiffDesign = {
    ...base,
    experiment: "cascode",
    load: "pmos-cs",
    cascodeMode: "none",
    patches: { ...base.patches, clm: true },
  };
  const p7B: DiffDesign = {
    ...base,
    experiment: "cascode",
    load: "pmos-cs",
    cascodeMode: "both",
    patches: { ...base.patches, clm: true },
  };

  // 8. 低频 CMRR vs 高频 CMRR (tail CP)
  const p8A: DiffDesign = {
    ...base,
    experiment: "mismatch",
    patches: { ...base.patches, rss: true, mismatch: true, cp: true },
    values: {
      ...base.values,
      rss: 60e3,
      deltaGmPct: 0,
      cp: 300e-15,
      freqHz: 1e5,
    },
  };
  const p8B: DiffDesign = {
    ...base,
    experiment: "mismatch",
    patches: { ...base.patches, rss: true, mismatch: true, cp: true },
    values: {
      ...base.values,
      rss: 60e3,
      deltaGmPct: 0,
      cp: 300e-15,
      freqHz: 2e8,
    },
  };

  // 9. 高 gm 设计 vs 宽线性输入范围设计 (同尾电流下大 W/L vs 小 W/L)
  const p9A: DiffDesign = {
    ...base,
    values: { ...base.values, wUm: 24, lUm: 0.5, iss: 200e-6 },
  };
  const p9B: DiffDesign = {
    ...base,
    values: { ...base.values, wUm: 3, lUm: 0.5, iss: 200e-6 },
  };

  // 10. 不同电流分配条件下的 Gilbert Cell
  const p10A: DiffDesign = {
    ...defaultDiffDesign("gilbert"),
    gilbertMode: "manual",
    values: { ...defaultDiffDesign("gilbert").values, gilbertRatio: 0.85 },
  };
  const p10B: DiffDesign = {
    ...defaultDiffDesign("gilbert"),
    gilbertMode: "manual",
    values: { ...defaultDiffDesign("gilbert").values, gilbertRatio: 0.15 },
  };

  return [
    {
      id: "pseudo-vs-true",
      name: "1. 伪差分结构 vs 真正差分对",
      note: "无尾源的伪差分缺乏共模负反馈（A_CM-CM = −gm·RD），但无需消耗尾管 VOV3 电压余量。",
      a: p1A,
      b: p1B,
    },
    {
      id: "ideal-vs-finite-tail",
      name: "2. 理想尾电流源 vs 非理想尾电流源",
      note: "有限 RSS 使共模增益不再为零，但理想对称下的差模半电路增益不受 RSS 影响。",
      a: p2A,
      b: p2B,
    },
    {
      id: "basic-vs-degen",
      name: "3. 普通差分对 vs 源极退化差分对",
      note: "RS 显著扩展线性输入范围并降低失真，代价是小信号增益下降且消耗直流电压余量。",
      a: p3A,
      b: p3B,
    },
    {
      id: "matched-vs-mismatch",
      name: "4. 完全匹配 vs 存在器件失配",
      note: "仅当有限尾电阻与器件失配同时存在时，才会产生无法被差分相减消除的 CM→DM 误差。",
      a: p4A,
      b: p4B,
    },
    {
      id: "rd-vs-pmos-cs",
      name: "5. 电阻负载 vs PMOS 有源负载",
      note: "PMOS 电流源负载大幅提升增益且压降更小，但直流共模敏感、必须引入 CMFB。",
      a: p5A,
      b: p5B,
    },
    {
      id: "diode-vs-hybrid",
      name: "6. 二极管负载 vs 混合有源负载 (α=0.75)",
      note: "并联电流源分担 75% 偏置电流后二极管管 gmP 减半，温和抬高增益同时保留自偏置。",
      a: p6A,
      b: p6B,
    },
    {
      id: "plain-vs-cascode",
      name: "7. 普通差分对 vs Cascode 差分对",
      note: "双侧 Cascode 将增益推向 (gm·ro)² 级，但额外堆叠两层 VOV 显著压缩可用摆幅。",
      a: p7A,
      b: p7B,
    },
    {
      id: "lf-vs-hf-cmrr",
      name: "8. 低频 CMRR vs 高频 CMRR (尾电容 CP)",
      note: "高频下尾节点寄生电容 CP 旁路 RSS，降低共模抑制能力并导致 CMRR(f) 恶化。",
      a: p8A,
      b: p8B,
    },
    {
      id: "high-gm-vs-linear",
      name: "9. 高 gm 设计 vs 宽线性输入范围设计",
      note: "相同尾电流下增大 W/L 降低 VOV0、提升 gm 与增益，但同比收窄线性转向范围 √2·VOV0。",
      a: p9A,
      b: p9B,
    },
    {
      id: "gilbert-steering",
      name: "10. 不同电流分配条件下的 Gilbert Cell",
      note: "交换上下尾电流分配比例（85/15 ↔ 15/85）直接反转净增益极性，实现四象限调制基础。",
      a: p10A,
      b: p10B,
    },
  ];
}

export function compareDiffDesigns(
  aDesign: DiffDesign,
  bDesign: DiffDesign,
): {
  a: ReturnType<typeof analyzeDifferential>;
  b: ReturnType<typeof analyzeDifferential>;
  rows: DiffCompareRow[];
} {
  const a = analyzeDifferential(aDesign);
  const b = analyzeDifferential(bDesign);

  const isGilbert =
    aDesign.experiment === "gilbert" || bDesign.experiment === "gilbert";

  const gainA =
    aDesign.experiment === "gilbert" ? a.gilbert.avNet : a.matrix.aDmDm;
  const gainB =
    bDesign.experiment === "gilbert" ? b.gilbert.avNet : b.matrix.aDmDm;

  const rows: DiffCompareRow[] = [
    {
      key: "adm",
      label: "差分增益 A_DM",
      aText: fmt(gainA, "V/V"),
      bText: fmt(gainB, "V/V"),
      note: "高增益利于放大微弱信号，但通常伴随带宽、线性范围或输出摆幅的权衡。",
    },
    {
      key: "acm",
      label: "共模增益 A_CM-CM",
      aText: fmt(a.matrix.aCmCm, "V/V"),
      bText: fmt(b.matrix.aCmCm, "V/V"),
      note: "尾阻抗越高共模输出波动越小；全差分误差还取决于对称匹配度。",
    },
    {
      key: "cmrr",
      label: "全差分 CMRR",
      aText: fmt(a.matrix.cmrrDiffDb, "dB"),
      bText: fmt(b.matrix.cmrrDiffDb, "dB"),
      note: "差分增益与共模转差模增益之比。完全对称时为 ∞。",
    },
    {
      key: "gm",
      label: "有效差分跨导 Gm",
      aText: fmt(
        aDesign.experiment === "gilbert"
          ? a.gilbert.gmA - a.gilbert.gmB
          : a.matrix.gmBranchDiff,
        "S",
      ),
      bText: fmt(
        bDesign.experiment === "gilbert"
          ? b.gilbert.gmA - b.gilbert.gmB
          : b.matrix.gmBranchDiff,
        "S",
      ),
      note: "高跨导降低输入等效热噪声，但固定尾电流下会缩小过驱动电压与线性输入范围。",
    },
    {
      key: "lin",
      label: "线性输入范围 (5% 退化 / 完全转向)",
      aText: `${fmt(a.linear.vdiff5Pct, "V")} / ${fmt(a.linear.vdiffMaxFull, "V")}`,
      bText: `${fmt(b.linear.vdiff5Pct, "V")} / ${fmt(b.linear.vdiffMaxFull, "V")}`,
      note: "区分 5% 跨导压缩线性区与 √2·VOV0 + ISS·RS 完全电流转向边界。",
    },
    {
      key: "icmr",
      label: "零差模 ICMR 窗口",
      aText: `[${a.icmr.vcmMinZeroDm.toFixed(2)}, ${a.icmr.vcmMaxZeroDm.toFixed(2)}] V`,
      bText: `[${b.icmr.vcmMinZeroDm.toFixed(2)}, ${b.icmr.vcmMaxZeroDm.toFixed(2)}] V`,
      note: "不同负载或退化结构的静态直流偏置条件不同，ICMR 边界随之移动。",
    },
    {
      key: "swing",
      label: "单端 / 保饱和差分摆幅",
      aText: `${a.icmr.singleEndedSwing.toFixed(2)} V / ${a.icmr.diffSwingSatBound.toFixed(2)} V`,
      bText: `${b.icmr.singleEndedSwing.toFixed(2)} V / ${b.icmr.diffSwingSatBound.toFixed(2)} V`,
      note: "高增益堆叠结构（如 Cascode）往往以牺牲输出摆幅为代价。",
    },
    {
      key: "iss",
      label: "尾电流 ISS & 静态功耗",
      aText: `${fmt(aDesign.values.iss, "A")} · ${fmt(a.powerW, "W")}`,
      bText: `${fmt(bDesign.values.iss, "A")} · ${fmt(b.powerW, "W")}`,
      note: "增大 ISS 可同时提升跨导与线性度，但按比例增加静态功耗。",
    },
    {
      key: "sat",
      label: "最小饱和余量",
      aText: a.icmr.allSaturated ? "全部饱和" : "存在非饱和管",
      bText: b.icmr.allSaturated ? "全部饱和" : "存在非饱和管",
      note: "任一晶体管退出饱和后，理想平方律与小信号饱和模型预测均不再适用。",
    },
  ];

  for (const [design, an, key] of [
    [aDesign, a, "aText"],
    [bDesign, b, "bText"],
  ] as const) {
    const write = (name: string, value: string) => {
      rows.find((r) => r.key === name)![key] = value;
    };
    const h = an.icmr;
    if (!h.validForTopology) write("icmr", "无有效窗口");
    write(
      "sat",
      h.satChecks.filter((c) => c.region !== "cutoff").length
        ? fmt(
            Math.min(
              ...h.satChecks
                .filter((c) => c.region !== "cutoff")
                .map((c) => c.marginV),
            ),
            "V",
          )
        : "截止",
    );
    if (design.patches.cp) {
      const pt = sweepTailFrequencyResponse(
        design,
        an.eff,
        1,
        design.values.freqHz,
      )[0];
      write("cmrr", fmt(pt.cmrrDb, "dB") + " @ " + fmt(pt.freqHz, "Hz"));
      write("acm", fmt(pt.aCmCmDb, "dB") + " @ " + fmt(pt.freqHz, "Hz"));
      write("adm", fmt(pt.aDmDb, "dB") + " @ " + fmt(pt.freqHz, "Hz"));
    }
    if (design.patches.pseudoDiff) {
      write("lin", "无固定尾流");
      write("swing", "—");
    }
    if (design.experiment === "gilbert")
      for (const k of ["acm", "cmrr", "sat", "icmr", "lin", "swing"])
        write(k, "未建模");
  }
  return { a, b, rows };
}
