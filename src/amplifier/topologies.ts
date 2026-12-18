import { device } from "../device/physics";
import { deviceLink } from "./deviceLink";
import type {
  Design,
  TopologyId,
  LoadType,
  Patch,
  Ports,
  Values,
} from "./types";
import { conductance as g, resistance as r, solve, type Network } from "./mna";
export const models: Record<
  TopologyId,
  { name: string; cn: string; lab: string; loads: LoadType[]; patches: Patch[] }
> = {
  cs: {
    name: "Common Source",
    cn: "共源放大器",
    lab: "D-Factor",
    loads: ["resistor", "diode", "pmos"],
    patches: ["ro1", "rs", "body", "ro2", "rl", "rsig"],
  },
  sf: {
    name: "Source Follower",
    cn: "源极跟随器",
    lab: "Buffer 实验",
    loads: ["ideal", "nmos"],
    patches: ["ro1", "body", "rl", "rsig"],
  },
  cg: {
    name: "Common Gate",
    cn: "共栅放大器",
    lab: "50 Ω 匹配",
    loads: ["resistor", "pmos"],
    patches: ["ro1", "body", "rl", "rsig"],
  },
  cascode: {
    name: "Cascode",
    cn: "共源共栅",
    lab: "摆幅与负载限制",
    loads: ["resistor", "pmos", "stack"],
    patches: ["ro1", "ro2", "body", "rl", "rsig"],
  },
  "comp-cs": {
    name: "Complementary CS",
    cn: "互补共源",
    lab: "电流复用",
    loads: ["push"],
    patches: ["ro1", "ro2", "rl", "rsig"],
  },
};
export const loadNames: Record<LoadType, string> = {
  resistor: "Resistor (RD)",
  diode: "Diode-Connected PMOS",
  pmos: "PMOS Current Source",
  ideal: "Ideal Current Source",
  nmos: "NMOS Current Source",
  stack: "Cascode PMOS Load",
  push: "Push-Pull · NMOS + PMOS",
};
export const ids = Object.keys(models) as TopologyId[];
export function patches(d: Design) {
  return models[d.topology].patches.filter(
    (k) =>
      d.topology !== "cs" ||
      ((k !== "ro2" || d.load !== "resistor") &&
        (k !== "body" || d.patches.rs)),
  );
}
export function design(topology: TopologyId = "cs", ideal = false): Design {
  return {
    topology,
    load: models[topology].loads[0],
    tie: "ground",
    linked: false,
    patches: {
      ro1: !ideal,
      ro2: !ideal,
      rs: !ideal && topology === "cs",
      body: !ideal && topology !== "cs",
      rl: false,
      rsig: !ideal && topology === "cg",
    },
    values: {
      gm: topology === "cg" ? 0.016 : 0.002,
      gm2: 0.002,
      gm3: 0.002,
      gmb: topology === "cg" ? 0.004 : 0.0004,
      ro1: 100000,
      ro2: 80000,
      ro3: 100000,
      ro4: 80000,
      rd: 5000,
      rs: 250,
      rl: 10000,
      rsig: 50,
      id: 0.0002,
      vov: 0.2,
      vov2: 0.2,
      vx: 0.4,
      vdd: 2.5,
    },
    device: { ...device(), width: 40, gate: 0.65, drain: 0.4 },
  };
}
export function effective(d: Design): Values {
  const v = d.linked ? deviceLink(d).values : d.values,
    p = d.patches,
    c = d.topology;
  if (!models[c].loads.includes(d.load))
    throw new Error("Invalid load for " + c);
  const rs = p.rs && c === "cs" ? v.rs : 0;
  const body =
    p.body && d.tie === "ground" && (c !== "cs" || rs > 0) && c !== "comp-cs";
  const r2 =
    c === "cs"
      ? p.ro2 && d.load !== "resistor"
      : c === "cg" || c === "sf"
        ? ["nmos", "pmos"].includes(d.load)
        : p.ro2;
  return {
    ...v,
    rs,
    ro1: p.ro1 ? v.ro1 : Infinity,
    ro2: r2 ? v.ro2 : Infinity,
    gmb: body ? v.gmb : 0,
    rl: p.rl ? v.rl : Infinity,
    rsig: p.rsig ? v.rsig : 0,
  };
}
export function network(d: Design): Network {
  const v = effective(d),
    c = d.topology;
  const n: Network = { branches: [], mos: [], gLoad: g(v.rl), gSig: g(v.rsig) };
  const bodyG = d.patches.body
    ? (d.linked ? deviceLink(d).values : d.values).gmb
    : 0;
  function mos(
    drain: string,
    gate: string,
    s: string,
    gm: number,
    ro: number,
    bulk = false,
  ) {
    n.mos.push({
      d: drain,
      g: gate,
      s,
      b: bulk && d.patches.body && d.tie === "source" ? s : "0",
      gm,
      gmb: bulk ? bodyG : 0,
      gds: g(ro),
    });
  }
  if (c === "sf") mos("0", "in", "out", v.gm, v.ro1, true);
  if (c === "cg") mos("out", "0", "in", v.gm, v.ro1, true);
  if (c === "cs") {
    const source = v.rs === 0 ? "0" : "x";
    mos("out", "in", source, v.gm, v.ro1, true);
    if (v.rs !== 0) n.branches.push({ a: "x", b: "0", g: g(v.rs) });
  }
  if (c === "cascode") {
    mos("x", "in", "0", v.gm, v.ro1);
    mos("out", "0", "x", v.gm2, v.ro2, true);
  }
  if (c === "comp-cs") mos("out", "in", "0", v.gm, v.ro1);
  switch (d.load) {
    case "resistor":
      n.branches.push({ a: "out", b: "0", g: g(v.rd) });
      break;
    case "push":
    case "diode":
    case "nmos":
    case "pmos":
      mos(
        "out",
        d.load === "push" ? "in" : d.load === "diode" ? "out" : "0",
        "0",
        c === "cascode" ? v.gm3 : v.gm2,
        c === "cascode" ? v.ro3 : v.ro2,
      );
      break;
    case "stack":
      mos("p", "0", "0", v.gm3, v.ro4);
      mos("out", "0", "p", v.gm3, v.ro3);
      break;
    case "ideal":
      break;
  }
  return n;
}
export const analyze = (d: Design) => solve(network(d));

