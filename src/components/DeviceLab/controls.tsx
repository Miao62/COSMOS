import {
  useEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import {
  physics,
  range,
  readValue,
  type Device,
  type Variable,
} from "../../device/physics";
import { digits, labels, steps, units } from "../../device/notation";
export type Axis = "x" | "up" | "down" | "depth";
export function useControls(
  p: Device,
  change: (k: Variable, v: number) => void,
  activate: () => void,
  interrupt: () => void,
) {
  const [focus, setFocus] = useState<Variable | null>(null),
    [entry, setEntry] = useState<{
      key: Variable;
      x: number;
      y: number;
    } | null>(null);
  const drag = useRef<{
    key: Variable;
    x: number;
    y: number;
    start: number;
    axis: Axis;
    id: number;
  } | null>(null);
  const latest = useRef(change);
  latest.current = change;
  useEffect(() => {
    function move(e: PointerEvent) {
      const g = drag.current;
      if (!g || e.pointerId !== g.id) return;
      const dx = e.clientX - g.x,
        dy = e.clientY - g.y,
        dist =
          g.axis === "up"
            ? -dy
            : g.axis === "down"
              ? dy
              : g.axis === "depth"
                ? (dx - dy) * 0.8
                : dx;
      const step =
        g.key === "width" ? Math.max(0.025, g.start * 0.008) : steps[g.key];
      latest.current(g.key, g.start + dist * step * (e.shiftKey ? 0.15 : 1));
    }
    function finish() {
      if (drag.current) {
        drag.current = null;
        setFocus(null);
      }
    }
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", finish);
    window.addEventListener("pointercancel", finish);
    window.addEventListener("blur", finish);
    return () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", finish);
      window.removeEventListener("pointercancel", finish);
      window.removeEventListener("blur", finish);
    };
  }, []);
  function bind(key: Variable, axis: Axis = "x") {
    const locked = p.target !== null && key === "width",
      val = readValue(p, key),
      [min, max] = range(p, key);
    function exact(x: number, y: number) {
      if (locked) return;
      interrupt();
      activate();
      setEntry({ key, x, y });
    }
    return {
      role: "slider",
      tabIndex: locked ? -1 : 0,
      "aria-label": labels(p)[key],
      "aria-valuenow": Number(val.toFixed(5)),
      "aria-valuemin": min,
      "aria-valuemax": max,
      "aria-disabled": locked,
      "data-var": key,
      "data-focus": focus === key || undefined,
      onPointerEnter: () => setFocus(key),
      onPointerLeave: () => {
        if (!drag.current) setFocus(null);
      },
      onFocus: () => setFocus(key),
      onBlur: () => {
        if (!drag.current) setFocus(null);
      },
      onPointerDown: (e: ReactPointerEvent<Element>) => {
        if (e.button !== 0 || locked) return;
        interrupt();
        activate();
        setFocus(key);
        e.currentTarget.setPointerCapture(e.pointerId);
        drag.current = {
          key,
          x: e.clientX,
          y: e.clientY,
          start: val,
          axis,
          id: e.pointerId,
        };
      },
      onDoubleClick: (e: { clientX: number; clientY: number }) =>
        exact(e.clientX, e.clientY),
      onKeyDown: (e: KeyboardEvent<Element>) => {
        if (locked) return;
        if (e.key === "Enter") {
          e.preventDefault();
          const box = e.currentTarget.getBoundingClientRect();
          exact(box.left, box.bottom);
          return;
        }
        if (
          ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(e.key)
        ) {
          e.preventDefault();
          interrupt();
          activate();
          change(
            key,
            val +
              (e.key === "ArrowUp" || e.key === "ArrowRight" ? 1 : -1) *
                steps[key] *
                (e.shiftKey ? 0.1 : 1),
          );
        }
      },
    };
  }
  return {
    p,
    o: physics(p),
    interrupt,
    focus,
    setFocus,
    bind,
    entry,
    closeEntry: () => setEntry(null),
    change,
  };
}
export type Controls = ReturnType<typeof useControls>;
export function ExactEntry({ c }: { c: Controls }) {
  const entry = c.entry!;
  const [text, setText] = useState(
    readValue(c.p, entry.key)
      .toFixed(5)
      .replace(/\.?0+$/, "") || "0",
  );
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    ref.current?.focus();
    ref.current?.select();
  }, []);
  const [lo, hi] = range(c.p, entry.key);
  return (
    <form
      className="dl-exact"
      style={{
        left: Math.max(6, Math.min(innerWidth - 184, entry.x - 50)),
        top: Math.max(6, Math.min(innerHeight - 93, entry.y + 12)),
      }}
      onPointerDown={(e) => e.stopPropagation()}
      onSubmit={(e) => {
        e.preventDefault();
        if (text.trim() && Number.isFinite(Number(text))) {
          c.change(entry.key, Number(text));
          c.closeEntry();
        }
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          e.preventDefault();
          c.closeEntry();
        }
      }}
    >
      <label>
        {labels(c.p)[entry.key]} <small>{units[entry.key]}</small>
        <input
          ref={ref}
          type="number"
          step="any"
          min={lo}
          max={hi}
          required
          value={text}
          onChange={(e) => setText(e.target.value)}
          aria-label="精确数值"
        />
      </label>
      <button type="submit" title="应用数值">
        ↵
      </button>
      <button type="button" onClick={c.closeEntry} title="取消">
        ×
      </button>
    </form>
  );
}
export function Param({
  c,
  k,
  children,
}: {
  c: Controls;
  k: Variable;
  children?: ReactNode;
}) {
  return (
    <span
      {...c.bind(k)}
      className="dl-param"
      title={
        labels(c.p)[k] +
        " = " +
        readValue(c.p, k).toFixed(digits(k)) +
        " " +
        units[k] +
        " · 左右拖动，双击输入"
      }
    >
      {children ?? (
        <>
          <b>{labels(c.p)[k]}</b> {readValue(c.p, k).toFixed(digits(k))}
          <small>{units[k]}</small>
        </>
      )}
    </span>
  );
}
