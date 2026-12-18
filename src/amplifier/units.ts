import { engineering } from "../device/notation";
export function fmt(v: number | null, u = "") {
  if (v === null || Number.isNaN(v)) return "—";
  if (!Number.isFinite(v)) return (v < 0 ? "−" : "") + "∞" + (u ? " " + u : "");
  if (!u || u === "dB" || u === "%" || u === "V/V")
    return Number(v.toPrecision(4)) + (u ? " " + u : "");
  if (v && Math.abs(v) < 1e-9) return v.toExponential(2) + " " + u;
  return engineering(v, u);
}
export const db = (v: number | null) =>
  v === null ? null : 20 * Math.log10(Math.abs(v));
export const fromLog = (t: number, min: number, max: number) =>
  min * (max / min) ** t;
export const toLog = (v: number, min: number, max: number) =>
  Math.log(v / min) / Math.log(max / min);
