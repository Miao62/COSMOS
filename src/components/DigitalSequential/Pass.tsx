import {
  type Lesson,
  type Params,
  type Control,
  action,
  choice,
  slider,
  toggle,
  fmt,
  blue,
  gold,
  violet,
  mint,
  red,
  dim,
} from "../../studio/types";
import { Dot, T, Wire, Cap, Gnd, Inv, Supply, Source } from "../../studio/svg";
import { type Branch } from "../../digital/mos";
import {
  passDefaults,
  passWave,
  holdDefaults,
  retention,
  bootDefaults,
  bootstrap,
} from "../../digital/sequential/pass";
import { ns, ps, ms, fF, pA, timeline } from "../../digital/sequential/time";
import {
  line,
  volts,
  mark,
  vv,
  vLabel,
  vColor,
  tt,
  Head,
  GroundCap,
  TG,
  Switch,
  Node,
  sec,
  send,
  tone,
  capacitance,
  vddKnob,
  volt,
} from "./shared";

const region = (m: Branch) =>
  m.region === "cutoff" ? "截止" : m.region === "triode" ? "线性" : "饱和";
const bodyControls = (p: Params): Control[] => [
  toggle("body", "体效应", { group: "阈值补丁", focus: "N" }),
  ...(p.body
    ? [
        slider("gamma", "体效应系数 γ", 0, 0.9, "", 0.01, { focus: "N" }),
        volt("phi", "表面势 Φ", 0.3, 1.2, { focus: "N" }),
      ]
    : []),
];
const passValues = (p: Params) => ({
  vdd: p.vdd,
  vt: p.vt,
  bn: p.bn,
  bp: p.bp,
  cl: p.cl,
});
const invLogic = (v: number, vdd: number) =>
  v > (2 * vdd) / 3 ? "0" : v <= vdd / 3 ? "1" : "X";
