import { eid } from "./synthesizer";
import type {
  Bit,
  Inputs,
  Netlist,
  Side,
  Simulation,
  SP,
  State,
} from "./types";
// Supplies are independent boundary conditions. A local short marks that connected signal X,
// without contaminating every other stage that shares the ideal supply.
function reachable(
  edges: [string, string][],
  start: string,
  stop: string,
): Set<string> {
  const map = new Map<string, string[]>();
  for (const [a, b] of edges) {
    if (!map.has(a)) map.set(a, []);
    if (!map.has(b)) map.set(b, []);
    map.get(a)!.push(b);
    map.get(b)!.push(a);
  }
  const seen = new Set([start]),
    queue = [start];
  while (queue.length) {
    const n = queue.pop()!;
    if (n === stop) continue;
    for (const next of map.get(n) ?? [])
      if (!seen.has(next)) {
        seen.add(next);
        queue.push(next);
      }
  }
  return seen;
}
export function simulate(net: Netlist, inputs: Inputs): Simulation {
  const nodes: Record<string, State> = Object.create(null);
  nodes.VDD = 1;
  nodes.GND = 0;
  const ports: Record<string, Bit> = Object.create(null);
  for (const v of net.vars) {
    ports[v] = Object.hasOwn(inputs, v) ? inputs[v] : 0;
    ports["~" + v] = ports[v] ? 0 : 1;
  }
  Object.assign(nodes, ports);
  nodes.VDD = 1;
  nodes.GND = 0;
  const active = new Set<string>(),
    on = new Set<string>();
  for (const stage of net.stages) {
    const devices = net.devices.filter((d) => d.stage === stage.id);
    const local = (k: string) =>
      k === stage.output || k.startsWith(stage.id + "/");
    const closed: [string, string][] = net.shorts.filter(
      ([a, b]) => local(a) || local(b),
    );
    const uncertain: [string, string][] = [];
    for (const d of devices) {
      const internalGate =
        stage.role === "output" ||
        (stage.role === "core" && d.gate.startsWith("~") && net.inputInv > 0);
      const v = internalGate ? nodes[d.gate] : ports[d.gate];
      if (v === (d.side === "pun" ? 0 : 1)) {
        closed.push([d.a, d.b]);
        on.add(d.id);
      } else if (v === "Z" || v === "X") uncertain.push([d.a, d.b]);
    }
    const hi = reachable(closed, "VDD", "GND"),
      lo = reachable(closed, "GND", "VDD");
    const maybe = uncertain.length ? [...closed, ...uncertain] : null;
    const h2 = maybe ? reachable(maybe, "VDD", "GND") : hi,
      l2 = maybe ? reachable(maybe, "GND", "VDD") : lo;
    for (const n of new Set([
      stage.output,
      ...devices.flatMap((d) => [d.a, d.b]),
      ...closed.flat(),
    ])) {
      if (n === "VDD" || n === "GND") continue;
      nodes[n] =
        hi.has(n) && !l2.has(n)
          ? 1
          : lo.has(n) && !h2.has(n)
            ? 0
            : !h2.has(n) && !l2.has(n)
              ? "Z"
              : "X";
    }
    for (const side of ["pun", "pdn"] as Side[]) {
      // SP decomposition collects every complete rail-to-pin path in linear space.
      function path(t: SP): Set<string> | null {
        const id = eid(stage.id, side, t);
        if (t.kind === "device") return on.has(id) ? new Set([id]) : null;
        if (t.kind === "wire") return new Set([id]);
        if (!("children" in t)) return null;
        const branches = t.children.map(path);
        if (
          (t.kind === "series" && branches.some((b) => !b)) ||
          branches.every((b) => !b)
        )
          return null;
        return new Set(branches.flatMap((b) => (b ? [...b] : [])));
      }
      for (const id of path(stage[side]) ?? []) active.add(id);
    }
  }
  return { nodes, active, on, output: nodes.Y };
}
export function inputsAt(vars: string[], index: bigint): Inputs {
  return Object.fromEntries(
    vars.map((v, i) => [
      v,
      Number((index >> BigInt(vars.length - 1 - i)) & 1n) as Bit,
    ]),
  );
}
export function rowIndex(vars: string[], bits: Inputs): bigint {
  return vars.reduce((n, v) => 2n * n + BigInt(bits[v] ?? 0), 0n);
}
export function truthPage(net: Netlist, start = 0n, limit = 64) {
  const total = 1n << BigInt(net.vars.length),
    rows = [];
  for (let i = start; i < total && rows.length < limit; i++) {
    const inputs = inputsAt(net.vars, i);
    rows.push({ i, inputs, y: simulate(net, inputs).output });
  }
  return rows;
}
