import { preset } from "../../core/presets";
import { deriveTopology, synthesize, eid } from "../../core/synthesizer";
import { simulate, truthPage } from "../../core/simulator";
import { parse, evaluate } from "../../core/parser";
import type {
  Bit,
  Inputs,
  Netlist,
  Project,
  Side,
  SP,
  State,
} from "../../core/types";
import type { Params } from "../../studio/types";
import { loadProject } from "../projects";
import { pass, type Circuit } from "../mos";
import { fF } from "./stack";
export const gateNames = [
  "INV",
  "NAND2",
  "NOR2",
  "AOI21",
  "OAI21",
  "XOR",
  "XNOR",
  "MUX",
];
export const gateDefaults: Params = {
  kind: 3,
  vdd: 1.2,
  a: 0,
  b: 1,
  c: 0,
  vt: 0.4,
  vtp: 0.4,
  cl: 10 * fF,
  r0: 2000,
  c0: fF,
  sweep: 0,
  project: 0,
  useProject: 0,
  bank: 0,
};
export const inputKey = (i: number) => (i < 3 ? "abc"[i] : "in" + i);
export const flip = (v: number) => (v ? 0 : 1);
export function gatePreset(kind: number): Project {
  const project = preset([0, 1, 2, 4, 4, 6, 6, 7][kind] ?? 4);
  if (kind === 4) {
    project.name = "OAI21";
    project.expression = "~((A+B)·C)";
  }
  if (kind === 6) {
    project.name = "XNOR";
    project.expression = "~(A ⊕ B)";
  }
  // De Morgan duality fixes connectivity; electrically commute the top series
  // sections to put C directly at VDD in the course AOI21 cell.
  if (kind === 3) {
    const topology = deriveTopology(project),
      pun = topology.pun;
    if (pun.kind === "series") pun.children.reverse();
    project.topology = topology;
  }
  return project;
}
export function changeGate(p: Params, edits: Params): Params {
  const q = { ...p, ...edits };
  if ("kind" in edits || "useProject" in edits || "project" in edits) {
    if ("kind" in edits && !("useProject" in edits)) q.useProject = 0;
    for (const k of Object.keys(q))
      if (/^(w\d+|in\d+)$/.test(k) && !(k in edits)) delete q[k];
    q.sweep = edits.sweep ?? 0;
    q.bank = 0;
    if (q.useProject) {
      const project = loadProject(q.project),
        net = synthesize(project);
      net.vars.forEach((v, i) => {
        q[inputKey(i)] = project.inputs[v] ?? 0;
      });
    }
  }
  return q;
}
export function gateInputs(n: Netlist, p: Params): Inputs {
  return Object.fromEntries(n.vars.map((k, i) => [k, p[inputKey(i)] ? 1 : 0]));
}
export function fromInputs(n: Netlist, inputs: Inputs): Params {
  return Object.fromEntries(
    n.vars.map((k, i) => [inputKey(i), inputs[k] ?? 0]),
  );
}
export function widthMap(n: Netlist, p: Params, project?: Project) {
  const saved = project?.sizing as
    { widthById?: Record<string, number> } | undefined;
  const map: Record<string, number> = {};
  // Size each leaf for its own worst stack depth, ignoring parallel assistance.
  for (const stage of n.stages)
    for (const side of ["pun", "pdn"] as Side[]) {
      const length = (s: SP): number =>
        s.kind === "device"
          ? 1
          : "children" in s
            ? s.kind === "series"
              ? s.children.reduce((v, c) => v + length(c), 0)
              : Math.max(...s.children.map(length))
            : 0;
      function visit(s: SP, nOther: number) {
        if ("children" in s)
          for (const child of s.children)
            visit(
              child,
              nOther + (s.kind === "series" ? length(s) - length(child) : 0),
            );
        if (s.kind === "device")
          map[eid(stage.id, side, s)] = (1 + nOther) * (side === "pun" ? 2 : 1);
      }
      visit(stage[side], 0);
    }
  n.devices.forEach((d, i) => {
    const w = p["w" + i] ?? saved?.widthById?.[d.id];
    if (typeof w === "number" && Number.isFinite(w) && w > 0) map[d.id] = w;
  });
  return map;
}
export function describeGate(p: Params = gateDefaults) {
  const project = p.useProject ? loadProject(p.project) : gatePreset(p.kind);
  const n = synthesize(project),
    w = widthMap(n, p, project),
    bits = gateInputs(n, p);
  if (!(Math.min(p.cl, p.c0, p.vdd, p.r0) > 0))
    throw Error("电源、电容、单位电阻必须为正");
  const sim = simulate(n, bits);
  const area = Object.values(w).reduce((a, b) => a + b, 0);
  const caps: Params = {};
  for (const d of n.devices)
    caps[d.gate] = (caps[d.gate] ?? 0) + w[d.id] * p.c0;
  const ids = Array.from(
    new Set([
      "VDD",
      "GND",
      "Y",
      ...n.vars,
      ...n.stages.map((s) => s.output),
      ...n.devices.flatMap((d) => [d.a, d.b, d.gate]),
      ...n.shorts.flat(),
    ]),
  );
  const devices = n.devices.map((d) => ({
    id: d.id,
    type: d.side === "pun" ? ("p" as const) : ("n" as const),
    g: d.gate,
    s: d.side === "pun" ? d.a : d.b,
    d: d.side === "pun" ? d.b : d.a,
    b: d.side === "pun" ? "VDD" : "GND",
    wl: w[d.id],
    model: "linear-switch",
  }));
  const circuit: Circuit = {
    devices,
    nodes: ids.map((id) => ({
      id,
      name: id,
      initial: sim.nodes[id] === 1 ? p.vdd : 0,
      c: (caps[id] ?? 0) + (id === "Y" ? p.cl : 0),
    })),
    sources: ids
      .filter(
        (id) =>
          id === "VDD" ||
          id === "GND" ||
          n.vars.includes(id) ||
          (project.mode === "Dual-Rail" && id.startsWith("~")),
      )
      .map((node) => ({ node, value: sim.nodes[node] === 1 ? p.vdd : 0 })),
  };
  const alias: Record<string, string> = {};
  for (const side of ["pun", "pdn"] as const) {
    let num = 0;
    for (const id of ids)
      if (id.includes("/" + side + "/"))
        alias[id] = (side === "pdn" ? "X" : "U") + (num++ || "");
  }
  const take = (k: string) => alias[k] ?? k;
  return { project, n, bits, w, sim, area, caps, circuit, take, p };
}
export type GateNet = ReturnType<typeof describeGate>;
export function logicRows(g: GateNet) {
  const a = parse(g.project.expression),
    page = Math.max(0, Math.floor(g.p.bank ?? 0)),
    count = 2 ** g.n.vars.length;
  const rows = truthPage(g.n, BigInt(page) * 64n, Math.min(64, count)).map(
    (r) => ({ ...r, expected: Number(evaluate(a, r.inputs)) }),
  );
  const correct = rows.filter((r) => r.y === r.expected).length;
  return { rows, correct, count };
}
export function edgeDelay(g: GateNet, bits: Inputs = g.bits) {
  const { n, w, p, caps } = g;
  const s = simulate(n, bits);
  let input = 0,
    core = 0,
    output = 0,
    ron = Infinity;
  const stages = n.stages.map((st) => {
    const val = s.nodes[st.output],
      side = val === 0 ? "pdn" : "pun";
    const resistance = (sp: SP): number => {
      if (sp.kind === "open") return Infinity;
      if (sp.kind === "wire") return 0;
      const id = eid(st.id, side, sp);
      if (sp.kind === "device")
        return s.on.has(id)
          ? (p.r0 * (side === "pun" ? 2 : 1)) / w[id]
          : Infinity;
      if (!("children" in sp)) return Infinity;
      const r = sp.children.map(resistance);
      return sp.kind === "series"
        ? r.reduce((a, b) => a + b, 0)
        : 1 / r.reduce((a, b) => a + 1 / b, 0);
    };
    const r = typeof val === "number" ? resistance(st[side]) : NaN;
    const c = (caps[st.output] ?? 0) + (st.output === "Y" ? p.cl : 0);
    const delay = Math.LN2 * r * c;
    if (st.role === "core") {
      core = delay;
      ron = r;
    }
    if (st.role === "input") input = Math.max(input, delay);
    if (st.role === "output") output = delay;
    return { r, c, delay, val, id: st.id, role: st.role, net: st.output };
  });
  return {
    delay: input + core + output,
    input,
    core,
    output,
    stages,
    ron,
    sim: s,
  };
}
export function compareRows(g: GateNet) {
  const tt = logicRows(g);
  const rows = tt.rows.map((r) => ({ ...r, ...edgeDelay(g, r.inputs) }));
  const values = rows.map((r) => r.delay).filter(Number.isFinite);
  return { ...tt, rows, worst: values.length ? Math.max(...values) : NaN };
}
export function gateSnapshot(g: GateNet): Project {
  return {
    ...g.project,
    inputs: g.bits,
    topology: g.n.topology,
    sizing: { widthById: { ...g.w } },
  };
}

