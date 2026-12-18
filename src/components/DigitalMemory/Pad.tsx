import {
  T,
  Dot,
  Wire,
  Group,
  Cap,
  Mos,
  Gnd,
  Supply,
  Inv,
  R,
} from "../../studio/svg";
import {
  blue,
  mint,
  gold,
  dim,
  violet,
  fmt,
  choice,
  action,
  slider,
  trace,
  type Ctx,
  type Lesson,
  type Graph,
} from "../../studio/types";
import {
  pad,
  hbm,
  ttl,
  padDefaults,
  ttlDefaults,
  corners,
} from "../../digital/memory/io";
import { times, linear, digital } from "../../digital/memory/numeric";
import { cmosDC, branches } from "../../digital/front/dc";
import { adv, Switch, volts } from "./symbols";

function ClampDiode({
  x,
  y,
  on,
  current,
  id,
}: {
  x: number;
  y: number;
  on: boolean;
  current: number;
  id: string;
}) {
  const c = on ? mint : dim;
  return (
    <Group
      id={id}
      title={id === "D+" ? "阳极 PAD，阴极 VDD" : "阳极 GND，阴极 PAD"}
    >
      <g transform={"translate(" + x + " " + y + ")"}>
        <Wire d="M0 33V11M0 -11V-33" color={c} flow={on ? current : 0} />
        <path
          d="M-11 11H11L0 -10ZM-12 -10H12"
          fill={on ? "#115450" : "none"}
          stroke={c}
          strokeWidth={2}
        />
        <T x={26} y={0} color={c}>
          {id}
        </T>
      </g>
    </Group>
  );
}
function PadFigure({ ctx }: { ctx: Ctx }) {
  const { p } = ctx,
    esd = !!p.esd,
    t = ctx.x;
  const a = hbm(p),
    b = pad(p),
    pulse = b.sample(t),
    strike = a.sample(t);
  const hi = esd && a.upper,
    lo = esd && a.lower,
    i = esd ? strike.i : pulse.i,
    v = esd ? strike.pad : pulse.pad;
  const rail = esd ? strike.vdd : p.vdd;
  return (
    <>
      <Wire d="M221 56V34H677V116M221 244V267H677V180" id="rail" />
      <Supply
        x={388}
        y={34}
        label={(esd && p.rail ? "浮动 rail " : "VDD ") + volts(rail)}
        id="VDD"
        color={gold}
      />
      <Gnd x={388} y={267} />
      <Wire
        d="M221 122V178"
        id="PAD"
        color={esd ? (hi || lo ? mint : dim) : blue}
      />
      <ClampDiode x={221} y={89} on={hi} current={i} id="D+" />
      <ClampDiode x={221} y={211} on={lo} current={-i} id="D−" />
      <Dot x={221} y={150} color={blue} id="PAD" />
      <T x={221} y={131} anchor="end" color={blue} bold id="PAD">
        PAD {volts(v)}　
      </T>
      {esd ? (
        <>
          <Cap x={43} y={195} id="HBM" color={gold} />
          <Wire d="M43 163V150H79" color={gold} id="HBM" />
          <Gnd x={43} y={227} />
          <Switch x={90} y={150} closed horizontal id="HBM" />
          <Wire d="M101 150H119" color={gold} />
          <R x={151} y={150} horizontal label="" id="HBM" />
          <Wire d="M183 150H221" id="HBM" color={i ? gold : dim} flow={i} />
          <T x={151} y={173} size={13} id="HBM">
            {fmt(p.rh, "Ω")}
          </T>
          <T x={70} y={198} anchor="start" color={gold} id="HBM">
            {fmt(p.ch, "F")}
          </T>
          <T x={100} y={43} color={dim}>
            HBM 储能端
          </T>
          <T x={100} y={72} color={gold} size={18}>
            {volts(strike.cap)}
          </T>
          <T x={100} y={102} color={mint}>
            {fmt(strike.i, "A")}
          </T>
        </>
      ) : (
        <>
          <g transform="translate(49 191)">
            <circle r={21} fill="none" stroke={blue} strokeWidth={1.8} />
            <Wire d="M-13 7H-6V-7H6V7H13" color={blue} />
          </g>
          <Wire d="M49 212V228M49 170V150H103" color={blue} />
          <Gnd x={49} y={228} />
          <R x={135} y={150} horizontal id="src" />
          <Wire d="M167 150H221" id="src" color={blue} flow={i} />
          <T x={135} y={175} id="src" size={13}>
            Rsrc
          </T>
          <T x={81} y={46} color={dim}>
            外部脉冲
          </T>
          <T x={81} y={75} color={blue} size={18}>
            {volts(pulse.src)}
          </T>
          <T x={81} y={104} color={mint}>
            {fmt(i, "A")}
          </T>
        </>
      )}
      <Wire d="M221 150H260" id="PAD" color={blue} flow={esd ? 0 : i} />
      {p.rp ? (
        <R x={292} y={150} horizontal id="Rp" />
      ) : (
        <Wire d="M260 150H324" id="Rp" />
      )}
      <T x={292} y={125} size={13} id="Rp">
        {p.rp ? fmt(p.rp, "Ω") : "直连"}
      </T>
      <Wire d="M324 150H385M354 150V176" color={esd ? dim : mint} id="IN" />
      <Dot x={354} y={150} color={esd ? dim : mint} />
      <Cap x={354} y={208} label="Cin" color={esd ? dim : mint} id="IN" />
      <Wire d="M354 240V267" />
      <Dot x={354} y={267} />
      <Inv x={417} y={150} label="Core" color={esd ? dim : blue} id="core" />
      <Wire d="M449 150H476" />
      <T x={476} y={130} size={13} id="core">
        {esd
          ? "—"
          : digital(pulse.gate, p.vdd) === "X"
            ? "X"
            : Number(pulse.gate <= p.vdd * 0.3)}
      </T>
      <T x={397} y={80} color={esd ? dim : mint} id="IN">
        {esd ? "忽略栅电容负载" : "栅极 " + volts(pulse.gate)}
      </T>
      <Wire d="M537 34V59M537 123V177M537 241V267M537 150H561" id="detector" />
      <R x={537} y={91} id="detector" label="R" />
      <Cap x={537} y={209} id="detector" label="C" />
      <Dot x={537} y={34} />
      <Dot x={537} y={150} />
      <Dot x={537} y={267} />
      <Inv x={593} y={150} id="detector" />
      <Wire d="M625 150H635V148" id="clamp" />
      <Mos x={677} y={148} id="clamp" on={false} />
      <T x={613} y={56} color={dim} size={13}>
        RC 电源钳位
      </T>
      <T x={613} y={228} color={dim} size={12}>
        触发示意
      </T>
      {esd && !!p.rail && (
        <>
          <Wire d="M292 34V41" id="rail" />
          <g transform="translate(292 62) scale(.65)">
            <Cap x={0} y={0} id="rail" />
            <Gnd x={0} y={32} />
          </g>
          <T x={307} y={61} size={12} anchor="start" id="rail">
            Cr
          </T>
        </>
      )}
    </>
  );
}
export const padLesson: Lesson = {
  id: "io-pad",
  title: "输入与保护",
  group: "输入接口",
  question: "提高串联电阻，门极还来得及充电吗？",
  initial: { ...padDefaults },
  presets: [{ rp: 0 }, { rp: 5000 }],
  solve(p): import("../../studio/types").Model {
    const m = pad(p),
      b = hbm(p),
      esd = !!p.esd;
    const tx = times(
      linear(0, p.width + 6 * m.tau, 301),
      linear(0, Math.min(p.width, 6 * m.tau), 100),
      [p.width * (1 - 1e-8), p.width],
    );
    const ts = linear(0, 6 * b.tau, 241),
      s = ts.map(b.sample),
      v = tx.map(m.sample);
    const clamped = b.lower || b.upper;
    const base = { xUnit: "s", play: true };
    const normal = {
      ...base,
      x: tx,
      cursor: Math.min(p.width * 0.5, m.tau),
      events: [p.width],
      markers: [{ x: p.width, label: "下降沿" }],
    };
    const shock = {
      ...base,
      x: ts,
      cursor: 0,
      events: [b.tau, 3 * b.tau],
      markers: clamped ? [{ x: b.tau, label: "τ" }] : [],
    };
    const plots: Graph[] = esd
      ? [
          {
            ...shock,
            title: "放电电流",
            unit: "A",
            lines: [
              trace(
                "IHBM",
                s.map((v) => v.i),
                mint,
                "HBM",
              ),
            ],
          },
          {
            ...shock,
            title: "PAD 与电源",
            unit: "V",
            lines: [
              trace(
                "PAD",
                s.map((v) => v.pad),
                blue,
              ),
              trace(
                "VDD",
                s.map((v) => v.vdd),
                gold,
              ),
            ],
          },
          {
            ...shock,
            title: "储能端",
            unit: "V",
            lines: [
              trace(
                "VC",
                s.map((v) => v.cap),
                gold,
                "HBM",
              ),
            ],
          },
        ]
      : [
          {
            ...normal,
            title: "输入电平",
            unit: "V",
            lines: [
              {
                ...trace(
                  "外部",
                  v.map((z) => z.src),
                  gold,
                  "src",
                ),
                step: true,
              },
              trace(
                "PAD",
                v.map((z) => z.pad),
                blue,
              ),
              trace(
                "栅极",
                v.map((z) => z.gate),
                mint,
                "IN",
              ),
            ],
          },
          {
            ...normal,
            title: "充放电流",
            unit: "A",
            lines: [
              trace(
                "Iin",
                v.map((z) => z.i),
                mint,
                "IN",
              ),
            ],
          },
        ];
    return {
      model: esd ? "HBM · 恒压降" : "Rsrc + Rp · 脉冲 RC",
      actions: [
        {
          label: "正常输入",
          set: { esd: 0 },
          plot: "输入电平",
          cursor: 0,
          active: !esd,
        },
        {
          label: "+2 kV",
          set: { esd: 1, initial: 2000 },
          plot: "放电电流",
          cursor: 0,
          active: esd && p.initial === 2000,
        },
        {
          label: "−2 kV",
          set: { esd: 1, initial: -2000 },
          plot: "放电电流",
          cursor: 0,
          active: esd && p.initial === -2000,
        },
      ],
      metrics: esd
        ? [
            ["初始 PAD", b.clamp, "V", "PAD"],
            ["初始电流", b.initial, "A", "HBM"],
            ["放电 τ", clamped ? b.tau : "未钳位", "s", "HBM"],
            ["初始储能", b.energy, "J", "HBM"],
            [
              "导通支路",
              b.upper ? "上二极管" : b.lower ? "下二极管" : "无",
              "",
              b.upper ? "D+" : "D−",
            ],
          ]
        : [
            ["输入时间常数", m.tau, "s", "IN"],
            ["10–90% 上升", m.reached ? m.rise : "未达 90%", "s", "IN"],
            ["栅极峰值", m.peak, "V", "IN"],
            ["初始电流", v[0].i, "A", "src"],
            ["阶跃 10–90%", m.rise, "s", "IN"],
          ],
      warning: esd
        ? "HBM 仅演示保护通路，无法判定器件击穿、电流密度或 ESD 认证。"
        : !m.reached
          ? "脉冲结束前未升到 90%，请增加脉宽或减小 RC。"
          : undefined,
      controls: esd
        ? [
            slider("initial", "人体初压", -3000, 3000, "V", 1, {
              focus: "HBM",
            }),
            choice("rail", "电源", ["刚性", "未供电"], { focus: "rail" }),
            ...(p.rail
              ? [
                  slider("cr", "电源电容", 100e-12, 5e-9, "F", 1e-10, {
                    focus: "rail",
                  }),
                ]
              : []),
            slider("ch", "人体电容", 20e-12, 500e-12, "F", 1e-11, {
              focus: "HBM",
            }),
            slider("rh", "放电电阻", 500, 5000, "Ω", 100, { focus: "HBM" }),
          ]
        : [
            slider("rp", "串联保护 Rp", 0, 10000, "Ω", 50, { focus: "Rp" }),
            slider("cin", "门极电容 Cin", 5e-15, 150e-15, "F", 1e-15, {
              focus: "IN",
            }),
            slider("width", "高电平脉宽", 1e-12, 5e-9, "s", 1e-12, {
              log: true,
              focus: "src",
            }),
            slider("rsrc", "源电阻 Rsrc", 10, 1000, "Ω", 10, { focus: "src" }),
            slider("vdd", "核心 VDD", 0.9, 1.8, "V", 0.05, { focus: "VDD" }),
          ],
      extras: esd
        ? (ctx) => (
            <div className="st-inline">
              <button type="button" onClick={() => ctx.set({ initial: 0 })}>
                未达钳位
              </button>
              <button
                type="button"
                onClick={() => ctx.set({ rail: 1, initial: 2000 })}
              >
                浮动电源
              </button>
            </div>
          )
        : undefined,
      plots,
      diagram: (ctx) => <PadFigure ctx={ctx} />,
      probe: (ctx) => {
        const e = b.sample(ctx.x),
          n = m.sample(ctx.x);
        return esd
          ? [
              ["PAD", e.pad, "V", "PAD"],
              ["电流", e.i, "A", "HBM"],
              ["电源", e.vdd, "V", "rail"],
            ]
          : [
              ["PAD", n.pad, "V", "PAD"],
              ["栅极", n.gate, "V", "IN"],
              ["电流", n.i, "A", "src"],
            ];
      },
      formula: esd
        ? p.rail && b.upper
          ? "Ceq = CH Cr / (CH + Cr)     ΔQ = Ceq (V₀ − 0.7) (1 − exp(−t/τ))"
          : clamped
            ? "VC = V钳 + (V₀ − V钳) exp(−t / RH CH)"
            : "−0.7 V ≤ PAD ≤ VDD + 0.7 V     I钳 = 0"
        : "τ = (Rsrc + Rp) Cin     t10–90 = ln(9) τ",
      terms: {
        Rsrc: "src",
        Rp: "Rp",
        Cin: "IN",
        V钳: "PAD",
        RH: "HBM",
        CH: "HBM",
        Cr: "rail",
        PAD: "PAD",
        VDD: "VDD",
      },
      steps: esd
        ? [
            "人体电容串联 RH 接到 PAD，GND 为返回端。上管阳极接 PAD、阴极接 VDD，下管阳极接 GND、阴极接 PAD。未超过正向 0.7 V 时不放电。",
            "正脉冲走上管，负脉冲走下管。电流正方向从人体电容流向 PAD，初始电流 " +
              fmt(b.initial, "A") +
              "，初储能 " +
              fmt(b.energy, "J") +
              "。",
            "刚性供电时 VC 向钳位电压指数衰减。未供电时上管向 Cr 充电，CH 与 Cr 的差模电容决定速度，两个电容的总电荷保持。",
            "检测电阻和电容产生延后节点。快速正脉冲可令反相器短时输出高，打开独立跨电源放电管。触发链仅画拓扑，数值模型未计其电流、连线电感与门极负载。",
          ]
        : [
            "静态绝缘栅电流近似为零，脉冲边沿仍需经 Rsrc 与 Rp 给 Cin 充电。",
            "上升段电压按 1 − exp(−t/τ) 恢复，下降段从实际峰值 " +
              volts(m.peak) +
              " 开始按指数放电。",
            "阶跃的 10–90% 时间是 " +
              fmt(m.rise, "s") +
              "。若高脉宽太短，实际波形可能达不到 90%。后级反相器按 0.3 / 0.7 VDD 判定，过渡区标 X。",
          ],
      insight: esd
        ? "浮动电源会被抬高。只看到 PAD 受二极管限制，不能据此断定核心安全。"
        : "串联电阻减小初始充电电流，也会让输入更慢。正常信号下两只钳位二极管都截止。",
    };
  },
};
export const ttlLesson: Lesson = {
  id: "io-ttl",
  title: "TTL 电平匹配",
  group: "输入接口",
  question: "拖动 VM，找出同时满足两端边界的尺寸。",
  initial: { ...ttlDefaults },
  presets: [{ vm: 2.5 }, { vm: 1.4 }],
  solve(p) {
    const m = ttl(p),
      dc = m.dc,
      v = m.sweep,
      corner = corners[p.corner];
    const point = (ctx: Ctx) => {
      const out = cmosDC(m.model, ctx.x);
      const j = branches(m.model, ctx.x, out.value);
      return { out, j };
    };
    return {
      model: "5 V · 平方律 VTC",
      actions: [
        action("VM = 1.4 V", { vm: 1.4, corner: 0 }),
        action("对称阈值", { vm: 2.5, corner: 0 }),
        action("慢 n / 快 p", { corner: 4 }),
      ],
      metrics: [
        ["Wn / Wp", m.width, "", "N"],
        ["识别", m.pass ? "满足" : "不满足", "", "IN", m.pass ? "ok" : "bad"],
        ["VIL", dc.vil, "V", "N"],
        ["VIH", dc.vih, "V", "P"],
        ["r（TT）", m.r, "", "N"],
        ["βn / βp（TT）", m.ratio, "", "P"],
        ["实际 VM", dc.vm, "V", "OUT"],
        ["低端余量", m.marginL, "V", "IN"],
        ["高端余量", m.marginH, "V", "IN"],
      ],
      controls: [
        slider("vm", "目标 VM", 1.1, 3.9, "V", 0.01, { focus: "OUT" }),
        slider("mu", "μn / μp", 1, 6, "", 0.1, { focus: "N" }),
        choice("corner", "教学角", corners, {
          group: "教学工艺角",
          focus: "P",
        }),
        slider("spread", "迁移率变化率", 0, 0.5, "", 0.01, {
          focus: "N",
          disabled: p.corner === 0,
        }),
        slider("shift", "阈值偏移量", 0, 0.4, "V", 0.01, {
          focus: "P",
          disabled: p.corner === 0,
        }),
        slider("low", "发送低电平上限", 0, 1.3, "V", 0.01, {
          ...adv,
          focus: "IN",
        }),
        slider("high", "发送高电平下限", 1.4, 3.5, "V", 0.01, {
          ...adv,
          focus: "IN",
        }),
      ],
      warning: !m.pass
        ? "至少一侧发送电平超出接收边界，检查 VIL、VIH 和实际工作角。"
        : undefined,
      diagram: (ctx) => {
        const { out, j } = point(ctx),
          ink = ctx.x <= dc.vil ? blue : ctx.x >= dc.vih ? gold : violet;
        return (
          <>
            <Supply x={377} y={41} label="5 V" id="VDD" color={gold} />
            <Wire d="M377 41V57M377 121V179M377 243V259" />
            <Mos
              x={377}
              y={89}
              p
              name="P"
              on={j.up?.region !== "cutoff"}
              current={j.ip}
              id="P"
            />
            <Mos
              x={377}
              y={211}
              name="N"
              on={j.n.region !== "cutoff"}
              current={j.in}
              id="N"
            />
            <Gnd x={377} y={259} />
            <Wire d="M335 89H289V211H335M168 150H289" color={ink} id="IN" />
            <Dot x={289} y={150} color={ink} />
            <Wire d="M377 150H508" color={mint} id="OUT" />
            <Dot x={377} y={150} color={mint} />
            <T x={95} y={122} color={dim}>
              TTL 输入
            </T>
            <T x={95} y={150} color={ink} id="IN" size={18}>
              {volts(ctx.x)}
            </T>
            <T x={95} y={176} color={ink}>
              {ctx.x <= dc.vil
                ? "低 · 0"
                : ctx.x >= dc.vih
                  ? "高 · 1"
                  : "过渡 · X"}
            </T>
            <T x={592} y={122} color={dim}>
              CMOS 输出
            </T>
            <T
              x={592}
              y={151}
              color={mint}
              id="OUT"
              size={out.unique ? 18 : 13}
            >
              {out.unique
                ? volts(out.value)
                : volts(out.lo) + " ~ " + volts(out.hi)}
            </T>
            <T x={592} y={180} color={gold} size={13}>
              {out.unique ? fmt(j.ip, "A") : "双饱和 · 区间解"}
            </T>
            <T x={94} y={49} color={dim}>
              教学角 {corner}
            </T>
            <T x={453} y={79} anchor="start" id="P" color={gold}>
              |VTP| {volts(m.model.vtp)}
            </T>
            <T x={453} y={221} anchor="start" id="N" color={blue}>
              VTN {volts(m.model.vt)}
            </T>
            <T x={143} y={255} color={blue}>
              低余量 {volts(m.marginL)}
            </T>
            <T x={578} y={255} color={gold}>
              高余量 {volts(m.marginH)}
            </T>
          </>
        );
      },
      plots: [
        {
          title: "输入输出 VTC",
          x: v.x,
          unit: "V",
          xUnit: "V",
          cursor: p.vm,
          lines: [
            trace("Vout", v.y, mint, "OUT"),
            { ...trace("Vin", v.x, dim, "IN"), dash: true },
          ],
          bands: [
            { from: 0, to: dc.vil, color: blue },
            { from: dc.vih, to: 5, color: gold },
          ],
          markers: [
            { x: p.vm, label: "VM", key: "vm", color: mint },
            { x: p.low, label: "TTL L", color: blue },
            { x: p.high, label: "TTL H", color: gold },
            { x: dc.vil, label: "VIL", color: blue },
            { x: dc.vih, label: "VIH", color: gold },
          ],
          caption: "蓝区可判低，橙区可判高。拖绿色标记改变 TT 目标。",
        },
      ],
      probe: (ctx) => [
        ["Vin", ctx.x, "V", "IN"],
        ["静态电流", point(ctx).j.ip, "A", "OUT"],
        ["实际 VM", dc.vm, "V", "OUT"],
      ],
      formula:
        "r = (VDD − |VTP| − VM) / (VM − VTN)     Wn / Wp = r² / (μn / μp)",
      terms: { VM: "OUT", VTN: "N", VTP: "P", Wn: "N", Wp: "P", VDD: "VDD" },
      steps: [
        "TT 取 5 V、两管阈值幅值 1 V，长沟道、无体效应、λ = 0。在 Vin = Vout = VM 令两管饱和电流相等。",
        "得到 r = " +
          fmt(m.r) +
          "，βn / βp = " +
          fmt(m.ratio) +
          "。同氧化层与相同 L 下，Wn / Wp = " +
          fmt(m.width) +
          "。",
        "用第 5 章电流求根与斜率 −1 条件计算 VIL、VIH。发送端 VOL ≤ " +
          volts(p.low) +
          "、VOH ≥ " +
          volts(p.high) +
          "，低余量是 VIL − VOL，高余量是 VOH − VIH。",
        "教学角首字母对应 n，次字母对应 p。F 提高迁移率并降低阈值幅度，S 反向变化，保留 TT 设计的尺寸。这里没有使用工艺厂 PDK。",
      ],
      insight:
        "增大 n 管相对宽度会降低翻转点，改善高电平识别，却可能压缩低端容限并增大输入电容。",
    };
  },
};
