import { useState } from "react";
import {
  scanCompensation,
  rejectLabels,
  type Reject,
  type CompensationSearch,
  type Candidate,
} from "../../analog/stability/search";
import type { Analysis } from "../../analog/stability/analysis";
import { type Ctx } from "../../studio/types";
import { num, unit } from "./shared";

const candidateName = (v: Candidate) =>
  "Cc " + unit(v.cc, "F") + " · Rz " + unit(v.rz, "Ω");
const signature = (a: Analysis) => {
  const { cc, rz, stSnap, stOverlay, stManual, stLo, stHi, stLimit, ...keys } =
    a.p;
  return JSON.stringify(keys, Object.keys(keys).sort());
};
export function Search({ a, ctx }: { a: Analysis; ctx: Ctx }) {
  const [stored, record] = useState<{
    key: string;
    result: CompensationSearch;
  }>();
  const key = signature(a),
    r = stored?.key === key ? stored.result : undefined;
  const { p } = a;
  const can = a.o.valid && a.o.two;
  const count = r?.tested.length ?? 0;
  const best = r?.best;
  const result = (v: Candidate, i: number) => {
    const selected =
      Math.abs(p.cc - v.cc) < 1e-24 && Math.abs(p.rz - v.rz) < 1e-9;
    return (
      <button
        key={i}
        type="button"
        data-choose-design={i}
        className="stability-hit"
        onClick={() => ctx.set({ cc: v.cc, rz: v.rz, stLimit: 0, stManual: 0 })}
        aria-pressed={selected}
        title={candidateName(v) + "，应用到共用 OTA 并显示全频小信号结果"}
      >
        <span>
          {unit(v.cc, "F", 3)} · {unit(v.rz, "Ω", 3)}
          <br />
          <small>
            {num(v.pm, 1)}° · {unit(v.settling, "s", 4)}
          </small>
        </span>
        <strong>
          {selected && !p.stLimit && !p.stManual
            ? "已用"
            : i
              ? "采用"
              : "采用最快"}
        </strong>
      </button>
    );
  };
  return (
    <div className="stability-search" data-compensation="">
      <button
        type="button"
        className="stability-run"
        disabled={!can}
        title="以精确闭环根、全部交越 PM 和最后入带时间筛选"
        onClick={() => record({ key, result: scanCompensation(p) })}
      >
        寻找建立最快的可行补偿
      </button>
      {!can ? (
        <span>请先切到有有效工作点的两级 OTA。</span>
      ) : !r ? (
        <span>
          {stored
            ? "工作点或目标已改，请重新扫描。"
            : "固定偏置与 CL，搜索 Cc 和 Rz。"}
        </span>
      ) : (
        <>
          <div className="stability-board">
            <span>PM ≥ {num(p.targetPM, 1)}°</span>
            <span data-feasible="">
              {r.feasible.length} / {count} 可行
            </span>
          </div>
          {best ? (
            <>
              {result(best, 0)}
              {r.feasible.length > 1 && (
                <details>
                  <summary>其他可行方案</summary>
                  {r.feasible.slice(1, 5).map((v, i) => result(v, i + 1))}
                </details>
              )}
            </>
          ) : (
            <span>没有可行解。检查反馈、目标或误差带。</span>
          )}
          <details open={!best} data-rejected="">
            <summary>淘汰 {count - r.feasible.length} 组 · 查看原因</summary>
            {(Object.keys(rejectLabels) as Reject[]).map((reason) => {
              const n = r.counts[reason],
                v = r.examples[reason];
              return n && v ? (
                <div key={reason} className="stability-board">
                  <span>
                    {rejectLabels[reason]} ×{n}
                  </span>
                  <button
                    type="button"
                    title="载入这组被淘汰的参数，可撤销"
                    onClick={() =>
                      ctx.set({ cc: v.cc, rz: v.rz, stLimit: 0, stManual: 0 })
                    }
                  >
                    检查 {unit(v.cc, "F", 3)} · {unit(v.rz, "Ω", 3)}
                  </button>
                </div>
              ) : null;
            })}
          </details>
        </>
      )}
      {(!!p.stLimit || !!p.stManual) && (
        <p className="stability-note">
          搜索用完整频域内的线性阶跃。采用方案时恢复自动扫频与线性模式。
        </p>
      )}
    </div>
  );
}