// Dense damped Newton for the small DC labs. At each stage gates are fixed
// boundary conditions. Add shunt continuation ONLY to regularize floating
// internal source/drain islands. Do not display that artificial bias as Vout.
function linear(M: number[][], b: number[]) {
  const n = b.length;
  for (let i = 0; i < n; i++) {
    let r = i;
    for (let k = i + 1; k < n; k++)
      if (Math.abs(M[k][i]) > Math.abs(M[r][i])) r = k;
    if (r !== i) {
      [M[i], M[r]] = [M[r], M[i]];
      [b[i], b[r]] = [b[r], b[i]];
    }
    if (Math.abs(M[i][i]) < 1e-25) return null;
    for (let k = i + 1; k < n; k++) {
      const f = M[k][i] / M[i][i];
      for (let j = i; j < n; j++) M[k][j] -= f * M[i][j];
      b[k] -= f * b[i];
    }
  }
  for (let i = n - 1; i >= 0; i--) {
    for (let j = i + 1; j < n; j++) b[i] -= M[i][j] * b[j];
    b[i] /= M[i][i];
  }
  return b;
}
export function conditional(g: GateNet, v: number) {
  const { n, p, w } = g;
  if (n.devices.length > 30 || n.shorts.length || !n.devices.length) return NaN;
  const V = p.vdd;
  const volts: Params = Object.create(null);
  for (const [i, name] of n.vars.entries()) {
    volts[name] = p.sweep === i ? v : g.bits[name] * V;
    volts["~" + name] = V - volts[name];
  }
  volts.VDD = V;
  volts.GND = 0;
  for (const st of n.stages) {
    const dev = n.devices.filter((d) => d.stage === st.id);
    const ids = [
      ...new Set([st.output, ...dev.flatMap((d) => [d.a, d.b])]),
    ].filter((k) => k !== "VDD" && k !== "GND");
    const size = ids.length;
    const stamp = dev.map((d) => ({
      d,
      a: ids.indexOf(d.a),
      b: ids.indexOf(d.b),
      n: d.side === "pdn",
    }));
    for (const k of ids) volts[k] = 0.5 * V;
    function KCL(shunt: number) {
      const residual = ids.map((k) => shunt * (volts[k] - 0.5 * V));
      const matrix = ids.map((_, i) =>
        ids.map((_, j) => (i === j ? shunt : 0)),
      );
      for (const { d, a, b, n } of stamp) {
        const va = volts[d.a],
          vb = volts[d.b];
        const t = pass(
          n ? "n" : "p",
          volts[d.gate],
          va,
          vb,
          n ? 0 : V,
          (n ? 200e-6 : 100e-6) * w[d.id],
          n ? p.vt : p.vtp,
          { lambda: 0.045 },
        );
        const ga = t.gds + (va >= vb !== n ? t.gm : 0),
          gb = t.gds + (va >= vb === n ? t.gm : 0);
        if (a >= 0) {
          residual[a] += t.i;
          matrix[a][a] += ga;
          if (b >= 0) matrix[a][b] -= gb;
        }
        if (b >= 0) {
          residual[b] -= t.i;
          matrix[b][b] += gb;
          if (a >= 0) matrix[b][a] -= ga;
        }
      }
      return { residual, matrix, norm: Math.max(...residual.map(Math.abs)) };
    }
    for (const shunt of [1e-8, 1e-14]) {
      for (let k = 0; k < 38; k++) {
        const { norm, residual, matrix } = KCL(shunt);
        if (norm < 1e-14) break;
        const step = linear(matrix, residual);
        if (!step) return NaN;
        const original = ids.map((id) => volts[id]);
        for (let damp = 1; damp >= 1 / 4096; damp *= 0.5) {
          for (let j = 0; j < size; j++)
            volts[ids[j]] = Math.max(
              0,
              Math.min(V, original[j] - step[j] * damp),
            );
          if (KCL(shunt).norm < norm) break;
        }
      }
    }
    if (KCL(0).norm > 1e-10) return NaN;
    // A driven DC result must be linked to at least one rail through channels.
    const linked = new Set(["VDD", "GND"]);
    for (let k = 0; k < size; k++)
      for (const { d, n } of stamp) {
        if (!linked.has(d.a) && !linked.has(d.b)) continue;
        const over = n
          ? volts[d.gate] - Math.min(volts[d.a], volts[d.b]) - p.vt
          : Math.max(volts[d.a], volts[d.b]) - volts[d.gate] - p.vtp;
        if (over > 1e-8) {
          linked.add(d.a);
          linked.add(d.b);
        }
      }
    if (!linked.has(st.output)) return NaN;
  }
  return volts.Y;
}

