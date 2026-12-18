import { abs, dc, TAU } from "../../spectral/math";
import { landmarks } from "../../analog/stability/markers";
import type { Analysis } from "../../analog/stability/analysis";
import type { StepResult } from "../../analog/stability/step";
import {
  millerEstimates,
  millerCurrents,
} from "../../analog/stability/physics";
import { biasNames } from "../../analog/design";
import { type Ctx, type Metric } from "../../studio/types";
import {
  BODE,
  LOCUS,
  STEP,
  activePoint,
  formatRoot,
  halfPlane,
  hz,
  margin,
  markerColor,
  noCross,
  num,
  stateLabel,
  unit,
} from "./shared";
import { StepTools, stepProbe } from "./Step";
import { Search } from "./Search";
import { cancelPatch, type Laboratory } from "./Controls";

const rad = (x: number) =>
  Number.isFinite(x) ? x.toExponential(3).replace("e+", "e") + " rad/s" : "—";
const error = (v: number) =>
  Number.isFinite(v) ? (v > 0 ? "+" : "") + num(v, 1) + "%" : "—";
export const zeroLabel = (a: Analysis) => {
  if (!a.p.cc) return "支路断开";
  const k = a.o.gm2 * a.p.rz - 1;
  return Math.abs(k) <= 8 * Number.EPSILON
    ? "无有限零点"
    : k < 0
      ? "右半平面"
      : "左半平面";
};
export const worstPM = (a: Analysis) =>
  a.q.phaseMargins.length ? Math.min(...a.q.phaseMargins) : NaN;
