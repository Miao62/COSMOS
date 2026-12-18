import type { Device } from "../device/physics";
export type TopologyId = "cs" | "sf" | "cg" | "cascode" | "comp-cs";
export type LoadType =
  "resistor" | "diode" | "pmos" | "ideal" | "nmos" | "stack" | "push";
export type PatchState = Record<
  "ro1" | "ro2" | "rs" | "body" | "rl" | "rsig",
  boolean
>;
export type Patch = keyof PatchState;
export type Values = Record<
  | "gm"
  | "gm2"
  | "gm3"
  | "gmb"
  | "ro1"
  | "ro2"
  | "ro3"
  | "ro4"
  | "rd"
  | "rs"
  | "rl"
  | "rsig"
  | "id"
  | "vov"
  | "vov2"
  | "vx"
  | "vdd",
  number
>;
export interface Design {
  topology: TopologyId;
  load: LoadType;
  patches: PatchState;
  tie: "ground" | "source";
  values: Values;
  linked: boolean;
  device: Device;
}
export interface Ports {
  avNode: number | null;
  avTotal: number | null;
  rin: number;
  rout: number;
  routLoaded: number;
  gmEff: number | null;
}
export interface SmallSignalResult extends Ports {
  status: "ok" | "unbounded" | "floating" | "disconnected";
  reason?: string;
  // Output resistance with input *node* clamped. May differ from that
  // with the source terminated when there is reverse transmission.
  routClamped: number;
  gmSystem: number | null;
}
export type Expr =
  | { kind: "symbol"; name: string; diff: boolean }
  | { kind: "number"; value: number }
  | { kind: "sum" | "mul" | "parallel" | "div" | "neg"; args: Expr[] };
export interface FormulaAST {
  base: Expr;
  exact: Expr;
  approx: Expr;
  definitions: Record<string, Expr>;
  steps: string[];
  insight: string;
  condition: string;
  applicable: boolean;
  estimate: number | null;
  error: number | null;
}
export interface ComparePreset {
  name: string;
  a: Design;
  b: Design;
  direct?: boolean;
  note: string;
}
