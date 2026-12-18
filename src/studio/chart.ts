import { clamp } from "../device/physics";
import { display } from "./state";
import type { Graph, Trace } from "./types";
const finite = Number.isFinite;
export function labelWidth(text: string) {
  return Array.from(text).reduce(
    (n, ch) => n + (ch.charCodeAt(0) > 0x2e80 ? 12 : 7.1),
    0,
  );
}
// A narrow temperature sweep can have several distinct ticks that all say
// 1.20 V at default precision. Increase precision only when the labels repeat.
export function tickLabels(values: number[], unit: string) {
  const step = values
    .slice(1)
    .reduce((d, v, i) => Math.min(d, Math.abs(v - values[i])), Infinity);
  let labels: string[] = [];
  for (let digits = 3; digits <= 12; digits++) {
    labels = values.map((v) =>
      display(Number(v.toPrecision(digits)), unit, digits),
    );
    if (
      new Set(labels).size === values.length &&
      values.every(
        (v) => Math.abs(v - Number(v.toPrecision(digits))) <= step * 0.025,
      )
    )
      break;
  }
  return labels;
}
// Ignore marker-only edits in the automatic "before" overlay. Explicit
// comparisons still show the selected reference even for identical data.
export function hasCurveChange(g: Graph, base: Graph) {
  if (g.curveKey !== undefined || base.curveKey !== undefined)
    return g.curveKey !== base.curveKey;
  const equal = (a: number[], b: number[]) =>
    a === b || (a.length === b.length && a.every((v, i) => Object.is(v, b[i])));
  return (
    g.lines.length !== base.lines.length ||
    g.lines.some((line, i) => {
      const old = base.lines[i];
      return (
        line.label !== old.label ||
        !!line.step !== !!old.step ||
        line.offset !== old.offset ||
        !equal(line.x ?? g.x, old.x ?? base.x) ||
        !equal(line.y, old.y)
      );
    })
  );
}
export const hasLanes = (g: Graph) =>
  g.lines.length > 1 &&
  g.lines.every((l) => l.offset !== undefined) &&
  new Set(g.lines.map((l) => l.offset)).size === g.lines.length;
