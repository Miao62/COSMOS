import { slewStep } from "../opamp/slew";
import type { Analysis } from "./analysis";
import { nearest } from "./analysis";

export function stepResult(a: Analysis) {
  const { o, p, step, q } = a;
  const large = !!p.stLimit && !a.independent;
  const limited =
    large && !a.reason && q.stable ? slewStep(p, o, { count: 801 }) : undefined;
  const shown = limited ?? step;
  const { t, y, final } = shown;
  const target =
    limited &&
    Number.isFinite(final) &&
    !(final >= limited.lo && final <= limited.hi);
  const valid =
    Number.isFinite(final) &&
    shown.stable &&
    !a.reason &&
    !target &&
    (!limited || limited.resolved);
  const width = valid ? Math.abs(final) * p.errDyn : NaN;
  let ringing = 0,
    last = 0;
  if (valid) {
    const tolerance = Math.abs(final) * 1e-4;
    for (const v of y) {
      const next = Math.sign(v - final);
      if (!Number.isFinite(v) || Math.abs(v - final) <= tolerance) continue;
      if (last && next !== last) ringing++;
      last = next;
    }
  }
  const error =
    large && !q.stable
      ? "闭环无稳定工作点，以下只显示线性失稳轨迹。"
      : target
        ? "阶跃终值越过输出摆幅，不能建立到线性目标。"
        : limited && !limited.resolved
          ? "限流轨迹未充分分辨，暂不报告建立时间。"
          : "";
  const settling = error || !valid ? NaN : shown.settling;
  const i = nearest(t, settling);
  return { shown, valid, width, limited, error, settling, ringing, i };
}
export type StepResult = ReturnType<typeof stepResult>;
