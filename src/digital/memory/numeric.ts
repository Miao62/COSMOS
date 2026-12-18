/** SI core. Physical timing and sample positions never depend on playback. */
export function positive(...args: number[]) {
  if (args.some((x) => !(x > 0 && Number.isFinite(x))))
    throw new RangeError("电压、元件值及步长应为有限正数");
}
export function nonnegative(...args: number[]) {
  if (args.some((x) => !(x >= 0 && Number.isFinite(x))))
    throw new RangeError("时间、强度和电容不得为负或非数值");
}
export function finite(...args: number[]) {
  if (args.some((x) => !Number.isFinite(x)))
    throw new RangeError("请检查初值和单位");
}
export const linear = (a: number, b: number, n = 201) =>
  Array.from({ length: n }, (_, k) => a + (b - a) * (k / (n - 1)));
/** Include both sides of a switching event, even for very short pulses. */
export function times(...sets: number[][]) {
  return [...new Set(sets.flat().filter(Number.isFinite))].sort(
    (a, b) => a - b,
  );
}
export const rc = (v: number, end: number, t: number, tau: number) =>
  end + (v - end) * Math.exp(-t / tau);
export function crossing(
  t0: number,
  t1: number,
  v0: number,
  v1: number,
  goal: number,
) {
  if (v1 === v0) return v1 === goal ? t0 : NaN;
  return t0 + ((t1 - t0) * (goal - v0)) / (v1 - v0);
}
export function digital(v: number, rail: number) {
  return !Number.isFinite(v) || !(rail > 0)
    ? "X"
    : v <= 0.3 * rail
      ? "0"
      : v >= 0.7 * rail
        ? "1"
        : "X";
}
