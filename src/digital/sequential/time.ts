/** Seconds throughout. Close binary roundoff at an edge without losing narrow pulses. */
export const ps = 1e-12,
  ns = 1e-9,
  ms = 1e-3,
  fF = 1e-15,
  pA = 1e-12;
export function snap(t: number) {
  return Math.abs(t) < 1e-21 ? 0 : t;
}
export const reached = (t: number, edge: number) => snap(t - edge) >= 0;
export function events(...times: number[]) {
  return times
    .filter(Number.isFinite)
    .sort((a, b) => a - b)
    .filter((v, j, a) => !j || snap(v - a[j - 1]) > 0);
}
export function timeline(
  t0: number,
  t1: number,
  count: number,
  ...extra: number[]
) {
  if (!(t1 > t0 && count >= 2)) throw new RangeError("时间轴范围或样本数无效");
  // Prioritize the exact event over the adjacent uniform sample.
  const edges = events(...extra, t0, t1).filter((t) => t >= t0 && t <= t1);
  return events(
    ...Array.from(
      { length: count - 1 },
      (_, i) => t0 + (t1 - t0) * ((i + 1) / count),
    ).filter((t) => edges.every((e) => Math.abs(t - e) > 1e-21)),
    ...edges,
  );
}
export function requireNonnegative(...values: number[]) {
  if (values.some((v) => !(Number.isFinite(v) && v >= 0)))
    throw new RangeError("需使用非负有限数值");
}
export function requirePositive(...values: number[]) {
  if (values.some((v) => !(Number.isFinite(v) && v > 0)))
    throw new RangeError("电容、电阻、电源、时间等参数必须大于零");
}
export function level(
  v: number,
  vdd: number,
  low = vdd / 3,
  high = (2 * vdd) / 3,
) {
  return v >= high ? "1" : v <= low ? "0" : "X";
}
export function atIndex(xs: number[], t: number) {
  let lo = 0,
    hi = xs.length;
  while (hi - lo > 1) {
    const m = (lo + hi) >> 1;
    if (xs[m] <= t) lo = m;
    else hi = m;
  }
  return lo;
}
