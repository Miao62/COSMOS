import type { Device, Point, Variable } from "./physics";
export type Metric = "id" | "gm" | "ro" | "gain";
export const regionNames = {
  cutoff: "截止区",
  triode: "线性区",
  saturation: "饱和区",
};
export const demoNames = {
  formation: "沟道形成",
  pinch: "夹断过程",
  scaling: "拉宽 W",
  efficiency: "恒流降 VOV",
};
export function labels(p: Device) {
  const n = p.polarity === "NMOS";
  return {
    gate: n ? "VGS" : "VSG",
    drain: n ? "VDS" : "VSD",
    body: n ? "VSB" : "VBS",
    width: "W",
    length: "L",
    threshold: n ? "VTH" : "|VTP|",
    overdrive: "VOV",
    mobility: "μCox(300 K)",
    muEff: "μCox(T)",
    vth0: "|VTH0|",
    lambda: "λ",
    gamma: "γ",
    temperature: "T",
  } satisfies Record<Variable, string>;
}
export const units: Record<Variable, string> = {
  gate: "V",
  drain: "V",
  body: "V",
  width: "μm",
  length: "μm",
  threshold: "V",
  overdrive: "V",
  vth0: "V",
  mobility: "μA/V²",
  muEff: "μA/V²",
  lambda: "V⁻¹",
  gamma: "V½",
  temperature: "K",
};
export const steps: Record<Variable, number> = {
  gate: 0.005,
  drain: 0.005,
  body: 0.004,
  width: 0.04,
  length: 0.01,
  threshold: 0.002,
  overdrive: 0.005,
  vth0: 0.002,
  mobility: 1,
  muEff: 1,
  lambda: 0.0006,
  gamma: 0.002,
  temperature: 0.4,
};
export const digits = (k: Variable) =>
  k === "temperature" || k === "mobility" || k === "muEff"
    ? 1
    : k === "lambda"
      ? 3
      : 2;
export function engineering(n: number | null, unit: string) {
  if (n === null) return "—";
  if (!Number.isFinite(n)) return "∞" + (unit ? " " + unit : "");
  if (!unit) return Number(n.toPrecision(3)).toString();
  const v = Math.abs(n);
  const [m, s] =
    v === 0
      ? ([1, ""] as const)
      : v >= 1e9
        ? ([1e9, "G"] as const)
        : v >= 1e6
          ? ([1e6, "M"] as const)
          : v >= 1e3
            ? ([1e3, "k"] as const)
            : v >= 1
              ? ([1, ""] as const)
              : v >= 1e-3
                ? ([1e-3, "m"] as const)
                : v >= 1e-6
                  ? ([1e-6, "μ"] as const)
                  : ([1e-9, "n"] as const);
  return Number((n / m).toPrecision(3)) + " " + s + unit;
}
export function metricText(m: Metric, o: Point) {
  return engineering(o[m], { id: "A", gm: "S", ro: "Ω", gain: "" }[m]);
}
export function derived(m: Metric, p: Device, o: Point) {
  const { drain } = labels(p),
    v = drain === "VDS" ? "Vᴅꜱ" : "Vꜱᴅ";
  const d = p.polarity === "NMOS" ? "Iᴅ" : "|Iᴅ|";
  if (m === "id") {
    const expr =
      o.region === "cutoff"
        ? "0"
        : o.region === "triode"
          ? "K (VOV·" + v + " − " + v + "²/2)"
          : "½ K VOV²" + (p.clm ? " (1 + λ·" + v + ")" : "");
    return d + " = " + expr + "   ·   K = μCox W/L";
  }
  if (m === "gm")
    return o.region === "cutoff"
      ? "gₘ = 0"
      : o.region === "triode"
        ? "gₘ = K · " + v
        : "gₘ = 2|Iᴅ| / VOV";
  if (m === "ro")
    return o.region === "cutoff"
      ? "rₒ = ∞"
      : o.region === "triode"
        ? "rₒ = 1 / [K (VOV − " + v + ")]"
        : p.clm && p.lambda > 0
          ? "rₒ = (1 + λ·" + v + ") / (λ·|Iᴅ|)"
          : "gᴅꜱ = 0   ·   rₒ = ∞";
  return "gₘrₒ = gₘ / gᴅꜱ" + (o.gain === null ? "   ·   工作点增益未定义" : "");
}
