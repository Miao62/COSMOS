import { init, initialPatches, type Plot } from "./catalog";
import type { FrequencyPatch, Params } from "./frequency";
import { convert, pairs, type TwoPortNetwork } from "./feedback";
import { eng, TAU, abs, type Complex } from "./math";

export interface Design {
  p: Params;
  ps: FrequencyPatch[];
  sel: number;
  modes: Record<string, Params>;
}
export type History = {
  past: Design[];
  now: Design;
  future: Design[];
  batch?: number;
};
export const createDesign = (id: string): Design => ({
  p: init(id),
  ps: id === "pz" ? initialPatches() : [],
  sel: 0,
  modes: {},
});
export const start = (id: string): History => ({
  past: [],
  now: createDesign(id),
  future: [],
});
export function record(h: History, d: Design, batch?: number): History {
  if (d === h.now) return h;
  const past =
    batch !== undefined && batch === h.batch
      ? h.past
      : [...h.past.slice(-49), h.now];
  return { past, now: d, future: [], batch };
}
export function travel(h: History, redo: boolean): History {
  const from = redo ? h.future : h.past,
    to = redo ? h.past : h.future;
  if (!from.length) return h;
  const prev = from.slice(0, -1),
    next = to.concat(h.now);
  return {
    now: from.at(-1)!,
    past: redo ? next : prev,
    future: redo ? prev : next,
  };
}
export function parameter(d: Design, k: string, v: number): Design | null {
  const { p } = d;
  if (p[k] === v) return d;
  let modes = d.modes;
  const next = { ...p, [k]: v };
  if (k === "sense" || k === "ret") {
    // Each topology uses physically different units, so never reinterpret the previous port values.
    const key = (s: Params) => "port" + s.sense + s.ret;
    modes = { ...modes, [key(p)]: { a: p.a, b: p.b, x: p.x } };
    Object.assign(
      next,
      modes[key(next)] ?? {
        a: next.sense === next.ret ? 1000 : next.sense ? 0.002 : 1e4,
        b: next.sense === next.ret ? 0.1 : next.sense ? 5000 : 0.001,
        x: next.ret ? 1e-6 : 0.02,
      },
    );
  }
  if (k === "injection") {
    modes = { ...modes, ["test" + p.injection]: { x: p.x } };
    next.x = modes["test" + v]?.x ?? (v ? 1e-6 : 0.02);
  }
  if (k === "bias") {
    if (v) next.id = (p.gm * p.ov) / 2;
    else next.gm = (2 * p.id) / p.ov;
  }
  if (k === "basis") {
    const types = Object.keys(pairs) as TwoPortNetwork["type"][];
    const m = convert(
      { type: types[p.basis], m: [p.m11, p.m12, p.m21, p.m22] },
      types[v],
    );
    if (!m || !m.every(Number.isFinite)) return null;
    [next.m11, next.m12, next.m21, next.m22] = m;
  }
  return { p: next, ps: d.ps, sel: d.sel, modes };
}

