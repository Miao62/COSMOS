import type {
  Cell,
  Layout,
  Netlist,
  Simulation,
  State,
} from "../../core/types";
import type { Target } from "../../store/editor";
export const tones: Record<State, string> = {
  1: "#60A5FA",
  0: "#55B6C8",
  Z: "#475569",
  X: "#D97757",
};
export interface Interaction {
  hover: (t: Target | null) => void;
  select: (t: Target) => void;
}
export interface DiagramProps {
  drawing: Layout;
  net: Netlist;
  sim: Simulation;
  live: boolean;

  highlight?: string[];
  events?: Interaction;
}
export function Diagram({
  drawing,
  net,
  sim,
  live,
  highlight = [],
  events,
}: DiagramProps) {
  const ink = "#CBD5E1",
    quiet = "#8292a8",
    line = "#94A3B8";
  const paint = (s: State, active: boolean) =>
    live && active ? tones[s] : line;
  function fet(c: Cell) {
    const target = { side: c.side, uid: c.uid },
      active = sim.active.has(c.id),
      over = highlight.includes(c.uid) && c.stage === "core";
    const s =
        sim.nodes[net.stages.find((t) => t.id === c.stage)?.output ?? "Y"],
      color = over ? "#C0DEFF" : paint(s, active);
    const enabled = !!events && c.stage === "core";
    return (
      <g
        key={c.id}
        transform={`translate(${c.x} ${c.y})`}
        data-fet={c.id}
        data-uid={c.uid}
        data-side={c.side}
        opacity={live && !active && !over ? 0.55 : 1}
        onPointerEnter={enabled ? () => events.hover(target) : undefined}
        onPointerLeave={enabled ? () => events.hover(null) : undefined}
        onPointerDown={
          enabled
            ? (e) => {
                if (e.button === 0) {
                  e.stopPropagation();
                  events.select(target);
                }
              }
            : undefined
        }
        style={{ cursor: enabled ? "pointer" : undefined }}
      >
        <rect
          x={-c.w / 2}
          y="-24"
          width={c.w}
          height="48"
          fill={over ? "#162437" : "transparent"}
          rx="4"
        />
        {live && active && (
          <path
            d="M-10 -12v24"
            fill="none"
            stroke={color}
            strokeWidth="3.2"
            strokeLinecap="round"
            opacity="0.28"
          />
        )}
        <g
          fill="none"
          stroke={color}
          strokeWidth="1.35"
          strokeLinejoin="round"
          strokeLinecap="round"
        >
          <path d="M0 -19v7h-10v24H0v7 M-15 -12v24" />
          {c.side === "pun" ? (
            <>
              <circle cx="-18.3" cy="0" r="3.3" />
              <path d="M-21.6 0h-7" />
            </>
          ) : (
            <path d="M-15 0h-14" />
          )}
        </g>
        {c.stage !== "out" && (
          <text
            x="-34"
            y="4"
            textAnchor="end"
            fontSize="14"
            fill={over ? color : ink}
          >
            {c.gate.startsWith("~") ? (
              <tspan textDecoration="overline">{c.gate.slice(1)}</tspan>
            ) : (
              c.gate
            )}
          </text>
        )}
        <text
          x="10"
          y="3"
          fontSize="10.5"
          fill={active && live ? "#80a5cf" : quiet}
        >
          {c.label}
        </text>
      </g>
    );
  }
  return (
    <g fontFamily="'IBM Plex Mono', Consolas, monospace" className="diagram">
      {drawing.wires.map((w) => {
        const active =
            w.owners.some((k) => sim.active.has(k)) ||
            (!w.side && sim.nodes[w.net] !== "Z"),
          s = sim.nodes[w.net] ?? "Z";
        const color = paint(s, active);
        const isZ = live && s === "Z",
          isX = live && s === "X";
        return (
          <g
            key={w.id}
            opacity={live && !active ? 0.42 : 1}
            className={isX ? "contended" : undefined}
          >
            <line
              data-bus={w.id === w.stage + "/bus" ? w.net : undefined}
              x1={w.x1}
              y1={w.y1}
              x2={w.x2}
              y2={w.y2}
              stroke={color}
              strokeWidth="1.35"
              strokeDasharray={isZ ? "4 4" : undefined}
            />
            {events && live && active && !isZ && (
              <line
                className="travel"
                x1={w.x1}
                y1={w.y1}
                x2={w.x2}
                y2={w.y2}
                stroke={s === 1 ? "#BFDBFE" : s === 0 ? "#91bbd5" : tones.X}
                strokeWidth="1.5"
                strokeDasharray="3 36"
                opacity=".62"
              />
            )}
          </g>
        );
      })}
      {drawing.frames.map((f) => {
        const state = sim.nodes[f.stage.output],
          sig = paint(state, true);
        return (
          <g key={f.stage.id}>
            <path
              d={`M${f.x - 25} ${f.top}h50`}
              stroke={ink}
              strokeWidth="1.8"
            />
            <text
              x={f.x}
              y={f.top - 12}
              textAnchor="middle"
              fill={ink}
              fontSize="12"
              letterSpacing="1.1"
            >
              VDD
            </text>
            <path
              d={`M${f.x - 12} ${f.bottom}h24m-20 4h16m-12 4h8`}
              stroke={ink}
              fill="none"
              strokeWidth="1.55"
            />
            <text
              x={f.x}
              y={f.bottom + 26}
              textAnchor="middle"
              fill={quiet}
              fontSize="11"
              letterSpacing="1"
            >
              GND
            </text>
            <circle
              data-output={f.stage.output}
              cx={f.pin}
              cy="0"
              r={f.stage.output === "Y_int" ? 1.6 : 3.7}
              stroke={sig}
              fill="#080b10"
              strokeWidth="1.6"
            />
            <text
              x={f.pin + 11}
              y={f.stage.output === "Y_int" ? -7 : 4}
              fill={sig}
              fontSize="14"
              fontWeight="600"
            >
              {f.stage.output}
            </text>
            {live && (
              <text x={f.pin + 11} y="20" fill={sig} fontSize="10.5">
                {state === 1
                  ? "HIGH"
                  : state === 0
                    ? "LOW"
                    : state === "Z"
                      ? "HIGH-Z"
                      : "CONFLICT"}
              </text>
            )}
            {net.stages.length > 1 && (
              <text
                x={f.x}
                y={f.top - 31}
                textAnchor="middle"
                fill={quiet}
                fontSize="10.5"
              >
                {f.stage.label.toUpperCase()}
              </text>
            )}
          </g>
        );
      })}
      {drawing.joints.map((j, i) => {
        const act = j.owners.some((k) => sim.active.has(k)),
          c = paint(sim.nodes[j.net], act);
        return (
          <g
            key={j.stage + "/" + i}
            onPointerEnter={
              j.uid && j.side && j.stage === "core"
                ? () => events?.hover({ side: j.side!, uid: j.uid! })
                : undefined
            }
            onPointerDown={
              j.uid && j.side && j.stage === "core"
                ? (e) => {
                    e.stopPropagation();
                    events?.select({ side: j.side!, uid: j.uid! });
                  }
                : undefined
            }
          >
            {act && live && (
              <circle
                className="junction-halo"
                cx={j.x}
                cy={j.y}
                r="5.2"
                fill={c}
                opacity=".12"
                style={{ animationDelay: i * 0.13 + "s" }}
              />
            )}
            <circle
              cx={j.x}
              cy={j.y}
              r={j.uid ? 2.5 : 3.1}
              fill={c}
              opacity={live && !act ? 0.44 : 1}
            />
            {events && <circle cx={j.x} cy={j.y} r="7" fill="transparent" />}
          </g>
        );
      })}
      {drawing.cells.map(fet)}
      {drawing.groups
        .filter((g) => {
          const t = net.stages.find((s) => s.id === g.stage)?.[g.side];
          return t?.uid === g.uid && t.kind === "open";
        })
        .map((g) => (
          <text
            key={g.stage + g.side}
            x={g.x + g.w / 2}
            y={g.y + g.h / 2}
            fill={quiet}
            textAnchor="middle"
            fontSize="10"
            onClick={() => events?.select({ side: g.side, uid: g.uid })}
          >
            ○ OPEN ○
          </text>
        ))}
    </g>
  );
}