export const dynamicPass: Lesson = {
  id: "dynamic-pass",
  title: "通过管充放电",
  group: "浮置节点",
  question: "给 X 充电，VGS 为什么越来越小？",
  initial: passDefaults,
  adjust(p, e) {
    const next = { ...p, ...e };
    if (next.topology >= 3) next.discharge = 0;
    return next;
  },
  solve(p) {
    const r = passWave(p),
      top = p.topology,
      stack = top >= 3,
      tg = top === 2,
      pm = top === 1,
      gated = top === 4;
    const vals = r.times.map((_, j) => r.read(j)),
      one = (j: number) => (pm ? vals[j].pm : vals[j].n);
    const t = r.times,
      v = p.vdd,
      last = r.x.at(-1)!,
      discharge = !!p.discharge,
      n = pm ? "P" : "N";
    const cursor = discharge
      ? Math.min(p.duration, r.join)
      : Math.min(375 * ps, p.duration);
    const events = [0, r.join, 375 * ps, 875 * ps, p.duration].filter(
      (u) => u <= p.duration,
    );
    const steps = stack
      ? [
          gated
            ? "第一只管给 U 充电。第二只管的栅接 U，数据端独立接 D，高电平栅驱动已经受限。"
            : "D 经过 N₁、N₂ 到 X。两只管栅极都直接接 CK，第二只管不会在 U 的高电平上再固定减一次 VT。",
          "无体效应时，强反型充电上限由低压端的 VGS = VT 决定。U 上限 " +
            vv(r.first) +
            "，X 上限 " +
            vv(r.target) +
            "。",
          "两节点各接一只相同电容。串联时 Cᵤ dU/dt = I₁ − I₂，分级栅驱动时忽略栅电流。",
        ]
      : r.analytic
        ? discharge
          ? [
              "低电平驱动 D 成为有效源，VGS 固定，VDS = X。",
              "饱和电流 " +
                fmt(r.slope * p.cl, "A") +
                "，初始斜率 −" +
                Number((r.slope * ns).toPrecision(4)) +
                " V/ns。降到 VDD − VT 需 " +
                tt(r.join) +
                "。",
              "随后 I = β[(VDD − VT)X − X²/2]，靠近零时电流趋零。VDS = 0 的沟道仍可导通。",
            ]
          : [
              "X 是低压端，VGS = VDS = VDD − X。只要还有过驱动，工作点就在饱和区。",
              "记 a = VDD − VT，C dX/dt = β(a − X)²/2。积分得到 X = a − 1/(1/a + βt/2C)。",
              "越接近 " +
                vv(r.target) +
                "，沟道的过驱动越小。这里只给出理想强反型极限，忽略漏电和亚阈值电流。",
            ]
        : [
            tg
              ? "TG 两端并接 N、P 两只管，以互补栅电压控制，节点总电流为两支路之和。"
              : pm
                ? "P 管体接 VDD，高压端作有效源，使用 VSG、VSD 与阈值幅值。"
                : "N 管体接地，取低压端为有效源。",
            "用长沟道分区电流求 C dX/dt = I，随电压更新有效源端、阈值和工作区。",
            "本次理想强反型终点为 " +
              vv(r.target) +
              "。有限时间的读数要看曲线。",
          ];
    if (p.body)
      steps.push(
        "体效应按 VT = VT₀ + γ(√(Φ + VSB) − √Φ) 联立求解。P 管采用反偏幅值。",
      );
    return {
      model: r.analytic ? "长沟道 · 分段解析" : "长沟道 · 电荷积分",
      metrics: [
        ["强反型终点", r.target, "V", "X"],
        ["窗末 X", last, "V", "X"],
        ["初始电流", vals[0].i, "A", n],
        stack
          ? ["U 上限", r.first, "V", "U"]
          : discharge && r.analytic
            ? ["离开饱和", r.join, "s", "N"]
            : ["窗末电荷", last * p.cl, "C", "X"],
        ["窗末电流", vals.at(-1)!.i, "A", n],
        ["终点沟道", region(pm ? r.end.pm : r.end.n), "", n],
      ],
      actions: [
        action(
          "充电",
          { discharge: 0, topology: stack ? 0 : top },
          !discharge && !stack,
        ),
        action("放电", { discharge: 1, topology: stack ? 0 : top }, discharge),
        action("共栅串联", { topology: 3 }, top === 3),
        action("U 驱栅", { topology: 4 }, gated),
      ],
      controls: [
        choice(
          "topology",
          "开关",
          ["NMOS", "PMOS", "TG", "共栅串联", "U 驱动栅极"],
          { focus: n },
        ),
        capacitance("cl", stack ? "每个节点 C" : "节点 Cₓ", "X", {
          max: Math.max(100 * fF, p.cl),
        }),
        volt("vt", "阈值幅值", 0.05, 1.2, { focus: n }),
        vddKnob({ advanced: false }),
        sec("duration", "观察时长", 0.2 * ns, 5 * ns, {}, 10 * ps),
        ...bodyControls(p),
        ...(!pm
          ? [
              slider("bn", "βn", 20e-6, Math.max(0.001, p.bn), "A/V²", 5e-6, {
                advanced: true,
                focus: "N",
              }),
            ]
          : []),
        ...(pm || tg
          ? [
              slider("bp", "βp", 20e-6, Math.max(0.001, p.bp), "A/V²", 5e-6, {
                advanced: true,
                focus: "P",
              }),
            ]
          : []),
      ],
      links: [
        send(
          "断开，测保持",
          "dyn-hold",
          { vdd: v, cl: p.cl, x0: last, vih: 0.55 * v, vil: v / 3 },
          "把观察窗末的实际电压和电容复制给浮置节点。",
        ),
        send("提升栅压", "dyn-bootstrap", {
          ...passValues(p),
          body: p.body,
          gamma: p.gamma,
          phi: p.phi,
        }),
        send("通过管网络", "pass", passValues(p)),
      ],
      warning:
        v <= p.vt ? "电源不高于阈值，理想强反型通路无法开启。" : undefined,
      formula:
        r.analytic && !discharge
          ? "Cₓ dX/dt = βn ( VDD − X − VT )² / 2"
          : stack
            ? "Cₓ dX/dt = I₂    VGS₂ = " + (gated ? "U" : "CK") + " − VS₂"
            : tg
              ? "Cₓ dX/dt = Iₙ + Iₚ"
              : "Cₓ dX/dt = I" + (pm ? "ₚ (VSG, VSD)" : "ₙ (VGS, VDS)"),
      terms: {
        Cₓ: "X",
        X: "X",
        U: "U",
        "I₂": "N",
        Iₙ: "N",
        Iₚ: "P",
        VGS: "N",
        VSG: "P",
        VT: n,
        βn: "N",
        VDD: "vdd",
      },
      steps,
      insight: stack
        ? gated
          ? "受限电平拿去驱动下一只栅，才会进一步缩小可传的高电平。"
          : "串联增加充电时间。两栅电压相同，强反型上限也相同。"
        : tg
          ? "两管互补，能传完整高低电平，也要多一只器件和互补时钟。"
          : "通过管压降取决于瞬时端电压。后级只感知 X，图中忽略其直流输入电流。",
      plots: [
        volts(
          "节点",
          t,
          [
            line("X", r.x, blue),
            ...(stack ? [line("U", r.u, gold)] : []),
            line(
              pm ? "VSG" : "VGS",
              vals.map((_, j) => one(j).vgs),
              mint,
              n,
            ),
            line(
              "Vov",
              vals.map((_, j) => one(j).u),
              violet,
              n,
            ),
          ],
          {
            cursor,
            events,
            markers: [
              { y: r.target, label: "极限", color: dim },
              ...(r.analytic && discharge
                ? [mark(r.join, "线性区", gold)]
                : []),
            ],
            caption: stack
              ? "控制电压取第二只 NMOS。两只电容均从 0 V 开始。"
              : tg
                ? "VGS、Vov 取 N 管。支路电流可分开探测。"
                : "切换充放电，观察有效源端是否改变。",
          },
        ),
        volts(
          "端电压",
          t,
          [
            line(
              pm ? "VSD" : "VDS",
              vals.map((_, j) => one(j).vds),
              blue,
              n,
            ),
            line(
              pm ? "VSG" : "VGS",
              vals.map((_, j) => one(j).vgs),
              gold,
              n,
            ),
            line(
              "VT",
              vals.map((_, j) => one(j).vth),
              mint,
              n,
            ),
          ],
          { events, cursor },
        ),
        volts(
          "电流",
          t,
          [
            line(
              "流入 X",
              vals.map((z) => z.i),
              mint,
              "X",
            ),
            ...(tg
              ? [
                  line(
                    "N",
                    vals.map((z) => z.n.i),
                    blue,
                  ),
                  line(
                    "P",
                    vals.map((z) => z.pm.i),
                    gold,
                  ),
                ]
              : []),
            ...(stack
              ? [
                  line(
                    "N₁",
                    vals.map((z) => z.n1!.i),
                    gold,
                    "U",
                  ),
                ]
              : []),
          ],
          { events, cursor, unit: "A" },
        ),
      ],
      diagram: (ctx) => {
        const j = ctx.index,
          z = vals[j],
          m = one(j),
          x = r.x[j],
          u = r.u[j],
          source = pm
            ? r.d >= x
              ? "D"
              : "X"
            : stack && !gated
              ? u >= x
                ? "X"
                : "U"
              : r.d <= x
                ? "D"
                : "X";
        const name = stack ? "N₂" : pm ? "P" : "N";
        return (
          <>
            <Head x={31} y={26} anchor="start" color={blue}>
              D = {vv(r.d)}
            </Head>
            <Head x={360} y={26} color={gold}>
              CK = {vv(v)}
            </Head>
            <Head x={690} y={26} anchor="end" color={mint}>
              {name} · {region(m)}
            </Head>
            <Node x={50} y={148} id="D" label="D" color={tone(r.d)} dy={-20} />
            {!stack && (
              <Wire d="M50 148H210 M294 148H452" flow={z.i} color={blue} />
            )}
            {!stack && !tg && (
              <>
                <Wire d="M210 148H220 M284 148H294" color={blue} />
                <Switch
                  x={252}
                  y={148}
                  id={n}
                  gate={pm ? "CKB = 0" : "CK"}
                  p={pm}
                  label={pm ? "P · B=VDD" : "N · B=GND"}
                  on={m.u > 0}
                  current={m.i}
                />
              </>
            )}
            {tg && (
              <TG
                x={252}
                y={148}
                gate="CK"
                bar="CKB"
                id="N"
                nOn={z.n.u > 0}
                pOn={z.pm.u > 0}
                n={z.n.i}
                p={z.pm.i}
                on
              />
            )}
            {stack && (
              <>
                <Wire
                  d={
                    gated
                      ? "M50 148H71V83H103 M167 83H217V95H348V106 M71 148V196H273V148H316"
                      : "M50 148H103 M167 148H316"
                  }
                  color={blue}
                />
                {gated && <Dot x={71} y={148} />}
                <Switch
                  x={135}
                  y={gated ? 83 : 148}
                  id="U"
                  gate="CK"
                  label="N₁"
                  on={z.n1!.u > 0}
                  current={z.n1!.i}
                />
                <Node
                  x={217}
                  y={gated ? 95 : 148}
                  id="U"
                  label={"U " + vv(u)}
                  color={vColor(u, v)}
                  dy={-18}
                />
                <GroundCap x={217} y={gated ? 95 : 148} id="U" label="Cᵤ" />
                <Switch
                  x={348}
                  y={148}
                  id="N"
                  gate={gated ? "" : "CK"}
                  label="N₂"
                  on={m.u > 0}
                  current={m.i}
                />
                <Wire d="M380 148H452" color={blue} flow={z.i} />
              </>
            )}
            <Wire d="M452 148H522 M586 148H660" color={dim} />
            <Node
              x={452}
              y={148}
              id="X"
              label={"X " + vv(x)}
              color={vColor(x, v)}
            />
            <GroundCap x={452} y={148} id="X" label="Cₓ" color={blue} />
            <Inv x={554} y={148} label="高阻输入" id="Y" />
            <Node
              x={660}
              y={148}
              id="Y"
              label={"Y " + invLogic(x, v)}
              color={dim}
            />
            <T x={552} y={202} color={mint} size={13}>
              {fmt(p.cl * x, "C")}
            </T>
            <Head x={32} y={264} anchor="start" color={dim}>
              有效源 {source}
            </Head>
            <Head x={271} y={264} color={blue}>
              {pm ? "VSG " : "VGS "}
              {vv(m.vgs)}
            </Head>
            <Head x={438} y={264} color={gold}>
              {pm ? "VSD " : "VDS "}
              {vv(m.vds)}
            </Head>
            <Head x={686} y={264} anchor="end" color={mint}>
              Iₓ {fmt(z.i, "A")}
            </Head>
          </>
        );
      },
      probe: ({ index: j }) => [
        ["X", vLabel(r.x[j], v), "", "X"],
        ["VT", one(j).vth, "V", n],
        ["Vov", one(j).u, "V", n],
        ["Iₓ", vals[j].i, "A", n],
        ["Qₓ", p.cl * r.x[j], "C", "X"],
      ],
    };
  },
};