const scales: Record<string, number> = {
  a: 1e-18,
  f: 1e-15,
  p: 1e-12,
  n: 1e-9,
  u: 1e-6,
  µ: 1e-6,
  μ: 1e-6,
  m: 1e-3,
  k: 1e3,
  K: 1e3,
  M: 1e6,
  G: 1e9,
  T: 1e12,
};
function multiplier(s: string, u: string) {
  const suffix = s.replace(/ohms?|欧姆?/gi, "Ω").replace(/hz/gi, "Hz");
  if (suffix === u) return 1;
  if (!u || ["K", "V/V", "A/A"].includes(u)) return NaN;
  if (suffix.length > 1 && suffix.slice(1) !== u) return NaN;
  return scales[suffix[0]] ?? NaN;
}
// Plain numbers use the unit beside the editor. Explicit units or exponent notation override it.
export function parseEntry(s: string, u: string, shown: string) {
  const m = s
    .trim()
    .replace("−", "-")
    .match(/^([+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?)\s*(\S*)$/);
  if (!m) return NaN;
  const scale = m[2]
    ? multiplier(m[2], u)
    : /[eE]/.test(m[1])
      ? 1
      : multiplier(shown, u);
  return Number((Number(m[1]) * scale).toPrecision(15));
}
export function editingValue(v: number, u: string) {
  const shown = eng(v, u).split(" ")[1] ?? "";
  return {
    shown,
    draft: String(Number((v / multiplier(shown, u)).toPrecision(14))),
  };
}
export function nearest(x: number[], v: number) {
  let a = 0,
    b = x.length - 1;
  while (b - a > 1) {
    const j = (a + b) >> 1;
    if (x[j] > v) b = j;
    else a = j;
  }
  return Math.abs(x[a] - v) <= Math.abs(x[b] - v) ? a : b;
}
export const axis = (q?: Plot) =>
  !q || q.log || q.xunit === "Hz" ? "Hz" : q.title + " " + q.xunit;
export function dragFrequency(root: Complex, dx: number) {
  // Offset relative to the selected glyph preserves damping and avoids a jump when clicking off-centre.
  const x = Math.abs(root.re) / TAU;
  if (!x) return 0;
  const target = (x + 1) * 10 ** ((dx * (root.re < 0 ? -1 : 1)) / 16) - 1;
  return Math.min(1e12, Math.max(1, (target * abs(root)) / Math.abs(root.re)));
}
export function thumb(v: number, min: number, max: number, step?: number) {
  const z = min || max * 1e-7;
  if (min === -1e6)
    return 0.5 + (0.5 * Math.asinh(v / 1e-4)) / Math.asinh(max / 1e-4);
  if (step) return (v - min) / (max - min);
  if (v <= 0) return 0;
  return Math.max(
    0,
    (min ? 0 : 0.025) +
      ((min ? 1 : 0.975) * Math.log(v / z)) / Math.log(max / z),
  );
}
export function sliderValue(
  t: number,
  min: number,
  max: number,
  step?: number,
) {
  if (t <= 0) return min;
  if (t >= 1) return max;
  if (min === -1e6)
    return Number(
      (1e-4 * Math.sinh((2 * t - 1) * Math.asinh(max / 1e-4))).toPrecision(6),
    );
  const z = min || max * 1e-7;
  const v = step
    ? Math.round((min + (max - min) * t) / step) * step
    : min
      ? z * (max / z) ** t
      : t < 0.025
        ? 0
        : z * (max / z) ** ((t - 0.025) / 0.975);
  return Math.max(min, Math.min(max, Number(v.toPrecision(6))));
}

/** Same interpolation used by the plot path, including a logarithmic frequency axis. */
export function onCurve(q: Plot, y: number[], v: number) {
  const xs = q.x;
  if (v < xs[0] || v > xs.at(-1)!) return NaN;
  const i = nearest(xs, v);
  if (xs[i] === v) return y[i];
  const a = xs[i] > v ? i - 1 : i,
    b = a + 1;
  if (!Number.isFinite(y[a] + y[b])) return y[i];
  const fn = q.log ? Math.log : (x: number) => x;
  const t = (fn(v) - fn(xs[a])) / (fn(xs[b]) - fn(xs[a]));
  return y[a] + (y[b] - y[a]) * t;
}


// One prefix per vertical axis. The probe still uses the underlying SI value.
export function scopeScale(a:number,b:number,unit:string){
 const magnitude=Math.max(Math.abs(a),Math.abs(b))
 if(!["A","V","Ω","S","s","Hz","F","W","V/√Hz","A/√Hz"].includes(unit)||!Number.isFinite(magnitude)||!magnitude)return {divisor:1,title:unit}
 const power=Math.min(4,Math.max(-6,Math.floor((Math.log10(magnitude)+1e-10)/3)))
 const prefix=["a","f","p","n","µ","m","","k","M","G","T"][power+6]
 return {divisor:1000**power,title:prefix+unit}
}
