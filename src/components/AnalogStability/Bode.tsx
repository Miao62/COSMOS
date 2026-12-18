import { useId, type PointerEvent } from "react";
import type { Analysis } from "../../analog/stability/analysis";
import { nearest, probeFrequency } from "../../analog/stability/analysis";
import { landmarks } from "../../analog/stability/markers";
import {
  blue,
  gold,
  mint,
  violet,
  type Ctx,
  type Graph,
} from "../../studio/types";
import {
  BODE,
  baseAnalysis,
  curvePath,
  hz,
  margin,
  markerColor,
  normHz,
  num,
  usePlotSize,
  type LinkedGraph,
} from "./shared";

const bounds = (values: number[], phase: boolean) => {
  const step = phase ? 45 : 20,
    finite = values.filter(Number.isFinite);
  const min = Math.min(phase ? -180 : -step, ...finite);
  const max = Math.max(phase ? 0 : step, ...finite);
  const lo = Math.floor(min / step) * step,
    hi = Math.ceil(max / step) * step;
  return { lo, hi };
};
const axisLabels = (lo: number, hi: number, h: number, focus: number) => {
  const gap = ((hi - lo) * 18) / h;
  const unit =
    focus === 0
      ? [10, 20, 40, 50, 80, 100, 200, 400, 500, 800, 1000]
      : [15, 30, 45, 60, 90, 180, 360];
  const distance = unit.find((u) => u >= gap) ?? Math.ceil(gap / 100) * 100;
  const result: number[] = [];
  for (
    let i = Math.ceil((lo - focus) / distance);
    i <= Math.floor((hi - focus) / distance);
    i++
  )
    result.push(focus + i * distance);
  return result;
};
type Props = { a: Analysis; ctx: Ctx; base?: Analysis; name?: string };
function Bode({ a, ctx, base: reference, name }: Props) {
  const { ref, w, h } = usePlotSize();
  const { q, p } = a,
    idx = ctx.index;
  const clip = useId();
  const currentOverlay = Math.round(p.stOverlay);
  const traces = [
    { label: "环路 T", key: "loop", color: blue, mask: 0 },
    { label: "开环 A", key: "open", color: mint, mask: 1 },
    { label: "闭环", key: "cl", color: violet, mask: 2 },
  ] as const;
  const active = traces.filter((t) => !t.mask || currentOverlay & t.mask);
  // Showing an additional trace is a display change. Only draw "before"
  // if one of the visible transfer functions changed on the same sweep.
  const equal = (x: number[], y: number[]) =>
    x.length === y.length && x.every((v, i) => Object.is(v, y[i]));
  const old = reference?.q;
  const base =
    name === "修改前" &&
    old &&
    equal(q.f, old.f) &&
    active.every(
      ({ key }) =>
        equal(q[key].mag, old[key].mag) && equal(q[key].angle, old[key].angle),
    )
      ? undefined
      : reference;
  const left = w < 450 ? 53 : 59,
    right = w - 14,
    top = 9,
    foot = h - 21,
    gap = h < 151 ? 11 : 16;
  const row = (foot - top - gap) / 2;
  const b1 = top + row,
    t2 = b1 + gap;
  const lo = Math.log10(q.f[0]),
    hi = Math.log10(q.f.at(-1)!);
  const tickLabel = (x: number) =>
    normHz(x, Math.max(3, 2 - Math.floor(Math.log10(hi - lo)))).replace(
      /Hz$/,
      "",
    );
  const X = (v: number) =>
    left + ((right - left) * (Math.log10(v) - lo)) / (hi - lo);
  const visible = (f: number) =>
    Number.isFinite(f) && f >= q.f[0] && f <= q.f.at(-1)!;
  const oldFreq = base?.q.f ?? [];
  const extent = (key: "mag" | "angle") =>
    bounds(
      active.flatMap((t) => [
        ...q[t.key][key],
        ...(base?.q[t.key][key] ?? []).filter((_, i) => visible(oldFreq[i])),
      ]),
      key === "angle",
    );
  const mag = extent("mag"),
    ph = extent("angle");
  const scale =
    (y0: number, { lo, hi }: { lo: number; hi: number }) =>
    (v: number) =>
      y0 + (row * (hi - v)) / (hi - lo);
  const M = scale(top, mag),
    P = scale(t2, ph);
  const panels = [
    { name: "dB", key: "mag", bounds: mag, Y: M, y0: top, reference: 0 },
    { name: "°", key: "angle", bounds: ph, Y: P, y0: t2, reference: -180 },
  ] as const;
  const gridStride = Math.max(1, Math.ceil(((hi - lo) * 46) / (right - left)));
  const powers = Array.from(
    { length: Math.floor(hi) + 1 - Math.ceil(lo) },
    (_, i) => i + Math.ceil(lo),
  );
  let ticks = powers.filter((_, i) => i % gridStride === 0).map((i) => 10 ** i);
  if (ticks.length < 2) ticks = [10 ** lo, 10 ** ((lo + hi) / 2), 10 ** hi];
  const pointer = (ev: PointerEvent<SVGSVGElement>) => {
    const { left: x, width } = ev.currentTarget.getBoundingClientRect();
    if (width <= 0) return;
    const n = ((w * (ev.clientX - x)) / width - left) / (right - left);
    const frequency = 10 ** (lo + Math.max(0, Math.min(1, n)) * (hi - lo));
    const i = nearest(q.f, frequency);
    if (i !== ctx.index) ctx.seek(q.f[i]);
  };
  const jump = (f: number) => {
    if (visible(f)) ctx.seek(f);
  };
  const focused = landmarks(a)
    .filter((v) => v.keys.includes(ctx.focus) && visible(v.frequency))
    .filter(
      (m, i, ms) =>
        !i ||
        ms
          .slice(0, i)
          .every((v) => Math.abs(X(v.frequency) - X(m.frequency)) > 19),
    );
  const links = [
    ...q.gainCrossovers.map((f, i) => ({
      f,
      name: "GX" + (q.gainCrossovers.length > 1 ? i + 1 : ""),
      read: "PM " + margin(q.phaseMargins[i]),
      metric: "PM",
      value: q.phaseMargins[i],
      color: gold,
    })),
    ...q.phaseCrossovers.map((f, i) => ({
      f,
      name: "PX" + (q.phaseCrossovers.length > 1 ? i + 1 : ""),
      read: "GM " + margin(q.gainMargins[i], " dB"),
      metric: "GM",
      value: q.gainMargins[i],
      color: mint,
    })),
  ];
  return (
    <>
      <div className="st-legend stability-legend">
        <div>
          {traces.map(({ label, key, color, mask }) => {
            const on = !mask || !!(currentOverlay & mask);
            return (
              <button
                key={key}
                type="button"
                className={on ? "" : "stability-muted"}
                data-response={key}
                title={
                  mask
                    ? (on ? "隐藏" : "叠加") + label + " 曲线"
                    : "环路增益 T = βA · 定位反馈系数"
                }
                aria-pressed={on}
                style={{ color }}
                onClick={() =>
                  mask
                    ? ctx.set({ stOverlay: currentOverlay ^ mask })
                    : ctx.select("beta")
                }
              >
                <i />
                {label}{" "}
                {!on ? (
                  <b>＋</b>
                ) : key === "cl" && Number.isNaN(q.cl.mag[idx]) ? (
                  <b>虚轴极点 · 无界</b>
                ) : key === "loop" && !p.beta ? (
                  <b>环路断开</b>
                ) : (
                  <b>
                    {num(q[key].mag[idx], 1)} dB · {num(q[key].angle[idx], 1)}°
                  </b>
                )}
              </button>
            );
          })}
          {base && (
            <span>
              <i className="dashed" />
              {name}
            </span>
          )}
        </div>
        <output data-cursor="frequency">{hz(q.f[idx])}</output>
      </div>
      <div className="st-plot-box stability-bode" ref={ref}>
        <svg
          viewBox={`0 0 ${w} ${h}`}
          role="slider"
          aria-label="环路分析频率，点击或拖动探针，方向键微调"
          tabIndex={0}
          aria-valuetext={hz(q.f[idx])}
          aria-valuemin={q.f[0]}
          aria-valuemax={q.f.at(-1)}
          aria-valuenow={q.f[idx]}
          onPointerDown={(ev) => {
            if (ev.button !== 0) return;
            ev.currentTarget.setPointerCapture(ev.pointerId);
            pointer(ev);
          }}
          onPointerMove={(ev) => {
            if (ev.currentTarget.hasPointerCapture(ev.pointerId)) pointer(ev);
          }}
          onKeyDown={(ev) => {
            if (
              ![
                "ArrowLeft",
                "ArrowRight",
                "ArrowUp",
                "ArrowDown",
                "Home",
                "End",
              ].includes(ev.key)
            )
              return;
            ev.preventDefault();
            const dir =
              ev.key === "ArrowLeft" || ev.key === "ArrowDown" ? -1 : 1;
            const i =
              ev.key === "Home"
                ? 0
                : ev.key === "End"
                  ? q.f.length - 1
                  : idx + dir * (ev.shiftKey ? 10 : 1);
            ctx.seek(q.f[Math.max(0, Math.min(i, q.f.length - 1))]);
          }}
        >
          <defs>
            {panels.map(({ key, y0 }) => (
              <clipPath id={clip + key} key={key}>
                <rect
                  x={left - 1}
                  y={y0 - 2}
                  width={right - left + 2}
                  height={row + 4}
                />
              </clipPath>
            ))}
          </defs>
          {ticks.map((f) => (
            <g key={f}>
              <path d={`M${X(f)} ${top}V${foot}`} stroke="#1b2939" />
              <text
                x={X(f)}
                y={h - 5}
                textAnchor={
                  X(f) >= right - 8
                    ? "end"
                    : X(f) < left + 14
                      ? "start"
                      : "middle"
                }
              >
                {tickLabel(f)}
              </text>
            </g>
          ))}
          <text x={5} y={h - 5}>
            f / Hz
          </text>
          {panels.map(({ name, key, bounds, Y, y0, reference }) => (
            <g key={key}>
              <text x={5} y={y0 + row / 2} dominantBaseline="central">
                {name}
              </text>
              {axisLabels(bounds.lo, bounds.hi, row, reference).map((v) => (
                <g key={v}>
                  <path
                    d={`M${left} ${Y(v)}H${right}`}
                    stroke={v === reference ? "#657789" : "#223247"}
                    strokeDasharray={v === reference ? "5 3" : undefined}
                  />
                  <text
                    x={left - 6}
                    textAnchor="end"
                    y={Y(v)}
                    dominantBaseline="central"
                    style={{ fill: v === reference ? "#c1cedc" : undefined }}
                  >
                    {v}
                  </text>
                </g>
              ))}
              <g clipPath={"url(#" + clip + key + ")"}>
                {active.map(({ key: t, color }) => (
                  <g key={t}>
                    {base && (
                      <path
                        d={curvePath(oldFreq, base.q[t][key], X, Y)}
                        fill="none"
                        stroke={color}
                        strokeWidth={1.35}
                        opacity={0.49}
                        strokeDasharray="5 4"
                      />
                    )}
                    <path
                      data-bode-line={t + "-" + key}
                      d={curvePath(q.f, q[t][key], X, Y)}
                      strokeDasharray={t === "open" ? "6 4" : undefined}
                      fill="none"
                      stroke={color}
                      strokeWidth={t === "loop" ? 1.95 : 1.4}
                      strokeLinejoin="round"
                    />
                  </g>
                ))}
              </g>
            </g>
          ))}
          {links.map(({ name, f, color, metric, value, read }) => {
            const x = X(f),
              phase = metric === "PM";
            const y = phase ? M(0) : P(-180);
            const a0 = phase ? P(-180) : M(0),
              a1 = phase ? P(value - 180) : M(-value);
            return (
              <g key={name}>
                <title>
                  {name} {hz(f)} · {read}
                </title>
                <path
                  d={`M${x} ${top}V${foot}`}
                  stroke={color}
                  strokeDasharray="3 5"
                  opacity={0.55}
                />
                <path
                  d={`M${x - 4} ${a0}h8M${x} ${a0}V${a1}m-4 0h8`}
                  stroke={color}
                  strokeWidth={1.65}
                />
                <circle
                  cx={x}
                  cy={y}
                  r={3.5}
                  fill="#0a121d"
                  stroke={color}
                  strokeWidth={1.8}
                />
              </g>
            );
          })}
          {focused.map((m) => {
            const i = nearest(q.f, m.frequency),
              x = X(m.frequency);
            const y = M(q.loop.mag[i]),
              color = markerColor(m.kind, m.z);
            if (!Number.isFinite(y)) return null;
            return (
              <g key={m.name}>
                <path
                  d={`M${x} ${top}V${foot}`}
                  stroke={color}
                  strokeDasharray="4 2"
                />
                <circle
                  cx={x}
                  cy={y}
                  r={6}
                  fill="#0c1726"
                  stroke={color}
                  strokeWidth={2}
                />
                <text
                  x={Math.max(left + 13, Math.min(right - 10, x))}
                  y={Math.max(top + 5, y - 9)}
                  textAnchor="middle"
                  style={{ fill: color }}
                >
                  {m.name}
                </text>
              </g>
            );
          })}
          <path
            d={`M${X(q.f[idx])} ${top}V${foot}`}
            stroke="#d9e5f2"
            strokeDasharray="2 3"
            opacity={0.8}
          />
          {active.map(({ key, color }) =>
            panels.map(
              ({ key: k, Y }) =>
                Number.isFinite(q[key][k][idx]) && (
                  <circle
                    key={key + k}
                    cx={X(q.f[idx])}
                    cy={Y(q[key][k][idx])}
                    r={3.4}
                    fill={color}
                    stroke="#0c1321"
                    strokeWidth={1.1}
                  />
                ),
            ),
          )}
        </svg>
      </div>
      <div className="stability-landmarks">
        {links.map(({ name, f, read, color, metric }) => (
          <button
            type="button"
            key={name}
            style={{ color }}
            onClick={() => jump(f)}
            data-landmark={name}
            title={
              (metric === "PM"
                ? "定位增益交越点，读取相位裕度"
                : "定位相位交越点，读取增益裕度") +
              " · " +
              hz(f)
            }
          >
            <span className="stability-cross">
              {metric === "PM" ? "增益交越 " : "相位交越 "}
            </span>
            {name} {normHz(f)} · {read}
          </button>
        ))}
        {!q.gainCrossovers.length && <span>GX 范围内未找到</span>}
        {!q.phaseCrossovers.length && <span>PX 范围内未找到</span>}
        {(
          [
            ["fᵤ", q.unity, "开环单位增益"],
            ["BW", q.bw, "闭环 −3 dB"],
          ] as const
        ).map(([key, f, label]) => (
          <button
            type="button"
            key={key}
            disabled={!visible(f)}
            data-landmark={key}
            title={label + " · " + hz(f)}
            onClick={() => jump(f)}
          >
            {key}{" "}
            {key === "BW" && !q.stable
              ? "不适用"
              : Number.isFinite(f)
                ? normHz(f)
                : "范围内未找到"}
          </button>
        ))}
      </div>
    </>
  );
}

export function bodeGraph(a: Analysis): LinkedGraph {
  const { q } = a;
  return {
    title: BODE,
    x: q.f,
    unit: "dB",
    xUnit: "Hz",
    log: true,
    cursor: probeFrequency(a),
    lines: [
      { label: "T", y: q.loop.mag, color: blue },
      { label: "∠T", y: q.loop.angle, color: gold },
    ],
    analysis: a,
    kind: "bode",
    render: (ctx: Ctx, base?: Graph, name?: string) => (
      <Bode a={a} ctx={ctx} base={baseAnalysis(base)} name={name} />
    ),
  };
}
