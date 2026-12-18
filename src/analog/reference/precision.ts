import type { Params } from "../../studio/types";
import { thermalSlope, t0 } from "./defaults";

// Independent, ideal layer example, Fig. 12.36–41. n is the area ratio of
// the equal-current PNPs. The four-device core doubles the PTAT drop.
// RM=(m+1)R1/2 turns |VBE3|+I·RM into |VBE4|+m·delta.
// These rail tests are necessary only, not a claim of cascode headroom.
export function precision(p: Params) {
  const t = p.temp - t0,
    n = p.bgN,
    delta = p.temp * thermalSlope * Math.log(n);
  const vbe4 = p.bgVbe + p.bgA * t + p.bgB * t * t;
  const r1 = p.bgR,
    rm = ((p.bgM + 1) * r1) / 2,
    r5 = (p.bgM * r1) / 2;
  const i = (2 * delta) / r1;
  const vr = vbe4 - delta + i * rm;
  const vddl = vr * (1 + p.bgReg);
  const diff = p.bgPrecRatio * vbe4 + i * r5;
  const minus = p.bgPrecCenter - diff / 2,
    plus = p.bgPrecCenter + diff / 2;
  const error =
    n <= 1
      ? "等流精度案例要求面积比 n > 1"
      : !p.bgStart
        ? "基准与局部电源互相依赖，需独立冷启动"
        : vddl > p.vdd + 1e-12
          ? "局部稳压器的目标超过外部 VDD"
          : minus < 0 || plus > vddl
            ? "浮动输出越过局部供电轨"
            : "";
  return {
    n,
    delta,
    vbe4,
    rm,
    r5,
    i,
    vr,
    vddl,
    diff,
    minus,
    plus,
    error,
    ok: !error,
  };
}
