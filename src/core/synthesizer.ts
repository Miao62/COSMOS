import { parse } from "./parser";
import { nnf, factor } from "./optimizer";
import { dual, flatten, fromExpr, stack } from "./spTree";
import type {
  AST,
  Fet,
  Netlist,
  Project,
  Side,
  SP,
  Stage,
  Topology,
} from "./types";
export const gateNet = (n: Extract<SP, { kind: "device" }>) =>
  (n.inv ? "~" : "") + n.gate;
export const eid = (stage: string, side: Side, n: SP) =>
  stage + "/" + side + "/" + n.uid;
export const mid = (stage: string, side: Side, n: SP, i: number) =>
  eid(stage, side, n) + "/n" + i;
function cost(a: AST): number {
  if (a.kind === "not") return cost(a.arg);
  if (!("args" in a)) return 1;
  const c = a.args.map(cost);
  return a.kind === "xor"
    ? c.reduceRight((x, y) => 2 * (x + y))
    : c.reduce((x, y) => x + y, 0);
}
export function deriveTopology(p: Project): Topology {
  const ast = parse(p.expression);
  if (cost(ast) > 1024) throw Error("Expanded network exceeds 1024 literals");
  if (p.topology) return p.topology;
  const direct = nnf(ast, true);
  function hasInvertedLiteral(a: AST): boolean {
    return a.kind === "not" || ("args" in a && a.args.some(hasInvertedLiteral));
  }
  const outputInv =
    p.mode === "Auto-INV" && ast.kind !== "not" && hasInvertedLiteral(direct);
  const sense = ast.kind === "not" ? nnf(ast.arg) : nnf(ast, !outputInv);
  const pdn = fromExpr(p.form === "Factored" ? factor(sense) : sense);
  return { pdn, pun: dual(pdn), outputInv };
}
export function synthesize(p: Project): Netlist {
  const topology = deriveTopology(p),
    core: Stage = {
      ...topology,
      id: "core",
      role: "core",
      label: "Logic core",
      output: topology.outputInv ? "Y_int" : "Y",
    };
  const leaves = [...flatten(core.pdn), ...flatten(core.pun)].filter(
    (n) => n.kind === "device",
  );
  function names(a: AST): string[] {
    return a.kind === "var"
      ? [a.name]
      : a.kind === "not"
        ? names(a.arg)
        : "args" in a
          ? a.args.flatMap(names)
          : [];
  }
  const vars = [
    ...new Set([...leaves.map((n) => n.gate), ...names(parse(p.expression))]),
  ].sort();
  const inversions = [
    ...new Set(leaves.filter((n) => n.inv).map((n) => n.gate)),
  ].sort();
  function inverter(
    id: string,
    gate: string,
    output: string,
    role: "input" | "output",
  ): Stage {
    const pdn: SP = { uid: id, kind: "device", gate, inv: false };
    return {
      id,
      output,
      role,
      label: role === "input" ? "Input INV" : "Output INV",
      pdn,
      pun: dual(pdn),
    };
  }
  const inputs =
    p.mode === "Auto-INV"
      ? inversions.map((v) => inverter("inv:" + v, v, "~" + v, "input"))
      : [];
  const stages = [
    ...inputs,
    core,
    ...(topology.outputInv ? [inverter("out", "Y_int", "Y", "output")] : []),
  ];
  const devices: Fet[] = [],
    shorts: [string, string][] = [];
  for (const stage of stages)
    for (const side of ["pun", "pdn"] as const) {
      function wire(n: SP, a: string, b: string) {
        if (n.kind === "device")
          devices.push({
            id: eid(stage.id, side, n),
            uid: n.uid,
            stage: stage.id,
            side,
            gate: gateNet(n),
            a,
            b,
          });
        else if (n.kind === "wire") shorts.push([a, b]);
        else if ("children" in n)
          n.children.forEach((c, i) =>
            wire(
              c,
              n.kind === "series" && i > 0 ? mid(stage.id, side, n, i) : a,
              n.kind === "series" && i < n.children.length - 1
                ? mid(stage.id, side, n, i + 1)
                : b,
            ),
          );
      }
      wire(
        stage[side],
        side === "pun" ? "VDD" : stage.output,
        side === "pun" ? stage.output : "GND",
      );
    }
  return {
    vars,
    stages,
    devices,
    shorts,
    topology,
    depth: 1 + Number(!!inputs.length) + Number(topology.outputInv),
    inputInv: inputs.length * 2,
    outputInv: Number(topology.outputInv) * 2,
    stack: { pun: stack(core.pun), pdn: stack(core.pdn) },
  };
}
