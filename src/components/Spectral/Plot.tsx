import {
  useMemo,
  useState,
  useLayoutEffect,
  useRef,
  type PointerEvent,
} from "react";
import { TraceLegend } from "../Experiment/TraceLegend";
import {
  extent,
  verticalGrid,
  traceGroups,
  linearTicks,
} from "../Experiment/curves";
import { eng as E, TAU } from "../../spectral/math";
import { type Plot, type Root, type Trace } from "../../spectral/catalog";
import {
  nearest,
  dragFrequency,
  onCurve,
  scopeScale,
} from "../../spectral/interaction";
export const colors = [
  "#67d4d0",
  "#e4ab75",
  "#83b5ff",
  "#b5a4e9",
  "#d78d9a",
  "#9fcd88",
  "#93a6b7",
  "#d7d685",
];
const color = (i: number) => colors[i % colors.length];
export function Scope({
  plot: q,
  emptyHint,
  probe,
  set,
  focus: requested,
  baseline,
  baselineLabel = "快照 A",
  toggleBefore,
  hiddenBefore,
  corner,
  slope,
  locked,
  lock,
  emphasize,
}: {
  plot: Plot;
  emptyHint?: string;
  probe: number;
  set: (x: number) => void;
  focus: number;
  baseline?: Plot;
  baselineLabel?: string;
  toggleBefore?: () => void;
  hiddenBefore?: boolean;
  corner?: number;
  slope?: number;
  locked: boolean;
  lock: (v: boolean) => void;
  emphasize: (i: number) => void;
}) {
  const groups = useMemo(() => traceGroups(q.lines, q.bottom), [q]);
  const focus =
    requested >= 0 &&
    groups.labels.length > 1 &&
    requested < groups.labels.length
      ? requested
      : -1;
  const ref = useRef<HTMLDivElement>(null);
  const [[W, H], size] = useState([700, 265]);
  useLayoutEffect(() => {
    const ob = new ResizeObserver(([e]) => {
      const { width: w, height: h } = e.contentRect;
      if (w * h) size([Math.max(160, w), Math.max(54, h)]);
    });
    ob.observe(ref.current!);
    return () => ob.disconnect();
  }, []);
  const L = W < 440 ? 53 : 66,
    R = W - 14,
    x = q.x,
    log = q.log,
    fn = log ? Math.log10 : (v: number) => v,
    lo = fn(x[0]),
    hi = fn(x.at(-1)!),
    px = (z: number) => L + ((fn(z) - lo) / (hi - lo)) * (R - L);
  const k = nearest(x, probe);
  const base =
    focus < 0 &&
    baseline?.title === q.title &&
    baseline.unit === q.unit &&
    baseline.xunit === q.xunit &&
    baseline.bottomUnit === q.bottomUnit
      ? baseline
      : null;
  const showCorner =
    corner !== undefined &&
    corner >= x[0] &&
    corner <= x.at(-1)! &&
    Number.isFinite(corner);
  const ticks = log
    ? Array.from(
        { length: Math.max(0, Math.floor(hi) - Math.ceil(lo) + 1) },
        (_, j) => 10 ** (Math.ceil(lo) + j),
      ).filter((_, i, a) => !(i % Math.ceil((a.length * 58) / (R - L))))
    : linearTicks(lo, hi, R - L);
  const render = useMemo(() => {
    function panel(
      visible: { t: Trace; i: number }[],
      y: number,
      h: number,
      u: string,
      bottom = false,
    ) {
      const samples = visible.map(({ t }) => t.y);
      const old = base && (bottom ? base.bottom : base.lines)?.[0];
      if (old && base)
        samples.push(
          old.y.filter((_, i) => base.x[i] >= x[0] && base.x[i] <= x.at(-1)!),
        );
      const range = extent(
        samples,
        visible.some(({ t }) => t.bar),
      );
      if (!range)
        return () => (
          <text x={W / 2} y={y + h / 2} textAnchor="middle">
            {emptyHint ??
              (visible.length === 1 &&
              visible[0].t.y.every((v) => v === Infinity)
                ? visible[0].t.name + " = ∞"
                : visible.length === 1 &&
                    visible[0].t.y.every((v) => v === -Infinity)
                  ? "零幅值 · −∞ " + u
                  : "无有限读数 · 检查抵消或截止条件")}
          </text>
        );
      const { lo: a, hi: b } = range;
      const pad = (b - a) * 0.09,
        min = a - pad,
        max = b + pad,
        py = (v: number) => y + (h * (max - v)) / (max - min);
      const axis = scopeScale(a, b, u);
      const grid = verticalGrid(a, b, h * 0.86, axis.divisor);
      function draw(t: Trace, i: number, old = false) {
        let d = "",
          pen = false;
        const xx = old ? base!.x : x;
        t.y.forEach((v, j) => {
          let X = px(xx[j]),
            Y = py(v);
          if (!Number.isFinite(X + Y) || X < L - 0.1 || X > R + 0.1) {
            pen = false;
            return;
          }
          d +=
            (t.bar ? "M" + X + "," + py(0) + "L" : pen ? "L" : "M") +
            X.toFixed(2) +
            "," +
            Y.toFixed(2);
          pen = true;
        });
        const clr = old ? "#acb5c1" : color(i);
        return (v: number) => {
          const value = old ? 0 : onCurve(q, t.y, v);
          return (
            <g
              key={i}
              data-curve-line={old ? undefined : groups.labels[i]}
              data-reference={old ? baselineLabel : undefined}
            >
              {t.area && !old && d && (
                <path
                  d={d + "L" + R + "," + (y + h) + "H" + L + "Z"}
                  fill={clr}
                  opacity=".075"
                />
              )}
              <path
                d={d}
                stroke={clr}
                strokeDasharray={old ? "4 4" : undefined}
                fill="none"
                strokeWidth={
                  t.bar ? 5 : focus === i && !old ? 2.5 : i === 0 ? 2 : 1.55
                }
              />
              {!old && Number.isFinite(value) && (
                <circle
                  cx={px(v)}
                  cy={py(value)}
                  r="3.3"
                  stroke="#10151d"
                  fill={clr}
                />
              )}
            </g>
          );
        };
      }
      const paths = visible.map(({ t, i }) => draw(t, i)),
        saved = old && draw(old, -1, true);
      const oldInRange = (v: number) =>
        base && v >= base.x[0] && v <= base.x.at(-1)!;
      return (v: number) => {
        const previous =
          base && old && oldInRange(v) ? onCurve(base, old.y, v) : undefined;
        const limit = Math.max(
          1,
          Math.floor((R - L - (previous !== undefined ? 112 : 0)) / 105),
        );
        return (
          <g
            data-y-min={a}
            data-y-max={b}
            data-panel={bottom ? "bottom" : "top"}
          >
            {ticks.map((t) => (
              <path
                key={t}
                d={"M" + px(t) + " " + y + "v" + h}
                stroke="#1c2b39"
              />
            ))}
            {grid.map(({ value: v, text }, i) => {
              const Y = py(v);
              return (
                <g key={i}>
                  <path d={"M" + L + " " + Y + "H" + R} stroke="#223141" />
                  <text
                    x={L - 7}
                    y={Y + 4}
                    textAnchor="end"
                    textLength={text.length * 6.7 > L - 10 ? L - 10 : undefined}
                    lengthAdjust="spacingAndGlyphs"
                  >
                    {text}
                  </text>
                </g>
              );
            })}
            {showCorner && (
              <g className="sp-corner">
                <path
                  d={"M" + px(corner!) + " " + y + "v" + h}
                  stroke="#d3a368"
                  opacity=".8"
                  strokeDasharray="2 3"
                />
                {!bottom && h > 70 && (
                  <text
                    x={px(corner!) + (px(corner!) > R - 95 ? -6 : 6)}
                    y={y + h - 7}
                    textAnchor={px(corner!) > R - 95 ? "end" : "start"}
                    style={{
                      fill: "#e4b17d",
                      paintOrder: "stroke",
                      stroke: "#080d13",
                      strokeWidth: 3,
                    }}
                  >
                    {E(corner!, "Hz", 3)}
                  </text>
                )}
              </g>
            )}
            {saved?.(v)}
            {paths.map((fn) => fn(v))}
            <path
              d={"M" + px(v) + " " + y + "v" + h}
              stroke="#a9bac7"
              strokeDasharray="3 4"
            />
            <text x={L - 7} y={y - 8} textAnchor="end" fill="#acc1d5">
              {axis.title}
            </text>
            <text x={L + 6} y={y - 8}>
              {visible.slice(0, limit).map(({ t, i }, j) => (
                <tspan key={i} fill={color(i)} dx={j ? 16 : 0}>
                  {E(onCurve(q, t.y, v), u)}
                </tspan>
              ))}
              {previous !== undefined && (
                <tspan fill="#abbccc" dx={17}>
                  {baselineLabel === "快照 A" ? "A" : "原"}　{E(previous, u)}
                </tspan>
              )}
            </text>
          </g>
        );
      };
    }
    const select = (traces: Trace[], ids: number[]) =>
      traces
        .map((t, i) => ({ t, i: ids[i] }))
        .filter((row) => focus < 0 || row.i === focus);
    const top = select(q.lines, groups.primary);
    const bottom =
      q.bottom && groups.secondary ? select(q.bottom, groups.secondary) : [];
    const both = top.length > 0 && bottom.length > 0;
    const h = Math.max(1, both ? (H - 70) / 2 : H - 45);
    const upper = top.length ? panel(top, 20, h, q.unit) : null;
    const lower = bottom.length
      ? panel(bottom, both ? 46 + h : 20, h, q.bottomUnit ?? "°", true)
      : null;
    return (v: number) => (
      <>
        {upper?.(v)}
        {lower?.(v)}
      </>
    );
  }, [q, W, H, base, baselineLabel, corner, groups, focus, emptyHint]);
  function sample(e: PointerEvent<SVGSVGElement>) {
    const v =
      ((e.clientX - e.currentTarget.getBoundingClientRect().left - L) /
        (R - L)) *
        (hi - lo) +
      lo;
    return x[nearest(x, log ? 10 ** v : v)];
  }
  return (
    <div className="sp-scope">
      <div className="sp-legend">
        <TraceLegend
          items={groups.labels.map((name, i) => ({ name, color: color(i) }))}
          selected={focus}
          select={emphasize}
        >
          {focus >= 0 ? null : toggleBefore ? (
            base || hiddenBefore ? (
              <button
                className="sp-previous"
                onClick={toggleBefore}
                title="显示或隐藏修改前的主曲线和读数"
                aria-pressed={!hiddenBefore}
              >
                ┄ 修改前
              </button>
            ) : null
          ) : (
            base && <span>− − {baselineLabel}</span>
          )}
        </TraceLegend>
        {slope !== undefined && W > 460 && (
          <output className="sp-slope" title="当前探针位置的幅频曲线斜率">
            斜率 {slope > 0 ? "+" : ""}
            {Number(slope.toFixed(2))} dB/dec
          </output>
        )}
        <button
          className="sp-lock"
          aria-pressed={locked}
          title="点击曲线固定探针，方向键逐点移动，Esc 释放"
          onClick={() => lock(!locked)}
        >
          {locked ? "已固定" : "探针"}　{E(probe, q.xunit ?? "Hz", 5)}
        </button>
      </div>
      <div ref={ref}>
        <svg
          width={W}
          height={H}
          role="img"
          aria-label={q.title + " 曲线"}
          tabIndex={0}
          onPointerMove={(e) => {
            const v = sample(e);
            if ((!locked || e.buttons) && v !== probe) set(v);
          }}
          onPointerDown={(e) => {
            if (e.button !== 0) return;
            e.currentTarget.focus();
            set(sample(e));
            lock(true);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              lock(!locked);
            }
            if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
              e.preventDefault();
              lock(true);
              set(
                x[
                  Math.min(
                    x.length - 1,
                    Math.max(
                      0,
                      k +
                        (e.key === "ArrowLeft" ? -1 : 1) *
                          (e.shiftKey ? 10 : 1),
                    ),
                  )
                ],
              );
            }
          }}
        >
          <title>点击固定探针 · 左右键微调 · Esc 释放</title>
          {render(probe)}
          {ticks.map((t, i) => (
            <text
              key={i}
              x={px(t)}
              y={H - 7}
              textAnchor={px(t) > R - 25 ? "end" : "middle"}
            >
              {E(t, q.xunit ?? "Hz", 3)}
            </text>
          ))}
        </svg>
      </div>
    </div>
  );
}
export function Plane({
  roots,
  selected,
  choose,
  drag,
  probe,
}: {
  roots: Root[];
  selected: number;
  choose: (r: Root, i: number) => void;
  drag?: (f: number) => void;
  probe: number;
}) {
  const held = useRef<{ x: number; root: Root } | null>(null),
    X = (x: number) => Math.sign(x) * Math.log10(1 + Math.abs(x) / TAU) * 16;
  function move(e: PointerEvent<SVGSVGElement>) {
    if (!held.current || !drag) return;
    const p = e.currentTarget.createSVGPoint();
    p.x = e.clientX;
    p.y = e.clientY;
    const v = p.matrixTransform(e.currentTarget.getScreenCTM()!.inverse());
    drag(dragFrequency(held.current.root, v.x - held.current.x));
  }
  return (
    <svg
      className="sp-plane"
      viewBox="0 0 500 224"
      role="group"
      aria-label="s 平面"
      onPointerMove={move}
      onPointerUp={() => {
        held.current = null;
      }}
      onLostPointerCapture={() => {
        held.current = null;
      }}
    >
      <rect
        x="36"
        y="20"
        width="214"
        height="176"
        fill="#409a9f"
        opacity=".06"
      />
      <rect
        x="250"
        y="20"
        width="214"
        height="176"
        fill="#f99966"
        opacity=".045"
      />
      <path d="M36 108H465M250 18V196" stroke="#485b71" />
      <text x="42" y="15" fill="#62cfc4">
        LHP
      </text>
      <text x="435" y="15" fill="#dfab76">
        RHP
      </text>
      <text x="261" y="15">
        jω
      </text>
      <text x="470" y="112">
        σ
      </text>
      {[-12, -9, -6, -3, 3, 6, 9, 12].map((i) => (
        <g key={i}>
          <path
            d={"M" + (250 + i * 16) + " 24v170"}
            stroke="#31404c"
            strokeDasharray="2 5"
          />
          <text textAnchor="middle" x={250 + i * 16} y="212">
            {i < 0 ? "−" : ""}
            {E(10 ** Math.abs(i), "Hz", 2).replace("Hz", "")}
          </text>
        </g>
      ))}
      <path
        d={"M" + (250 - X(TAU * probe)) + " 26V191"}
        stroke="#7e95af"
        strokeDasharray="4 4"
      />
      {roots.map((z, i) => {
        const x = 250 + X(z.re),
          y = 108 - X(z.im) * 0.4,
          clr = z.pole ? "#86baff" : "#efb478",
          j = z.index ?? i;
        return (
          <g
            key={i}
            role="button"
            tabIndex={0}
            aria-label={(z.pole ? "极点" : "零点") + (i + 1)}
            transform={"translate(" + x + " " + y + ")"}
            onKeyDown={(e) => {
              if (e.key === "Enter") choose(z, i);
            }}
            onPointerDown={(e) => {
              choose(z, i);
              if (drag && z.re !== 0) {
                const svg = e.currentTarget.ownerSVGElement!,
                  p = svg.createSVGPoint();
                p.x = e.clientX;
                p.y = e.clientY;
                held.current = {
                  root: z,
                  x: p.matrixTransform(svg.getScreenCTM()!.inverse()).x,
                };
                svg.setPointerCapture(e.pointerId);
              }
            }}
          >
            <title>
              {E(z.re)} + j{E(z.im)} rad/s
            </title>
            <circle r="13" fill={clr} opacity={j === selected ? 0.18 : 0} />
            {z.pole ? (
              <path d="M-6-6L6 6M-6 6L6-6" stroke={clr} strokeWidth="2.6" />
            ) : (
              <circle r="8" fill="none" stroke={clr} strokeWidth="2" />
            )}
            <text x="0" textAnchor="middle" y={z.pole ? -18 : 24} fill={clr}>
              {(z.pole ? "P" : "Z") + (j + 1)}
            </text>
          </g>
        );
      })}
    </svg>
  );
}
