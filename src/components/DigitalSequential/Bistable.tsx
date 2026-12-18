import {
  type Lesson,
  type Ctx,
  type Transfer,
  action,
  slider,
  blue,
  mint,
  gold,
  red,
  dim,
  violet,
  fmt,
  grid,
} from "../../studio/types";
import {
  T,
  Wire,
  Mos,
  Supply,
  Gnd,
  Group,
  Dot,
  Source,
  R,
} from "../../studio/svg";
import {
  pairDefaults,
  pairOperating,
  regenerate,
  devicePair,
} from "../../digital/sequential/regeneration";
import { ps, ns, fF } from "../../digital/sequential/time";
import {
  Head,
  Node,
  GroundCap,
  vColor,
  vv,
  sec,
  line,
  mark,
  send,
  volts,
  MiniTable,
} from "./shared";

const phase = "相平面 · 拖初值";
export const bistable: Lesson = {
  id: "bistable",
  title: "双稳态再生",
  group: "保存一位",
  question: "拖两个节点的初值，看哪一侧先升高。",
  initial: pairDefaults,
  presets: [{}, { q0: 0.59, qb0: 0.61 }],
  adjust(p, e) {
    const q = { ...p, ...e };
    if ("vdd" in e) {
      if (!("q0" in e)) q.q0 = (p.q0 * e.vdd) / p.vdd;
      if (!("qb0" in e)) q.qb0 = (p.qb0 * e.vdd) / p.vdd;
    }
    return q;
  },
  solve(p) {
    const r = regenerate(p),
      op = pairOperating(p),
      m = op.saddle;
    const v = p.vdd,
      mid = v / 2,
      iLast = r.x.length - 1,
      q = r.q[iLast],
      qb = r.qb[iLast];
    const small = m && Math.abs(m.gm - m.go) > 0;
    const crossings = op.points.flatMap((a) => [a.q, NaN]);
    const yCross = op.points.flatMap((a) => [a.qb, NaN]);
    const currents = r.x.map((_, i) => r.at(i));
    const ix = (ctx: Ctx) =>
      ctx.plot === phase ? 0 : Math.min(ctx.index, iLast);
    const focus = (i: number, second: boolean): Transfer => ({
      target: "inverter",
      values: {
        ...devicePair(p, second),
        cl: p.cl * (second ? p.ratio : 1),
        gl: p.leak / v,
        body: 0,
        mismatch: 0,
        topo: 3,
        probe: 1,
        vin: second ? r.q[i] : r.qb[i],
        y0: second ? r.qb[i] : r.q[i],
      },
      note:
        "复制 I" +
        (second ? 2 : 1) +
        " 的两只管、节点电容和当前输入输出，查看对应 VTC。",
    });
    const presets = [0.01, -0.01, 0];
    const initial = (a: number) => ({
      q0: mid + a,
      qb0: mid - a,
      pulseQ: 0,
      pulseB: 0,
    });
    const patched = !!(p.lambda || p.mismatch || p.leak || p.ratio !== 1);
    return {
      model: "长沟道 CMOS · 双节点 KCL",
      metrics: [
        ["再生时间常数", op.tau, "s", "Q"],
        ["相差十倍", op.decade, "s", "QB"],
        ["I₁ 总跨导", m?.gm ?? null, "S", "I1"],
        ["I₁ 输出电导", m?.go ?? null, "S", "I1"],
        ["Q 终值", q, "V", "Q"],
        ["QB 终值", qb, "V", "QB"],
        ["直流交点", op.points.length],
        ["CQB", p.cl * p.ratio, "F", "QB"],
      ],
      actions: presets.map((a) =>
        action(
          [mid + a, mid - a]
            .map((n) => String(Number(n.toFixed(3))))
            .join(" / "),
          initial(a),
          !p.pulseQ &&
            !p.pulseB &&
            Math.abs(p.q0 - mid - a) < 1e-10 &&
            Math.abs(p.qb0 - mid + a) < 1e-10,
        ),
      ),
      links: [
        send(
          "复制到反相器",
          "inverter",
          focus(0, false).values,
          "复制 I₁ 器件和两端初值。也可点击图中 I₁ 或 I₂ 复制游标处的工作点。",
        ),
        send(
          "传给一位存储",
          "one-bit",
          devicePair(p),
          "沿用 I₁ 的 CMOS 参数，比较浮置节点、DRAM、SRAM。",
        ),
        send(
          "微差模感放",
          "mem-sense",
          {
            vdd: v,
            cl: p.cl,
            gm: m?.gm ?? 0,
            go: m?.go ?? 0,
            vdiff: p.q0 - p.qb0,
            vcm: (p.q0 + p.qb0) / 2,
          },
          "复制初始差模、共模和 I₁ 的小信号参数。",
        ),
      ],
      extras: ({ set }) => (
        <div className="st-inline">
          <button onClick={() => set(initial(0.0005))}>1 mV</button>
          <button onClick={() => set(initial(0.005))}>10 mV</button>
          <button onClick={() => set({ ...initial(0), pulseQ: 1e-6 })}>
            扰动 Q
          </button>
        </div>
      ),
      controls: [
        slider("q0", "Q 初值", 0, v, "V", 0.001, {
          group: "初始电压",
          focus: "Q",
        }),
        slider("qb0", "QB 初值", 0, v, "V", 0.001, { focus: "QB" }),
        sec("duration", "观察时长", 100 * ps, 10 * ns, {}, 10 * ps),
        slider("pulseQ", "注入 Q", -10e-6, 10e-6, "A", 0.1e-6, {
          group: "短脉冲",
          focus: "IQ",
        }),
        slider("pulseB", "注入 QB", -10e-6, 10e-6, "A", 0.1e-6, {
          focus: "IB",
        }),
        sec("start", "起点", 0, p.duration),
        sec("width", "宽度", ps, 250 * ps),
        slider("mismatch", "I₁ βn 相对偏差", -0.3, 0.3, "", 0.005, {
          group: "非理想项",
          focus: "I1",
        }),
        slider("leak", "满幅漏电", 0, 1e-6, "A", 1e-9, {
          focus: "leak",
          hint: "用两只对地电阻等效，电流随节点电压减小。",
        }),
        slider("lambda", "沟道调制 λ", 0, 0.4, "V⁻¹", 0.005, { focus: "I2" }),
        slider("ratio", "CQB / CQ", 0.4, 3, "倍", 0.05, { focus: "QB" }),
        slider("cl", "节点 CQ", fF, Math.max(150 * fF, p.cl), "F", fF, {
          advanced: true,
          group: "器件参数",
          focus: "Q",
        }),
        slider("vdd", "电源 VDD", 0.6, 3.3, "V", 0.01, { advanced: true }),
        slider("vt", "NMOS 阈值", 0.05, 1.2, "V", 0.01, { advanced: true }),
        slider("vtp", "PMOS 阈值幅值", 0.05, 1.2, "V", 0.01, {
          advanced: true,
        }),
        slider("bn", "βn", 10e-6, Math.max(2e-3, p.bn), "A/V²", 5e-6, {
          advanced: true,
        }),
        slider("bp", "βp", 10e-6, Math.max(2e-3, p.bp), "A/V²", 5e-6, {
          advanced: true,
        }),
      ],
      warning:
        r.stop ||
        (!m
          ? "这组器件没有可确认的孤立差模不稳定交点。请查看 VTC。"
          : undefined),
      formula: patched
        ? "Cᵢ dVᵢ/dt = Iₚ − Iₙ − I漏 + I注    τ = 1 / λ正"
        : "Cᵢ dVᵢ/dt = Iₚ − Iₙ + I注    τ = C / ( gm − go )",
      terms: {
        Cᵢ: "Q",
        Iₚ: "I1",
        Iₙ: "I1",
        I注: "IQ",
        I漏: "leak",
        gm: "I1",
        go: "I1",
        λ正: "I2",
        τ: "QB",
      },
      steps: [
        "I₁ 读 QB、驱动 Q，I₂ 读 Q、驱动 QB。两边各有一只对地电容。点击反相器可复制到第 5 章。",
        "静态交点同时满足两条 KCL。双饱和时保留反相器过渡段的区间解。用四阶积分逐步更新两节点，并在电流脉冲的两端切段。",
        small && m
          ? "在 (" +
            vv(m.q) +
            ", " +
            vv(m.qb) +
            ") 附近，I₁ 的 gm = " +
            fmt(m.gm, "S") +
            "，go = " +
            fmt(m.go, "S") +
            "。"
          : "未找到可线性化的不稳定交点。",
        patched
          ? "失配会移动平衡点。漏电和 λ 改变小信号导纳，电容不对称则改变两个节点反应的快慢。此处用两条 KCL 线性化的正特征值求 τ。"
          : "两侧相同时，小差模满足 dδ/dt = (gm − go)δ / C。无扰动的理想对称平衡不自行翻转。",
        op.decade
          ? "到达相同小差模时，初值放大十倍可提早 τ ln 10 ≈ " +
            fmt(op.decade, "s") +
            "。大信号阶段改看实际积分。"
          : "当前参数下不外推指数再生。",
      ],
      insight:
        "微小失衡会被两次反相放大。增大节点电容能减小同一电荷扰动，也延长再生时间。",
      details: () => (
        <MiniTable
          labels={["Q", "QB", "差模方向", "KCL 残差"]}
          rows={op.points.map((pt) => [
            vv(pt.q),
            vv(pt.qb),
            pt.lambda > 0 ? "不稳定" : "稳定",
            fmt(pt.residual, "A"),
          ])}
        />
      ),
      plots: [
        volts("再生", r.x, [line("Q", r.q, blue), line("QB", r.qb, gold)], {
          events: [
            p.start,
            p.start + p.width,
            ...[1, 2, 4, 6, 8].map((k) => k * (op.tau ?? ns)),
          ].filter((t) => t < r.x[iLast]),
          cursor: 0.35 * ns,
          markers:
            p.pulseQ || p.pulseB
              ? [
                  mark(p.start, "注入", mint, "start"),
                  mark(p.start + p.width, "结束", dim),
                ]
              : [],
          yMin: 0,
          yMax: v * 1.04,
        }),
        {
          title: phase,
          x: grid(0, v, 401),
          unit: "V",
          xUnit: "V",
          yMin: 0,
          yMax: v,
          legend: false,
          plane: {
            axes: ["Q", "QB"],
            readings: [
              ["初始 Q", p.q0, "V"],
              ["初始 QB", p.qb0, "V"],
            ],
          },
          cursor: p.q0,
          keyboardY: p.qb0,
          lines: [
            { ...line("初值", [p.qb0], mint, "Q"), x: [p.q0], dots: true },
            { ...line("交点", yCross, red, "Q"), x: crossings, dots: true },
            { ...line("轨迹", r.qb, mint, "Q"), x: r.q },
            { ...line("I₁", op.first.vin, blue, "I1"), x: op.first.vout },
            { ...line("I₂", op.second.vout, gold, "I2"), x: op.second.vin },
          ],
          caption: "拖动设定 Q、QB 初值。绿线是再生轨迹，红点是平衡点。",
          pick: (x, y) => ({
            q0: Math.round(x * 1000) / 1000,
            qb0: Math.round(y * 1000) / 1000,
          }),
        },
        volts(
          "支路电流",
          r.x,
          [
            line(
              "I₁ p",
              currents.map((j) => j.one.up.i),
              gold,
              "I1",
            ),
            line(
              "I₁ n",
              currents.map((j) => j.one.n.i),
              blue,
              "I1",
            ),
            line(
              "I₂ p",
              currents.map((j) => j.two.up.i),
              violet,
              "I2",
            ),
            line(
              "I₂ n",
              currents.map((j) => j.two.n.i),
              mint,
              "I2",
            ),
          ],
          { unit: "A", cursor: 0.35 * ns },
        ),
      ],
      height: 324,
      probe: (ctx) => {
        const i = ix(ctx);
        return [
          ["Q", r.q[i], "V", "Q"],
          ["QB", r.qb[i], "V", "QB"],
          ["δ", r.q[i] - r.qb[i], "V", "Q"],
          ["I₁ 净流入", currents[i].one.net + currents[i].iq, "A", "I1"],
          ["I₂ 净流入", currents[i].two.net + currents[i].ib, "A", "I2"],
        ];
      },
      diagram: (ctx) => {
        const i = ix(ctx),
          c = currents[i],
          q = r.q[i],
          qb = r.qb[i],
          col = vColor(q, v),
          cob = vColor(qb, v);
        return (
          <>
            <Wire
              d="M239 160H323V296H556V160 M556 98V222 M523 98H556 M523 222H556"
              color={col}
              id="Q"
            />
            <Wire
              d="M481 160H397V22H164V160 M164 98V222 M164 98H197 M164 222H197"
              color={cob}
              id="QB"
            />
            <Wire d="M164 160H62 M556 160H658" color={dim} id="leak" />
            <Dot x={164} y={160} color={cob} />
            <Dot x={556} y={160} color={col} />
            {[false, true].map((other, j) => {
              const x = other ? 481 : 239,
                a = other ? c.two : c.one,
                s = "I" + (j + 1);
              return (
                <Group
                  key={j}
                  id={s}
                  onClick={() => ctx.send(focus(i, other))}
                  title={"复制 " + s + " 的当前工作点到反相器实验"}
                >
                  <rect
                    x={x - (other ? 40 : 58)}
                    y={54}
                    width={98}
                    height={217}
                    fill="transparent"
                    stroke="none"
                  />
                  <Supply x={x} y={66} />
                  <Mos
                    x={x}
                    y={98}
                    p
                    flip={other}
                    on={a.up.u > 0}
                    current={a.up.i}
                    name="P"
                    body="VDD"
                  />
                  <Wire d={"M" + x + " 130V190"} />
                  <Dot x={x} y={160} />
                  <Mos
                    x={x}
                    y={222}
                    flip={other}
                    on={a.n.u > 0}
                    current={a.n.i}
                    name="N"
                    body="GND"
                  />
                  <Gnd x={x} y={254} />
                  <Head x={other ? 524 : 196} y={135} color={j ? gold : blue}>
                    {s} ↗
                  </Head>
                </Group>
              );
            })}
            <Node x={323} y={160} id="Q" label="Q" color={col} dy={-19} />
            <Node x={397} y={160} id="QB" label="QB" color={cob} dy={23} />
            <T x={323} y={120} color={col} size={13}>
              {vv(q)}
            </T>
            <T x={388} y={203} color={cob} size={13}>
              {vv(qb)}
            </T>
            <Dot x={292} y={160} />
            <GroundCap x={292} y={160} id="Q" label="" color={blue} />
            <Dot x={428} y={160} />
            <GroundCap x={428} y={160} id="QB" label="" color={gold} />
            <T x={292} y={254} color={blue}>
              CQ
            </T>
            <T x={428} y={254} color={gold}>
              CQB
            </T>
            {[false, true].map((other, j) => {
              const x = other ? 658 : 62,
                id = other ? "IQ" : "IB",
                v = other ? c.iq : c.ib,
                xr = other ? 598 : 122;
              return (
                <g key={j}>
                  <Source
                    x={x}
                    y={192}
                    id={id}
                    up={v >= 0}
                    color={v ? mint : dim}
                  />
                  <Gnd x={x} y={224} />
                  <T x={x} y={136} size={13} color={v ? mint : dim} id={id}>
                    {other ? "I(Q)" : "I(QB)"}
                  </T>
                  <T x={x} y={255} size={12} color={dim}>
                    {fmt(v, "A", 3)}
                  </T>
                  {p.leak > 0 && (
                    <>
                      <Dot x={xr} y={160} />
                      <R x={xr} y={192} id="leak" />
                      <Gnd x={xr} y={224} />
                      <T x={xr} y={142} size={12} color={dim}>
                        漏
                      </T>
                    </>
                  )}
                </g>
              );
            })}
          </>
        );
      },
    };
  },
};
