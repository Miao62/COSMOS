import { T, Dot, Wire, Cap, Mos, Gnd, Supply, Box } from "../../studio/svg";
import {
  blue,
  mint,
  gold,
  dim,
  violet,
  fmt,
  choice,
  slider,
  toggle,
  trace,
  type Ctx,
  type Lesson,
  type Action,
  type Model,
  type Params,
  type Graph,
  type Control,
  type Metric,
} from "../../studio/types";
import {
  dram,
  dramDefaults as defaults,
  type Dram,
  type DRPoint,
  threeT,
} from "../../digital/memory/dram";
import {
  cell,
  cellKey,
  flash,
  flashDefaults,
} from "../../digital/memory/array";
import { sram, sramDefaults } from "../../digital/memory/sram";
import { linear, times, digital } from "../../digital/memory/numeric";
import { pass } from "../../digital/mos";
import {
  MiniArray,
  Hmos,
  Switch,
  Meter,
  SRAMCell,
  binary,
  adv,
  send,
  volts,
} from "./symbols";
import { CCPair } from "./Sense";
import { cellPlots, maxCellPulse } from "./Sram";
import { GateSection } from "./Array";

export function DRCell({
  z,
  p,
  pick,
}: {
  z: DRPoint;
  p: Dram;
  pick?: (node: string) => void;
}) {
  const ref = p.vdd / 2;
  return (
    <>
      <T x={32} y={24} color={mint} anchor="start" size={15} bold>
        {z.phase}
      </T>
      <T x={32} y={49} color={dim} anchor="start" size={13}>
        {z.cycle ? "第 " + z.cycle + " 读" : "1T · 1C"}
      </T>
      <Wire d="M254 38H464M359 38V28" color={z.pre ? mint : dim} id="PRE" />
      <T
        x={359}
        y={16}
        id="PRE"
        onClick={() => pick?.("PRE")}
        size={13}
        color={z.pre ? mint : dim}
      >
        VDD/2 · {volts(ref)}
      </T>
      {[false, true].map((right) => {
        const x = right ? 464 : 254,
          c = right ? violet : blue,
          v = right ? z.blb : z.bl,
          id = right ? "BLB" : "BL";
        return (
          <g key={id}>
            <Wire d={"M" + x + " 38V50M" + x + " 72V181"} id={id} color={c} />
            <Switch x={x} y={61} closed={z.pre} id="PRE" />
            <T
              x={x + (right ? 30 : -30)}
              y={61}
              color={z.pre ? mint : dim}
              id="PRE"
              onClick={() => pick?.("PRE")}
              size={12}
            >
              PRE
            </T>
            <T
              x={x + (right ? -9 : 9)}
              y={94}
              anchor={right ? "end" : "start"}
              id={id}
              onClick={() => pick?.(id)}
              color={c}
              bold
            >
              {id} {volts(v)}
            </T>
            <Dot x={x} y={137} color={c} id={id} />
            <Cap x={x} y={213} color={c} id={id} />
            <Gnd x={x} y={245} />
            <T
              x={x + (right ? -19 : 19)}
              y={213}
              anchor={right ? "end" : "start"}
              color={c}
              size={12}
            >
              C{id}
            </T>
          </g>
        );
      })}
      <Box
        x={317}
        y={116}
        w={84}
        h={43}
        label={z.sae ? "SA · 开" : "SA · 断"}
        id="SAE"
        onClick={() => pick?.("SAE")}
        color={z.sae ? mint : dim}
      />
      <Wire d="M401 137H464" color={violet} id="BLB" />
      <Wire d="M254 137H317" color={blue} id="BL" />
      <T
        x={359}
        y={179}
        size={13}
        color={z.sae ? mint : dim}
        id="SAE"
        onClick={() => pick?.("SAE")}
      >
        SAE {Number(z.sae)}
      </T>
      <Wire d="M254 137H194" id="BL" color={blue} flow={z.i} />
      <Hmos x={162} y={137} id="MA" on={z.on} i={-z.i} />
      <Wire d="M130 137H64V181" id="X" color={mint} flow={z.i} />
      <T
        x={162}
        y={83}
        id="WL"
        onClick={() => pick?.("WL")}
        color={z.wl ? gold : dim}
        size={13}
      >
        WL {volts(z.wl)}
      </T>
      <T x={162} y={159} color={z.on ? blue : dim} size={13} id="MA">
        Mₐ
      </T>
      <T x={64} y={116} color={mint} id="X" bold>
        X {volts(z.x)}
      </T>
      <Dot x={64} y={137} color={mint} id="X" />
      <Cap x={64} y={213} color={mint} label="Ccell" id="X" />
      <Gnd x={64} y={245} />
      <Wire d="M254 77H286" color={z.driver ? gold : dim} id="write" />
      <Dot x={254} y={77} color={blue} />
      <Switch x={297} y={77} horizontal closed={z.driver} id="write" />
      <T
        x={317}
        y={77}
        anchor="start"
        color={z.driver ? gold : dim}
        size={12}
        id="write"
      >
        写 {p.bit}
      </T>
      <Meter
        x={28}
        y={271}
        w={185}
        label="Qₓ"
        value={p.cl * z.x}
        full={p.cl * p.vdd}
        color={mint}
        id="X"
      />
      <Meter
        x={270}
        y={271}
        w={208}
        label="QBL"
        value={p.cbl * z.bl}
        full={p.cbl * p.vdd}
        color={blue}
        id="BL"
      />
    </>
  );
}
function LayoutPair({ p, diff }: { p: Dram; diff: number }) {
  return (
    <>
      {[0, 1].map((folded) => {
        const x = folded ? 379 : 21;
        return (
          <g key={x} transform={"translate(" + x + " 0)"}>
            <T x={159} y={22} bold>
              {folded ? "折叠位线 · Folded" : "开放位线 · Open"}
            </T>
            <rect
              x="32"
              y="56"
              width="257"
              height="66"
              fill="#102033"
              stroke="#2c445f"
              rx={3}
            />
            <rect
              x="32"
              y="158"
              width="257"
              height="66"
              fill="#102033"
              stroke="#2c445f"
              rx={3}
            />
            {[0, 1, 2, 3, 4].map((i) => {
              const c = 54 + i * 51;
              return (
                <g key={c}>
                  <Wire
                    d={"M" + c + " 46V131"}
                    color={i === 2 ? blue : dim}
                    id={i === 2 ? "BL" : undefined}
                  />
                  <Wire
                    d={
                      folded ? "M" + (c + 12) + " 46V131" : "M" + c + " 150V233"
                    }
                    color={i === 2 ? violet : dim}
                    id={i === 2 ? "BLB" : undefined}
                  />
                  {folded === 1 && (
                    <Wire
                      d={"M" + c + " 150V233M" + (c + 12) + " 150V233"}
                      color={dim}
                    />
                  )}
                </g>
              );
            })}
            <Wire d="M20 89H304" color={mint} id="WL" />
            <Dot x={156} y={89} color={blue} />
            <Box
              x={117}
              y={130}
              w={84}
              h={21}
              label="SA"
              id="SAE"
              color={gold}
            />
            <T x={71} y={106} color={blue} size={12}>
              BL
            </T>
            <T x={229} y={folded ? 106 : 181} color={violet} size={12}>
              BLB
            </T>
            <T x={162} y={257} color={mint}>
              ΔBL {volts(diff)}
            </T>
            <T x={162} y={280} color={dim} size={12}>
              共模 {volts(p.common)} · 单侧 {volts(p.noise)}
            </T>
          </g>
        );
      })}
    </>
  );
}
type MemParams = Dram & Params;
const maxHold = 25e-3,
  maxWrite = 20e-9;
