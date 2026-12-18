import {
  type Lesson,
  action,
  choice,
  blue,
  gold,
  mint,
  dim,
  violet,
  grid,
} from "../../studio/types";
import {
  T,
  Wire,
  Group,
  Dot,
  Supply,
  Gnd,
  Mos,
  R,
  Inv,
} from "../../studio/svg";
import {
  srDefaults,
  srWave,
  schmittDefaults,
  hysteresis,
  schmitt,
} from "../../digital/sequential/logic";
import { type Bit, bitLabel } from "../../digital/sequential/latch";
import { ns, ps } from "../../digital/sequential/time";
import {
  Head,
  Node,
  tone,
  tt,
  logic,
  mark,
  band,
  line,
  volts,
  sec,
  send,
  volt,
  vv,
} from "./shared";

function SRGate({
  mirror,
  nand,
  own,
  other,
  otherName,
  input,
  control,
}: {
  mirror: boolean;
  nand: boolean;
  own: Bit;
  other: Bit;
  otherName: string;
  input: number;
  control: string;
}) {
  const side = mirror ? -1 : 1;
  const x = mirror ? 516 : 204,
    left = x - side * 53,
    right = x + side * 53,
    tap = x + side * 117,
    wire = x - side * 133;
  const stacked = nand ? [190, 254] : [58, 122],
    parallel = nand ? 96 : 216;
  const a = +input,
    b = +other,
    upper = nand ? parallel : stacked[0],
    lower = nand ? stacked[0] : parallel;
  const id = mirror ? "QB" : "Q";
  const output = x + side * 80;
  return (
    <>
      {nand ? (
        <>
          <Supply x={x} y={52} />
          <Wire
            d={
              "M" +
              left +
              " 64V52H" +
              right +
              "V64 M" +
              left +
              " 128V154H" +
              right +
              "V128 M" +
              x +
              " 154V158"
            }
          />
          <Dot x={x} y={52} />
          <Gnd x={x} y={286} />
        </>
      ) : (
        <>
          <Supply x={x} y={26} />
          <Wire
            d={
              "M" +
              left +
              " 184V154H" +
              right +
              "V184 M" +
              left +
              " 248V265H" +
              right +
              "V248"
            }
          />
          <Gnd x={x} y={265} />
          <Dot x={x} y={265} />
        </>
      )}
      <Group id={control}>
        <Mos x={x} y={stacked[0]} p={!nand} flip={mirror} on={a === +nand} />
        <Mos x={left} y={parallel} p={nand} flip={mirror} on={a === +!nand} />
        <Wire
          d={
            "M" +
            (x - side * 42) +
            " " +
            stacked[0] +
            "H" +
            wire +
            "V" +
            parallel +
            "H" +
            (left - side * 42)
          }
          color={tone(a)}
        />
        <Dot x={wire} y={(upper + lower) / 2} color={tone(a)} />
        <T
          x={wire - side * 9}
          y={(upper + lower) / 2}
          color={tone(a)}
          anchor={mirror ? "start" : "end"}
        >
          {control} {a}
        </T>
      </Group>
      <Group id={otherName}>
        <Mos x={x} y={stacked[1]} p={!nand} flip={!mirror} on={b === +nand} />
        <Mos x={right} y={parallel} p={nand} flip={!mirror} on={b === +!nand} />
        <Wire
          d={
            "M" +
            (x + side * 42) +
            " " +
            stacked[1] +
            "H" +
            tap +
            "V" +
            parallel +
            "H" +
            (right + side * 42)
          }
          color={tone(b)}
        />
        <Dot
          x={tap}
          y={
            mirror
              ? Math.max(stacked[1], parallel)
              : Math.min(stacked[1], parallel)
          }
          color={tone(b)}
        />
      </Group>
      <Wire
        d={
          "M" +
          x +
          " 154H" +
          output +
          "V" +
          (mirror ? 30 : 298) +
          "H" +
          (mirror ? 321 : 399) +
          "V" +
          (mirror
            ? Math.min(stacked[1], parallel)
            : Math.max(stacked[1], parallel))
        }
        id={id}
        color={tone(own)}
      />
      <Dot x={x} y={154} />
      <Node
        x={output}
        y={154}
        id={id}
        label={id + " " + bitLabel(own)}
        color={tone(own)}
        dx={mirror ? 0 : -14}
        dy={mirror ? 20 : -19}
      />
    </>
  );
}
export const srLesson: Lesson = {
  id: "seq-sr",
  title: "交叉耦合门",
  group: "保存一位",
  question: "置位后撤掉输入，Q 为什么不变？",
  initial: srDefaults,
  adjust(p, e) {
    const q = { ...p, ...e };
    q.skew = Math.max(5 * ps - q.delay, q.skew);
    if ("kind" in e && e.kind !== p.kind) {
      if (!("s" in e)) q.s = e.kind === 1 ? 0 : 1;
      if (!("r" in e)) q.r = e.kind === 2 || e.kind === 1 ? 1 : 0;
      q.release = 0;
    } else if (("s" in e || "r" in e) && !("release" in e)) {
      const old = srWave(p);
      if (old.q !== 2) q.q0 = old.q;
      q.release = +(old.forbidden && q.s === +!!p.kind && q.r === +!!p.kind);
    }
    return q;
  },
  solve(p) {
    const r = srWave(p),
      nand = p.kind === 1,
      jk = p.kind === 2,
      off = +nand,
      on = 1 - off;
    const c = jk ? ["J", "K"] : nand ? ["S̅", "R̅"] : ["S", "R"];
    const label = r.forbidden
      ? "禁态"
      : r.q === 2
        ? "未知"
        : jk
          ? r.race
            ? "多次翻转"
            : "已锁存"
          : p.release
            ? "解除禁态"
            : p.s === on
              ? "置位"
              : p.r === on
                ? "复位"
                : "保持";
    return {
      model: jk ? "JK 反馈 · 有限往返延迟" : "交叉耦合 · 有限门延迟",
      height: 338,
      metrics: [
        ["Q", bitLabel(r.q), "", "Q", r.q === 2 ? "warn" : "ok"],
        ["QB", bitLabel(r.qb), "", "QB"],
        ["结果", label],
        [
          "Q 翻转",
          r.updates.filter((u, j) => j && u.q !== r.updates[j - 1].q).length,
          "次",
          "delay",
        ],
      ],
      warning: r.forbidden
        ? "两输出相同，不再互补。同时撤销时，微小不对称会决定最终状态。"
        : r.q === 2
          ? "对称同时解除，无法保证先后次序。拖动两门延迟差打破平衡。"
          : r.race
            ? "透明窗覆盖多个反馈往返，J = K = 1 可能连续翻转。"
            : undefined,
      actions: jk
        ? [
            action("一次翻转", { window: 1.3 * p.delay, s: 1, r: 1 }),
            action("长透明窗", { window: 6.25 * p.delay, s: 1, r: 1 }),
          ]
        : [
            action("置位", { s: on, r: off }),
            action("保持", { s: off, r: off }),
            action("复位 Q", { s: off, r: on }),
            action("禁态", { s: on, r: on }),
          ],
      controls: [
        choice("kind", "结构", ["NOR", "NAND", "JK"]),
        choice("s", c[0], ["0", "1"], { focus: nand ? "S̅" : jk ? "J" : "S" }),
        choice("r", c[1], ["0", "1"], { focus: nand ? "R̅" : jk ? "K" : "R" }),
        choice("q0", "起始 Q", ["0", "1"], { focus: "Q" }),
        sec("delay", jk ? "反馈往返" : "Q 门延迟", 20 * ps, 250 * ps),
        ...(jk
          ? [sec("window", "透明时间", 10 * ps, 2 * ns, { focus: "CLK" })]
          : [
              sec(
                "skew",
                "QB 门延迟差",
                Math.max(5 * ps - p.delay, -75 * ps),
                75 * ps,
                {
                  focus: "QB",
                  hint: "由禁态同时回到保持时，可用延迟差决定哪一边先响应。",
                },
              ),
            ]),
      ],
      links: [
        send(
          "回到模拟再生",
          "bistable",
          {
            vdd: p.vdd,
            q0: p.vdd / 2,
            qb0: p.vdd / 2,
            mismatch: p.skew ? Math.sign(p.skew) * 0.02 : 0,
          },
          "用两只反相器研究对称平衡与失配。两个门的延迟差只映射为示例失配方向。",
        ),
      ],
      formula: jk
        ? "S = CLK·J·QB     R = CLK·K·Q"
        : nand
          ? "Q = ¬( S̅·QB )     QB = ¬( R̅·Q )"
          : "Q = ¬( R + QB )     QB = ¬( S + Q )",
      terms: {
        Q: "Q",
        QB: "QB",
        S: "S",
        R: "R",
        S̅: "S̅",
        R̅: "R̅",
        J: "J",
        K: "K",
        CLK: "CLK",
      },
      steps: jk
        ? [
            "用 J、K 和当前互补输出生成 S、R，避免两条请求在稳态同时有效。",
            "透明相内，反馈每经过 " +
              tt(p.delay) +
              " 按 Q′ = J·QB + ¬K·Q 更新一次。",
            "关窗后不再接受更新。这里只显示门控反馈约束，省略产生 S、R 的与门晶体管。",
          ]
        : [
            nand
              ? "NAND 的两条上拉支路并联，下拉管串联。输入低有效。"
              : "NOR 的两只上拉管串联，下拉管并联。输入高有效。",
            "先让输入强制一端，再等另一个门根据反馈更新。恢复保持时沿用上一结果。",
            nand ? "两输入都为 0 时输出都高。" : "两输入都为 1 时输出都低。",
            "同时解除禁态时，比较两个门的传播延迟。完全相等时记 X，无法据此预测物理失配。",
          ],
      insight: jk
        ? "缩短透明时间能限制反馈次数。主从触发器还可用两相隔离阻止再次写入。"
        : "输入解除后靠互为反相的反馈维持状态。禁态的两个输出无法表示有效的一位。",
      plots: [
        logic(
          "输入与反馈",
          r.marks,
          [
            ["S" + (nand ? "̅" : ""), (t) => r.at(t).s, gold, c[0]],
            ["R" + (nand ? "̅" : ""), (t) => r.at(t).r, violet, c[1]],
            ["Q", (t) => r.at(t).q, blue],
            ["QB", (t) => r.at(t).qb, mint],
          ],
          {
            cursor: r.end * 0.82,
            bands: jk ? [band(0, p.window, blue)] : [],
            markers: jk ? [mark(p.window, "关窗", gold, "window")] : [],
            caption: jk
              ? "蓝带内允许反馈，关窗时停在最后一次完成的翻转。"
              : "曲线从请求发出时刻开始。断线表示未知。",
          },
        ),
      ],
      diagram: ({ x }) => {
        const z = r.at(x);
        return (
          <>
            <SRGate
              mirror={false}
              nand={nand}
              own={z.q}
              other={z.qb}
              otherName="QB"
              input={nand ? z.s : z.r}
              control={nand ? "S̅" : "R"}
            />
            <SRGate
              mirror
              nand={nand}
              own={z.qb}
              other={z.q}
              otherName="Q"
              input={nand ? z.r : z.s}
              control={nand ? "R̅" : "S"}
            />
            <Head x={360} y={74} color={gold}>
              {nand ? "NAND" : "NOR"}
            </Head>
            <T x={360} y={168} size={13} color={dim}>
              {jk ? (z.clk ? "透明" : "保持") : label}
            </T>
            <T x={360} y={321} size={13} color={dim}>
              {jk
                ? "S = CLK·J·QB　　 R = CLK·K·Q"
                : "P 管体接 VDD，N 管体接 GND"}
            </T>
          </>
        );
      },
      probe: ({ x }) => [
        [nand ? "S̅" : "S", r.at(x).s, "", c[0]],
        [nand ? "R̅" : "R", r.at(x).r, "", c[1]],
        ["Q", bitLabel(r.at(x).q), "", "Q"],
        ["QB", bitLabel(r.at(x).qb), "", "QB"],
      ],
    };
  },
};

