import {
  Fragment,
  useId,
  useRef,
  useState,
  useLayoutEffect,
  useMemo,
  type PointerEvent,
  type ReactNode,
} from "react";
import { TraceLegend } from "../Experiment/TraceLegend";
import { extent, verticalGrid, logCell } from "../Experiment/curves";
import { fmt } from "../../amplifier/units";
import {
  analyzeDifferential,
  guard,
  operatingPoint,
  resolveEffective,
  stacks,
} from "../../differential/solver";
import {
  buildGilbertVisualData,
  buildCmrrHeatmap,
  compareActiveLoads,
} from "../../differential/sweeps";
import {
  sweepTailFrequencyResponse,
  solveTransferMatrix,
} from "../../differential/mna2x2";
import { stimulus, stepResponse } from "../../differential/stimulus";
import type {
  DiffAnalysis,
  DiffDesign,
  LargeSignalPoint,
} from "../../differential/types";
import { Seg } from "./DiffInspector";
import { loads, experiments } from "./DiffSidebar";
import { targets, type Display, type Field } from "./session";

const b = "#70b5ff",
  g = "#f6bf70",
  u = "#53dbc4",
  dim = "#92a4b9",
  warn = "#ff9074";
export type Trace = [string, string, number[]];
const round = (n: number) =>
  Math.abs(n) < 1e-11
    ? "0"
    : isFinite(n)
      ? Number(n.toPrecision(3)).toString()
      : fmt(n);
const seq = (n: number, fn: (i: number) => number) =>
  Array.from({ length: n }, (_, i) => fn(i));
