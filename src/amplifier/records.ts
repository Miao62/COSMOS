import type { Design, TopologyId } from "./types";
import { design } from "./topologies";
export interface AmpHandoff {
  seq: number;
  name?: string;
  topology: TopologyId;
  patch?: {
    gm?: number;
    ro1?: number;
    gmb?: number;
    rd?: number;
    rs?: number;
    load?: "resistor" | "pmos" | "ideal";
    gm2?: number;
    ro2?: number;
    vdd?: number;
    id?: number;
    enableRs?: boolean;
    enableRo?: boolean;
    enableBody?: boolean;
  };
}
type Version = { name: string; d: Design };
type Versions = { chosen: number; list: Version[]; seq?: number };
export type AmpBank = Partial<Record<TopologyId, Versions>>;
function original(k: TopologyId): Versions {
  return { chosen: 0, list: [{ name: "本章设计", d: design(k) }] };
}
export function activeDesign(bank: AmpBank, k: TopologyId) {
  const versions = bank[k] ?? original(k);
  return versions.list[versions.chosen].d;
}
export function editDesign(bank: AmpBank, d: Design): AmpBank {
  const k = d.topology;
  const v = bank[k] ?? original(k);
  const list = [...v.list];
  list[v.chosen] = { ...list[v.chosen], d };
  return { ...bank, [k]: { ...v, list } };
}
export function chooseDesign(
  bank: AmpBank,
  k: TopologyId,
  index: number,
): AmpBank {
  const v = bank[k];
  if (!v?.list[index]) return bank;
  return { ...bank, [k]: { ...v, chosen: index } };
}
export function receiveDesign(bank: AmpBank, handoff: AmpHandoff): AmpBank {
  const k = handoff.topology,
    v = bank[k] ?? original(k);
  if (!handoff.patch || v.seq === handoff.seq) return bank;
  const base = design(handoff.topology);
  const pt = handoff.patch;
  const merged: Design = pt
    ? {
        ...base,
        linked: false,
        load: pt.load ?? base.load,
        patches: {
          ...base.patches,
          rs: pt.enableRs ?? base.patches.rs,
          ro2: pt.ro2 !== undefined ? isFinite(pt.ro2) : base.patches.ro2,
          ro1: pt.enableRo ?? base.patches.ro1,
          body: pt.enableBody ?? base.patches.body,
        },
        values: {
          ...base.values,
          gm2: pt.gm2 ?? base.values.gm2,
          ro2: pt.ro2 && isFinite(pt.ro2) ? pt.ro2 : base.values.ro2,
          vdd: pt.vdd ?? base.values.vdd,
          id: pt.id ?? base.values.id,
          gm: pt.gm ?? base.values.gm,
          ro1: pt.ro1 ?? base.values.ro1,
          gmb: pt.gmb ?? base.values.gmb,
          rd: pt.rd ?? base.values.rd,
          rs: pt.rs ?? base.values.rs,
        },
      }
    : base;
  const list = [
    ...v.list,
    { name: handoff.name?.trim() || "跨章复制 " + v.list.length, d: merged },
  ];
  return { ...bank, [k]: { list, chosen: list.length - 1, seq: handoff.seq } };
}
