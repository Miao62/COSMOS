import {
  type Lesson,
  type Params,
  type Ctx,
  action,
  choice,
  toggle,
  blue,
  gold,
  mint,
  red,
  violet,
  dim,
} from "../../studio/types";
import {
  Group,
  Wire,
  T as Text,
  Dot,
  Inv,
  Mos,
  Supply,
  Gnd,
  Box,
} from "../../studio/svg";
import {
  type LatchState,
  type Bit,
  bitLabel,
  latchDefaults,
  dffDefaults,
  latchWave,
} from "../../digital/sequential/latch";
import { ns, ps, events } from "../../digital/sequential/time";
import {
  logic,
  mark,
  band,
  sec,
  Head,
  Node,
  send,
  tone,
  TG,
  GroundCap,
  ClockInverter,
  MiniTable,
  tt,
  ohms,
  capacitance,
} from "./shared";

type State = {
  l: LatchState;
  d: Bit;
  name: string;
  en: string;
  bar: string;
  source: string;
  clk: boolean;
  rc: boolean;
  reset: boolean;
};
const label = (a: LatchState) =>
  a.conflict ? "争用" : a.float ? "高阻保持" : a.input ? "透明" : "反馈保持";
function CMOS({
  x,
  y,
  input,
  name,
}: {
  x: number;
  y: number;
  input: Bit;
  name: string;
}) {
  return (
    <Group id={name}>
      <Supply x={x} y={y - 78} />
      <Mos x={x} y={y - 46} p on={input === 0} />
      <Wire d={"M" + x + " " + (y - 14) + "v28"} />
      <Dot x={x} y={y} />
      <Mos x={x} y={y + 46} on={input === 1} />
      <Gnd x={x} y={y + 78} />
      <Wire d={"M" + (x - 42) + " " + (y - 46) + "h-10v92h10"} />
      <Dot x={x - 52} y={y} />
      <Text x={x + 18} y={y - 28} color={dim} size={13}>
        {name}
      </Text>
    </Group>
  );
}
function ExpandedLatch({ l, d, name, en, bar, source, clk, rc, reset }: State) {
  return (
    <>
      <Head
        x={34}
        y={24}
        color={reset || l.conflict ? red : mint}
        anchor="start"
      >
        {name} · {reset ? "复位" : label(l)}
      </Head>
      <ClockInverter x={587} y={34} high={clk} />
      <Node
        x={36}
        y={135}
        id="D"
        label={source + " " + bitLabel(d)}
        color={tone(d)}
        dx={12}
        dy={-20}
      />
      <Wire d="M36 135H81 M165 135H228" color={tone(l.x)} />
      <TG x={123} y={135} id="Tin" gate={en} bar={bar} on={l.input} />
      <Text x={123} y={51} size={13} color={l.input ? mint : dim}>
        TGᵢₙ
      </Text>
      <Node
        x={196}
        y={135}
        id="X"
        label={"X " + bitLabel(l.x)}
        color={tone(l.x)}
      />
      {rc && <GroundCap x={196} y={135} id="X" label="Cₓ" />}
      <CMOS x={280} y={135} input={l.x} name="I1" />
      <Wire d="M280 135H390" color={tone(l.y)} />
      <Node
        x={336}
        y={135}
        id="Y"
        label={"Y " + bitLabel(l.y)}
        color={tone(l.y)}
      />
      <CMOS x={442} y={135} input={l.y} name="I2" />
      <Wire
        d="M442 135H661 M571 135V272H389 M305 272H180V135"
        color={tone(l.q)}
        id="Q"
      />
      <Dot x={180} y={135} color={tone(l.x)} />
      <Node
        x={571}
        y={135}
        id="Q"
        label={
          name === "主锁存" ? "Q_M " + bitLabel(l.q) : "Q " + bitLabel(l.q)
        }
        color={tone(l.q)}
      />
      <TG
        x={347}
        y={272}
        id="Tfb"
        gate={bar}
        bar={en}
        on={l.feedback}
        compact
      />
      <Text x={469} y={250} size={13} color={l.feedback ? mint : dim}>
        TGfb · {l.feedback ? "导通" : "隔离"}
      </Text>
      <Text x={605} y={183} size={13} color={l.conflict ? red : dim}>
        {l.float
          ? "X 无驱动"
          : l.conflict
            ? "D / Q 争用"
            : l.input
              ? "D → X"
              : "Q → X"}
      </Text>
      {reset && (
        <Box
          x={499}
          y={205}
          w={149}
          h={35}
          label="RST 优先 · Q=0"
          id="reset"
          color={red}
        />
      )}
    </>
  );
}
function TriLatch({
  l,
  d,
  clk,
  reset,
}: Pick<State, "l" | "d" | "clk" | "reset">) {
  const tri = (x: number, fb: boolean) => {
    const bit = fb ? l.q : d,
      active = fb ? l.feedback : l.input;
    return (
      <Group id={fb ? "Tfb" : "Tin"}>
        <Supply x={x} y={36} />
        <Mos x={x} y={68} p flip={fb} on={bit === 0} />
        <Mos x={x} y={132} p flip={fb} gate={fb ? "CLK" : "CLKB"} on={active} />
        <Mos x={x} y={196} flip={fb} gate={fb ? "CLKB" : "CLK"} on={active} />
        <Mos x={x} y={260} flip={fb} on={bit === 1} />
        <Gnd x={x} y={292} />
        <Dot x={x} y={164} />
      </Group>
    );
  };
  return (
    <>
      {tri(176, false)}
      {tri(544, true)}
      <Wire d="M134 68H67V260H134 M26 164H67" color={tone(d)} />
      <Node
        x={67}
        y={164}
        id="D"
        label={"D " + bitLabel(d)}
        dx={-24}
        color={tone(d)}
      />
      <Wire d="M176 164H328 M264 164V320H494V164H544" color={tone(l.x)} />
      <Node
        x={264}
        y={164}
        id="X"
        label={"X " + bitLabel(l.x)}
        color={tone(l.x)}
      />
      <Inv x={360} y={164} id="I1" color={blue} />
      <Wire
        d="M392 164H445V45H646V260H586 M646 68H586 M646 164H695"
        color={tone(l.q)}
      />
      <Dot x={646} y={68} color={tone(l.q)} />
      <Node
        x={646}
        y={164}
        id="Q"
        label={"Q " + bitLabel(l.q)}
        color={tone(l.q)}
        dx={24}
      />
      <ClockInverter x={335} y={68} high={clk} />
      <Head x={354} y={229} color={reset ? red : mint}>
        {reset ? "复位" : label(l)}
      </Head>
      <Text x={354} y={263} color={dim} size={13}>
        {l.input ? "D → ¬D → Q" : "Q → ¬Q → Q"}
      </Text>
    </>
  );
}
function DffStage({
  x,
  l,
  master,
}: {
  x: number;
  l: LatchState;
  master: boolean;
}) {
  const name = master ? "M" : "S",
    active = master ? "CLKB" : "CLK",
    other = master ? "CLK" : "CLKB";
  return (
    <g transform={"translate(" + x + " 0)"}>
      <Head x={118} y={25} color={l.conflict ? red : l.input ? mint : blue}>
        {master ? "主锁存 M" : "从锁存 S"} · {label(l)}
      </Head>
      <TG
        x={29}
        y={116}
        id="Tin"
        gate={active}
        bar={other}
        on={l.input}
        compact
      />
      <Wire d="M71 116H99 M163 116H173 M237 116H267 M252 116V235H181 M97 235H83V116" />
      <Inv x={131} y={116} color={tone(l.y)} id="I1" />
      <Inv x={205} y={116} color={tone(l.q)} id="I2" />
      <Node
        x={83}
        y={116}
        id="X"
        label={"X" + name + " " + bitLabel(l.x)}
        color={tone(l.x)}
        dy={-26}
      />
      <Node
        x={168}
        y={116}
        id="Y"
        label={"Y" + name + " " + bitLabel(l.y)}
        color={tone(l.y)}
        dy={-26}
      />
      <Node
        x={252}
        y={116}
        id={master ? "M" : "Q"}
        label={"Q" + name + " " + bitLabel(l.q)}
        color={tone(l.q)}
        dy={-26}
      />
      <TG
        x={139}
        y={235}
        id="Tfb"
        gate={other}
        bar={active}
        on={l.feedback}
        compact
      />
      <Text x={223} y={259} size={12} color={l.feedback ? mint : dim}>
        反馈
      </Text>
    </g>
  );
}
export function latchLesson(ff: boolean): Lesson {
  return {
    id: ff ? "seq-dff" : "seq-latch",
    title: ff ? "主从触发器" : "透明锁存器",
    group: "保存一位",
    question: ff
      ? "同一条 D，谁只在上升沿更新？"
      : "拖动 D 边沿，观察 X、Y 与 Q。",
    initial: ff ? dffDefaults : latchDefaults,
    adjust(p, e) {
      const q: Params = { ...p, ...e, ff: +ff };
      if ("period" in e)
        for (const k of ["t1", "t2", "t3", "t4", "release"])
          if (!(k in e)) q[k] = (p[k] * e.period) / p.period;
      return q;
    },
    solve(p) {
      const r = latchWave(p),
        tri = !ff && !!p.tri,
        T = p.period,
        end = r.end,
        s = ff ? "S" : "L";
      const rows = r.changes.filter((u) => u.stage === s);
      const marks = r.data.map((v, i) =>
        mark(v, "D" + (i + 1), blue, "t" + (i + 1), "D"),
      );
      const windows = Array.from({ length: ff ? 3 : 2 }, (_, k) =>
        band(k * T, k * T + T / 2, gold),
      );
      const opts = {
        markers: marks,
        bands: windows,
        cursor: ff ? 2.25 * ns : 0.4 * ns,
        caption: "金带为 CLK 高相。拖蓝色标记移动数据边沿，断线表示逻辑未知。",
      };
      const onsets = events(...r.times, ...r.data, T / 2, T);
      const diagram = (ctx: Ctx) => {
        const a = r.at(ctx.x),
          params = { clk: a.clk, rc: !!(p.rc && !tri), reset: a.reset };
        if (tri) return <TriLatch {...params} l={a.L} d={a.d} />;
        if (!ff)
          return (
            <ExpandedLatch
              {...params}
              l={a.L}
              d={a.d}
              source="D"
              en="CLK"
              bar="CLKB"
              name="D 锁存"
            />
          );
        if (ctx.view === "展开 M")
          return (
            <ExpandedLatch
              {...params}
              l={a.M}
              d={a.d}
              source="D"
              en="CLKB"
              bar="CLK"
              name="主锁存"
            />
          );
        if (ctx.view === "展开 S")
          return (
            <ExpandedLatch
              {...params}
              l={a.S}
              d={a.M.q}
              source="Q_M"
              en="CLK"
              bar="CLKB"
              name="从锁存"
            />
          );
        return (
          <>
            <Wire d="M22 116H48 M328 116H375 M655 116H698" />
            <Node
              x={22}
              y={116}
              id="D"
              label={"D " + bitLabel(a.d)}
              color={tone(a.d)}
              dx={9}
            />
            <DffStage x={61} l={a.M} master />
            <DffStage x={388} l={a.S} master={false} />
            <Node
              x={698}
              y={116}
              id="Q"
              label={"Q " + bitLabel(a.S.q)}
              color={tone(a.S.q)}
              dx={-6}
            />
            <ClockInverter x={343} y={303} high={a.clk} />
            <Text x={104} y={303} color={gold}>
              CLK = {+a.clk}
            </Text>
            <Text x={574} y={303} color={a.reset ? red : dim} size={13}>
              {a.reset
                ? "RST 优先 · Q=0"
                : a.clk
                  ? "M 锁住，S 读取"
                  : "M 跟随，S 保持"}
            </Text>
          </>
        );
      };
      const ux = (t: number) => r.at(t)[s];
      const plots = ff
        ? [
            logic(
              "锁存与触发",
              onsets,
              [
                ["CLK", (t) => r.at(t).clk, gold],
                ["D", (t) => r.at(t).d, blue],
                ["锁存 Q", (t) => r.at(t).L.q, violet, "L"],
                ["Q_M", (t) => r.at(t).M.q, dim, "M"],
                ["Q_S", (t) => r.at(t).S.q, mint, "Q"],
              ],
              opts,
            ),
          ]
        : [];
      plots.push(
        logic(
          ff ? "从级内部" : "内部节点",
          onsets,
          [
            ["CLK", (t) => r.at(t).clk, gold],
            [
              ff ? "Q_M" : "D",
              (t) => (ff ? r.at(t).M.q : r.at(t).d),
              blue,
              ff ? "M" : "D",
            ],
            ["X", (t) => ux(t).x, violet],
            ...(!tri
              ? [
                  ["Y", (t: number) => ux(t).y, dim] as [
                    string,
                    (t: number) => number,
                    string,
                  ],
                ]
              : []),
            ["Q", (t) => ux(t).q, mint],
          ],
          opts,
        ),
      );
      plots.push(
        logic(
          "开关相位",
          onsets,
          [
            ["CLK", (t) => r.at(t).clk, gold],
            ["CLKB", (t) => !r.at(t).clk, dim, "CLK"],
            ["输入", (t) => ux(t).input, blue, "Tin"],
            ["反馈", (t) => ux(t).feedback, violet, "Tfb"],
            ["Q", (t) => ux(t).q, mint],
          ],
          {
            ...opts,
            markers: [],
            bands: [],
            caption:
              "输入与反馈同时为 0 时 X 浮置。同时为 1 且两路值不同，发生争用。",
          },
        ),
      );
      const transfer = {
        period: T,
        t1: p.t1,
        t2: p.t2,
        t3: p.t3,
        rc: p.rc,
        cl: p.cl,
        ron: p.ron,
        delay: p.delay,
        overlap: p.overlap,
        slew: p.slew,
      };
      return {
        model: "有限延时事件模型",
        views: ff ? ["主从连接", "展开 M", "展开 S"] : undefined,
        height: 342,
        diagram,
        plots,
        metrics: [
          ["数据通路", String(r.circuit.devices.length - 2) + " T", "", "Tin"],
          ["Q 变化", rows.length, "次", "Q"],
          ["互斥间隙", r.gap, "s", "CLK", r.gap < 0 ? "warn" : "ok"],
          [
            tri ? "三态级延迟" : "TG 半幅延时",
            tri ? p.delay : r.transfer,
            "s",
            "Tin",
          ],
          ["等效反相延迟", p.delay, "s", "I1"],
          ["共享时钟", "2 T", "", "CLK"],
        ],
        actions: [
          action("理想相位", {
            rc: 0,
            delay: 0,
            slew: 0,
            overlap: 0,
            reset: 0,
          }),
          action("传输延迟", { rc: +!tri, delay: 20 * ps }),
          action("两路都关", { slew: 80 * ps, overlap: 0 }),
          action("两路都开", { overlap: 80 * ps, slew: 0 }),
        ],
        warning: r.recovery
          ? "复位解除落在采样沿 ±50 ps 示例保护区，需检查恢复与移除。"
          : r.conflict
            ? "输入与反馈同时开启且电平相反。逻辑未知，未估算争用电流。"
            : undefined,
        extras: (ctx) => (
          <div className="st-inline">
            <button
              onClick={() =>
                ctx.seek(
                  ((Math.floor(ctx.x / (T / 2) + 1e-9) + 1) * T) / 2 > end
                    ? 0
                    : ((Math.floor(ctx.x / (T / 2) + 1e-9) + 1) * T) / 2,
                )
              }
            >
              单步 CLK
            </button>
            {rows.slice(0, 3).map((u, j) => (
              <button key={j} onClick={() => ctx.seek(u.t)}>
                Q→{bitLabel(u.q)}
              </button>
            ))}
          </div>
        ),
        controls: [
          ...(!ff
            ? [choice("tri", "实现", ["传输门", "三态门"], { focus: "Tin" })]
            : []),
          sec(
            "period",
            "时钟周期",
            1 * ns,
            4 * ns,
            { group: "时钟与数据", focus: "CLK" },
            10 * ps,
          ),
          ...r.data.map((_, i) =>
            sec(
              "t" + (i + 1),
              "D" + (i + 1) + (i % 2 === 0 ? " 上升" : " 下降"),
              i ? r.data[i - 1] + ps : ps,
              r.data[i + 1] ? r.data[i + 1] - ps : end - ps,
              { focus: "D" },
            ),
          ),
          sec("delay", "每级门延迟", 0, 120 * ps, {
            group: "非理想项",
            focus: "I1",
          }),
          ...(!tri
            ? [
                toggle("rc", "TG 电阻和节点电容", { focus: "Tin" }),
                ...(p.rc
                  ? [
                      ohms("ron", "TG 导通电阻", "Tin"),
                      capacitance("cl", "节点电容", "X"),
                    ]
                  : []),
              ]
            : []),
          sec("slew", "慢边沿死区", 0, 200 * ps, { focus: "CLK" }),
          sec("overlap", "互补相重叠", 0, 200 * ps, { focus: "CLK" }),
          toggle("reset", "异步清零", {
            group: "复位",
            hint: "复位从 0 开始。用逻辑优先级强制 Q 为低，不计复位晶体管。",
          }),
          ...(p.reset
            ? [sec("release", "复位解除", 0, end, { focus: "reset" })]
            : []),
        ],
        links: ff
          ? [
              send(
                "复制到时序预算",
                "timing",
                { period: T },
                "复制周期。最大与最小延迟保持时序预算自己的独立参数。",
              ),
              send("单级锁存", "seq-latch", transfer),
            ]
          : [
              send(
                "接成主从触发器",
                "seq-dff",
                { ...transfer, t4: Math.max(p.t3 + ps, 1.2 * T), tri: 0 },
                "沿用前三个数据边沿和延迟，复制两级 TG。",
              ),
              send("换成动态寄存器", "dyn-register", {
                period: T,
                cl: p.cl,
                cz: p.cl,
                ron: p.ron,
                delay: p.delay,
              }),
            ],
        formula: ff
          ? "CLK = 0　M 跟随，S 保持　　 CLK ↑　Qₛ ← Qₘ"
          : tri
            ? "输入相　X = ¬D　Q = ¬X　　 保持相　X = ¬Q"
            : "输入相　X ← D　　 保持相　X ← Q　　 Y = ¬X　Q = ¬Y",
        terms: { Qₛ: "Q", Qₘ: "M", CLK: "CLK", X: "X", Y: "Y", Q: "Q", D: "D" },
        steps: [
          ff
            ? "主级在 CLK 低时透明，从级此时闭合反馈。上升沿主级关闭，锁住的数据进入从级。下降沿从级关闭，下一位可进入主级。"
            : tri
              ? "输入三态反相器和反馈三态反相器轮流驱动 X。每路各有一对数据管和一对使能管，另一只普通反相器恢复 Q。"
              : "输入 TG 的 N 栅接 CLK、P 栅接 CLKB。反馈 TG 控制相反。关断只表示断开，X 不被强制为低。",
          "P 管体接 VDD，N 管体接地。图中共享的时钟反相器另计 2 T。",
          "事件模型使用惯性门延迟。TG 可用 Rₒₙ C ln 2 估算半幅传播时间。慢边沿死区减去互补相重叠量得到有效互斥间隙。",
          "复位用优先级模型。保护区取 ±50 ps 作示例，具体电路的 recovery / removal 需要器件数据。",
        ],
        insight: r.floating
          ? "两路都关时 X 暂靠电容保存。这里不计算漏电，可在动态寄存器中接着试。"
          : ff
            ? "上升沿之后 D 再变化，主级已处于反馈保持相。"
            : "加宽透明窗可以让晚来的 D 通过，也可能让下一位进入本拍。",
        details: (ctx) => (
          <MiniTable
            labels={["输出变化", "时刻", "数据来源", "事件"]}
            rows={rows.map((u) => [
              <button onClick={() => ctx.seek(u.t)}>
                Q → {bitLabel(u.q)}
              </button>,
              tt(u.t),
              u.d === null || u.sample === null
                ? u.q === 2
                  ? "采样值不确定"
                  : u.reason === "异步清零"
                    ? "复位优先"
                    : "无对应数据边沿"
                : "D=" + bitLabel(u.d) + " @ " + tt(u.sample),
              u.reason,
            ])}
          />
        ),
        probe: (ctx) => {
          const a = r.at(ctx.x),
            l = a[s];
          return [
            ["CLK", +a.clk, "", "CLK"],
            ["D", bitLabel(a.d), "", "D"],
            [ff ? "Q_M" : "X", bitLabel(ff ? a.M.q : l.x), "", ff ? "M" : "X"],
            ["Q", bitLabel(l.q), "", "Q"],
            ["驱动", a.reset ? "复位" : label(l), "", l.input ? "Tin" : "Tfb"],
          ];
        },
      };
    },
  };
}
