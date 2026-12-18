import { layout } from "../../core/layout";
import { rowIndex } from "../../core/simulator";
import {
  blue,
  dim,
  gold,
  mint,
  red,
  violet,
  action,
  choice,
  fmt,
  grid,
  slider,
  trace,
  type Lesson,
  type Ctx,
  type Action,
  type Graph,
  type Params,
  type Control,
} from "../../studio/types";
import { T, Dot, Gnd, Supply, Group, Wire, Cap, Box } from "../../studio/svg";
import {
  gateDefaults,
  describeGate,
  compareRows,
  edgeDelay,
  gateNames,
  gateSnapshot,
  changeGate,
  conditional,
  inputKey,
  flip,
  fromInputs,
  type GateNet,
} from "../../digital/logic/gates";
import { fF } from "../../digital/logic/stack";
import type { State } from "../../core/types";
export const ink = (v: State | number | string) =>
  v === 1 ? mint : v === 0 ? blue : v === "Z" ? gold : red;
export const yes = (v: boolean) => (v ? "满足" : "违例");
export const text = (x: number, unit = "", d = 3) =>
  Number.isFinite(x) ? fmt(x, unit, d) : "—";
export const symbol = (v: string) => v.replace("~", "¬");
export const abc = (p: Params, names = ["A", "B", "C"]) =>
  names.map((name, i) =>
    action(
      name + "  " + p[inputKey(i)],
      { [inputKey(i)]: flip(p[inputKey(i)]) },
      !!p[inputKey(i)],
    ),
  );
