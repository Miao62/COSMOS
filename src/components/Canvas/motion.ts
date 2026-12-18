import { useLayoutEffect, useRef, useState } from "react";
import type { Layout } from "../../core/types";
// A critically damped step response. Interrupted transitions start from the visible geometry.
export function useDrawingMotion(target: Layout) {
  const [shown, setShown] = useState(target),
    current = useRef(target);
  useLayoutEffect(() => {
    const old = current.current;
    if (old === target) return;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
      current.current = target;
      setShown(target);
      return;
    }
    const cells = new Map(old.cells.map((c) => [c.id, c])),
      wires = new Map(old.wires.map((w) => [w.id, w]));
    const start = performance.now();
    let raf = 0;
    function frame(now: number) {
      const dt = (now - start) / 1000,
        t = 1 - (1 + 22 * dt) * Math.exp(-22 * dt),
        mix = (a: number, b: number) => a + (b - a) * t;
      if (dt > 0.37) {
        current.current = target;
        setShown(target);
        return;
      }
      const next: Layout = {
        ...target,
        cells: target.cells.map((c) => {
          const o = cells.get(c.id);
          return { ...c, x: mix(o?.x ?? c.x, c.x), y: mix(o?.y ?? 0, c.y) };
        }),
        wires: target.wires.map((w) => {
          const o = wires.get(w.id);
          return {
            ...w,
            x1: mix(o?.x1 ?? w.x1, w.x1),
            y1: mix(o?.y1 ?? w.y1, w.y1),
            x2: mix(o?.x2 ?? w.x1, w.x2),
            y2: mix(o?.y2 ?? w.y1, w.y2),
          };
        }),
      };
      current.current = next;
      setShown(next);
      raf = requestAnimationFrame(frame);
    }
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [target]);
  return shown;
}