function Estimated({ a, ctx }: { a: Analysis; ctx: Ctx }) {
  const { p, o, q } = a;
  const e = millerEstimates(p, o, q.unity);
  return (
    <>
      <h4>两节点估算和求解</h4>
      <div className="stability-eq">
        X = 1/R₁ + sC₁　　Y = 1/R₂ + sCL　　Yc = sCc/(1+sRzCc)
        <br />
        (X + Yc)vE − Yc vₒ = −gm₁ e　　(gm₂ − Yc)vE + (Y + Yc)vₒ = 0<br />
        N = gm₁[gm₂ + sCc(gm₂Rz − 1)]
        <br />D = (1+sRzCc)XY + sCc(X+Y+gm₂)
      </div>
      <div className="stability-eq">
        CE,eff ≈ C₁ + (1+gm₂R₂)Cc = {unit(e.ce, "F")}
        <br />
        CL 合计 {unit(o.cout, "F")} · C₁ 合计 {unit(o.c1, "F")} · gm₂R₂ ={" "}
        {num(o.gm2 * o.r2, 2)}
      </div>
      <table className="st-table">
        <thead>
          <tr>
            <th>估算式</th>
            <th>近似</th>
            <th>数值解</th>
            <th>相对偏差</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>
              <button type="button" onClick={() => ctx.select("r1")}>
                fₚ₁ ≈ 1/(2πR₁ CE,eff)
              </button>
            </td>
            <td>{unit(e.fp1, "Hz")}</td>
            <td>{unit(e.fp, "Hz")}</td>
            <td>{error(e.ep1)}</td>
          </tr>
          <tr>
            <td>
              <button type="button" onClick={() => ctx.select("cc")}>
                fᵤ ≈ gm₁/(2πCc)
              </button>
            </td>
            <td>{unit(e.fu, "Hz")}</td>
            <td>{hz(q.unity)}</td>
            <td>{error(e.eu)}</td>
          </tr>
          <tr>
            <td>
              <button type="button" onClick={() => ctx.select("cl")}>
                ωₚ₂ ≈ gm₂/CL
              </button>
            </td>
            <td>{rad(e.wp2)}</td>
            <td>{rad(e.w2)}</td>
            <td>{error(e.ep2)}</td>
          </tr>
        </tbody>
      </table>
      <p>
        极点取两节点 D 的根模并按升序排列。
        {e.complex ? "存在共轭根，根模不代表独立 RC 拐点。" : ""}
        {p.mirrorPole
          ? "实际 fᵤ 另含镜像因子 HM，KCL 中第一级电流再乘 HM。"
          : ""}
        误差按（估算 / 数值 − 1）计算。
      </p>
      <div className="stability-eq">
        s_z = 1 / [Cc(1/gm₂ − Rz)]　{zeroLabel(a)}{" "}
        {Number.isFinite(e.zero) ? rad(e.zero) : ""}
      </div>
      {p.cc > 0 && (
        <p>
          试取 Rz ≈ (1 + CL/Cc)/gm₂，令负实零点接近次极点。
          {e.zero < 0
            ? "当前 |s_z| / |p₂| = " + num(e.zeroVsPole, 4) + "。"
            : ""}
          改变 CL、gm₂ 或寄生后应重新核对。
        </p>
      )}
    </>
  );
}
export function Explanation({
  a,
  r,
  ctx,
}: {
  a: Analysis;
  r: StepResult;
  ctx: Ctx;
}) {
  const { p, q, o } = a;
  const shown = r.shown;
  const focus = (key: string, f: number) => {
    if (f >= a.range.lo && f <= a.range.hi) ctx.seek(f, BODE);
    ctx.select(key);
  };
  return (
    <div className="stability-details">
      <h4>同一环路的交越与根</h4>
      <div className="stability-eq">
        s = j2πf　 T = βA　 A = N/D　 A闭 = N/(D + βN)
        <br />
        fᵤ {hz(q.unity)}（开环）　BW {q.stable ? hz(q.bw) : "不适用"}（闭环 −3
        dB）
      </div>
      <table className="st-table">
        <thead>
          <tr>
            <th>交越</th>
            <th>频率</th>
            <th>∠T</th>
            <th>|T|</th>
            <th>裕度</th>
          </tr>
        </thead>
        <tbody>
          {q.gainCrossovers.map((f, i) => (
            <tr key={"g" + i}>
              <td>GX {i + 1}</td>
              <td>
                <button type="button" onClick={() => ctx.seek(f, BODE)}>
                  {hz(f)}
                </button>
              </td>
              <td>{margin(q.phaseMargins[i] - 180)}</td>
              <td>0 dB</td>
              <td>PM {margin(q.phaseMargins[i])}</td>
            </tr>
          ))}
          {!q.gainCrossovers.length && (
            <tr>
              <td>GX</td>
              <td colSpan={4}>{noCross}</td>
            </tr>
          )}
          {q.phaseCrossovers.map((f, i) => (
            <tr key={"p" + i}>
              <td>PX {i + 1}</td>
              <td>
                <button type="button" onClick={() => ctx.seek(f, BODE)}>
                  {hz(f)}
                </button>
              </td>
              <td>−180°</td>
              <td>{margin(-q.gainMargins[i], " dB")}</td>
              <td>GM {margin(q.gainMargins[i], " dB")}</td>
            </tr>
          ))}
          {!q.phaseCrossovers.length && (
            <tr>
              <td>PX</td>
              <td colSpan={4}>{noCross}</td>
            </tr>
          )}
        </tbody>
      </table>
      <p>
        扫频 {hz(a.range.lo)} 至 {hz(a.range.hi)}。GX 是 |T| = 1，PM = 180° +
        ∠T。PX 在负实轴，GM = −20 log₁₀|T|。主读数取第一个交越，根由 D + βN
        求得。
      </p>
      <table className="st-table">
        <thead>
          <tr>
            <th>节点或因子</th>
            <th>根 s（rad/s）</th>
            <th>|s| / 2π</th>
          </tr>
        </thead>
        <tbody>
          {landmarks(a).map((m) => (
            <tr key={m.name}>
              <td>
                <button
                  type="button"
                  style={{ color: markerColor(m.kind, m.z) }}
                  onClick={() => focus(m.id, m.frequency)}
                >
                  {m.kind === "pole" ? "×" : "○"} {m.name}
                </button>
              </td>
              <td>{formatRoot(m.z)}</td>
              <td>{hz(m.frequency)}</td>
            </tr>
          ))}
          {q.poles.map((z, i) => (
            <tr key={"r" + i}>
              <td style={{ color: halfPlane(z) }}>● 闭环 {i + 1}</td>
              <td>{formatRoot(z)}</td>
              <td>{hz(abs(z) / TAU)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p>
        {q.status}
        。左半平面根随时间衰减，右半平面根增长。虚轴单根可维持振荡，虚轴重根会出现随时间增长的项。数值临界时先检查模型。
      </p>
      {o.two && !a.independent && <Estimated a={a} ctx={ctx} />}
      {!a.independent &&
        !!p.mode &&
        (p.mirrorPole === 1 || o.telescope || o.folded) && (
          <p>
            等效模式允许直接输入主级 gm
            和电阻。镜像或共栅内部节点仍按名义偏置、尺寸和内部电容估算。
          </p>
        )}
      <h4>阶跃与误差带</h4>
      <div className="stability-eq">
        Δvᵢ = {unit(p.stepV, "V")}　Δvₒ,∞ ={" "}
        {r.valid ? unit(shown.final, "V") : "—"}　误差带 ±
        {num(100 * p.errDyn, 4)}%<br />
        超调 {r.valid ? unit(shown.overshoot, "%") : "—"}　10% → 90% 上升{" "}
        {r.valid ? unit(shown.rise, "s") : "—"}　建立 {unit(r.settling, "s")}
      </div>
      <p>
        建立时间取最后一次进入并保持在终值误差带内的时刻。
        {r.limited
          ? "大信号按节点电流限幅和摆幅计算，PM 是原工作点的小信号指标。"
          : "小信号闭环解未限幅。"}
        {r.error}
      </p>
    </div>
  );
}

export function readouts(
  a: Analysis,
  r: StepResult,
  lab: Laboratory,
): Metric[] {
  const { o, p, q } = a;
  if (a.reason)
    return [
      ["结果", "不可用", "", "", "bad"],
      ["检查", a.independent ? "参数" : "工作点", "", "", "warn"],
    ];
  const pm: Metric = [
    "相位裕度 PM",
    margin(q.pm),
    "",
    "targetPM",
    !Number.isFinite(q.pm) ? "warn" : worstPM(a) >= p.targetPM ? "ok" : "warn",
  ];
  const gm: Metric = [
    "增益裕度 GM",
    margin(q.gm, " dB"),
    "",
    "beta",
    Number.isFinite(q.gm) && q.gm < 0 ? "bad" : undefined,
  ];
  const state: Metric = [
    "闭环极点",
    stateLabel[q.state],
    "",
    "beta",
    q.stable ? "ok" : q.state === "marginal" ? "warn" : "bad",
  ];
  const gx: Metric = [
    "环路交越 GX",
    Number.isFinite(q.gx) ? q.gx : noCross,
    "Hz",
    "beta",
  ];
  const settling: Metric = [
    "建立时间",
    Number.isFinite(r.settling) ? r.settling : r.valid ? "未确认" : "未建立",
    "s",
    "errDyn",
    Number.isFinite(r.settling) ? undefined : "warn",
  ];
  const overshoot: Metric = [
    "超调",
    r.valid ? r.shown.overshoot : null,
    "%",
    "stepV",
  ];
  const gain: Metric = [
    "开环 A₀",
    dc(a.a),
    "V/V",
    a.independent ? "stGain" : "gm1",
  ];
  const zero: Metric = [
    "补偿零点",
    zeroLabel(a),
    "",
    "rz",
    p.cc && o.gm2 * p.rz < 1 - 1e-12 ? "warn" : undefined,
  ];
  const leading: Metric[] =
    lab === "opt"
      ? [pm, settling, overshoot, state]
      : lab === "miller" && o.two
        ? [pm, gx, zero, settling]
        : lab === "single" && !o.two
          ? [pm, gx, ["输出极点", o.fp, "Hz", "cl"], gain]
          : lab === "factors"
            ? [pm, gm, state, gx]
            : [pm, gx, state, settling];
  const rest: Metric[] = [
    state,
    gm,
    gain,
    gx,
    overshoot,
    settling,
    ["开环 fᵤ", q.unity, "Hz", a.independent ? "stGain" : "gm1"],
    ["闭环带宽", q.bw, "Hz", "beta"],
    ["10%→90%", r.valid ? r.shown.rise : null, "s", "stepV"],
    ["PX", q.px, "Hz", "beta"],
  ];
  if (!a.independent && o.two)
    rest.push(zero, ["补偿 Cc", p.cc, "F", "cc"], ["调零 Rz", p.rz, "Ω", "rz"]);
  return [
    ...leading,
    ...rest.filter(([label]) => !leading.some((v) => v[0] === label)),
  ];
}
export function probe(a: Analysis, r: StepResult, ctx: Ctx): Metric[] {
  if (a.reason) return [];
  const { q, p, o } = a;
  if (ctx.plot === STEP) return stepProbe(a, r, ctx);
  if (ctx.plot === LOCUS)
    return [
      ["闭环", stateLabel[q.state], "", "beta"],
      ["开环极点", q.openPoles.length, "个"],
      ["零点", q.zeros.length, "个"],
      ["闭环根", q.poles.length, "个", "beta"],
    ];
  const { f, mag, angle } = activePoint(a, ctx);
  if (ctx.view === "补偿支路" && o.two) {
    const { iBranch, ve, vo } = millerCurrents(p, o, f);
    return [
      ["|vE|", abs(ve), "V", "c1"],
      ["|vₒ|", abs(vo), "V", "cl"],
      ["|iEA − iAE|", abs(iBranch), "A", "cc"],
    ];
  }
  if (ctx.view === "器件" || ctx.view === "半电路" || ctx.view === "小信号") {
    return [
      ["Gm", o.gm1, "S", "gm1"],
      ["Rₒ", o.rout, "Ω", "r1"],
      ["输出总 C", o.cout, "F", "cl"],
    ];
  }
  return [
    ["|T|", Number.isFinite(mag) ? num(mag) + " dB" : "0 倍", "", "beta"],
    ["∠T", Number.isFinite(angle) ? num(angle) + "°" : "无定义", "", "beta"],
    ["GM", margin(q.gm, " dB"), "", "beta"],
    ["BW", q.stable ? unit(q.bw, "Hz") : "不适用", "", "beta"],
  ];
}
export function Extras({
  a,
  r,
  ctx,
  lab,
}: {
  a: Analysis;
  r: StepResult;
  ctx: Ctx;
  lab: Laboratory;
}) {
  const { p, o, q } = a;
  const showBranch = lab === "miller" && o.two && o.valid;
  const approve = (n: number) => ctx.set({ stZero: n });
  return (
    <>
      {lab === "opt" && <Search a={a} ctx={ctx} />}
      {ctx.plot === STEP && !a.reason && <StepTools a={a} r={r} ctx={ctx} />}
      {lab === "factors" && (
        <div className="stability-board">
          <span>K = βA₀ = {num(a.k, 3)}</span>
          {p.stZero > 0 && (
            <button
              type="button"
              onClick={() => approve(p.stZero === 1 ? 2 : 1)}
            >
              零点换侧
            </button>
          )}
        </div>
      )}
      {showBranch && p.cc > 0 && (
        <div className="stability-board">
          <span>gm₂Rz = {num(o.gm2 * p.rz, 4)}</span>
          <button type="button" onClick={() => ctx.set(cancelPatch(a))}>
            试抵消 p₂
          </button>
        </div>
      )}
      {!a.independent && !o.two && lab === "loop" && (
        <p className="stability-note">
          {o.differential
            ? p.crossLoad
              ? "跨端 CL，半电路按 2CL。"
              : "CL 按每端对地。"
            : "单端输出。"}
          {p.mode ? "等效参数已解除关联。" : ""}
        </p>
      )}
      {!a.independent && !p.mode && (
        <div className="stability-board">
          <button type="button" onClick={() => ctx.select("gm1")}>
            {biasNames[p.bias]} · {unit(o.itail, "A", 3)}
          </button>
          <button type="button" onClick={() => ctx.select("gm1")}>
            gm₁ {unit(o.gm1, "S", 3)}
          </button>
          {o.two && (
            <button type="button" onClick={() => ctx.select("gm2")}>
              gm₂ {unit(o.gm2, "S", 3)}
            </button>
          )}
        </div>
      )}
      {p.stManual === 1 && (
        <div className="stability-board">
          <button type="button" onClick={() => ctx.set({ stManual: 0 })}>
            恢复自动扫频
          </button>
        </div>
      )}
    </>
  );
}