export const holdLesson: Lesson = {
  id: "dyn-hold",
  title: "断开后的电荷",
  group: "浮置节点",
  question: "初值降低 80 mV，还能保持多久？",
  initial: holdDefaults,
  adjust(p, e) {
    const q = { ...p, ...e };
    if (e.vdd !== undefined)
      for (const k of ["x0", "vih", "vil"])
        if (!(k in e)) q[k] = (e.vdd * p[k]) / p.vdd;
    return q;
  },
  solve(p) {
    const r = retention(p),
      v = p.vdd,
      t = timeline(0, p.duration, 300, r.hold, r.low, p.goal, r.railTime);
    const vals = t.map(r.at);
    const alive = r.hold > p.goal;

    return {
      model: p.nonlinear ? "漏电电阻 · 解析" : "恒流漏电 · 电荷差",
      metrics: [
        ["保证高态", r.hold, "s", "vih", alive ? "ok" : "bad"],
        ["初始裕量", r.margin, "V", "X"],
        ["所需电容", r.cap, "F", "X"],
        ["漏电上限", r.imax, "A", "leak"],
        ["可失电荷", Math.max(0, r.charge), "C", "X"],
        ["达到 VIL", r.low > 0 ? r.low : null, "s", "vil"],
      ],
      actions: [
        action("0.80 V", { x0: 0.8, leak: pA, nonlinear: 0 }),
        action("0.72 V", { x0: 0.72, leak: pA, nonlinear: 0 }),
        action("无漏电", { leak: 0 }),
        action("反向", { leak: -Math.abs(p.leak || pA) }),
      ],
      links: [
        send(
          "送入 DRAM",
          "dram",
          { vdd: v, cl: p.cl, leak: Math.max(0, p.leak), hold: p.goal, bit: 1 },
          "写入完整高态后等待目标时长。DRAM 漏电取向下分量。",
        ),
        send(
          "正反馈对照",
          "bistable",
          { vdd: v, cl: p.cl, q0: p.x0, qb0: 0, leak: Math.max(0, p.leak) },
          "保留节点初值，加入另一只反相器。漏电在该页按满幅等效电阻处理。",
        ),
      ],
      controls: [
        volt("x0", "初值 X₀", 0, v, { focus: "X" }),
        slider(
          "leak",
          p.nonlinear ? "满幅漏电" : "向下漏电",
          -10 * pA,
          10 * pA,
          "A",
          0.1 * pA,
        ),
        capacitance("cl", "节点电容 Cₓ", "X", {
          max: Math.max(100 * fF, p.cl),
        }),
        volt("vih", "保证高态 VIH", p.vil + 0.01, v),
        volt("vil", "低态阈值 VIL", 0, p.vih - 0.01),
        slider("goal", "目标保持时间", 0.1 * ms, 25 * ms, "s", 0.1 * ms, {
          group: "反求设计",
        }),
        slider("duration", "观察时长", 0.1 * ms, 30 * ms, "s", 0.1 * ms),
        toggle("nonlinear", "随电压变化的漏电", { focus: "leak" }),
        vddKnob(),
      ],
      warning:
        r.margin <= 0
          ? "初值没有高态余量。"
          : !alive
            ? "目标时长未留高态余量，请增加电容或减小向下漏电。"
            : undefined,
      extras: ({ set }) => (
        <div className="st-inline">
          <button
            onClick={() => set({ cl: r.cap * 1.1 })}
            disabled={!(r.cap > 0 && r.cap <= (100 * fF) / 1.1)}
          >
            电容留 10%
          </button>
          <button
            onClick={() => set({ leak: 0.9 * r.imax })}
            disabled={!(r.imax > 0 && r.imax <= (10 * pA) / 0.9)}
          >
            漏电留 10%
          </button>
        </div>
      ),
      formula: p.nonlinear
        ? "X(t) = V轨 + (X₀ − V轨) exp(−t / RCₓ)"
        : "X(t) = X₀ − I漏 t / Cₓ     t保持 = Cₓ (X₀ − VIH) / I漏",
      terms: { Cₓ: "X", "X₀": "X", I漏: "leak", VIH: "vih", V轨: "leak" },
      steps: [
        "CK = 0 时输入驱动为高阻，X 仍有初始电荷 " +
          fmt(p.cl * p.x0, "C") +
          "。",
        p.nonlinear
          ? "满幅漏电决定等效电导 |I|/VDD。正向接地、反向接 VDD，靠近终点后电流减小。"
          : "恒流近似只在两条电源轨之间使用。向下漏电放电，反向向节点补电，抵达相应电源轨后停止。",
        "越过 VIH 只表示不再保证高态，直到 VIL 才认作低态。初始可用裕量是 " +
          vv(r.margin) +
          "。",
        "反求以 " +
          tt(p.goal) +
          " 为目标。高态保证需要留出严格余量，刷新间隔必须更短。",
      ],
      insight: "增大电容可延长保持，同样的通过管给它写入新数据也更慢。",
      plots: [
        volts(
          "保持电压",
          t,
          [
            line(
              "X",
              vals.map((z) => z.v),
              blue,
            ),
          ],
          {
            cursor: p.goal,
            events: [r.hold, r.low, p.goal].filter(
              (x) => x >= 0 && x <= p.duration,
            ),
            markers: [
              { y: p.vih, label: "VIH", color: gold, key: "vih" },
              { y: p.vil, label: "VIL", color: dim, key: "vil" },
              mark(p.goal, "目标", mint, "goal"),
              mark(r.hold, "边界", red),
            ],
            yMin: 0,
            yMax: v * 1.02,
          },
        ),
        volts(
          "电荷",
          t,
          [
            line(
              "剩余 Q",
              vals.map((z) => z.v * p.cl),
              blue,
              "X",
            ),
            line(
              "净流出",
              vals.map((z) => z.lost),
              gold,
              "leak",
            ),
          ],
          { unit: "C", cursor: p.goal },
        ),
      ],
      diagram: ({ index }) => {
        const a = vals[index];
        return (
          <>
            <Head x={41} y={36} color={dim} anchor="start">
              隔离 · CK = 0
            </Head>
            <Head
              x={676}
              y={36}
              color={a.state === "1" ? mint : gold}
              anchor="end"
            >
              X {vv(a.v)} · {a.state}
            </Head>
            <Wire d="M59 137H131 M195 137H501 M565 137H660" />
            <Switch
              x={163}
              y={137}
              id="CK"
              gate="CK"
              label="关断 · Z"
              on={false}
            />
            <Node x={59} y={137} id="D" label="D" color={dim} />
            <Node
              x={290}
              y={137}
              id="X"
              label={"X " + vv(a.v)}
              color={vColor(a.v, v)}
            />
            <Wire d="M290 137V166" />
            <GroundCap x={290} y={166} id="X" label="Cₓ" color={blue} />
            <Dot x={410} y={137} />
            <Wire d="M410 137V166" color={gold} flow={a.i} />
            <Source
              x={410}
              y={198}
              up={p.leak < 0}
              label="I漏"
              id="leak"
              color={a.i ? gold : dim}
            />
            {p.leak < 0 ? (
              <>
                <Wire d="M410 230H516V184" />
                <Supply x={516} y={184} />
              </>
            ) : (
              <Gnd x={410} y={230} />
            )}
            <Inv x={533} y={137} label="高阻输入" id="vih" />
            <Node
              x={660}
              y={137}
              id="Y"
              label={
                "Y " + (a.state === "X" ? "X" : a.state === "1" ? "0" : "1")
              }
              color={dim}
            />
            <T x={358} y={276} color={mint}>
              Q = {fmt(a.v * p.cl, "C")}　　流出 {fmt(a.lost, "C")}
            </T>
          </>
        );
      },
      probe: ({ index }) => [
        ["X", vals[index].v, "V", "X"],
        ["逻辑", vals[index].state, "", "vih"],
        ["漏电", vals[index].i, "A", "leak"],
        ["净流出", vals[index].lost, "C", "X"],
      ],
    };
  },
};

