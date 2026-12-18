import {
  type Lesson,
  type Params,
  type Ctx,
  action,
  choice,
  toggle,
  slider,
  fmt,
  blue,
  gold,
  violet,
  mint,
  red,
  dim,
} from "../../studio/types";
import {
  Dot,
  T,
  Wire,
  Group,
  Mos,
  Gnd,
  Inv,
  Supply,
  R,
} from "../../studio/svg";
import { pe, peDefaults } from "../../digital/sequential/pe";
import {
  sharing,
  sharingDefaults,
  keeper,
  keeperDefaults,
  prechargeWindow,
} from "../../digital/sequential/sharing";
import {
  ns,
  ps,
  fF,
  level,
  timeline,
  events,
} from "../../digital/sequential/time";
import {
  line,
  volts,
  logic,
  mark,
  band,
  vv,
  vLabel,
  vColor,
  tt,
  Head,
  GroundCap,
  Node,
  sec,
  send,
  tone,
  capacitance,
  vddKnob,
  volt,
  ohms,
  rkKnob,
} from "./shared";

type NandState = {
  x: number;
  u: number | null;
  f: number | null;
  phi: boolean;
  a: boolean;
  b: boolean;
  onA?: boolean;
  iPre: number;
  iA: number;
  iB: number;
  iK?: number;
  iU?: number;
  leak?: number;
  inv?: boolean;
  y?: number;
  pu?: boolean;
  pk?: boolean;
  active?: boolean;
};
function Nand({
  ctx,
  s,
  tag,
  readings,
}: {
  ctx: Ctx;
  s: NandState;
  tag: string;
  readings: string[];
}) {
  const { p, set } = ctx;
  const v = p.vdd,
    aOn = s.onA ?? s.a,
    xc = vColor(s.x, v),
    uc = s.u === null ? dim : vColor(s.u, v);
  const ck = s.phi ? mint : gold,
    enable = ctx.p.restart !== undefined && !s.inv;
  return (
    <>
      <Head x={37} y={29} color={ck} anchor="start">
        φ = {+s.phi} · {tag}
      </Head>
      <Wire d="M72 64H208 M72 64V302H208" color={ck} id="phi" />
      <Node x={72} y={182} id="phi" label="φ" color={ck} dx={-17} dy={0} />
      <Supply x={250} y={32} />
      <Mos
        x={250}
        y={64}
        p
        on={!s.phi}
        current={s.iPre}
        body="VDD"
        name="Ppre"
        id="Ppre"
      />
      <Wire d="M250 96V114 M250 178V192 M250 256V270" />
      <Group
        id="A"
        onClick={enable ? () => set({ a: +!p.a }) : undefined}
        title={enable ? "切换 A" : "上层 NMOS"}
      >
        <Mos x={250} y={146} on={aOn} current={s.iA} name="Nₐ" body="GND" />
        <Wire d="M146 146H208" color={tone(s.a)} />
        <T x={124} y={146} color={tone(s.a)}>
          A {+s.a}
        </T>
      </Group>
      <Group
        id="B"
        onClick={enable ? () => set({ b: +!p.b }) : undefined}
        title={enable ? "切换 B" : "下层 NMOS"}
      >
        <Mos x={250} y={224} on={s.b} current={s.iB} name="Nᵦ" body="GND" />
        <Wire d="M146 224H208" color={tone(s.b)} />
        <T x={124} y={224} color={tone(s.b)}>
          B {+s.b}
        </T>
      </Group>
      <Mos
        x={250}
        y={302}
        on={s.phi}
        current={s.iB}
        name="Foot"
        body="GND"
        id="Foot"
      />
      <Gnd x={250} y={334} />
      <Dot x={250} y={105} color={xc} />
      <Dot x={250} y={185} color={uc} />
      <Wire d="M250 105H448" color={xc} id="X" />
      <Node x={353} y={105} id="X" label={"X " + vv(s.x)} color={xc} />
      <g transform="translate(353 105) scale(.79)">
        <GroundCap x={0} y={0} id="X" label="Cₓ" color={blue} />
      </g>
      <Wire
        d={"M250 185H" + (s.pu ? 488 : 353)}
        color={uc}
        flow={s.iA - s.iB}
        id="U"
      />
      <Node
        x={353}
        y={185}
        id="U"
        label={s.u === null ? "U · Z" : "U " + vv(s.u)}
        color={uc}
        dx={-15}
        dy={-13}
        anchor="end"
      />
      {p.cu > 0 && <GroundCap x={353} y={185} id="U" label="Cᵤ" color={gold} />}
      <Node
        x={250}
        y={263}
        id="F"
        label={s.f === null ? "F · Z" : "F " + vv(s.f)}
        color={dim}
        dx={-26}
        dy={0}
        anchor="end"
      />
      {s.inv ? (
        <>
          <Inv x={480} y={105} id="IX" color={mint} />
          <Wire d="M512 105H665" color={tone(s.y ?? 0)} />
          <Node
            x={665}
            y={105}
            id="IX"
            label={"Y " + s.y}
            color={tone(s.y ?? 0)}
          />
        </>
      ) : (
        <>
          <Inv x={480} y={105} id="read" label="高阻读出" color={dim} />
          <Wire d="M512 105H665" color={dim} />
          <Node
            x={665}
            y={105}
            id="read"
            label={"Y " + (s.x >= (2 * v) / 3 ? "0" : s.x <= v / 3 ? "1" : "X")}
            color={dim}
          />
        </>
      )}
      {s.pk && (
        <>
          <Supply x={422} y={32} />
          <Mos
            x={422}
            y={64}
            flip
            p
            on={s.active}
            current={s.iK ?? 0}
            name="PK"
            id="PK"
          />
          <Wire
            d="M422 96V105 M464 64H579V105"
            color={s.active ? gold : dim}
            id="PK"
          />
          <Dot x={422} y={105} />
          <Dot x={579} y={105} />
        </>
      )}
      {s.pu && (
        <>
          <Supply x={431} y={215} />
          <Mos
            x={431}
            y={247}
            p
            on={!s.phi}
            name="PU"
            gate="φ"
            current={s.iU}
            id="PU"
          />
          <Wire d="M431 279V288H488V185" id="PU" color={dim} />
        </>
      )}
      {!!s.leak && (
        <Group id="leak">
          <Dot x={397} y={105} color={xc} />
          <g transform="translate(397 105) scale(.77)">
            <R x={0} y={32} />
            <Gnd x={0} y={64} />
          </g>
          <T x={418} y={145} size={13} anchor="start" color={dim}>
            漏电 {fmt(s.leak, "A", 3)}
          </T>
        </Group>
      )}
      {readings.map((q, j) => (
        <T
          key={j}
          x={s.pu ? 593 : 552}
          y={191 + j * 34}
          color={[blue, gold, mint, dim][j % 4]}
          size={14}
        >
          {q}
        </T>
      ))}
    </>
  );
}

