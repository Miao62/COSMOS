import type { Params } from "../../studio/types";
import { timing } from "../sequential/timing";
import { gateDefaults, describeGate, compareRows } from "./gates";
import { ps, fF, pathDefaults } from "./stack";
export const aoi21 = (a: number, b: number, c: number) =>
  Number(!((a && b) || c));
export const aoiTruth = (i: number) => aoi21((i >> 2) & 1, (i >> 1) & 1, i & 1);
export function lutMask(k: number) {
  if (![3, 4, 6].includes(k)) throw Error("支持 3、4、6 输入 LUT");
  let m = 0n;
  for (let i = 0; i < 2 ** k; i++) m |= BigInt(aoiTruth(i)) << BigInt(i);
  return m;
}
export function maskFields(m: bigint) {
  return {
    low: Number(m & 0xffffffffn),
    high: Number((m >> 32n) & 0xffffffffn),
  };
}
export const lutDefaults: Params = {
  a: 0,
  b: 1,
  c: 0,
  d: 0,
  e: 0,
  f: 0,
  k: 3,
  ff: 0,
  route: 1,
  tap: 1,
  q: 0,
  ...maskFields(lutMask(3)),
};
export const lutKeys = ["c", "b", "a", "d", "e", "f"];
export function selectAddress(p: Params) {
  return lutKeys
    .slice(0, p.k ?? 3)
    .reduce((n, k, i) => n + (p[k] ?? 0) * 2 ** i, 0);
}
export const bitsFor = (address: number, k = 3) =>
  Object.fromEntries(
    lutKeys.slice(0, k).map((name, i) => [name, (address >> i) & 1]),
  );
export function lut(p: Params = lutDefaults) {
  const size = 2 ** p.k;
  const mask =
    ((BigInt(p.high) << 32n) | BigInt(p.low)) & ((1n << BigInt(size)) - 1n);
  const addr = selectAddress(p);
  const bits = Array.from({ length: size }, (_, i) =>
    Number((mask >> BigInt(i)) & 1n),
  );
  const levels = [bits];
  for (let j = 0; j < p.k; j++) {
    const prev = levels[j],
      s = (addr >> j) & 1;
    levels.push(
      Array.from({ length: prev.length / 2 }, (_, i) => prev[2 * i + s]),
    );
  }
  const y = levels.at(-1)![0],
    out = p.ff ? p.q : y;
  const wrong = bits.flatMap((v, i) => (v === aoiTruth(i) ? [] : [i]));
  const code = mask
    .toString(16)
    .toUpperCase()
    .padStart(size / 4, "0");
  return {
    mask,
    code,
    addr,
    bits,
    levels,
    y,
    out,
    pin: p.route && p.tap ? out : "Z",
    wrong,
    count: size - 1,
    functions: 2n ** BigInt(size),
  };
}
export function lutChange(p: Params, e: Params) {
  const next = { ...p, ...e };
  if ("k" in e && e.k !== p.k && !("low" in e && "high" in e))
    Object.assign(next, maskFields(lutMask(e.k)));
  return next;
}
export function editBit(p: Params, i: number) {
  if (!(Number.isInteger(i) && i >= 0 && i < 2 ** p.k)) throw Error("地址越界");
  return maskFields(lut(p).mask ^ (1n << BigInt(i)));
}

// AND terms use the rail convention [A,!A,B,!B,C,!C]. Take adjacent true
// minterms and combine pairs once. Retain isolated minterms.
export function programmable(p: Params) {
  const prom = p.array === 2;
  const mins = Array.from({ length: 8 }, (_, i) => [
    (i >> 2) & 1,
    (i >> 1) & 1,
    i & 1,
  ]);
  const on = mins.filter((_, i) => aoiTruth(i)),
    reduced: number[][] = [];
  for (const [i, v] of on.entries()) {
    let shared = false;
    on.forEach((w, j) => {
      const d = v.map((x, k) => (x === w[k] ? x : -1));
      if (d.filter((x) => x === -1).length === 1) {
        if (j > i) reduced.push(d);
        shared = true;
      }
    });
    if (!shared) reduced.push(v);
  }
  const terms = (prom ? mins : reduced).map((v, i) => {
    const enabled = !!(((p.enabled ?? 255) >> i) & 1);
    const refs = v.flatMap((b, j) => (b < 0 ? [] : [2 * j + (1 - b)]));
    const mask =
      refs.reduce((v, k) => v | (1 << k), 0) ^ (prom ? 0 : (p["and" + i] ?? 0));
    const links = Array.from({ length: 6 }, (_, j) => j).filter(
      (j) => (mask >> j) & 1,
    );
    const input = [p.a, p.b, p.c],
      match = links.every((j) => input[j >> 1] === 1 - (j & 1));
    const wired = prom ? !!aoiTruth(i) : true;
    const or =
      p.array === 1
        ? true
        : p.array === 2
          ? !!(((p.prom ?? 21) >> i) & 1)
          : !!(((p.or ?? 3) >> i) & 1);
    const present = prom || enabled;
    return {
      links,
      match,
      present,
      or,
      wired,
      pass: match && present && or,
      term:
        links.map((k) => (k & 1 ? "¬" : "") + "ABC"[k >> 1]).join("") || "1",
    };
  });
  return { terms, y: Number(terms.some((t) => t.pass)) };
}

