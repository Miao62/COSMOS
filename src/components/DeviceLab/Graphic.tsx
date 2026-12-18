import { useEffect, useId, useRef } from "react";
import { channelProfile } from "../../device/profile";
import type { Variable } from "../../device/physics";
import { clamp } from "../../device/physics";
import { engineering } from "../../device/notation";
import type { Axis, Controls } from "./controls";
const blue = "#8dbbf0",
  edge = "#546c83",
  muted = "#93a8bc";
function Handle({
  c,
  k,
  x,
  y,
  axis,
  label,
}: {
  c: Controls;
  k: Variable;
  x: number;
  y: number;
  axis: Axis;
  label: string;
}) {
  const horizontal = axis === "x",
    slant = axis === "depth";
  return (
    <g
      {...c.bind(k, axis)}
      className={"dl-handle " + (horizontal ? "ew" : slant ? "diag" : "ns")}
      transform={`translate(${x} ${y})`}
      data-handle={k}
    >
      <title>{label} · 拖动调整，双击输入</title>
      <rect
        x="-14"
        y="-10"
        width="28"
        height="20"
        rx="5"
        fill="#142334"
        stroke={c.focus === k ? "#bbddfc" : "#4a6786"}
      />
      <g
        transform={slant ? "rotate(-33)" : horizontal ? "" : "rotate(-90)"}
        stroke="#aacaed"
        fill="none"
        strokeWidth="1.2"
      >
        <path d="M-8 0H8m-5-3 5 3-5 3m-6-6-5 3 5 3" />
      </g>
    </g>
  );
}
function drift(path: string, seconds: number, count: number, plus: boolean) {
  return Array.from({ length: count }, (_, i) => (
    <g key={i} className="dl-drift" opacity=".9">
      <circle r="2.6" fill={plus ? "#c4b4c5" : "#b4d8ff"} />
      <path
        d={plus ? "M-1.4 0h2.8M0 -1.4v2.8" : "M-1.45 0h2.9"}
        stroke="#243a52"
        strokeWidth=".7"
      />
      <animateMotion
        path={path}
        dur={seconds + "s"}
        repeatCount="indefinite"
        begin={(-seconds * i) / count + "s"}
      />
    </g>
  ));
}
function ChannelPulse({ path }: { path: string }) {
  const ref = useRef<SVGEllipseElement>(null);
  useEffect(() => {
    for (const animation of ref.current?.querySelectorAll<SVGAnimationElement>(
      "animate,animateMotion",
    ) ?? [])
      animation.beginElement();
  }, []);
  return (
    <ellipse ref={ref} rx="9" ry="2.4" fill="#d9ebff" opacity="0">
      <animate
        attributeName="opacity"
        values="0;.85;.65;0"
        dur=".95s"
        begin="indefinite"
      />
      <animateMotion path={path} dur=".95s" begin="indefinite" />
    </ellipse>
  );
}
export function Physical({ c, probe }: { c: Controls; probe: number | null }) {
  const id = useId().replace(/[^\w-]/g, ""),
    { p, o, focus } = c,
    n = p.polarity === "NMOS",
    on = o.overdrive > 0;
  const len = clamp(268 + 66 * Math.log2(p.length), 100, 335),
    dep = clamp(57 + 19 * Math.log2(p.width / 4), 13, 143),
    dy = -dep * 0.51;
  const mid = 405,
    s = mid - len / 2,
    d = mid + len / 2,
    x = s - 118,
    r = d + 118,
    y = 168,
    b = 285;
  const sx = s - 60 + dep * 0.52,
    dx = d + 56 + dep * 0.52,
    gx = mid + dep * 0.5;
  const {
    sourceDepth: thick,
    drainDepth: tail,
    shortening: dl,
  } = channelProfile(p, o, len);
  const end = d - dl,
    field =
      focus === "gate" ||
      focus === "threshold" ||
      focus === "overdrive" ||
      focus === "muEff",
    drain = focus === "drain" || focus === "lambda",
    body = focus === "body" || focus === "gamma";
  const current = Math.max(0, o.current),
    flow = clamp(Math.log1p(current * 2e5) / 5, 0, 1),
    velocity = 3.7 - 2.7 * flow;
  const frontChannel = `M${s} ${y} H${end} V${y + tail} Q${(s + end) * 0.5} ${y + (thick + tail) * 0.47} ${s} ${y + thick}Z`;
  const face = (
    a: number,
    z: number,
    h: number,
    fill: string,
    stroke: string,
  ) => (
    <path
      d={`M${a} ${z}h${h}l${dep} ${dy}h${-h}z`}
      fill={fill}
      stroke={stroke}
    />
  );
  function hot(key: Variable) {
    return {
      onPointerEnter: () => c.setFocus(key),
      onPointerLeave: () => c.setFocus(null),
      "data-part": key,
      "data-lit": focus === key || undefined,
    };
  }
  const well = (left: number, right: number, depth: number) =>
    `M${left} ${y}H${right}v${depth * 0.5}q0 ${depth * 0.5} -20 ${depth * 0.5}H${left + 20}q-20 0 -20 ${-depth * 0.5}Z`;
  const depPath = (left: number, right: number, depth: number) =>
    well(left, right, depth);
  const sourceDeep = 61 + p.body * 15,
    drainDeep = 64 + p.body * 15 + p.drain * 13;
  const pad = (at: number) => (
    <>
      <path
        d={`M${at - 24} ${y + dy * 0.48 - 7}l14 -8h44l-14 8z`}
        fill="#8394a6"
        stroke="#a1afbc"
      />
      <path
        d={`M${at - 24} ${y + dy * 0.48 - 7}h44v7h-44z`}
        fill="#546677"
        stroke="#788b9d"
      />
    </>
  );
  function wire(at: number, from: number, to: number, reverse: boolean) {
    const path = `M${at} ${from}V${to}`;
    return (
      <>
        <path d={path} fill="none" stroke="#6e849a" strokeWidth="1.3" />
        {current > 0 && (
          <path
            className={"dl-flow " + (reverse ? "back" : "")}
            d={path}
            fill="none"
            stroke={blue}
            strokeWidth={1 + flow * 1.6}
            strokeDasharray="4 14"
            style={{ animationDuration: velocity * 0.48 + "s" }}
          />
        )}
      </>
    );
  }
  return (
    <svg
      className="dl-physical"
      viewBox="0 0 852 370"
      aria-label={p.polarity + " 物理剖面"}
      data-region={o.region}
      data-current={o.id}
      data-shortening={dl}
      data-channel={thick}
      data-channel-drain={tail}
    >
      <defs>
        <pattern
          id={id + "bulk"}
          width="12"
          height="12"
          patternUnits="userSpaceOnUse"
        >
          <circle cx="3" cy="3" r=".8" fill="#718399" opacity=".33" />
        </pattern>
        <pattern
          id={id + "doping"}
          width="8"
          height="8"
          patternUnits="userSpaceOnUse"
        >
          <path
            d="M-2 2l4-4m-2 10 8-8m-2 10 4-4"
            stroke="#91b1c9"
            strokeWidth=".7"
            opacity=".34"
          />
        </pattern>
        <pattern
          id={id + "metal"}
          width="7"
          height="7"
          patternUnits="userSpaceOnUse"
        >
          <path d="M0 7 7 0" stroke="#b4c4d0" strokeWidth=".6" opacity=".38" />
        </pattern>
      </defs>
      <g strokeLinejoin="round" strokeWidth="1.2">
        <path d={`M${x} ${y}H${r}V${b}H${x}Z`} fill="#1d2b39" stroke={edge} />
        <path d={`M${x} ${y}H${r}V${b}H${x}Z`} fill={"url(#" + id + "bulk)"} />
        {face(x, y, r - x, "#2b3b4b", edge)}
        <path
          d={`M${r} ${y}l${dep} ${dy}V${b + dy}l${-dep} ${-dy}z`}
          fill="#15202c"
          stroke={edge}
        />
        <g
          {...hot("body")}
          fill={body ? "#385675" : "#26394c"}
          stroke={body ? blue : "#536d84"}
          strokeDasharray="3 4"
          strokeWidth=".95"
        >
          <path d={depPath(s - 109, s + 12, sourceDeep)} />
          <path
            {...hot("drain")}
            data-feature="depletion"
            fill={drain ? "#36536e" : undefined}
            stroke={drain ? blue : undefined}
            d={depPath(d - 12 - dl, d + 110, drainDeep)}
          />
        </g>
        {[
          { a: s - 97, z: s },
          { a: d, z: d + 96 },
        ].map(({ a, z }, i) => (
          <g key={i}>
            {face(a, y, z - a, n ? "#405e77" : "#5c5060", "#7990a3")}
            <path
              d={well(a, z, 43)}
              fill={n ? "#344e65" : "#514451"}
              stroke="#8499aa"
            />
            <path d={well(a, z, 43)} fill={"url(#" + id + "doping)"} />
            <text
              x={(a + z) / 2}
              y={y + 27}
              textAnchor="middle"
              className="dl-material"
            >
              {n ? "n⁺" : "p⁺"}
            </text>
          </g>
        ))}
        {on && (
          <g
            {...hot("overdrive")}
            data-feature="channel"
            data-lit={field || undefined}
          >
            <path
              d={frontChannel}
              fill={field ? "#a5d5ff" : "#749fc7"}
              stroke="#a0c9ec"
              strokeWidth=".7"
            />
            {o.region === "saturation" && (
              <path
                d={`M${end} ${y + 1}h${dl}l${-dl} 8z`}
                fill="#506d89"
                stroke="none"
              />
            )}
            {probe !== null && on && current > 0 && (
              <ChannelPulse
                key={probe}
                path={`M${s} ${y + thick * 0.45}L${d} ${y + tail * 0.45}`}
              />
            )}
            {current > 0 &&
              drift(
                `M${s + 1} ${y + thick * 0.45} Q${mid} ${y + thick * 0.34} ${d - 1} ${y + Math.max(1, tail * 0.45)}`,
                velocity,
                Math.ceil(2 + flow * 5),
                !n,
              )}
          </g>
        )}
        <g
          {...hot("gate")}
          data-feature="field"
          data-lit={field || undefined}
          stroke={field ? "#9bc4f2" : "#6986a1"}
          opacity={p.gate <= 0 ? 0 : field ? 0.95 : 0.4}
          strokeWidth="1"
        >
          {Array.from({ length: 7 }, (_, i) => {
            const xx = s + (len * (i + 1)) / 8,
              yy = y + thick + 7 + p.gate * 3;
            return (
              <path
                key={i}
                d={
                  n
                    ? `M${xx} ${y + thick + 2}V${yy}m-2 -3 2 3 2-3`
                    : `M${xx} ${yy}V${y + thick + 2}m-2 3 2-3 2 3`
                }
                fill="none"
              />
            );
          })}
        </g>
        <g {...hot("gate")} data-feature="gate-metal">
          {face(s - 6, y - 8, len + 12, "#8d836d", "#b4a58b")}
          <rect
            x={s - 6}
            y={y - 8}
            width={len + 12}
            height="7"
            fill="#ac9874"
            stroke="#c2ad86"
          />
          {face(s - 3, y - 25, len + 6, "#8193a3", "#b4c3ce")}
          {face(s - 3, y - 25, len + 6, "url(#" + id + "metal)", "none")}
          <path
            d={`M${s - 3} ${y - 25}h${len + 6}v16H${s - 3}z`}
            fill="#586e83"
            stroke="#a6b6c4"
          />
          <path
            d={`M${d + 3} ${y - 25}l${dep} ${dy}v16l${-dep} ${-dy}z`}
            fill="#435669"
            stroke="#91a3b3"
          />
        </g>
        {pad(sx)}
        {pad(dx)}
        <g className="dl-terminal">
          <path
            d={`M${gx} ${y - 25 + dy * 0.55}V49`}
            stroke={field ? blue : muted}
            fill="none"
          />
          <circle cx={gx} cy={y - 25 + dy * 0.55} r="2.6" fill="#c2d4e7" />
          {wire(sx, y + dy * 0.48 - 11, 84, !n)}
          {wire(dx, 84, y + dy * 0.48 - 11, !n)}
          <text x={sx} y="70" textAnchor="middle">
            S <tspan className="dl-bias">0 V</tspan>
          </text>
          <text x={gx} y="31" textAnchor="middle">
            G <tspan className="dl-bias">{o.vg.toFixed(2)} V</tspan>
          </text>
          <text x={dx} y="70" textAnchor="middle">
            D <tspan className="dl-bias">{o.vd.toFixed(2)} V</tspan>
          </text>
          <path
            d={`M${x + 31} ${b}v32h-16`}
            fill="none"
            stroke={body ? blue : muted}
          />
          <text x={x + 20} y={b + 56} textAnchor="middle">
            B <tspan className="dl-bias">{o.vb.toFixed(2)} V</tspan>
          </text>
        </g>
        <g
          {...hot("drain")}
          data-feature="drain"
          data-lit={drain || undefined}
          fill="none"
        >
          <path
            d={`M${d + 2} ${y + (on ? 3 : 20)} l-21 45 h-35`}
            stroke={drain ? blue : "#758ba0"}
            strokeWidth=".85"
          />
          <text
            x={d - 61}
            y={y + (on ? 51 : 66)}
            textAnchor="end"
            fill={drain ? blue : "#a9b8c7"}
            className="dl-callout"
          >
            {o.region === "saturation"
              ? "漏端夹断"
              : on
                ? "反型沟道"
                : "耗尽区"}
          </text>
        </g>
        <text x={mid} y={b - 22} textAnchor="middle" className="dl-bulk-label">
          {n ? "p 型衬底" : "n 型阱"}
          <tspan dx="9" fill="#7b91a7">
            {n ? "p-substrate" : "n-well"}
          </tspan>
        </text>
        <g
          {...hot("lambda")}
          data-feature="shortening"
          data-lit={focus === "lambda" || undefined}
        >
          {dl > 1 && (
            <>
              <path
                d={`M${end} ${y + 11}v7m0-3h${dl}m0-4v7`}
                fill="none"
                stroke={focus === "lambda" ? blue : "#8eaec8"}
              />
              {focus === "lambda" && (
                <text x={end} y={y + 33} fill={blue}>
                  ΔL
                </text>
              )}
            </>
          )}
        </g>
        <g className="dl-dimension" {...hot("length")} data-feature="length">
          <path d={`M${s} ${b + 7}v32m0-12h${len}m0-20v32`} />
          <text x={mid} y={b + 53} textAnchor="middle">
            L · {p.length.toFixed(2)} μm
          </text>
        </g>
        <g className="dl-dimension" {...hot("width")} data-feature="width">
          <path d={`M${r + 12} ${y + 52}l12 6m-6-3l${dep} ${dy}m-6-3l12 6`} />
          <text x={r + dep * 0.5 + 49} y={y + 66 + dy * 0.5}>
            W
          </text>
          <text
            x={r + dep * 0.5 + 49}
            y={y + 82 + dy * 0.5}
            className="dl-bias"
          >
            {p.width.toFixed(2)} μm
          </text>
        </g>
        <text
          x={s + 10}
          y={y - 12}
          fill="#edf3f7"
          fontSize="9"
          letterSpacing="1.5"
        >
          GATE
        </text>
        <path
          d={`M${s + 20} ${y - 4}l-15 -37h-52`}
          fill="none"
          stroke="#b5a785"
          strokeWidth=".85"
        />
        <text
          x={s - 52}
          y={y - 47}
          textAnchor="middle"
          fill="#c7b594"
          fontSize="11"
        >
          SiO₂
        </text>
      </g>
      <Handle c={c} k="gate" x={gx} y={49} axis="up" label="栅压" />
      <Handle c={c} k="drain" x={dx} y={85} axis="up" label="漏压" />
      <Handle
        c={c}
        k="body"
        x={x + 15}
        y={b + 32}
        axis="down"
        label="反向体偏置"
      />
      <Handle
        c={c}
        k="width"
        x={r + 18 + dep * 0.5}
        y={y + 55 + dy * 0.5}
        axis="depth"
        label="器件宽度"
      />
      <Handle c={c} k="length" x={d} y={b + 27} axis="x" label="沟道长度" />
    </svg>
  );
}
export function SymbolView({ c }: { c: Controls }) {
  const { o, p } = c,
    n = p.polarity === "NMOS",
    hi = (k: Variable) => (c.focus === k ? blue : muted);
  const terminal = (x: number, y: number, label: string, v: number) => (
    <text x={x} y={y} fill="#cbd7e5" fontSize="15">
      {label}
      <tspan dx="9" className="dl-bias">
        {v.toFixed(2)} V
      </tspan>
    </text>
  );
  return (
    <svg
      className="dl-symbol"
      viewBox="0 0 852 370"
      aria-label={p.polarity + " 小信号等效电路"}
    >
      <g fill="none" stroke="#9aadc0" strokeWidth="2.2" strokeLinejoin="round">
        <path d="M318 62v52h-39v112h39v52M266 115v109" />
        <path stroke={hi("gate")} d={n ? "M168 169h98" : "M168 169h85"} />
        {!n && <circle cx="260" cy="169" r="6.4" />}
        <path d="M279 169h100" />
        {n ? (
          <path d="m298 164-10 5 10 5z" fill="#b5c9dc" />
        ) : (
          <path d="m291 164 10 5-10 5z" fill="#b5c9dc" />
        )}
        <path
          d="M464 62h149m-149 216h149M503 62v77m0 57v82m92-216v58l-8 6 16 12-16 12 16 12-16 12 16 12-8 6v86"
          stroke="#64829e"
          strokeWidth="1.5"
        />
        <path
          d="m503 139 26 29-26 28-26-28z"
          stroke="#91b5d7"
          strokeWidth="1.5"
        />
        <path d="M503 152v30m-5-6 5 6 5-6" stroke={blue} />
        {o.current > 0 && (
          <path
            className={"dl-flow " + (!n ? "back" : "")}
            d="M318 62v52h-39v112h39v52"
            stroke={blue}
            strokeWidth="2.7"
            strokeDasharray="6 18"
          />
        )}
      </g>
      {terminal(318, 46, "D", o.vd)}
      {terminal(316, 305, "S", 0)}
      {terminal(114, 145, "G", o.vg)}
      {terminal(364, 153, "B", o.vb)}
      <text x="450" y="67" fill="#92a8bd" fontStyle="italic">
        d
      </text>
      <text x="450" y="282" fill="#92a8bd" fontStyle="italic">
        s
      </text>
      <text x="554" y="41" textAnchor="middle" fill="#8196aa" fontSize="12">
        小信号叠加
      </text>
      <text x="508" y="220" fill="#bdd2e7" fontSize="13">
        gₘ·vgs
      </text>
      {p.bodyEffect && (
        <text x="508" y="239" fill="#8299ae" fontSize="11">
          + gₘᵦ·vbs
        </text>
      )}
      <text x="618" y="156" fill="#c6d7e7" fontSize="16">
        rₒ
      </text>
      <text x="618" y="177" fill="#8ea6bd" fontSize="12">
        {engineering(o.ro, "Ω")}
      </text>
      <Handle c={c} k="gate" x={166} y={169} axis="up" label="栅压" />
      <Handle c={c} k="drain" x={318} y={62} axis="up" label="漏压" />
      <Handle c={c} k="body" x={381} y={169} axis="down" label="体偏置" />
      <text x="307" y="338" textAnchor="middle" fill="#7c92a9" fontSize="12">
        {p.polarity} · Iᴅ {engineering(o.id, "A")}
      </text>
    </svg>
  );
}
