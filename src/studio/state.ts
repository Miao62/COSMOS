import type { Params, Graph, Control, Lesson } from "./types";
import { fmt } from "./types";
import { parseEntry, nearest } from "../spectral/interaction";
import { clamp } from "../device/physics";

export type Saved = {
  name: string;
  p: Params;
  origin?: string;
  preset?: boolean;
};
export type Session = {
  p: Params;
  past: Params[];
  future: Params[];
  batch?: number;
  focus?: string;
  a?: Saved;
  b?: Saved;
  compare?: "a" | "b" | "last" | "off";
  copies: Saved[];
  plot?: string;
  view?: string;
  cursors: Record<string, number>;
  linked?: string;
};
export const createSession = (lesson: Lesson): Session => ({
  p: { ...lesson.initial },
  ...(lesson.presets
    ? {
        a: {
          name: lesson.title + " · A",
          preset: true,
          p: { ...lesson.initial, ...lesson.presets[0] },
        },
        b: {
          name: lesson.title + " · B",
          preset: true,
          p: { ...lesson.initial, ...lesson.presets[1] },
        },
        // A preset is available for comparison, but a fresh screen should
        // contain only the current design. The first edit supplies a baseline.
      }
    : {}),
  past: [],
  future: [],
  copies: [],
  cursors: {},
});
export const adjust = (lesson: Lesson, p: Params, change: Params) =>
  lesson.adjust ? lesson.adjust(p, change) : { ...p, ...change };
export const same = (a: Params, b: Params) =>
  Object.keys(a).length === Object.keys(b).length &&
  Object.keys(a).every((k) => Object.is(a[k], b[k]));
