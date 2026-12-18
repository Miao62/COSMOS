export type AST =
  | { kind: "var"; name: string }
  | { kind: "const"; value: 0 | 1 }
  | { kind: "not"; arg: AST }
  | { kind: "and" | "or" | "xor"; args: AST[] };
export type SP =
  | { uid: string; kind: "device"; gate: string; inv: boolean }
  | { uid: string; kind: "series" | "parallel"; children: SP[] }
  | { uid: string; kind: "open" | "wire" };
export type Side = "pun" | "pdn";
export type Bit = 0 | 1;
export type State = Bit | "Z" | "X";
export type Inputs = Record<string, Bit>;
export type Mode = "Auto-INV" | "Dual-Rail";
export type Form = "Literal" | "Factored";
export interface Topology {
  pun: SP;
  pdn: SP;
  outputInv: boolean;
}
export interface Project {
  name: string;
  expression: string;
  mode: Mode;
  form: Form;
  locked: boolean;
  inputs: Inputs;
  topology?: Topology;
  sizing?: unknown;
  eulerOrder?: unknown;
  spiceParams?: unknown;
}
export interface Stage {
  id: string;
  label: string;
  output: string;
  pun: SP;
  pdn: SP;
  role: "input" | "core" | "output";
}
export interface Fet {
  id: string;
  uid: string;
  side: Side;
  stage: string;
  gate: string;
  a: string;
  b: string;
}
export interface Netlist {
  stages: Stage[];
  devices: Fet[];
  shorts: [string, string][];
  vars: string[];
  topology: Topology;
  depth: number;
  inputInv: number;
  outputInv: number;
  stack: Record<Side, number>;
}
export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}
export interface Cell extends Box {
  id: string;
  uid: string;
  side: Side;
  stage: string;
  gate: string;
  label: string;
}
export interface Wire {
  id: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  net: string;
  owners: string[];
  stage: string;
  side?: Side;
}
export interface Joint {
  x: number;
  y: number;
  net: string;
  stage: string;
  side?: Side;
  uid?: string;
  owners: string[];
}
export interface Group extends Box {
  uid: string;
  side: Side;
  stage: string;
}
export interface StageFrame {
  stage: Stage;
  x: number;
  y: number;
  top: number;
  bottom: number;
  left: number;
  right: number;
  pin: number;
}
export interface Layout {
  cells: Cell[];
  wires: Wire[];
  joints: Joint[];
  groups: Group[];
  frames: StageFrame[];
  bounds: Box;
}
export interface Simulation {
  nodes: Record<string, State>;
  active: Set<string>;
  on: Set<string>;
  output: State;
}
