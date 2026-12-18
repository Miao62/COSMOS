import type { ReactNode } from "react";
export type Params = Record<string, number>;
export type Datum = number | string | null;
export type Metric = [
  label: string,
  value: Datum,
  unit?: string,
  focus?: string,
  condition?: "ok" | "warn" | "bad",
];
export type Patch = Params | ((p: Params) => Params);
export type Control = {
  key: string;
  label: string;
  unit?: string;
  min?: number;
  max?: number;
  step?: number;
  log?: boolean;
  choices?: string[];
  toggle?: boolean;
  group?: string;
  disabled?: boolean;
  defaultValue?: number;
  hint?: string;
  percent?: boolean;
  focus?: string;
  advanced?: boolean;
};
export type Transfer = {
  focus?: string;
  target: string;
  project?: import("../core/types").Project;
  values: Params;
  name?: string;
  note?: string;
};
export type Action = {
  label: string;
  set?: Patch;
  send?: Transfer;
  active?: boolean;
  disabled?: boolean;
  title?: string;
  focus?: string;
  plot?: string;
  cursor?: number;
};
export type Trace = {
  label: string;
  y: number[];
  color?: string;
  dash?: boolean;
  focus?: string;
  step?: boolean;
  offset?: number;
  dots?: boolean;
  hideCursor?: boolean;
  x?: number[];
};
export type Marker = {
  x?: number;
  y?: number;
  label: string;
  color?: string;
  key?: string;
  focus?: string;
};
export type Graph = {
  kind?: "bode" | "plane" | "path";
  // In a state plane the two axes are physically comparable. A square
  // noise-margin box must stay square at every viewport size.
  plane?: { axes: [string, string]; readings: Metric[] };
  render?: (ctx: Ctx, baseline?: Graph, baselineName?: string) => ReactNode;
  title: string;
  x: number[];
  unit: string;
  xUnit?: string;
  origin?: number;
  lines: Trace[];
  log?: boolean;
  logY?: boolean;
  // Optional identity of an analytic curve with movable extra probe samples.
  curveKey?: string | number;
  markers?: Marker[];
  bands?: { from: number; to: number; label?: string; color?: string }[];
  yMin?: number;
  yMax?: number;
  cursor?: number;
  key?: string;
  play?: boolean;
  events?: number[];
  // Vertical coordinate to retain when an arrow key moves a 2D pick along x.
  keyboardY?: number;
  pick?: (x: number, y: number, index: number) => Params | void;
  caption?: string;
  legend?: boolean;
};
export type Ctx = {
  p: Params;
  set: (patch: Patch) => void;
  focus: string;
  select: (id: string) => void;
  plot: string;
  index: number;
  x: number;
  at: (label: string) => number;
  seek: (x: number, plot?: string) => void;
  cursor?: (plot: string) => number | undefined;
  view: string;
  send: (t: Transfer) => void;
};
export type Model = {
  metrics: Metric[];
  plots: Graph[];
  controls: Control[];
  actions?: Action[];
  links?: Action[];
  warning?: string;
  prompt?: { text: string; primary: string };
  model?: string;
  formula: string;
  steps: string[];
  insight?: string;
  terms?: Record<string, string>;
  views?: string[];
  diagram: (ctx: Ctx) => ReactNode;
  width?: number;
  height?: number;
  // Pin the first move above long contextual widgets. Full tables are
  // accessible both below the controls and through the readout header.
  lead?: string[];
  extras?: (ctx: Ctx) => ReactNode;
  report?: (ctx: Ctx) => ReactNode;
  probe?: (ctx: Ctx) => Metric[];
  details?: (ctx: Ctx) => ReactNode;
};
export type Lesson = {
  share?: string;
  id: string;
  title: string;
  group: string;
  question: string;
  initial: Params;
  presets?: [Params, Params];
  solve: (p: Params) => Model;
  adjust?: (p: Params, edits: Params) => Params;
};
export type Chapter = {
  domain?: "digital" | "analog";
  code: string;
  title: string;
  subtitle: string;
  lessons: Lesson[];
};
export const slider = (
  key: string,
  label: string,
  min: number,
  max: number,
  unit = "",
  step?: number,
  options: Partial<Control> = {},
): Control => ({ key, label, min, max, unit, step, ...options });
export const toggle = (
  key: string,
  label: string,
  options: Partial<Control> = {},
): Control => ({ key, label, toggle: true, ...options });
export const choice = (
  key: string,
  label: string,
  choices: string[],
  options: Partial<Control> = {},
): Control => ({ key, label, choices, ...options });
export const action = (
  label: string,
  set: Patch,
  active?: boolean,
): Action => ({ label, set, active });
export const trace = (
  label: string,
  y: number[],
  color?: string,
  focus?: string,
): Trace => ({ label, y, color, focus });
export const grid = (a: number, b: number, n = 201) =>
  Array.from({ length: n }, (_, i) => a + (b - a) * (i / (n - 1)));
export { eng as fmt } from "../spectral/math";
export const blue = "#83baf5",
  mint = "#63d5c3",
  gold = "#e9b372",
  red = "#f78c87",
  dim = "#899eb4",
  violet = "#baadff";
