import {
  type Lesson,
  choice,
  action,
  gold,
  mint,
  blue,
  violet,
  dim,
  red,
} from "../../studio/types";
import { Box, Wire, T, Dot } from "../../studio/svg";
import {
  ffGuide,
  ffGuideDefaults,
  dynamicGuide,
  dynGuideDefaults,
} from "../../digital/sequential/principles";
import { ps, ns } from "../../digital/sequential/time";
import {
  Head,
  Node,
  tone,
  sec,
  band,
  logic,
  tt,
  mark,
  MiniTable,
  send,
} from "./shared";

export const ffGuideLesson: Lesson = {
  id: "seq-advanced",
  title: "触发器变体",
  group: "原理视图",
  question: "脉冲尚未结束时，D 又变了会怎样？",
  initial: ffGuideDefaults,
  solve(p) {
    const r = ffGuide(p),
      pulse = !p.kind,
      sense = p.kind === 1,
      T0 = p.period;
    const labels = ["脉冲锁存", "SAFF", "逻辑嵌入"];
    const state = r.at(0.7 * T0);
    return {
      model: "功能框图 · 理想相位",
      metrics: [
        ["结构", labels[p.kind]],
        ["初始 D", p.d, "", "D"],
        ["样例输出", state.out, "", "Q"],
        ["控制", pulse ? "透明窗" : sense ? "差分判决" : "逻辑采样"],
      ],
      actions: labels.map((label, kind) =>
        action(label, { kind }, kind === p.kind),
      ),
      controls: [
        choice("d", "初始 D", ["0", "1"], { focus: "D" }),
        sec("change", "D 反转时刻", ps, 0.7 * T0, { focus: "D" }),
        ...(pulse
          ? [sec("width", "开启宽度", 20 * ps, 0.45 * T0, { focus: "pulse" })]
          : []),
        ...(p.kind === 2
          ? [choice("b", "逻辑输入 B", ["0", "1"], { focus: "B" })]
          : []),
      ],
      warning: r.race
        ? "脉冲尚未关断，第二个数据值可能穿过锁存器。"
        : undefined,
      links: [
        send("回到 TG 锁存", "seq-latch", {
          period: T0,
          t1: p.change,
          t2: 1.5 * ns,
          t3: 1.8 * ns,
        }),
      ],
      formula: pulse
        ? "P = CLK · ¬CLK延迟　　 P = 1 时 Q ← D"
        : sense
          ? "预充 S̅ = R̅ = 1　　 求值 S̅ = ¬D采，R̅ = D采"
          : "上升沿 Q ← D · B",
      terms: { P: "pulse", CLK: "CLK", Q: "Q", D: "D", B: "B", S̅: "X", R̅: "Y" },
      steps: pulse
        ? [
            "时钟与延迟后再反相的副本产生短正脉冲。",
            "开启窗口内，正电平锁存器持续读入 D。窗口关闭后保留最后值。",
            "试着把 D 跳变时刻从脉冲内部拖到关闭之后。",
          ]
        : sense
          ? [
              "低相先把两个读出节点都预充为高，低有效 SR 保持。",
              "上升沿用输入值决定哪一支下拉，S̅、R̅ 只有一支变低。",
              "下一次预充撤销有效请求，SR 仍保留上一拍的结果。",
            ]
          : [
              "用一层输入逻辑产生 D·B。框图把组合条件放在同一采样单元内。",
              "理想上升沿采样，后续数据变化不改变本次输出。",
              "切换 B，观察被屏蔽的 D 边沿。",
            ],
      insight:
        "仅解释功能与相位。未建立这些变体的晶体管方程，不估计面积、亚稳概率或延时排名。",
      plots: [
        logic(
          "示例时序",
          r.marks,
          [
            ["CLK", (t) => r.at(t).clk, gold],
            ["D", (t) => r.at(t).d, blue],
            ...((pulse
              ? [["脉冲", (t: number) => r.at(t).pulse, violet, "pulse"]]
              : sense
                ? [
                    ["S̅", (t: number) => r.at(t).x, mint, "X"],
                    ["R̅", (t: number) => r.at(t).y, violet, "Y"],
                  ]
                : [["D·B", (t: number) => r.at(t).x, violet, "B"]]) as [
              string,
              (t: number) => number | boolean,
              string,
              string,
            ][]),
            ["Q", (t) => r.at(t).out, mint],
          ],
          {
            cursor: 80 * ps,
            bands: [band(0, pulse ? p.width : T0 / 2, gold)],
            markers: [
              mark(p.change, "D", blue, "change"),
              ...(pulse ? [mark(p.width, "关窗", gold, "width")] : []),
            ],
          },
        ),
      ],
      diagram: (ctx) => {
        const z = r.at(ctx.x);
        return (
          <>
            <Head x={35} y={30} color={blue} anchor="start">
              {labels[p.kind]} · 功能示意
            </Head>
            <Node x={61} y={119} id="D" label={"D " + z.d} color={tone(z.d)} />
            <Wire d="M61 119H175 M345 119H452 M584 119H665" />
            {pulse ? (
              <>
                <Wire
                  d="M175 119H345 M79 230H175 M345 230H518V159"
                  color={blue}
                />
                <Box
                  x={175}
                  y={200}
                  w={170}
                  h={60}
                  id="pulse"
                  color={z.pulse ? mint : dim}
                  label="边沿脉冲发生器"
                  sub={"P = " + +z.pulse}
                />
                <Node
                  x={79}
                  y={230}
                  id="CLK"
                  label={"CLK " + +z.clk}
                  color={gold}
                />
              </>
            ) : (
              <>
                <Box
                  x={175}
                  y={79}
                  w={170}
                  h={80}
                  id="X"
                  color={blue}
                  label={sense ? "差分感放" : "组合条件"}
                  sub={sense ? (z.clk ? "求值" : "预充") : "D · B"}
                />
                {sense ? (
                  <>
                    <Wire d="M345 140H452" color={violet} />
                    <T x={398} y={101} color={mint}>
                      S̅ {z.x}
                    </T>
                    <T x={398} y={159} color={violet}>
                      R̅ {z.y}
                    </T>
                  </>
                ) : (
                  <>
                    <Node
                      x={391}
                      y={119}
                      id="B"
                      label={"D·B " + z.x}
                      color={blue}
                    />
                    <Wire d="M61 145H175" />
                    <Node x={61} y={145} id="B" label={"B " + p.b} dy={20} />
                  </>
                )}
                <Wire
                  d={"M79 230H" + (sense ? 260 : 518) + "V159"}
                  color={gold}
                />
                <Node
                  x={79}
                  y={230}
                  id="CLK"
                  label={"CLK " + +z.clk}
                  color={gold}
                />
              </>
            )}
            <Box
              x={452}
              y={79}
              w={132}
              h={80}
              id="Q"
              label={pulse ? "正相锁存" : sense ? "低有效 SR" : "上升沿采样"}
              sub={
                pulse
                  ? z.pulse
                    ? "透明"
                    : "保持"
                  : sense
                    ? z.clk
                      ? "写入"
                      : "保持"
                    : "存储"
              }
              color={mint}
            />
            <Node x={665} y={119} id="Q" label={"Q " + z.out} color={mint} />
          </>
        );
      },
      probe: ({ x }) => [
        ["CLK", +r.at(x).clk, "", "CLK"],
        ["D", r.at(x).d, "", "D"],
        ["Q", r.at(x).out, "", "Q"],
      ],
    };
  },
};