export const timeLink = (
  tpd: number,
  note = "复制当前 RC 预算。请按最小角另设污染延迟。",
): Action => ({
  label: "检查寄存器时序",
  disabled: !Number.isFinite(tpd) || tpd <= 0,
  send: {
    target: "timing",
    values: { tpd, locked: 1, buffer: 0, branch: 0 },
    note,
  },
});
export function toSynth(g: GateNet): Action {
  return {
    label: "在综合器中编辑",
    send: {
      target: "synthesizer",
      project: gateSnapshot(g),
      values: {},
      name: g.project.name,
      note:
        "复制 " +
        g.project.expression +
        "、输入向量、拓扑和尺寸。可在综合器中撤销。",
    },
  };
}
export function Reality({
  g,
  ctx,
  w = 760,
  h = 342,
  show = true,
}: {
  g: GateNet;
  ctx: Ctx;
  w?: number;
  h?: number;
  show?: boolean;
}) {
  const { n, sim, take } = g,
    lay = layout(n),
    box = lay.bounds;
  const side = show && box.w < 750;
  const scale = Math.min(
    (w - (side ? 287 : 10)) / box.w,
    (h - 4) / (box.h - 38),
    1.48,
  );
  // Spend spare horizontal space on branch separation, keeping all gates
  // and inter-stage wire endpoints at identical transformed coordinates.
  const spread = Math.min(1.95,Math.max(1,(w-(side?287:10))/(box.w*scale)))
  const sx = (x:number)=>x*spread
  const big=spread>1.32
  const X = (w - sx(box.w) * scale) / 2 - sx(box.x) * scale,
    Y = h / 2;
  const netInk = (k: string) =>
    ctx.focus === take(k) ? "#fff" : ink(sim.nodes[k]);
  const addresses: Record<string, boolean> = {};
  const named = lay.wires.filter((line) => {
    if (take(line.net) === line.net || addresses[line.net]) return false;
    addresses[line.net] = true;
    return true;
  });
  const bits = n.vars.slice(0, 4);
  const stage = edgeDelay(g);
  return (
    <>
      {side && (
        <g>
          <T x={28} y={47} anchor="start" size={12} color={dim}>
            输入 · 点击切换
          </T>
          {bits.map((k, i) => (
            <Group
              key={k}
              id={inputKey(i)}
              title={"切换 " + k}
              onClick={() => ctx.set({ [inputKey(i)]: flip(g.bits[k]) })}
            >
              <rect
                x={28}
                y={65 + 48 * i}
                width="91"
                height="34"
                rx="5"
                fill="#11202e"
                stroke={ink(g.bits[k])}
                strokeOpacity=".43"
              />
              <T x={41} y={82 + 48 * i} anchor="start">
                {k}
              </T>
              <T
                x={103}
                y={82 + 48 * i}
                color={ink(g.bits[k])}
                anchor="end"
                bold
              >
                {g.bits[k]}
              </T>
            </Group>
          ))}
          <T x={28} y={h - 49} anchor="start" color={dim} size={12}>
            Bₚ 接 VDD
          </T>
          <T x={28} y={h - 29} anchor="start" color={dim} size={12}>
            Bₙ 接 GND
          </T>
          <T x={w - 134} y={47} anchor="start" color={dim} size={12}>
            输出 · {g.project.name.slice(0, 9)}
          </T>
          <T
            x={w - 134}
            y={82}
            anchor="start"
            color={ink(sim.output)}
            size={25}
            bold
            id="Y"
          >
            Y = {sim.output}
          </T>
          <T x={w - 134} y={119} anchor="start" color={dim} size={13}>
            核心通路
          </T>
          <T
            x={w - 134}
            y={142}
            anchor="start"
            color={ink(sim.output)}
            size={16}
          >
            {text(stage.ron, "Ω")}
          </T>
          {named.slice(0, 4).map((a, i) => (
            <T
              key={a.net}
              id={take(a.net)}
              x={w - 134}
              y={185 + 25 * i}
              color={netInk(a.net)}
              anchor="start"
            >
              {take(a.net)} =
              {sim.nodes[a.net] === "Z" ? "Z · 浮置" : sim.nodes[a.net]}
            </T>
          ))}
          <T x={w - 134} y={h - 30} anchor="start" size={12} color={dim}>
            导通描边 · 无静流
          </T>
        </g>
      )}
      <g
        transform={"translate(" + X + " " + Y + ") scale(" + scale + ")"}
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        {lay.wires.map((l, i) => {
          const active = l.owners.some((id) => sim.active.has(id)),
            c = netInk(l.net);
          return (
            <Group
              key={l.id + i}
              title={take(l.net) + " · " + l.net}
              id={take(l.net)}
            >
              <path
                d={"M" + sx(l.x1) + " " + l.y1 + "L" + sx(l.x2) + " " + l.y2}
                stroke={c}
                opacity={
                  active ||
                  sim.nodes[l.net] === "Z" ||
                  ctx.focus === take(l.net)
                    ? 1
                    : 0.53
                }
                strokeWidth={active ? 2.55 : 1.6}
              />
            </Group>
          );
        })}
        {lay.joints.map((l, i) => (
          <Dot key={i} x={sx(l.x)} y={l.y} color={netInk(l.net)} id={take(l.net)} />
        ))}
        {lay.frames.map((f) => (
          <g key={f.stage.id}>
            <Supply x={sx(f.x)} y={f.top} color={mint} />
            <Gnd x={sx(f.x)} y={f.bottom} color={blue} />
            <Dot
              id={f.stage.output}
              x={sx(f.pin)}
              y={0}
              color={netInk(f.stage.output)}
            />
            <T
              id={f.stage.output}
              x={sx(f.pin) - 5}
              y={-15} size={17}
              color={netInk(f.stage.output)}
              bold
            >
              {symbol(f.stage.output)}
            </T>
          </g>
        ))}
        {named.map((a) => (
          <g key={a.net}>
            <Dot x={sx(a.x2)} y={a.y2} r={3} color={netInk(a.net)} />
            <T
              id={take(a.net)}
              x={sx(a.x2) - 9}
              y={a.y2 - 10}
              color={netInk(a.net)}
              size={big?18:16}
              anchor="end"
            >
              {take(a.net)}
            </T>
          </g>
        ))}
        {lay.cells.map((l) => {
          const j=g.circuit.devices.findIndex(v=>v.id===l.id),d = g.circuit.devices[j],
            p = l.side === "pun",
            on = sim.on.has(l.id),
            active = sim.active.has(l.id);
          const c = active ? (p ? mint : blue) : on ? violet : "#687b91";
          const k = "w" + j,
            gate = l.gate.replace(/^~/, "");
          const ni = n.vars.indexOf(gate);
          return (
            <g key={l.id} transform={"translate(" + sx(l.x) + " " + l.y + ")"}>
              <Group
                id={k}
                title={
                  l.label +
                  " · " +
                  l.id +
                  "　W/L " +
                  g.w[l.id] +
                  "　G " +
                  l.gate +
                  "　D " +
                  take(d.d) +
                  "　S " +
                  take(d.s) +
                  "　B " +
                  d.b +
                  " · " +
                  (active ? "完整通路" : on ? "开关导通" : "截止")
                }
              >
                <rect
                  x="-17"
                  y="-21"
                  width="46"
                  height="42"
                  fill="transparent"
                />
                <path
                  d={"M0 -19V-11H-9M-9 11H0V19M-13 -12V12M"+sx(-29)+" 0H-13"}
                  fill="none"
                  stroke={c}
                  strokeWidth={2}
                />
                <path d="M-9 -13V13" stroke={c} strokeWidth={on ? 4 : 2.5} />
                <path d={p ? "M-7 -11l6 -3v6Z" : "M-1 11l-6 -3v6Z"} fill={c} />
                <T x={8} y={-10} size={big?20:17} anchor="start" color={c}>
                  {l.label}
                </T>
                <T x={8} y={12} size={big?17.5:14.5} anchor="start" color={c}>
                  ×{text(g.w[l.id])}
                </T>
              </Group>
              {ni >= 0 && (
                <T
                  id={inputKey(ni)}
                  x={sx(-29)-4}
                  y={0}
                  size={big?20:17}
                  color={ink(sim.nodes[l.gate])}
                  anchor="end"
                  onClick={() =>
                    ctx.set({ [inputKey(ni)]: flip(g.bits[gate]) })
                  }
                >
                  {symbol(l.gate)}
                </T>
              )}
            </g>
          );
        })}
      </g>
    </>
  );
}

