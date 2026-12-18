import { Modes } from "./Modes";
import { useRef, useState } from "react";
import { SelectContext } from "../../studio/svg";
import type { Ctx, Model } from "../../studio/types";
import { Icon } from "../Icon";
import { clamp } from "../../device/physics";
import { print } from "./Controls";
export function Figure({
  model: m,
  ctx,
  view,
  hover,
  expand,
  large,
}: {
  model: Model;
  ctx: Ctx;
  view: (v: string) => void;
  hover: (k: string) => void;
  expand: () => void;
  large: boolean;
}) {
  const [camera, move] = useState({ x: 0, y: 0, k: 1 }),
    { k, x, y } = camera;
  const drag = useRef<{ x: number; y: number } | null>(null);
  const zoom = (factor: number) =>
    move((a) => ({ ...a, k: clamp(a.k * factor, 0.75, 4) }));
  const reset = () => move({ x: 0, y: 0, k: 1 });
  const probe = m.probe?.(ctx);
  return (
    <section className="st-figure">
      <div className="st-tools">
        {m.views?.length ? (
          <Modes
            items={m.views}
            value={ctx.view}
            change={(v) => {
              view(v);
              reset();
            }}
          />
        ) : (
          <div className="st-modes">
            <span>{m.model ?? "原理图"}</span>
          </div>
        )}
        <div className="st-icons">
          <button type="button" title="缩小" onClick={() => zoom(0.8)}>
            <Icon name="minus" size={14} />
          </button>
          <button type="button" title="复位视图" onClick={reset}>
            <Icon name="fit" size={14} />
          </button>
          <button type="button" title="放大" onClick={() => zoom(1.25)}>
            <Icon name="plus" size={14} />
          </button>
          <button
            type="button"
            title={large ? "恢复布局" : "展开原理图"}
            onClick={expand}
          >
            <Icon name={large ? "collapse" : "expand"} size={16} />
          </button>
        </div>
      </div>
      <div
        className="st-svg-wrap"
        style={{ cursor: k !== 1 ? "grab" : undefined }}
        onWheel={(e) => {
          if (e.ctrlKey || e.metaKey) zoom(e.deltaY < 0 ? 1.12 : 1 / 1.12);
        }}
        onPointerDown={(e) => {
          if (
            (e.target as Element).closest(
              "[role=button],[data-drag],a,input",
            ) ||
            (e.target !== e.currentTarget &&
              (e.target as Element).tagName !== "svg")
          )
            return;
          drag.current = { x: e.clientX - x, y: e.clientY - y };
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          if (drag.current && e.currentTarget.hasPointerCapture(e.pointerId))
            move({
              x: e.clientX - drag.current.x,
              y: e.clientY - drag.current.y,
              k,
            });
        }}
        onLostPointerCapture={() => {
          drag.current = null;
        }}
        onDoubleClick={reset}
      >
        <svg
          className="st-schematic"
          viewBox={`0 0 ${m.width ?? 720} ${m.height ?? 300}`}
          style={{ transform: `translate(${x}px,${y}px) scale(${k})` }}
          aria-label="电路与节点"
        >
          <SelectContext.Provider
            value={{ focus: ctx.focus, select: ctx.select, hover }}
          >
            {m.diagram(ctx)}
          </SelectContext.Provider>
        </svg>
      </div>
      {probe && probe.length > 0 && (
        <div className="st-probe">
          {probe.map((v, i) => (
            <button
              type="button"
              key={i}
              disabled={!v[3]}
              className={v[3] === ctx.focus ? "st-mark" : ""}
              onClick={() => ctx.select(v[3] ?? "")}
            >
              {v[0]} <b>{print(v)}</b>
            </button>
          ))}
        </div>
      )}
    </section>
  );
}
