import {
  Dot,
  Wire,
  R,
  T,
  Mos,
  Gnd,
  Supply,
  Source,
  Group,
  Box,
} from "../../studio/svg";
import {
  type Ctx,
  type Graph,
  type Model,
  action,
  choice,
  toggle,
  slider,
  trace,
  blue,
  mint,
  gold,
  dim,
  red,
  violet,
  fmt,
} from "../../studio/types";
import { sharedLesson } from "../../analog/design";
import { grid, at, db, abs } from "../../spectral/math";
import { cmDefaults, commonFeedback } from "../../analog/opamp/local";
import {
  Readout,
  Triangle,
  Pin,
  adv,
  send,
  loading,
  outputCM,
  status,
  num,
  r,
  v,
  i,
  f,
  s,
} from "./shared";
import { StageCircuit } from "./Circuit";

type CM = ReturnType<typeof commonFeedback>;
const indexOf = (q: CM, ctx: Ctx) =>
  ctx.plot === "环路增益"
    ? q.t.length - 1
    : Math.min(q.t.length - 1, ctx.index);
const names = ["电阻", "源跟随器", "深三极区"];
function CMPath({ q, ctx }: { q: CM; ctx: Ctx }) {
  const j = indexOf(q, ctx),
    { p } = q;
  const closed = !!p.opCM && q.t[j] >= q.start,
    ink = closed ? (p.opPolarity ? red : mint) : dim;
  const nominal = q.o.folded ? q.o.ifold : q.o.id;
  const actual = closed ? nominal + q.corr[j] : nominal;
  return (
    <>
      <Wire d="M103 33H708M103 33V44M708 33V44" id="VDD" color={gold} />
      <Supply x={402} y={33} color={gold} />
      {[103, 708].map((x, k) => (
        <g key={x}>
          <Source x={x} y={76} id="opCmI" color={gold} />
          <Wire
            d={"M" + x + " 108V149"}
            color={gold}
            flow={q.valid ? nominal + p.opCmI : 0}
            id="opCmI"
          />
          <Wire
            d={"M" + x + " 149V244"}
            color={k ? blue : mint}
            flow={q.valid ? actual : 0}
            id="out"
          />
          <Dot x={x} y={149} id="out" color={k ? blue : mint} />
          <Wire
            d={"M" + x + " 149H" + (k ? 493 : 317)}
            color={k ? blue : mint}
            id="opDetector"
          />
          <T
            x={k ? 588 : 220}
            y={130}
            size={14}
            color={k ? blue : mint}
            id="out"
          >
            {k ? "vₒ−  " + v(q.b[j]) : "vₒ+  " + v(q.a[j])}
          </T>
          <T x={k ? 603 : 209} y={68} color={gold} size={12} id="opCmI">
            I₀ + ΔI
          </T>
          <Group id="opCmp">
            <path
              d={"M" + x + " 244l22 26 -22 26 -22 -26Z"}
              stroke={ink}
              strokeWidth={2}
              fill="#0c1724"
            />
            <path
              d={"M" + x + " 258v24m-6 -6l6 6 6 -6"}
              stroke={ink}
              strokeWidth={1.7}
              fill="none"
            />
            <T x={x} y={221} color={ink} size={12}>
              I₀ + u
            </T>
          </Group>
          <Gnd x={x} y={296} />
        </g>
      ))}
      <Box
        x={317}
        y={111}
        w={176}
        h={76}
        label={names[p.opDetector] + "检测"}
        sub={v(q.detected[j])}
        color={blue}
        id="opDetector"
      />
      <Wire d="M405 187V248H449" color={blue} id="opDetector" />
      <Triangle
        x={449}
        y={270}
        w={97}
        h={88}
        id="opCmp"
        label="g꜀"
        color={ink}
        invert={!!p.opPolarity}
      />
      <Wire d="M449 292H336" color={gold} id="CM" />
      <Pin
        x={336}
        y={292}
        left
        id="CM"
        text={"参考 " + v(q.reference)}
        color={gold}
      />
      <Wire d="M546 270H568" color={ink} id="opCM" />
      <Group
        id="opCM"
        title={p.opCM ? "断开共模环" : "接通共模环"}
        onClick={() => ctx.set({ opCM: 1 - p.opCM })}
      >
        <Dot x={568} y={270} color={ink} />
        <Dot x={596} y={270} color={ink} />
        <path
          d={closed ? "M568 270H596" : "M568 270l25 -15"}
          stroke={ink}
          strokeWidth={2.1}
          fill="none"
        />
        <rect x={556} y={230} width={52} height={51} fill="transparent" />
        <T x={582} y={234} size={12} color={ink}>
          {closed ? "闭合" : p.opCM ? "待闭合" : "断开"}
        </T>
      </Group>
      <Wire
        d="M596 270H686M625 270V339H161V270H125"
        dash
        color={ink}
        id="opCM"
      />
      <Dot x={625} y={270} color={ink} />
      <T x={405} y={369} size={13} color={ink} id="opCM">
        同向调节 u = {i(q.corr[j])} · 两端各有一条受控下拉
      </T>
      <T x={403} y={78} color={q.clamped[j] ? red : mint} bold id="out">
        vₒcm {v(q.avg[j])}　 vₒd {v(q.vod[j])}
      </T>
    </>
  );
}