export function Graph({
  x,
  cur,
  lines,
  unit,
  xlabel,
  set,
  slope,
  band,
  limits,
  invalid,
  log,
  detail,
  adjust,
}: {
  x: number[];
  cur: number;
  lines: Trace[];
  unit: string;
  xlabel: string;
  set?: (n: number) => void;
  slope?: number;
  band?: number;
  limits?: number[];
  invalid?: boolean[];
  log?: boolean;
  detail?: string;
  adjust?: string;
}) {
  const unique = useId();
  const ref = useRef<SVGSVGElement>(null);
  const [[W, H], resize] = useState([700, 160]);
  useLayoutEffect(() => {
    const obs = new ResizeObserver(([r]) => {
      if (r.contentRect.width > 0)
        resize([r.contentRect.width, r.contentRect.height]);
    });
    obs.observe(ref.current!);
    return () => obs.disconnect();
  }, []);
  const [hover, over] = useState<number | null>(null);
  const [only, solo] = useState<string>();
  const selected =
    lines.length < 2 ? -1 : lines.findIndex(([name]) => name === only);
  useLayoutEffect(() => {
    if (selected < 0 && only !== undefined) solo(undefined);
  }, [only, selected]);
  const shown = selected < 0 ? lines : [lines[selected]];
  const range = extent(shown.map(([, , values]) => values));
  const { lo: bot, hi: top } = range ?? { lo: 0, hi: 1 };
  const T = 11,
    B = Math.max(T + 1, H - 24);
  const grid = verticalGrid(bot, top, B - T);
  const L = Math.max(40, ...grid.map((t) => t.text.length * 7.4 + 12)),
    R = Math.max(L + 1, W - 16),
    lo = x[0],
    hi = x[x.length - 1],
    px = (n: number) => L + ((n - lo) * (R - L)) / (hi - lo);
  const py = (n: number) => B - ((n - bot) * (B - T)) / (top - bot);
  const active = hover === null ? cur : lo + hover * (hi - lo);
  const pos = Math.min(
    x.length - 1,
    Math.max(0, ((active - lo) / (hi - lo)) * (x.length - 1)),
  );
  const k = Math.floor(pos),
    z = Math.min(k + 1, x.length - 1);
  const val = (arr: number[]) =>
    isFinite(arr[k]) && isFinite(arr[z])
      ? arr[k] + (arr[z] - arr[k]) * (pos - k)
      : arr[k];
  const current = px(Math.min(hi, Math.max(lo, active)));
  function move(ev: PointerEvent<SVGSVGElement>) {
    const ratio = Math.min(
      1,
      Math.max(
        0,
        (ev.clientX - ev.currentTarget.getBoundingClientRect().left - L) /
          (R - L),
      ),
    );
    if (ev.buttons === 1 && set) {
      over(null);
      set(lo + ratio * (hi - lo));
    } else over(ratio);
  }
  const dy = val(lines[0][2]);
  const ticks = Math.max(
    2,
    Math.min(6, 2 * Math.floor((R - L) / (log ? 148 : 123))),
  );
  const currentText = log
    ? fmt(10 ** active, "Hz")
    : round(active) + " " + xlabel;
  return (
    <div
      className="dx-graph"
      onKeyDown={(e) => {
        if (!e.defaultPrevented && e.key === "Escape" && selected >= 0) {
          e.preventDefault();
          solo(undefined);
        }
      }}
    >
      <div className="dx-legend">
        <TraceLegend
          items={lines.map(([name, color, values]) => ({
            name,
            color,
            dashed: color === dim,
            value: round(val(values)) + " " + unit,
          }))}
          selected={selected}
          select={(i) => solo(lines[i]?.[0])}
        />
        {adjust && (
          <output className="dx-coordinate" title={"左右拖动调整" + adjust}>
            {currentText}
          </output>
        )}
        <small>
          {hover !== null
            ? adjust
              ? "拖动调整" + adjust
              : currentText
            : detail}
        </small>
      </div>
      <svg
        data-y-min={range?.lo}
        data-y-max={range?.hi}
        role={adjust ? "slider" : "img"}
        aria-label={adjust ?? xlabel + " 曲线"}
        tabIndex={adjust ? 0 : undefined}
        aria-valuemin={adjust ? (log ? 10 ** lo : lo) : undefined}
        aria-valuemax={adjust ? (log ? 10 ** hi : hi) : undefined}
        aria-valuenow={adjust ? (log ? 10 ** cur : cur) : undefined}
        aria-valuetext={
          adjust
            ? log
              ? fmt(10 ** cur, "Hz")
              : round(cur) + " " + xlabel
            : undefined
        }
        onKeyDown={(ev) => {
          if (!adjust || !set) return;
          const step = ((hi - lo) / (x.length - 1)) * (ev.shiftKey ? 10 : 1);
          const next: Record<string, number> = {
            Home: lo,
            End: hi,
            ArrowRight: cur + step,
            ArrowLeft: cur - step,
            ArrowUp: cur + step,
            ArrowDown: cur - step,
          };
          if (!Object.hasOwn(next, ev.key)) return;
          ev.preventDefault();
          over(null);
          set(Math.max(lo, Math.min(hi, next[ev.key])));
        }}
        ref={ref}
        style={{ cursor: set ? "ew-resize" : "crosshair" }}
        onPointerMove={move}
        onPointerDown={(ev) => {
          if (ev.button !== 0) return;
          ev.currentTarget.setPointerCapture(ev.pointerId);
          move(ev);
        }}
        onPointerCancel={() => over(null)}
        onPointerLeave={() => over(null)}
        onPointerUp={() => over(null)}
      >
        <defs>
          <clipPath id={unique}>
            <rect
              x={L}
              y={T - 2}
              width={Math.max(0, R - L)}
              height={Math.max(0, B - T + 4)}
            />
          </clipPath>
        </defs>
        {range &&
          grid.map(({ value: n, text }, i) => (
            <g key={i}>
              <line x1={L} x2={R} y1={py(n)} y2={py(n)} stroke="#243243" />
              <text x={L - 9} y={py(n) + 4} textAnchor="end">
                {text}
              </text>
            </g>
          ))}
        {seq(ticks + 1, (i) => lo + (i * (hi - lo)) / ticks).map((n, i) => (
          <g key={i}>
            <line
              x1={px(n)}
              x2={px(n)}
              y1={T}
              y2={B}
              stroke="#293545"
              strokeDasharray={i === ticks / 2 ? "" : "3 4"}
            />
            <text
              x={px(n)}
              y={B + 18}
              textAnchor={i === ticks ? "end" : "middle"}
            >
              {log
                ? fmt(10 ** n, "Hz").replace(" ", "")
                : round(n) +
                  (i === ticks && (!adjust || W > 510) ? " " + xlabel : "")}
            </text>
          </g>
        ))}
        <g clipPath={"url(#" + unique + ")"}>
          {band !== undefined && (
            <rect
              x={px(-band)}
              width={px(band) - px(-band)}
              y={T}
              height={Math.max(0, B - T)}
              fill={u}
              opacity=".085"
            />
          )}
          {limits?.map((n, i) => (
            <line
              key={i}
              x1={px(n)}
              x2={px(n)}
              y1={T}
              y2={B}
              stroke={g}
              opacity=".65"
              strokeDasharray="4 5"
            />
          ))}
          {invalid?.map(
            (bad, i) =>
              bad && (
                <rect
                  key={i}
                  x={px(x[i])}
                  width={(R - L) / (x.length - 1) + 0.3}
                  y={T}
                  height={Math.max(0, B - T)}
                  fill={warn}
                  opacity=".09"
                />
              ),
          )}
          {shown.map(([name, c, arr]) => (
            <path
              data-curve-line={name}
              key={name}
              fill="none"
              stroke={c}
              strokeWidth={c === dim ? 1.6 : 2.2}
              strokeDasharray={c === dim ? "5 4" : ""}
              d={arr
                .map((v, i) =>
                  !isFinite(v)
                    ? ""
                    : (!i || !isFinite(arr[i - 1]) ? "M" : "L") +
                      px(x[i]) +
                      "," +
                      py(v),
                )
                .join(" ")}
            />
          ))}
          {selected < 0 &&
            slope !== undefined &&
            Number.isFinite(slope) &&
            Number.isFinite(dy) &&
            hover === null && (
              <line
                x1={L}
                y1={py(dy + (lo - cur) * slope)}
                x2={R}
                y2={py(dy + (hi - cur) * slope)}
                stroke={g}
                strokeDasharray="6 4"
                strokeWidth="1.6"
              />
            )}
          {range && (
            <line
              x1={current}
              x2={current}
              y1={T}
              y2={B}
              stroke="#bdd8f5"
              opacity=".8"
              strokeDasharray="3 3"
            />
          )}
        </g>
        {!range && (
          <text x={W / 2} y={H / 2} textAnchor="middle">
            {shown[0][2][0] === Infinity
              ? "理想对称 · CMRR = ∞"
              : shown[0][2][0] === -Infinity
                ? "转换为零 · −∞ dB"
                : "无唯一小信号解"}
          </text>
        )}
        {shown.map(
          ([name, c, arr]) =>
            isFinite(val(arr)) && (
              <circle
                key={name}
                cx={current}
                cy={py(val(arr))}
                r={c === dim ? 3 : 5}
                fill={c}
                stroke="#0e1825"
                strokeWidth="2"
              />
            ),
        )}
      </svg>
    </div>
  );
}

