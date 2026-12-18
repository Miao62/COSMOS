import { useEffect, useRef, useState, type ReactNode } from "react";
import type {
  Layout,
  Netlist,
  Project,
  Side,
  Simulation,
} from "../../core/types";
import { layout } from "../../core/layout";
import { synthesize } from "../../core/synthesizer";
import { simulate } from "../../core/simulator";
import { descendants, type Target, type Edit } from "../../store/editor";
import { Diagram } from "./Diagram";
import { useDrawingMotion } from "./motion";
import { Icon } from "../Icon";
export interface CanvasProps {
  project: Project;
  net: Netlist;
  drawing: Layout;
  sim: Simulation;
  live: boolean;
  selection: Target | null;
  select: (t: Target | null) => void;
  highlight: string[];
  onHover: (t: Target | null) => void;
  preview: (t: Target, a: Edit, token: string) => Project;
  commit: (p: Project) => void;
  header: ReactNode;
  openKeys: () => void;
  onEdit: (t: Target, a: Edit) => void;
  fitSignal?: number;
}
export function Canvas(p: CanvasProps) {
  const svg = useRef<SVGSVGElement>(null),
    [size, setSize] = useState({ w: 800, h: 550 }),
    [cam, setCam] = useState({ z: 1, x: 0, y: 0 }),
    [tool, setTool] = useState<"pointer" | "hand">("pointer");
  const [under, setUnder] = useState<Target | null>(null),
    [ghost, setGhost] = useState<Project | null>(null);
  const pan = useRef<{ x: number; y: number; cx: number; cy: number } | null>(
      null,
    ),
    linger = useRef<ReturnType<typeof setTimeout> | null>(null);
  const moved = useDrawingMotion(p.drawing),
    prev = useRef({ drawing: p.drawing, net: p.net, sim: p.sim }),
    [exit, setExit] = useState<typeof prev.current | null>(null);
  useEffect(() => {
    const old = prev.current;
    prev.current = { drawing: p.drawing, net: p.net, sim: p.sim };
    if (old.drawing === p.drawing) return;
    const ids = new Set(p.drawing.cells.map((c) => c.id)),
      wireIds = new Set(p.drawing.wires.map((w) => w.id));
    setExit({
      ...old,
      drawing: {
        ...old.drawing,
        cells: old.drawing.cells.filter((c) => !ids.has(c.id)),
        wires: old.drawing.wires.filter((w) => !wireIds.has(w.id)),
        frames: [],
        groups: [],
        joints: [],
      },
    });
    const t = setTimeout(() => setExit(null), 310);
    return () => clearTimeout(t);
  }, [p.drawing]);
  useEffect(() => {
    const el = svg.current!;
    const ob = new ResizeObserver(() => {
      const r = el.getBoundingClientRect();
      setSize({ w: r.width, h: r.height });
    });
    ob.observe(el);
    return () => ob.disconnect();
  }, []);
  const b = p.drawing.bounds,
    fit = Math.min((size.w - 30) / b.w, (size.h - 18) / b.h, 1.48),
    scale = Math.max(0.02, fit * cam.z);
  const ox = size.w / 2 - (b.x + b.w / 2) * scale + cam.x,
    oy = size.h / 2 - (b.y + b.h / 2) * scale + cam.y;
  function zoom(k: number, x = size.w / 2, y = size.h / 2) {
    setCam((c) => {
      const z = Math.max(0.16, Math.min(8, c.z * k)),
        r = z / c.z;
      return {
        z,
        x: (c.x - (x - size.w / 2)) * r + x - size.w / 2,
        y: (c.y - (y - size.h / 2)) * r + y - size.h / 2,
      };
    });
  }
  useEffect(() => {
    const el = svg.current!;
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      const r = el.getBoundingClientRect();
      zoom(Math.exp(-e.deltaY * 0.0018), e.clientX - r.left, e.clientY - r.top);
    };
    el.addEventListener("wheel", wheel, { passive: false });
    return () => el.removeEventListener("wheel", wheel);
  }, [size]);
  useEffect(() => {
    if (p.project.name !== "Custom") setCam({ z: 1, x: 0, y: 0 });
  }, [p.project.name]);
  useEffect(() => {
    if (p.fitSignal) setCam({ z: 1, x: 0, y: 0 });
  }, [p.fitSignal]);
  function hover(t: Target | null) {
    if (linger.current) clearTimeout(linger.current);
    if (t) {
      setUnder(t);
      p.onHover(t);
    } else
      linger.current = setTimeout(() => {
        setUnder(null);
        p.onHover(null);
      }, 180);
  }
  const target = p.selection ?? under,
    box =
      target &&
      p.drawing.groups.find(
        (g) =>
          g.stage === "core" && g.side === target.side && g.uid === target.uid,
      );
  const gs = ghost ? synthesize(ghost) : null,
    gesture = useRef<{
      source: Target | "new";
      token: string;
      x: number;
      y: number;
    } | null>(null);
  function endDrag() {
    setGhost(null);
    gesture.current = null;
    pan.current = null;
  }
  function proposal(clientX: number, clientY: number) {
    const src = gesture.current?.source;
    if (!src) return null;
    const rect = svg.current!.getBoundingClientRect(),
      x = (clientX - rect.left - ox) / scale,
      y = (clientY - rect.top - oy) / scale;
    const g = p.drawing.groups
      .filter(
        (g) =>
          g.stage === "core" &&
          x >= g.x &&
          x <= g.x + g.w &&
          y >= g.y &&
          y <= g.y + g.h,
      )
      .sort((a, b) => a.w * a.h - b.w * b.h)[0];
    if (!g || (src !== "new" && !p.project.locked && g.side !== src.side))
      return null;
    const dx = (x - g.x) / g.w - 0.5,
      dy = (y - g.y) / g.h - 0.5,
      vertical = Math.abs(dy) > Math.abs(dx);
    const opts = {
      axis: (vertical ? "series" : "parallel") as "series" | "parallel",
      before: vertical ? dy < 0 : dx < 0,
    };
    const q = p.preview(
      { uid: g.uid, side: g.side },
      src === "new"
        ? { type: "insert", ...opts }
        : { type: "move", source: src.uid, ...opts },
      gesture.current!.token,
    );
    return q === p.project ? null : q;
  }
  return (
    <main
      className="canvas-area"
      style={{
        backgroundSize: 20 * cam.z + "px " + 20 * cam.z + "px",
        backgroundPosition: cam.x + "px " + cam.y + "px",
      }}
      onDragEnd={endDrag}
    >
      {p.header}

      <svg
        ref={svg}
        className={"circuit-view " + tool}
        aria-label="CMOS transistor schematic"
        onPointerDown={(e) => {
          if (e.button === 1 || e.button === 0) {
            pan.current = { x: e.clientX, y: e.clientY, cx: cam.x, cy: cam.y };
            svg.current?.setPointerCapture(e.pointerId);
            if (tool === "pointer") p.select(null);
          }
        }}
        onPointerMove={(e) => {
          if (pan.current) {
            const a = pan.current;
            setCam({
              ...cam,
              x: a.cx + e.clientX - a.x,
              y: a.cy + e.clientY - a.y,
            });
            return;
          }
          const g = gesture.current;
          if (
            g &&
            e.buttons & 1 &&
            Math.hypot(e.clientX - g.x, e.clientY - g.y) > 5
          )
            setGhost(proposal(e.clientX, e.clientY));
        }}
        onPointerUp={(e) => {
          if (gesture.current && ghost) {
            const q = proposal(e.clientX, e.clientY);
            if (q) p.commit(q);
          }
          endDrag();
        }}
        onPointerCancel={endDrag}
        onDragOver={(e) => {
          if (gesture.current) {
            e.preventDefault();
            setGhost(proposal(e.clientX, e.clientY));
          }
        }}
        onDrop={(e) => {
          e.preventDefault();
          const q = proposal(e.clientX, e.clientY);
          if (q) p.commit(q);
          endDrag();
        }}
      >
        <g
          transform={`translate(${ox} ${oy}) scale(${scale})`}
          onPointerDownCapture={(e) => {
            if (tool === "hand" && e.button === 0) {
              e.stopPropagation();
              pan.current = {
                x: e.clientX,
                y: e.clientY,
                cx: cam.x,
                cy: cam.y,
              };
              svg.current?.setPointerCapture(e.pointerId);
              return;
            }
            const el = (e.target as Element).closest(
              "[data-fet], [data-group]",
            );
            if (
              el &&
              e.button === 0 &&
              (el.hasAttribute("data-group") ||
                el.getAttribute("data-fet")?.startsWith("core/"))
            ) {
              gesture.current = {
                token: crypto.randomUUID(),
                source: {
                  uid: el.getAttribute("data-uid")!,
                  side: el.getAttribute("data-side") as Side,
                },
                x: e.clientX,
                y: e.clientY,
              };
              svg.current?.setPointerCapture(e.pointerId);
            }
          }}
        >
          {size.w > 600 &&
            p.drawing.frames.length === 1 &&
            p.drawing.frames.map((f) => (
              <g
                key={f.stage.id}
                fill="#728496"
                fontFamily="Consolas, monospace"
                pointerEvents="none"
              >
                {(["pun", "pdn"] as const).map((s) => (
                  <g
                    key={s}
                    transform={`translate(${f.left - 22} ${s === "pun" ? f.top / 2 : f.bottom / 2})`}
                  >
                    <path d="M-16 0h16" stroke="#3c4b5d" strokeWidth=".8" />
                    <text
                      x="-23"
                      y="3.5"
                      fontSize="9"
                      letterSpacing="1"
                      textAnchor="end"
                    >
                      {s.toUpperCase()}
                    </text>
                  </g>
                ))}
              </g>
            ))}
          {exit && (
            <g className="retire">
              <Diagram
                drawing={exit.drawing}
                net={exit.net}
                sim={exit.sim}
                live={p.live}
              />
            </g>
          )}
          <g opacity={ghost ? 0.24 : 1}>
            <Diagram
              net={p.net}
              drawing={moved}
              sim={p.sim}
              live={p.live}
              highlight={
                p.highlight.length
                  ? p.highlight
                  : target
                    ? descendants(p.net.topology[target.side], target.uid)
                    : []
              }
              events={{ select: p.select, hover }}
            />
          </g>
          {gs && ghost && (
            <g opacity=".65" pointerEvents="none">
              <Diagram
                net={gs}
                drawing={layout(gs)}
                sim={simulate(gs, ghost.inputs)}
                live={false}
              />
            </g>
          )}
          {!ghost && target && box && (
            <g
              onPointerEnter={() => hover(target)}
              onPointerLeave={() => hover(null)}
            >
              <rect
                data-group="true"
                data-uid={box.uid}
                data-side={box.side}
                x={box.x + 1}
                y={box.y + 1}
                width={box.w - 2}
                height={box.h - 2}
                rx="4"
                fill="none"
                stroke="#6984a5"
                strokeDasharray="3 4"
                strokeWidth=".8"
                pointerEvents="stroke"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  p.select(target);
                }}
              />
              {(["top", "bottom", "left", "right"] as const).map((pos) => {
                const vertical = pos === "top" || pos === "bottom",
                  cx =
                    pos === "left"
                      ? box.x
                      : pos === "right"
                        ? box.x + box.w
                        : box.x + box.w / 2,
                  cy =
                    pos === "top"
                      ? box.y
                      : pos === "bottom"
                        ? box.y + box.h
                        : box.y + box.h / 2;
                return (
                  <g
                    key={pos}
                    className="anchor"
                    role="button"
                    aria-label={
                      "Add " + (vertical ? "series" : "parallel") + " " + pos
                    }
                    transform={`translate(${cx} ${cy})`}
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={(e) => {
                      e.stopPropagation();
                      p.onEdit(target, {
                        type: "insert",
                        axis: vertical ? "series" : "parallel",
                        before: pos === "top" || pos === "left",
                      });
                    }}
                  >
                    <circle
                      r="6.5"
                      fill="#152233"
                      stroke="#7297bd"
                      strokeWidth="1"
                    />
                    <path d="M-3 0h6M0 -3v6" stroke="#c6e3ff" />
                  </g>
                );
              })}
            </g>
          )}
        </g>
      </svg>
      <div className="canvas-caption">
        <span className="line-key" />{" "}
        {ghost
          ? "Topology preview"
          : target
            ? "Series ↔ Parallel"
            : "理想开关模型 · 高亮表示导通路径"}
        {target && (
          <>
            <i />
            Tab 选择父组
          </>
        )}
      </div>
      <div className="canvas-tools glass">
        <button
          className={tool === "pointer" ? "sel" : ""}
          aria-label="Select tool"
          title="Select tool"
          onClick={() => setTool("pointer")}
        >
          <Icon name="pointer" />
        </button>
        <button
          className={tool === "hand" ? "sel" : ""}
          aria-label="Pan tool"
          title="Pan tool"
          onClick={() => setTool("hand")}
        >
          <Icon name="hand" />
        </button>
        <button
          draggable
          aria-label="Drag transistor"
          title="Drag to insert a transistor"
          onDragStart={(e) => {
            e.dataTransfer.setData("text/plain", "MOS");
            gesture.current = {
              token: crypto.randomUUID(),
              source: "new",
              x: 0,
              y: 0,
            };
          }}
          onClick={() =>
            p.onEdit(target ?? { side: "pdn", uid: p.net.topology.pdn.uid }, {
              type: "insert",
              axis: "series",
              before: false,
            })
          }
        >
          <Icon name="mos" />
        </button>
        <i />
        <button aria-label="Zoom out" onClick={() => zoom(0.8)}>
          <Icon name="minus" />
        </button>
        <span className="zoom-value">{Math.round(cam.z * 100)}%</span>
        <button aria-label="Zoom in" onClick={() => zoom(1.25)}>
          <Icon name="plus" />
        </button>
        <i />
        <button
          aria-label="Fit to view"
          title="Fit to view"
          onClick={() => setCam({ z: 1, x: 0, y: 0 })}
        >
          <Icon name="fit" />
        </button>
      </div>
      <button
        className="key-button"
        title="Keyboard shortcuts"
        aria-label="Keyboard shortcuts"
        onClick={p.openKeys}
      >
        <Icon name="key" />
      </button>
    </main>
  );
}
