import {
  useLayoutEffect,
  useRef,
  type CSSProperties,
  type ReactNode,
} from "react";
import {
  fitScope,
  scopeHeight,
  type ScopeFit,
  type ScopeKind,
} from "../studio/split";
import "../styles/scope-split.css";

// View preference only. Do not insert chart gestures into circuit undo,
// the shared OTA state, or the user's saved designs.
const ratios = new Map<string, number>();
const seam = 8;
type Props = {
  scope: string;
  kind: ScopeKind;
  lanes?: number;
  aspect?: number;
  plot?: string;
  expanded?: boolean;
  chartOnly?: boolean;
  children: [ReactNode, ReactNode];
};

export function ScopeSplit({
  scope,
  kind,
  lanes,
  aspect,
  plot,
  expanded,
  chartOnly,
  children,
}: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const grip = useRef<HTMLDivElement>(null);
  const restore = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => {
    const host = ref.current,
      handle = grip.current,
      reset = restore.current;
    if (!host || !handle || !reset || expanded || chartOnly) return;
    let fit: ScopeFit | undefined;
    let start:
      { y: number; h: number; id: number; previous?: number } | undefined;
    let frame = 0;
    let current = 0;
    const render = () => {
      if (!fit) return;
      const ratio = ratios.get(scope);
      current = scopeHeight(fit, ratio);
      host.style.setProperty("--scope-size", current + "px");
      const mode = ratio === undefined ? "自动" : "手动";
      host.dataset.sizing = mode;
      handle.setAttribute("aria-valuemin", String(fit.min));
      handle.setAttribute("aria-valuemax", String(fit.max));
      handle.setAttribute("aria-valuenow", String(current));
      handle.setAttribute(
        "aria-valuetext",
        mode + "，图表高 " + current + " 像素",
      );
      reset.hidden = ratio === undefined;
    };
    const top = host.firstElementChild,
      bottom = host.lastElementChild;
    const toolbar = (el: Element | null) =>
      Array.from(
        el?.querySelectorAll<HTMLElement>(
          ":scope > :is(.st-tools, .st-probe, .st-legend, .st-caption, .stability-landmarks)",
        ) ?? [],
      );
    const measure = () => {
      if (!host.clientWidth || !host.clientHeight) return;
      const sum = (el: Element | null) =>
        toolbar(el).reduce((n, t) => n + t.offsetHeight, 0);
      fit = fitScope({
        width: host.clientWidth,
        height: host.clientHeight - seam,
        kind,
        aspect,
        lanes,
        above: sum(top),
        below: sum(bottom),
      });
      // Tables and heat maps may need just one extra row. Measure them at
      // the default size, never at a user's dragged split. Bound the result
      // so even a long comparison table leaves the schematic accessible.
      if (kind === "network" && bottom) {
        const tables =
          bottom.querySelectorAll<HTMLElement>(".dx-table,.dx-heat");
        if (tables.length) {
          host.style.setProperty("--scope-size", fit.auto + "px");
          const overflow = Array.from(
            tables,
            (t) => t.scrollHeight - t.clientHeight,
          );
          const needed = Math.max(...overflow);
          const drawing = top?.querySelector<SVGSVGElement>(
            ".dx-schematic > svg",
          );
          const available = drawing
            ? Math.max(
                0,
                Math.floor(drawing.getBoundingClientRect().height) - 155,
              )
            : fit.max;
          if (needed > 0)
            fit.auto = Math.min(
              fit.max,
              fit.auto + Math.min(available, needed + 2),
            );
        }
      }
      render();
    };
    const resize = (pixels?: number) => {
      if (!fit) return;
      if (pixels === undefined) ratios.delete(scope);
      else
        ratios.set(
          scope,
          Math.min(fit.max, Math.max(fit.min, pixels)) / fit.height,
        );
      render();
    };
    const begin = (e: PointerEvent) => {
      if (e.button !== 0 || !e.isPrimary || !fit) return;
      start = {
        h: current,
        y: e.clientY,
        id: e.pointerId,
        previous: ratios.get(scope),
      };
      handle.setPointerCapture(e.pointerId);
      handle.focus({ preventScroll: true });
      host.dataset.dragging = "";
    };
    const drag = (e: PointerEvent) => {
      if (e.pointerId !== start?.id) return;
      const dy = start.y - e.clientY;
      if (Math.abs(dy) < 2 && current === start.h) return;
      const next = start.h + dy;
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => resize(next));
    };
    const finish = (e?: PointerEvent) => {
      if (!start || (e && e.pointerId !== start.id)) return;
      cancelAnimationFrame(frame);
      if (
        e?.type === "pointerup" &&
        (current !== start.h || Math.abs(e.clientY - start.y) >= 2)
      )
        resize(start.h + start.y - e.clientY);
      if (handle.hasPointerCapture(start.id))
        handle.releasePointerCapture(start.id);
      start = undefined;
      delete host.dataset.dragging;
    };
    const auto = () => {
      finish();
      resize();
      handle.focus({ preventScroll: true });
    };
    const key = (e: KeyboardEvent) => {
      if (!fit) return;
      const step = e.shiftKey ? 40 : 12;
      switch (e.key) {
        case "ArrowDown":
          resize(current - step);
          break;
        case "ArrowUp":
          resize(current + step);
          break;
        case "Home":
        case "Enter":
        case " ":
          auto();
          break;
        case "Escape": {
          if (!start) return;
          const { previous } = start;
          finish();
          if (previous === undefined) ratios.delete(scope);
          else ratios.set(scope, previous);
          render();
          break;
        }
        default:
          return;
      }
      e.preventDefault();
      e.stopPropagation();
    };

    // Only observe the host and independent toolbars. Observing the
    // two panes themselves would turn every drag into a layout feedback loop.
    const observer = new ResizeObserver(measure);
    observer.observe(host);
    for (const el of [...toolbar(top), ...toolbar(bottom)])
      observer.observe(el);
    measure();
    const events = new AbortController();
    const options = { signal: events.signal };
    handle.addEventListener("pointerdown", begin, options);
    handle.addEventListener("pointermove", drag, options);
    handle.addEventListener("pointerup", finish, options);
    handle.addEventListener("pointercancel", finish, options);
    handle.addEventListener("lostpointercapture", finish, options);
    handle.addEventListener("keydown", key, options);
    handle.addEventListener("dblclick", auto, options);
    window.addEventListener("blur", () => finish(), options);
    reset.addEventListener("click", auto, options);
    return () => {
      finish();
      observer.disconnect();
      events.abort();
    };
  }, [scope, kind, lanes, aspect, plot, expanded, chartOnly]);
  const [circuit, chart] = children;
  return (
    <div
      ref={ref}
      className={"scope-split" + (expanded ? " scope-whole" : "")}
      data-chart-only={chartOnly || undefined}
      data-scope={scope}
      data-kind={kind}
      style={{ "--scope-gap": seam + "px" } as CSSProperties}
    >
      {circuit}
      <div className="scope-seam">
        <div
          ref={grip}
          className="scope-grip"
          role="separator"
          tabIndex={0}
          aria-orientation="horizontal"
          aria-label="调整下方图表高度"
          aria-description="上下拖动或用方向键调高，双击或按 Home 恢复自动适配"
          title="上下拖动调整图表 · 双击恢复自动适配"
        />
        <button
          ref={restore}
          className="scope-auto"
          type="button"
          hidden
          title="恢复自动适配 · Home"
          aria-label="恢复图表自动适配"
        >
          自动
        </button>
      </div>
      {chart}
    </div>
  );
}
