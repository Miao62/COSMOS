export function requireRange(
  label: string,
  value: number,
  min: number,
  max = Number.MAX_VALUE,
) {
  if (!Number.isFinite(value) || value < min || value > max)
    throw new RangeError(label + " 超出模型范围");
  return value;
}
export function positive(label: string, value: number) {
  return requireRange(label, value, Number.MIN_VALUE);
}
export function count(label: string, n: number, limit: number) {
  if (!Number.isInteger(n)) throw new RangeError(label + " 必须为整数");
  return requireRange(label, n, 1, limit);
}
export const samples = (a: number, b: number, n: number) =>
  Array.from({ length: n }, (_, i) =>
    i === n - 1 ? b : a + (b - a) * (i / (n - 1)),
  );
export function ordered(xs: number[]) {
  return [...new Set(xs.filter(Number.isFinite))].sort((a, b) => a - b);
}
export function interpolate(xs: number[], ys: number[], x: number) {
  if (!xs.length || x < xs[0] || x > xs[xs.length - 1]) return NaN;
  let a = 0,
    b = xs.length - 1;
  while (b - a > 1) {
    const mid = (a + b) >> 1;
    if (xs[mid] <= x) a = mid;
    else b = mid;
  }
  if (xs[a] === x) return ys[a];
  if (xs[b] === x) return ys[b];
  return ys[a] + (ys[b] - ys[a]) * ((x - xs[a]) / (xs[b] - xs[a]));
}
