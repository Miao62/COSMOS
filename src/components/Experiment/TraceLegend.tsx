import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import "../../styles/trace-legend.css";

type LegendItem = {
  name: string;
  color: string;
  value?: ReactNode;
  dashed?: boolean;
};
export function TraceLegend({
  items,
  selected,
  select,
  children,
}: {
  items: LegendItem[];
  selected: number;
  select: (index: number) => void;
  children?: ReactNode;
}) {
  const list = useRef<HTMLDivElement>(null);
  const [clipped, clip] = useState(false);
  const [end, atEnd] = useState(false);
  useLayoutEffect(() => {
    const box = list.current!;
    const sync = () => {
      clip(box.scrollWidth - box.clientWidth > 2);
      atEnd(box.scrollWidth - box.clientWidth - box.scrollLeft < 3);
    };
    const watch = new ResizeObserver(sync);
    watch.observe(box);
    for (const t of box.children) watch.observe(t);
    box.addEventListener("scroll", sync);
    sync();
    return () => {
      watch.disconnect();
      box.removeEventListener("scroll", sync);
    };
  }, [items.length, selected, !!children]);
  useLayoutEffect(() => {
    const box = list.current!;
    const choice = box.querySelector<HTMLElement>(
      "[data-curve][aria-pressed=true]",
    );
    if (!choice) return;
    const c = choice.getBoundingClientRect(),
      r = box.getBoundingClientRect();
    if (c.left < r.left) box.scrollLeft += c.left - r.left;
    else if (c.right > r.right) box.scrollLeft += c.right - r.right;
  }, [selected, clipped]);
  function restore() {
    const active = list.current?.querySelector<HTMLElement>(
      "[data-curve][aria-pressed=true]",
    );
    active?.focus({ preventScroll: true });
    select(-1);
  }
  return (
    <>
      <div
        ref={list}
        className="trace-items"
        role="group"
        aria-label="曲线图例"
        data-isolated={selected >= 0 || undefined}
      >
        {items.map(({ name, color, value, dashed }, i) => {
          const label = (
            <>
              <i
                className={dashed ? "trace-dash" : undefined}
                aria-hidden="true"
              />
              <span className="trace-text">
                {name}
                {value != null && (
                  <>
                    {" "}
                    <b>{value}</b>
                  </>
                )}
              </span>
            </>
          );
          return items.length < 2 ? (
            <span key={i} className="trace-label" style={{ color }}>
              {label}
            </span>
          ) : (
            <button
              type="button"
              data-curve={name}
              key={i}
              style={{ color }}
              aria-pressed={selected === i}
              aria-label={name}
              aria-description={typeof value === "string" ? value : undefined}
              title={
                selected === i
                  ? "恢复全部曲线"
                  : "单看" + name + "并自动调整纵轴，再点恢复"
              }
              onClick={() => select(selected === i ? -1 : i)}
            >
              {label}
            </button>
          );
        })}
        {children}
      </div>
      {clipped && (
        <button
          className="trace-page"
          type="button"
          title={end ? "回到首条曲线" : "查看更多图例"}
          aria-label={end ? "回到首条曲线" : "查看更多图例"}
          onClick={() => {
            const box = list.current!;
            box.scrollLeft = end
              ? 0
              : box.scrollLeft + Math.max(60, box.clientWidth - 65);
          }}
        >
          {end ? "‹" : "›"}
        </button>
      )}
      {selected >= 0 && items.length > 1 && (
        <button
          className="trace-restore"
          type="button"
          title="恢复全部曲线"
          data-show-all
          onClick={restore}
        >
          全部
        </button>
      )}
    </>
  );
}
