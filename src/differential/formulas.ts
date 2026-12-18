import { fmt } from "../amplifier/units";
import type {
  CrossLabTarget,
  DiffAnalysis,
  DiffDesign,
  DiffFormulaBlock,
} from "./types";

export function buildDiffFormula(
  d: DiffDesign,
  a: DiffAnalysis,
): DiffFormulaBlock {
  const { eff, matrix } = a;
  const v = d.values;
  const hasRs = eff.rs > 0;
  const hasRo = Number.isFinite(eff.ro1);
  const hasBody = eff.gmb1 > 0;
  const hasRss = Number.isFinite(eff.rss) && eff.rss > 0;

  // Shared Cross-Lab handoff targets carrying real current parameters!
  const toDevice: CrossLabTarget = {
    workspace: "device-lab",
    label: "Device Lab (M1 器件物理)",
    hint: "带入当前 M1 的 W/L、VGS、VTH0、λ、γ 查看器件工作点",
    devicePatch: {
      polarity: "NMOS",
      width: Math.min(
        80,
        Math.max(0.2, (eff.kN1 * v.lUm) / (v.muCoxUaV2 * 1e-6)),
      ),
      length: Math.min(4, Math.max(0.18, v.lUm)),
      gate: Math.min(2.5, Math.max(0, a.point.vgs1)),
      drain: Math.min(
        2.5,
        Math.max(
          0.2,
          Math.max(0.2, a.point.vout1 - (a.point.vin1 - a.point.vgs1)),
        ),
      ),
      vth0: v.vth0 + (eff.vth1 - eff.vth2) / 2,
      body:
        d.bodyTie === "source"
          ? 0
          : Math.max(0, Math.min(1.5, a.point.vin1 - a.point.vgs1)),
      mobility: v.muCoxUaV2,
      lambda: v.lambda,
      gamma: v.gamma,
      clm: d.patches.clm,
      bodyEffect: d.patches.body,
    },
  };

  const toAmpCs: CrossLabTarget = {
    workspace: "amplifier-lab",
    label: hasRs
      ? "Amplifier Lab (CS + D-Factor)"
      : "Amplifier Lab (CS 半电路)",
    hint: "把当前差模半电路参数带入共源放大器模块",
    ampTopology: "cs",
    ampPatch: {
      gm: eff.gmAvg,
      ro1: Number.isFinite(eff.ro1) ? eff.ro1 : v.ro,
      gmb: eff.gmb1,
      rd: v.rd,
      rs: eff.rs,
      enableRs: hasRs,
      enableRo: hasRo,
      enableBody: hasBody,
    },
  };

  const toAmpSf: CrossLabTarget = {
    workspace: "amplifier-lab",
    label: "Amplifier Lab (SF 尾跟随机制)",
    hint: "对比公共源极 VP 跟随 VCM 的源极跟随器模型",
    ampTopology: "sf",
    ampPatch: {
      gm: 2 * eff.gmAvg,
      ro1: Number.isFinite(eff.ro1) ? eff.ro1 / 2 : v.ro / 2,
      gmb: 2 * eff.gmb1,
      enableRo: hasRo,
      enableBody: hasBody,
    },
  };

  const toAmpCascode: CrossLabTarget = {
    workspace: "amplifier-lab",
    label: "Amplifier Lab (Cascode 半电路)",
    hint: "在第三章 Cascode 实验室中查看半电路输出阻抗推导",
    ampTopology: "cascode",
    ampPatch: {
      gm: eff.gmAvg,
      ro1: Number.isFinite(eff.ro1) ? eff.ro1 : v.ro,
      rd: v.rd,
      enableRo: true,
    },
  };

  const id = d.experiment,
    p = d.patches;
  const cm = id === "common-mode",
    f = id === "frequency",
    mis = p.mismatch,
    rs = eff.rs > 0;
  const links = [toDevice, toAmpCs, toAmpSf, toAmpCascode];
  const gain = fmt(matrix.aDmDm),
    vp = fmt(matrix.vpOverVcm);
  const D = "D = 1 + (g_m + g_mb + 1/r_o)R_S = " + fmt(eff.dFactor);
  const base = "A_DM = −g_m R_D";
  const isR = d.load === "resistor",
    spl = rs && d.degenTopo === "split-tail";
  const general = mis || (spl && (hasRss || eff.cp > 0)) || id === "cascode";
  const load = isR
    ? "R_D"
    : d.load === "diode"
      ? "(1/g_mP ∥ r_oP)"
      : d.load === "pmos-cs"
        ? "r_oP"
        : "(1/g_mPα ∥ r_oP ∥ r_oB)";
  const simple =
    "−g_m" +
    (rs ? " / D" : "") +
    " · " +
    (hasRo ? "(" + load + " ∥ r_o" + (rs ? "D" : "") + ")" : load);
  let eq = general ? "v_od / v_id  (MNA)" : simple,
    title = "A_DM",
    value = gain;
  let steps = [
    "匹配平方律下，K = μₙCₒₓW/L。零差模时 ID₁ = ID₂ = ISS/2，VOV₀ = √(ISS/K)，gₘ = √(K·ISS)。",
    "纯差模在两侧产生 ±vid/2。两管在 VP 注入的电流一增一减，因此 vp,DM = 0。每侧化为第三章的共源级。",
    "左侧 av₁ = −gₘRD/2，右侧 av₂ = +gₘRD/2。两支路电流相减，id₁ − id₂ = gₘvid。",
    "双管饱和且无退化时 Idiff = (K/2)Vdiff √(4ISS/K − Vdiff²)。在 |Vdiff| ≥ √2 VOV₀ 后，电流差钳位到 ±ISS，Gₘ = 0。",
    "导通区求导得 Gₘ = (K/2)(4ISS/K − 2Vdiff²) / √(4ISS/K − Vdiff²)。中心斜率最大，双管导通区内只有一部分符合线性要求。",
  ];
  let insight =
    "尾源约束了两支路的总电流。把输入电压的一半分给每管，再把方向相反的输出相减，正好恢复一份 gₘ。";
  if (rs) {
    steps.unshift(
      "用 D 修正半电路，Gₘ = gₘ/D，Rₒ,eff = rₒD。" + D,
      "令 q = Idiff/ISS。在 [−1, 1] 内求解 Vdiff = VOV₀(√(1+q) − √(1−q)) + ISS·RS·q。完全转向点移到 ±(√2 VOV₀ + ISS·RS)。",
      "每侧退化电阻压降为 ISS·RS/2。双尾源在静态下各供 ISS/2，桥接的 2RS 两端等电位。差模下中点为虚交流地。",
    );
    insight =
      "源极电流增大时，RS 上压降增加，抵消一部分栅压变化。局部负反馈扩展线性区，同时降低增益。当前平衡点退化压降 " +
      fmt(a.linear.vrsDcDrop, "V") +
      "。双尾源会引入额外噪声和失配。";
  }
  if (cm || f) {
    title = f ? "Z_SS(s)" : "A_CM→CM";
    eq = f
      ? "R_SS / (1 + s R_SS C_P)"
      : !general && !rs && !hasRo && !hasBody && isR
        ? "−g_m R_D / (1 + 2 g_m R_SS)"
        : "v_ocm / v_icm  (MNA)";
    value = f ? "" : fmt(matrix.aCmCm);
    steps = [
      "匹配时两管共模并联，得到跨导 2gₘ、负载 RD/2 的共源级，源极接 RSS。",
      "忽略 rₒ、体效应与 RS 时，vp/vcm = 2gₘRSS/(1 + 2gₘRSS)。若 2gₘRSS ≫ 1，Acm→cm ≈ −RD/(2RSS)。",
      "无 RS 的对称电阻负载，gds = 1/rₒ。vp/vcm = gₘ / [gₘ + gₘᵦ + gds + (1 + gdsRD)/(2RSS)]。当前节点解为 " +
        vp +
        "。",
      "高频时令 YSS = 1/RSS + j2πfCP。分别施加差模和共模激励求复数增益，取 20 log₁₀|Adm→dm / Acm→dm|。",
    ];
    insight =
      "纯差模下，对称支路在尾节点的电流增量相消。共模下，两支路同向变化，尾阻抗提供负反馈。CP 会旁路尾阻抗，有失配时高频 CMRR 可能下降。";
  }
  if (id === "vp") {
    title = "v_p / v_cm";
    eq =
      !general && !hasBody && !hasRo && !rs
        ? "2g_m R_SS / (1 + 2g_m R_SS)"
        : "H_p,cm (MNA)";
    value = vp;
    steps = [
      "理想匹配时 VP = VCM − VTH − VOV₀。当前零差模 VP = " +
        fmt(a.dcZeroDm.vp, "V") +
        "。",
      "两管饱和时 VP = VCM − VTH − √(VOV₀² − Vdiff²/4)。在原点一阶导数为零，二阶项仍然存在。",
      "完全转向后 VP = VCM + |Vdiff|/2 − VTH − √2 VOV₀。两段在边界连续。",
      "共模阶跃先抬高 VGS，两管电流增加，净电流为尾节点充电。VP 上升后 VGS 回落，支路重新平衡。",
    ];
    insight =
      "共模激励下，VP 复用 2gₘ 源极跟随器。纯差模下的虚交流地只表示零差模附近一阶增量为零。直流 VP 可以非零，节点也没有接地线。";
  }
  if (id === "signals") {
    title = "V_in1,2";
    eq = "V_CM ± V_diff / 2";
    value = "";
    steps = [
      "VCM = (Vin₁ + Vin₂)/2，Vdiff = Vin₁ − Vin₂。",
      "输出取 vod = vo₁ − vo₂，vocm = (vo₁ + vo₂)/2。",
      "分别输入单位差模和共模，测得两列传递系数。再将两个激励按幅度线性叠加。",
    ];
    insight =
      "两输出加同一干扰时，差分相减可完全抵消。输入端的共模会因失配转换为差模。两路独立随机噪声相减仍有余量。";
  }
  if (id === "mismatch") {
    const se = d.cmrrMode === "single-ended";
    title = "CMRR";
    eq = se ? "20 log₁₀ |A_DM→1 / A_CM→1|" : "20 log₁₀ |A_DM→DM / A_CM→DM|";
    value = fmt(se ? matrix.cmrrSeDb : matrix.cmrrDiffDb, "dB");
    steps = [
      "规定 vod = vo₁ − vo₂。仅有 RD₂ − RD₁ = ΔRD 时，Acm→dm = gₘΔRD/(1 + 2gₘRSS)。",
      "仅有 Δgₘ = gₘ₁ − gₘ₂ 时，Acm→dm = −ΔgₘRD/[1 + (gₘ₁ + gₘ₂)RSS]。小失配下 CMRR ≈ gₘ(1 + 2gₘRSS)/|Δgₘ|。",
      "静态零输入输出偏差为 " +
        fmt(a.dcZeroDm.vOsOut, "V") +
        "，使输出归零的输入为 " +
        fmt(a.dcZeroDm.vOsIn, "V") +
        "。器件模式下先解阈值与尺寸失配后的支路电流，再求各管 gₘ。",
    ];
    insight =
      "有限 RSS 可以引起输出共模变化。只有左右响应不同，共模扰动才会留在差分输出里。矩阵分开测量四个通道，增大 RSS 和改善匹配各有作用。";
  }
  if (id === "icmr") {
    title = "ICMR₀";
    eq = "[V_GS + V_OVt, min(V_DD, V_o + V_TH)]";
    value = a.icmr.validForTopology
      ? fmt(a.icmr.vcmMinZeroDm, "V") + " ~ " + fmt(a.icmr.vcmMaxZeroDm, "V")
      : "无窗口";
    steps = [
      "下限由 VP ≥ VOV,t 得到。传统退化还需在 VGS 上加 ISS·RS/2。",
      "每侧 VDS ≥ VGS − VTH 等价于 Vo ≥ Vin − VTH。匹配电阻负载静态 Vo = VDD − ISS·RD/2。",
      "电流还给出 Vo ≥ VDD − ISS·RD。固定当前 VCM 向两侧扫描，取持续满足所有约束的最大区间。",
    ];
    insight =
      "上下限取各管饱和条件的交集。差模改变两管电流和输出电平，实际摆幅取决于先耗尽余量的一侧。";
  }
  if (!isR && id !== "cascode") {
    steps.unshift(
      "负载电导相加。二极管管贡献 gₘP + gdsP，恒流管贡献 gdsB。混合时 Id = (1−α)ISS/2，恒流源分担 αISS/2。",
      "固定二极管尺寸时 gₘPα = gₘP√(1−α)。α 接近 1 后，有限输出电导限制增益。",
    );
    insight =
      "输入对的偏流不变。将部分偏流交给恒流管，二极管的跨导随之降低，负载阻抗上升。纯恒流负载还需要设定输出共模。";
  }
  if (id === "cascode") {
    steps = [
      "共栅管隔离输出与输入管的漏端，减弱沟道长度调制。",
      "高本征增益下 RN ≈ gₘ₃rₒ₃rₒ₁，RP ≈ gₘ₅rₒ₅rₒ₇。两侧并联得到半电路负载。",
      "近似 ADM = −gₘ₁(RN ∥ RP)。实际数值保留各管输出电导，通过节点矩阵求解。",
    ];
    insight =
      "上下两臂都提高阻抗才能获得大增益。堆叠消耗电压余量，共模偏流引起的漂移也会放大。CMFB 可用平均输出与基准之差调节偏流。";
  }
  if (id === "vga" || id === "gilbert") {
    const gil = id === "gilbert";
    title = "A_v";
    eq = gil ? "−R_D (√(K I_SS1) − √(K I_SS2))" : "−R_D √(K I_SS)";
    value = gil ? fmt(a.gilbert.avNet) : gain;
    steps = [
      "固定 W/L 时，gₘ = √(K·ISS)，尾电流加倍只让增益幅值增至 √2 倍。",
      "继续增加 ISS 也会增加功耗和所需过驱动电压，同时降低电阻负载输出共模。",
    ];
    if (gil)
      steps.push(
        "底层将 ISS 分给两组上层差分对。B 组输出交叉，合成跨导为 gₘA − gₘB。等分时净增益为零，互换分配即反相。",
        "三对 K 相同时，在控制与信号双小量下，vo ≈ −RD K vin vctrl / √2。当前乘法系数为 " +
          fmt(a.gilbert.kMultApprox) +
          " V⁻¹。",
      );
    insight = gil
      ? "相反极性的两组 VGA 实现正负可调增益。两个正弦相乘出现和频、差频，可用于混频。频谱来自 128 点离散傅里叶变换。"
      : "改变电流同时改变转换斜率、线性区和功耗。曲线的红色区间表示饱和假设失效。";
  }
  if (p.pseudoDiff) {
    title = "A_CM→CM";
    eq = "−g_m R_D";
    value = fmt(matrix.aCmCm);
    steps = ["两只独立共源管的源端接地，电流分别随输入变化。"];
    insight = "少了公共尾源，共模输入会直接改变两条支路的总电流。";
  }
  const condition =
    id === "gilbert"
      ? "三对匹配平方律，忽略堆叠余量和寄生参数。乘法与频谱使用独立的零偏双正弦激励。"
      : "推导以对应的匹配基准为起点。当前低频矩阵在零差模处求解。大信号采用固定尾流与偏置点阈值，RSS、rₒ、gₘᵦ 和 CP 用于增量分析。红色阴影表示饱和预测失效。";
  return {
    title,
    baseLatex: base,
    currentParts: [
      { text: title + " = " },
      {
        text: eq,
        diff: general || rs || hasRo || !isR || hasRss || id !== "basic",
      },
      { text: value ? " = " + value : "" },
    ],
    condition,
    applicable: matrix.status === "ok",
    approxLatex: D,
    derivation: steps,
    insight,
    crossLinks: links,
  };
}