export function truthBox(
  g: GateNet,
  rows: ReturnType<typeof compareRows>["rows"],
  ctx: Ctx,
) {
  const { n, bits } = g,
    which = rowIndex(n.vars, bits);
  return (
    <div className="logic-truth">
      <table className="st-table">
        <thead>
          <tr>
            <th>地址</th>
            {n.vars.map((k) => (
              <th key={k}>{k}</th>
            ))}
            <th>Y</th>
            <th>RC₅₀</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr
              key={String(r.i)}
              aria-current={which === r.i ? "true" : undefined}
              onClick={() => ctx.set(fromInputs(n, r.inputs))}
            >
              <td>
                <button type="button" title={"载入第 " + String(r.i) + " 行"}>
                  {String(r.i).padStart(2, "0")}
                </button>
              </td>
              {n.vars.map((k) => (
                <td key={k} style={{ color: ink(r.inputs[k]) }}>
                  {r.inputs[k]}
                </td>
              ))}
              <td style={{ color: r.y === r.expected ? ink(r.y) : red }}>
                {r.y}
              </td>
              <td>{text(r.delay, "s")}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
export function widthControls(g: GateNet): Control[] {
  return g.n.devices
    .slice(0, 128)
    .map((d, i) =>
      slider(
        "w" + i,
        (d.side === "pun" ? "P" : "N") +
          (i + 1) +
          " · " +
          symbol(d.gate) +
          "　W/L",
        0.25,
        Math.max(16, g.w[d.id]),
        "",
        0.25,
        { group: "器件尺寸", advanced: true, defaultValue: g.w[d.id] },
      ),
    );
}
const mapV = (a: State) => (typeof a === "number" ? a : NaN);
export function truthGraph(
  g: GateNet,
  t: ReturnType<typeof compareRows>,
): Graph {
  const { n } = g,
    idx = Number(rowIndex(n.vars, g.bits));
  return {
    title: "真值表",
    unit: "",
    x: t.rows.map((r) => Number(r.i)),
    cursor: idx,
    yMin: -0.15,
    yMax: 1.36,
    lines: [
      {
        ...trace(
          "Y",
          t.rows.map((r) => mapV(r.y)),
          mint,
          "Y",
        ),
        step: true,
      },
      {
        ...trace(
          "目标",
          t.rows.map((r) => r.expected),
          dim,
        ),
        step: true,
        dash: true,
      },
    ],
    pick: (_, __, i) => fromInputs(n, t.rows[i].inputs),
    caption: "横轴为输入向量的二进制地址 · 点击切换输入",
  };
}
export const gateNet: Lesson = {
  id: "gate-net",
  title: "互补逻辑门",
  group: "静态逻辑",
  question: "切换 A、B、C，沿高亮支路找到 Y 的电平。",
  initial: gateDefaults,
  adjust: changeGate,
  solve(p) {
    const g = describeGate(p),
      rows = compareRows(g),
      q = edgeDelay(g),
      { n, sim } = g;
    const id = Number(rowIndex(n.vars, g.bits)),
      sweep = n.vars[p.sweep],
      axis = grid(0, p.vdd, 121);
    const has = !!sweep && n.devices.length <= 30 && !n.shorts.length;
    const plots: Graph[] = [];
    if (has)
      plots.push({
        title: "条件 VTC",
        x: axis,
        unit: "V",
        xUnit: "V",
        cursor: g.bits[sweep] * p.vdd,
        lines: [
          trace(
            "Y",
            axis.map((t) => conditional(g, t)),
            mint,
            "Y",
          ),
          { ...trace(sweep, axis, blue, inputKey(p.sweep)), dash: true },
        ],
        yMin: 0,
        yMax: p.vdd * 1.08,
        caption:
          "只扫 " +
          sweep +
          "，其余输入保持不动 · 实线为直流工作点，断点表示无确定解",
      });
    plots.push(truthGraph(g, rows), {
      ...truthGraph(g, rows),
      title: "通路延迟",
      unit: "s",
      yMin: 0,
      yMax: undefined,
      lines: [
        trace(
          "预算",
          rows.rows.map((r) => r.delay),
          gold,
          "cl",
        ),
      ],
      caption: "横轴为输入地址 · 最慢的前置反相器加核心级与输出级 RC 预算",
    });
    const match = rows.correct === rows.rows.length;
    const first = n.vars.slice(0, 3);
    const note =
      typeof sim.output !== "number"
        ? sim.output === "Z"
          ? "Y 浮置，前一时刻的电荷未知。"
          : "输出存在争用或控制状态不确定。"
        : !match
          ? "网表和目标函数不一致，请核对高亮行。"
          : !has
            ? "本拓扑仅提供开关网络与 RC 预算。条件 VTC 限于 30 管以内、无短接的互补门。"
            : undefined;
    const sweepCap = g.caps[sweep] ?? 0;
    return {
      model: g.project.name + " · " + g.project.mode,
      width: 760,
      height: 342,
      views: ["开关网络", "节点与负载"],
      metrics: [
        ["输出 Y", String(sim.output), "", "Y"],
        ["晶体管", n.devices.length, "个"],
        ["通路 RC₅₀", q.delay, "s", "cl"],
        [
          "逐行匹配",
          rows.correct + " / " + rows.rows.length,
          "",
          undefined,
          match ? "ok" : "bad",
        ],
        ["核心电阻", q.ron, "Ω", "r0"],
        [(sweep ?? "端口") + " 输入", sweepCap, "F", "sweep"],
        ["归一化 ΣW", g.area],
        ["前置 / 输出", n.inputInv + " / " + n.outputInv],
        ["最大预算", rows.worst, "s", "cl"],
      ],
      actions: [
        ...first.map((name, i) =>
          action(
            name + " " + g.bits[name],
            { [inputKey(i)]: flip(g.bits[name]) },
            !!g.bits[name],
          ),
        ),
        ...(n.vars.length > 3
          ? [
              action(
                "下一组",
                fromInputs(
                  n,
                  rows.rows[
                    (rows.rows.findIndex((r) => r.i === BigInt(id)) + 1) %
                      rows.rows.length
                  ].inputs,
                ),
              ),
            ]
          : []),
      ],
      controls: [
        ...n.vars
          .slice(3)
          .map((name, i) => choice(inputKey(i + 3), name, ["0", "1"])),
        ...(n.vars.length > 1 ? [choice("sweep", "扫描端口", n.vars)] : []),
        slider("cl", "输出负载 Cʟ", 1 * fF, 200 * fF, "F", undefined, {
          log: true,
        }),
        slider("vdd", "电源 VDD", 0.8, 2, "V", 0.01),
        ...widthControls(g),
        slider("r0", "单位 Rₙ", 500, 20000, "Ω", 50, {
          advanced: true,
          group: "单位开关",
        }),
        slider("c0", "单位 Cg", 0.2 * fF, 4 * fF, "F", undefined, {
          advanced: true,
        }),
      ],
      links: [
        toSynth(g),
        {
          label: "NAND / NOR 内部节点",
          send: {
            target: "nand-stack",
            values: {
              cl: p.cl,
              vdd: p.vdd,
              nor: Number(!p.useProject && p.kind === 2),
              ...(!p.useProject && [1, 2].includes(p.kind)
                ? {
                    near:
                      p.kind === 1
                        ? p.r0 / g.w[n.devices[2].id]
                        : (2 * p.r0) / g.w[n.devices[1].id],
                    far:
                      p.kind === 1
                        ? p.r0 / g.w[n.devices[3].id]
                        : (2 * p.r0) / g.w[n.devices[0].id],
                  }
                : {}),
            },
            note: "传递电源和负载。NAND2 与 NOR2 同时传递两个串联器件的通路电阻。",
          },
        },
        timeLink(
          rows.worst,
          "当前真值页的最坏 RC 预算，包含内部生成的补码与输出反相。",
        ),
      ],
      warning: note,
      plots,
      extras: (ctx) => (
        <>
          <h4>
            {p.useProject ? "来自综合器 · " + g.project.name : "逻辑拓扑"}
          </h4>
          <div className="st-inline">
            {gateNames.map((name, i) => (
              <button
                key={name}
                aria-pressed={!p.useProject && p.kind === i}
                onClick={() => ctx.set({ kind: i })}
              >
                {name}
              </button>
            ))}
            {p.project > 0 && (
              <button
                aria-pressed={!!p.useProject}
                onClick={() => ctx.set({ useProject: 1 })}
              >
                导入网表
              </button>
            )}
          </div>
          <h4>Y = {symbol(g.project.expression)}</h4>
          {truthBox(g, rows.rows, ctx)}
          {rows.count > 64 && (
            <div className="st-inline">
              <button
                disabled={!p.bank}
                onClick={() => ctx.set({ bank: p.bank - 1 })}
              >
                前 64 行
              </button>
              <button
                disabled={(p.bank + 1) * 64 >= rows.count}
                onClick={() => ctx.set({ bank: p.bank + 1 })}
              >
                后 64 行
              </button>
            </div>
          )}
        </>
      ),
      formula:
        "Y = " + symbol(g.project.expression) + "　　t₅₀ ≈ ln(2) · Rₒₙ Cʟ",
      terms: { Y: "Y", Rₒₙ: "r0", Cʟ: "cl" },
      steps: [
        "从 Y 为 0 的条件生成下拉树。串联要求同时导通，并联只需一条路径。上拉网络取对偶，低栅压打开 PMOS。",
        "开关网络直接读取综合器的器件 ID。高亮表示可连通，静态等电位时电流为零。Z 表示节点浮置，X 表示可能争用。",
        "每只 n 管 R₀/W，每只 p 管 2R₀/W。由实际串并联树得到核心 " +
          text(q.ron, "Ω") +
          "。下一级门电容按每单位宽 " +
          text(p.c0, "F") +
          " 求和，另计输出负载。",
        "分段预算为前置反相 " +
          text(q.input, "s") +
          "、核心 " +
          text(q.core, "s") +
          "、输出反相 " +
          text(q.output, "s") +
          " 之和。假设最慢前置级参与切换，忽略内部扩散与 slew。双轨模式假定外部提供互补信号。",
        "条件 VTC 逐级解长沟道节点 KCL。μCox 取 n/p 各 200/100 µA/V²，阈值幅度 0.4 V，λ 为 0.045 V⁻¹，忽略体效应。它独立于上面的等效开关电阻。",
      ],
      insight:
        "点晶体管可改 W/L。加宽能减小导通电阻，也会加大驱动它的前级负载。",
      details: () => (
        <div style={{ overflowX: "auto" }}>
          <table className="st-table">
            <thead>
              <tr>
                {["器件 ID", "G", "D", "S", "B", "W/L"].map((k) => (
                  <th key={k}>{k}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {g.circuit.devices.map((t) => (
                <tr key={t.id}>
                  <td>{t.id}</td>
                  <td>{t.g}</td>
                  <td>{g.take(t.d)}</td>
                  <td>{g.take(t.s)}</td>
                  <td>{t.b}</td>
                  <td>{text(t.wl)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ),
      diagram: (ctx) =>
        ctx.view === "开关网络" ? (
          <Reality g={g} ctx={ctx} />
        ) : (
          <g>
            <Reality w={460} g={g} ctx={ctx} show={false} />
            <T x={589} y={48} color={dim}>
              负载与级间节点
            </T>
            {q.stages.slice(0, 5).map((d, i) => (
              <g key={i}>
                <T x={481} y={82 + i * 37} color={ink(d.val)} anchor="start">
                  {symbol(d.net)} = {d.val}
                </T>
                <T x={696} y={82 + i * 37} anchor="end">
                  {text(d.c, "F")}
                </T>
              </g>
            ))}
            <Wire d="M476 258H687" color={ink(sim.output)} />
            <Dot x={601} y={258} />
            <Cap x={601} y={290} horizontal={false} label="Cʟ" id="cl" />
            <Gnd x={601} y={322} />
            <T x={672} y={243}>
              Y
            </T>
          </g>
        ),
      probe: (ctx) =>
        ctx.plot === "条件 VTC"
          ? [
              ["扫描 " + sweep, ctx.x, "V", "sweep"],
              ["Y · DC", ctx.at("Y"), "V", "Y"],
              ["开关态 Y", String(sim.output), "", "Y"],
            ]
          : [
              ["Y", String(sim.output), "", "Y"],
              ["PUN / PDN", n.stack.pun + " / " + n.stack.pdn],
              [
                "浮置节点",
                Object.values(sim.nodes).filter((x) => x === "Z").length,
                "个",
              ],
            ],
    };
  },
};
