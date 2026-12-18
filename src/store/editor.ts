import type { Project, Side, SP, Topology } from "../core/types";
import {
  dual,
  flatten,
  insert,
  move,
  remove,
  replace,
  toExpr,
} from "../core/spTree";
import { format, negate } from "../core/parser";
export interface Target {
  side: Side;
  uid: string;
}
export type Edit =
  | {
      type: "insert" | "move";
      axis: "series" | "parallel";
      before: boolean;
      source?: string;
      gate?: string;
    }
  | { type: "delete" | "flip" }
  | { type: "rename"; gate: string };
export function edit(
  p: Project,
  base: Topology,
  target: Target,
  action: Edit,
  token: string,
): Project {
  const side = target.side,
    id = target.uid,
    other = side === "pun" ? "pdn" : "pun";
  let t = base[side];
  if (!flatten(t).some((c) => c.uid === id)) return p;
  switch (action.type) {
    case "insert":
      t = insert(
        t,
        id,
        {
          uid: "fet:" + token,
          kind: "device",
          gate: action.gate ?? "D",
          inv: false,
        },
        action.axis,
        action.before,
        "group:" + token,
      );
      break;
    case "move":
      t = move(
        t,
        action.source!,
        id,
        action.axis,
        action.before,
        "group:" + token,
      );
      break;
    case "flip":
    case "rename":
      t = replace(t, id, function updateGates(n): SP {
        if ("children" in n)
          return { ...n, children: n.children.map(updateGates) };
        if (n.kind !== "device") return n;
        return action.type === "rename"
          ? { ...n, gate: action.gate }
          : { ...n, inv: !n.inv };
      });
      break;
    case "delete":
      t = remove(t, id);
      break;
  }
  if (t === base[side]) return p;
  const topology = {
    ...base,
    [side]: t,
    [other]: p.locked ? dual(t) : base[other],
  };
  return projectFromTopology(p, topology);
}
export function projectFromTopology(p: Project, topology: Topology): Project {
  const expr = toExpr(topology.pdn);
  return {
    ...p,
    name: "Custom",
    topology,
    expression: format(topology.outputInv ? expr : negate(expr)),
  };
}
export function nextGate(vars: string[]) {
  return (
    Array.from("ABCDEFGHIJKLMNOPQRSTUVWXYZ").find(
      (v) => v !== "Y" && !vars.includes(v),
    ) ?? "A" + vars.length
  );
}
export function descendants(n: SP, uid: string) {
  const root = flatten(n).find((v) => v.uid === uid);
  return root ? flatten(root).map((c) => c.uid) : [];
}