function beforeEvaluation(p: Params, t: number[], xs: number[], us?: number[]) {
  const r = prechargeWindow(p);
  const prior = timeline(-r.duration, -1e-18, 90, r.tTrip).map((t) => ({
    t,
    ...r.at(t),
  }));
  const tx = [...prior.map((q) => q.t), ...t];
  const lines = [line("X", [...prior.map((q) => q.x), ...xs], blue)];
  if (us) lines.push(line("U", [...prior.map((q) => q.u), ...us], gold));
  const plot = volts("两相", tx, lines, {
    events: [
      -r.duration,
      -r.duration / 2,
      0,
      t[Math.floor(t.length / 2)],
      p.duration,
    ],
    markers: [mark(0, "求值", gold)],
    bands: [band(-r.duration, 0, blue)],
    cursor: -r.duration / 2,
    caption:
      "蓝带按 1 kΩ 开关预充。t = 0 按独立实验设定注入初值，跳变电荷不计入分享。",
  });
  const index = (ctx: Ctx) =>
    ctx.plot === plot.title ? ctx.index - prior.length : ctx.index;
  const diagram = (ctx: Ctx) => {
    const z = r.at(ctx.x);
    return (
      <Nand
        ctx={ctx}
        tag="预充"
        s={{ ...z, u: us ? z.u : null }}
        readings={[
          "Qₓ " + fmt(p.cl * z.x, "C"),
          "Ipre " + fmt(z.iPre, "A"),
          ...(p.internal ? ["Iᵤ " + fmt(z.iU, "A")] : []),
        ]}
      />
    );
  };
  return { plot, index, diagram, at: r.at };
}