const commonControls = () => [
  choice("tech", "存储", ["DRAM", "SRAM", "Flash"], { group: "同一比特" }),
];
function commonActions(p: MemParams): Action[] {
  return [
    {
      label: "写 1",
      set: { bit: 1, phase: 0 },
      active: p.phase === 0 && p.bit === 1,
    },
    {
      label: "写 0",
      set: { bit: 0, phase: 0 },
      active: p.phase === 0 && !p.bit,
    },
    { label: "等待", set: { phase: 1 }, active: p.phase === 1 },
    { label: "读取", set: { phase: 2 }, active: p.phase === 2 },
  ];
}
function extraPhases(ctx: Ctx, events: number[]) {
  return (
    <div className="st-inline">
      {["预充", "分享", "感放", "关断", "二读"].map((label, i) => (
        <button key={i} type="button" onClick={() => ctx.seek(events[i])}>
          {label}
        </button>
      ))}
    </div>
  );
}
function unique(rows: DRPoint[]) {
  const data: DRPoint[] = [];
  for (const z of rows) {
    if (data.at(-1)?.t === z.t) data.pop();
    data.push(z);
  }
  return data;
}
export function dramLab(input: Params): Model {
  const p = input as MemParams;
  if (p.tech === 1) return quickSRAM(p);
  if (p.tech === 2) return quickFlash(p);
  if (p.three) return tripleCell(p);
  const r = dram(p, 1, !!p.refresh, p.refresh ? p.stored : undefined),
    { first: f, second: g } = r;
  const all = unique(r.phases.flat()),
    shared = f.sharing,
    selected = all.find((z) => z.t === f.start + f.span) ?? f.sharing.at(-1)!;
  const zoom = unique([...r.precharges, ...f.points, ...g.points]);
  const modes = ["读写", "分享", "二次读", "电荷", "控制线", "保持"];
  const hold = r.holds,
    def = r.readAt + Math.min(270e-12, f.span);
  const phases = [
    r.preAt,
    def,
    f.start + f.span + Math.min(f.amp.time || 0.5e-9, (p.read - f.span) * 0.7),
    f.cut + 4e-15,
    g.start + g.span,
  ];
  const data: Record<string, DRPoint[]> = {
    读写: all,
    分享: shared,
    二次读: zoom,
    电荷: zoom,
    控制线: zoom,
    保持: hold,
  };
  const row = (ctx: Ctx) => data[ctx.plot]?.[ctx.index] ?? selected;
  const plots: Graph[] = modes
    .filter((t) => t !== "保持" || (p.hold > 0 && !p.refresh))
    .map((title) => {
      const rows = data[title],
        t0 = 0;
      const x = rows.map((v) => v.t - t0);
      const voltage = [
        trace(
          "X",
          rows.map((v) => v.x),
          mint,
        ),
        trace(
          "BL",
          rows.map((v) => v.bl),
          blue,
        ),
        trace(
          "BLB",
          rows.map((v) => v.blb),
          violet,
        ),
      ];
      const full = title === "读写",
        charge = title === "电荷",
        clk = title === "控制线",
        wait = title === "保持",
        sharing = title === "分享";
      const dots = rows.map((v) => v.bl - v.blb);
      const lines = charge
        ? [
            trace(
              "Qₓ",
              rows.map((v) => v.x * p.cl),
              mint,
              "X",
            ),
            trace(
              "QBL",
              rows.map((v) => v.bl * p.cbl),
              blue,
              "BL",
            ),
            trace(
              "总电荷",
              rows.map((v) => v.bl * p.cbl + v.x * p.cl),
              gold,
              "MA",
            ),
          ]
        : clk
          ? [
              trace(
                "WL",
                rows.map((v) => v.wl),
                gold,
              ),
              trace(
                "PRE",
                rows.map((v) => (v.pre ? p.vdd : 0)),
                mint,
              ),
              trace(
                "SAE",
                rows.map((v) => (v.sae ? p.vdd : 0)),
                violet,
              ),
            ].map((t) => ({ ...t, step: true }))
          : wait
            ? [voltage[0]]
            : title === "二次读"
              ? [
                  trace("BL − BLB", dots, blue, "BL"),
                  trace(
                    "X − Vref",
                    rows.map((v) => v.x - p.vdd / 2),
                    mint,
                    "X",
                  ),
                ]
              : voltage;
      const events = times(
        [p.write, ...phases, f.start + f.span, g.cut]
          .map((t) => t - t0)
          .filter((t) => t >= x[0] && t <= x.at(-1)!),
      );
      return {
        title,
        x,
        xUnit: "s",
        origin: full ? undefined : wait ? p.write : f.start,
        unit: charge ? "C" : "V",
        lines,
        play: true,
        events,
        cursor: wait ? p.hold + p.write : def - t0,
        markers: wait
          ? [{ y: r.minX, label: "X 最低" }]
          : sharing
            ? [{ x: f.start + 270e-12, label: "270 ps" }]
            : [
                {
                  x: f.start + f.span - t0,
                  label: p.restore ? "SAE" : "采样",
                  color: gold,
                },
                { x: g.start + g.span - t0, label: "再读", color: violet },
              ],
        bands:
          wait || sharing
            ? []
            : [
                { from: f.start - t0, to: f.start + f.span - t0, color: blue },
                {
                  from: g.start - t0,
                  to: g.start + g.span - t0,
                  color: violet,
                },
              ],
        caption:
          full && p.hold > 1e-6
            ? "毫秒保持压缩了读取波形，点「分享」或「二次读」看局部时间轴。"
            : sharing
              ? "自第一次 WL 上升沿起的局部窗口。"
              : undefined,
      };
    });
  const warning = !f.amp.valid
    ? "共模超出小信号范围，已停用再生。"
    : p.refresh && !f.enough
      ? "差分未达到刷新预算，未强制回写。"
      : !p.restore
        ? "已关恢复，第二次读取直接使用上次残留电荷。"
        : !f.resolved
          ? "字线过早关闭或差模未决，读出未完成。"
          : f.bit !== p.bit
            ? "感放已按实际差模翻转，恢复了错误数据。"
            : p.real && p.wl > p.vdd
              ? "升压仅用于说明阈值损失，未评估栅氧可靠性。"
              : undefined;
  const a = commonActions(p);
  for (const [i, z] of a.entries()) {
    z.plot = i < 2 ? "读写" : i === 2 && p.hold ? "保持" : "分享";
    z.cursor =
      i < 2
        ? p.write * 0.7
        : i === 2 && p.hold
          ? p.write + p.hold
          : p.write + p.hold + 4e-10 + f.span;
  }
  const controls: Control[] = [
    ...commonControls(),
    toggle("restore", "读后恢复", { focus: "SAE" }),
    slider("delay", "SAE 延迟", 0, 6.5e-9, "s", 1e-11, { focus: "SAE" }),
    slider("cl", "存储电容", 5e-15, 100e-15, "F", 1e-15, { focus: "X" }),
    slider("cbl", "位线电容", 50e-15, 500e-15, "F", 5e-15, { focus: "BL" }),
    slider("leak", "存 1 漏电", 0, 10e-12, "A", 0.1e-12, { focus: "X" }),
    slider("hold", "保持时间", 0, maxHold, "s", undefined, { focus: "X" }),
    toggle("real", "NMOS 访问管", { group: "非理想因素", focus: "MA" }),
    ...(p.real
      ? [
          slider("wl", "WL 高电平", 0.5, 2.5, "V", 0.05, { focus: "WL" }),
          slider("gamma", "体效应 γ", 0, 0.8, "", 0.05, { focus: "MA" }),
          slider("ax", "访问 β", 50e-6, 400e-6, "A/V²", 5e-6, {
            ...adv,
            focus: "MA",
          }),
        ]
      : [
          slider("ra", "导通电阻", 1e3, 30e3, "Ω", 100, {
            ...adv,
            focus: "MA",
          }),
        ]),
    toggle("three", "3T 独立读口"),
    slider("write", "写脉宽", 10e-12, maxWrite, "s", 1e-11, {
      ...adv,
      focus: "write",
      log: true,
    }),
    slider("read", "读脉宽", 10e-12, maxCellPulse, "s", 1e-11, {
      ...adv,
      focus: "WL",
      log: true,
    }),
    slider("budget", "最小判决预算", 0.001, 0.1, "V", 0.001, {
      ...adv,
      focus: "SAE",
    }),
    slider("common", "双线共模扰动", -0.1, 0.1, "V", 0.005, {
      ...adv,
      focus: "BLB",
    }),
    slider("noise", "仅 BL 扰动", -0.12, 0.12, "V", 0.005, {
      ...adv,
      focus: "BL",
    }),
    slider("vos", "失调 VOS", -0.1, 0.1, "V", 0.001, { ...adv, focus: "SAE" }),
    slider("gm", "总跨导", 0, 2e-3, "S", 1e-6, { ...adv, focus: "SAE" }),
    slider("go", "输出电导", 0, 3e-4, "S", 1e-6, { ...adv, focus: "SAE" }),
  ];
  return {
    model: p.real ? "NMOS · 逐步 KCL" : "1T1C DRAM · 电荷守恒",
    views: ["选中单元", "放大器", "参考位线"],
    actions: a,
    controls,
    plots,
    warning,
    metrics: [
      ["首读 ΔBL", f.diff, "V", "BL"],
      ["二读 ΔBL", g.diff, "V", "BLB"],
      ["首次关断 X", f.x, "V", "X"],
      [
        "判读",
        f.enabled ? binary(f.bit) : "未启用",
        "",
        "SAE",
        f.bit === p.bit ? "ok" : f.bit === null ? "warn" : "bad",
      ],
      [p.real ? "理想对照 τ" : "分享 τ", f.target.tau, "s", "MA"],
      ["写入 X", r.written, "V", "write"],
      ["保持后 X", r.held, "V", "X"],
      ["预算所需 X", r.minX, "V", "X"],
      ["理想保持上限", r.retention, "s", "X"],
      ["再生用时", f.enabled ? f.amp.time : null, "s", "SAE"],
    ],
    diagram: (ctx) => {
      const z = row(ctx);
      if (ctx.view === "放大器")
        return (
          <CCPair a={z.bl} b={z.blb} active={z.sae} pre={z.pre} vdd={p.vdd} />
        );
      if (ctx.view === "参考位线") return <LayoutPair p={p} diff={f.diff} />;
      return (
        <>
          <DRCell
            z={z}
            p={p}
            pick={(id) =>
              ctx.seek(
                id === "PRE"
                  ? r.preAt
                  : id === "WL"
                    ? def
                    : id === "SAE"
                      ? phases[2]
                      : f.start + f.span,
              )
            }
          />
          <MiniArray ctx={ctx} />
          <T x={621} y={263} size={13} color={gold}>
            {"ΔBL " + volts(z.bl - z.blb)}
          </T>
          <T x={621} y={285} size={12} color={dim}>
            {p.real
              ? "VGS " +
                volts(
                  pass("n", z.wl, z.bl, z.x, 0, p.ax, p.vt, { gamma: p.gamma })
                    .vgs,
                )
              : "RA " + fmt(p.ra, "Ω")}
          </T>
        </>
      );
    },
    probe: (ctx) => {
      const z = row(ctx);
      return [
        [
          z.phase,
          digital(z.x, p.vdd) === "X" ? "过渡" : digital(z.x, p.vdd),
          "",
          "X",
        ],
        ["X", z.x, "V", "X"],
        ["BL", z.bl, "V", "BL"],
        ["Iₐ", Math.abs(z.i) < 1e-16 ? 0 : z.i, "A", "MA"],
        ...((p.real
          ? [
              ["VDS", Math.abs(z.bl - z.x), "V", "MA"],
              ["VSB", Math.min(z.bl, z.x), "V", "MA"],
            ]
          : [["WL", z.wl, "V", "WL"]]) as Metric[]),
      ];
    },
    extras: (ctx) => {
      const rows = data[ctx.plot],
        graph = plots.find((t) => t.title === ctx.plot)!,
        start = rows[0].t - graph.x[0];
      return (
        <>
          {ctx.plot !== "保持" &&
            ctx.plot !== "分享" &&
            extraPhases(
              ctx,
              phases.map((t) => t - start),
            )}
          {p.refresh !== 0 && (
            <p className="st-note">
              本次刷新从 {volts(r.held)} 继续，未重新写入。
            </p>
          )}
          <div className="st-inline">
            <button
              type="button"
              onClick={() => ctx.set({ restore: 0, refresh: 0 })}
            >
              只读不恢复
            </button>
            <button
              type="button"
              onClick={() => {
                ctx.set({ leak: 1e-12, hold: 0.002 });
                ctx.seek(0.002 + p.write);
              }}
            >
              等 2 ms
            </button>
            <button
              type="button"
              onClick={() => {
                const z = row(ctx);
                const stored =
                  z.cycle === 2
                    ? g.x
                    : z.cycle === 1 && z.phase !== "预充"
                      ? f.x
                      : z.x;
                ctx.set({ restore: 1, refresh: 1, stored });
                ctx.seek(4e-10 + f.span);
              }}
              title="从当前保持电压或本次读取关断后的残量重新判决"
            >
              刷新
            </button>
          </div>
          <div className="st-inline">
            <button
              type="button"
              onClick={() => ctx.set({ real: 1, wl: 1.2, write: 10e-9 })}
            >
              不升压
            </button>
            <button
              type="button"
              onClick={() => ctx.set({ common: 0.05, noise: 0 })}
            >
              共模 +50
            </button>
            <button
              type="button"
              onClick={() => ctx.set({ common: 0, noise: -0.07 })}
            >
              BL −70 mV
            </button>
          </div>
        </>
      );
    },
    formula: p.real
      ? "Cₓ dX/dt = Iₐ(BL → X)     CBL dBL/dt = −Iₐ"
      : "Vf = (Cₓ X₀ + CBL BL₀) / (Cₓ + CBL)     τ = Rₐ Cₓ CBL / (Cₓ + CBL)",
    terms: { Cₓ: "X", CBL: "BL", Iₐ: "MA", Rₐ: "MA", "X₀": "X", "BL₀": "BL" },
    steps: [
      (p.refresh
        ? "刷新直接使用上次留下的 X = "
        : "先驱动 BL 写入，关闭 WL 后隔离 X。存 1 时按 I漏·t/Cₓ 扣除电压，保持结束 X = ") +
        volts(r.held) +
        "。假设最低差模 " +
        volts(p.budget) +
        "，理想充分分享要求 X ≥ " +
        volts(r.minX) +
        "。",
      "预充 BL、BLB 到 " +
        volts(p.vdd / 2) +
        " 后断开 PRE，再打开 WL。两节点孤立分享的最大总电荷误差为 " +
        fmt(f.chargeError, "C", 2) +
        "。" +
        (p.real
          ? "每步按两端电势选择有效源极，NMOS 的强反型上限约为 WL − VT（忽略体效应）。"
          : "Mₐ 按固定 Rₐ 处理，升压 WL 仅用于示意充分导通。"),
      "SAE 时先加耦合扰动。BL 与 BLB 同向的改变量相消，仅 BL 的扰动直接计入差模。开放与折叠布局共用给定扰动，不假设固定抗噪倍数。",
      "再生有效差模为 " +
        volts(f.amp.seed) +
        "。保守地按每侧 CBL + Cₓ 计算时间常数，至 0.2 V 后切换到 1 kΩ 轨驱动，同步积分访问电流恢复 X。若 WL 先关闭，保留当时电压。",
      "关闭 WL 后再撤敏放。二读只使用首次关断后的 X 和重预充位线。刷新按实际感放输入和差分预算决定，不能取回已经丢失的数据。",
    ],
    insight:
      "增加 Ccell 有利于保持和读出信号，也会拖慢写入。阵列中的数字是写入指令，电容实际状态见 X。",
    links: [
      send(
        "解析感放",
        "mem-sense",
        {
          vdd: p.vdd,
          vdiff: f.diff,
          vcm: f.saParams.vcm,
          cl: f.saParams.cl,
          gm: p.gm,
          go: p.go,
          vos: p.vos,
        },
        "复制当前采样差模及连接单元后的等效负载。",
      ),
      send("阵列译码", "mem-array", {
        row: p.row,
        col: p.col,
        [cellKey(p.row, p.col)]: p.bit,
      }),
      send("一位信息", "one-bit", {
        vdd: p.vdd,
        cl: p.cl,
        cbl: p.cbl,
        hold: p.hold,
        leak: p.leak,
        restore: p.restore,
      }),
    ],
  };
}
function tripleCell(p: MemParams): Model {
  const r = dram(p),
    readAt = p.hold + p.write + 4e-10;
  const pulse = linear(0, p.read);
  const z = pulse.map((t) => threeT(p, r.held, t)),
    last = z.at(-1)!;
  type TPoint = {
    t: number;
    x: number;
    bl: number;
    on: boolean;
    i: number;
    stage: number;
  };
  const points: TPoint[] = [
    ...r.writes.map((v) => ({
      t: v.t,
      x: v.x,
      bl: p.vdd,
      on: v.on,
      i: v.i,
      stage: 0,
    })),
    ...r.holds
      .slice(1)
      .map((v) => ({ t: v.t, x: v.x, bl: p.vdd, on: false, i: 0, stage: 1 })),
    { t: readAt - 1e-15, x: r.held, bl: p.vdd, on: false, i: 0, stage: 1 },
    ...z.map((v, i) => ({ ...v, t: readAt + pulse[i], stage: 2 })),
  ];
  const x = points.map((t) => t.t);
  const actions = commonActions(p).map((q, i) => ({
    ...q,
    cursor: i < 2 ? p.write / 2 : i === 2 ? readAt - 1e-15 : readAt + p.read,
    plot: i === 3 ? "独立读口" : "写入与保持",
  }));
  const make = (title: string, start: number, origin?: number): Graph => ({
    title,
    x: x.slice(start),
    origin,
    xUnit: "s",
    unit: "V",
    play: true,
    cursor: readAt + 0.2 * p.read,
    events: [p.write, readAt].filter((t) => t >= x[start]),
    lines: [
      trace(
        "X",
        points.slice(start).map((q) => q.x),
        mint,
      ),
      trace(
        "RBL",
        points.slice(start).map((q) => q.bl),
        blue,
      ),
    ],
  });
  const offset = points.length - z.length;
  return {
    model: "3T · 串联等效电阻",
    actions,
    controls: [
      ...commonControls(),
      toggle("three", "3T 独立读口"),
      slider("ra", "单管导通电阻", 1e3, 20e3, "Ω", 100),
      slider("cl", "存储电容", 5e-15, 100e-15, "F", 1e-15),
      slider("cbl", "读线电容", 50e-15, 500e-15, "F", 5e-15),
      slider("hold", "保持时间", 0, maxHold, "s"),
      slider("leak", "存 1 漏电", 0, 10e-12, "A", 0.1e-12),
      slider("write", "写脉宽", 1e-11, maxWrite, "s", 1e-11),
      slider("read", "读脉宽", 1e-11, maxCellPulse, "s", 1e-11),
    ],
    metrics: [
      ["保持后 X", r.held, "V", "X"],
      ["读后 X", last.x, "V", "X"],
      ["读后 RBL", last.bl, "V", "RBL"],
      ["放电通路", last.on ? "导通" : "断开", "", "RWL"],
    ],
    diagram: (ctx) => {
      const a =
        points[ctx.index + (ctx.plot === "独立读口" ? offset : 0)] ?? points[0];
      const reading = a.stage === 2,
        writing = a.stage === 0;
      return (
        <>
          <T x={33} y={23} color={mint} anchor="start">
            3T · {["写入", "隔离", "栅读出"][a.stage]}
          </T>
          <Supply x={382} y={39} label="VDD" />
          <Mos p x={382} y={71} id="PRE" on={!reading} gate="PRE̅" />
          <Wire d="M382 103V119H469V158" id="RBL" color={blue} />
          <Cap x={469} y={190} color={blue} id="RBL" />
          <Gnd x={469} y={222} />
          <Dot x={382} y={119} color={blue} />
          <T x={462} y={94} color={blue}>
            RBL {volts(a.bl)}
          </T>
          <Mos
            x={382}
            y={151}
            gate="RWL"
            id="RWL"
            on={reading && p.wl > p.vt}
            current={reading ? a.i : 0}
          />
          <Mos
            x={382}
            y={215}
            id="X"
            on={a.x > p.vt}
            current={reading ? a.i : 0}
          />
          <Gnd x={382} y={247} />
          <Hmos
            x={126}
            y={126}
            id="WWL"
            on={writing && a.on}
            i={writing ? a.i : 0}
          />
          <T x={126} y={69} id="WWL" color={writing ? gold : dim}>
            WWL
          </T>
          <Wire d="M94 126H50" />
          <T x={50} y={107}>
            WBL
          </T>
          <Wire d="M158 126H211V215H340M211 153H138V183" color={mint} id="X" />
          <Dot x={211} y={153} color={mint} />
          <T x={211} y={104} color={mint}>
            X {volts(a.x)}
          </T>
          <Cap x={138} y={215} label="Cₓ" color={mint} />
          <Gnd x={138} y={247} />
          <MiniArray ctx={ctx} />
        </>
      );
    },
    plots: [make("写入与保持", 0), make("独立读口", offset, readAt)],
    formula: "RBL = VDD exp[−t / (2 Rₐ CBL)]     ΔQₓ,读 = 0",
    terms: { RBL: "RBL", "ΔQₓ,读": "X" },
    steps: [
      "WWL 写入 X，然后隔离，漏电仍改变存储电压。",
      "预充 RBL 到 VDD，关闭预充再开 RWL。仅当 X 和 RWL 均高于阈值时，两只导通的 NMOS 才形成下拉通路。",
      "以每只管 Rₐ 等效，不计读出门极寄生耦合。X 只接栅，不直接参与 RBL 的充放电。",
    ],
    insight: "独立读通路减少读扰动，需要额外晶体管与字线。",
  };
}
function quickSRAM(p: MemParams): Model {
  const cfg = {
    ...sramDefaults,
    vdd: p.vdd,
    cbl: p.cbl,
    bit: p.bit,
    pulse: p.read,
    ax: p.sax,
    threshold: p.threshold ?? sramDefaults.threshold,
  };
  const writeParams = {
    ...cfg,
    mode: 1,
    target: p.bit,
    bit: 1 - p.bit,
    pulse: p.write,
  };
  const write = sram(writeParams),
    bit = write.bit;
  // Initial voltages come from the released cell. A bit is only used as
  // the reference for the disturbance metric, never to reconstruct Q/QB.
  const readParams = { ...cfg, bit: bit ?? 1 - p.bit };
  const read = sram(readParams, 1, write.state);
  const holdParams = { ...readParams, mode: 2 };
  const r =
    p.phase === 0
      ? write
      : p.phase === 1
        ? sram(holdParams, 1, write.state)
        : read;
  const params =
    p.phase === 0 ? writeParams : p.phase === 1 ? holdParams : readParams;
  const timeline = cellPlots(r, params);
  const plots =
    p.phase === 2 && bit !== null ? timeline : [timeline[0], timeline[2]];
  return {
    model: "6T · 四节点 KCL",
    actions: commonActions(p).map((a, i) => ({
      ...a,
      plot: "四节点",
      cursor: (i < 2 ? p.write : p.read) * 0.45 + read.startWL,
    })),
    views: ["选中单元", "6T 放大"],
    controls: [
      ...commonControls(),
      slider("sax", "访问 βAX", 20e-6, 450e-6, "A/V²", 5e-6, { focus: "A1" }),
      slider("write", "写脉宽", 10e-12, maxWrite, "s", 10e-12),
      slider("read", "读脉宽", 10e-12, maxCellPulse, "s", 10e-12),
      slider("cbl", "位线电容", 50e-15, 500e-15, "F", 5e-15),
      slider("threshold", "差分门限", 0.01, 0.3, "V", 0.005, {
        ...adv,
        focus: "BL",
      }),
    ],
    metrics: [
      ["写后锁存", binary(bit), "", "Q", write.success ? "ok" : "bad"],
      ["低节点峰值", bit === null ? null : read.peak, "V", bit ? "QB" : "Q"],
      ["关断前 ΔBL", read.atClose[2] - read.atClose[3], "V", "BL"],
      ["读后锁存", binary(read.bit), "", "QB"],
    ],
    warning:
      bit === null
        ? "写后状态未决，无法传入 6T 读写裕度。请增加访问能力或写脉宽。"
        : write.success
          ? undefined
          : "写入未锁存目标值。读取沿用实际锁存的 " +
            bit +
            "，请增加访问能力或写脉宽。",
    diagram: (ctx) =>
      ctx.view === "6T 放大" ? (
        <SRAMCell p={cfg} row={r.rows[ctx.index]} />
      ) : (
        <>
          <g transform="translate(3 42) scale(.72)">
            <SRAMCell p={cfg} row={r.rows[ctx.index]} />
          </g>
          <MiniArray ctx={ctx} />
        </>
      ),
    probe: (ctx) => [
      ["阶段", r.rows[ctx.index].phase],
      ["Q", r.rows[ctx.index].q, "V", "Q"],
      ["QB", r.rows[ctx.index].qb, "V", "QB"],
      ["ΔBL", r.rows[ctx.index].diff, "V", "BL"],
    ],
    plots,
    formula: "C_Q dQ/dt = I_P1 − I_N1 + I_A1",
    terms: { C_Q: "Q", I_P1: "P1", I_N1: "N1", I_A1: "A1" },
    steps: [
      "写入阶段从相反初值开始。写后释放 WL，恢复到稳定逻辑位才能用于下一次读取。",
      "保持时 WL 关闭，两只反相器正反馈，观察一个读脉宽内的节点电压。",
      "读取时先预充 BL 和 BLB 到 VDD，然后关预充、开 WL。访问管抬高低节点，同时放电一条位线。",
    ],
    insight:
      "增大访问管有助于写入，也会加大读扰动。切到 6T SRAM 可量出静态噪声裕度。",
    links: [
      {
        ...send(
          "6T 读写裕度",
          "sram",
          {
            ...cfg,
            bit: bit ?? -1,
            valid: Number(bit !== null),
            prior: Number(bit !== null),
            seedQ: write.state[0],
            seedB: write.state[1],
            power: 1,
            sweep: 0,
          },
          "目标写 " +
            p.bit +
            "，实际锁存 " +
            binary(bit) +
            "。按写后 Q、QB 电压和原读脉宽重新读取。",
        ),
        disabled: bit === null,
        title: bit === null ? "写后状态未决，请先重新写入。" : undefined,
      },
    ],
  };
}
function quickFlash(p: MemParams): Model {
  const fp = {
    ...flashDefaults,
    qfg: p.bit ? -p.stepQ : 0,
    read: p.vread,
    ccg: p.ccg,
    command: p.phase === 0 ? (p.bit ? 0 : 1) : 2,
  };
  const m = flash(fp),
    x = linear(0, 1.8);
  const current = x.map((v) => (v > m.vt ? 50e-6 * (v - m.vt) ** 2 : 0));
  return {
    model: "浮栅 · 阈值窗口",
    actions: commonActions(p),
    controls: [
      ...commonControls(),
      slider("vread", "读电压", 0, 1.8, "V", 0.01),
      slider("ccg", "控制栅电容", 0.4e-15, 3e-15, "F", 0.05e-15),
      slider("stepQ", "注入电荷量", 0.1e-15, 0.8e-15, "C", 0.01e-15),
    ],
    metrics: [
      ["浮栅电荷", fp.qfg, "C", "QFG"],
      ["有效阈值", m.vt, "V", "QFG"],
      [
        "读取",
        p.phase === 2 ? binary(m.result) : "尚未读",
        "",
        "BL",
        p.phase !== 2 ? undefined : m.result === p.bit ? "ok" : "bad",
      ],
      [
        "阶段",
        p.phase === 0
          ? p.bit
            ? "编程"
            : "擦除"
          : p.phase === 1
            ? "断电保持"
            : "读取",
      ],
    ],
    diagram: (ctx) => (
      <>
        <g transform="translate(50 0)">
          <GateSection
            p={{ ...fp, read: ctx.x, power: p.phase === 1 ? 0 : 1 }}
          />
        </g>
        <MiniArray ctx={ctx} />
      </>
    ),
    plots: [
      {
        title: "控制栅扫描",
        x,
        xUnit: "V",
        unit: "A",
        caption: "扫描展示重新加电后的读出能力，非断电时的实际电流。",
        lines: [trace("Id", current, blue, "BL")],
        key: "vread",
        markers: [{ x: m.vt, label: "VTH" }],
      },
    ],
    formula: "ΔVTH = −ΔQFG / CCG",
    terms: { ΔQFG: "QFG", CCG: "CG" },
    steps: [
      "本例将写 1 映射到编程，负电荷抬高阈值，读时位线保持高。写 0 映射到擦除。",
      "等待阶段断电，浮栅由绝缘层隔离。重新加读电压后检查沟道是否开启。",
      "扫描用恒定饱和区 β = 100 µA/V²。编程和擦除只表达电荷事件，不推断真实时间。",
    ],
    insight:
      "更多电荷可拉开阈值差距。控制栅电容越大，同一电荷变化产生的阈值漂移越小。",
    links: [
      send("浮栅与分布", "mem-flash", {
        qfg: fp.qfg,
        read: p.vread,
        ccg: p.ccg,
      }),
    ],
  };
}
export const dramLesson: Lesson = {
  id: "dram",
  title: "单元读写",
  group: "单元机制",
  question: "关掉恢复，再读同一位，还剩多少信号？",
  initial: {
    ...defaults,
    row: 0,
    col: 0,
    phase: 2,
    tech: 0,
    three: 0,
    refresh: 0,
    sax: 100e-6,
    threshold: sramDefaults.threshold,
    ccg: 1e-15,
    stepQ: 0.4e-15,
    vread: 0.6,
  },
  presets: [{ restore: 1 }, { restore: 0 }],
  adjust(p, e) {
    const n = { ...p, ...e };
    if ((e.row !== undefined || e.col !== undefined) && e.bit === undefined)
      n.bit = cell(p, n.row, n.col);
    if (e.bit !== undefined) n[cellKey(n.row, n.col)] = e.bit;
    if (
      e.restore === 0 ||
      [
        "bit",
        "row",
        "col",
        "tech",
        "phase",
        "three",
        "leak",
        "hold",
        "vdd",
      ].some((k) => e[k] !== undefined)
    )
      n.refresh = 0;
    return n;
  },
  solve: dramLab,
};