export const physicalDefaults: Params = {
  ...pathDefaults,
  period: 450 * ps,
  pcq: 60 * ps,
  ccq: 22 * ps,
  setup: 45 * ps,
  hold: 35 * ps,
  tcd: 32 * ps,
  buffer: 0,
  a: 0,
  b: 1,
  c: 0,
  cell: 0,
  x0: 0,
  y0: 3,
  x1: 5,
  y1: 3,
  x2: 25,
  y2: 3,
  jog: 3,
  rs: 0.1,
  width: 0.2e-6,
  pitch: 100e-6,
  cd: 0.2e-9,
  drv: 0,
  rx: 0,
  branches: 0,
  track: 0,
  movable: 2,
};
export function placed(p: Params = physicalDefaults) {
  if (!(
    p.width > 0 &&
    p.pitch > 0 &&
    p.rs > 0 &&
    p.cd > 0 &&
    p.drv >= 0 &&
    p.rx >= 0
  ))
    throw Error("请检查线宽、方阻、端接或单位长度电容");
  const length =
    (Math.abs(p.x2 - p.x1) + Math.abs(p.y1 - p.jog) + Math.abs(p.y2 - p.jog)) *
    p.pitch;
  const r = (p.rs * length) / p.width,
    c = p.cd * length,
    far = p.rx + p.branches * 3 * fF;
  const ideal = 0.38 * r * c,
    wire = ideal + Math.LN2 * (p.drv * (c + far) + r * far);
  const left = (Math.abs(p.x1 - p.x0) + Math.abs(p.y1 - p.y0)) * p.pitch;
  const r0 = (p.rs * left) / p.width,
    c0 = p.cd * left;
  const first = 0.38 * r0 * c0 + Math.LN2 * r0 * (p.cell === 0 ? 6 : 4) * fF;
  // Library-free intrinsic timing arcs, independent of the wire. The
  // decomposed AOI path is NAND(A,B) → INV → NOR(AB,C).
  const arcs =
    p.cell === 0
      ? [{ type: "AOI21", delay: 48 * ps, pin: 6 * fF }]
      : [
          { type: "NAND2", delay: 32 * ps, pin: 4 * fF },
          { type: "INV", delay: 18 * ps, pin: 3 * fF },
          { type: "NOR2", delay: 36 * ps, pin: 5 * fF },
        ];
  const tpd = first + arcs.reduce((sum, v) => sum + v.delay, 0) + wire;
  const signoff = timing({ ...p, tpd });
  const collides = p.x0 + 3 > p.x1 || p.x1 + (p.cell ? 5 : 3) > p.x2;
  return {
    length,
    r,
    c,
    ideal,
    wire,
    far,
    first,
    arcs,
    tpd,
    signoff,
    collides,
  };
}
export function placementEdit(p: Params, e: Params) {
  const q = { ...p, ...e };
  for (const name of ["x0", "x1", "x2", "y0", "y1", "y2", "jog"])
    q[name] = Math.round(q[name]);
  return q;
}

export type Point = { x: number; y: number };
export const stickRows = [
  ["U", "Y", "U", "VDD"],
  ["Y", "X", "GND", "Y"],
];
export function stick(p: Params) {
  // Vertical gate centres in half-pitch units; gate strips are 1 u wide,
  // minimum edge spacing 2 u. Check spacing, crossing order and contacts.
  const poly = [2, 6 + p.move, 10];
  const gap = poly.slice(1).map((x, i) => x - poly[i] - 1);
  const clearance = gap
    .map((g, i) => ({ g, x: (poly[i] + poly[i + 1]) / 2, i }))
    .filter((t) => t.g < 2);
  const pads = stickRows.flatMap((row, j) =>
    row.map((net, i) => ({
      net,
      i,
      j,
      x: 4 * i,
      y: j === 0 ? 2 : 8,
      contact: !(j === 1 && i === 3 && p.missing),
    })),
  );
  const hits = pads.filter(
    (t) => t.contact && poly.some((x) => Math.abs(x - t.x) < 1),
  );
  const actualGraph = new Map<string, string>();
  // Each diffusion segment is isolated by the adjacent gates. An explicit
  // contact joins it to a named metal bus or leaves it without that connection.
  for (const pad of pads)
    actualGraph.set(
      pad.j + "-" + pad.i,
      pad.contact ? pad.net : "open-" + pad.j + "-" + pad.i,
    );
  const g = describeGate({ ...gateDefaults, ...p, kind: 3, useProject: 0 });
  const devices = stickRows.flatMap((_, j) =>
    poly.map((x, i) => {
      const [u, v] = [
        actualGraph.get(j + "-" + i)!,
        actualGraph.get(j + "-" + (i + 1))!,
      ];
      const same = g.n.devices.find(
        (f) =>
          f.side === (j ? "pdn" : "pun") &&
          f.gate === "ABC"[i] &&
          [g.take(f.a), g.take(f.b)].sort().join(",") ===
            [u, v].sort().join(","),
      );
      return { name: (j ? "N" : "P") + "ABC"[i], u, v, x, match: !!same };
    }),
  );
  return {
    poly,
    pads,
    gap,
    clearance,
    hits,
    devices,
    matches: devices.every((d) => d.match),
    clean: !hits.length && !clearance.length,
  };
}
export function aoiPath(p: Params) {
  const group = describeGate({ ...gateDefaults, ...p, kind: 3, useProject: 0 });
  const table = compareRows(group);
  const path = table.rows.find(
    (r) => r.inputs.A === p.a && r.inputs.B === p.b && r.inputs.C === p.c,
  )!;
  const inverterCount =
    2 * (Number(!!p.domino || !!p.keeper) + Number(!!p.domino && !!p.restore));
  // One precharge, three evaluation devices and a footer.
  const dynCount = 5 + inverterCount + Number(!!p.keeper);
  const active = p.evaluate === 1;
  const dynamic = active ? aoi21(p.a, p.b, p.c) : 1;
  const output = p.domino && !p.restore ? 1 - dynamic : dynamic;
  return {
    group,
    table,
    path,
    dynCount,
    dynamic,
    active,
    output,
    equal: active && (!p.domino || !!p.restore),
  };
}