const round = (v: number) => Math.round(v * 10) / 10;
const ticks = (a: number, b: number, count: number) => {
  const width = b - a,
    step = width / count,
    pow = 10 ** Math.floor(Math.log10(step));
  const nice = ([1, 2, 2.5, 5, 10].find((k) => k * pow >= step) ?? 10) * pow;
  const ticks: number[] = [];
  for (
    let i = Math.ceil(a / nice - 1e-10);
    i <= Math.floor(b / nice + 1e-10) && ticks.length < 20;
    i++
  )
    ticks.push(i * nice);
  return ticks;
};
export function buildGraph(
  graph: Graph,
  base: Graph | undefined,
  w: number,
  h: number,
  isolated = -1,
) {
  const { x, log, markers = [] } = graph;
  const all = [graph, ...(base ? [base] : [])];
  const lanes = hasLanes(graph);
  const plane = graph.plane && !log;
  const single = !lanes && !plane && isolated >= 0 && graph.lines[isolated];
  const target = single ? single.label : null;
  const active = (g: Graph, line: Trace, i: number) =>
    target === null || (g === graph ? i === isolated : line.label === target);
  let left = 60,
    right = w - 32;
  let top = markers.some((m) => m.x !== undefined) ? 20 : 10;
  let bottom = h - 24;
  let lo = Infinity,
    hi = -Infinity;
  for (const g of all)
    for (const [i, line] of g.lines.entries())
      if (active(g, line, i))
        for (const y of line.y)
          if (finite(y)) {
            lo = Math.min(lo, y);
            hi = Math.max(hi, y);
          }
  if (!finite(lo + hi)) {
    lo = -1;
    hi = 1;
  }
  if (hi - lo <= 1e-12 * Math.max(Math.abs(hi), Math.abs(lo))) {
    const margin = Math.abs(lo) * 0.15 || 1;
    hi += margin;
    lo -= margin;
  }
  // A logarithmic ordinate is opt-in. Never discard a finite zero or a
  // negative sample just to make it fit on a log scale.
  const logY =
    !!graph.logY &&
    !graph.plane &&
    !lanes &&
    lo > 0 &&
    (graph.yMin ?? lo) > 0 &&
    (graph.yMax ?? hi) > 0;
  if (logY) {
    const pad = Math.max(0.012, (Math.log10(hi) - Math.log10(lo)) * 0.035);
    lo = graph.yMin ?? lo / 10 ** pad;
    hi = graph.yMax ?? hi * 10 ** pad;
  } else {
    const pad = (hi - lo) * 0.07;
    lo =
      (single ? undefined : graph.yMin) ??
      (lo >= 0 && lo < 2 * pad ? 0 : lo - pad);
    hi =
      (single ? undefined : graph.yMax) ??
      (hi < 0 && -hi < 2 * pad ? 0 : hi + pad);
  }
  if (hi <= lo) hi = lo + 1;
  const sy = logY ? Math.log10 : (v: number) => v;
  const low = sy(lo),
    span = sy(hi) - low;
  const xa = x[0],
    xb = x.at(-1)! > xa ? x.at(-1)! : xa + 1;
  if (plane) {
    const k = Math.min((bottom - top) / (hi - lo), (w - 110) / (xb - xa));
    const mx = w / 2 + 10,
      my = (bottom + top) / 2;
    const halfW = (k * (xb - xa)) / 2,
      halfH = (k * (hi - lo)) / 2;
    left = mx - halfW;
    right = mx + halfW;
    top = my - halfH;
    bottom = my + halfH;
  }
  let yt = ticks(
    lo,
    hi,
    Math.max(2, Math.min(7, Math.floor((bottom - top) / 30))),
  );
  if (logY) {
    const step = Math.max(1, Math.ceil((20 * span) / (bottom - top)));
    yt = [];
    for (let exp = Math.ceil(low / step) * step; exp <= low + span; exp += step)
      yt.push(10 ** exp);
    if (yt.length < 2) yt = [lo, Math.sqrt(lo * hi), hi];
  }
  const yLabels = tickLabels(yt, graph.unit);
  if (!plane) {
    const labels = lanes ? graph.lines.map((t) => t.label) : yLabels;
    left = Math.min(
      w * 0.34,
      Math.max(58, ...labels.map((s) => Math.ceil(labelWidth(s) + 18))),
    );
    right = w - (w < 460 ? 20 : 32);
  }
  const scale = (v: number) => (log ? Math.log10(v) : v);
  const X = (v: number) =>
    left + ((right - left) * (scale(v) - scale(xa))) / (scale(xb) - scale(xa));
  const Y = (v: number) => bottom - ((sy(v) - low) / span) * (bottom - top);
  const invX = (pos: number) => {
    const r = clamp((pos - left) / (right - left), 0, 1);
    return log ? xa * (xb / xa) ** r : xa + (xb - xa) * r;
  };
  const invY = (pos: number) => {
    const y = low + clamp((bottom - pos) / (bottom - top), 0, 1) * span;
    return logY ? 10 ** y : y;
  };
  const n = Math.max(
    2,
    Math.min(
      12,
      Math.round(
        (right - left) / (plane ? 65 : log && graph.xUnit === "V/V" ? 47 : 90),
      ),
    ),
  );
  const origin = graph.origin ?? 0;
  let xt = ticks(xa - origin, xb - origin, n).map((v) => v + origin);
  if (log) {
    const low = Math.ceil(scale(xa)),
      high = Math.floor(scale(xb));
    xt = Array.from(
      { length: Math.max(0, high - low + 1) },
      (_, i) => 10 ** (low + i),
    ).filter((_, i) => !(i % Math.max(1, Math.ceil((high - low) / n))));
    if (xt.length < 2) xt = [xa, Math.sqrt(xa * xb), xb];
  }
  const xLabels = tickLabels(
    xt.map((v) => v - origin),
    graph.xUnit ?? "",
  );
  if (graph.log && !origin && graph.xUnit === "V/V") {
    xt.forEach((x, i) => {
      const exponent = Math.log10(x);
      if (Number.isInteger(exponent))
        xLabels[i] =
          exponent === 0
            ? "1"
            : exponent === 1
              ? "10"
              : "10" +
                String(exponent).replace(/[-0-9]/g, (d) =>
                  d === "-" ? "⁻" : "⁰¹²³⁴⁵⁶⁷⁸⁹"[+d],
                );
    });
  }
  // Very short windows may still have many significant digits. Move a
  // terminal label inboard and suppress only the labels that would collide.
  let edge = -Infinity;
  const xLabelAt = xt.map((v, i) => {
    const hw = labelWidth(xLabels[i]) / 2;
    const position = clamp(X(v), hw + 3, w - hw - 5);
    if (position - hw < edge + 7) return null;
    edge = position + hw;
    return position;
  });
  // Place captions in one coordinate space. A horizontal guide can be close to
  // a vertical one, or to another guide (10%, 50%, 90% on short traces).
  // Slide its text along the line instead of pointing at the wrong value.
  type Caption = { x: number; y: number; width: number };
  const markerLabels: (Caption | undefined)[] = [];
  const occupied: Caption[] = [];
  const place = (i: number, x: number, y: number, width: number) => {
    if (
      x - width / 2 < left - 0.5 ||
      x + width / 2 > right + 0.5 ||
      occupied.some(
        (other) =>
          Math.abs(other.y - y) < 15 &&
          Math.abs(other.x - x) < (width + other.width) / 2,
      )
    )
      return false;
    markerLabels[i] = { x, y, width };
    occupied.push(markerLabels[i]);
    return true;
  };
  markers.forEach((m, i) => {
    if (m.x === undefined) return;
    const xx = X(m.x),
      width = Math.max(38, labelWidth(m.label) + 12);
    if (!finite(xx) || xx < left - 1 || xx > right + 1) return;
    const mid = clamp(xx, left + width / 2, right - width / 2);
    if (!place(i, mid, top - 5, width)) place(i, mid, top + 11, width);
  });
  markers.forEach((m, i) => {
    if (m.x !== undefined || m.y === undefined) return;
    const yy = Y(m.y),
      width = labelWidth(m.label) + 10;
    if (!finite(yy) || yy < top - 1 || yy > bottom + 1) return;
    const baseline = clamp(yy + 4, Math.max(12, top + 3), bottom + 3);
    for (let mid = right - width / 2; mid >= left + width / 2; mid -= width)
      if (place(i, mid, baseline, width)) break;
  });
  const path = (arr: number[], line: Trace) => {
    const s: string[] = [];
    let last = -1;
    for (let j = 0; j < arr.length; j++) {
      const x = X(arr[j]),
        y = Y(line.y[j]);
      if (!finite(x + y)) {
        last = -1;
        continue;
      }
      if (last === -1) s.push("M" + round(x) + "," + round(y));
      else if (line.step) s.push("H" + round(x) + "V" + round(y));
      else s.push("L" + round(x) + "," + round(y));
      last = j;
    }
    return s.join("");
  };
  const series = all
    .flatMap((g, a) =>
      g.lines.map((line, i) => ({
        d: path(line.x ?? g.x, line),
        selected: active(g, line, i),
        line,
        points: line.dots
          ? (line.x ?? g.x)
              .map((v, j) => [X(v), Y(line.y[j])])
              .filter(([x, y]) => finite(x + y))
          : [],
        i,
        ref: a === 1,
      })),
    )
    .reverse();
  return {
    left,
    right,
    top,
    bottom,
    X,
    Y,
    invX,
    invY,
    xt,
    yt,
    xLabels,
    xLabelAt,
    yLabels,
    lanes,
    logY,
    series,
    markers,
    markerLabels,
  };
}
