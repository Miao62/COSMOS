import { Fragment, useContext, type ReactNode } from "react";
import { Links, Reading, branchKey } from "./Links";
import { selected, tabs as availableTabs } from "./session";
import { fmt, db } from "../../amplifier/units";
import { Graph, type Trace } from "../DifferentialLab/DiffPlotDock";
import {
  output,
  solveMirror,
  diode,
  isolation,
  type Design,
  type Mirror,
} from "../../mirror/model";
import { type OtaPoint, otaLinear, differentialBias } from "../../mirror/ota";
import { analyzeDifferential } from "../../differential/solver";
const b = "#7dbdff",
  g = "#f4bf78",
  u = "#5cd9c1",
  dim = "#92a4b9",
  red = "#fb9078";
const series = (hi: number, lo = 0, n = 121) =>
  Array.from({ length: n }, (_, i) => lo + ((hi - lo) * i) / (n - 1));
const fmtV = (v: number) => fmt(v, "V");
export function MirrorPlot({
  sizeButton,
  d,
  m,
  q,
  a,
  tab,
  change,
  set,
  phase,
  ideal,
}: {
  sizeButton: ReactNode;
  d: Design;
  m: Mirror;
  q: OtaPoint | null;
  a: ReturnType<typeof otaLinear> | null;
  tab: string;
  change: (s: string) => void;
  set: (patch: Partial<Design>) => void;
  phase: number | null;
  ideal: boolean;
}) {
  const { id } = d,
    r = m.r,
    o = m.o;
  const tabs = availableTabs(d);
  const { branch } = useContext(Links);
  const put = set;
  const mr = (name: string, v: number | null, unit = "") => (
    <div key={name}>
      <small>{name}</small>
      <strong>{fmt(v, unit)}</strong>
    </div>
  );
  const note = (s: string) => <div className="dx-note">{s}</div>;
  const cells = (values: React.ReactNode, s: string) => (
    <div className="dx-table">
      <div className="dx-cells">{values}</div>
      {note(s)}
    </div>
  );
  function content() {
    if (q && a) {
      const sc = a.sc,
        test = a.test,
        valid = q.failures.length === 0 && !q.regions.length;
      if (tab === "余量")
        return (
          <div className="dx-table">
            <table>
              <thead>
                <tr>
                  <th>器件</th>
                  <th>区域</th>
                  <th>|VDS|</th>
                  <th>VOV</th>
                  <th>余量</th>
                  <th>电流</th>
                </tr>
              </thead>
              <tbody>
                {q.devices.map((pt, j) => (
                  <tr
                    key={j}
                    style={{ color: pt.margin < -1e-7 ? red : undefined }}
                  >
                    <td>M{j + 1}</td>
                    <td>
                      {!q.unique && [1, 3].includes(j)
                        ? "输出未定"
                        : {
                            saturation: "饱和区",
                            triode: "线性区",
                            cutoff: "截止",
                          }[pt.region]}
                    </td>
                    <td>
                      {!q.unique && [1, 3].includes(j) ? "—" : fmtV(pt.drain)}
                    </td>
                    <td>{fmtV(pt.overdrive)}</td>
                    <td>
                      {!q.unique && [1, 3].includes(j) ? "—" : fmtV(pt.margin)}
                    </td>
                    <td>{fmt(pt.current, "A")}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {note(
              "ICMR₀ ≈ " +
                fmtV(q.min) +
                " 至 " +
                fmtV(q.max) +
                " · 输出饱和窗口 " +
                (q.hi >= q.lo ? fmtV(q.lo) + " 至 " + fmtV(q.hi) : "空集") +
                " · 固定阈值近似",
            )}
          </div>
        );
      if (tab === "增益")
        return cells(
          <>
            {mr("精确 Gₘ", a.gm, "S")}
            {mr("精确 Rout", a.rout, "Ω")}
            {mr("精确 Av", a.gain)}
            {mr("幅值", db(a.gain), "dB")}
            {mr("近似 gₘ", a.approxGm, "S")}
            {mr("rₒ₂ ∥ rₒ₄", a.approxR, "Ω")}
            {mr("教材 Av", a.approxGain)}
            {mr("幅值 ≈", db(a.approxGain), "dB")}
            {mr("vF / vid", a.dm?.f ?? null)}
            {mr("vₚ / vid", a.dm?.vp ?? null)}
            {mr("Gₘ × Rout", a.gm && isFinite(a.rout) ? a.gm * a.rout : null)}
            {mr("功耗", d.vdd * (q.m3.current + q.m4.current), "W")}
          </>,
          valid
            ? "输出取右侧，正差模输入增强上拉。切到小信号模式可复现 2 mS 与 100 kΩ 算例。"
            : "当前偏置超出教材近似条件，近似值仅供参考。",
        );
      if (tab === "测阻")
        return cells(
          <>
            {mr("测试 vₜ", 0.001, "V")}
            {mr("δvF", test ? test.f * 0.001 : null, "V")}
            {mr("δvₚ", test ? test.vp * 0.001 : null, "V")}
            {mr("δiₜ", test ? -test.i * 0.001 : null, "A")}
            {mr("δi₂", test ? test.i2 * 0.001 : null, "A")}
            {mr("δi₄", test ? test.i4 * 0.001 : null, "A")}
            {mr("vₜ / iₜ", a.rout, "Ω")}
            {mr("并联近似", a.approxR, "Ω")}
          </>,
          "置零两输入，在输出注入 1 mV。iₜ = δi₂ − δi₄。源节点移动会改变 M1 电流，经过 F 节点再反馈到 M4。",
        );
      if (tab === "共模") {
        const sym = analyzeDifferential(
          differentialBias(d, d.iss, d.finite ? d.rss : Infinity),
        ).matrix;
        return cells(
          <>
            {mr("OTA ADM", a.gain)}
            {mr("OTA ACM", a.cmGain)}
            {mr("ACM ≈", a.approxCM)}
            {mr("CMRR", db(a.cmrr), "dB")}
            {mr("对称 ADM", sym.aDmDm)}
            {mr("CM → CM", sym.aCmCm)}
            {mr("CM → DM", sym.aCmDm)}
            {mr("差分 CMRR", sym.cmrrDiffDb, "dB")}
          </>,
          "对照组采用第四章匹配电阻负载。五管 OTA 输出为单端，有限 RSS 使共模信号直接出现在输出。",
        );
      }
      if (tab === "转向") {
        const x = series(0.35, -0.35),
          d0 = differentialBias(d);
        const s = analyzeDifferential(d0).eff;
        const curr = x.map((n) =>
          Math.abs(n) >= Math.SQRT2 * s.vov0
            ? Math.sign(n) * d.iss
            : ((s.kN * n) / 2) * Math.sqrt(4 * s.vov0 ** 2 - n * n),
        );
        return (
          <Graph
            x={x.map((n) => n * 1000)}
            cur={d.vid * 1000}
            xlabel="mV"
            unit="µA"
            lines={[
              ["理想差值", u, curr.map((i) => i * 1e6)],
              ["单侧增量", b, curr.map((i) => i * 5e5)],
            ]}
            detail="匹配平方律 · 短路参考"
          />
        );
      }
      return cells(
        <>
          {mr("输入 vid", 0.001, "V")}
          {mr("上拉 Δi₄", sc ? sc.i4 * 0.001 : null, "A")}
          {mr("下拉 Δi₂", sc ? sc.i2 * 0.001 : null, "A")}
          {mr("净输出", a.gm === null ? null : a.gm * 0.001, "A")}
          {mr("短路 Gₘ", a.gm, "S")}
          {mr("单侧 gₘ/2", a.approxGm / 2, "S")}
          {mr("vₚ / vid", sc?.vp ?? null)}
          {mr("空载 Av", a.gain)}
        </>,
        "以 1 mV 交流增量测试，Gₘ = (Δi₄ − Δi₂) / vid。该净电流流入外部短路。空载稳态下，M4 与 M2 的直流电流相等。",
      );
    }
    if (tab === "应用" || tab === "隔离") {
      const s = isolation(d),
        x = series(1),
        vin = x.map((t) => 30 * Math.sin(t * 2 * Math.PI)),
        vg = x.map((t) => 30 * s.mag * Math.sin(t * 2 * Math.PI + s.phase));
      if (tab === "隔离")
        return (
          <Graph
            x={x}
            cur={phase ?? 0.2}
            lines={[
              ["输入", b, vin],
              ["交流栅压", u, vg],
            ]}
            unit="mV"
            xlabel="T"
            detail={"CS 耦合 · fc " + fmt(s.fc, "Hz") + " · 幅比 " + fmt(s.mag)}
          />
        );
      return cells(
        <>
          {mr("参考电流", d.ref, "A")}
          {mr("输出偏流", ideal ? d.ref * m.r.n : o.i, "A")}
          {mr("偏置 Rout", ideal ? Infinity : o.rout, "Ω")}
          {mr("参考 VGS", r.gate, "V")}
          {mr("CB", d.cb, "F")}
          {mr("RB", d.rb, "Ω")}
          {mr("截止频率", s.fc, "Hz")}
          {mr("信号传递", s.mag)}
        </>,
        "偏流按指定输出电位估算，隔离曲线对应共源输入的 RB、CB。",
      );
    }
    if (tab === "分配") {
      const sum = d.branches.reduce((total, n) => total + n, 0);
      return (
        <div className="dx-table mx-split">
          <div className="mx-shares" aria-label="各支路电流占比">
            {d.branches.map((n, i) => (
              <Reading
                key={i}
                target={branchKey(i)}
                title={"调支路 " + (i + 1) + " 倍数"}
                className={branch === i ? "picked" : ""}
              >
                <small>支路 {i + 1}</small>
                <span>{fmt(n)} ×</span>
                <span className="mx-track">
                  <i style={{ width: (o.i > 0 ? n / sum : 0) * 100 + "%" }} />
                </span>
                <strong>{fmt((n * o.i) / r.n, "A")}</strong>
                <span>{o.i > 0 ? fmt((n / sum) * 100, "%") : "—"}</span>
              </Reading>
            ))}
          </div>
          <div className="mx-supply">
            <span>直流栅电流　0 A</span>
            <span>总供电　{fmt(m.power / d.vdd, "A")}</span>
            <small>各输出端电压相同</small>
          </div>
        </div>
      );
    }
    if (tab === "阵列")
      return (
        <div className="dx-table">
          <div className="mx-array">
            {[d.units, d.copies].map((count, i) => (
              <div key={i}>
                <b>
                  {i ? "输出" : "参考"} · {count} 并 × {i ? d.series : 1} 串
                </b>
                <div>
                  {Array.from({ length: count }, (_, j) => (
                    <span key={j}>
                      {Array.from({ length: i ? d.series : 1 }, (_, k) => (
                        <i key={k} style={{ color: i ? b : u }} />
                      ))}
                    </span>
                  ))}
                </div>
              </div>
            ))}
          </div>
          {note(
            "相同单位多指示意 · 等效比 " +
              fmt(d.copies / d.units / d.series) +
              "。串联按等效沟道长度估计，忽略中间节点体效应。" +
              (d.array ? "" : "切换到单位阵列以应用此比例。"),
          )}
        </div>
      );
    if (tab === "器件")
      return cells(
        <>
          {mr("VOV₁", r.bottom.overdrive, "V")}
          {mr("VOV₂", o.m2.overdrive, "V")}
          {mr("VDS₁", r.x, "V")}
          {mr("VDS₂", o.y, "V")}
          {mr("gₘ₂", o.m2.gm, "S")}
          {mr("rₒ₂", o.m2.ro, "Ω")}
          {mr("gₘᵦ₃", o.m3?.gmb ?? 0, "S")}
          {mr("最小余量", o.margin, "V")}
          {mr("参考功耗", d.ref * d.vdd, "W")}
          {mr("输出功耗", o.i * d.vdd, "W")}
          {mr("辅助功耗", r.aux * d.vdd, "W")}
          {mr("总功耗", m.power, "W")}
        </>,
        "显示器件直流解和导数。PMOS 采用 VSG、VSD 正幅值。",
      );
    if (tab === "余量") {
      const device = selected(d, branch);
      const rail = d.pmos ? d.vdd - d.out : d.out;
      const options = ["basic", "cascode", "wide"] as const;
      return (
        <div className="mx-head">
          {options.map((circuit, i) => {
            // Carry the actual bias, including manual VB and K′/K, into the
            // comparison. The reference-only approximations are not valid here.
            const z = solveMirror({ ...device, circuit });
            const feasible = !z.r.errors.length && z.min <= d.vdd;
            const outMargin = rail - z.min;
            const current = d.circuit === circuit;
            const canSwitch =
              (d.id === "wide" && i > 0) || (d.id === "cascode" && i < 2);
            const heading = ["基础", "传统 Cascode", "低压 Cascode"][i];
            const split = i === 0 ? z.min : Math.min(z.r.x, z.min);
            const content = (
              <>
                <div className="mx-scale">
                  {[split, z.min - split].map((n, j) => (
                    <i
                      key={j}
                      style={{
                        height:
                          Math.min(100, Math.max(0, (100 * n) / d.vdd)) + "%",
                        background: j ? g : b,
                      }}
                    />
                  ))}
                  <em
                    style={{
                      bottom:
                        Math.max(0, Math.min(99, (100 * rail) / d.vdd)) + "%",
                    }}
                  />
                </div>
                <div>
                  <b>
                    {["基础", "传统", "低压"][i]}
                    {i > 0 && <small className="mx-cas"> Cascode</small>}
                  </b>
                  <strong>{feasible ? fmtV(z.min) : "不可用"}</strong>
                  <span
                    style={{
                      color: feasible && outMargin < -1e-8 ? red : undefined,
                    }}
                  >
                    余量{" "}
                    {feasible
                      ? fmtV(Math.abs(outMargin) < 1e-8 ? 0 : outMargin)
                      : "—"}
                  </span>
                  <span>可用 {feasible ? fmtV(d.vdd - z.min) : "—"}</span>
                  <span>ΔI {feasible ? fmt(z.o.eps * 100, "%") : "—"}</span>
                  <span>Rₒ {feasible ? fmt(z.o.rout, "Ω") : "—"}</span>
                </div>
              </>
            );
            const title =
              (d.pmos ? "最低 VDD − Vout" : "最低 Vout") + "，虚线为当前压降";
            return canSwitch ? (
              <button
                key={circuit}
                data-circuit={circuit}
                aria-pressed={current}
                title={"切换到" + heading + " · " + title}
                onClick={() => put({ circuit })}
              >
                {content}
              </button>
            ) : (
              <div
                key={circuit}
                data-circuit={circuit}
                title={title}
                data-selected={current}
              >
                {content}
              </div>
            );
          })}
        </div>
      );
    }
    if (tab === "工艺") {
      const x = series(0.95, 0.18, 78),
        res = x.map((vt) => solveMirror({ ...d, vt }));
      return (
        <Graph
          x={x}
          cur={d.vt}
          lines={[
            ["固定偏置", g, res.map((j) => j.fixed.current * 1e6)],
            ["电流镜", u, res.map((j) => j.o.i * 1e6)],
          ]}
          xlabel="VTH"
          unit="µA"
          adjust="阈值 VTH"
          set={(vt) => put({ vt })}
          detail={
            "拖动 VTH · 固定偏置 " +
            fmt(m.fixed.current, "A") +
            " / 镜像 " +
            fmt(o.i, "A")
          }
        />
      );
    }
    if (tab === "信号") {
      const x = series(1),
        l = x.map((t) => d.ref * d.amplitude * Math.sin(2 * Math.PI * t));
      return (
        <Graph
          x={x}
          cur={phase ?? 0.25}
          lines={[
            ["iᵢₙ", u, l.map((i) => i * 1e6)],
            ["iₒᵤₜ", b, l.map((i) => i * m.ai * 1e6)],
            ["理想 n 倍", dim, l.map((i) => i * r.n * 1e6)],
          ]}
          xlabel="T"
          unit="µA"
          detail={
            "低频增量 · Ai " +
            fmt(m.ai) +
            (d.amplitude > 0.2 ? " · 超出小信号建议范围" : "")
          }
        />
      );
    }
    if (tab === "偏置") {
      const x = series(2, 0.05);
      return (
        <Graph
          x={x}
          cur={d.scale}
          lines={[
            [
              "缩放 VB",
              u,
              x.map((scale) =>
                diode({ ...r.s, width: r.s.width * scale }, d.ref),
              ),
            ],
            ["优化目标", dim, x.map(() => r.biases.auto)],
          ]}
          xlabel="K′/K"
          unit="V"
          adjust="偏置管尺寸比"
          set={(scale) => put({ scale, bias: "scale" })}
          detail={
            "当前方案 VB " + fmtV(r.bias) + " · IR " + fmtV(d.ref * d.res)
          }
        />
      );
    }
    const x = series(d.vdd),
      s = x.map((n) => output(d, r, n));
    const lines: Trace[] =
      tab === "误差"
        ? [["ε", o.valid ? u : red, s.map((j) => j.eps * 100)]]
        : tab === "屏蔽"
          ? [
              ["VY", u, s.map((j) => m.signed(j.y))],
              ["普通镜 VDS", dim, x],
              ["VX", g, x.map(() => m.signed(r.x))],
            ]
          : [
              [
                id === "distribution" ? "支路 " + (branch + 1) : "实际",
                b,
                s.map((j) => j.i * 1e6),
              ],
              ["理想", dim, x.map(() => r.n * d.ref * 1e6)],
            ];
    return (
      <Graph
        x={x}
        cur={d.out}
        adjust="输出电压 Vout"
        set={(out) => put({ out })}
        lines={lines}
        xlabel="V"
        unit={tab === "误差" ? "%" : tab === "屏蔽" ? "V" : "µA"}
        limits={[m.signed(m.min)]}
        slope={tab === "测阻" ? ((d.pmos ? -1 : 1) * 1e6) / o.rout : undefined}
        invalid={s.map((j) => !j.valid)}
        detail={
          tab === "测阻"
            ? "ΔV " +
              fmtV(m.delta) +
              " · ΔI " +
              fmt(m.di, "A") +
              " · DC " +
              fmt(m.rt, "Ω")
            : tab === "屏蔽"
              ? "ΔVY / ΔVo = " + fmt(o.shield)
              : "拖动 Vout · 红色区域超出饱和条件"
        }
      />
    );
  }
  return (
    <section className="dx-dock">
      <div className="dx-row dx-tabs">
        <div>
          {tabs.map((k) => (
            <button aria-pressed={k === tab} key={k} onClick={() => change(k)}>
              {k}
            </button>
          ))}
        </div>
        <small>
          {q
            ? "5T OTA"
            : tab === "余量"
              ? d.pmos
                ? "最低压降 · VDD − Vo"
                : "最低 Vout"
              : id === "distribution"
                ? "支路 " + (branch + 1)
                : d.pmos
                  ? "PMOS"
                  : "NMOS"}
        </small>
        {sizeButton}
      </div>
      {q?.failures.some((s) => s.includes("KCL")) ||
      (!q &&
        r.errors.some((s) => s.includes("无法")) &&
        !["偏置", "余量", "工艺"].includes(tab)) ? (
        <div className="dx-table">
          当前偏置下无法建立有效工作点，请检查供电、参考电流与偏置电压。
        </div>
      ) : (
        <Fragment key={id + "/" + tab}>{content()}</Fragment>
      )}
    </section>
  );
}
