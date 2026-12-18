import { useId, useMemo, useState, type PointerEvent } from "react";
import { abs, type Complex } from "../../spectral/math";
import type { Analysis } from "../../analog/stability/analysis";
import { rootLocus, type RootFrame } from "../../analog/stability/locus";
import { landmarks } from "../../analog/stability/markers";
import {
  blue,
  mint,
  red,
  violet,
  type Ctx,
  type Graph,
} from "../../studio/types";
import {
  LOCUS,
  baseAnalysis,
  curvePath,
  formatRoot,
  halfPlane,
  markerColor,
  num,
  usePlotSize,
  type LinkedGraph,
} from "./shared";

type Props = { a: Analysis; ctx: Ctx; base?: Analysis; name?: string };
const axisUnit = (v: number) => {
  const scale = 10 ** (Math.floor(Math.log10(v) / 3) * 3);
  const tag =
    new Map([
      [1, ""],
      [1e3, "k"],
      [1e6, "M"],
      [1e9, "G"],
      [1e12, "T"],
    ]).get(scale) ?? scale.toExponential().replace("e+", "e") + " ";
  return { scale, tag: tag + "rad/s" };
};
const niceTicks = (
  scale: number,
  low: number,
  high: number,
  nticks: number,
) => {
  const raw = (high - low) / Math.max(nticks, 1);
  const d = 10 ** Math.floor(Math.log10(raw));
  const delta = ([1, 2, 5, 10].find((v) => v * d >= raw) ?? 10) * d;
  const ticks = [];
  for (let i = Math.ceil(low / delta); i <= Math.floor(high / delta); i++) {
    const x = i * delta;
    ticks.push({ x, label: num(x / scale, 4) });
  }
  return ticks;
};
function framePath(
  trace: RootFrame[],
  k: number,
  X: (x: number) => number,
  Y: (y: number) => number,
) {
  return curvePath(
    trace.map((v) => v.roots[k]?.re),
    trace.map((v) => v.roots[k]?.im),
    X,
    Y,
  );
}
function Locus({ a, ctx, base, name }: Props) {
  const { ref, w, h } = usePlotSize();
  const { q, p, independent } = a;
  const [zoom, zoomTo] = useState(0);
  const [equal, equalize] = useState(false);
  const clip = useId();
  const raw = independent ? a.k : p.beta;
  const trace = useMemo(() => rootLocus(a.a, independent, raw), [a]);
  const older = useMemo(
    () =>
      base
        ? rootLocus(base.a, independent, independent ? base.k : base.p.beta)
        : [],
    [base, independent],
  );
  const left = 47,
    right = w - 15,
    top = 8,
    bottom = h - 23;
  const height = bottom - top,
    width = right - left;

  const roots = [...q.openPoles, ...q.zeros, ...q.poles];
  // Fit the *whole* trajectory, keeping the axes fixed as β or K changes.
  // A singular algebraic loop can send a branch to infinity. In that case
  // retain all selected roots, but don't let a remote sample hide the origin.
  const snapshot = Math.max(1, ...roots.map(abs));
  const frames = trace
    .map((frame) => frame.roots.filter((z) => abs(z) < snapshot * 1e3))
    .filter((v) => v.length > 0);
  const all = [...roots, ...frames.flat(), ...(base?.q.poles ?? [])];
  const maxImag = Math.max(0, ...all.map((z) => Math.abs(z.im)));
  const dominant = Math.max(1, ...frames.map((rs) => Math.min(...rs.map(abs))));
  const envelope = Math.max(maxImag, dominant);
  const concentrated = Math.max(...all.map(abs)) > 8 * envelope;
  const near = zoom === 0 ? concentrated : zoom === 1;
  const fraction = 0.68,
    aspect = width / height;
  const full =
    1.22 *
    Math.max(
      maxImag,
      1,
      -Math.min(...all.map((z) => z.re)) / (2 * fraction * aspect),
      Math.max(...all.map((z) => z.re)) / (2 * (1 - fraction) * aspect),
    );
  const halfY = near
    ? Math.max(1, Math.min(envelope * 1.3, full * 0.52))
    : full;
  const fullX =
    1.22 *
    Math.max(
      1,
      -Math.min(...all.map((z) => z.re)) / fraction,
      Math.max(...all.map((z) => z.re)) / (1 - fraction),
    );
  const rangeX = equal
    ? 2 * halfY * aspect
    : Math.min(
        2 * halfY * aspect,
        near ? 3.1 * halfY : Math.max(2 * halfY, fullX),
      );
  const xmin = -rangeX * fraction;
  const xmax = rangeX * (1 - fraction);
  const X = (x: number) => left + (width * (x - xmin)) / (xmax - xmin);
  const Y = (v: number) => top + (height * (halfY - v)) / (2 * halfY);
  const point = (z: Complex) => [X(z.re), Y(z.im)];
  const visible = (z: Complex) =>
    z.re >= xmin && z.re <= xmax && Math.abs(z.im) <= halfY;
  const hidden = roots.filter((z) => !visible(z)).length;
  const unit = axisUnit(Math.max(halfY, Math.abs(xmin), xmax));
  const xt = niceTicks(unit.scale, xmin, xmax, width / 58);
  const yt = niceTicks(unit.scale, -halfY, halfY, height / 20);
  const old = base?.q.poles ?? [];
  const selected = landmarks(a);
  function select(ev: PointerEvent<SVGSVGElement>) {
    const rect = ev.currentTarget.getBoundingClientRect();
    const x = ((ev.clientX - rect.left) * w) / rect.width;
    const y = ((ev.clientY - rect.top) * h) / rect.height;
    let best = Infinity,
      value = raw;
    for (const r of trace) {
      if (independent && (!p.beta || r.x / p.beta < 0.1 || r.x / p.beta > 200))
        continue;
      for (const z of r.roots) {
        if (!visible(z)) continue;
        const distance = Math.hypot(x - X(z.re), y - Y(z.im));
        if (distance < best) {
          best = distance;
          value = r.x;
        }
      }
    }
    if (value !== raw && best < 28) {
      if (independent && p.beta > 0) ctx.set({ stGain: value / p.beta });
      else if (!independent) ctx.set({ beta: value });
    }
  }
  const adjust = (dir: number) => {
    if (independent)
      ctx.set({ stGain: Math.max(0.1, Math.min(200, p.stGain + dir * 0.1)) });
    else ctx.set({ beta: Math.max(0, Math.min(1, p.beta + dir * 0.01)) });
  };
  return (
    <>
      <div className="st-legend stability-legend">
        <div>
          <span style={{ color: blue }}>× 开环极点</span>
          <span style={{ color: violet }}>○ 零点</span>
          <span
            style={{
              color: !q.stable
                ? halfPlane(
                    q.poles.reduce((best, z) => (z.re > best.re ? z : best)),
                  )
                : mint,
            }}
          >
            ● 闭环根
          </span>
          {base && (
            <span>
              <i className="dashed" />
              {name}
            </span>
          )}
          <span>{unit.tag}</span>
        </div>
        <output>
          {independent ? "K" : "β"} = {num(raw, 4)}
        </output>
      </div>
      <div className="st-plot-box stability-locus" ref={ref}>
        <svg
          viewBox={`0 0 ${w} ${h}`}
          role="slider"
          tabIndex={0}
          aria-label={
            independent ? "沿根轨迹拖动前向增益 A₀" : "沿根轨迹拖动反馈系数 β"
          }
          aria-valuemin={independent ? 0.1 : 0}
          aria-valuemax={independent ? 200 : 1}
          aria-valuenow={independent ? p.stGain : p.beta}
          onPointerDown={(ev) => {
            if (ev.button !== 0) return;
            ev.currentTarget.setPointerCapture(ev.pointerId);
            select(ev);
          }}
          onPointerMove={(ev) =>
            ev.currentTarget.hasPointerCapture(ev.pointerId) && select(ev)
          }
          onKeyDown={(ev) => {
            if (
              !["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(
                ev.key,
              )
            )
              return;
            ev.preventDefault();
            adjust(["ArrowLeft", "ArrowDown"].includes(ev.key) ? -1 : 1);
          }}
        >
          <defs>
            <clipPath id={clip}>
              <rect
                x={left - 2}
                y={top - 2}
                width={width + 4}
                height={height + 4}
              />
            </clipPath>
          </defs>
          <rect
            x={left}
            y={top}
            width={X(0) - left}
            height={height}
            fill={mint}
            opacity=".047"
          />
          <rect
            x={X(0)}
            y={top}
            width={right - X(0)}
            height={height}
            fill={red}
            opacity=".064"
          />
          <text x={left + 5} y={top + 13} style={{ fill: mint }}>
            衰减
          </text>
          <text
            x={right - 7}
            y={top + 13}
            textAnchor="end"
            style={{ fill: red }}
          >
            增长
          </text>
          {xt.map(({ x, label }) => (
            <g key={x}>
              <path
                d={`M${X(x)} ${top}V${bottom}`}
                stroke={x ? "#213044" : "#8198b1"}
                strokeWidth={x ? 1 : 1.2}
              />
              <text x={X(x)} y={h - 7} textAnchor="middle">
                {label}
              </text>
            </g>
          ))}
          {yt.map(({ x, label }) => (
            <g key={x}>
              <path
                d={`M${left} ${Y(x)}H${right}`}
                stroke={x ? "#213044" : "#8198b1"}
              />
              <text
                x={left - 4}
                y={Y(x)}
                textAnchor="end"
                dominantBaseline="central"
              >
                {label}
              </text>
            </g>
          ))}
          <text x={right - 5} y={Y(0) - 6}>
            σ
          </text>
          <text x={X(0) + 6} y={top + 10}>
            jω
          </text>
          <g clipPath={"url(#" + clip + ")"}>
            {base?.q.openPoles.map((_, i) => (
              <path
                key={"old" + i}
                d={framePath(older, i, X, Y)}
                stroke="#8da9c4"
                strokeDasharray="5 4"
                fill="none"
                strokeWidth={1.25}
                opacity=".56"
              />
            ))}
            {q.openPoles.map((_, i) => (
              <path
                key={i}
                d={framePath(trace, i, X, Y)}
                stroke="#659fcd"
                fill="none"
                strokeWidth={1.7}
                opacity={0.88}
              />
            ))}
            {old.map((z, i) => (
              <circle
                key={i}
                cx={X(z.re)}
                cy={Y(z.im)}
                r={7}
                fill="none"
                stroke={halfPlane(z)}
                strokeDasharray="3 2"
                opacity={0.62}
                strokeWidth={1.6}
              />
            ))}
            {selected.map((m) => {
              const [x, y] = point(m.z);
              const color = markerColor(m.kind, m.z),
                lit = m.keys.includes(ctx.focus);
              return (
                <g
                  key={m.name}
                  data-root-marker={m.name}
                  role="button"
                  tabIndex={visible(m.z) ? 0 : -1}
                  aria-label={m.name + " " + formatRoot(m.z) + " rad/s"}
                  onPointerDown={(ev) => ev.stopPropagation()}
                  onClick={() => ctx.select(m.id)}
                  onKeyDown={(ev) => {
                    if (ev.key === "Enter" || ev.key === " ") {
                      ev.preventDefault();
                      ctx.select(m.id);
                    }
                  }}
                >
                  <title>
                    {m.name} = {formatRoot(m.z)} rad/s
                  </title>
                  <circle
                    cx={x}
                    cy={y}
                    r={9}
                    fill={lit ? color : "transparent"}
                    opacity=".28"
                  />
                  {m.kind === "zero" ? (
                    <circle
                      cx={x}
                      cy={y}
                      r={5.6}
                      stroke={color}
                      strokeWidth={2.1}
                      fill="none"
                    />
                  ) : (
                    <path
                      d={`M${x - 5} ${y - 5}l10 10m0 -10l-10 10`}
                      stroke={color}
                      strokeWidth={2.2}
                    />
                  )}
                </g>
              );
            })}
            {q.poles.map((z, i) => (
              <circle
                key={i}
                data-closed-root={i}
                cx={X(z.re)}
                cy={Y(z.im)}
                r={4.8}
                fill={halfPlane(z)}
                stroke="#0a1420"
                strokeWidth={1.3}
              >
                <title>闭环根 {formatRoot(z)} rad/s</title>
              </circle>
            ))}
          </g>
        </svg>
      </div>
      <div className="stability-landmarks">
        <button
          type="button"
          className="stability-strong"
          data-locus-fit=""
          onClick={() => zoomTo(near ? 2 : 1)}
        >
          {near ? "显示全部" : "放大主根"}
          {hidden ? " · 图外 " + hidden + " 根" : ""}
        </button>
        <button
          type="button"
          onClick={() => equalize(!equal)}
          aria-pressed={equal}
          title={equal ? "两轴每格等长" : "分别按横纵轴刻度阅读"}
        >
          {equal ? "适应宽度" : "等比例"}
        </button>
        <span>沿线拖动 {independent ? "A₀" : "β"}</span>
        {q.poles.map((z, i) => (
          <span key={i} style={{ color: halfPlane(z) }}>
            {formatRoot(z)}
          </span>
        ))}
        <span>rad/s</span>
      </div>
    </>
  );
}
export function locusGraph(a: Analysis): LinkedGraph {
  return {
    title: LOCUS,
    x: [0, 1],
    unit: "rad/s",
    lines: [],
    analysis: a,
    kind: "plane",
    render: (ctx: Ctx, g?: Graph, name?: string) => (
      <Locus ctx={ctx} a={a} base={baseAnalysis(g)} name={name} />
    ),
  };
}
