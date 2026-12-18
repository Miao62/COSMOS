import {
  type Lesson,
  action,
  choice,
  slider,
  toggle,
  fmt,
  blue,
  gold,
  mint,
  dim,
} from "../../studio/types";
import { Dot, T, Wire, Group, Mos, Inv, Supply, Gnd } from "../../studio/svg";
import { compareGate, compareDefaults } from "../../digital/sequential/compare";
import {
  ps,
  ns,
  fF,
  timeline,
  events,
  reached,
} from "../../digital/sequential/time";
import {
  Head,
  Node,
  GroundCap,
  vv,
  vColor,
  line,
  volts,
  mark,
  band,
  sec,
  send,
  vddKnob,
  capacitance,
  rkKnob,
  MiniTable,
  ohms,
} from "./shared";

export const compareLesson: Lesson = {
  id: "dyn-compare",
  title: "同负载对比",
  group: "单调级联",
  question: "输入一直为真，哪只门仍每拍耗电？",
  initial: compareDefaults,
  solve(p) {
    const and = compareGate(p, "static"),
      nand = compareGate(p, "nand"),
      pe = compareGate(p, "pe"),
      dom = compareGate(p, "domino");
    const bare = p.mode === 1,
      selected = [and, pe, dom][p.mode],
      v = p.vdd,
      period = selected.period;
    const stat = bare ? nand : and,
      dyn = bare ? pe : dom,
      inv = !bare;
    const x = timeline(
      0,
      period * 2,
      540,
      ...events(
        ...[...stat.edges, ...dyn.edges].flatMap((t) => [t, t + period]),
      ),
    );
    const at = (gate: typeof and, t: number) =>
      gate.at(t >= period ? t - period : t);
    const data = x.map((t) => at(selected, t)),
      a = x.map((t) => at(stat, t)),
      d = x.map((t) => at(dyn, t));
    const bands = [band(0, p.pre, blue), band(period, period + p.pre, blue)];
    const opts = {
      cursor: p.pre + Math.min(0.12 * period, p.evaluate * 0.8),
      events: events(0, p.pre, period, period + p.pre, period * 2),
      bands,
      markers: [mark(p.pre, "求值", gold, "pre"), mark(period, "第二拍", blue)],
    };
    const delay = (gate: typeof and) => (gate.inv ? gate.tY : gate.tX);
    const delta = dyn.total - stat.total;
    const description = selected.dynamic
      ? bare
        ? "裸动态 NAND"
        : "Domino AND"
      : "静态 NAND + INV";
    const staticLabel = bare ? "静态 NAND" : "静态 AND",
      dynamicLabel = bare ? "动态 NAND" : "Domino AND";
    const ok = stat.success && dyn.success && stat.converged && dyn.converged;
    return {
      model: "同极性比较 · 分段 RC",
      height: 365,
      metrics: [
        ["静态门每拍", stat.total, "J", "rs"],
        ["动态门每拍", dyn.total, "J", "rpd"],
        ["动态门时延", delay(dyn), "s", "rpd", dyn.success ? "ok" : "bad"],
        ["静态门时延", p.fixed ? "已稳定" : delay(stat), "s", "rs"],
        ["预充至九成", dyn.tPre, "s", "Ppre"],
        ["动态时钟能量", dyn.clock, "J", "clock"],
        ["动态门供电", dyn.switching, "J", "X"],
        ["每拍静态耗能", dyn.quiet, "J", "leak"],
        ["能量差", delta, "J"],
        ["当前器件数", selected.transistors + " T"],
      ],
      actions: [
        action("固定为真", { fixed: 1 }, !!p.fixed),
        action("每拍翻转", { fixed: 0 }, !p.fixed),
        action(
          "带保持器",
          { mode: 2, keeper: 1, rk: 60e3 },
          !!p.keeper && p.mode === 2,
        ),
      ],
      controls: [
        choice("mode", "电路", ["静态", "裸 NAND", "Domino"]),
        capacitance("cl", "外部 CL", "load"),
        vddKnob({ advanced: false }),
        sec("pre", "预充时间", 25 * ps, 1 * ns, {
          focus: "Ppre",
          group: "周期",
        }),
        sec("evaluate", "求值窗口", 25 * ps, 1 * ns, { focus: "rpd" }),
        slider("cclk", "时钟电容", 0, 25 * fF, "F", fF, { focus: "clock" }),
        ...(inv
          ? [
              capacitance("cx", "内部 Cₓ", "X"),
              toggle("keeper", "Domino 保持器", { focus: "PK" }),
              ...(p.keeper ? [rkKnob()] : []),
            ]
          : []),
        slider("leak", "每门静态电流", 0, 200e-9, "A", 1e-9, {
          advanced: true,
          group: "能量模型",
        }),
        ohms("rpd", "含 Foot 的 RPD", "rpd", { advanced: true }),
        ohms("rs", "静态门等效 R", "rs", { advanced: true }),
        ohms("rpre", "预充 R", "Ppre", { advanced: true }),
        ...(inv ? [ohms("ri", "反相器 R", "load", { advanced: true })] : []),
      ],
      links: [
        send("查看 PE 内部节点", "dyn-pe", {
          vdd: v,
          cl: dyn.cx,
          ra: p.rpd / 3,
          rb: p.rpd / 3,
          rf: p.rpd / 3,
          rpre: p.rpre,
          a: 1,
          b: 1,
          cu: 0,
        }),
      ],
      warning: ok
        ? undefined
        : !dyn.converged || !stat.converged
          ? "周期解未收敛。本组参数不能用于可靠比较。"
          : "本次预充、求值或输出未达标，能量读数不代表可用方案。",
      formula: "E每拍 = VDD ∫ I供电 dt + Cclk VDD² + I静 VDD T",
      terms: { I供电: "X", Cclk: "clock", I静: "leak", VDD: "vdd", T: "pre" },
      steps: [
        bare
          ? "裸动态 NAND 的 X 和静态 NAND 同极性，外接相同 CL。要比较 AND，切换到带反相器的 Domino。"
          : "两侧都用 NAND 加反相器得到 AND。X 各接相同内部电容，反相器输出各接同一个外部 CL。",
        "B 恒高。固定输入时 A 始终为高，翻转输入时 A 在预充期低、求值期高。先迭代到周期稳态，再重放两拍。",
        "两侧按等效 R 分段积分。动态 RPD 包括底管，弱保持器按 X 的半幅判据切换。后级先过半幅门限，再经输出 R 驱动 CL。",
        "供电能量包含输出充电和保持器争用，时钟按每拍充一次计。两门静态电流单列，未计输入驱动、短路和内部栈节点电容。",
        "延迟从求值开始到最终输出跨过半幅。固定输入的静态门没有新边沿，不定义本拍传播延迟。",
      ],
      insight:
        "动态节点每拍都要重新预充。输入不变时，静态门可保持结果，理想情况下没有新的开关损耗。",
      details: () => (
        <MiniTable
          labels={["同极性", "管数", "供电", "时钟", "静态", "总计 / 拍"]}
          rows={[
            [staticLabel, stat],
            [dynamicLabel, dyn],
          ].map((pair) => {
            const q = pair[1] as typeof and;
            return [
              String(pair[0]),
              q.transistors,
              fmt(q.switching, "J"),
              fmt(q.clock, "J"),
              fmt(q.quiet, "J"),
              fmt(q.total, "J"),
            ];
          })}
        />
      ),
      plots: [
        volts(
          "同极性输出",
          x,
          [
            line(
              staticLabel,
              a.map((z) => z.output),
              blue,
              "rs",
            ),
            line(
              dynamicLabel,
              d.map((z) => z.output),
              gold,
              "rpd",
            ),
          ],
          {
            ...opts,
            caption: bare
              ? "两条曲线都读 NAND 输出 X。"
              : "两条曲线都读 AND 输出 Y。蓝带为动态预充。",
          },
        ),
        volts(
          "当前电路",
          x,
          [
            line(
              "X",
              data.map((z) => z.x),
              blue,
            ),
            ...(inv
              ? [
                  line(
                    "Y",
                    data.map((z) => z.y),
                    mint,
                    "load",
                  ),
                ]
              : []),
          ],
          opts,
        ),
        volts(
          "X 支路",
          x,
          [
            line(
              "上拉",
              data.map((z) => z.up),
              gold,
              "Ppre",
            ),
            line(
              "下拉",
              data.map((z) => z.down),
              mint,
              "rpd",
            ),
          ],
          { ...opts, unit: "A" },
        ),
      ],
      diagram: (ctx) => {
        const t = ctx.x >= period ? ctx.x - period : ctx.x;
        const z = selected.at(t),
          phi = reached(t, p.pre),
          input = !!p.fixed || phi,
          pk = !!(p.keeper && p.mode === 2);
        const on = !!(pk && z.x > v / 2);
        const ik = on ? (v - z.x) / p.rk : 0;
        return (
          <>
            <Head x={440} y={31} color={mint}>
              {description} · {selected.transistors} T
            </Head>
            {selected.dynamic ? (
              <Group id="Ppre">
                <Supply x={182} y={34} />
                <Mos
                  x={182}
                  y={66}
                  p
                  gate="φ"
                  name="Pre"
                  on={!phi}
                  current={z.up - ik}
                />
                <Wire d="M182 98V114" />
              </Group>
            ) : (
              <Group id="rs">
                <Supply x={182} y={34} />
                <Dot x={182} y={34} />
                <Wire d="M126 40V34H238V40 M126 104V105H238V104 M182 105V114" />
                <Mos x={126} y={72} p gate="A" on={!input} current={z.up} />
                <Mos x={238} y={72} p flip gate="B" on={false} />
              </Group>
            )}
            <Dot x={182} y={105} />
            <Mos
              x={182}
              y={146}
              gate={"A " + +input}
              on={input}
              current={z.down}
              id={selected.dynamic ? "rpd" : "rs"}
            />
            <Wire d="M182 178V186 M182 250V262" />
            <Mos
              x={182}
              y={218}
              gate="B 1"
              on
              current={z.down}
              id={selected.dynamic ? "rpd" : "rs"}
            />
            {selected.dynamic ? (
              <>
                <Mos
                  x={182}
                  y={294}
                  gate="φ"
                  on={phi}
                  current={z.down}
                  id="clock"
                  name="Foot"
                />
                <Gnd x={182} y={326} />
              </>
            ) : (
              <Gnd x={182} y={262} />
            )}
            <Wire d={"M182 105H" + (inv ? 407 : 610)} color={vColor(z.x, v)} />
            <Node
              x={310}
              y={105}
              id="X"
              label={"X " + vv(z.x)}
              color={vColor(z.x, v)}
            />
            {inv && (
              <>
                <GroundCap x={310} y={105} id="X" label="Cₓ" />
                <Inv x={439} y={105} id="load" color={blue} />
                <Wire d="M471 105H610" color={vColor(z.y, v)} />
                <Node
                  x={610}
                  y={105}
                  id="load"
                  label={"Y " + vv(z.y)}
                  color={vColor(z.y, v)}
                />
              </>
            )}
            <GroundCap x={610} y={105} id="load" label="CL" color={blue} />
            {pk && (
              <>
                <g transform="translate(380 71) scale(.8)">
                  <Mos
                    x={0}
                    y={0}
                    flip
                    p
                    name="PK"
                    on={on}
                    current={ik}
                    id="PK"
                  />
                </g>
                <Supply x={380} y={45} label="" />
                <Wire d="M380 97V105 M414 71H536V105" color={on ? gold : dim} />
                <Dot x={380} y={105} />
                <Dot x={536} y={105} />
              </>
            )}
            <T x={444} y={198} color={dim}>
              {selected.dynamic
                ? phi
                  ? "求值"
                  : "预充"
                : p.fixed
                  ? "稳态保持"
                  : "静态恢复"}
              　·　{inv ? "AND" : "NAND"}
            </T>
            {[stat, dyn].map((g, i) => {
              const w =
                (300 * g.total) / Math.max(stat.total, dyn.total, 1e-25);
              const color = i ? gold : blue;
              return (
                <Group key={i} id={i ? "rpd" : "rs"}>
                  <T
                    x={287}
                    y={239 + i * 57}
                    anchor="start"
                    size={13}
                    color={color}
                  >
                    {i ? dynamicLabel : staticLabel} · {g.transistors} T
                  </T>
                  <T
                    x={645}
                    y={239 + i * 57}
                    anchor="end"
                    size={13}
                    color={color}
                  >
                    {fmt(g.total, "J")} / 拍
                  </T>
                  <path
                    d={"M287 " + (257 + i * 57) + "h300"}
                    stroke="#1a2939"
                    strokeWidth={6}
                  />
                  <path
                    d={"M287 " + (257 + i * 57) + "h" + w}
                    stroke={color}
                    strokeWidth={6}
                  />
                </Group>
              );
            })}
          </>
        );
      },
      probe: ({ x: t }) => {
        const z = at(selected, t);
        return [
          ["X", z.x, "V", "X"],
          ["Qₓ", z.x * selected.cx, "C", "X"],
          [bare ? "NAND" : "AND", z.output, "V", "load"],
          ["Q负载", z.output * p.cl, "C", "load"],
        ];
      },
    };
  },
};