export function availableTabs(d: DiffDesign) {
  const { experiment: id, patches: p } = d;
  return id === "gilbert"
    ? ["增益", "乘法", "频谱"]
    : [
        ...new Set([
          experiments[id][3],
          ...(id === "degenerated" ? ["退化对比"] : []),
          ...(id === "vp" &&
          d.load === "resistor" &&
          !p.clm &&
          !p.body &&
          !p.rs &&
          !p.mismatch
            ? ["阶跃"]
            : []),
          ...(["mismatch", "signals", "common-mode"].includes(id)
            ? ["波形", "矩阵"]
            : []),
          ...(p.cp ? ["频响"] : []),
          ...(d.load !== "resistor" && !stacks(d).biased ? ["负载"] : []),
          ...(!p.pseudoDiff
            ? ["电流", "电流差", "Gm", "VP", "输出"]
            : ["输出"]),
          ...(d.load === "resistor" ? ["波形", "余量"] : []),
          "矩阵",
        ]),
      ];
}

type Props = {
  sizeButton: ReactNode;
  d: DiffDesign;
  a: DiffAnalysis;
  t: LargeSignalPoint;
  tab: string;
  change: (tab: string) => void;
  set: (d: DiffDesign) => void;
  phase: number | null;
  saved: (DiffDesign | null)[];
  display: Display;
  show: (change: Partial<Display>) => void;
  jump: (key: Field) => void;
  scrub?: (n: number) => void;
};
export function DiffPlotDock({
  sizeButton,
  d,
  a,
  t,
  tab,
  change,
  set,
  phase,
  saved,
  display,
  show,
  jump,
  scrub,
}: Props) {
  const { wave: mode, frequency: freq, tolerance: tol } = display;
  const chosen =
    display.overlay === "A"
      ? saved[0]
      : display.overlay === "B"
        ? saved[1]
        : null;
  const overlay = chosen?.experiment === "gilbert" ? null : chosen;
  const target = targets(d);
  const { values: v, experiment: id, patches: p } = d,
    { matrix: m, eff: e, icmr: h, linear: l } = a,
    gil = id === "gilbert";
  const put = (values: Partial<DiffDesign["values"]>) =>
    set({ ...d, values: { ...v, ...values } });
  const tabs = availableTabs(d);
  const tabsNow = tab;
  const heat = useMemo(
    () =>
      tab === "热力图" && d.load === "resistor"
        ? buildCmrrHeatmap(d, 16, 9)
        : null,
    [tab, d],
  );
  const range =
    tol === "1%" ? l.vdiff1Pct : tol === "5%" ? l.vdiff5Pct : l.vdiff10Pct;
  const mr = (
    name: string,
    value: number | null,
    unit = "",
    key: Field = target.output,
  ) => (
    <button
      key={name}
      onClick={() => jump(key)}
      data-matrix={key}
      title={"定位影响" + name + "的参数"}
    >
      <small>{name}</small>
      <strong>{fmt(value, unit)}</strong>
    </button>
  );
  const muted = (s: string) => <div className="dx-note">{s}</div>;
  function content() {
    if (tabsNow === "退化对比") {
      const designs = [
        { ...d, patches: { ...d.patches, rs: false } },
        { ...d, degenTopo: "classic" as const, patches: { ...p, rs: true } },
        { ...d, degenTopo: "split-tail" as const, patches: { ...p, rs: true } },
      ];
      return (
        <div className="dx-table">
          <table>
            <thead>
              <tr>
                {[
                  "拓扑",
                  "Gₘ",
                  "ADM",
                  "5% 线性",
                  "完全转向",
                  "静态压降",
                  "最小余量",
                ].map((s) => (
                  <th key={s}>{s}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {designs.map((n, i) => {
                const z = analyzeDifferential(n);
                return (
                  <tr key={i}>
                    <td>
                      <button onClick={() => set(n)}>
                        {["无退化", "双 RS", "桥接 2RS"][i]}
                      </button>
                    </td>
                    <td>{fmt(z.matrix.gmBranchDiff, "S")}</td>
                    <td>{fmt(z.matrix.aDmDm)}</td>
                    <td>{fmt(z.linear.vdiff5Pct, "V")}</td>
                    <td>{fmt(z.linear.vdiffMaxFull, "V")}</td>
                    <td>{fmt(z.linear.vrsDcDrop, "V")}</td>
                    <td>
                      {fmt(
                        Math.min(
                          ...z.icmr.satChecks
                            .filter((c) => c.region !== "cutoff")
                            .map((c) => c.marginV),
                        ),
                        "V",
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {muted(
            "线性窗口与转向边界取匹配额定值。桥接拓扑节省静态余量，但两只独立电流源会带来噪声与失配。",
          )}
        </div>
      );
    }
    if (tabsNow === "矩阵")
      return (
        <div className="dx-table dx-matrix">
          <div className="dx-cells">
            {mr("DM → DM", m.aDmDm)}
            {mr("CM → DM", m.aCmDm, "", target.mismatch)}
            {mr("DM → CM", m.aDmCm, "", target.mismatch)}
            {mr("CM → CM", m.aCmCm, "", target.tail)}
            {mr("左 / DM", m.avSe1Dm)}
            {mr("右 / DM", m.avSe2Dm, "", target.right)}
            {mr("vₚ / vcm", m.vpOverVcm, "", target.tail)}
            {mr("vₚ / vid", m.vpOverVid, "", target.mismatch)}
            {mr("半电路 Rₒ", m.routHalf, "Ω")}
            {mr("跨端 Rₒ", m.routDm, "Ω")}
            {mr("支路差 Gₘ", m.gmBranchDiff, "S", target.device)}
            {mr("端口 Gₙ", m.gmPortNorton, "S", target.device)}
          </div>
          {muted(
            "偏置失调  VOS,in " +
              fmt(a.dcZeroDm.vOsIn, "V") +
              "   ·   VOS,out " +
              fmt(a.dcZeroDm.vOsOut, "V") +
              "   ·   单独激励左端 Rₒ " +
              fmt(m.routSe1, "Ω") +
              "   ·   vod = vo₁ − vo₂",
          )}
        </div>
      );
    if (tabsNow === "热力图") {
      if (!heat) return muted("热力图扫描电阻失配，请先选择电阻负载。");
      const onlyRd =
        v.deltaGmPct === 0 &&
        v.deltaRoPct === 0 &&
        v.deltaWlPct === 0 &&
        v.deltaVthMv === 0;
      const xMark =
        p.rss && p.mismatch && onlyRd ? logCell(v.rss, heat.rssValues) : null;
      const yMark = xMark && logCell(v.deltaRdPct, heat.misValues, true);
      const live = xMark && yMark;
      return (
        <div className="dx-heat">
          <div className="dx-row">
            <b>
              {live
                ? "ΔRD " + round(v.deltaRdPct) + "%　RSS " + fmt(v.rss, "Ω")
                : p.mismatch && !onlyRd
                  ? "点选网格仅保留电阻失配"
                  : !p.mismatch || !v.deltaRdPct
                    ? "点选网格引入电阻失配"
                    : "扫描 ΔRD / RD₁ 与 RSS"}
            </b>
            <small>
              全差分 CMRR · dB　低 <i /> 高
            </small>
          </div>
          {heat.misValues
            .slice()
            .reverse()
            .map((mis, i) => (
              <div key={mis}>
                <small>{round(mis)}%</small>
                {heat.cells
                  .filter((c) => c.misPct === mis)
                  .map(({ rss, cmrrDb: n }, j) => (
                    <button
                      key={rss}
                      aria-label={
                        "RSS " +
                        fmt(rss, "Ω") +
                        " · ΔRD " +
                        round(mis) +
                        "% · CMRR " +
                        fmt(n, "dB")
                      }
                      aria-pressed={
                        p.rss &&
                        p.mismatch &&
                        onlyRd &&
                        v.rss === rss &&
                        v.deltaRdPct === mis
                      }
                      title={
                        fmt(rss, "Ω") +
                        " · " +
                        round(mis) +
                        "% · " +
                        fmt(n, "dB")
                      }
                      style={{
                        background:
                          n == null
                            ? "#33404c"
                            : "hsl(" +
                              (225 -
                                Math.max(0, Math.min(1, (n - 20) / 100)) * 64) +
                              " 57% " +
                              (19 + Math.max(0, Math.min(100, n)) * 0.22) +
                              "%)",
                      }}
                      onClick={() =>
                        set({
                          ...d,
                          patches: {
                            ...p,
                            rss: true,
                            mismatch: true,
                            pseudoDiff: false,
                          },
                          values: {
                            ...v,
                            rss,
                            deltaRdPct: mis,
                            deltaGmPct: 0,
                            deltaRoPct: 0,
                            deltaVthMv: 0,
                            deltaWlPct: 0,
                          },
                        })
                      }
                    >
                      {i % 2 === 0
                        ? n === null
                          ? "—"
                          : Number.isFinite(n)
                            ? Math.round(n)
                            : fmt(n)
                        : ""}
                      {xMark?.index === j && yMark?.index === i && (
                        <span
                          data-heat-point=""
                          aria-hidden="true"
                          style={{
                            left: xMark.percent + "%",
                            top: yMark.percent + "%",
                          }}
                        />
                      )}
                    </button>
                  ))}
              </div>
            ))}
          <div>
            <small>RSS</small>
            {heat.rssValues.map((r, i) => (
              <span key={r}>{i % 3 === 0 ? round(r / 1e3) + "k" : ""}</span>
            ))}
          </div>
        </div>
      );
    }
    if (tabsNow === "余量") {
      const nodes: [string, number, string, Field?][] = [
        ["GND", 0, dim],
        ["VOVₜ", v.vovTail, dim, p.pseudoDiff ? undefined : "vovTail"],
        ["VP", t.vp, u, "vcm"],
        ["Vin₁", t.vin1, b, "vin1"],
        ["Vin₂", t.vin2, g, "vin2"],
        ["Vo₁", t.vout1, b, target.output],
        ["Vo₂", t.vout2, g, target.right],
        ["VDD", v.vdd, dim, "vdd"],
      ];
      return (
        <div className="dx-headroom">
          <div className="dx-bars">
            {nodes.map(([name, n, c, key]) => (
              <button
                key={name}
                style={{ color: c }}
                disabled={!key}
                onClick={() => key && jump(key)}
                data-bar={key}
                title={key ? "定位" + name + "相关参数" : undefined}
              >
                <div>
                  <i
                    style={{
                      height:
                        Math.min(100, Math.max(0, (n / v.vdd) * 100)) + "%",
                    }}
                  />
                </div>
                <b>{round(n)}</b>
                <small>{name}</small>
              </button>
            ))}
          </div>
          <div className="dx-table">
            <b>
              ICMR₀　
              {h.validForTopology
                ? round(h.vcmMinZeroDm) + " – " + round(h.vcmMaxZeroDm) + " V"
                : "无有效窗口"}
            </b>
            {h.satChecks.map((c) => (
              <div
                key={c.name}
                className="dx-row"
                style={{ color: c.region === "saturation" ? u : warn }}
              >
                {c.name} · {c.role}
                <small>需 {fmt(c.vov, "V")}</small>
                {c.region === "cutoff" ? "截止" : fmt(c.marginV, "V")}
              </div>
            ))}
            {muted(
              "固定 VCM 扫描 · 单端 / 差分峰峰值 " +
                fmt(h.singleEndedSwing, "V") +
                " / " +
                fmt(h.diffSwingSatBound, "V"),
            )}
            {muted(
              "电流限制 " +
                fmt(h.diffSwingCurrentBound, "Vpp") +
                " · 输出共模 " +
                fmt(t.vocm, "V") +
                " · 下限₁ " +
                fmt(Math.max(h.voutMinCurrent, h.voutMinSatLeft), "V"),
            )}
          </div>
        </div>
      );
    }
    if (tabsNow === "负载")
      return (
        <div className="dx-table">
          <table>
            <thead>
              <tr>
                {[
                  "负载",
                  "ADM",
                  "R半",
                  "VO,CM",
                  "单端 pp",
                  "ICMR 宽",
                  "偏置敏感性",
                ].map((k) => (
                  <th key={k}>{k}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {compareActiveLoads(d).map((row) => (
                <tr key={row.load} className={d.load === row.load ? "on" : ""}>
                  <td>
                    <button onClick={() => set({ ...d, load: row.load })}>
                      {loads[row.load]}
                    </button>
                  </td>
                  <td>{fmt(row.adm)}</td>
                  <td>{fmt(row.routSe, "Ω")}</td>
                  <td>{fmt(row.voutCm, "V")}</td>
                  <td>{fmt(row.swing, "V")}</td>
                  <td>{fmt(row.icmrSpan, "V")}</td>
                  <td>{row.biasNote}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {muted(
            "各行独立检查偏置。恒流负载采用目标共模与局部线性外推，零摆幅表示平衡点无可用余量。",
          )}
        </div>
      );
    if (tabsNow === "叠接") {
      const simple = { ...d, cascodeMode: "none" as const },
        sm = solveTransferMatrix(simple, resolveEffective(simple));
      return (
        <div className="dx-table">
          <div className="dx-cells">
            {mr("普通 ADM", sm.aDmDm, "", target.device)}
            {mr(
              "当前 ADM",
              m.aDmDm,
              "",
              stacks(d).n ? "gmCasN" : target.device,
            )}
            {mr(
              "Rₙ",
              a.cascode.rN,
              "Ω",
              stacks(d).n ? "roCasN" : target.device,
            )}
            {mr("Rₚ", a.cascode.rP, "Ω", stacks(d).p ? "roCasP" : "roP")}
            {mr(
              "vₓ₁ / vid",
              m.internal?.vx ?? null,
              "",
              stacks(d).n ? "gmCasN" : target.device,
            )}
            {mr(
              "vᵧ₁ / vid",
              m.internal?.vy ?? null,
              "",
              stacks(d).p ? "gmCasP" : "gmP",
            )}
            {mr("栈最低供电", a.cascode.minVoutHeadroom, "V", "vdd")}
            {mr("偏流 1% · ΔVocm", a.cascode.cmfbSensitivityVPerPct, "V")}
          </div>
          {muted(
            "内部节点变化受抑制，输出端对偏流更敏感。若线性外推越过电源轨，实际电路将限幅。CMFB 需检测两输出均值并调节偏流。",
          )}
          {muted(
            "以目标共模 " +
              fmt(v.vBias, "V") +
              " 估计窗口 · 单端 " +
              fmt(h.singleEndedSwing, "Vpp") +
              " · 差分 " +
              fmt(h.diffSwingSatBound, "Vpp") +
              " · 栈余量为必要条件。",
          )}
        </div>
      );
    }

    if (tabsNow === "频响") {
      const data = sweepTailFrequencyResponse(d, e, 121);
      const key =
        freq === "CMRR"
          ? "cmrrDb"
          : freq === "|ZSS|"
            ? "zssMag"
            : freq === "CM→DM"
              ? "aCmDmDb"
              : "aCmCmDb";
      return (
        <Graph
          x={data.map((j) => j.logF)}
          cur={Math.log10(v.freqHz)}
          lines={[[freq, u, data.map((j) => j[key] ?? NaN)]]}
          unit={key === "zssMag" ? "Ω" : "dB"}
          set={(n) => put({ freqHz: 10 ** n })}
          adjust="观察频率"
          log
          xlabel="Hz"
          detail="仅含尾节点 CP · 对数频率"
        />
      );
    }
    if (tabsNow === "波形" || tabsNow === "阶跃") {
      const step = tab === "阶跃";
      const x = seq(201, (i) => (step ? (7 * i) / 200 - 1 : i / 200)),
        s = x.map((n) => stimulus(d, a, n)),
        r = x.map((n) => stepResponse(d, a, n));
      function stream(
        name: string,
        c: string,
        k: keyof (typeof s)[number],
      ): Trace {
        return [name, c, s.map((o) => o[k] * 1000)];
      }
      const lines: Trace[] = step
        ? [
            ["ΔVCM", b, r.map((o) => o.step * 1000)],
            ["ΔVP", u, r.map((o) => o.vp * 1000)],
            ["ΔVGS", g, r.map((o) => o.vgs * 1000)],
          ]
        : mode === "输入"
          ? [
              stream("Vin₁", b, "vin1"),
              stream("Vin₂", g, "vin2"),
              stream("Vdiff", u, "dm"),
            ]
          : mode === "输出"
            ? [
                stream("Vo₁", b, "vo1"),
                stream("Vo₂", g, "vo2"),
                stream("均值", u, "ocm"),
              ]
            : mode === "相减"
              ? [stream("理想", dim, "ideal"), stream("实际", u, "od")]
              : [
                  stream("总误差", g, "residual"),
                  stream("CM 转换", u, "error"),
                ];
      if (!step && m.status !== "ok")
        return muted("当前小信号网络奇异，无法生成波形。");
      return (
        <Graph
          x={x}
          cur={step ? (phase ?? 0.34) * 7 - 1 : (phase ?? 0.25)}
          lines={lines}
          unit="mV"
          xlabel={step ? "τ" : "T"}
          set={scrub ? (n) => scrub(step ? (n + 1) / 7 : n) : undefined}
          adjust={scrub ? "波形时刻" : undefined}
          detail={
            step
              ? "20 mV 阶跃 · 归一化单极点"
              : "低频小信号增量 · 独立噪声无法相消"
          }
        />
      );
    }
    if (gil) {
      const result = buildGilbertVisualData(d, e);
      if (tab === "频谱")
        return (
          <div className="dx-spectrum">
            {result.spectrum.map((j) => (
              <div
                key={j.bin}
                title={
                  "理想 " +
                  fmt(j.idealMag, "V") +
                  " · 平方律 " +
                  fmt(j.nlMag, "V")
                }
              >
                <div>
                  {[j.idealMag, j.nlMag].map((v, i) => (
                    <i
                      key={i}
                      style={{
                        height:
                          (v /
                            Math.max(
                              1e-10,
                              ...result.spectrum.flatMap((k) => [
                                k.nlMag,
                                k.idealMag,
                              ]),
                            )) *
                            100 +
                          "%",
                      }}
                    />
                  ))}
                </div>
                {j.label}
              </div>
            ))}
            <small>蓝 · 理想　金 · 三对平方律　f₁ = 5 f₂</small>
          </div>
        );
      if (tab === "乘法")
        return (
          <Graph
            x={result.timeSeries.map((j) => j.t)}
            cur={phase ?? 0.25}
            lines={[
              [
                "理想乘积",
                dim,
                result.timeSeries.map((j) => j.idealMult * 1e3),
              ],
              [
                "小信号",
                b,
                result.timeSeries.map((j) => j.smallSignalGilbert * 1e3),
              ],
              [
                "三对平方律",
                g,
                result.timeSeries.map((j) => j.nonlinearGilbert * 1e3),
              ],
            ]}
            xlabel="T"
            set={scrub}
            adjust={scrub ? "乘法时刻" : undefined}
            unit="mV"
            detail="双正弦 · 零直流控制"
          />
        );
      const ratio = a.gilbert.iss1 / v.iss;
      return (
        <Graph
          x={result.gainCurve.map((j) => j.vctrl * 1000)}
          cur={
            (d.gilbertMode === "manual"
              ? e.vov0 * (Math.sqrt(2 * ratio) - Math.sqrt(2 - 2 * ratio))
              : v.gilbertVctrl) * 1000
          }
          lines={[["Av", u, result.gainCurve.map((j) => j.av)]]}
          unit="V/V"
          xlabel="mV"
          adjust="控制电压 Vctrl"
          set={(n) =>
            set({
              ...d,
              gilbertMode: "differential",
              values: { ...v, gilbertVctrl: n / 1000 },
            })
          }
          detail="Vctrl · 拖动切换到差分控制"
        />
      );
    }
    if (tab === "增益") {
      const x = seq(161, (i) => 10 + (i * 990) / 160);
      return (
        <Graph
          x={x}
          cur={v.iss * 1e6}
          lines={[["Av", b, x.map((i) => -v.rd * Math.sqrt(i * 1e-6 * e.kN))]]}
          unit="V/V"
          xlabel="µA"
          adjust="尾电流 ISS"
          set={(n) => put({ iss: Math.round(n) * 1e-6 })}
          invalid={x.map(
            (i) =>
              v.vcm - v.vth0 - Math.sqrt((i * 1e-6) / e.kN) < v.vovTail ||
              v.vdd - i * 5e-7 * v.rd < v.vcm - v.vth0,
          )}
          detail={
            "功耗 " +
            fmt(a.powerW, "W") +
            " · Vocm " +
            fmt(a.vga.voutCm, "V") +
            " · 转向 ±" +
            fmt(l.vdiffMaxFull, "V")
          }
        />
      );
    }
    const full = l.vdiffMaxFull,
      limit = Math.max(full * 1.32, Math.abs(v.vdiff), 0.05);
    const x = seq(201, (i) => limit * (i - 100) * 10);
    const y = x.map((v) => operatingPoint(d, e, v / 1000, m));
    const invalid = y.map((q) => !!guard(d, e, q).errors.length);
    const cmp = overlay
      ? overlay
      : p.rs
        ? { ...d, patches: { ...p, rs: false } }
        : null;
    const field =
      tabsNow === "Gm"
        ? "gmLarge"
        : tabsNow === "电流差"
          ? "idiff"
          : tabsNow === "VP"
            ? "vp"
            : tabsNow === "输出"
              ? "vod"
              : "id1";
    const scale = field === "gmLarge" ? 1000 : field.startsWith("i") ? 1e6 : 1;
    const lines: Trace[] =
      tabsNow === "Gm"
        ? [["Gₘ", u, y.map((j) => j.gmLarge * 1000)]]
        : tabsNow === "电流差"
          ? [["ID₁ − ID₂", u, y.map((j) => j.idiff * 1e6)]]
          : tabsNow === "VP"
            ? [
                ["VP", u, y.map((j) => j.vp)],
                [
                  "一阶近似",
                  dim,
                  y.map((j) => a.dcZeroDm.vp + (m.vpOverVid ?? 0) * j.vdiff),
                ],
              ]
            : tabsNow === "输出"
              ? [
                  ["Vo₁", b, y.map((j) => j.vout1)],
                  ["Vo₂", g, y.map((j) => j.vout2)],
                  ["差分", u, y.map((j) => j.vod)],
                ]
              : [
                  ["ID₁", b, y.map((j) => j.id1 * 1e6)],
                  ["ID₂", g, y.map((j) => j.id2 * 1e6)],
                ];
    if (cmp && cmp.experiment !== "gilbert") {
      const c = analyzeDifferential(cmp);
      lines.push([
        overlay ? display.overlay! : "无 RS",
        dim,
        x.map(
          (n) => operatingPoint(cmp, c.eff, n / 1000, c.matrix)[field] * scale,
        ),
      ]);
    }
    const delta = e.vth1 - e.vth2,
      limits = [
        delta - Math.sqrt((2 * v.iss) / e.kN2) - e.rs * v.iss,
        delta + Math.sqrt((2 * v.iss) / e.kN1) + e.rs * v.iss,
      ].map((x) => x * 1000);
    const info =
      field === "idiff"
        ? "斜率 " + fmt(t.gmLarge, "S")
        : p.mismatch
          ? "负 / 正转向 " + limits.map(round).join(" / ") + " mV"
          : p.pseudoDiff
            ? "独立共源"
            : "线性 ±" +
              round(range * 1000) +
              " · 转向 ±" +
              round(full * 1e3) +
              " mV";
    return (
      <Graph
        x={x}
        cur={t.vdiff * 1000}
        adjust="差模 Vdiff"
        set={(n) => put({ vdiff: Math.round(n * 10) / 1e4 })}
        lines={lines}
        unit={scale === 1000 ? "mS" : scale === 1 ? "V" : "µA"}
        xlabel="mV"
        band={p.mismatch || p.pseudoDiff ? undefined : range * 1000}
        limits={p.pseudoDiff ? undefined : limits}
        invalid={invalid}
        slope={field === "idiff" ? t.gmLarge * 1000 : undefined}
        detail={info}
      />
    );
  }
  return (
    <section className="dx-dock">
      <div className="dx-row dx-tabs">
        <div>
          {tabs.map((k) => (
            <button
              key={k}
              aria-pressed={k === tabsNow}
              onClick={() => change(k)}
            >
              {k}
            </button>
          ))}
        </div>
        {tabsNow === "波形" ? (
          <Seg
            value={mode}
            set={(wave) => show({ wave })}
            items={{ 输入: "输入", 输出: "输出", 相减: "相减", 误差: "误差" }}
          />
        ) : tabsNow === "频响" ? (
          <Seg
            value={freq}
            set={(frequency) => show({ frequency })}
            items={{
              CMRR: "CMRR",
              "|ZSS|": "|ZSS|",
              "CM→CM": "CM→CM",
              "CM→DM": "CM→DM",
            }}
          />
        ) : ["电流", "电流差", "Gm", "VP", "输出"].includes(tabsNow) ? (
          <div>
            {(["A", "B"] as const).map(
              (key, i) =>
                saved[i] &&
                saved[i]?.experiment !== "gilbert" && (
                  <button
                    key={key}
                    onClick={() =>
                      show({ overlay: display.overlay === key ? null : key })
                    }
                    aria-pressed={display.overlay === key}
                  >
                    叠加 {key}
                  </button>
                ),
            )}
            <select
              aria-label="跨导下降"
              value={tol}
              onChange={(ev) => show({ tolerance: ev.target.value })}
            >
              {["1%", "5%", "10%"].map((k) => (
                <option key={k} value={k}>
                  ΔGₘ {k}
                </option>
              ))}
            </select>
          </div>
        ) : null}
        {sizeButton}
      </div>
      <Fragment key={[d.experiment, tab, mode, freq].join("/")}>
        {content()}
      </Fragment>
    </section>
  );
}