export const dynGuideLesson: Lesson = {
  id: "dyn-advanced",
  title: "动态流水相位",
  group: "原理视图",
  question: "逐相观察预充、求值和保存。",
  initial: dynGuideDefaults,
  solve(p) {
    const r = dynamicGuide(p),
      period = p.period;
    const names = ["NORA", "Zipper", "TSPC"],
      single = r.single;
    const title = names[p.kind];
    const first = single ? "低相跟随" : p.kind === 0 ? "N 型逻辑" : "N 动态级";
    const second = single ? "高相传输" : p.kind === 0 ? "P 型逻辑" : "P 动态级";
    const markers = r.marks.slice(0, -1);
    return {
      model: "功能框图 · 理想相位",
      metrics: [
        ["视图", title],
        ["时钟", single ? "单相" : "双相", "", "clock"],
        [
          "相位关系",
          single ? "交替" : r.conflict ? "重叠" : p.dead ? "有死区" : "相接",
          "",
          "clock",
          r.conflict ? "bad" : "ok",
        ],
        ["输入序列", "" + p.d0 + p.d1 + p.d2, "", "D"],
      ],
      controls: [
        ...[0, 1, 2].map((i) =>
          choice("d" + i, "第 " + (i + 1) + " 拍", ["0", "1"], { focus: "D" }),
        ),
        ...(!single
          ? [sec("dead", "交界死区", -250 * ps, 350 * ps, { focus: "clock" })]
          : []),
      ],
      actions: names.map((label, kind) =>
        action(label, { kind }, p.kind === kind),
      ),
      links: [
        send("两相动态寄存器", "dyn-register", {
          period,
          delta: single ? 0.05 : p.dead / period,
          glitch: +r.conflict,
        }),
      ],
      warning: r.conflict
        ? "两相同时有效，示意图只标风险。没有足够的器件延迟数据判定是否真正抢跑。"
        : undefined,
      formula: single
        ? "CLK = 0　输入跟随　　 CLK ↑　输出更新"
        : "φ₁　保存第一段　　 φ₂　读取并更新输出",
      terms: { "φ₁": "clock", "φ₂": "clock", CLK: "clock" },
      steps: [
        p.kind === 0
          ? "NORA 用动态逻辑配合钟控锁存隔离相邻阶段。这里抽象为交替 N、P 逻辑与边界寄存功能。"
          : p.kind === 1
            ? "Zipper 示意以两类动态节点交替求值的目的。实际偏置时钟电压、阈值和电荷保持需要具体器件图。"
            : "TSPC 仅分配一根时钟。图中按低相输入、高相输出组织功能，而不指定内部晶体管级实现。",
        "示例只传一位，数据在每拍开始前就绪。第一段把判决暂存，第二段有窗口时读取并交给输出存储。",
        "双相重叠会削弱相邻级隔离。时钟线数和实际时钟能量还受负载、尺寸、布线和缓冲影响。",
      ],
      insight:
        "功能级示意只用于核对数据与相位。没有原课件器件图时，不给出无竞争结论、功耗或速度。",
      plots: [
        logic(
          "三拍传输",
          r.marks,
          [
            ...((single
              ? [["CLK", (t: number) => r.at(t).phase2, gold, "clock"]]
              : [
                  ["φ₁", (t: number) => r.at(t).phase1, blue, "clock"],
                  ["φ₂", (t: number) => r.at(t).phase2, gold, "clock"],
                ]) as [string, (t: number) => boolean, string, string][]),
            ["D", (t) => r.at(t).data, violet],
            ["暂存", (t) => r.at(t).reg1, dim, "M"],
            ["Q", (t) => r.at(t).out, mint],
          ],
          {
            cursor: 0.65 * period,
            events: markers,
            bands: [0, period, 2 * period].map((t) =>
              band(t, t + period / 2, blue),
            ),
            caption:
              "双相图只给出期望数据。重叠时请转到两相寄存器检查真实传播。",
          },
        ),
      ],
      details: (ctx) => (
        <MiniTable
          labels={["时刻", "相位", "D", "暂存", "Q"]}
          rows={markers.map((t) => {
            const z = r.at(t);
            return [
              <button onClick={() => ctx.seek(t)}>{tt(t)}</button>,
              z.conflict
                ? "重叠"
                : z.phase1
                  ? "第一阶段"
                  : z.phase2
                    ? "第二阶段"
                    : "间隙",
              z.data,
              z.reg1,
              z.out,
            ];
          })}
        />
      ),
      diagram: (ctx) => {
        const z = r.at(ctx.x);
        return (
          <>
            <Head x={32} y={30} anchor="start" color={blue}>
              {title} · 功能示意
            </Head>
            <Head x={691} y={30} anchor="end" color={z.conflict ? red : gold}>
              第 {z.i + 1} 拍 ·{" "}
              {z.conflict
                ? "重叠"
                : z.phase1
                  ? "阶段一"
                  : z.phase2
                    ? "阶段二"
                    : "间隙"}
            </Head>
            <Wire d="M36 133H85 M209 133H247 M347 133H386 M506 133H548 M638 133H688" />
            <Node x={36} y={133} id="D" label={"D " + z.data} color={violet} />
            <Box
              x={85}
              y={94}
              w={124}
              h={78}
              id="X"
              label={first}
              sub={z.phase1 ? (single ? "透明" : "求值") : "保持 / 预充"}
              color={z.phase1 ? blue : dim}
            />
            <Box
              x={247}
              y={94}
              w={100}
              h={78}
              label={p.kind === 0 ? "钟控锁存" : "暂存"}
              sub={"M = " + z.reg1}
              color={blue}
              id="M"
            />
            <Box
              x={386}
              y={94}
              w={120}
              h={78}
              id="Y"
              label={second}
              sub={z.phase2 ? "读取" : single ? "隔离" : "预放电"}
              color={z.phase2 ? gold : dim}
            />
            <Box
              x={548}
              y={94}
              w={90}
              h={78}
              label="输出保持"
              sub={"Q = " + z.out}
              color={mint}
              id="Q"
            />
            <Node x={688} y={133} id="Q" label="Q" color={mint} />
            {single ? (
              <>
                <Wire
                  d="M78 231H593V172 M147 231V172 M297 231V172 M446 231V172"
                  id="clock"
                  color={gold}
                />
                <T x={50} y={231} color={gold}>
                  CLK
                </T>
                {[147, 297, 446].map((x) => (
                  <Dot key={x} x={x} y={231} color={gold} />
                ))}
              </>
            ) : (
              <>
                <Wire
                  d="M78 211H297V172 M147 211V172"
                  color={blue}
                  id="clock"
                />
                <Dot x={147} y={211} color={blue} />
                <T x={52} y={211} color={blue}>
                  φ₁
                </T>
                <Wire
                  d="M78 248H593V172 M446 248V172"
                  color={gold}
                  id="clock"
                />
                <Dot x={446} y={248} color={gold} />
                <T x={52} y={248} color={gold}>
                  φ₂
                </T>
              </>
            )}
            <T x={350} y={280} color={dim} size={13}>
              相位关系示意 · 未建晶体管方程
            </T>
          </>
        );
      },
      probe: ({ x }) => [
        ["D", r.at(x).data, "", "D"],
        ["M", r.at(x).reg1, "", "M"],
        ["Q", r.at(x).out, "", "Q"],
      ],
    };
  },
};