function Detect({ q, ctx }: { q: CM; ctx: Ctx }) {
  const j = indexOf(q, ctx),
    p = q.p;
  const y = q.resistor ? 147 : 116;
  return (
    <>
      <Pin x={91} y={y} left id="out" text="vₒ+" color={mint} />
      <Pin x={718} y={y} id="out" text="vₒ−" />
      <T x={122} y={y - 24} color={mint} id="out">
        {v(q.a[j])}
      </T>
      <T x={684} y={y - 24} color={blue} id="out">
        {v(q.b[j])}
      </T>
      {q.resistor ? (
        <>
          <Wire d="M91 147H240M304 147H510M574 147H718" id="opSenseR" />
          <R x={272} y={147} horizontal id="opSenseR" label="R" />
          <R x={542} y={147} horizontal id="opSenseR" label="R" />
          <Dot x={406} y={147} id="opDetector" />
          <Wire d="M406 147V208" color={mint} id="opDetector" />
          <Pin
            x={406}
            y={208}
            text={"平均 " + v(q.detected[j])}
            id="opDetector"
            color={mint}
          />
          <T x={406} y={66} color={gold} id="opSenseR">
            差模半电路中每端额外并入 R = {r(p.opSenseR)}
          </T>
        </>
      ) : q.follower ? (
        <>
          <Wire d="M91 116H176M632 116H718" id="out" />
          {[218, 590].map((x, k) => (
            <g key={x}>
              <Supply x={x} y={49} />
              <Wire d={"M" + x + " 49V84"} />
              <Mos
                x={x}
                y={116}
                id="opFollower"
                on
                flip={!!k}
                name={k ? "M8" : "M7"}
              />
              <Wire d={"M" + x + " 148V190"} color={mint} id="opFollower" />
              <Dot x={x} y={168} color={mint} />
              <Source x={x} y={222} id="opFollowerI" />
              <Gnd x={x} y={254} />
            </g>
          ))}
          <Wire d="M218 168H278M342 168H466M530 168H590" id="opSenseR" />
          <R x={310} y={168} horizontal label="R" id="opSenseR" />
          <R x={498} y={168} horizontal label="R" id="opSenseR" />
          <Dot x={404} y={168} color={mint} />
          <Wire d="M404 168V211" color={mint} />
          <Pin
            x={404}
            y={211}
            text={v(q.detected[j])}
            color={mint}
            id="opDetector"
          />
          <T x={404} y={66} color={gold} id="opFollower">
            平均后减去 VGS
          </T>
          <T x={404} y={88} color={dim} size={12}>
            参考端作同样的电平移动
          </T>
        </>
      ) : (
        <>
          <Wire d="M91 116H214M594 116H718" id="out" />
          <Mos x={256} y={116} on name="M7" id="opTriode" />
          <Mos x={552} y={116} flip on name="M8" id="opTriode" />
          <Gnd x={256} y={148} />
          <Gnd x={552} y={148} />
          <Wire d="M256 84V67H552V84M404 67V48" id="opTriode" color={gold} />
          <Dot x={404} y={67} color={gold} />
          <T x={404} y={29} color={gold} id="opTriode">
            P · 固定 VDS {v(p.opTriode)}
          </T>
          <T x={404} y={196} color={mint} id="opSenseB">
            两路电流相加，再换算为等效平均电压
          </T>
          <T x={404} y={222} color={dim} id="opTriode">
            VDS 过大或栅压过低时，按实际工作区计算
          </T>
        </>
      )}
      <Readout
        x={125}
        y={318}
        label="每端差模电阻"
        value={r(q.diffR)}
        id="opSenseR"
      />
      <Readout
        x={359}
        y={318}
        label="检测时间常数"
        value={s(q.tauS)}
        color={blue}
        id="opSenseC"
      />
      <Readout
        x={582}
        y={318}
        label="最低检测电压"
        value={v(q.senseLow)}
        color={q.senseOK ? gold : red}
        id="opDetector"
      />
    </>
  );
}