export const bootLesson: Lesson = {
  id: "dyn-bootstrap",
  title: "自举提升",
  group: "浮置节点",
  question: "减小 Cboot，还能传满 1.2 V 吗？",
  initial: bootDefaults,
  solve(p) {
    const r = bootstrap(p),
      v = p.vdd,
      t = r.times,
      vals = t.map((_, j) => r.at(j));
    const opts = {
      cursor: 0.12 * ns,
      events: [t[0], 0, p.rise, p.duration],
      markers: [mark(0, "隔离 B", gold)],
    };
    return {
      model: "独立驱动 · 浮置电荷守恒",
      metrics: [
        ["提升后 B", r.high, "V", "B", r.unsafe ? "warn" : "ok"],
        ["X 上限", r.target, "V", "X", r.target < v - 1e-9 ? "warn" : "ok"],
        ["满幅 Vov", r.full.u, "V", "N", r.full.u > 0 ? "ok" : "warn"],
        ["耦合比例", r.factor, "", "boot"],
        ["隔离电荷", r.q0, "C", "B"],
        ["窗末 X", r.x.at(-1)!, "V", "X"],
      ],
      actions: [
        action("40 fF", { cboot: 40 * fF }),
        action("10 fF", { cboot: 10 * fF }),
        action("慢上升", { rise: 200 * ps }),
        action("阶跃", { rise: 0 }),
      ],
      controls: [
        capacitance("cboot", "提升 Cboot", "boot"),
        capacitance("cpar", "寄生 Cpar", "B"),
        capacitance("cl", "负载 Cₓ", "X"),
        sec("rise", "驱动上升", 0, 500 * ps, { focus: "O" }, 5 * ps),
        volt("safe", "示例栅压上限", 1, 3, { focus: "B" }),
        ...bodyControls(p),
        vddKnob(),
        volt("vt", "阈值", 0.1, 0.7, { advanced: true, focus: "N" }),
        slider("bn", "βn", 10e-6, Math.max(1e-3, p.bn), "A/V²", 10e-6, {
          advanced: true,
          focus: "N",
        }),
      ],
      warning: r.unsafe
        ? "B 超过示例栅对体电压上限。需核对器件耐压，未估计寿命。"
        : undefined,
      formula:
        "ΔB = Cboot ΔO / ( Cboot + Cpar )    QB = Cboot ( B − O ) + Cpar B",
      terms: { ΔB: "B", ΔO: "O", Cboot: "boot", Cpar: "B", QB: "B", O: "O" },
      steps: [
        "预充开关先把 B 置为 VDD − VT = " +
          vv(r.b0) +
          "。此时 O = 0，X = 0，输出驱动暂断开。",
        "在 t = 0 先隔离 B，再把数据驱动接到 VDD。独立的 O 上升推动 B，浮置节点总电荷不变。",
        "驱动耦合比例为 " +
          Number(r.factor.toPrecision(4)) +
          "。在 X = VDD 时，第二只管过驱动为 " +
          vv(r.full.u) +
          "。",
        "X 的瞬态用实际提升后的栅压和长沟道分区电流积分。此处把栅和布线的寄生并入 Cpar，不含反馈自举。",
      ],
      insight:
        "更大的提升电容能扩大输出摆幅，也给 O 增加负载，并可能使栅压越界。",
      plots: [
        volts(
          "自举电压",
          t,
          [
            line(
              "B",
              vals.map((z) => z.b),
              gold,
            ),
            line(
              "O",
              vals.map((z) => z.o),
              violet,
            ),
            line("X", r.x, blue),
          ],
          {
            ...opts,
            markers: [...opts.markers, { y: v, label: "VDD", color: dim }],
          },
        ),
        volts(
          "跨压",
          t,
          [
            line(
              "B − O",
              vals.map((z) => z.vboot),
              mint,
              "boot",
            ),
            line(
              "VGS",
              vals.map((z) => z.m.vgs),
              blue,
              "N",
            ),
          ],
          opts,
        ),
        volts(
          "电荷守恒",
          t,
          [
            line(
              "Q_B",
              vals.map((z) => z.q),
              mint,
              "B",
            ),
            line(
              "提升电容",
              vals.map((z) => z.vboot * p.cboot),
              blue,
              "boot",
            ),
            line(
              "寄生电容",
              vals.map((z) => z.b * p.cpar),
              gold,
              "B",
            ),
          ],
          { ...opts, unit: "C" },
        ),
      ],
      links: [
        send("回到通过管", "dynamic-pass", {
          ...passValues(p),
          body: p.body,
          gamma: p.gamma,
          phi: p.phi,
          topology: 0,
          discharge: 0,
        }),
      ],
      diagram: ({ index, x }) => {
        const a = vals[index],
          pre = x < 0;
        return (
          <>
            <Head x={33} y={30} color={gold} anchor="start">
              {pre ? "预充 B" : "隔离并提升"}
            </Head>
            <Head
              x={685}
              y={30}
              color={r.unsafe && !pre ? red : mint}
              anchor="end"
            >
              B = {vv(a.b)}
            </Head>
            <T x={98} y={89} color={dim}>
              VDD − VT
            </T>
            <Wire d="M147 89H179 M226 89H477V160" color={gold} />
            <Dot x={179} y={89} />
            <Dot x={226} y={89} />
            <Wire
              d={pre ? "M179 89H226" : "M179 89L220 69"}
              id="B"
              color={pre ? gold : dim}
            />
            <T x={201} y={51} size={12} color={dim}>
              预充开关
            </T>
            <Node x={308} y={89} id="B" label="B" color={gold} />
            <Cap x={308} y={121} id="boot" color={mint} label="Cboot" />
            <Wire d="M308 153V196H239" color={violet} />
            <Node
              x={239}
              y={196}
              id="O"
              label={"O " + vv(a.o)}
              color={violet}
            />
            <Dot x={406} y={89} />
            <GroundCap x={406} y={89} id="B" label="Cpar" />
            <Node
              x={355}
              y={202}
              id="D"
              label={pre ? "D · Z" : "VDD"}
              dy={20}
              color={pre ? dim : blue}
            />
            <Wire
              d="M355 202H445 M509 202H625"
              color={blue}
              flow={a.on ? a.m.i : 0}
            />
            <Switch
              x={477}
              y={202}
              id="N"
              gate=""
              on={a.on}
              current={a.on ? a.m.i : 0}
              label="N₂"
            />
            <Node
              x={625}
              y={202}
              id="X"
              label={"X " + vv(a.x)}
              color={vColor(a.x, v)}
            />
            <GroundCap x={625} y={202} id="X" label="Cₓ" />
            <T x={275} y={267} color={mint}>
              B − O = {vv(a.vboot)}　　 Q_B = {fmt(a.q, "C")}
            </T>
          </>
        );
      },
      probe: ({ index }) => [
        ["B", vals[index].b, "V", "B"],
        ["O", vals[index].o, "V", "O"],
        ["Q_B", vals[index].q, "C", "B"],
        ["X", vals[index].x, "V", "X"],
        ["Vov", vals[index].m.u, "V", "N"],
      ],
    };
  },
};