export function editSession(
  s: Session,
  p: Params,
  batch?: number,
  replace = false,
): Session {
  if (same(p, s.p)) return s;
  const grouped = batch !== undefined && s.batch === batch;
  return {
    ...s,
    p,
    batch,
    past: grouped ? s.past : [...s.past.slice(-39), s.p],
    future: [],
    ...(replace
      ? {
          cursors: {},
          focus: "",
          plot: undefined,
          view: undefined,
          linked: undefined,
        }
      : {}),
    compare:
      s.compare === "off" || s.compare === "a" || s.compare === "b"
        ? s.compare
        : "last",
  };
}
export function travelSession(s: Session, redo = false): Session {
  const source = redo ? s.future : s.past;
  if (!source.length) return s;
  return {
    ...s,
    p: source.at(-1)!,
    batch: undefined,
    focus: "",
    linked: undefined,
    past: redo ? [...s.past, s.p] : source.slice(0, -1),
    future: redo ? source.slice(0, -1) : [...s.future, s.p],
  };
}
export function importSession(
  s: Session,
  p: Params,
  name: string,
  origin: string,
): Session {
  const entry = { name, p, origin };
  // A transfer always keeps a named return point in the receiving experiment.
  const preserve = !s.copies.some((v) => same(v.p, s.p));
  const copies = [
    entry,
    ...(preserve ? [{ name: s.linked ?? "接收前的设计", p: s.p }] : []),
    ...s.copies,
  ].slice(0, 48);
  return { ...editSession(s, p, undefined, true), copies, linked: name };
}
export function cursorIndex(q: Graph | undefined, x: number | undefined) {
  return q?.x.length
    ? nearest(q.x, x ?? q.cursor ?? q.x[Math.floor(q.x.length / 2)])
    : 0;
}
// A physical edge may lie between samples. Seek strictly by sample index,
// so either direction advances past the same event even with sparse data.
export function eventIndex(g: Graph, index: number, dir: number) {
  const end = g.x.length - 1;
  if (end <= 0) return 0;
  if (!g.events?.length)
    return (index + (dir > 0 ? 1 : -1) + g.x.length) % g.x.length;
  const stops = [
    ...new Set([
      0,
      ...g.events.filter(Number.isFinite).map((x) => cursorIndex(g, x)),
      end,
    ]),
  ].sort((a, b) => a - b);
  return dir > 0
    ? (stops.find((i) => i > index) ?? 0)
    : (stops.reverse().find((i) => i < index) ?? end);
}
export function pickByKey(g: Graph, i: number) {
  const x = g.x[i];
  if (x === undefined) return;
  const y = g.keyboardY ?? g.lines[0]?.y[i];
  const patch = g.pick?.(x, Number.isFinite(y) ? y : 0, i);
  return g.key ? { ...patch, [g.key]: x } : patch;
}
export function display(
  value: string | number | null | undefined,
  unit = "",
  digits = 4,
) {
  if (value == null) return "—";
  if (typeof value === "string") return value;
  if (!Number.isFinite(value)) return fmt(value);
  if (
    [
      "%",
      "倍",
      "bit",
      "V/V",
      "dB",
      "°",
      "K",
      "°C",
      "A/A",
      "T",
      "V⁻¹",
      "格",
      "级",
      "个",
      "τ",
      "ps",
      "ns",
      "MHz",
      "mm²",
      "dB/dec",
      "×",
      "V/μs",
      "V/µs",
      "℃",
      "FO4",
      "周期",
      "次",
      "步",
      "Hz/V",
      "V/K",
      "σ",
    ].includes(unit)
  )
    return Number(value.toPrecision(digits)) + " " + unit;
  return fmt(value, unit, digits);
}
export function inputFormat(value: number, c: Control) {
  const unit = c.unit || "";
  const printed = display(value, unit).split(" ").slice(1).join(" ");
  const scale = parseEntry("1", unit, printed);
  return Number.isFinite(scale) && scale > 0
    ? { unit: printed, value: String(Number((value / scale).toPrecision(12))) }
    : { unit, value: String(Number(value.toPrecision(12))) };
}
// Error budgets remain dimensionless fractions in the circuit model. Use
// the same visible unit for editing, slider feedback, validation and limits.
export function controlText(v: number | undefined, c: Control, digits = 5) {
  return c.percent && v != null
    ? display(v * 100, "%", digits)
    : display(v, c.unit, digits);
}
export function editorFormat(v: number, c: Control) {
  return c.percent
    ? { value: String(Number((v * 100).toPrecision(12))), unit: "%" }
    : inputFormat(v, c);
}
export function parseControl(text: string, c: Control, shown: string) {
  const v = c.percent
    ? parseEntry(text.trim().replace(/％$/, "%"), "%", "%") / 100
    : parseEntry(text, c.unit ?? "", shown);
  return validateValue(v, c);
}
export function validateValue(value: number, c: Control) {
  const min = c.min ?? -Infinity,
    max = c.max ?? Infinity;
  if (
    !Number.isFinite(value) ||
    value < min - Math.abs(min) * 1e-10 ||
    value > max + Math.abs(max) * 1e-10
  )
    return null;
  return clamp(value, min, max);
}
export function snap(value: number, c: Control) {
  const { min = 0, max = 1, step } = c;
  return Number(
    clamp(
      step ? min + Math.round((value - min) / step) * step : value,
      min,
      max,
    ).toPrecision(12),
  );
}
export function toSlider(v: number, c: Control) {
  const { min = 0, max = 1, log } = c;
  if (max <= min) return 0;
  return clamp(
    log && min > 0
      ? Math.log(Math.max(min, v) / min) / Math.log(max / min)
      : (v - min) / (max - min),
    0,
    1,
  );
}
export function fromSlider(t: number, c: Control) {
  const { min = 0, max = 1, log } = c;
  const value = log && min > 0 ? min * (max / min) ** t : min + t * (max - min);
  return snap(value, c);
}

// One immutable electrical design per family, separate view/cursor state per lesson.
// Defaults belonging to a lesson opened later fill missing fields only. They cannot
// overwrite device values or compensation chosen in another chapter.
type ViewState = Pick<Session, "plot" | "focus" | "view" | "cursors">;
export type Bank = Record<
  string,
  Session & { views?: Record<string, ViewState> }