export const peLesson: Lesson = {
  id: "dyn-pe",
  title: "动态 NAND",
  group: "预充和求值",
  question: "切换 A、B，追踪内部节点 U。",
  initial: peDefaults,
  adjust(p, e) {
    const next = { ...p, ...e };
    if (!next.restart && ("a" in e || "b" in e || e.restart === 0)) {
      const last = pe(p).last;
      next.x0 = last.x;
      next.u0 = last.u;
    }
    if (next.pulse && next.arrival >= next.fall) next.fall = next.arrival + ps;
    if ("vdd" in e) {
      next.x0 = (next.x0 * e.vdd) / p.vdd;
      next.u0 = (next.u0 * e.vdd) / p.vdd;
    }
    return next;
  },
  solve(p) {
    const r = pe(p),
      v = p.vdd,
      stop = p.evaluate + p.pre,
      after = p.evaluate,
      events = r.marks;
    const t = timeline(
      -r.pre,
      stop,
      430,
      ...events,
      r.t50 ?? NaN,
      r.t90 === null ? NaN : r.t90 - r.pre,
    );
    const readings = t.map((i) => r.at(i)),
      phase = [band(-r.pre, 0, blue), band(after, stop, blue)];
    const marks = [
      mark(0, "求值", mint),
      mark(after, "预充", blue, "evaluate"),
      mark(p.arrival, "到达", gold, "arrival"),
      ...(p.pulse ? [mark(p.fall, "撤销", red, "fall")] : []),
    ];
    const at = (x: number) => r.at(x);
    const cursor = p.arrival + Math.min(70 * ps, p.evaluate / 3);
    const ideal = !(r.last.ga && r.last.gb),
      real = level(r.last.x, v);
    const ok = real === String(+ideal);
    return {
      model: p.cu ? "两节点 RC · 分段解析" : "单节点 RC · 分段解析",
      height: 370,
      metrics: [
        ["预充到 90%", r.t90, "s", "Ppre"],
        ["过半幅", r.t50, "s", "A"],
        ["求值起点", r.start.x, "V", "X", r.enough ? "ok" : "warn"],
        ["求值末 X", r.last.x, "V", "X", ok ? "ok" : "bad"],
        ["无 Cᵤ 上升 τ", r.tauPre, "s", "Ppre"],
        ["无 Cᵤ 下降 τ", r.tauDown, "s", "Foot"],
        ["理想全幅 t₅₀", r.ideal50, "s", "A"],
        ["理想全幅 t₉₀", r.ideal90, "s", "Ppre"],
      ],
      actions: [
        action("11 放电", { a: 1, b: 1, pulse: 0, arrival: 0 }),
        action("10 保持", { a: 1, b: 0, pulse: 0, arrival: 0 }),
        action("00→11→00", {
          a: 1,
          b: 1,
          pulse: 1,
          arrival: 40 * ps,
          fall: 270 * ps,
          evaluate: 450 * ps,
        }),
        action(p.cu ? "去掉 Cᵤ" : "加入 Cᵤ", { cu: p.cu ? 0 : 5 * fF }, !!p.cu),
      ],
      links: [
        send(
          "测电荷分享",
          "dyn-sharing",
          {
            vdd: v,
            cl: p.cl,
            cu: p.cu || 5 * fF,
            ra: p.ra,
            x0: r.start.x,
            u0: p.cu ? r.start.u : p.u0,
            vm: v / 2,
          },
          "带入本次求值前的 X/U 与开关参数。",
        ),
        send("测试弱保持器", "dyn-keeper", {
          vdd: v,
          cl: p.cl,
          rpd: p.ra + p.rb + p.rf,
          vm: v / 2,
        }),
        send("两级级联", "dyn-cascade", { vdd: v, cl: p.cl, vm: v / 2 }),
      ],
      controls: [
        choice("a", "上管 A", ["0", "1"], { focus: "A" }),
        choice("b", "下管 B", ["0", "1"], { focus: "B" }),
        toggle("restart", "换向量时先预充", { focus: "Ppre" }),
        slider("cu", "内部 Cᵤ", 0, 20 * fF, "F", fF, { focus: "U" }),
        sec("pre", "预充时间", 10 * ps, 500 * ps, {
          group: "相位",
          focus: "Ppre",
        }),
        sec("evaluate", "求值时间", 40 * ps, 1 * ns, { focus: "phi" }),
        sec("arrival", "输入到达", 0, 800 * ps),
        toggle("pulse", "求值期撤销输入"),
        ...(p.pulse ? [sec("fall", "撤销时刻", p.arrival + ps, 1.2 * ns)] : []),
        volt("x0", "X 初值", 0, v, { group: "历史", focus: "X" }),
        volt("u0", "U 初值", 0, v, { focus: "U", disabled: !p.cu }),
        choice("preA", "预充期 A", ["0", "1"], { focus: "A", advanced: true }),
        choice("preB", "预充期 B", ["0", "1"], { focus: "B", advanced: true }),
        capacitance("cl", "节点 Cₓ", "X", { advanced: true }),
        ohms("rpre", "预充 R", "Ppre", { advanced: true }),
        ohms("ra", "上管 Rₐ", "A", { advanced: true }),
        ohms("rb", "下管 Rᵦ", "B", { advanced: true }),
        ohms("rf", "底管 Rf", "Foot", { advanced: true }),
        vddKnob(),
      ],
      warning: r.failed
        ? "末态请求高电平，已丢失的电荷只能等下一次预充。"
        : !r.enough
          ? "起点低于 0.9 VDD，请延长预充或检查上一拍。"
          : !ok
            ? "求值结束未达到目标逻辑电平。"
            : undefined,
      formula: p.cu
        ? "Cₓ dX/dt = Ipre − Iₐ      Cᵤ dU/dt = Iₐ − Iᵦ"
        : "τ↑ = Rpre Cₓ     τ↓ = ( Rₐ + Rᵦ + Rf ) Cₓ",
      terms: {
        Ipre: "Ppre",
        Iₐ: "A",
        Iᵦ: "B",
        Cₓ: "X",
        Cᵤ: "U",
        Rpre: "Ppre",
        Rₐ: "A",
        Rᵦ: "B",
        Rf: "Foot",
      },
      steps: [
        "φ 低时 Ppre 导通，Foot 断开。φ 高时相反。只有 A、B 都高，才有完整下拉通路。",
        "忽略 U 电容时，满幅充到九成需 " +
          tt(r.ideal90) +
          "。全导通从 VDD 降到一半需 " +
          tt(r.ideal50) +
          "。",
        "加入 Cᵤ 就分段求两节点 KCL。F 不带电容，连接地时由 RB、Rf 分压。孤立且无电容时报告高阻。",
        "关闭自动预充会把上次求值末的 X、U 带到下一向量。横轴原点是本次求值开始，末尾蓝带是下次预充。",
      ],
      insight: "一次错误放电会贯穿剩余求值期。输入切回 00 也不会自行补回电荷。",
      plots: [
        volts(
          "内部电压",
          t,
          [
            line(
              "X",
              readings.map((q) => q.x),
              blue,
            ),
            line(
              "U",
              readings.map((q) => (q.floating ? NaN : q.u)),
              gold,
            ),
            line(
              "F",
              readings.map((q) => q.f ?? NaN),
              mint,
            ),
          ],
          {
            cursor,
            markers: marks,
            bands: phase,
            events,
            caption:
              "蓝带为预充。无电容且浮置的节点留空。点原理图上的 A、B 可切换。",
          },
        ),
        logic(
          "输入历史",
          events,
          [
            ["φ", (t) => at(t).evalOn, gold, "phi"],
            ["A", (t) => at(t).ga, blue],
            ["B", (t) => at(t).gb, mint],
            ["X", (t) => at(t).x > v / 2, violet],
          ],
          { cursor, markers: marks, bands: phase },
        ),
        volts(
          "支路电流",
          t,
          [
            line(
              "预充",
              readings.map((q) => q.iPre),
              blue,
              "Ppre",
            ),
            line(
              "Iₐ",
              readings.map((q) => q.iA),
              gold,
              "A",
            ),
            line(
              "Iᵦ",
              readings.map((q) => q.iB),
              mint,
              "B",
            ),
          ],
          { unit: "A", events, cursor, bands: phase },
        ),
      ],
      diagram: (ctx) => {
        const z = at(ctx.x);
        return (
          <Nand
            ctx={ctx}
            tag={z.evalOn ? "求值" : "预充"}
            s={{
              ...z,
              u: z.floating ? null : z.u,
              phi: z.evalOn,
              a: !!z.ga,
              b: !!z.gb,
            }}
            readings={[
              "Qₓ " + fmt(p.cl * z.x, "C"),
              "Qᵤ " + (p.cu ? fmt(p.cu * z.u, "C") : "无电容"),
              "I脚 " + fmt(z.iB, "A"),
              "末态 NAND " + +ideal + " · 实测 " + real,
            ]}
          />
        );
      },
      probe: ({ x }) => {
        const z = at(x);
        return [
          ["X", vLabel(z.x, v), "", "X"],
          ["U", z.floating ? "Z" : z.u, "V", "U"],
          ["F", z.f ?? "Z", "V", "F"],
          ["Iₐ", z.iA, "A", "A"],
          ["Iᵦ", z.iB, "A", "B"],
        ];
      },
    };
  },
};

