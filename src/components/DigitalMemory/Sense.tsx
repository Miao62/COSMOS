import { T, Dot, Wire, Cap, Mos, Gnd, Supply, Source } from "../../studio/svg";
import {
  blue,
  mint,
  gold,
  dim,
  violet,
  fmt,
  action,
  slider,
  trace,
  type Ctx,
  type Lesson,
  type Action,
  type Params,
} from "../../studio/types";
import { sense, senseDefaults, type Sense } from "../../digital/memory/dram";
import { linear, times } from "../../digital/memory/numeric";
import { Switch, send, adv, volts, binary } from "./symbols";
export function senseLinks(p: Sense): Action[] {
  const { vdd, vdiff, vcm, cl, vos } = p;
  return [
    send(
      "差分输入对",
      "differential-lab",
      { vdiff, vcm },
      "把 BL 与 BLB 的差模、共模作为模 C 输入。偏置与电源沿用接收端，工作区可能改变。",
    ),
    send(
      "双稳态与再生",
      "bistable",
      { vdd, cl, q0: vcm + (vdiff - vos) / 2, qb0: vcm - (vdiff - vos) / 2 },
      "只传失调修正后的两节点初值与负载。第 8 章用器件参数重算再生速度。",
    ),
  ];
}
export function CCPair({
  a,
  b,
  vdd,
  active,
  pre = false,
}: {
  a: number;
  b: number;
  vdd: number;
  active: boolean;
  pre?: boolean;
}) {
  return (
    <>
      <Supply x={360} y={24} id="SAP" color={gold} />
      <Switch x={360} y={35} closed={active} id="SAE" />
      <Wire
        d="M215 64V46H505V64M360 46V46"
        id="SAP"
        color={active ? gold : dim}
      />
      <T x={260} y={28} color={active ? gold : dim} id="SAP">
        SAP
      </T>
      <T x={413} y={28} color={active ? mint : dim} id="SAE">
        SAE
      </T>
      <Mos
        p
        flip
        x={215}
        y={96}
        name="P₁"
        id="BL"
        on={active && vdd - b > 0.4}
      />
      <Mos p x={505} y={96} name="P₂" id="BLB" on={active && vdd - a > 0.4} />
      <Mos flip x={215} y={203} name="N₁" id="BL" on={active && b > 0.4} />
      <Mos x={505} y={203} name="N₂" id="BLB" on={active && a > 0.4} />
      <Wire d="M215 235V253H505V235" color={active ? blue : dim} id="SAN" />
      <Switch x={360} y={264} closed={active} id="SAE" />
      <Gnd x={360} y={275} id="SAN" />
      <T x={260} y={271} color={active ? blue : dim} id="SAN">
        SAN
      </T>
      <T x={413} y={272} color={active ? mint : dim} id="SAE">
        SAE
      </T>
      <Wire
        d="M215 128V171M215 136H278Q284 124 290 136H436M436 96V203M436 96H463M436 203H463"
        color={blue}
        id="BL"
      />
      <Wire
        d="M505 128V171M505 163H442Q436 175 430 163H284M284 96V203M284 96H257M284 203H257"
        color={violet}
        id="BLB"
      />
      <Dot x={215} y={136} color={blue} />
      <Dot x={436} y={136} color={blue} />
      <Dot x={505} y={163} color={violet} />
      <Dot x={284} y={163} color={violet} />
      <T x={360} y={109} color={mint} size={13}>
        {active ? "正反馈" : "电源断开"}
      </T>
      <T x={360} y={190} color={gold} size={13}>
        {volts(a - b)}
      </T>
      {[false, true].map((right) => {
        const x = right ? 617 : 103,
          v = right ? b : a,
          c = right ? violet : blue,
          id = right ? "BLB" : "BL";
        return (
          <g key={id}>
            <Wire
              d={"M" + x + " 90V176M" + x + " 149H" + (right ? 505 : 215)}
              color={c}
              id={id}
            />
            <Dot x={x} y={149} color={c} />
            <Dot x={right ? 505 : 215} y={149} color={c} />
            <T
              x={x + (right ? -10 : 10)}
              y={130}
              anchor={right ? "end" : "start"}
              color={c}
              bold
              id={id}
              size={13}
            >
              {id} · {volts(v)}
            </T>
            <Switch x={x} y={79} closed={pre} id="PRE" />
            <Supply x={x} y={68} label="VDD/2" id="PRE" />
            <T x={x + 28} y={80} color={pre ? mint : dim} id="PRE" size={12}>
              PRE
            </T>
            <Cap x={x} y={208} id={id} label="C" color={c} />
            <Gnd x={x} y={240} />
          </g>
        );
      })}
    </>
  );
}
function Mirror({ a, b }: { a: number; b: number }) {
  return (
    <>
      <Supply x={360} y={32} />
      <Wire d="M234 52V32H486V52" color={gold} />
      <Mos p flip x={234} y={84} name="P₁" id="mirror" />
      <Mos p x={486} y={84} name="P₂" id="mirror" />
      <Wire d="M276 84H444M321 84V130H234" id="mirror" color={gold} />
      <Dot x={321} y={84} color={gold} />
      <Dot x={234} y={130} color={gold} />
      <Wire d="M234 116V138M486 116V138M486 130H582" id="OUT" />
      <Dot x={486} y={130} />
      <T x={598} y={130} anchor="start" id="OUT">
        OUT
      </T>
      <Mos x={234} y={170} name="N₁" id="BL" />
      <Mos flip x={486} y={170} name="N₂" id="BLB" />
      <T x={177} y={170} anchor="end" color={blue} id="BL">
        BL · {volts(a)}
      </T>
      <T x={543} y={170} anchor="start" color={violet} id="BLB">
        BLB · {volts(b)}
      </T>
      <Wire d="M234 202V211H486V202" color={mint} />
      <Dot x={360} y={211} color={mint} />
      <Source x={360} y={243} label="I 尾" id="tail" />
      <Gnd x={360} y={275} />
      <T x={360} y={58} color={gold}>
        镜像负载
      </T>
      <T x={360} y={160} color={mint}>
        {volts(a - b)}
      </T>
      <T x={122} y={246} color={dim}>
        连续偏置
      </T>
      <T x={584} y={246} color={dim}>
        输出不回写 BL
      </T>
    </>
  );
}
export const senseLesson: Lesson = {
  id: "mem-sense",
  title: "敏感放大器",
  group: "单元机制",
  question: "输入差值刚好抵消失调时会怎样？",
  initial: { ...senseDefaults },
  presets: [{}, { vdiff: 0.01 }],
  solve(input) {
    const p = input as Sense & Params,
      m = sense(p);
    const tc = Number.isFinite(m.time)
      ? m.time
      : Math.abs(m.rate) > 1e5
        ? Math.min(5e-9, 3 / Math.abs(m.rate))
        : 2e-9;
    const span = tc + 5 * m.driver;
    const x = times(linear(0, tc, 171), linear(tc, span, 101)),
      samples = x.map(m.sample);
    const a = x.map((_, i) => samples[i].a),
      b = x.map((_, i) => samples[i].b);
    const ideal = sense({ ...p, vos: 0 });
    const reg = tc > 0 ? linear(0, tc) : linear(0, span);
    const diff = linear(-0.12, 0.12, 241),
      delays = diff.map((v) => sense({ ...p, vdiff: v }).time);
    const at = (ctx: Ctx) =>
      ctx.plot === "输入扫描"
        ? { a: p.vcm + ctx.x / 2, b: p.vcm - ctx.x / 2 }
        : m.sample(ctx.x);
    const status = !m.valid
      ? "共模越界"
      : m.rate <= 0
        ? "不再生"
        : m.bit === null
          ? "未决"
          : "读 " + binary(m.bit);
    const failure = !m.valid
      ? "输入或再生终点越过电源轨，请减小扰动或调整共模。"
      : m.rate <= 0
        ? "Gₘ 不足以克服 Gₒ，不能完成再生。"
        : m.bit === null
          ? "输入与失调相消，完全对称的模型无法选边。"
          : "";
    return {
      model: "局部线性 + RC 恢复",
      views: ["锁存式", "镜像差分对"],
      actions: [
        action("60 mV", { vdiff: 0.06, vos: 0.005 }),
        action("抵消失调", { vdiff: p.vos }),
        action("反向", { vdiff: -p.vdiff }),
      ],
      metrics: [
        ["初始有效差模", m.seed, "V", "BL"],
        ["判决", status, "", "SAE", m.bit === null ? "warn" : "ok"],
        ["再生 τ", m.tau, "s", "SAP"],
        ["至 0.2 V", m.time, "s", "SAE"],
        ["无失调时间", ideal.time, "s"],
        ["每侧负载", p.cl, "F", "BL"],
      ],
      warning: failure || undefined,
      controls: [
        slider("vdiff", "输入差模 ΔBL", -0.45, 0.45, "V", 0.001, {
          focus: "BL",
        }),
        slider("vos", "输入失调 VOS", -0.1, 0.1, "V", 0.001, { focus: "BLB" }),
        slider("cl", "每侧负载 C", 2e-15, 650e-15, "F", 1e-15, { focus: "BL" }),
        slider("gm", "再生跨导 Gₘ", 0, 2e-3, "S", 1e-6, { focus: "SAP" }),
        slider("go", "输出电导 Gₒ", 0, 4e-4, "S", 1e-6, { focus: "SAN" }),
        slider("vcm", "输入共模", 0, p.vdd, "V", 0.005, adv),
        slider("vdd", "电源", 0.9, 3.3, "V", 0.05, adv),
      ],
      diagram: (ctx) =>
        ctx.view === "镜像差分对" ? (
          <Mirror a={m.initialA} b={m.initialB} />
        ) : (
          <CCPair
            {...at(ctx)}
            vdd={p.vdd}
            active={ctx.plot !== "输入扫描" && m.valid}
          />
        ),
      probe: (ctx) =>
        ctx.view === "镜像差分对"
          ? [
              ["原理对照", "仅检测，不恢复"],
              ["下图", "锁存式模型"],
            ]
          : [
              ["BL", at(ctx).a, "V", "BL"],
              ["BLB", at(ctx).b, "V", "BLB"],
              ["实际差模", at(ctx).a - at(ctx).b, "V", "SAE"],
            ],
      plots: [
        {
          title: "再生与恢复",
          x,
          lines: [
            trace("BL", a, blue),
            trace("BLB", b, violet),
            trace(
              "ΔBL",
              samples.map((v) => v.diff),
              mint,
              "SAE",
            ),
          ],
          unit: "V",
          xUnit: "s",
          play: true,
          cursor: tc * 0.8,
          events: [tc],
          markers:
            m.bit === null
              ? []
              : [{ x: m.time, label: "转入 RC", color: gold }],
        },
        {
          title: "局部差模",
          x: reg,
          lines: [
            trace(
              "有效差模",
              reg.map((t) => m.sample(t).diff - p.vos),
              mint,
              "SAE",
            ),
            trace(
              "输入差模",
              reg.map((t) => m.sample(t).diff),
              blue,
              "BL",
            ),
          ],
          unit: "V",
          xUnit: "s",
          play: true,
          cursor: tc / 2,
        },
        {
          title: "输入扫描",
          x: diff,
          unit: "s",
          xUnit: "V",
          key: "vdiff",
          lines: [trace("判决时间", delays, blue, "SAE")],
          markers: [{ x: p.vos, label: "VOS", key: "vos" }],
          cursor: p.vdiff,
        },
      ],
      formula: "δ₀ = ΔBL − VOS     τ = C / (Gₘ − Gₒ)     δ = δ₀ exp(t/τ)",
      terms: {
        ΔBL: "BL",
        VOS: "BLB",
        Gₘ: "SAP",
        Gₒ: "SAN",
        C: "BL",
        "δ₀": "SAE",
      },
      steps: [
        "PRE 先断开。SAE 合上 SAP、SAN，两个反相器的输出反向接回输入。",
        "以失调校正后的差模为状态，C·dδ/dt = (Gₘ − Gₒ)·δ。物理位线差值为 δ + VOS。",
        "输入有效差模为 " +
          volts(m.seed) +
          "，" +
          (m.bit === null
            ? status
            : "到 0.2 V 的时间为 " +
              fmt(m.time, "s") +
              "，随后转入 1 kΩ 理想轨恢复。"),
        "镜像差分对连续偏置，反相端输出由电流差产生，未形成位线回写路径。此对照只展示连接。",
      ],
      insight:
        "接入 DRAM 后，每侧按 CBL + Ccell 估算负载。增加存储电容能放大初始信号，也会减慢再生。",
      links: senseLinks(p),
    };
  },
};
