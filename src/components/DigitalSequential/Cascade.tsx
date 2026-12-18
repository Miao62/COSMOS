import {
  type Lesson,
  type Ctx,
  action,
  choice,
  toggle,
  blue,
  mint,
  violet,
  gold,
  red,
  dim,
} from "../../studio/types";
import { Dot, T, Wire, Group, Mos, Gnd, Inv, Supply } from "../../studio/svg";
import { cascade, cascadeDefaults } from "../../digital/sequential/pe";
import {
  domino,
  dominoDefaults,
  npPair,
  npDefaults,
} from "../../digital/sequential/domino";
import { ps, ns, timeline, events } from "../../digital/sequential/time";
import {
  Head,
  Node,
  GroundCap,
  tt,
  tone,
  vColor,
  vv,
  logic,
  line,
  volts,
  mark,
  band,
  sec,
  send,
  volt,
  capacitance,
  rkKnob,
} from "./shared";

type SimpleState = {
  a: number;
  phi: boolean;
  b: number;
  foot: boolean;
  x1: number;
  x2: number;
  restore?: boolean;
  y2?: number;
  np?: boolean;
  bar?: boolean;
  i1?: number;
  i2?: number;
};
function TwoStages({ ctx, z }: { ctx: Ctx; z: SimpleState }) {
  const p = ctx.p,
    v = p.vdd,
    right = z.np ? 185 : 105;
  const v1 = vColor(z.x1, v),
    v2 = vColor(z.x2, v);
  const control = z.np ? !!z.bar : !z.foot;
  return (
    <>
      <Head x={32} y={27} color={z.phi ? mint : gold} anchor="start">
        φ = {+z.phi} · {z.phi ? "求值" : "预充"}
      </Head>
      <Head x={684} y={27} color={z.np ? gold : blue} anchor="end">
        {z.np ? "P 型 · φb = " + +!!z.bar : "N 型 · φ₂ = " + +z.foot}
      </Head>
      <Supply x={150} y={34} />
      <Mos x={150} y={66} p gate="φ" on={!z.phi} id="pre1" name="Pre" />
      <Wire d="M150 98V114 M150 178V196" />
      <Mos
        x={150}
        y={146}
        on={!!z.a}
        current={z.i1}
        id="A"
        gate={"A " + z.a}
        onClick={() => ctx.set({ a: +!p.a })}
        name="N₁"
      />
      <Mos
        x={150}
        y={228}
        on={z.phi}
        current={z.i1}
        id="foot1"
        gate="φ"
        name="Foot"
      />
      <Gnd x={150} y={260} />
      <Dot x={150} y={105} />
      <Wire
        d={
          z.restore
            ? "M150 105H280 M344 105H377V146H438"
            : "M150 105H377V146H438"
        }
        color={z.restore ? tone(z.b) : v1}
      />
      <Node
        x={224}
        y={105}
        id="X1"
        label={z.np ? "X " + vv(z.x1) : "X₁ " + vv(z.x1)}
        color={v1}
      />
      <GroundCap x={224} y={105} id="X1" label="C₁" color={blue} />
      {z.restore && (
        <>
          <Inv x={312} y={105} id="inv" color={mint} />
          <T x={362} y={82} color={mint}>
            Y₁ {z.b}
          </T>
        </>
      )}
      <Supply x={480} y={34} />
      <Mos
        x={480}
        y={66}
        p
        gate={z.np ? "φb" : "φ"}
        on={z.np ? !z.bar : !z.phi}
        name={z.np ? "Head" : "Pre"}
        id="pre2"
      />
      <Wire d="M480 98V114 M480 178V196" />
      <Mos
        x={480}
        y={146}
        p={!!z.np}
        on={z.np ? !z.b : !!z.b}
        current={z.i2}
        name={z.np ? "P₂" : "N₂"}
        id="X1"
      />
      <Mos
        x={480}
        y={228}
        on={z.np ? !!z.bar : z.foot}
        current={z.i2}
        id="foot2"
        gate={z.np ? "φb" : "φ₂"}
        name={z.np ? "放电" : "Foot"}
      />
      <Gnd x={480} y={260} />
      <Dot x={480} y={right} />
      <Wire d={"M480 " + right + "H" + (z.restore ? 589 : 661)} color={v2} />
      <Node
        x={562}
        y={right}
        id="X2"
        label={(z.np ? "Z " : "X₂ ") + vv(z.x2)}
        color={v2}
      />
      <GroundCap x={562} y={right} id="X2" label="C₂" color={gold} />
      {z.restore && (
        <>
          <Inv x={621} y={105} id="inv" color={mint} />
          <Wire d="M653 105H685" />
          <Node x={685} y={105} id="Y2" label={"Y₂ " + z.y2} color={mint} />
        </>
      )}
      <T x={351} y={211} color={z.np ? gold : blue} size={13}>
        {z.np ? "P 栅低有效" : "N 栅高有效"}
      </T>
      <T x={351} y={241} color={control ? dim : mint}>
        {control ? "后级隔离" : "后级使能"}
      </T>
      <Head x={350} y={296} color={dim} size={13}>
        {z.np
          ? "N 级向下翻转，P 级向上翻转"
          : z.restore
            ? "加静态反相器，Y₁ 从低开始"
            : "预充的 X₁ 直接驱动第二级"}
      </Head>
    </>
  );
}
export const cascadeLesson: Lesson = {
  id: "dyn-cascade",
  title: "错误级联",
  group: "预充和求值",
  question: "X₁ 来得及关掉第二级下拉吗？",
  initial: cascadeDefaults,
  adjust(p, e) {
    const q = { ...p, ...e };
    if (e.evaluate !== undefined && p.cutoff === p.evaluate)
      q.cutoff = e.evaluate;
    q.start = Math.min(q.start, q.cutoff - ps);
    return q;
  },
  solve(p) {
    const r = cascade(p),
      v = p.vdd;
    const end = p.evaluate,
      t = timeline(
        -100 * ps,
        end,
        360,
        0,
        p.start,
        p.cutoff,
        r.t1,
        r.cross ?? NaN,
        r.begin,
        r.end,
        (r.cross ?? 0) + p.inv,
      );
    const vals = t.map(r.at),
      cursor = Math.min(80 * ps, p.evaluate);
    const marks = events(
      -100 * ps,
      0,
      r.t1,
      r.begin,
      r.end,
      r.cross ?? NaN,
      end,
    ).filter((t) => t <= end);
    const opts = {
      cursor,
      events: marks,
      bands: r.span > 0 ? [band(r.begin, r.end, p.restore ? mint : red)] : [],
    };
    const risk = !p.restore && !!p.a && r.failed;
    return {
      model: "两级门 · 固定 RC 和硬阈值",
      height: 323,
      metrics: [
        [
          "X₁ 过阈值",
          Number.isFinite(r.t1) && r.t1 <= end ? r.t1 : null,
          "s",
          "X1",
        ],
        ["X₂ 过阈值", r.cross, "s", "X2"],
        ["X₂ 终值", r.final, "V", "X2", r.failed ? "bad" : "ok"],
        [
          "目标 / 实际",
          p.a + " / " + r.result,
          "",
          "X2",
          r.failed ? "bad" : "ok",
        ],
        ["后级放电时间", r.span, "s", "foot2"],
      ],
      actions: [
        action("同相直连", cascadeDefaults),
        action("提前断开", { restore: 0, start: 0, cutoff: 20 * ps }),
        action("延迟开启", { restore: 0, start: 150 * ps, cutoff: 400 * ps }),
        action("加反相器", { restore: 1, start: 0, cutoff: p.evaluate }),
      ],
      controls: [
        choice("a", "输入 A", ["0", "1"], { focus: "A" }),
        toggle("restore", "两级都加反相器", { focus: "inv" }),
        sec("tau1", "前级 τ₁", 10 * ps, 400 * ps, { focus: "X1" }),
        sec("tau2", "后级 τ₂", 10 * ps, 400 * ps, { focus: "X2" }),
        sec("start", "φ₂ 开启", 0, p.cutoff - ps, {
          group: "后级底管",
          focus: "foot2",
        }),
        sec("cutoff", "φ₂ 关闭", ps, 1 * ns, { focus: "foot2" }),
        sec("evaluate", "求值窗口", 50 * ps, 1 * ns, { focus: "foot1" }),
        ...(p.restore ? [sec("inv", "反相器延迟", 0, 100 * ps)] : []),
        volt("vm", "门限", 0.2, v - 0.05, { focus: "X1", advanced: true }),
      ],
      warning: risk
        ? "错误放电，无法自行恢复。X₁ 变低只会停掉下拉，补电要等下次预充。"
        : r.failed
          ? "实际输出未在求值窗内达到目标。"
          : undefined,
      links: [
        send(
          "重放为 Domino",
          "domino",
          {
            vdd: v,
            cl: p.cl,
            a: p.a,
            b: 1,
            c: 0,
            d1: p.tau1 * Math.log(v / p.vm),
            d2: p.tau2 * Math.log(v / p.vm),
            i1: p.inv,
            i2: p.inv,
            evaluate: end,
            keeper: 0,
            glitch: 0,
            ta: 0,
            tb: 0,
            tc: 0,
          },
          "令 B=1、C=0，保留两级负载，以各自 RC 过阈值时间作事件延迟。",
        ),
      ],
      formula: "X₂ = VDD exp(−Δt / τ₂)      t₁ = τ₁ ln(VDD / VM)",
      terms: { "X₂": "X2", "τ₂": "X2", "τ₁": "X1", Δt: "foot2", VM: "X1" },
      steps: [
        "两节点从充分预充的 VDD 开始，各级独立采用等效时间常数。低于门限即关掉相应下拉。",
        "X₁ 初始为高。若直接接到 N 型输入，第二级会在判断第一步结果之前开始放电。",
        "后级底管和输入同时打开的时间是 " +
          tt(r.span) +
          "，X₂ 在这段时间内降至 " +
          vv(r.final) +
          "。",
        "每级加反相器时，后级栅看到的是先低后高的 Y₁。两种结构使用相同 RC 负载，另计反相延迟。",
      ],
      insight:
        "提前关闭底管可能保住这次的高电平。把 A 换成 0 再检查，过短的窗口也会阻断本来需要的放电。",
      plots: [
        volts(
          "节点电压",
          t,
          [
            line(
              "X₁",
              vals.map((z) => z.x1),
              blue,
              "X1",
            ),
            line(
              "X₂",
              vals.map((z) => z.x2),
              gold,
              "X2",
            ),
            ...(p.restore
              ? [
                  line(
                    "Y₁",
                    vals.map((z) => v * z.y1),
                    violet,
                    "inv",
                    true,
                  ),
                  line(
                    "Y₂",
                    vals.map((z) => v * z.y2),
                    mint,
                    "Y2",
                    true,
                  ),
                ]
              : []),
          ],
          {
            ...opts,
            markers: [
              mark(0, "求值", mint),
              mark(r.t1, "X₁", blue),
              mark(r.cross ?? NaN, "X₂", gold),
              { y: p.vm, label: "VM", color: red, key: "vm" },
            ],
            caption: "色带表示第二级下拉确实有效的时间。负时间为预充末段。",
          },
        ),
        logic(
          "底管窗口",
          marks,
          [
            ["φ", (t) => r.at(t).phi, blue, "foot1"],
            ["φ₂", (t) => r.at(t).foot, gold, "foot2"],
            ["后级下拉", (t) => r.at(t).on, mint, "X2"],
          ],
          {
            ...opts,
            markers: [
              mark(p.start, "开启", gold, "start"),
              mark(p.cutoff, "关闭", red, "cutoff"),
            ],
          },
        ),
      ],
      diagram: (ctx) => {
        const z = r.at(ctx.x),
          i1 = z.phi && p.a ? (z.x1 * p.cl) / p.tau1 : 0;
        return (
          <TwoStages
            ctx={ctx}
            z={{
              ...z,
              a: p.a,
              b: p.restore ? z.y1 : +(z.x1 > p.vm),
              restore: !!p.restore,
              i1,
              i2: z.on ? (z.x2 * p.cl) / p.tau2 : 0,
            }}
          />
        );
      },
      probe: ({ x }) => [
        ["X₁", r.at(x).x1, "V", "X1"],
        ["X₂", r.at(x).x2, "V", "X2"],
        ["Q₂", p.cl * r.at(x).x2, "C", "X2"],
        ["后级下拉", r.at(x).on ? "通" : "断", "", "foot2"],
      ],
    };
  },
};

