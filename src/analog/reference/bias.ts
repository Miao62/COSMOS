import type { Params } from "../../studio/types";
import { mobility } from "../design";
import { t0 } from "./defaults";

// Long-channel, no body effect or CLM. Solve in overdrive rather than squaring
// VDD−IR−VT: the other quadratic root would permit a negative overdrive.
export function resistorBias(p: Params) {
  const b = p.bRef * mobility(p);
  const r = p.refR * (1 + p.refTc * (p.temp - t0));
  const u = p.vdd - p.vth;
  const valid = u > 0 && b > 0 && r > 0 && Number.isFinite(r);
  const ov = valid ? (2 * u) / (1 + Math.sqrt(1 + 2 * r * b * u)) : 0;
  const current = 0.5 * b * ov * ov,
    gm = b * ov;
  return {
    valid,
    b,
    r,
    ov,
    gm,
    current,
    gate: valid ? p.vth + ov : p.vdd,
    slope: valid ? gm / (1 + gm * r) : 0,
    reason: valid
      ? ""
      : u <= 0
        ? "VDD 未超过 NMOS 阈值"
        : "检查参考电阻和跨导因子",
  };
}

export function selfBias(p: Params) {
  const b = p.bRef * mobility(p),
    bp = p.kp * p.wlP;
  const r = p.refSC
    ? 1 / (p.refCs * p.refF)
    : p.refRs * (1 + p.refTc * (p.temp - t0));
  const k = p.refK,
    factor = k > 1 ? 1 - 1 / Math.sqrt(k) : 0;
  const issues: string[] = [];
  if (!(k > 1)) issues.push("K 必须大于 1，当前没有非零解");
  if (!(b > 0 && bp > 0 && r > 0 && Number.isFinite(r)))
    issues.push("参考管跨导因子与等效电阻必须为正且有限");
  const exists = issues.length === 0;
  const target = exists ? (2 * factor * factor) / (b * r * r) : 0;
  const ov = exists ? Math.sqrt((2 * target) / b) : 0;
  const ov2 = exists ? ov / Math.sqrt(k) : 0;
  const ovP = exists ? Math.sqrt((2 * target) / bp) : 0;
  const drop = exists ? target * r : 0;
  // M1 and M3 are diode-connected. X is M1 drain and Y is M3 drain.
  const x = p.vth + ov,
    y = p.vdd - p.vthp - ovP;
  const margin2 = y - drop - ov2,
    margin4 = p.vdd - x - ovP;
  const required = Math.max(x + ovP, p.vthp + ovP + drop + ov2);
  if (exists && margin2 < -1e-10) issues.push("M2 失饱和，Y − IRₛ < VOV₂");
  if (exists && margin4 < -1e-10) issues.push("M4 失饱和，VDD − X < |VOV₄|");
  const feasible = issues.length === 0;
  const seeded = p.refInit > 0 || Boolean(p.refStart && p.refStrength > 0);
  if (feasible && !seeded) issues.push("初态为零，缺少启动注入");
  const valid = issues.length === 0;
  const current = valid ? target : 0,
    gm = valid ? b * ov : 0;
  return {
    b,
    bp,
    r,
    k,
    factor,
    exists,
    feasible,
    seeded,
    target,
    ov,
    ov2,
    ovP,
    drop,
    x,
    y,
    required,
    margin2,
    margin4,
    current,
    gm,
    valid,
    reason: issues.join("。"),
  };
}
export type BiasPoint = ReturnType<typeof selfBias>;
