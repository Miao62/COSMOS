import { useLayoutEffect, useRef, useState, type KeyboardEvent } from "react";
import { Icon } from "../Icon";

// Keep the selected tab visible. Offer a native picker only when the strip
// overflows, including when the baseline selector appears after the first edit.
export function Modes({
  items,
  value,
  change,
  graph = false,
}: {
  items: string[];
  value: string;
  change: (s: string) => void;
  graph?: boolean;
}) {
  const host = useRef<HTMLDivElement>(null);
  const [overflow, show] = useState(false);
  const key = items.join("\n");
  useLayoutEffect(() => {
    const box = host.current;
    if (!box) return;
    const track = box.querySelector<HTMLElement>(".st-modes")!;
    const tabs = Array.from(track.querySelectorAll("button"));
    const measure = () => {
      if (!box.clientWidth) return;
      const total =
        tabs.reduce((w, b) => w + b.getBoundingClientRect().width, 0) +
        Math.max(0, tabs.length - 1) *
          (parseFloat(getComputedStyle(track).columnGap) || 0);
      show(total > box.clientWidth + 0.5);
    };
    const ro = new ResizeObserver(measure);
    ro.observe(box);
    tabs.forEach((t) => ro.observe(t));
    measure();
    return () => ro.disconnect();
  }, [key]);
  const step = (e: KeyboardEvent<HTMLDivElement>) => {
    const moves: Record<string, number> = {
      ArrowRight: items.indexOf(value) + 1,
      ArrowLeft: items.indexOf(value) - 1,
      Home: 0,
      End: items.length - 1,
    };
    if (!Object.hasOwn(moves, e.key) || !items.length) return;
    e.preventDefault();
    const next = (moves[e.key] + items.length) % items.length;
    const article = host.current?.closest("article");
    change(items[next]);
    requestAnimationFrame(() =>
      article
        ?.querySelectorAll<HTMLButtonElement>(
          (graph ? ".st-chart" : ".st-figure") + " .st-modes button",
        )
        [next]?.focus({ preventScroll: true }),
    );
  };
  const name = graph ? "选择曲线" : "选择电路视图";
  return (
    <div className="st-rail" ref={host}>
      <div
        className="st-modes"
        role="group"
        aria-label={graph ? "曲线" : "电路视图"}
        onKeyDown={step}
      >
        {items.map((t) => (
          <button
            type="button"
            key={t}
            data-graph={graph ? t : undefined}
            aria-pressed={value === t}
            onClick={() => change(t)}
          >
            {t}
          </button>
        ))}
      </div>
      {overflow && (
        <label className="st-pick" title={name}>
          <Icon name="chevron" size={16} />
          <select
            aria-label={name}
            value={value}
            onChange={(e) => change(e.target.value)}
          >
            {items.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        </label>
      )}
    </div>
  );
}
