import {
  action,
  blue,
  dim,
  gold,
  grid,
  mint,
  red,
  trace,
  violet,
  slider,
  choice,
  toggle,
  type Lesson,
  type Params,
  type Graph,
  type Ctx,
} from "../../studio/types";
import {
  T,
  Wire,
  Dot,
  Mos,
  Supply,
  Gnd,
  Group,
  Cap,
  Box,
  Inv,
} from "../../studio/svg";
import {
  passAt,
  passEdit,
  passResponse,
  localResistance,
  passDefaults,
  muxState,
  muxResponse,
  muxDefaults,
} from "../../digital/logic/pass";
import { fF, ps } from "../../digital/logic/stack";
import {
  muxCompare,
  describeGate,
  gateDefaults,
  type CompareLogic,
} from "../../digital/logic/gates";
import { text, ink, Reality } from "./gate";
const V = (v: number) => text(v, "V");
const region = (z: string) =>
  z === "cutoff" ? "截止" : z === "triode" ? "线性" : "饱和";
function Transistor({
  x,
  y,
  p = false,
  top = false,
  name,
  gate,
  id,
  on = true,
  i = 0,
  compact = false,
}: {
  x: number;
  y: number;
  p?: boolean;
  top?: boolean;
  name: string;
  gate: string;
  id: string;
  on?: boolean;
  i?: number;
  compact?: boolean;
}) {
  const s = top ? -1 : 1,
    c = on ? (p ? gold : blue) : "#748394";
  return (
    <g>
      <g transform={"translate(" + x + " " + y + ") rotate(-90)"}>
        <Mos
          x={0}
          y={0}
          on={on}
          current={i}
          id={id}
          flip={top}
          p={p}
          color={c}
        />
      </g>
      <T id={id} x={x} y={y + s * 53} color={c} size={13}>
        {gate}
      </T>
      <T id={id} x={x} y={y - s * 14} color={c} size={13}>
        {name}
      </T>
      {!compact && (
        <>
          <Wire
            d={"M" + x + " " + (y + s * 13) + "V" + (y - s * 25) + "h19"}
            color={c}
            dash
          />
          <T x={x + 24} y={y - s * 25} color={c} anchor="start" size={12}>
            {p ? "B · VDD" : "B · GND"}
          </T>
        </>
      )}
    </g>
  );
}
type PassResult = ReturnType<typeof passResponse>;
function PassCircuit({ p, r, ctx }: { p: Params; r: PassResult; ctx: Ctx }) {
  const isR = ctx.plot === "局部导阻",
    d = r.rows[isR ? 0 : ctx.index] ?? r.rows[0];
  const { kind: k } = p,
    s = k === 2,
    tg = k === 3,
    pm = k === 1;
  const u = pm ? d.a : d.n,
    x = s ? 232 : 339;
  const eq = (a: number, b: number, pm = false) =>
    a === b ? "等电位" : a < b !== pm ? "D" : s ? "M" : "X";
  const src = eq(p.d, s ? d.m : d.x, pm);
  return (
    <g>
      <T id="d" x={52} y={110} anchor="start" color={blue}>
        D　{V(p.d)}
      </T>
      <Wire d={"M58 153H" + (x - 32)} color={blue} flow={tg ? 0 : u.i} id="d" />
      <Dot
        x={58}
        y={153}
        id="d"
        color={blue}
        onClick={() => ctx.set({ d: p.d ? 0 : p.vdd })}
      />
      <Transistor
        name={pm ? "Mp" : "Mn₁"}
        x={x}
        y={153}
        id="en"
        gate={(pm ? "¬EN  " : "EN  ") + V(pm ? p.vdd - p.en : p.en)}
        p={pm}
        i={u.i}
        on={u.region !== "cutoff"}
        top={!pm}
        compact={tg}
      />
      {s && (
        <>
          <Wire d="M264 153H397" color={gold} flow={d.n.i} />
          <Dot x={330} y={153} color={gold} id="m0" />
          <T x={330} y={127} color={gold} id="m0">
            M　{V(d.m)}
          </T>
          <Transistor
            x={429}
            y={153}
            id="second"
            name="Mn₂"
            gate={"G₂  " + V(p.second)}
            top
            i={d.s.i}
            on={d.s.region !== "cutoff"}
          />
          <Wire d="M330 153V202" color={gold} />
          <Cap x={330} y={234} label="Cₘ" id="ratio" color={gold} />
          <Gnd x={330} y={266} />
        </>
      )}
      {tg && (
        <>
          <Dot x={207} y={153} color={blue} />
          <Wire d="M207 153V215H307" color={gold} flow={d.a.i} />
          <Transistor
            x={339}
            y={215}
            name="Mp"
            p
            id="bp"
            gate={"¬EN  " + V(p.vdd - p.en)}
            on={d.a.region !== "cutoff"}
            i={d.a.i}
            compact
          />
          <Wire d="M371 215H488V153" color={gold} flow={d.a.i} />
          <Dot x={488} y={153} color={mint} />
          <T x={338} y={35} color={dim} size={13}>
            Bₙ = GND　·　Bₚ = VDD
          </T>
        </>
      )}
      <Wire
        d={s ? "M461 153H608" : "M371 153H608"}
        color={mint}
        flow={tg ? 0 : d.i}
      />
      <Dot x={608} y={153} id="x0" color={mint} />
      <Wire d="M608 153V183" color={mint} flow={d.i} />
      <Cap id="cl" x={608} y={215} label="Cʟ" color={mint} />
      <Gnd x={608} y={247} />
      <T x={608} y={123} color={mint} id="x0" size={19}>
        X　{V(d.x)}
      </T>
      <T x={608} y={80} color={mint}>
        {text(d.i, "A")}
      </T>
      <T x={57} y={228} anchor="start" color={dim} size={13}>
        {pm ? "Mp" : "Mn₁"} 有效源端
      </T>
      <T x={57} y={252} anchor="start" color={blue}>
        {src} · {region(u.region)}
      </T>
      {isR && (
        <T x={368} y={295} size={12} color={dim}>
          电路显示初值 · 曲线按两端等电位小扰动比较
        </T>
      )}
    </g>
  );
}
export const passLesson: Lesson = {
  id: "pass",
  title: "传输管与 TG",
  group: "传输逻辑",
  question: "传高、传低，再并联 PMOS 看摆幅。",
  initial: passDefaults,
  adjust: passEdit,
  solve(p): import("../../studio/types").Model {
    const r = passResponse(p),
      rows = r.rows,
      s = p.kind === 2,
      tg = p.kind === 3,
      pm = p.kind === 1,
      VDD = p.vdd;
    const charge = { en: VDD, d: VDD, x0: 0, m0: 0 },
      discharge = { en: VDD, d: 0, x0: VDD, m0: VDD };
    const opposite = passResponse({
      ...p,
      ...(p.d >= 0.5 * VDD ? discharge : charge),
    });
    const reverse = p.d >= 0.5 * VDD ? "传低" : "传高";
    const base = {
      x: r.t,
      xUnit: "s",
      play: true,
      cursor: 0.0625 * r.end,
      events: [r.at(VDD / 3), r.at(0.6 * VDD)].filter(Number.isFinite),
    };
    const v = grid(0, p.vdd, 241);
    const y = r.x.at(-1)!,
      sig = pm ? "VSG" : "VGS",
      src = pm ? "a" : "n";
    const electrodes = (m: PassResult) => m.rows.map((d) => d[src]);
    const c = electrodes(r),
      opp = electrodes(opposite);
    const plots: Graph[] = [
      {
        ...base,
        title: "传输波形",
        unit: "V",
        yMin: 0,
        yMax: 1.08 * VDD,
        lines: [
          trace("X", r.x, mint, "x0"),
          ...(s
            ? [
                trace(
                  "M",
                  rows.map((v) => v.m),
                  gold,
                  "m0",
                ),
              ]
            : []),
          { ...trace(reverse, opposite.x, dim), dash: true },
        ],
        markers:
          !s && !pm && !tg && p.d === VDD && p.x0 === 0 && r.limit > 0
            ? [{ y: r.limit, label: "强反型上限" }]
            : [],
        caption: "实线为当前输入。虚线从相反电源轨出发，满摆幅驱动。",
      },
      {
        ...base,
        title: "端口电压",
        unit: "V",
        lines: [
          trace(
            sig,
            c.map((v) => v.vgs),
            blue,
            "en",
          ),
          trace(
            pm ? "VSD" : "VDS",
            c.map((v) => v.vds),
            mint,
            "d",
          ),
          {
            ...trace(
              "对照 G",
              opp.map((v) => v.vgs),
              blue,
            ),
            dash: true,
          },
          {
            ...trace(
              "对照 D",
              opp.map((v) => v.vds),
              mint,
            ),
            dash: true,
          },
        ],
        caption: tg
          ? "显示 n 管。虚线为相反传输条件。"
          : "第一只管的电压幅度 · 虚线为相反传输条件。",
      },
      {
        ...base,
        title: "支路电流",
        unit: "A",
        lines: [
          trace(
            "入 X",
            rows.map((v) => v.i),
            mint,
            "cl",
          ),
          ...(s || tg
            ? [
                trace(
                  "Mn₁",
                  rows.map((v) => v.n.i),
                  blue,
                  "bn",
                ),
              ]
            : []),
          ...(tg
            ? [
                trace(
                  "Mp",
                  rows.map((v) => v.a.i),
                  gold,
                  "bp",
                ),
              ]
            : []),
          {
            ...trace(
              reverse,
              opposite.rows.map((v) => v.i),
              dim,
            ),
            dash: true,
          },
        ],
        caption: "正号为从输入端流向电容。反向流动时，有效源漏也会交换。",
      },
      {
        title: "局部导阻",
        x: v,
        xUnit: "V",
        unit: "Ω",
        lines: [0, 1, 3].map((k, i) =>
          trace(
            ["NMOS", "PMOS", "TG"][i],
            v.map((x) => localResistance(p, x, k)),
            [blue, gold, mint][i],
          ),
        ),
        caption:
          "令输入与输出同为横轴电压，R = 1/(∂I/∂V)。截止处断线，仅比较并联与单管。",
      },
    ];
    const ideal =
      p.kind === 0 &&
      !p.body &&
      p.d === VDD &&
      p.x0 <= Math.max(0, p.en - p.vt) &&
      p.en > p.vt;
    const selected = (ctx: Ctx) =>
      rows[ctx.plot === "局部导阻" ? 0 : ctx.index] ?? rows[0];
    return {
      height: 316,
      model: "双向 MOS · RK4",
      actions: [
        action("传高", charge),
        action("传低", discharge),
        action("关断保持", { en: 0, x0: 0.68 * VDD, m0: 0.5 * VDD }),
        action("同栅串接", { ...charge, kind: 2, second: VDD }),
      ],
      metrics: [
        ["X 末值", y, "V", "x0"],
        ["t @ " + V(VDD / 3), r.at(VDD / 3), "s", "cl"],
        ["t @ " + V(0.6 * VDD), r.at(0.6 * VDD), "s", "cl"],
        ["t @ 50%", r.at(0.5 * VDD), "s", "cl"],
        ["上限 · 从 0 传高", r.limit, "V", "en"],
        ["观察时长", r.end, "s", "span"],
      ],
      controls: [
        choice("kind", "结构", ["NMOS", "PMOS", "2 串", "TG"]),
        slider("en", "使能 EN", 0, VDD, "V", 0.01, {
          hint: "PMOS 栅极取 VDD − EN。",
        }),
        slider("d", "输入 D", 0, VDD, "V", 0.01),
        slider("x0", "初值 X₀", 0, VDD, "V", 0.01),
        ...(s
          ? [
              slider("second", "第二栅压 G₂", 0, VDD, "V", 0.01),
              slider("m0", "M 初值", 0, VDD, "V", 0.01),
              slider("ratio", "Cₘ / Cʟ", 0.1, 4, "", 0.05),
            ]
          : []),
        slider("cl", "节点电容 Cʟ", 1 * fF, 200 * fF, "F", undefined, {
          log: true,
        }),
        toggle("body", "体效应", { group: "器件模型" }),
        ...(p.body ? [slider("gamma", "体效应 γ", 0, 1, "", 0.01)] : []),
        ...(!pm
          ? [
              slider("bn", "βₙ", 20e-6, 2e-3, "A/V²", undefined, {
                log: true,
                advanced: true,
              }),
              slider("vt", "Vₜₙ", 0.1, 0.7, "V", 0.01, { advanced: true }),
            ]
          : []),
        ...(pm || tg
          ? [
              slider("bp", "βₚ", 20e-6, 2e-3, "A/V²", undefined, {
                log: true,
                advanced: true,
              }),
              slider("vtp", "|Vₜₚ|", 0.1, 0.7, "V", 0.01, { advanced: true }),
            ]
          : []),
        slider("vdd", "电源 VDD", 0.8, 2, "V", 0.01, { advanced: true }),
        slider("span", "观察窗口", 0.25, 12, "倍", 0.25, { advanced: true }),
      ],
      links: [
        {
          label: "断开后加漏电",
          send: {
            target: "dyn-hold",
            values: {
              vdd: VDD,
              cl: p.cl,
              x0: Math.min(VDD, Math.max(0, y)),
              leak: 1e-12,
            },
            note: "将当前时间窗末端的实际 X 电压作为下一次保持的初值。",
          },
        },
        {
          label: "两个 TG 选路",
          send: {
            target: "mux",
            values: {
              vdd: VDD,
              cl: p.cl,
              vt: p.vt,
              vtp: p.vtp,
              bn: p.bn,
              bp: p.bp,
            },
          },
        },
      ],
      formula: ideal
        ? "X = u − (u − X₀) / [1 + βₙ (u − X₀) t / (2 Cʟ)]"
        : s
          ? "Cₘ dM/dt = I₁ − I₂　　Cʟ dX/dt = I₂"
          : tg
            ? "Cʟ dX/dt = Iₙ(D,X) + Iₚ(D,X)"
            : "Cʟ dX/dt = I(D, X)",
      terms: { Cʟ: "cl", "X₀": "x0", βₙ: "bn", Cₘ: "ratio", D: "d", u: "en" },
      diagram: (ctx) => <PassCircuit p={p} ctx={ctx} r={r} />,
      plots,
      probe: (ctx) => {
        const d = selected(ctx),
          q = d[src];
        return ctx.plot === "局部导阻"
          ? [
              ["Mn", ctx.at("NMOS"), "Ω", "bn"],
              ["Mp", ctx.at("PMOS"), "Ω", "bp"],
              ["TG", ctx.at("TG"), "Ω", "cl"],
            ]
          : [
              ["X", d.x, "V", "x0"],
              [sig, q.vgs, "V", "en"],
              ["Vₜ", q.vth, "V", pm ? "vtp" : "vt"],
              ["入 X", d.i, "A", "cl"],
              ["区间", region(q.region)],
            ];
      },
      steps: [
        "MOS 用端电位重选源端。n 管取低端，p 管取高端。栅电压由 EN 与其补码分别控制。",
        "高电平经 n 管时，u = EN − Vₜₙ。无体效应且 D ≥ u 时，充电电流为 βₙ(u − X)²/2。X 越靠近 u 越慢。传低时有效源改在输入，末段进入线性区。",
        "两只 n 管串接要分别给 M、X 写 KCL。同一栅压决定相同的强反型边界，第二只管的栅压降低才会进一步限制高态。",
        "TG 两支路电流相加。两管关断后电荷保持；此处忽略泄漏、结电容和亚阈值。— 表示观察窗内没有到达。",
      ],
      warning: !p.en ? "EN 为 0，节点与输入断开，保留原有电荷。" : undefined,
      insight:
        "电压传得过去，不代表噪声裕度足够。把末值送入保持实验，可直接看出弱高留下多少余量。",
    };
  },
};