export const npLesson: Lesson = {
  id: "dyn-np",
  title: "互补动态门",
  group: "单调级联",
  question: "把 N 输出直接接到 P 栅会怎样？",
  initial: npDefaults,
  adjust(p, e) {
    const q = { ...p, ...e };
    q.ta = Math.min(q.ta, q.evaluate);
    q.lag = Math.min(q.lag, q.evaluate - ps);
    return q;
  },
  solve(p) {
    const r = npPair(p);
    const marks = events(
      -p.pre,
      0,
      p.lag,
      p.ta,
      r.tx,
      r.tz,
      r.finish,
      p.evaluate,
    ).filter((t) => t >= -p.pre && t <= p.evaluate);
    const cursor = Math.min(0.28 * p.evaluate, r.finish);
    return {
      model: "NP 单元 · 事件模型",
      height: 323,
      metrics: [
        ["N 节点下降", r.tx <= p.evaluate ? r.tx : null, "s", "X1"],
        ["P 节点上升", r.tz <= r.finish ? r.tz : null, "s", "X2"],
        ["共同窗口", r.finish - Math.max(0, p.lag), "s", "foot2"],
        [
          "目标 / 实际",
          p.a + " / " + r.at(r.finish).z,
          "",
          "X2",
          r.valid ? "ok" : "bad",
        ],
      ],
      warning: r.valid
        ? undefined
        : "互补相位错开后，P 块来不及在共同求值窗口内充电。",
      controls: [
        choice("a", "输入 A", ["0", "1"], { focus: "A" }),
        sec("ta", "A 到达", 0, p.evaluate, { focus: "A" }),
        sec("d1", "N 级延迟", 10 * ps, 200 * ps, { focus: "X1" }),
        sec("d2", "P 级延迟", 10 * ps, 200 * ps, { focus: "X2" }),
        sec("evaluate", "求值窗口", 100 * ps, 600 * ps),
        sec("lag", "φb 延后", 0, p.evaluate - ps, { focus: "foot2" }),
      ],
      actions: [
        action("A = 1", npDefaults),
        action("A = 0", { a: 0 }),
        action("错过求值", { ...npDefaults, lag: 260 * ps }),
      ],
      links: [
        send("同相 N 型对照", "dyn-cascade", {
          a: p.a,
          cl: p.cl,
          vdd: p.vdd,
          tau1: p.d1 / Math.LN2,
          tau2: p.d2 / Math.LN2,
          restore: 0,
          vm: p.vdd / 2,
        }),
      ],
      formula: "预充 X = 1，Z = 0　　 求值 X = ¬A，Z = ¬X",
      terms: { X: "X1", Z: "X2", A: "A" },
      steps: [
        "预充时 N 块的 PMOS 把 X 拉高。φb 为高，P 块的底部 NMOS 把 Z 预放到 0。",
        "求值时 N 块只会下降。P 栅低有效，X 为低后才会从顶部 PMOS 给 Z 充电。",
        "先后加入两段门延迟。两相错开会压缩可用窗口，这里只检查两级单元。",
      ],
      insight:
        "下降的 N 型输出正好能开启 P 管。本实验没有包含完整 NORA 流水线的相位隔离验证。",
      plots: [
        logic(
          "交替翻转",
          marks,
          [
            ["φ", (t) => r.at(t).phi, blue, "foot1"],
            ["φb", (t) => r.at(t).bar, gold, "foot2"],
            ["A", (t) => r.at(t).a, dim],
            ["X", (t) => r.at(t).x, violet, "X1"],
            ["Z", (t) => r.at(t).z, mint, "X2"],
          ],
          {
            cursor,
            bands: [band(p.lag, p.evaluate, mint)],
            markers: [
              mark(0, "求值", blue),
              mark(p.lag, "φb↓", gold, "lag"),
              mark(r.tx, "X↓", violet),
              mark(r.tz, "Z↑", mint),
            ],
          },
        ),
      ],
      diagram: (ctx) => {
        const z = r.at(ctx.x);
        return (
          <TwoStages
            ctx={ctx}
            z={{
              a: z.a,
              b: z.x,
              x1: p.vdd * z.x,
              x2: p.vdd * z.z,
              phi: z.phi,
              foot: false,
              np: true,
              bar: z.bar,
            }}
          />
        );
      },
      probe: ({ x }) => [
        ["X", r.at(x).x, "", "X1"],
        ["Z", r.at(x).z, "", "X2"],
        ["Qₓ", r.at(x).x * p.cl * p.vdd, "C", "X1"],
        ["Qz", r.at(x).z * p.cl * p.vdd, "C", "X2"],
      ],
    };
  },
};

