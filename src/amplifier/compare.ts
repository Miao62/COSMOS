import { analyze, design, effective, swing, models } from "./topologies";
import { conductance, solve } from "./mna";
import { formula } from "./formulas";
import type {
  ComparePreset,
  Design,
  TopologyId,
  LoadType,
  Values,
  PatchState,
} from "./types";
import { fmt } from "./units";
function sample(
  id: TopologyId,
  load: LoadType,
  patches: Partial<PatchState> = {},
  values: Partial<Values> = {},
) {
  const d = design(id, true);
  return {
    ...d,
    load,
    patches: { ...d.patches, ro1: true, ro2: true, ...patches },
    values: { ...d.values, ...values },
  };
}
const cs = () => sample("cs", "resistor"),
  active = () => sample("cs", "pmos");
const buffer = () =>
  sample("sf", "nmos", { rl: true, rsig: true }, { rsig: 50000, rl: 1000 });
export const presets: ComparePreset[] = [
  {
    name: "电阻 / 电流源",
    a: cs(),
    b: active(),
    note: "电流源提高负载阻抗，同时需要预留饱和压降。电阻偏置还需核对 ID·RD。",
  },
  {
    name: "二极管 / 电流源",
    a: sample("cs", "diode"),
    b: active(),
    note: "仅改变 PMOS 栅极接线。二极管连接多出 gₘ₂，栅极固定时负载只剩 rₒ₂。",
  },
  {
    name: "源极退化",
    a: cs(),
    b: sample("cs", "resistor", { rs: true }),
    note: "源退化降低有效跨导并提高管子输出电阻，还要留出 ID·RS 的直流压降。",
  },
  {
    name: "源随体效应",
    a: design("sf", true),
    b: sample("sf", "ideal", { body: true, ro1: false }),
    note: "体接地增加源端反馈，使增益和输出电阻同时下降。",
  },
  {
    name: "直驱 / Buffer",
    a: buffer(),
    b: buffer(),
    direct: true,
    note: "比较同一信号源与负载。跟随器隔离前级，代价是额外偏置电流与直流电平偏移。",
  },
  {
    name: "共源 / Cascode",
    a: active(),
    b: sample("cascode", "stack"),
    note: "叠接提高上下支路阻抗，同时压缩摆幅。低阻外部负载会削弱增益优势。",
  },
  {
    name: "共栅低 / 高负载",
    a: sample("cg", "resistor", { body: true, rsig: true }, { rd: 500 }),
    b: sample("cg", "resistor", { body: true, rsig: true }, { rd: 100000 }),
    note: "有限 rₒ 使 Rin 随 RD′ 增大。比较节点增益与源内阻分压后的总增益。",
  },
  {
    name: "互补 / 普通共源",
    a: sample("comp-cs", "push"),
    b: active(),
    note: "两个栅极都受驱动时跨导相加。采用相同 PMOS 输出电阻时，两者的输出电阻相同。",
  },
];
export function directGain(rsig: number, rl: number) {
  if (rsig === 0) return 1;
  if (rsig === Infinity) return null;
  return solve({
    mos: [],
    branches: [{ a: "in", b: "out", g: conductance(rsig) }],
    gSig: Infinity,
    gLoad: conductance(rl),
  }).avNode;
}
export function compare(d: Design, direct = false) {
  const v = effective(d),
    r = analyze(d),
    ast = formula(d, r);
  const gain = direct ? directGain(v.rsig, v.rl) : r.avTotal,
    current = direct ? 0 : v.id;
  const span = swing(d, v.vdd / 2);
  return [
    direct ? "直驱" : models[d.topology].name,
    fmt(direct ? 1 : r.avNode),
    fmt(gain),
    fmt(direct ? null : r.gmEff, "S"),
    fmt(direct ? v.rl : r.rin, "Ω"),
    fmt(direct ? v.rsig : r.rout, "Ω"),
    fmt(direct ? 1 / (1 / v.rsig + 1 / v.rl) : r.routLoaded, "Ω"),
    fmt(current, "A"),
    fmt(current * v.vdd, "W"),
    direct ? "—" : fmt(span.span, "V"),
    fmt(
      current && r.gmEff !== null ? Math.abs(r.gmEff) / current : null,
      "S/A",
    ),
    fmt(gain === null ? null : (0.001 * Math.abs(gain)) / v.rl, "A"),
    direct
      ? "—"
      : (ast.applicable ? "适用" : "慎用") + " · " + fmt(ast.error, "%"),
  ];
}
export const rows = [
  "结构",
  "Av · 节点",
  "Av · 系统",
  "Gm · 短路",
  "Rin",
  "Rout · 自身",
  "Rout ∥ RL",
  "偏置 ID",
  "静态功耗估计",
  "饱和窗口估计",
  "|Gm| / ID",
  "|IL| @ 1 mV",
  "近似条件 · 误差",
];