export type CompareLogic = "CMOS" | "Pseudo" | "TG";
export const muxTerms = (a: Bit, b: Bit, s: Bit): Bit => (s ? b : a);
// Evaluate one rising transition D0=0, D1=1, S:0→1 with the same equivalent
// R convention for all three. Keep the complement generator in the critical path.
export function muxCompare(p: Params, style: CompareLogic) {
  const { vdd: V, r0: R, cl, c0 } = p;
  if (!(V > 0 && R > 0 && cl > 0 && c0 > 0 && p.pull > 0))
    throw Error("检查负载和尺寸");
  const tg = style === "TG",
    pseudo = style === "Pseudo";
  // CMOS net is the synthesizer's actual MUX. A ratioed implementation uses
  // Y = ¬[(¬A·¬S)+(¬B·S)] plus three input inverters, one grounded PMOS.
  const g = describeGate({
    ...gateDefaults,
    ...p,
    kind: 7,
    a: 0,
    b: 1,
    c: 1,
    useProject: 0,
  });
  const delay = edgeDelay(g);
  const rup = (2 * R) / p.pull,
    rdn = R;
  const low = pseudo ? (V * rdn) / (rup + rdn) : 0;
  const high = V;
  const inverter = R * c0 * Math.LN2 * (tg ? 3 : 2);
  const rise = tg ? R / 2 : rup;
  const time =
    low >= V / 2
      ? NaN
      : tg || pseudo
        ? inverter + rise * cl * Math.log((V - low) / (0.5 * V))
        : delay.delay;
  const cin = tg ? 6 * c0 : pseudo ? 5 * c0 : g.caps.S;
  const count = tg ? 6 : pseudo ? 11 : g.n.devices.length;
  const current = pseudo ? V / (rup + rdn) : 0;
  return {
    style,
    low,
    high,
    time,
    cin,
    count,
    current,
    slope:
      tg || pseudo
        ? rise * Math.log((V - low) / (0.5 * V))
        : Math.LN2 * delay.stages.at(-1)!.r,
    stages: delay.stages,
    inverter,
    rise,
  };
}