>;
export const sessionKey = (l: Lesson) => (l.share ? "@" + l.share : l.id);
function hydrate(l: Lesson, p: Params) {
  for (const k in l.initial)
    if (!Object.hasOwn(p, k)) return { ...l.initial, ...p };
  return p;
}
export function readLesson(bank: Bank, l: Lesson): Session {
  const stored = bank[sessionKey(l)];
  if (!stored) return createSession(l);
  if (!l.share) return stored;
  const saved = (e: Saved): Saved => {
    const p = hydrate(l, e.p);
    return p === e.p ? e : { ...e, p };
  };
  const { views, ...s } = stored;
  const here = views?.[l.id];
  return {
    ...s,
    p: hydrate(l, s.p),
    a: s.a && saved(s.a),
    b: s.b && saved(s.b),
    copies: s.copies.map(saved),
    past: s.past.map((p) => hydrate(l, p)),
    future: s.future.map((p) => hydrate(l, p)),
    focus: here?.focus,
    view: here?.view,
    plot: here?.plot,
    cursors: here?.cursors ?? {},
  };
}
export function putLesson(bank: Bank, l: Lesson, s: Session): Bank {
  const key = sessionKey(l);
  if (!l.share) return { ...bank, [key]: s };
  const { focus, view, plot, cursors } = s;
  const views = { ...bank[key]?.views, [l.id]: { focus, view, plot, cursors } };
  return { ...bank, [key]: { ...s, views } };
}

// Match the ordinate on the segment actually drawn at a shared cursor. Explicit
// x arrays can have unrelated sample counts. Do not bridge missing data or
// extrapolate a response. Parametric loci turn off the shared legend entirely.
export function probeValue(
  g: Graph,
  line: Graph["lines"][number] | undefined,
  index: number,
) {
  if (!line) return NaN;
  if (!line.x || g.legend === false || line.x === g.x)
    return line.y[index] ?? NaN;
  const v = g.x[index],
    xs = line.x,
    ys = line.y;
  if (!Number.isFinite(v) || !xs.length || v < xs[0] || v > xs[xs.length - 1])
    return NaN;
  const n = nearest(xs, v);
  if (v === xs[n]) return ys[n] ?? NaN;
  const left = xs[n] < v ? n : n - 1,
    right = left + 1;
  if (!Number.isFinite(ys[left]) || !Number.isFinite(ys[right])) return NaN;
  if (line.step) return ys[left];
  const scale = (x: number) => (g.log ? Math.log(x) : x);
  const t = (scale(v) - scale(xs[left])) / (scale(xs[right]) - scale(xs[left]));
  return ys[left] + (ys[right] - ys[left]) * t;
}

// A course control has a preferred range, not a replacement for an inherited
// electrical value. Keep the expanded scale fixed during a continuous gesture.
// Round outwards on the original lattice so shared values remain reachable.
export function sharedScale(
  c: Control,
  value: number,
  anchor = value,
): Control {
  if (
    c.min == null ||
    c.max == null ||
    c.min === c.max ||
    c.disabled ||
    ![value, anchor, c.min, c.max].every(Number.isFinite)
  )
    return c;
  if (validateValue(value, c) !== null && validateValue(anchor, c) !== null)
    return c;
  const low = Math.min(value, anchor, c.min),
    high = Math.max(value, anchor, c.max);
  const step = c.step;
  const floor = step
    ? c.min + Math.floor((low - c.min) / step + 1e-10) * step
    : low;
  const ceil = step
    ? c.min + Math.ceil((high - c.min) / step - 1e-10) * step
    : high;
  const min = floor < 0 && low >= 0 ? low : Number(floor.toPrecision(14)),
    max = Number(ceil.toPrecision(14));
  return { ...c, min, max, log: !!c.log && min > 0 };
}
