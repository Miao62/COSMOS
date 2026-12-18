import { buildGraph, labelWidth } from "../../studio/chart";
import { pickByKey, probeValue } from "../../studio/state";
import {
  useState,
  useRef,
  useId,
  useLayoutEffect,
  useMemo,
  type PointerEvent,
} from "react";
import { nearest } from "../../spectral/interaction";
import { clamp } from "../../device/physics";
import {
  type Graph,
  type Trace,
  type Marker,
  type Params,
  blue,
  gold,
  mint,
  red,
  violet,
  dim,
} from "../../studio/types";
import { display } from "../../studio/state";
import { Icon } from "../Icon";

const palette = [blue, gold, mint, violet, red, "#68c8ed", "#c6d38a"];
const color = (v: Trace, i: number) => v.color ?? palette[i % palette.length];
const finite = Number.isFinite;
type Props = {
  graph: Graph;
  base?: Graph;
  baseName?: string;
  parameter?: string;
  index: number;
  focus: string;
  seek: (x: number) => void;
  select: (key: string) => void;
  hover: (k: string) => void;
  set: (p: Params) => void;
};
export function Plot({
  graph: g,
  base,
  baseName,
  parameter,
  index,
  focus,
  seek,
  select,
  hover,
  set,
}: Props) {
  const ref = useRef<HTMLDivElement>(null),
    drag = useRef<Marker | null>(null);
  const id = useId();
  const [soloLabel, solo] = useState<string | undefined>();
  const instruction = parameter
    ? "拖动曲线上的探针调整" + parameter + "，方向键微调"
    : g.plane && g.pick
      ? "拖动设置两个节点的初值，方向键微调"
      : g.pick || g.key
        ? "拖动探针调整工作点，方向键微调"
        : "拖动探针读数，左右键逐点查看";
  const isolated = g.lines.findIndex((l) => l.label === soloLabel);
  const [[w, h], resize] = useState([640, 160]);
  useLayoutEffect(() => {
    const root = ref.current!;
    const observer = new ResizeObserver(([e]) =>
      resize([
        Math.max(180, e.contentRect.width),
        Math.max(64, e.contentRect.height),
      ]),
    );
    observer.observe(root);
    return () => observer.disconnect();
  }, []);
  const {
    X,
    Y,
    left,
    right,
    top,
    bottom,
    xt,
    yt,
    xLabels,
    xLabelAt,
    yLabels,
    lanes,
    series,
    markers,
    markerLabels,
    invX,
    invY,
  } = useMemo(
    () => buildGraph(g, base, w, h, isolated),
    [g, base, w, h, isolated],
  );
  const { x, unit, xUnit = "", origin = 0 } = g,
    curr = x[index];
  const cursorY = g.lines.map((l) => probeValue(g, l, index));
  const update = (e: PointerEvent<SVGSVGElement>, start = false) => {
    const b = e.currentTarget.getBoundingClientRect();
    const pos = ((e.clientX - b.left) * w) / b.width,
      py = ((e.clientY - b.top) * h) / b.height;
    const v = invX(pos),
      y = invY(py);
    if (start) {
      if (
        g.plane &&
        (pos < left - 5 || pos > right + 5 || py < top - 5 || py > bottom + 5)
      )
        return;
      e.currentTarget.setPointerCapture(e.pointerId);
      drag.current =
        markers.find(
          (m) =>
            m.key &&
            (m.x !== undefined
              ? Math.abs(pos - X(m.x)) <= 9
              : m.y !== undefined && Math.abs(py - Y(m.y)) <= 6),
        ) ?? null;
    }
    const mark = drag.current;
    if (mark?.key) {
      set({ [mark.key]: mark.x !== undefined ? v : y });
      if (mark.focus) select(mark.focus);
      return;
    }
    const ix = nearest(x, v);
    if (g.pick) {
      const change = g.pick(v, y, ix);
      if (change) set(change);
    }
    if (g.key) set({ [g.key]: v });
    seek(x[ix]);
  };
  const colorAt = (v: Trace, i: number) => color(v, i);
  const focused =
    isolated < 0 &&
    !!focus &&
    g.lines.some((l) => (l.focus || l.label) === focus);
  return (
    <>
      {g.legend !== false && (
        <div className="st-legend">
          <div>
            {g.lines.map((l, i) => (
              <button
                type="button"
                key={i}
                style={{ color: colorAt(l, i) }}
                aria-pressed={isolated === i}
                title={
                  isolated === i
                    ? "恢复全部曲线"
                    : lanes
                      ? "独显此路，再点恢复"
                      : "单看这条曲线并自动调整纵轴，再点恢复"
                }
                onPointerEnter={() => hover(l.focus ?? l.label)}
                onPointerLeave={() => hover("")}
                onClick={() => {
                  solo(isolated === i ? undefined : l.label);
                  select(isolated === i ? "" : (l.focus ?? l.label));
                }}
              >
                <i className={l.dash ? "dashed" : ""} />
                {l.label} <b>{display(cursorY[i] - (l.offset ?? 0), unit)}</b>
              </button>
            ))}
            {base && (
              <span>
                <i className="dashed" />
                {baseName}
              </span>
            )}
          </div>
          {isolated >= 0 && (
            <button
              type="button"
              className="st-show-all"
              onClick={() => {
                solo(undefined);
                select("");
                hover("");
              }}
              title="恢复全部曲线"
            >
              全部
            </button>
          )}
          <output title={instruction}>
            <Icon name="scope" size={13} />
            {(origin ? "Δ " : "") + display(curr - origin, xUnit, 5)}
          </output>
        </div>
      )}
      <div
        className="st-plot-box"
        ref={ref}
        data-plane={g.plane ? "equal" : undefined}
        data-single={isolated >= 0 ? soloLabel : undefined}
      >
        <svg
          viewBox={`0 0 ${w} ${h}`}
          tabIndex={0}
          aria-label={g.title + " 曲线探针"}
          role="slider"
          aria-description={instruction}
          aria-valuemin={x[0]}
          aria-valuemax={x.at(-1)}
          aria-valuenow={curr}
          aria-valuetext={display(curr - origin, xUnit)}
          preserveAspectRatio="none"
          onPointerDown={(e) => update(e, true)}
          onPointerMove={(e) => {
            if (e.currentTarget.hasPointerCapture(e.pointerId)) update(e);
          }}
          onLostPointerCapture={() => {
            drag.current = null;
          }}
          onKeyDown={(e) => {
            if (
              g.plane &&
              g.pick &&
              g.keyboardY != null &&
              ["ArrowDown", "ArrowUp"].includes(e.key)
            ) {
              e.preventDefault();
              const dy =
                (e.key === "ArrowUp" ? 1 : -1) *
                (e.shiftKey ? 10 : 1) *
                (x[1] - x[0]);
              const change = g.pick(
                curr,
                clamp(g.keyboardY + dy, invY(bottom), invY(top)),
                index,
              );
              if (change) set(change);
              return;
            }
            if (!["ArrowRight", "ArrowLeft", "Home", "End"].includes(e.key))
              return;
            e.preventDefault();
            const j =
              e.key === "Home"
                ? 0
                : e.key === "End"
                  ? x.length - 1
                  : clamp(
                      index +
                        (e.key === "ArrowRight" ? 1 : -1) *
                          (e.shiftKey ? 10 : 1),
                      0,
                      x.length - 1,
                    );
            const patch = pickByKey(g, j);
            if (patch) set(patch);
            seek(x[j]);
          }}
        >
          <title>{instruction}</title>
          <defs>
            <clipPath id={id}>
              <rect
                x={left}
                y={top - 1}
                width={right - left}
                height={bottom - top + 2}
              />
            </clipPath>
          </defs>
          <g clipPath={`url(#${id})`}>
            {g.bands?.map(
              ({ from, to, color = cGold }, i) =>
                finite(X(from) + X(to)) && (
                  <rect
                    key={i}
                    x={Math.min(X(from), X(to))}
                    width={Math.abs(X(to) - X(from))}
                    y={top}
                    height={bottom - top}
                    fill={color}
                    opacity=".12"
                  />
                ),
            )}
          </g>
          {g.plane && (
            <g className="st-plane-info">
              <rect
                x={left}
                y={top}
                width={right - left}
                height={bottom - top}
                stroke="#45617a"
                fill="none"
              />
              <path
                d={`M${left} ${bottom}L${right} ${top}`}
                stroke="#496581"
                strokeDasharray="3 4"
              />
              <text x={right + 12} y={bottom - 1} style={{ fill: mint }}>
                {g.plane.axes[0]}
              </text>
              <text
                x={left - 9}
                y={top + 6}
                textAnchor="end"
                style={{ fill: gold }}
              >
                {g.plane.axes[1]}
              </text>
              {left > 178 &&
                h > 115 &&
                g.lines.map((l, i) => {
                  const y = h / 2 + (i - (g.lines.length - 1) / 2) * 21;
                  const x = (left - 145) / 2;
                  return (
                    <g key={i}>
                      <path
                        d={`M${x} ${y}h16`}
                        stroke={color(l, i)}
                        strokeWidth={2}
                        strokeDasharray={l.dash ? "4 2" : undefined}
                      />
                      <text x={x + 23} y={y + 4} style={{ fill: color(l, i) }}>
                        {l.label}
                      </text>
                    </g>
                  );
                })}
              {w - right > 144 &&
                h > 100 &&
                g.plane.readings.map(([label, n, u], i) => (
                  <g
                    key={label}
                    transform={`translate(${(w + right - 90) / 2},${h / 2 + (i - (g.plane!.readings.length - 1) / 2) * 46 - 6})`}
                  >
                    <text>{label}</text>
                    <text y={19} style={{ fill: mint, fontSize: 14 }}>
                      {display(n, u)}
                    </text>
                  </g>
                ))}
            </g>
          )}
          {xt.map((v, i) => (
            <g key={i}>
              <path d={`M${X(v)} ${top}V${bottom}`} stroke="#1e2b38" />
              {xLabelAt[i] !== null && (
                <text x={xLabelAt[i]} y={bottom + 17} textAnchor="middle">
                  {xLabels[i]}
                </text>
              )}
            </g>
          ))}
          {lanes
            ? g.lines.map((l, i) => {
                const y = Y((l.offset ?? 0) + 0.5);
                return (
                  <g key={i}>
                    <text
                      x={left - 9}
                      y={y + 3}
                      textAnchor="end"
                      style={{
                        fill: color(l, i),
                        fontSize: Math.min(
                          11.5,
                          (11.5 * (left - 12)) /
                            Math.max(1, labelWidth(l.label)),
                        ),
                      }}
                    >
                      {l.label}
                    </text>
                    <path
                      d={`M${left} ${Y(l.offset ?? 0)}H${right}`}
                      stroke="#233343"
                    />
                  </g>
                );
              })
            : yt.map((v, i) => (
                <g key={i}>
                  <path
                    d={`M${left} ${Y(v)}H${right}`}
                    stroke={v === 0 ? "#354657" : "#1e2b38"}
                  />
                  <text
                    x={left - 9}
                    y={Y(v) + 3}
                    textAnchor="end"
                    visibility={
                      g.plane && Y(v) - top < 14 ? "hidden" : undefined
                    }
                  >
                    {yLabels[i]}
                  </text>
                </g>
              ))}
          <g clipPath={`url(#${id})`}>
            {series.map(({ d, line, i, ref, selected }, j) => (
              <path
                d={d}
                key={j}
                stroke={ref ? dim : color(line, i)}
                fill="none"
                opacity={
                  !selected || (lanes && isolated >= 0 && isolated !== i)
                    ? lanes
                      ? 0.12
                      : 0
                    : ref
                      ? 0.66
                      : focused && (line.focus ?? line.label) !== focus
                        ? 0.32
                        : 1
                }
                strokeWidth={
                  ref
                    ? 1.45
                    : focused && (line.focus ?? line.label) === focus
                      ? 2.6
                      : 1.85
                }
                strokeLinejoin="round"
                strokeDasharray={ref ? "5 5" : line.dash ? "6 4" : undefined}
              />
            ))}
            {series.map(
              ({ points, line, i, ref, selected }, j) =>
                points.length > 0 &&
                selected &&
                (!lanes || isolated < 0 || isolated === i) && (
                  <g
                    key={j}
                    fill={ref ? dim : color(line, i)}
                    opacity={ref ? 0.5 : 1}
                  >
                    {points.map(([x, y], k) => (
                      <circle key={k} cx={x} cy={y} r={2.65} />
                    ))}
                  </g>
                ),
            )}
            <path
              d={`M${X(curr)} ${top}V${bottom}`}
              stroke="#96adbf"
              strokeDasharray="3 4"
              opacity=".75"
            />
            {g.lines.map(
              (l, i) =>
                !l.hideCursor &&
                (g.legend !== false || !l.x) &&
                finite(cursorY[i]) &&
                (isolated < 0 || isolated === i) && (
                  <circle
                    key={i}
                    cx={X(curr)}
                    cy={Y(cursorY[i])}
                    r={3.8}
                    stroke="#0c121c"
                    strokeWidth={1.6}
                    fill={color(l, i)}
                  />
                ),
            )}
          </g>
          {markers.map(({ x, y, color = gold, label, key }, i) => {
            const xx = x !== undefined ? X(x) : 0,
              yy = y !== undefined ? Y(y) : 0;
            if (
              (x !== undefined &&
                (!finite(xx) || xx < left - 1 || xx > right + 1)) ||
              (y !== undefined &&
                (!finite(yy) || yy < top - 1 || yy > bottom + 1))
            )
              return null;
            const caption = markerLabels[i];
            return (
              <g
                key={i}
                style={{
                  cursor: key
                    ? x !== undefined
                      ? "ew-resize"
                      : "ns-resize"
                    : "inherit",
                }}
              >
                <title>
                  {label +
                    "  " +
                    (x !== undefined
                      ? display(x - origin, xUnit)
                      : display(y, unit))}
                </title>
                {x !== undefined ? (
                  <>
                    <path
                      d={`M${xx} ${top}V${bottom}`}
                      stroke={color}
                      opacity=".65"
                      strokeDasharray="4 4"
                      strokeWidth={key ? 2 : 1}
                    />
                    {key && (
                      <path d={`M${xx - 5} ${top}h10l-5 6z`} fill={color} />
                    )}
                  </>
                ) : (
                  y !== undefined && (
                    <>
                      <path
                        d={`M${left} ${yy}H${right}`}
                        stroke={color}
                        strokeDasharray="3 4"
                        opacity=".55"
                      />
                    </>
                  )
                )}
                {caption && (
                  <text
                    x={caption.x}
                    y={caption.y}
                    textAnchor="middle"
                    style={{ fill: color }}
                    stroke="#090f17"
                    strokeWidth={3}
                    paintOrder="stroke"
                    strokeLinejoin="round"
                  >
                    {label}
                  </text>
                )}
              </g>
            );
          })}
        </svg>
      </div>
      {g.caption && <div className="st-caption">{g.caption}</div>}
    </>
  );
}
const cGold = gold;