export const dominoLesson: Lesson = {
  id: "domino",
  title: "多米诺逻辑",
  group: "单调级联",
  question: "两级动态门怎样安全实现 AB + C？",
  initial: dominoDefaults,
  adjust(p, e) {
    const q = { ...p, ...e };
    if ("a" in e && "b" in e && "c" in e && !("glitch" in e)) q.glitch = 0;
    if (e.glitch === 1) {
      q.c = 1;
      if (!("a" in e)) q.a = 0;
      q.tc = 0;
    }
    if (e.glitch === 2) {
      q.a = q.b = 1;
      q.c = 0;
      q.ta = q.tb = 0;
      if (!("fall" in e))
        q.fall = Math.min(q.evaluate, q.d1 + q.i1 + q.d2 + q.i2 + 20 * ps);
    }
    if ((q.glitch === 1 && !q.c) || (q.glitch === 2 && !(q.a && q.b)))
      q.glitch = 0;
    return q;
  },
  solve(p) {
    const r = domino(p),
      end = p.evaluate,
      z = r.last;
    const glitch = !!p.glitch,
      forced = p.glitch === 2;
    const opts = {
      cursor: Math.min(95 * ps, 0.8 * end),
      events: r.marks,
      bands: [band(-p.pre, 0, blue)],
      markers: [
        mark(0, "求值", gold),
        mark(r.first.y, "Y₁↑", mint),
        mark(r.second.y, "Y₂↑", violet),
        ...(glitch ? [mark(p.fall, "撤销", red, "fall")] : []),
      ],
    };
    const failed = r.hazard || r.under || z.y2 !== r.wanted;
    const controls = (k: string, id: string, defaultMin = 0) =>
      sec(k, id + " 到达", defaultMin, Math.max(end, 1 * ns), {
        focus: id,
        disabled: !p[id.toLowerCase()],
      });
    const delay = (k: string, label: string, id: string) =>
      sec(k, label, 0, Math.max(p[k], 500 * ps), { focus: id });
    return {
      model: p.keeper ? "阈值 RC 延迟 + 事件" : "独立门延迟 · 事件模型",
      height: 365,
      metrics: [
        ["Y₁ 上升", Number.isFinite(r.first.y) ? r.first.y : null, "s", "Y1"],
        ["Y₂ 上升", Number.isFinite(r.second.y) ? r.second.y : null, "s", "Y2"],
        [
          "目标 / 实际",
          r.wanted + " / " + z.y2,
          "",
          "Y2",
          failed ? "bad" : "ok",
        ],
        ["晶体管", r.circuit.devices.length + " T", "", "PK"],
        ["一级下拉", r.d1, "s", "X1"],
        ["二级下拉", r.d2, "s", "X2"],
      ],
      actions: [
        action("110", { a: 1, b: 1, c: 0, glitch: 0 }),
        action("010", { a: 0, b: 1, c: 0, glitch: 0 }),
        action("001", { a: 0, b: 0, c: 1, glitch: 0 }),
        action("C 提前撤销", {
          ...dominoDefaults,
          a: 0,
          b: 0,
          c: 1,
          glitch: 1,
        }),
      ],
      controls: [
        choice("a", "输入 A", ["0", "1"], { focus: "A" }),
        choice("b", "输入 B", ["0", "1"], { focus: "B" }),
        choice("c", "输入 C", ["0", "1"], { focus: "C" }),
        sec("evaluate", "求值窗口", 30 * ps, Math.max(1 * ns, end), {
          focus: "phi",
        }),
        choice("glitch", "非法下降", ["无", "撤销 C", "强拉 Y₁"], {
          group: "输入历史",
        }),
        ...(glitch
          ? [sec("fall", "撤销时刻", 0, 1 * ns, { focus: forced ? "Y1" : "C" })]
          : []),
        controls("ta", "A"),
        controls("tb", "B"),
        controls("tc", "C"),
        toggle("keeper", "两级保持器", { focus: "PK", group: "反馈" }),
        ...(p.keeper ? [rkKnob(), capacitance("cl", "每级电容", "X1")] : []),
        delay("d1", "第一级下拉", "X1"),
        delay("i1", "反相 I₁", "Y1"),
        delay("d2", "第二级下拉", "X2"),
        delay("i2", "反相 I₂", "Y2"),
      ],
      links: [
        send(
          "对照错误级联",
          "dyn-cascade",
          {
            vdd: p.vdd,
            cl: p.cl,
            a: +!!(p.a && p.b),
            vm: p.vdd / 2,
            tau1: Math.max(ps, p.d1 / Math.LN2),
            tau2: Math.max(ps, p.d2 / Math.LN2),
            start: 0,
            cutoff: end,
            evaluate: end,
            restore: 0,
          },
          "取 AB 作为单一输入，令 C 为 0。按 t50 = τ ln 2 换算两级 RC，直接级联。",
        ),
        send("同负载比较", "dyn-compare", {
          cl: p.cl,
          vdd: p.vdd,
          rk: p.rk,
          keeper: p.keeper,
        }),
      ],
      warning: r.hazard
        ? "第二级已经放电。即使输入随后撤销，也不能自行恢复高态。"
        : r.under
          ? "输出未在求值窗口内完成，请检查输入到达、级联延时和保持器。"
          : forced
            ? "示意中断开 Y₁ 到第二级的直连，改用外部故障信号 Yg。"
            : undefined,
      formula: "X₁ = ¬(A·B)     Y₁ = A·B     X₂ = ¬(Y₁+C)     Y₂ = A·B + C",
      terms: {
        "X₁": "X1",
        "X₂": "X2",
        "Y₁": "Y1",
        "Y₂": "Y2",
        A: "A",
        B: "B",
        C: "C",
      },
      steps: [
        "预充阶段两个动态节点都高，之后的静态反相器让 Y₁、Y₂ 从 0 开始。",
        "求值时 A、B 使两管串联下拉。第一级在合格输入持续足够时间后翻转，再等待 I₁ 的传播延迟。",
        "第二级的 Y₁、C 为并联条件。只要任一路持续到下拉完成，X₂ 便留在低态，直到下一次预充。",
        "未启用保持器时，每级下拉与反相器使用独立事件延迟。启用后按 RPD = t50 / (C ln 2) 求等效值，再解保持器竞争的过阈时间。",
        "强拉 Y₁ 是人为设置后级输入 Yg 的下降故障，未模拟理想电压源之间的短路。",
      ],
      insight:
        "直接串接适合只需单调上升的非反相函数。要使用反相条件，需要互补输入或额外级联结构。",
      plots: [
        logic(
          "两级求值",
          r.marks,
          [
            ["φ", (t) => r.at(t).phi, gold, "phi"],
            ["X₁", (t) => r.at(t).x1, blue, "X1"],
            ["Y₁", (t) => r.at(t).y1, mint, "Y1"],
            ["X₂", (t) => r.at(t).x2, dim, "X2"],
            ["Y₂", (t) => r.at(t).y2, violet, "Y2"],
          ],
          opts,
        ),
        logic(
          "输入历史",
          r.marks,
          [
            ["A", (t) => r.at(t).a, blue],
            ["B", (t) => r.at(t).b, gold],
            ["C", (t) => r.at(t).c, dim],
            [forced ? "Yg" : "Y₁", (t) => r.at(t).yGate, mint, "Y1"],
            ["Y₂", (t) => r.at(t).y2, violet, "Y2"],
          ],
          {
            ...opts,
            markers: [
              mark(p.ta, "A", blue, "ta"),
              mark(p.tb, "B", gold, "tb"),
              mark(p.tc, "C", mint, "tc"),
              ...(glitch ? [mark(p.fall, "撤销", red, "fall")] : []),
            ],
          },
        ),
      ],
      diagram: (ctx) => {
        const q = r.at(ctx.x),
          click = (key: string) => () => ctx.set({ [key]: +!p[key] });
        return (
          <>
            <Head x={342} y={28} color={q.phi ? mint : gold} id="phi">
              φ = {+q.phi} · {q.phi ? "求值" : "预充"}
            </Head>
            <Supply x={119} y={34} />
            <Mos x={119} y={66} p gate="φ" name="P₁" id="phi" on={!q.phi} />
            <Wire d="M119 98V114 M119 178V186 M119 250V262" />
            <Mos
              x={119}
              y={146}
              gate={"A " + q.a}
              on={!!q.a}
              id="A"
              onClick={click("a")}
            />
            <Mos
              x={119}
              y={218}
              gate={"B " + q.b}
              on={!!q.b}
              id="B"
              onClick={click("b")}
            />
            <Mos x={119} y={294} name="Foot" gate="φ" on={q.phi} id="phi" />
            <Gnd x={119} y={326} />
            <Dot x={119} y={105} />
            <Wire d="M119 105H245" color={tone(q.x1)} />
            <Node
              x={183}
              y={105}
              id="X1"
              label={"X₁ " + q.x1}
              color={tone(q.x1)}
            />
            <GroundCap x={183} y={105} id="X1" label="C₁" />
            <Inv x={277} y={105} id="Y1" color={mint} />
            <Wire d="M309 105H356V131" color={tone(q.y1)} />
            <Node
              x={333}
              y={105}
              id="Y1"
              label={"Y₁ " + q.y1}
              color={mint}
              dy={21}
            />
            <Wire
              d="M356 131V171H400"
              dash={forced}
              color={forced ? red : tone(q.yGate)}
              id="Y1"
            />
            {forced && (
              <T x={374} y={191} color={red}>
                Yg {q.yGate}
              </T>
            )}
            <Supply x={513} y={34} />
            <Mos x={513} y={66} p gate="φ" name="P₂" id="phi" on={!q.phi} />
            <Wire d="M513 98V123 M442 139V123H584V139 M442 203V220H584V203 M513 220V262" />
            <Dot x={513} y={123} />
            <Dot x={513} y={220} />
            <Mos x={442} y={171} on={!!q.yGate} id="Y1" />
            <Mos
              x={584}
              y={171}
              flip
              gate={"C " + q.c}
              on={!!q.c}
              id="C"
              onClick={click("c")}
            />
            <Mos x={513} y={294} name="Foot" gate="φ" on={q.phi} id="phi" />
            <Gnd x={513} y={326} />
            <Wire d="M513 105H592" color={tone(q.x2)} />
            <Dot x={513} y={105} />
            <Node
              x={566}
              y={105}
              id="X2"
              label={"X₂ " + q.x2}
              color={tone(q.x2)}
            />
            <g transform="translate(513 123) scale(.83)">
              <GroundCap x={0} y={0} id="X2" label="C₂" />
            </g>
            <Inv x={624} y={105} id="Y2" color={violet} />
            <Wire d="M656 105H694" color={tone(q.y2)} />
            <Node
              x={685}
              y={105}
              id="Y2"
              label={"Y₂ " + q.y2}
              color={violet}
              dx={-7}
              dy={22}
            />
            {p.keeper
              ? [
                  [229, 330, q.y1],
                  [583, 674, q.y2],
                ].map(([x, y, state]) => (
                  <Group key={x} id="PK">
                    <Supply x={x} y={29} />
                    <Mos x={x} y={61} p flip on={!state} />
                    <Wire
                      d={"M" + x + " 93V105 M" + (x + 42) + " 61H" + y + "V105"}
                      color={!state ? gold : dim}
                    />
                    <Dot x={x} y={105} />
                    <Dot x={y} y={105} />
                  </Group>
                ))
              : null}
            <Head x={313} y={247} color={mint}>
              Y₁ = A·B
            </Head>
            <Head x={313} y={279} color={violet}>
              Y₂ = A·B + C
            </Head>
            <T x={313} y={316} color={dim} size={13}>
              串联 → 反相 → 并联
            </T>
          </>
        );
      },
      probe: ({ x }) => {
        const a = r.at(x),
          c = p.vdd * p.cl;
        return [
          ["ABC", "" + a.a + a.b + a.c, "", "A"],
          ["Q₁", a.x1 * c, "C", "X1"],
          ["Y₁", a.y1, "", "Y1"],
          ["Q₂", a.x2 * c, "C", "X2"],
          ["Y₂", a.y2, "", "Y2"],
        ];
      },
    };
  },
};
