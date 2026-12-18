// Axes are views of the visible samples. In particular, do not scale a small
// residual against a hidden source, or a thermal spectrum against an arbitrary
// ±0.5 interval. A missing transfer is not a measured zero.
export function extent(
  series: readonly (readonly number[])[],
  includeZero = false,
) {
  let lo = Infinity,
    hi = -Infinity;
  for (const ys of series)
    for (const y of ys) {
      if (!Number.isFinite(y)) continue;
      lo = Math.min(lo, y);
      hi = Math.max(hi, y);
    }
  if (!Number.isFinite(lo)) return null;
  if (includeZero) {
    lo = Math.min(0, lo);
    hi = Math.max(0, hi);
  }
  const magnitude = Math.max(Math.abs(lo), Math.abs(hi));
  if (hi - lo <= 1e-10 * magnitude) {
    const pad = magnitude ? magnitude * 0.05 : 1;
    lo -= pad;
    hi += pad;
  }
  return { lo, hi };
}

// Use the fewest significant digits that still distinguish the grid lines.
// The units (including the SI prefix, when present) belong to the axis.
export function verticalGrid(
  lo: number,
  hi: number,
  height: number,
  divisor = 1,
) {
  const count = height < 37 ? 1 : height < 75 ? 2 : 4;
  const span = hi - lo,
    step = span / count;
  const ticks = Array.from({ length: count + 1 }, (_, i) => {
    const v = lo + step * i;
    return Math.abs(v) < step * 1e-5 ? 0 : v;
  });
  let digits = 3;
  for (; digits < 14; digits++) {
    if (
      ticks.every(
        (v) =>
          Math.abs(Number((v / divisor).toPrecision(digits)) * divisor - v) <
          step * 0.025,
      )
    )
      break;
  }
  return ticks.map((value) => {
    const v = value / divisor;
    const short = String(Number(v.toPrecision(digits)));
    const compact = v
      .toExponential(digits - 1)
      .replace(/\.?0+e/, "e")
      .replace("e+", "e");
    return { value, text: short.length <= compact.length ? short : compact };
  });
}

type Named = { name: string };
// Two panels in a Bode plot describe the same series. In a dual-measurement
// plot (e.g. CMRR and tail impedance) each observable can be isolated by itself.
export function traceGroups(lines: Named[], bottom?: Named[]) {
  const paired =
    !!bottom &&
    lines.length === bottom.length &&
    lines.every((t, i) => t.name === bottom[i].name);
  const labels = lines.map((t) => t.name);
  const secondary = bottom?.map((t, i) => {
    if (paired) return i;
    // Disambiguate e.g. the two different open-loop port currents.
    if (labels.includes(t.name)) {
      const index = labels.indexOf(t.name);
      labels[index] += " · 上";
      labels.push(t.name + " · 下");
    } else labels.push(t.name);
    return labels.length - 1;
  });
  return { labels, primary: lines.map((_, i) => i), secondary };
}

// A linear plot can be sampled on a logarithmic grid (power trade-off).
// Place ticks in physical coordinates, independent of sample density.
export function linearTicks(lo: number, hi: number, width: number) {
  if (!(hi > lo)) return [lo];
  const count = Math.max(2, Math.min(6, Math.floor(width / 90)));
  const delta = (hi - lo) / count;
  const power = 10 ** Math.floor(Math.log10(delta));
  const step =
    power * ([1, 2, 2.5, 5, 10].find((n) => n * power >= delta) ?? 10);
  const first = Math.ceil(lo / step - 1e-10);
  const end = Math.floor(hi / step + 1e-10);
  if (end <= first) return [lo, hi];
  return Array.from({ length: end - first + 1 }, (_, j) => (first + j) * step);
}

// Fractional cell coordinates retain the exact slider position. Do not pin
// an out-of-range bias to the closest edge of a logarithmic heat map.
export function logCell(value: number, grid: number[], reverse = false) {
  const lo = grid[0],
    hi = grid[grid.length - 1];
  if (!(value >= lo && value <= hi && lo > 0 && hi > lo)) return null;
  const column = (Math.log(value / lo) / Math.log(hi / lo)) * (grid.length - 1);
  const pos = reverse ? grid.length - 1 - column : column;
  const index = Math.round(pos);
  return { index, percent: 50 + (pos - index) * 100 };
}
