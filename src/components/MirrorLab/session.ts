import {
  design,
  experiments,
  setRatio,
  type Design,
  type Lesson,
} from "../../mirror/model";
import type { Transfer } from "../../studio/types";

// Views and measurements belong to each circuit. Changing the chart does not
// consume an undo step, but restoring a design also restores its measurement.
export interface Snapshot {
  d: Design;
  view: string;
  tab: string;
  branch: number;
  ideal: boolean;
  level: string;
  source?: string;
}
export interface History {
  past: Snapshot[];
  current: Snapshot;
  future: Snapshot[];
  drag?: number;
}

export function snapshot(d: Design): Snapshot {
  return {
    d,
    view: d.id === "network" ? "叠加" : "原理图",
    tab: experiments[d.id][2],
    branch: 0,
    ideal: false,
    level: "精简",
  };
}
export function initial(id: Lesson): History {
  return { past: [], current: snapshot(design(id)), future: [] };
}

export function fromTransfer(t: Transfer): Snapshot | undefined {
  const { ref, ratio = 1 } = t.values;
  if (
    !Number.isFinite(ref) ||
    !Number.isFinite(ratio) ||
    ref <= 0 ||
    ratio <= 0
  )
    return;
  const base=design("basic");
  const d = setRatio({ ...base, ref, vdd:t.values.vdd>0?t.values.vdd:base.vdd }, ratio);
  if (!Number.isFinite(d.w2) || d.w2 <= 0) return;
  return { ...snapshot(d), source: t.name?.trim() || "跨章复制" };
}

export function tabs(d: Design) {
  return Array.from(
    new Set([
      d.id === "cascode" && d.circuit === "basic"
        ? "电流"
        : experiments[d.id][2],
      ...(d.id === "ota"
        ? ["增益", "测阻", "共模", "余量", "转向"]
        : d.id === "network"
          ? ["隔离", "电流", "器件"]
          : [
              "电流",
              "误差",
              "测阻",
              "余量",
              ...(d.circuit !== "basic" ? ["屏蔽"] : []),
              "器件",
              ...(d.array ? ["阵列"] : []),
            ]),
    ]),
  );
}

export function diagram(s: Snapshot, view: string): Partial<Snapshot> {
  const tab =
    view === "短路跨导"
      ? "跨导"
      : view === "测 Rout"
        ? "测阻"
        : view === "小信号" && s.d.id === "ota"
          ? "增益"
          : s.tab;
  return { view, tab };
}
export function chart(s: Snapshot, tab: string): Partial<Snapshot> {
  const view =
    s.d.id !== "ota"
      ? s.view
      : tab === "测阻"
        ? "测 Rout"
        : tab === "跨导"
          ? "短路跨导"
          : tab === "增益"
            ? "小信号"
            : "原理图";
  return { view, tab };
}

// The physical devices and I–V sweep must follow the selected branch.
// solveMirror still sums every branch at the common Vout, independent of focus.
export function selected(d: Design, branch: number) {
  return d.id === "distribution"
    ? setRatio(d, d.branches[branch] ?? d.branches[0])
    : d;
}

export function revise(s: Snapshot, d: Design, branch?: number): Snapshot {
  const grew = d.branches.length > s.d.branches.length;
  const chosen = branch ?? (grew ? d.branches.length - 1 : s.branch);
  let tab = s.tab;
  if (!tabs(d).includes(tab)) tab = "电流";
  // The ideal source option is meaningful only when the circuit has a source.
  const ideal = s.ideal && !["cs", "load"].includes(d.application);
  return {
    ...s,
    d,
    tab,
    ideal,
    branch: Math.max(0, Math.min(d.branches.length - 1, chosen)),
    source: undefined,
  };
}

export function record(h: History, next: Snapshot, drag?: number): History {
  if (JSON.stringify(next) === JSON.stringify(h.current)) return h;
  const batch = drag !== undefined && drag === h.drag;
  const past = batch ? h.past : [...h.past.slice(-79), h.current];
  return { past, current: next, future: [], drag };
}
export function travel(h: History, redo = false): History {
  const { past, current, future } = h;
  if (redo && future.length)
    return {
      past: [...past, current],
      current: future[0],
      future: future.slice(1),
    };
  if (!redo && past.length)
    return {
      past: past.slice(0, -1),
      current: past.at(-1)!,
      future: [current, ...future],
    };
  return h;
}
