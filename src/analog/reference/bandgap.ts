import type { Params } from "../../studio/types";
import { thermalSlope, t0 } from "./defaults";

// |VBE| follows the specified empirical CTAT law. The input currents are
// programmed by matched PMOS ratios. As in Fig. 12.33 the small change in the
// junction current-density ratio caused by Vos is neglected.
export function bandPoint(p: Params) {
  const dt = p.temp - t0,
    vt = thermalSlope * p.temp;
  const n = p.bgN * p.bgRatio;
  const delta = n > 0 ? vt * Math.log(n) : 0;
  const x = p.bgVbe + p.bgA * dt + p.bgB * dt * dt;
  const r1 = p.bgR * (1 + p.bgTc * dt);
  const r2 = p.bgR * p.bgM * (1 + p.bgRatioErr) * (1 + (p.bgTc + p.bgDTc) * dt);
  const r3 = r2 / p.bgRatio;
  const r4 = r2 * p.bgScale;
  const low = Boolean(p.bgLow);
  const outR = low ? r4 : r2;
  const ratio = r2 / r1;
  const mirror = 1 + p.bgMirrorErr;
  const bp = p.kp * p.wlP;
  const invA = p.bgFinite ? 1 / p.bgGain : 0;
  const input = p.bgVos + p.bgLine * (p.vdd - 3);
  const spec =
    [p.temp, r1, r2, r3, outR, bp, x, mirror, p.bgN, p.bgRatio].every(
      (z) => z > 0 && Number.isFinite(z),
    ) &&
    Number.isFinite(invA) &&
    invA >= 0;
  const core: string[] = [];
  if (!spec) core.push("检查温度、电阻、面积比、增益及镜像比");
  if (!(n > 1)) core.push("n ≤ 1，ΔVBE 无法提供正的 PTAT 电流");
  if (p.bgReverse) core.push("运放输入反接，正反馈不能维持 X ≈ Y");
  if (!p.bgStart && (p.refSelfLoop || p.bgInMin > 0))
    core.push(
      p.refSelfLoop
        ? "基准与自身供电流的运放互相等待，缺少独立启动路径"
        : "上电 X = Y = 0，缺少启动支路，输入对尚未导通",
    );

  // Y = X − e, e = Vos + hΔVDD − VG/A. Demand in the right branch:
  // I₄ = (ΔVBE − e)/R₁ + (X − e)/R₂ [low only]. Substitute
  // VG = VDD − |VTHp| − u and solve the resulting quadratic in u ≥ 0.
  const G = spec ? 1 / r1 + (low ? 1 / r2 : 0) : 0;
  const target = spec
    ? delta / r1 + (low ? x / r2 : 0) - G * (input - (p.vdd - p.vthp) * invA)
    : 0;
  const linear = G * invA;
  const u =
    target > 0
      ? (2 * target) / (linear + Math.sqrt(linear * linear + 2 * bp * target))
      : 0;
  const vg = p.vdd - p.vthp - u;
  const error = input - vg * invA,
    y = x - error;
  const iptat = spec ? (delta - error) / r1 : 0;
  const iCTAT = spec && low ? y / r2 : 0;
  const i4 = iptat + iCTAT,
    i3 = p.bgRatio * i4,
    i5 = mirror * i4;
  const i1 = i3 - (low ? x / r3 : 0);
  const vo = (low ? 0 : x) + outR * i5;
  const ctat = low ? outR * iCTAT * mirror : x,
    ptat = outR * iptat * mirror;
  const ov5 = u * Math.sqrt(Math.max(0, mirror));
  const mirrorMargin = p.vdd - Math.max(x, y) - u,
    outputMargin = p.vdd - vo - ov5;
  const cmMargin = Math.min(
    Math.min(x, y) - p.bgInMin,
    p.vdd - p.bgInTop - Math.max(x, y),
  );
  const required = Math.max(
    Math.max(x, y) + u,
    p.vthp + u,
    Math.max(x, y) + p.bgInTop,
    vo + ov5,
  );
  if (spec && n > 1) {
    if (!(iptat > 0 && i1 > 0 && i5 > 0 && y > 0))
      core.push("偏差过大，双极器件支路无正向工作点");
    if (mirrorMargin < -1e-10) core.push("M3 或 M4 缺少饱和压降");
    if (vg < -1e-10) core.push("所需 PMOS 栅压低于地电位");
    if (cmMargin < -1e-10) core.push("X、Y 超出运放输入共模范围");
  }
  const coreValid = !core.length;
  const issues = core.slice();
  if (outputMargin < -1e-10) issues.push("M5 输出支路压降不足");
  if (!(vo > 0 && Number.isFinite(vo))) issues.push("输出电压无效");
  const valid = issues.length === 0;
  const gainFactor = u > 0 ? 1 + (G * invA) / (bp * u) : 1;
  const vosGain = (-mirror * outR * G) / gainFactor;
  const line = vosGain * (p.bgLine - invA);
  const corePower = coreValid ? p.vdd * (i3 + i4 + p.bgIq) : 0;
  const power = valid ? corePower + p.vdd * i5 : corePower;
  return {
    vt,
    n,
    delta,
    x,
    y,
    vg,
    u,
    error,
    ratio,
    r1,
    r2,
    r3,
    r4,
    G,
    iptat,
    iCTAT,
    i1,
    i3,
    i4,
    i5,
    vo,
    ctat,
    ptat,
    vosGain,
    line,
    cmMargin,
    mirrorMargin,
    outputMargin,
    required,
    coreValid,
    valid,
    corePower,
    power,
    coreReason: core.join("。"),
    reason: issues.join("。"),
  };
}

export type BandPoint = ReturnType<typeof bandPoint>;
export function voltageToCurrent(p: Params, g = bandPoint(p)) {
  const i = g.valid && p.viR > 0 ? g.vo / p.viR : 0;
  const ov = i > 0 && p.bRef > 0 ? Math.sqrt((2 * i) / p.bRef) : 0;
  // Unity feedback moves the NMOS source to Vref. A diode-connected PMOS
  // above its drain supplies the current to a separate output mirror.
  const pOver =
    i > 0 && p.kp * p.wlP > 0 ? Math.sqrt((2 * i) / (p.kp * p.wlP)) : 0;
  const gate = g.vo + p.vth + ov;
  const drain = p.vdd - p.vthp - pOver;
  const reason = !g.valid
    ? g.reason
    : !(i > 0 && ov > 0 && pOver > 0)
      ? "V/I 电阻或管子跨导因子无效"
      : gate > p.vdd + 1e-10
        ? "V/I 运放栅压超过 VDD"
        : drain - g.vo < ov - 1e-10
          ? "V/I 电流管失饱和"
          : "";
  return {
    i: reason ? 0 : i,
    ov,
    pOver,
    gate,
    drain,
    valid: !reason,
    reason,
    power: reason ? 0 : p.vdd * (i + p.bgIq),
  };
}
