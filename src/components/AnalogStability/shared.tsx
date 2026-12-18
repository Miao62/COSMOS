import { useLayoutEffect, useRef, useState } from "react";
import type { Analysis } from "../../analog/stability/analysis";
import { nearest, probeFrequency } from "../../analog/stability/analysis";
import {
  fmt,
  blue,
  gold,
  mint,
  red,
  violet,
  type Ctx,
  type Graph,
} from "../../studio/types";
import type { Complex } from "../../spectral/math";
import { abs } from "../../spectral/math";
export const BODE = "Bode",
  LOCUS = "根轨迹",
  STEP = "阶跃";
export const noCross = "范围内未找到";
export const num = (x: number, digits = 2) =>
  !Number.isFinite(x)
    ? "—"
    : String(Number(x.toFixed(digits))).replace(/^-/, "−");
export const unit = (x: number, u: string, d = 4) =>
  Number.isFinite(x) ? fmt(x, u, d) : "—";
export const hz = (x: number) =>
  Number.isFinite(x) ? fmt(x, "Hz", 5) : noCross;
export const margin = (x: number, u = "°") =>
  Number.isFinite(x) ? num(x) + u : noCross;
export const normHz = (x: number, n = 3) =>
  Number.isFinite(x) ? fmt(x, "Hz", n).replace(" ", "") : "—";
export const stateLabel = {
  stable: "稳定",
  unstable: "发散",
  marginal: "临界振荡",
  repeated: "虚轴重根",
  invalid: "数值临界",
};
export const halfPlane = (z: Complex) =>
  Math.abs(z.re) < 1e-10 * abs(z) ? gold : z.re > 0 ? red : mint;
export const stateColor = (a: Analysis) =>
  a.reason ? red : a.q.stable ? mint : a.q.state === "marginal" ? gold : red;
export const markerColor = (type: "zero" | "pole", z: Complex) =>
  type === "zero" ? (z.re > 0 ? red : violet) : blue;
export const formatRoot = (z: Complex) => {
  const tiny = 1e-10 * abs(z);
  const value = (v: number) =>
    Number(v.toPrecision(5)).toExponential().replace("e+", "e");
  const real = Math.abs(z.re) <= tiny ? "" : value(z.re);
  const imaginary =
    Math.abs(z.im) <= tiny
      ? ""
      : (z.im < 0 ? "−" : real ? "+" : "") + "j" + value(Math.abs(z.im));
  return (real + imaginary).replace(/^-/, "−") || "0";
};
export const activePoint = (a: Analysis, ctx: Ctx) => {
  const previous = ctx.cursor?.(BODE);
  const saved = previous !== undefined && Number.isFinite(previous);
  const outside = saved && (previous < a.range.lo || previous > a.range.hi);
  // Bench clamps the active cursor to the nearest displayed sample. Apply
  // the same rule when the time or root-locus tab is active.
  const i =
    ctx.plot === BODE
      ? ctx.index
      : nearest(a.q.f, saved ? previous : probeFrequency(a));
  const source = outside
    ? "Bode 边界"
    : saved || ctx.plot === BODE
      ? "Bode 游标"
      : Number.isFinite(a.q.gx)
        ? "GX"
        : "参考频点";
  return {
    index: i,
    f: a.q.f[i],
    mag: a.q.loop.mag[i],
    angle: a.q.loop.angle[i],
    source,
  };
};
export type LinkedGraph = Graph & { analysis: Analysis };
export const baseAnalysis = (g?: Graph) =>
  (g as LinkedGraph | undefined)?.analysis;
export function usePlotSize() {
  const ref = useRef<HTMLDivElement>(null);
  const [size, resize] = useState({ w: 620, h: 190 });
  useLayoutEffect(() => {
    const root = ref.current;
    if (!root) return;
    const update = () =>
      resize({
        w: Math.max(180, root.clientWidth),
        h: Math.max(88, root.clientHeight),
      });
    const observer = new ResizeObserver(update);
    observer.observe(root);
    update();
    return () => observer.disconnect();
  }, []);
  return { ref, ...size };
}
export function curvePath(
  xs: number[],
  ys: number[],
  X: (v: number) => number,
  Y: (v: number) => number,
) {
  let connected = false,
    d = "";
  for (let i = 0; i < xs.length; i++) {
    const x = X(xs[i]),
      y = Y(ys[i]);
    if (Number.isFinite(x + y)) {
      d += (connected ? "L" : "M") + x.toFixed(2) + " " + y.toFixed(2);
      connected = true;
    } else connected = false;
  }
  return d;
}