export const schmittLesson: Lesson = {
  id: "seq-schmitt",
  title: "施密特触发器",
  group: "保存一位",
  question: "同为 0.6 V，上扫和下扫输出一样吗？",
  initial: schmittDefaults,
  solve(p) {
    const r = hysteresis(p),
      span = p.high - p.low,
      v = p.vdd,
      k = span / v,
      ref = p.low / (1 - k);
    const u = grid(0, v, 481),
      up = schmitt(u, p),
      down = schmitt([...u].reverse(), p, 0).reverse();
    const trajectory = "迟滞回线",
      sweep = (ctx: { plot: string; index: number }) => ctx.plot === trajectory;
    const current = (ctx: { plot: string; index: number }) =>
      sweep(ctx)
        ? {
            vin: u[ctx.index],
            q: up[ctx.index],
            ordinary: +(u[ctx.index] < p.ordinary),
          }
        : {
            vin: r.vin[ctx.index],
            q: r.outputs[ctx.index],
            ordinary: r.normal[ctx.index],
          };
    return {
      model: "正反馈比较器 · 阈值行为模型",
      metrics: [
        ["上行翻低", p.high, "V", "high"],
        ["下行翻高", p.low, "V", "low"],
        ["迟滞门翻转", r.changes, "次", "feedback"],
        ["普通门翻转", r.ordinary, "次", "ordinary"],
        ["迟滞宽度", span, "V", "feedback"],
        ["等效参考", ref, "V", "ref"],
      ],
      actions: [
        {
          label: "阶梯输入",
          set: { mode: 0 },
          plot: "时间响应",
          active: !p.mode,
        },
        {
          label: "叠加纹波",
          set: { mode: 1 },
          plot: "时间响应",
          active: !!p.mode,
        },
        { label: "上扫 / 下扫", plot: trajectory },
      ],
      controls: [
        volt("high", "上阈值 VT+", p.low + 0.02, v - 0.01),
        volt("low", "下阈值 VT−", 0.01, p.high - 0.02),
        ...(p.mode
          ? [volt("ripple", "纹波峰值", 0.01, 0.5, { focus: "vin" })]
          : []),
        volt("ordinary", "普通门阈值", 0.1, v - 0.1),
      ],
      formula: "Vin > VT+ → 0　　 Vin < VT− → 1　　 其余保持",
      terms: { Vin: "vin", "VT+": "high", "VT−": "low" },
      steps: [
        "输入接比较器负端。输出经反馈电阻送回正端，使门限随上一状态变化。",
        "令 k = (VT+ − VT−) / VDD。正端电压等于 (1 − k)Vref + k·Vout，此处 k = " +
          Number(k.toPrecision(3)) +
          "。",
        "输出原为高时要超过 " +
          vv(p.high) +
          " 才翻低。输出原为低时要跌破 " +
          vv(p.low) +
          " 才翻高。边界保留状态。",
        "这是理想迟滞行为模型，门限来自输入参数。图中电阻仅表示反馈比例。",
      ],
      insight:
        "迟滞可以抑制阈值附近的纹波。要可靠改变输出，输入也必须跨过更宽的电压范围。",
      plots: [
        volts(
          "时间响应",
          r.times,
          [
            line("Vin", r.vin, blue, "vin", !p.mode),
            line(
              "施密特",
              r.outputs.map((q) => q * v),
              mint,
              "feedback",
              true,
            ),
            line(
              "普通门",
              r.normal.map((q) => q * v),
              gold,
              "ordinary",
              true,
            ),
          ],
          {
            cursor: 2.35 * ns,
            events: [0, ns, 2 * ns, 3 * ns, 4 * ns],
            markers: [
              { y: p.high, label: "VT+", color: gold, key: "high" },
              { y: p.low, label: "VT−", color: blue, key: "low" },
            ],
          },
        ),
        {
          title: trajectory,
          x: u,
          xUnit: "V",
          unit: "V",
          cursor: 0.6,
          lines: [
            line(
              "上扫",
              up.map((q) => q * v),
              mint,
              "high",
              true,
            ),
            line(
              "下扫",
              down.map((q) => q * v),
              blue,
              "low",
              true,
            ),
          ],
          bands: [band(p.low, p.high)],
          markers: [
            mark(p.low, "VT−", blue, "low"),
            mark(p.high, "VT+", gold, "high"),
          ],
          caption: "图中电路跟随上扫。两条回线之间的区间有记忆。",
        },
      ],
      diagram: (ctx) => {
        const z = current(ctx),
          threshold = z.q ? p.high : p.low;
        return (
          <>
            <Wire d="M74 110H282 M125 110V252H318 M382 252H626" color={blue} />
            <Node
              x={74}
              y={110}
              id="vin"
              label={"Vin " + vv(z.vin)}
              color={blue}
            />
            <Dot x={125} y={110} />
            <path
              d="M282 73V185L398 129Z"
              stroke={mint}
              fill="#0d1c27"
              strokeWidth={1.8}
            />
            <T x={296} y={110} color={mint} bold>
              −
            </T>
            <T x={296} y={148} color={mint} bold>
              +
            </T>
            <Wire
              d="M398 129H626 M512 129V42H383 M319 42H216V148H282"
              color={mint}
            />
            <R
              x={351}
              y={42}
              horizontal
              label="反馈"
              color={mint}
              id="feedback"
            />
            <R x={216} y={180} id="ref" color={gold} />
            <Dot x={216} y={148} />
            <Wire d="M216 212H174" />
            <T x={183} y={194} color={gold} size={13}>
              Vref
            </T>
            <Node
              x={512}
              y={129}
              id="feedback"
              label={"Q " + z.q}
              color={tone(z.q)}
            />
            <T x={260} y={167} size={13} color={gold} id={z.q ? "high" : "low"}>
              {vv(threshold)}
            </T>
            <Inv x={350} y={252} id="ordinary" label="普通门" />
            <Node
              x={626}
              y={252}
              id="ordinary"
              label={"Q₀ " + z.ordinary}
              color={gold}
            />
          </>
        );
      },
      probe: (ctx) => [
        ["Vin", current(ctx).vin, "V", "vin"],
        ["施密特", current(ctx).q, "", "feedback"],
        ["普通门", current(ctx).ordinary, "", "ordinary"],
        [
          "当前门限",
          current(ctx).q ? p.high : p.low,
          "V",
          current(ctx).q ? "high" : "low",
        ],
      ],
    };
  },
};