// Independent textbook reduction. No use by the port solver.
export function degeneration(gm: number, gmb: number, ro: number, rs: number) {
  const D = rs === Infinity ? Infinity : 1 + (gm + gmb + g(ro)) * rs;
  return { D, G: gm / D, R: ro * D };
}
export function casResistance(r1: number, r2: number, k: number) {
  return r1 === Infinity || r2 === Infinity ? Infinity : r1 + r2 + k * r1 * r2;
}
export function loadG(d: Design, v = effective(d)) {
  switch (d.load) {
    case "ideal":
    case "push":
      return 0;
    case "diode":
      return v.gm2 + g(v.ro2);
    case "resistor":
      return g(v.rd);
    case "stack":
      return g(casResistance(v.ro4, v.ro3, v.gm3));
    default:
      return d.topology === "cascode" ? g(v.ro3) : g(v.ro2);
  }
}
export function exact(d: Design): Ports {
  const v = effective(d),
    gd = g(v.ro1),
    gl = g(v.rl),
    G = loadG(d, v),
    k = v.gm + v.gmb + gd;
  let y = G,
    m = v.gm,
    rin = Infinity;
  switch (d.topology) {
    case "cs": {
      const z = degeneration(v.gm, v.gmb, v.ro1, v.rs);
      y += g(z.R);
      m = z.G;
      break;
    }
    case "sf":
      m = -v.gm;
      y += k;
      break;
    case "cg":
      m = -k;
      y += gd;
      rin = G + gl === 0 ? Infinity : (1 + gd / (G + gl)) / k;
      break;
    case "cascode": {
      const h = v.gm2 + v.gmb + g(v.ro2);
      m = h + gd ? (v.gm * h) / (h + gd) : 0;
      y += g(casResistance(v.ro1, v.ro2, v.gm2 + v.gmb));
      break;
    }
    case "comp-cs":
      m += v.gm2;
      y += gd + g(v.ro2);
      break;
  }
  const output =
    d.topology === "cg"
      ? G + (v.rsig === Infinity ? 0 : gd / (1 + k * v.rsig))
      : y;
  const avNode = y + gl ? -m / (y + gl) : null;
  return {
    avNode,
    avTotal:
      avNode === null || v.rsig === Infinity
        ? null
        : avNode / (1 + v.rsig / rin),
    rin,
    rout: r(output),
    routLoaded: r(output + gl),
    gmEff: m,
  };
}
export function swing(d: Design, out: number) {
  const v = effective(d),
    cas = d.topology === "cascode";
  const theoretical = v.vov + v.vov2,
    minimum = cas
      ? v.vx + v.vov2
      : d.topology === "sf"
        ? d.load === "ideal"
          ? 0
          : v.vov2
        : v.vov + (v.rs === Infinity ? Infinity : v.id * v.rs);
  const maximum =
    v.vdd -
    (d.topology === "sf"
      ? v.vov
      : d.load === "resistor"
        ? 0
        : d.load === "stack"
          ? 2 * v.vov2
          : d.load === "diode"
            ? 0.45
            : d.load === "ideal"
              ? 0
              : v.vov2);
  const lowerFails = cas && v.vx < v.vov;
  const outside = d.linked && deviceLink(d).op.region !== "saturation";
  return {
    theoretical,
    minimum,
    maximum,
    span: lowerFails || outside ? 0 : Math.max(0, maximum - minimum),
    limit: outside
      ? "局部工作点不在饱和区"
      : lowerFails
        ? "M1 已退出饱和"
        : out < minimum
          ? cas
            ? "M2 退出饱和"
            : "低于下限"
          : out > maximum
            ? "超过上限"
            : "饱和范围内",
  };
}