export const sharingLesson: Lesson = {
  id: "dyn-sharing",
  title: "电荷分享",
  group: "预充和求值",
  question: "A 开、B 关，X 为什么还会下降？",
  initial: sharingDefaults,
  adjust(p, e) {
    const q = { ...p, ...e };
    const limit = q.internal ? q.vdd : q.u0;
    q.disturbU = Math.min(q.disturbU, limit);
    q.disturbX = Math.min(q.disturbX, q.x0);
    return q;
  },
  solve(p) {
    const r = sharing(p),
      v = p.vdd,
      t = r.times;
    const vals = t.map((_, j) => r.at(j));
    const phases = beforeEvaluation(
      p,
      t,
      vals.map((q) => q.x),
      vals.map((q) => q.u),
    );
    const base =
      p.keeper || p.internal ? sharing({ ...p, keeper: 0, internal: 0 }) : r;
    const pk =
      p.keeper && !p.internal ? r : sharing({ ...p, keeper: 1, internal: 0 });
    const pu =
      p.internal && !p.keeper ? r : sharing({ ...p, keeper: 0, internal: 1 });
    const limits = !!p.mos && Math.abs(r.xFinal - r.uFinal) > 1e-5;
    const lost = r.min < p.vm;
    const isolated = !p.keeper && !p.leak;
    const opts = {
      cursor: r.tau,
      events: events(
        0,
        r.tau,
        2 * r.tau,
        r.trip ?? NaN,
        5 * r.tau,
        10 * r.tau,
        p.duration,
      ).filter((t) => t <= p.duration),
      markers: [{ y: p.vm, label: "翻转", color: red }],
    };
    const cmp = [
      line(
        "原始 X",
        base.times.map((_, j) => base.at(j).x),
        blue,
        "X",
      ),
      line(
        "保持 X",
        pk.times.map((_, j) => pk.at(j).x),
        mint,
        "PK",
      ),
      line(
        "预充 U 后的 X",
        pu.times.map((_, j) => pu.at(j).x),
        gold,
        "PU",
      ),
    ];
    if (p.keeper && p.internal)
      cmp.push(
        line(
          "组合 X",
          vals.map((q) => q.x),
          violet,
          "X",
        ),
      );
    const main = volts(
      "X 与 U",
      t,
      [
        line(
          "X",
          vals.map((q) => q.x),
          blue,
        ),
        line(
          "U",
          vals.map((q) => q.u),
          gold,
        ),
      ],
      {
        ...opts,
        caption:
          "起点取求值刚开始。A 导通，B 断开，Foot 导通。X 与 U 之间可以双向传电荷。",
      },
    );
    return {
      model: p.mos ? "NMOS · 分区电流积分" : "双向开关 · 双节点 RC",
      height: 370,
      metrics: [
        ["窗末 X", r.last.x, "V", "X", lost ? "warn" : "ok"],
        ["窗末 U", r.last.u, "V", "U"],
        ["初始总电荷", r.q0, "C", "X"],
        ["最大跌落", r.x0 - r.min, "V", "A", lost ? "bad" : "ok"],
        ["等压参考", r.eq, "V", "U"],
        [
          p.mos ? "孤立 X 上限" : "均压 τ",
          p.mos ? r.xFinal : r.tau,
          p.mos ? "V" : "s",
          "A",
        ],
        ["保持器补充", r.last.qk, "C", "PK"],
        ["漏掉的电荷", r.last.ql, "C", "leak"],
        ["电荷残差", r.last.error, "C", "X"],
      ],
      actions: [
        action("0.8 V 均压", sharingDefaults),
        action("1.2 V 均压", { ...sharingDefaults, x0: 1.2 }),
        action("单 NMOS", {
          ...sharingDefaults,
          x0: 1.2,
          mos: 1,
          duration: 4 * ns,
        }),
        action("U 预充", { ...sharingDefaults, x0: 1.2, internal: 1 }),
      ],
      controls: [
        volt("x0", "初值 X", 0.1, v, { focus: "X" }),
        volt("u0", "初值 U", 0, v, { focus: "U", disabled: !!p.internal }),
        choice("mos", "A 开关", ["等效 R", "NMOS"], { focus: "A" }),
        ...(p.mos
          ? [
              volt("vt", "阈值 VT", 0.1, 0.75, { focus: "A" }),
              slider("bn", "βn", 20e-6, 800e-6, "A/V²", 5e-6, { focus: "A" }),
            ]
          : [ohms("ra", "导通 Rₐ", "A")]),
        capacitance("cl", "Cₓ", "X", { max: 60 * fF, min: 5 * fF }),
        capacitance("cu", "Cᵤ", "U", { max: 40 * fF }),
        toggle("keeper", "弱 PMOS 保持器", { focus: "PK", group: "补丁" }),
        ...(p.keeper ? [rkKnob()] : []),
        toggle("internal", "额外预充 U", { focus: "PU" }),
        sec("duration", "观察时长", 50 * ps, 5 * ns, {}, 10 * ps),
        volt("disturbX", "X 下跳", 0, p.x0, {
          advanced: true,
          focus: "X",
          group: "初始扰动",
        }),
        volt("disturbU", "U 下跳", 0, p.internal ? v : p.u0, {
          advanced: true,
          focus: "U",
        }),
        slider("leak", "满幅漏电", 0, 5e-6, "A", 10e-9, { advanced: true }),
        volt("vm", "反相阈值", 0.1, v - 0.01, { advanced: true, focus: "IX" }),
      ],
      links: [
        send(
          "验证保持器",
          "dyn-keeper",
          {
            vdd: v,
            vm: p.vm,
            cl: p.cl,
            rpd: p.ra + p.rb + p.rf,
            rk: p.rk,
            keeper: 1,
          },
          "沿用节点电容和保持器。求值支路改用三个串联等效电阻，内部电容单独关闭。",
        ),
      ],
      warning: lost
        ? "X 低于后级翻转点，反馈保持器会关闭，无法保证自动恢复。"
        : limits
          ? "导通的 A 会先失去过驱动。无外部补充时，两侧无法充分均压。"
          : undefined,
      formula: isolated
        ? "Q总 = Cₓ X + Cᵤ U    Vf = Q总 / ( Cₓ + Cᵤ )"
        : "Cₓ dX/dt = Iₖ − Iₐ − I漏    Cᵤ dU/dt = Iₐ",
      terms: {
        Q总: "X",
        Cₓ: "X",
        Cᵤ: "U",
        Vf: "A",
        Iₖ: "PK",
        Iₐ: "A",
        I漏: "leak",
      },
      steps: [
        "预充结束后，X = " +
          vv(r.x0) +
          "，U = " +
          vv(r.u0) +
          "。B 关断，地没有完整的下拉通路。",
        "先假定电荷完全孤立并充分均压。总电荷 " +
          fmt(r.q0, "C") +
          "，均压值 " +
          vv(r.eq) +
          "。",
        p.mos
          ? "A 的有效源是两端较低者。孤立时的强反型终点为 X = " +
            vv(r.xFinal) +
            "、U = " +
            vv(r.uFinal) +
            "。"
          : "固定 R 时，均压时间常数 Rₐ Cₓ Cᵤ / (Cₓ + Cᵤ) = " +
            tt(r.tau) +
            "。两节点电压差按此常数衰减。",
        "keeper 仅在 X 高于后级阈值时导通。I漏 = I满幅 X/VDD，电荷账按总电荷再减补充、加泄漏检查。",
        "PU 在前一预充相把 U 提升到 VDD。本实验从 φ 上升沿开始，先施加电压扰动，再断开 PU。",
      ],
      insight:
        "预充 U 能减少初值差引起的跌落，代价是增加一只管和时钟负载。保持器也会拖慢真正的放电。",
      plots: [
        volts("补丁对照", t, cmp, {
          ...opts,
          caption: "三条线共用当前初值与扰动。电路和读数取右侧开关选中的组合。",
        }),
        main,
        volts(
          "电荷账",
          t,
          [
            line(
              "总电荷",
              vals.map((q) => q.total),
              blue,
              "X",
            ),
            line(
              "补充",
              vals.map((q) => q.qk),
              mint,
              "PK",
            ),
            line(
              "泄漏",
              vals.map((q) => q.ql),
              gold,
              "leak",
            ),
          ],
          { unit: "C", events: opts.events, cursor: r.tau },
        ),
        phases.plot,
      ],
      diagram: (ctx) => {
        if (ctx.x < 0) return phases.diagram(ctx);
        const z = vals[phases.index(ctx)];
        return (
          <Nand
            ctx={ctx}
            tag="分享"
            s={{
              x: z.x,
              u: z.u,
              f: 0,
              phi: true,
              a: true,
              b: false,
              onA: p.mos ? z.m.u > 0 : true,
              iPre: 0,
              iA: z.iA,
              iB: 0,
              iK: z.iK,
              leak: z.iLeak,
              inv: true,
              y: +(z.x <= p.vm),
              pu: !!p.internal,
              pk: !!p.keeper,
              active: z.enabled,
            }}
            readings={[
              "Qₓ " + fmt(p.cl * z.x, "C"),
              "Qᵤ " + fmt(p.cu * z.u, "C"),
              "Iₐ " + fmt(z.iA, "A"),
              p.mos ? (z.m.u > 0 ? "强反型" : "截止") : "双向导通",
            ]}
          />
        );
      },
      probe: (ctx) => {
        const z = ctx.x < 0 ? phases.at(ctx.x) : vals[phases.index(ctx)];
        return [
          ["X", z.x, "V", "X"],
          ["U", z.u, "V", "U"],
          ["Iₐ", z.iA, "A", "A"],
          ["Q总", z.x * p.cl + z.u * p.cu, "C", "X"],
          ["Iₖ", z.iK, "A", "PK"],
        ];
      },
    };
  },
};