function TgMux({
  p,
  t,
  y,
  i0 = 0,
  i1 = 0,
}: {
  p: Params;
  t: number;
  y: number;
  i0?: number;
  i1?: number;
}) {
  const z = muxState(p, t),
    live = z.fight ? red : z.float ? gold : mint;
  const s = t < p.edge ? 1 - p.s : p.s;
  return (
    <g>
      {[z.d0, z.d1].map((v, i) => {
        const on = i ? z.en1 : z.en0,
          c = on ? (z.fight ? red : blue) : dim,
          j = i ? i1 : i0;
        const label = p.xor ? (i ? "¬B" : "B") : "D" + i,
          gate = p.shift
            ? "E" + i
            : i
              ? p.xor
                ? "A"
                : "S"
              : p.xor
                ? "¬A"
                : "¬S";
        const pGate = gate[0] === "¬" ? gate.slice(1) : "¬" + gate;
        return (
          <g transform={"translate(0 " + (101 + i * 169) + ")"} key={i}>
            <T x={63} y={-18} color={c}>
              {label}　{V(v)}
            </T>
            <Wire
              d="M37 0H182V-22H261 M182 0V22H261 M325 -22H402V22H325 M402 0H486"
              color={c}
            />
            <Dot x={182} y={0} color={c} />
            <Dot x={402} y={0} color={c} />
            <Wire d="M415 0H485" flow={j} color={c} />
            <Transistor
              x={293}
              y={-22}
              id={i ? "b" : "a"}
              name="n"
              top
              on={on}
              gate={gate + " " + Number(on)}
              compact
            />
            <Transistor
              x={293}
              y={22}
              id="s"
              name="p"
              p
              on={on}
              gate={pGate + " " + Number(!on)}
              compact
            />
            <T x={447} y={-19} color={on ? mint : dim} size={13}>
              {on ? "连接" : "断开"}
            </T>
          </g>
        );
      })}
      <Wire d="M486 101V270 M486 186H633V211" color={live} />
      <Dot id="cl" x={486} y={186} color={live} />
      <Cap x={633} y={243} id="cl" label="Cʟ" color={live} />
      <Gnd x={633} y={275} />
      <T x={616} y={156} size={19} color={live}>
        Y　{V(y)}
      </T>
      <T x={615} y={121} size={15} color={live}>
        {z.fight
          ? "输入争用"
          : z.float
            ? "高阻保持"
            : z.en0 && z.en1
              ? "两路同驱"
              : z.en1
                ? "选择 1"
                : "选择 0"}
      </T>
      {!p.external ? (
        <>
          <Inv x={109} y={186} id="s" color={blue} />
          <T x={70} y={186} anchor="end" color={blue}>
            {p.xor ? "A" : "S"} {s}
          </T>
          <T x={146} y={186} anchor="start" color={blue}>
            {p.xor ? "¬A" : "¬S"} {1 - s}
          </T>
        </>
      ) : (
        <T x={101} y={186} color={blue}>
          外部双轨输入
        </T>
      )}
      {p.xor === 1 && (
        <>
          <Inv x={109} y={328} id="a" />
          <T x={60} y={328}>
            B
          </T>
          <T x={163} y={328}>
            ¬B
          </T>
        </>
      )}
      <T x={595} y={328} color={dim} size={13}>
        Bₙ 接地　Bₚ 接 VDD
      </T>
    </g>
  );
}
export const mux: Lesson = {
  id: "mux",
  title: "TG 选择器",
  group: "传输逻辑",
  question: "让两路控制错开，辨认争用和高阻。",
  initial: muxDefaults,
  solve(p): import("../../studio/types").Model {
    const r = muxResponse(p),
      target = muxState(p),
      y = r.rows.at(-1)!.y,
      z = r.rows;
    const fight = z.some((d) => d.fight),
      float = z.some((d) => d.float);
    const sample = p.edge + Math.abs(p.shift) / 2;
    const v = p.vdd;
    const a = p.xor ? "B" : "D₀",
      b = p.xor ? "¬B" : "D₁",
      s = p.xor ? "A" : "S";
    const opts = {
      x: r.t,
      xUnit: "s",
      play: true,
      events: [p.edge, r.ready],
      cursor: p.shift ? sample : r.ready + 0.18 * (r.end - r.ready),
      bands: p.shift
        ? [{ from: p.edge, to: r.ready, color: fight ? red : gold }]
        : [],
    };
    return {
      height: 364,
      model: p.xor ? "传输门 XOR" : "2 ∶ 1 MUX",
      actions: [
        {
          label: "先断后通",
          set: { shift: 55 * ps },
          cursor: p.edge + 25 * ps,
          active: p.shift > 0,
        },
        {
          label: "同步",
          set: { shift: 0 },
          cursor: p.edge,
          active: p.shift === 0,
        },
        {
          label: "重叠",
          set: { shift: -55 * ps },
          cursor: p.edge + 25 * ps,
          active: p.shift < 0,
        },
      ],
      metrics: [
        ["Y 末值", y, "V", "cl"],
        ["预期位", target.expected / v, "", "s"],
        ["晶体管", target.count, "个", "external"],
        ["过半延迟", r.delay, "s", "shift"],
        [
          "峰值支路",
          Math.max(...z.map((q) => Math.max(Math.abs(q.i0), Math.abs(q.i1)))),
          "A",
        ],
      ],
      controls: [
        choice("xor", "功能", ["MUX", "XOR"]),
        choice("s", s + " 末值", ["0", "1"]),
        choice("a", a, ["0", "1"]),
        ...(!p.xor ? [choice("b", b, ["0", "1"])] : []),
        slider("shift", "断开间隔", -120 * ps, 120 * ps, "s", ps, {
          hint: "正值为高阻区，负值为两路同时打开。",
        }),
        toggle("external", "外部提供互补选择"),
        slider("cl", "输出负载", 1 * fF, 200 * fF, "F", undefined, {
          log: true,
        }),
        slider("vdd", "电源 VDD", 0.8, 2, "V", 0.01, { advanced: true }),
        slider("bn", "βₙ", 20e-6, 2e-3, "A/V²", undefined, {
          log: true,
          advanced: true,
        }),
        slider("bp", "βₚ", 20e-6, 2e-3, "A/V²", undefined, {
          log: true,
          advanced: true,
        }),
        slider("vt", "Vₜₙ", 0.1, 0.7, "V", 0.01, { advanced: true }),
        slider("vtp", "|Vₜₚ|", 0.1, 0.7, "V", 0.01, { advanced: true }),
      ],
      extras: (ctx) => (
        <div className="logic-truth">
          <table className="st-table">
            <thead>
              <tr>
                <th>{a}</th>
                {!p.xor && <th>{b}</th>}
                <th>{s}</th>
                <th>Y</th>
              </tr>
            </thead>
            <tbody>
              {Array.from({ length: p.xor ? 4 : 8 }, (_, i) => {
                const bits = {
                  a: p.xor ? (i >> 1) & 1 : i >> 2,
                  b: (i >> 1) & 1,
                  s: i & 1,
                };
                const val = muxState({ ...p, ...bits }).expected ? 1 : 0;
                return (
                  <tr
                    key={i}
                    aria-current={
                      p.s === bits.s &&
                      p.a === bits.a &&
                      (p.xor || p.b === bits.b)
                        ? "true"
                        : undefined
                    }
                    onClick={() => ctx.set(bits)}
                  >
                    <td>
                      <button>{bits.a}</button>
                    </td>
                    {!p.xor && <td>{bits.b}</td>}
                    <td>{bits.s}</td>
                    <td style={{ color: ink(val) }}>{val}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ),
      warning: fight
        ? "输入争用。重叠期间，两端驱动器间存在通路。"
        : float
          ? "两路断开，Y 暂由 Cʟ 保持。"
          : Math.abs(y - target.expected) > v * 0.02
            ? "当前观察窗内未建立到目标电压。"
            : undefined,
      plots: [
        {
          ...opts,
          title: "输出与控制",
          unit: "V",
          lines: [
            trace(
              "Y",
              z.map((a) => a.y),
              mint,
              "cl",
            ),
            {
              ...trace(
                "E₀",
                z.map((a) => (a.en0 ? v : 0)),
                blue,
                "s",
              ),
              step: true,
              dash: true,
            },
            {
              ...trace(
                "E₁",
                z.map((a) => (a.en1 ? v : 0)),
                gold,
                "s",
              ),
              step: true,
              dash: true,
            },
          ],
          caption: "E₀ 与 E₁ 各自驱动一对互补栅极。阴影区对应控制错开时间。",
        },
        {
          ...opts,
          title: "争用电流",
          unit: "A",
          lines: [
            trace(
              "支路 0",
              z.map((a) => a.i0),
              blue,
              "a",
            ),
            trace(
              "支路 1",
              z.map((a) => a.i1),
              gold,
              "b",
            ),
            trace(
              "合计",
              z.map((a) => a.i),
              mint,
              "cl",
            ),
          ],
        },
      ],
      diagram: (ctx) => {
        const q = z[ctx.index];
        return <TgMux p={p} {...q} />;
      },
      probe: (ctx) => {
        const q = z[ctx.index];
        return [
          ["Y", q.y, "V", "cl"],
          ["E₀", +q.en0],
          ["E₁", +q.en1],
          ["ΔI", q.i, "A"],
        ];
      },
      links: [
        {
          label: "比较三种 MUX",
          send: {
            target: "mux-styles",
            values: { cl: p.cl, vdd: v },
            note: "按同一 D₀=0、D₁=1 的选择边沿重新比较。",
          },
        },
      ],
      formula: p.xor ? "Y = ¬A · B + A · ¬B" : "Y = ¬S · D₀ + S · D₁",
      terms: { Y: "cl", S: "s", A: "s", B: "a", "D₀": "a", "D₁": "b" },
      steps: [
        "TG0 的 n 管由反相选择控制，TG1 由正相选择控制。每组 p 管栅极总是本组 n 管的补码。",
        "两个 TG 共 4 管。" +
          (p.external ? "互补选择由外部提供。" : "内部生成互补选择多 2 管。") +
          (p.xor ? "XOR 再为数据反相增加 2 管。" : ""),
        "非零间隔采用两组独立延时后的等效使能，未计发生器晶体管。逐段积分 Cʟ dY/dt = I₀ + I₁，在每个切换时刻拆分积分区间。",
        "过半延迟相对于第一组控制边沿。数据相同时没有完整输出翻转。",
      ],
      insight:
        "传输门能把两端相连。接收端仍需要满足逻辑电平，长链常靠反相器恢复。",
    };
  },
};

function Pseudo() {
  return (
    <>
      <Supply x={346} y={32} />
      <Mos p x={346} y={68} name="弱 PMOS" gate="0" color={gold} id="pull" />
      <Wire d="M346 32V36 M346 100V119H565 M271 137V119H423V137 M271 201V214 M423 201V214 M271 278V293H423V278" />
      <Dot x={346} y={119} color={mint} />
      <T x={552} y={102} color={mint}>
        Y
      </T>
      <Mos x={271} y={169} gate="¬A" on />
      <Mos x={271} y={246} gate="¬S" on={false} />
      <Mos x={423} y={169} gate="¬B" on={false} />
      <Mos x={423} y={246} gate="S" on />
      <Dot x={346} y={293} />
      <Gnd x={346} y={293} />
      <Cap x={565} y={151} id="cl" label="Cʟ" />
      <Gnd x={565} y={183} />
      {["A", "B", "S"].map((k, i) => (
        <g key={k}>
          <Inv x={109} y={93 + 65 * i} />
          <T x={55} y={93 + 65 * i}>
            {k}
          </T>
          <T x={169} y={93 + 65 * i}>
            ¬{k}
          </T>
        </g>
      ))}
      <T x={590} y={248} size={13} color={dim}>
        A = 0　B = 1
      </T>
      <T x={590} y={271} size={13} color={blue}>
        S = 1
      </T>
    </>
  );
}
export const styles: Lesson = {
  id: "mux-styles",
  title: "同一函数，三种实现",
  group: "传输逻辑",
  question: "改伪 NMOS 上拉强度，看低电平和延迟。",
  initial: {
    ...gateDefaults,
    edge: 0,
    shift: 0,
    kind: 7,
    pull: 0.4,
    a: 0,
    b: 1,
    c: 1,
    s: 1,
    xor: 0,
    external: 0,
  },
  solve(p): import("../../studio/types").Model {
    const names: CompareLogic[] = ["CMOS", "Pseudo", "TG"],
      labels = ["CMOS", "伪 NMOS", "TG"],
      colors = [blue, gold, mint],
      g = describeGate(p);
    const q = names.map((s) => muxCompare(p, s)),
      weak = q[1];
    const x = grid(fF, 200 * fF);
    return {
      model: "统一等效开关 R",
      height: 364,
      views: labels,
      actions: [
        action("弱上拉", { pull: 0.4 }),
        action("争用增强", { pull: 2 }),
        action("大负载", { cl: 100 * fF }),
      ],
      metrics: [
        [
          "伪 NMOS 低态",
          weak.low,
          "V",
          "pull",
          weak.low < p.vdd * 0.5 ? "ok" : "bad",
        ],
        ["低态静流", weak.current, "A", "pull"],
        ["选择输入电容", weak.cin, "F"],
        ["上升到 50%", weak.time, "s", "cl"],
      ],
      plots: [
        {
          x,
          xUnit: "F",
          unit: "s",
          title: "上升时间预算",
          key: "cl",
          lines: names.map((s, i) =>
            trace(
              labels[i],
              x.map((cl) => q[i].time + (cl - p.cl) * q[i].slope),
              colors[i],
              "cl",
            ),
          ),
          caption:
            "固定 D₀ = 0、D₁ = 1，选择从 0 切到 1。图上按一阶等效 R 切换，忽略模拟直通瞬态。",
        },
      ],
      controls: [
        slider("pull", "上拉 W/L", 0.1, 4, "", 0.05),
        slider("cl", "负载 Cʟ", fF, 200 * fF, "F", fF),
        slider("vdd", "VDD", 0.8, 2, "V", 0.01),
        slider("r0", "单位 n 管电阻", 0.5e3, 10e3, "Ω", 50),
      ],
      extras: (ctx) => (
        <div className="logic-table">
          <table className="st-table">
            <thead>
              <tr>
                <th>选择器</th>
                {labels.map((k) => (
                  <th key={k}>{k}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {["器件", "S 输入", "低电平", "摆幅", "低态静流", "过半延迟"].map(
                (k, i) => (
                  <tr key={k}>
                    <td>{k}</td>
                    {q.map((v) => (
                      <td key={v.style}>
                        {
                          [
                            v.count,
                            text(v.cin, "F", 2),
                            V(v.low),
                            V(v.high - v.low),
                            text(v.current, "A", 2),
                            text(v.time, "s", 2),
                          ][i]
                        }
                      </td>
                    ))}
                  </tr>
                ),
              )}
            </tbody>
          </table>
        </div>
      ),
      formula: "Vₒₗ = VDD · Rₙ / (Rₚ + Rₙ)　　 Iₛₜ = VDD / (Rₚ + Rₙ)",
      terms: { VDD: "vdd", Rₙ: "r0", Rₚ: "pull" },
      warning:
        weak.low >= p.vdd * 0.5
          ? "低态已超过判决线，无法定义完整上升过半延迟。"
          : undefined,
      diagram: (ctx) =>
        ctx.view === "CMOS" ? (
          <Reality g={g} ctx={ctx} w={720} h={364} show={false} />
        ) : ctx.view === "TG" ? (
          <TgMux p={p} t={Infinity} y={p.vdd} />
        ) : (
          <Pseudo />
        ),
      steps: [
        "固定选择输入与数据，同时计入每个内部反相器。CMOS 从综合器网表做级间 RC 预算，伪 NMOS 取 4 个宽度为 2 的 n 管和 1 只弱 p 管，包含三组输入补码。",
        "TG 取 Wₙ = 1、Wₚ = 2，理想满导通段 R₀/2。每个选择端控制相邻两只门并驱动反相器，控制反相延时单列后加入总预算。",
        "伪 NMOS 低态是分压点。先等反相器得到补码，再由低态开始对 Cʟ 充电。静流为 VDD 到地稳态路径电流。",
        "对照仅用等效电阻和栅电容，不含压控电导、分布寄生及复杂边沿。TG 的连续 MOS 传输见前一实验。",
      ],
      insight: "在伪 NMOS 中加强上拉可以加快充电，代价是低态抬高、静流增大。",
    };
  },
};
