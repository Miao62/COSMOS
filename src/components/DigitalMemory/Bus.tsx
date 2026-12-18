import {
  T,
  Dot,
  Wire,
  Cap,
  Mos,
  Gnd,
  Supply,
  Source,
  R,
} from "../../studio/svg";
import {
  blue,
  mint,
  gold,
  red,
  dim,
  violet,
  fmt,
  choice,
  action,
  slider,
  toggle,
  trace,
  type Ctx,
  type Lesson,
} from "../../studio/types";
import {
  bus,
  busDefaults,
  bounce,
  bounceDefaults,
} from "../../digital/memory/io";
import { digital } from "../../digital/memory/numeric";
import { adv, volts } from "./symbols";

type Tx = ReturnType<ReturnType<typeof bus>["sample"]>;
function Driver({
  ctx,
  x,
  right,
  z,
}: {
  ctx: Ctx;
  x: number;
  right: boolean;
  z: Tx;
}) {
  const { p, set } = ctx;
  const en = right ? z.b : z.a,
    d = !!(right ? p.db : p.da),
    i = right ? z.ib : z.ia;
  const enabled = right ? "b" : "a",
    data = right ? "db" : "da",
    name = right ? "B" : "A";
  const currentP = Math.max(i, 0),
    currentN = Math.max(-i, 0),
    ink = en ? (d ? blue : gold) : dim;
  const label = (signal: string, value: boolean, pos: number, k: string) => (
    <T
      x={right ? 64 : -64}
      y={pos}
      anchor={right ? "start" : "end"}
      id={k}
      onClick={() => set({ [k]: 1 - p[k], alternate: 0 })}
      color={k === enabled ? mint : ink}
      size={15}
    >
      {signal} {Number(value)}
    </T>
  );
  return (
    <g transform={"translate(" + x + " 150) scale(.82)"}>
      <Supply x={0} y={-135} label="VDD" color={gold} />
      <Wire d="M0 -135V-128M0 128V135" />
      <Gnd x={0} y={135} />
      <Mos x={0} y={-96} p flip={right} on={!d} current={currentP} id={data} />
      <Mos
        x={0}
        y={-32}
        p
        flip={right}
        on={en}
        current={currentP}
        id={enabled}
      />
      <Mos x={0} y={32} flip={right} on={en} current={currentN} id={enabled} />
      <Mos x={0} y={96} flip={right} on={d} current={currentN} id={data} />
      {label("D" + name, d, -96, data)}
      {label("EN̅", !en, -32, enabled)}
      {label("EN", en, 32, enabled)}
      {label("D" + name, d, 96, data)}
      <T x={right ? -110 : 110} y={-94} color={ink} size={18} bold id={enabled}>
        {name + " · " + (en ? (d ? "0" : "1") : "Z")}
      </T>
      <T x={right ? -110 : 110} y={-60} color={ink} size={14}>
        {fmt(i, "A")}
      </T>
      <Dot x={0} y={0} color={ink} id="BUS" />
    </g>
  );
}
function BusFigure({ ctx, z }: { ctx: Ctx; z: Tx }) {
  const { p } = ctx,
    c = z.fight ? red : z.z ? dim : mint;
  return (
    <>
      <Driver ctx={ctx} z={z} x={164} right={false} />
      <Driver ctx={ctx} z={z} x={556} right />
      <Wire d="M164 150H360" color={c} flow={z.ia} id="BUS" />
      <Wire d="M556 150H360" color={c} flow={z.ib} id="BUS" />
      <Dot x={360} y={150} color={c} id="BUS" />
      <Wire
        d="M360 150V180"
        color={c}
        flow={Math.abs(z.ia + z.ib - z.leak) > 1e-12 ? z.ia + z.ib - z.leak : 0}
        id="BUS"
      />
      <Cap x={360} y={212} id="BUS" color={c} />
      <Gnd x={360} y={244} />
      <T x={337} y={212} anchor="end" color={c}>
        {fmt(p.cl, "F")}
      </T>
      {z.z && (
        <>
          <Wire d="M437 150V180" id="leakR" color={violet} flow={z.leak} />
          <Dot x={437} y={150} color={violet} />
          <R x={437} y={212} label="漏电" id="leakR" color={violet} />
          <Gnd x={437} y={244} />
        </>
      )}
      <T x={360} y={42} bold size={16} color={c}>
        {z.fight
          ? "反向争用"
          : z.z
            ? "驱动 Z"
            : z.a && z.b
              ? "同向并联"
              : "单端驱动"}
      </T>
      <T x={360} y={82} color={c} bold size={19} id="BUS">
        {volts(z.v)}
      </T>
      <T x={360} y={121} color={c} id="BUS">
        BUS · {digital(z.v, p.vdd)}
      </T>
      <T x={360} y={282} color={dim} size={13}>
        点 D 或 EN 改变输入
      </T>
    </>
  );
}
export const busLesson: Lesson = {
  id: "io-bus",
  title: "三态总线",
  group: "输出与回流",
  question: "两个驱动都关掉后，电压会立刻消失吗？",
  initial: { ...busDefaults },
  presets: [
    { alternate: 1, gap: -2e-10 },
    { alternate: 1, gap: 2e-10 },
  ],
  solve(p) {
    const m = bus(p),
      x = m.x,
      rows = x.map(m.sample),
      c = m.conflict,
      blank = m.sections.find((z) => z.z),
      last = rows.at(-1)!;
    const mode = !!p.alternate;
    const cursor = c
      ? c.stop - (c.stop - c.t) * 0.02
      : blank
        ? (blank.t + blank.stop) / 2
        : m.span * 0.65;
    const base = {
      x,
      xUnit: "s",
      play: true,
      cursor,
      events: m.events,
      bands: m.sections
        .filter((s) => s.fight || s.z)
        .map((s) => ({ from: s.t, to: s.stop, color: s.fight ? red : violet })),
      markers: mode
        ? [
            { x: m.aOff, label: "A 关", color: gold },
            { x: m.bOn, label: "B 开", color: blue },
          ]
        : [],
    };
    return {
      model: "等效 Ron · 电容连续",
      actions: [
        {
          ...action("争用", { alternate: 0, a: 1, b: 1, da: 0, db: 1 }),
          cursor: 8 * Math.max(p.rp, p.rn) * p.cl,
        },
        { ...action("高阻 Z", { alternate: 0, a: 0, b: 0 }), cursor: 0 },
        {
          ...action("并联", { alternate: 0, a: 1, b: 1, da: 0, db: 0 }),
          cursor: 0,
        },
        {
          ...action("交接", { alternate: 1, da: 0, db: 1 }),
          cursor: (m.aOff + m.bOn) / 2,
        },
      ],
      metrics: [
        [
          "状态",
          c
            ? "有争用"
            : mode
              ? "顺序交接"
              : blank
                ? "Z"
                : p.a && p.b
                  ? "并联"
                  : "单驱动",
          "",
          "BUS",
          c ? "bad" : "ok",
        ],
        [c ? "争用平衡点" : "窗口末总线", c ? c.end : last.v, "V", "BUS"],
        ["稳态争用电流", c?.sink ?? 0, "A", "BUS"],
        ["高阻时长", blank ? blank.stop - blank.t : 0, "s", "leakR"],
        ["BUS 末电荷", last.v * p.cl, "C", "BUS"],
        ["首段 τ", m.sections[0].tau, "s", "BUS"],
      ],
      controls: [
        toggle("alternate", "自动交接"),
        ...(mode
          ? [
              slider("gap", "间隔（负为重叠）", -1e-9, 2e-9, "s", 10e-12, {
                focus: "a",
              }),
            ]
          : [toggle("a", "使能 A"), toggle("b", "使能 B")]),
        choice("da", "数据 A", ["0", "1"]),
        choice("db", "数据 B", ["0", "1"]),
        slider("cl", "总线电容", 5e-15, 500e-15, "F", 5e-15, {
          group: "总线负载",
          focus: "BUS",
        }),
        slider("v0", "初始 BUS", 0, p.vdd, "V", 0.05, { focus: "BUS" }),
        slider("rp", "有效 Rp", 200, 5000, "Ω", 100),
        slider("rn", "有效 Rn", 200, 5000, "Ω", 100),
        slider("leakR", "高阻漏电电阻", 1e4, 1e8, "Ω", undefined, {
          ...adv,
          log: true,
          disabled: !blank,
        }),
      ],
      diagram: (ctx) => <BusFigure ctx={ctx} z={m.sample(ctx.x)} />,
      plots: [
        {
          ...base,
          title: "总线电压",
          unit: "V",
          lines: [
            trace(
              "BUS",
              rows.map((v) => v.v),
              mint,
              "BUS",
            ),
          ],
          markers: [
            ...base.markers,
            ...(c ? [{ y: c.end, label: "争用稳态", color: red }] : []),
          ],
        },
        {
          ...base,
          title: "实际电流",
          unit: "A",
          lines: [
            trace(
              "IA",
              rows.map((v) => v.ia),
              gold,
              "a",
            ),
            trace(
              "IB",
              rows.map((v) => v.ib),
              blue,
              "b",
            ),
            trace(
              "泄漏",
              rows.map((v) => v.leak),
              violet,
              "leakR",
            ),
          ],
        },
        {
          ...base,
          title: "交接使能",
          unit: "V",
          lines: [
            {
              ...trace(
                "EN A",
                rows.map((v) => Number(v.a) * p.vdd),
                gold,
                "a",
              ),
              step: true,
            },
            {
              ...trace(
                "EN B",
                rows.map((v) => Number(v.b) * p.vdd),
                blue,
                "b",
              ),
              step: true,
            },
          ],
        },
      ],
      probe: (ctx) => {
        const v = m.sample(ctx.x);
        return [
          ["驱动", v.tag, "", "BUS"],
          ["BUS", v.v, "V", "BUS"],
          ["IA", v.ia, "A", "a"],
          ["IB", v.ib, "A", "b"],
        ];
      },
      formula: c
        ? "Vbus = VDD Rn / (Rp + Rn)     I争 = VDD / (Rp + Rn)"
        : blank
          ? "Vbus(t) = V₀ exp[−t / (R漏 Cbus)]"
          : "Cbus dVbus/dt = IA + IB",
      terms: {
        Vbus: "BUS",
        Cbus: "BUS",
        Rp: "da",
        Rn: "db",
        IA: "a",
        IB: "b",
        R漏: "leakR",
      },
      warning: c
        ? "两驱动同时输出相反电平。稳态值与短时重叠的瞬时电流需分开观察。"
        : undefined,
      steps: [
        "数据 D 同时控制上拉与下拉。EN = 1 时反相输出，EN = 0 时两侧串联使能管断开。",
        "每段的总导纳由有效支路相加，平衡电压为 VDD 乘以上拉导纳占比。BUS 电容保证交接边界处电压连续。",
        "反向驱动时有从电源到地的稳态路径。同向驱动只会减小有效电阻。图中 IA、IB 的正方向均为流向 BUS。",
        "高阻 Z 只描述驱动状态。高阻期间保留先前电荷并通过 R漏 释放，逻辑 X 按 0.3 至 0.7 VDD 的过渡区判断。",
      ],
      insight:
        "增大交接间隔能消除反向争用，但会留下更长的高阻窗口。Z 期间总线仍可能保存可读的历史电平。",
    };
  },
};
function BounceFigure({ ctx, m }: { ctx: Ctx; m: ReturnType<typeof bounce> }) {
  const { p } = ctx,
    v = m.sample(ctx.x);
  const pitch = Math.min(88, 448 / p.count),
    left = 265 - ((p.count - 1) * pitch) / 2;
  return (
    <>
      <T x={260} y={23} color={dim}>
        共享地回路 · {p.count} 路输出
      </T>
      <Wire
        d={"M" + (left - 18) + " 65H" + (left + (p.count - 1) * pitch + 18)}
        color={gold}
      />
      <Supply x={265} y={65} color={gold} id="VDD" />
      {v.ios.map((i, k) => {
        const x = left + k * pitch,
          c = i > 0 ? mint : dim,
          scale = Math.min(1, pitch / 36);
        return (
          <g key={k}>
            <Wire
              d={
                "M" +
                x +
                " 65V" +
                (120 - 32 * scale) +
                "M" +
                x +
                " " +
                (120 + 32 * scale) +
                "V180"
              }
              color={c}
            />
            <g transform={"translate(" + x + " 120) scale(" + scale + ")"}>
              <Source x={0} y={0} color={c} id={"I" + (k + 1)} />
            </g>
            {p.count <= 10 && (
              <T x={x} y={201} size={12} color={c} id={"I" + (k + 1)}>
                I{k + 1}
              </T>
            )}
            <Dot x={x} y={180} color={c} r={2.5} />
          </g>
        );
      })}
      <Wire d={"M" + (left - 18) + " 180H522V93H603"} id="sum" color={mint} />
      <Wire d="M522 173V98" flow={v.current} color={mint} id="sum" />
      <Dot x={522} y={180} color={mint} />
      <T x={519} y={204} color={mint} id="sum">
        片内地
      </T>
      <T x={265} y={236} color={mint} size={17} bold id="sum">
        ΣI {fmt(v.current, "A")}
      </T>
      <T x={265} y={270} color={gold} size={14}>
        {v.active} 路正在上升
      </T>
      <Wire
        d="M603 93V107 C624 107 624 119 603 119 C624 119 624 131 603 131 C624 131 624 143 603 143 C624 143 624 155 603 155V173"
        id="L"
        color={gold}
      />
      <R x={603} y={205} color={blue} id="R" />
      <Wire d="M603 237V254" />
      <Gnd x={603} y={254} />
      <T x={634} y={132} anchor="start" color={gold} id="L">
        Lpkg
      </T>
      <T x={634} y={205} anchor="start" color={blue} id="R">
        Rpkg
      </T>
      <T x={604} y={40} color={dim}>
        地弹
      </T>
      <T x={604} y={66} color={red} size={18} id="sum">
        {volts(v.total)}
      </T>
    </>
  );
}
export const bounceLesson: Lesson = {
  id: "io-bounce",
  title: "同步开关与地弹",
  group: "输出与回流",
  question: "将输出错开 50 ps，地弹能降低多少？",
  initial: { ...bounceDefaults },
  presets: [{ spread: 0 }, { spread: 50e-12 }],
  solve(p) {
    const m = bounce(p),
      x = m.x,
      v = x.map((t) => m.sample(t)),
      peak = m.peak;
    const g = {
      x,
      xUnit: "s",
      play: true,
      cursor: Math.max(0, peak.t - p.rise * 1e-7),
      events: m.events,
    };
    return {
      model: "受控斜坡电流 · 串联 RL",
      actions: [
        action("同时触发", { spread: 0 }),
        action("错开 50 ps", { spread: 50e-12 }),
        action("慢边沿", { rise: 400e-12 }),
      ],
      metrics: [
        ["地弹峰值", peak.total, "V", "sum"],
        ["电感项", peak.inductive, "V", "L"],
        ["电阻项", peak.resistive, "V", "R"],
        ["总展开时间", m.stop, "s", "sum"],
        ["总电流", p.count * p.peak, "A", "sum"],
      ],
      controls: [
        slider("count", "输出数量", 1, 16, "", 1, { focus: "sum" }),
        slider("peak", "每路电流", 0.1e-3, 8e-3, "A", 0.1e-3, { focus: "I1" }),
        slider("rise", "上升时间", 50e-12, 2e-9, "s", 10e-12, { focus: "sum" }),
        slider("spread", "相邻延迟", 0, 500e-12, "s", 5e-12, { focus: "sum" }),
        slider("l", "回路 Lpkg", 0.1e-9, 8e-9, "H", 0.1e-9, { focus: "L" }),
        slider("r", "回路 Rpkg", 0.01, 1, "Ω", 0.01, { focus: "R" }),
      ],
      plots: [
        {
          ...g,
          title: "地弹",
          unit: "V",
          lines: [
            trace(
              "总地弹",
              v.map((z) => z.total),
              red,
              "sum",
            ),
            trace(
              "L 项",
              v.map((z) => z.inductive),
              gold,
              "L",
            ),
            trace(
              "R 项",
              v.map((z) => z.resistive),
              blue,
              "R",
            ),
          ],
        },
        {
          ...g,
          title: "电流叠加",
          unit: "A",
          lines: [
            trace(
              "ΣI",
              v.map((z) => z.current),
              mint,
              "sum",
            ),
            ...m.starts.map((_, i) =>
              trace(
                "I" + (i + 1),
                v.map((z) => z.ios[i]),
                [gold, blue, violet][i % 3],
              ),
            ),
          ],
          legend: false,
          caption: "青色为总电流。同步触发时各分支斜坡重合。",
        },
      ],
      diagram: (ctx) => <BounceFigure ctx={ctx} m={m} />,
      probe: (ctx) => {
        const z = m.sample(ctx.x);
        return [
          ["斜坡数", z.active],
          ["ΣI", z.current, "A", "sum"],
          ["L 项", z.inductive, "V", "L"],
          ["R 项", z.resistive, "V", "R"],
        ];
      },
      formula: "V地弹 = Lpkg dΣI/dt + Rpkg ΣI",
      terms: { Lpkg: "L", Rpkg: "R", ΣI: "sum" },
      steps: [
        "每个输出从 0 线性上升到给定峰值，达到后保持，分路延迟按触发顺序累加。",
        "ΣI 为实际各路电流之和。某路进入斜坡时，向导数增加 I峰 / tr，在斜坡终点移除。",
        "检查每个切换事件左右极限。最大地弹时，有 " +
          peak.active +
          " 路在爬升，电感项 " +
          volts(peak.inductive) +
          "，电阻项 " +
          volts(peak.resistive) +
          "。",
        "电流由外部指定，未加入供电反馈、去耦、振铃与互感。不能据此推算电源完整性认证。",
      ],
      insight: "错开触发或放缓边沿可减小 dI/dt，代价是最后一路更晚稳定。",
    };
  },
};