export const keeperLesson: Lesson = {
  id: "dyn-keeper",
  title: "保持器争用",
  group: "预充和求值",
  question: "缩小 Rₖ，X 还能拉低吗？",
  initial: keeperDefaults,
  solve(p) {
    const r = keeper(p),
      v = p.vdd,
      base = keeper({ ...p, keeper: 0 });
    const t = timeline(0, p.duration, 320, r.tOff, r.base);
    const vals = t.map(r.at),
      events = [r.tOff, r.base, p.duration].filter((a) => a <= p.duration);
    const phases = beforeEvaluation(
      p,
      t,
      vals.map((q) => q.x),
    );
    const locked = !!p.discharge && !Number.isFinite(r.tOff);
    const last = r.at(p.duration),
      weak = !p.discharge;
    const opts = {
      events,
      cursor: Math.min(62 * ps, p.duration),
      markers: [
        { y: p.vm, label: "翻转", color: red },
        mark(r.tOff, "关闭 PK", gold),
      ],
    };
    return {
      model: "固定 R 争用 · 阈值反馈",
      height: 370,
      metrics: [
        [
          "跨越阈值",
          Number.isFinite(r.tOff) ? r.tOff : "无交越",
          "s",
          "IX",
          r.succeeded ? "ok" : "bad",
        ],
        ["争用平衡点", r.eq, "V", "PK"],
        ["争用 τ", r.tau, "s", "X"],
        ["无保持器", Number.isFinite(r.base) ? r.base : "无交越", "s", "Foot"],
        ["窗末 X", last.x, "V", "X"],
        ["VDD 补充能量", last.energy, "J", "PK"],
      ],
      actions: [
        action("关闭 PK", { keeper: 0 }),
        action("60 kΩ", { keeper: 1, rk: 60e3 }),
        action("等强", { keeper: 1, rk: p.rpd }),
        action("3 kΩ", { keeper: 1, rk: 3e3 }),
      ],
      controls: [
        toggle("keeper", "启用保持器", { focus: "PK" }),
        rkKnob({ disabled: !p.keeper }),
        choice("discharge", "输入 AB", ["10 保持", "11 放电"], { focus: "B" }),
        ohms("rpd", "串联 RPD", "Foot", { disabled: weak }),
        capacitance("cl", "节点 Cₓ", "X"),
        volt("vm", "后级翻转点", 0.1, v - 0.05, { focus: "IX" }),
        slider("leak", "满幅漏电", 0, 50e-6, "A", 0.1e-6),
        sec("duration", "求值窗口", 40 * ps, 5 * ns, {}, 10 * ps),
      ],
      links: [
        send("保持器与分享", "dyn-sharing", {
          cl: p.cl,
          vm: p.vm,
          vdd: v,
          x0: v,
          u0: 0,
          rk: p.rk,
          keeper: p.keeper,
          leak: p.leak,
          duration: 2 * ns,
        }),
        send("加到两级门", "domino", {
          cl: p.cl,
          vdd: v,
          rk: p.rk,
          keeper: p.keeper,
        }),
      ],
      warning: locked
        ? r.asymptotic
          ? "平衡点恰在阈值，只有渐近接近，不能在有限时间翻转。"
          : "保持器过强，平衡点高于阈值，后级反相器无法关断 PK。"
        : !r.succeeded
          ? weak
            ? "保持期间失去高电平。"
            : "求值期结束前没有达到阈值。"
          : undefined,
      formula: "Cₓ dX/dt = ( VDD − X ) / Rₖ − X / RPD − I漏",
      terms: { Cₓ: "X", X: "X", Rₖ: "PK", RPD: "Foot", I漏: "leak" },
      steps: [
        "初值取 VDD。X 高时，后级反相器令 Y 低，弱 PMOS 给 X 补电。",
        "求值堆栈三只开关各取 RPD/3，忽略内部电容。10 时断开至地支路。漏电用对地电导 I满幅 / VDD 表示。",
        "保持器开启时解两端分压，指数趋向 " +
          vv(r.eq) +
          "，时间常数 " +
          tt(r.tau) +
          "。",
        Number.isFinite(r.tOff)
          ? "电压在 " +
            tt(r.tOff) +
            " 达到翻转点。之后移去保持器，只保留下拉与漏电。"
          : "平衡值没有低于翻转点，不能按越过阈值后继续放电计算。",
        "只积分 PK 从电源吸取的电荷计算补充能量，未计预充与后级自身的能量。",
      ],
      insight: "保持器越强，越能抵抗漏电。它在放电起点也更难被下拉网络克服。",
      plots: [
        volts(
          "争用",
          t,
          [
            line(
              "X",
              vals.map((z) => z.x),
              blue,
            ),
            {
              ...line(
                "无保持器",
                t.map((t) => base.at(t).x),
                dim,
                "Foot",
              ),
              dash: true,
            },
          ],
          opts,
        ),
        volts(
          "支路电流",
          t,
          [
            line(
              "上拉",
              vals.map((z) => z.iK),
              gold,
              "PK",
            ),
            line(
              "下拉",
              vals.map((z) => z.iDown),
              blue,
              "Foot",
            ),
            line(
              "泄漏",
              vals.map((z) => z.iLeak),
              mint,
              "leak",
            ),
          ],
          { unit: "A", events, cursor: opts.cursor },
        ),
        phases.plot,
      ],
      diagram: (ctx) => {
        if (ctx.x < 0) return phases.diagram(ctx);
        const z = vals[phases.index(ctx)];
        return (
          <Nand
            ctx={ctx}
            tag={weak ? "保持" : "求值"}
            s={{
              x: z.x,
              u: weak ? z.x : (z.x * 2) / 3,
              f: weak ? 0 : z.x / 3,
              phi: true,
              a: true,
              b: !weak,
              iPre: 0,
              iA: z.iDown,
              iB: z.iDown,
              iK: z.iK,
              leak: z.iLeak,
              inv: true,
              y: +(z.x <= p.vm),
              pk: !!p.keeper,
              active: z.on,
            }}
            readings={[
              "保持器 " + (z.on ? "导通" : "关闭"),
              "上拉 " + fmt(z.iK, "A"),
              "下拉 " + fmt(z.iDown, "A"),
              "补充 " + fmt(z.qk, "C"),
            ]}
          />
        );
      },
      probe: (ctx) => {
        const z = ctx.x < 0 ? phases.at(ctx.x) : vals[phases.index(ctx)];
        return [
          ["X", z.x, "V", "X"],
          ["Qₓ", z.x * p.cl, "C", "X"],
          ["PK", z.iK, "A", "PK"],
          ["下拉", "iDown" in z ? z.iDown : 0, "A", "Foot"],
          ["Y", +(z.x <= p.vm), "", "IX"],
        ];
      },
    };
  },
};