export const cmfbLesson = sharedLesson({
  id: "op-cmfb",
  title: "共模反馈",
  group: "局部反馈",
  question: "让两端同时多流一点电流，再接通 CMFB。",
  initial: { topo: 1, mode: 0, ...cmDefaults },
  solve(values): Model {
    const q = commonFeedback(values),
      { p, o } = q;
    const x = grid(1, 1e11, 301),
      enabled = !!p.opCM;
    const mag = x.map((z) => (q.valid && p.opCmp ? db(abs(at(q.T, z))) : NaN));
    const g = {
      x: q.t,
      xUnit: "s",
      events: [0, q.start, q.span],
      cursor: q.span * 0.7,
      play: true,
      markers: enabled ? [{ x: q.start, label: "闭合", color: gold }] : [],
    };
    const plots: Graph[] = [
      {
        ...g,
        title: "两端与平均",
        unit: "V",
        lines: [
          trace("vₒ+", q.a, mint, "out"),
          trace("vₒ−", q.b, blue, "out"),
          trace("平均", q.avg, gold, "CM"),
          { ...trace("断环参照", q.open, dim, "opCM"), dash: true },
        ],
        markers: [...g.markers, { y: q.vref, label: "目标", color: mint }],
        caption:
          "先注入同向电流偏差，在总时窗的 30% 处尝试闭合共模环。超过饱和边界后只演示漂移到电源轨的趋势。",
      },
      {
        ...g,
        title: "差模与共模",
        unit: "V",
        lines: [
          trace("vₒd", q.vod, mint, "out"),
          trace("vₒcm", q.avg, gold, "CM"),
          trace("检测", q.detected, blue, "opDetector"),
        ],
        caption: "指定两侧反相差模量。触及电源轨时可用差模摆幅也会收窄。",
      },
      {
        ...g,
        title: "偏差与回调",
        unit: "A",
        lines: [
          trace(
            "外加偏差",
            q.t.map(() => p.opCmI),
            gold,
            "opCmI",
          ),
          trace("每端回调", q.corr, mint, "opCmp"),
        ],
      },
      {
        title: "环路增益",
        x,
        xUnit: "Hz",
        unit: "dB",
        cursor: q.loop.gx || p.opCmpF,
        log: true,
        lines: [trace("返回比", mag, violet, "opCmp")],
        markers: [
          { x: p.opCmpF, label: "比较级", key: "opCmpF" },
          { y: 0, label: "0 dB" },
        ],
        caption:
          "在目标共模附近断环分析。即使关闭开关，也可预看重新闭合后的局部稳定性。",
      },
    ];
    const good = q.valid && q.senseOK && !p.opPolarity && q.loop.stable;
    const state = !q.valid
      ? "无工作点"
      : !enabled
        ? "断开"
        : !q.senseOK
          ? "检测超界"
          : p.opPolarity
            ? "正反馈"
            : q.loop.status;
    return {
      model: "共模环 · 三节点",
      views: ["调节回路", "检测电路", "原运放"],
      width: 815,
      height: 396,
      diagram: (ctx) =>
        ctx.view === "检测电路" ? (
          <Detect q={q} ctx={ctx} />
        ) : ctx.view === "原运放" ? (
          <StageCircuit ctx={ctx} o={o} design={q.design} />
        ) : (
          <CMPath q={q} ctx={ctx} />
        ),
      actions: [
        action("断开", { opCM: 0 }, !enabled),
        action(
          "恢复负反馈",
          { opCM: 1, opPolarity: 0, opCmp: 25e-6, opCmpF: 5e6 },
          enabled && !p.opPolarity,
        ),
        action(
          "反向连接",
          { opCM: 1, opPolarity: 1 },
          enabled && !!p.opPolarity,
        ),
        action("提高环路增益", {
          opCM: 1,
          opPolarity: 0,
          opCmp: 300e-6,
          opCmpF: 0.5e6,
        }),
      ],
      metrics: [
        ["时窗末共模", q.valid ? q.avg.at(-1)! : null, "V", "CM"],
        ["目标偏差", q.valid ? q.excursion : null, "V", "opCmI"],
        ["共模环", state, "", "opCM", enabled ? status(good) : "warn"],
        [
          "局部 PM",
          q.valid && q.senseOK && !p.opPolarity ? q.loop.pm : null,
          "°",
          "opCmpF",
        ],
        ["末端差模", q.valid ? q.vod.at(-1)! : null, "V", "out"],
        ["半电路电阻", q.valid ? q.diffR : null, "Ω", "opSenseR"],
        ["检测极点", 1 / (2 * Math.PI * q.tauS), "Hz", "opSenseC"],
        ["每端共模电容", q.pinCap, "F", "CL"],
        ["已知功耗", q.valid ? q.power : null, "W", "opFollowerI"],
      ],
      controls: [
        choice("opDetector", "检测方式", names),
        toggle("opCM", "闭合共模反馈"),
        slider("opCmI", "每端电流偏差", -10e-6, 10e-6, "A", 0.01e-6),
        slider("opVod", "固定差模量", 0, 2, "V", 0.01, { focus: "out" }),
        outputCM(q.design),
        ...(q.resistor
          ? [
              slider("opSenseR", "检测电阻", 1e4, 1e9, "Ω", undefined, {
                log: true,
              }),
            ]
          : q.follower
            ? [
                slider("opFollower", "跟随器过驱动", 0.05, 0.6, "V", 0.01),
                slider("opFollowerI", "单侧偏置", 1e-6, 1e-4, "A", 1e-6),
              ]
            : [
                slider("opTriode", "检测 VDS", 0.005, 0.5, "V", 0.005),
                slider("opSenseB", "检测管 β", 0.00005, 0.005, "A/V²", 0.00001),
              ]),
        slider("opCmp", "回调跨导", 1e-6, 1e-3, "S", undefined, { log: true }),
        slider("opCmpF", "比较级极点", 1e4, 1e9, "Hz", undefined, {
          log: true,
        }),
        slider("opDuration", "观察时窗", 0.2e-6, 2e-3, "s", undefined, {
          log: true,
        }),
        slider("opSenseC", "检测电容", 1e-15, 1e-12, "F", undefined, {
          ...adv,
          log: true,
        }),
        toggle("crossLoad", "Cᴸ 跨两端", { ...adv, focus: "CL" }),
        loading(true),
        toggle("useCM", "共模取自带隙缓冲", { ...adv, focus: "CM" }),
      ],
      plots,
      probe: (ctx) => {
        const j = indexOf(q, ctx);
        return [
          ["差模", q.vod[j], "V", "out"],
          ["平均", q.avg[j], "V", "CM"],
          ["检测", q.detected[j], "V", "opDetector"],
          ["调节", q.corr[j], "A", "opCmp"],
        ];
      },
      warning: !o.valid
        ? o.reason
        : q.noCap
          ? "跨接电容不能承接共模电流，请加每端电容、打开寄生或使用有输入电容的检测器。"
          : !q.senseOK
            ? "目标超出检测电路余量，局部环路裕度无效。"
            : enabled && p.opPolarity
              ? "接成正反馈，共模偏差会被同向放大。"
              : enabled && !q.loop.stable
                ? "闭合后出现不稳定的共模极点。差模环路稳定不能保证共模环路稳定。"
                : q.transitioned
                  ? "以下按同一参数的全差分一级试算。单端主设计不接入这个共模环。"
                  : q.detectorLost
                    ? "部分时刻超出检测器可用范围。局部裕度只对应目标点。"
                    : q.clamped.some(Boolean)
                      ? "输出曾越过饱和区。边界外按受限电流积分到电源轨，不能外推小信号增益。"
                      : undefined,
      formula:
        "vₒcm = (vₒ+ + vₒ−) / 2　　Cₒ dvₒcm/dt = ΔI − u − (vₒcm − Vᵣ) / Rₒ",
      terms: {
        vₒcm: "CM",
        "vₒ+": "out",
        "vₒ−": "out",
        ΔI: "opCmI",
        u: "opCmp",
        Cₒ: "CL",
        Vᵣ: "CM",
      },
      steps: [
        "图中 I₀ 为平衡支流，ΔI 为两端同向偏差。输出平均值变大时，负反馈令每端下拉多吸收 u。补偿能力以每端可用电流为限。",
        q.resistor
          ? "等值电阻直接取平均。差模半电路多并一个 R，共模检测时间常数约 R C检测/2。"
          : q.follower
            ? "两只源跟随器隔离输出电阻，平均值减去 VGS。参考端同样下移。电流源还需 0.12 V 压降，已知功耗多计两路跟随器电流。"
            : "固定两管漏源电压，三极区电流相加。IΣ/(2βVDS)+Vₜₕ+VDS/2 给出平均值，离开三极区后切换平方律。检测阻抗约 " +
              r(q.triResistance) +
              "。",
        "差模量独立固定为 " +
          v(p.opVod) +
          "，只在触轨时限幅。检测器输入负载另计。跨端电容在共模下两端等电位，因此不计入每端共模电容。",
        "局部 T(s) = ±g꜀Rₒ / [(1+sτₒ)(1+sτ检测)(1+sτ比较)]。输出时间常数 " +
          s(q.tauO) +
          "，检测 " +
          s(q.tauS) +
          "。共模电阻取单端 Rₒ 的近似。",
        "以隐式中点法积分共模与两级检测状态。所列功耗不含比较器和控制源的未知偏置。",
      ],
      links: [
        send(
          "回看全差分级",
          "op-ota",
          { topo: q.design.topo },
          "保留原有负载与偏置。此处局部环路单独评估。",
        ),
        send("12 基准来源", "ref-bias"),
      ],
      insight: "选择检测方式时，同时检查差模负载、检测余量和共模相位裕度。",
    };
  },
});
