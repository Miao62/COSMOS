import {
  type Lesson,
  action,
  toggle,
  slider,
  blue,
  mint,
  violet,
  gold,
  red,
  dim,
  fmt,
} from "../../studio/types";
import { T, Wire, Inv, Group, Source, Gnd, Dot } from "../../studio/svg";
import {
  registerDefaults,
  dynamicRegister,
} from "../../digital/sequential/register";
import { ps, ms, pA, timeline } from "../../digital/sequential/time";
import {
  Head,
  TG,
  GroundCap,
  Node,
  vLabel,
  vColor,
  vv,
  tt,
  send,
  line,
  volts,
  logic,
  mark,
  band,
  sec,
  ohms,
  capacitance,
} from "./shared";

export const registerLesson: Lesson = {
  id: "dyn-register",
  title: "两相动态寄存",
  group: "浮置节点",
  question: "把两相调到重叠，新数据会抢跑吗？",
  initial: registerDefaults,
  adjust(p, e) {
    const next = { ...p, ...e };
    if ("dataEdge" in e) {
      next.change = Math.max(0.01, Math.min(0.99, e.dataEdge / p.period));
      next.glitch = 1;
      delete next.dataEdge;
    }
    return next;
  },
  solve(p) {
    const r = dynamicRegister(p),
      period = p.period;
    const t = timeline(
      0,
      period * 2,
      480,
      ...r.marks,
      ...[...r.x.history, ...r.z.history].map((u) => u.t),
    );
    const vals = t.map(r.at),
      overlap = p.delta < 0;
    const actualRisk = r.guard >= r.retention;
    const opts = {
      cursor: 0.59 * period,
      events: r.marks,
      bands: [
        ...r.one.map(([a, b]) => band(a, b, blue)),
        ...r.two.map(([a, b]) => band(a, b, gold)),
      ],
      markers: [mark(r.dEdge, "D↓", violet, "dataEdge", "D")],
    };
    const clocks = [
      ["φ₁", (t: number) => r.at(t).phi1, blue, "one"],
      ["φ₂", (t: number) => r.at(t).phi2, gold, "two"],
    ] as [string, (t: number) => boolean, string, string][];
    return {
      model: "TG 一阶 RC · 反相器事件",
      metrics: [
        ["最长隔离", r.guard, "s", "one"],
        ["理想满幅保持", r.retention, "s", "leak", actualRisk ? "bad" : "ok"],
        [
          overlap ? "两相重叠" : "两相间隔",
          Math.abs(period * p.delta),
          "s",
          "two",
          overlap ? "warn" : "ok",
        ],
        [
          "抢跑",
          r.race ? "已传播" : "未观察到",
          "",
          "D",
          r.race ? "bad" : "ok",
        ],
        ["φ₁ 结束", r.close1, "s", "one"],
        ["φ₂ 结束", r.end2, "s", "two"],
      ],
      actions: [
        action("两相错开", registerDefaults),
        action("重叠 100 ps", { ...registerDefaults, delta: -0.05, glitch: 1 }),
        action("重叠但延迟", {
          ...registerDefaults,
          delta: -0.05,
          glitch: 1,
          ron: 12e3,
        }),
        action("慢时钟", { ...registerDefaults, period: 9 * ms }),
      ],
      links: [
        send(
          "对照反馈锁存",
          "seq-latch",
          { rc: 1, cl: p.cl, ron: p.ron, delay: p.delay, tri: 0 },
          "保留传输门和门延迟，回到纳秒级静态锁存。",
        ),
        send("单节点保持", "dyn-hold", {
          vdd: p.vdd,
          x0: p.vdd,
          cl: p.cl,
          leak: p.leak,
          vih: (2 * p.vdd) / 3,
          vil: p.vdd / 3,
        }),
      ],
      controls: [
        slider("delta", "间隔 / 周期", -0.15, 0.35, "", 0.005, {
          group: "两相窗口",
          focus: "one",
          hint: "负值表示 φ₁ 与 φ₂ 重叠。",
        }),
        slider("period", "周期", 500 * ps, 20 * ms, "s", undefined, {
          log: true,
          focus: "two",
        }),
        toggle("glitch", "提前切换 D", { focus: "D" }),
        ...(p.glitch
          ? [
              slider("change", "D↓ / 周期", 0.01, 0.99, "", 0.005, {
                focus: "D",
              }),
            ]
          : []),
        capacitance("cl", "第一级 Cₓ", "X", { group: "动态节点" }),
        capacitance("cz", "第二级 Cz", "Z"),
        slider("leak", "隔离漏电", 0, 10 * pA, "A", 0.1 * pA),
        ohms("ron", "TG 导通电阻", "one"),
        sec("delay", "反相器延迟", 0, 150 * ps, { focus: "Y" }),
      ],
      warning: r.race
        ? "φ₁ 尚未关闭，下一位经 X、Y、Z 抢先传到 Q。"
        : actualRisk
          ? "按满幅初值估算，最长隔离时间已达到高态保持极限。"
          : overlap
            ? "两级有透明重叠。当前 D 边沿和 RC 延时下尚未观察到本拍抢跑。"
            : undefined,
      formula: "TG 开　X → D，Z → Y　　 TG 关　C dV/dt = −I漏",
      terms: { TG: "one", X: "X", Z: "Z", Y: "Y", D: "D", I漏: "leak" },
      steps: [
        "第一拍 D 从高态开始，下拍为低。φ₁ 只把 D 写入 X，反相得到 Y。φ₂ 把 Y 写入 Z，再反相得到 Q。",
        "TG 导通时按 Rₒₙ C 指数充放，隔离时按恒流泄漏到地。在每个开关和输入边沿分段，跨过 VDD/2 后加反相器延迟。",
        "φ₁ 为 0 到 " +
          tt(r.close1) +
          "，φ₂ 为 " +
          tt(r.start2) +
          " 到 " +
          tt(r.end2) +
          "。最长关断时间 " +
          tt(r.guard) +
          "。",
        "保持按较小电容、满幅初值与 2VDD/3 的 VIH 估算。抢跑必须在重叠内实际写入 X，且本次 φ₂ 结束前传播到 Q。",
      ],
      insight:
        "加大两相间隙可避免同时透明。窗口缩短后可用写入时间变少，浮置时间也更长。",
      plots: [
        volts(
          "节点电压",
          t,
          [
            line(
              "X",
              vals.map((z) => z.x),
              blue,
            ),
            line(
              "Z",
              vals.map((z) => z.z),
              gold,
            ),
            line(
              "Q",
              vals.map((z) => z.q),
              mint,
              "Q",
              true,
            ),
          ],
          {
            ...opts,
            caption: "蓝带为 φ₁，金带为 φ₂。拖 D↓ 改变下一位到达时刻。",
          },
        ),
        logic(
          "隔离与传输",
          r.marks,
          [
            ...clocks,
            ["D", (t) => r.at(t).d > 0, violet],
            ["Y", (t) => r.at(t).y > 0, dim],
            ["Q", (t) => r.at(t).q > 0, mint],
          ],
          opts,
        ),
        volts(
          "节点电荷",
          t,
          [
            line(
              "Cₓ X",
              vals.map((z) => z.x * p.cl),
              blue,
              "X",
            ),
            line(
              "Cz Z",
              vals.map((z) => z.z * p.cz),
              gold,
              "Z",
            ),
          ],
          { ...opts, unit: "C" },
        ),
      ],
      diagram: ({ x }) => {
        const z = r.at(x),
          v = p.vdd;
        return (
          <>
            <Head x={129} y={30} color={z.phi1 ? blue : dim} id="one">
              φ₁ · {z.phi1 ? "写 X" : "隔离"}
            </Head>
            <Head x={434} y={30} color={z.phi2 ? gold : dim} id="two">
              φ₂ · {z.phi2 ? "写 Z" : "隔离"}
            </Head>
            <Head x={652} y={30} color={r.race ? red : mint}>
              Q = {+!!z.q}
            </Head>
            <Wire d="M31 139H87 M171 139H254 M318 139H392 M476 139H560 M624 139H686" />
            <Node x={31} y={139} id="D" label={"D " + +!!z.d} color={violet} />
            <TG x={129} y={139} id="one" gate="φ₁" bar="φ₁b" on={z.phi1} />
            <Node
              x={212}
              y={139}
              id="X"
              label={"X " + vv(z.x)}
              color={vColor(z.x, v)}
            />
            <GroundCap x={212} y={139} id="X" label="Cₓ" color={blue} />
            <Inv x={286} y={139} label="I₁" id="Y" />
            <Node x={353} y={139} id="Y" label={"Y " + +!!z.y} color={mint} />
            <TG x={434} y={139} id="two" gate="φ₂" bar="φ₂b" on={z.phi2} />
            <Node
              x={517}
              y={139}
              id="Z"
              label={"Z " + vv(z.z)}
              color={vColor(z.z, v)}
            />
            <GroundCap x={517} y={139} id="Z" label="Cz" color={gold} />
            <Inv x={592} y={139} label="I₂" id="Q" />
            <Node x={686} y={139} id="Q" label={"Q " + +!!z.q} color={mint} />
            {[244, 551].map((a, j) => (
              <Group key={a} id="leak">
                <Dot x={a} y={139} />
                <Wire d={"M" + a + " 139V161"} />
                <Source
                  x={a}
                  y={193}
                  color={(j ? z.phi2 : z.phi1) || !p.leak ? dim : gold}
                />
                <Gnd x={a} y={225} />
              </Group>
            ))}
            <T x={210} y={269} color={blue}>
              Qₓ {fmt(p.cl * z.x, "C")}
            </T>
            <T x={514} y={269} color={gold}>
              Qz {fmt(p.cz * z.z, "C")}
            </T>
          </>
        );
      },
      probe: ({ x }) => {
        const a = r.at(x);
        return [
          ["D", +!!a.d, "", "D"],
          ["X", vLabel(a.x, p.vdd), "", "X"],
          ["Y", +!!a.y, "", "Y"],
          ["Z", vLabel(a.z, p.vdd), "", "Z"],
          ["Q", +!!a.q, "", "Q"],
        ];
      },
    };
  },
};
