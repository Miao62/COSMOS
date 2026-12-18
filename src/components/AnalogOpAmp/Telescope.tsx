import {
  T,
  Wire,
  Dot,
  Mos,
  Group,
  Gnd,
  Supply,
  Source,
} from "../../studio/svg";
import {
  type Ctx,
  type Lesson,
  type Params,
  action,
  slider,
  toggle,
  trace,
  grid,
  fmt,
  gold,
  mint,
  blue,
  violet,
  dim,
  red,
} from "../../studio/types";
import {
  telescopeBudget,
  telescopeDefaults,
  telescopeDesign,
} from "../../analog/opamp/budget";
import {
  Grip,
  withSamples,
  Rows,
  v,
  i,
  f,
  r,
  num,
  range,
  status,
  send,
  adv,
  log,
  loading,
} from "./shared";

type Budget = ReturnType<typeof telescopeBudget>;
function Stage({ q, ctx }: { q: Budget; ctx: Ctx }) {
  const { p } = ctx;
  const valid = q.valid,
    color = valid ? mint : red;
  return (
    <>
      <Wire d="M48 30H380" id="VDD" color={gold} />
      <Supply x={274} y={30} color={gold} />
      <Wire d="M48 30V35M175 30V35M373 30V35" color={gold} />
      <Mos x={48} y={67} p flip name="Mb₂" id="opBias" current={q.ib} on />
      <Wire d="M90 67H98V99H48V103" id="opBias" color={gold} />
      <Dot x={48} y={99} color={gold} />
      <T x={112} y={53} color={gold} size={12}>
        BP
      </T>
      <Source x={48} y={135} id="opBias" />
      <Gnd x={48} y={167} />
      <T x={70} y={135} anchor="start" size={12} color={mint} id="opBias">
        {i(q.ib)}
      </T>
      <Supply x={48} y={233} />
      <Source x={48} y={265} id="opBias" />
      <T x={70} y={265} anchor="start" size={12} color={mint} id="opBias">
        {i(q.ib)}
      </T>
      <Mos x={48} y={335} flip name="Mb₁" id="opBias" current={q.ib} on />
      <Wire d="M48 297V303M48 299H98V335H90" id="opBias" color={blue} />
      <Dot x={48} y={299} color={blue} />
      <T x={112} y={347} size={12} color={blue}>
        BN
      </T>
      <Gnd x={48} y={367} />
      {[175, 373].map((x, k) => (
        <g key={k}>
          <Mos
            x={x}
            y={67}
            p
            flip={!k}
            name={"M" + (7 + k)}
            current={q.id}
            on={valid}
            id="opP"
            title={"上拉管 · " + v(q.u)}
          />
          <Mos
            x={x}
            y={131}
            p
            flip={!k}
            name={"M" + (5 + k)}
            current={q.id}
            on={valid}
            id="opP"
            title={"PMOS 共栅 · " + v(q.u)}
          />
          <Wire
            d={"M" + x + " 163V167H" + (k ? 425 : 123) + " M" + x + " 167V171"}
            id="outCm"
            color={color}
          />
          <Dot x={x} y={167} color={color} id="outCm" />
          <T x={k ? 436 : 111} y={167} size={13} color={color} id="outCm">
            {k ? "Y" : "X"}
          </T>
          <Mos
            x={x}
            y={203}
            flip={!k}
            name={"M" + (3 + k)}
            current={q.id}
            on={valid}
            id="opN"
            title={"NMOS 共栅 · " + v(q.n)}
          />
          <Mos
            x={x}
            y={267}
            flip={!!k}
            name={"M" + (1 + k)}
            current={q.id}
            on={valid}
            id="opN"
          />
          <T x={k ? 431 : 119} y={267} color={blue} size={13} id="opN">
            {k ? "−" : "+"}
          </T>
          <Wire d={"M" + x + " 299V303H274"} flow={valid ? q.id : 0} id="iss" />
        </g>
      ))}
      {[
        [67, "BP", "opP"],
        [131, "B₂", "opP"],
        [203, "B₁", "opN"],
      ].map(([y, n, id], j) => (
        <Group key={j} id={String(id)}>
          <Wire d={"M217 " + y + "H331"} color={j === 2 ? blue : gold} />
          <T x={274} y={Number(y) - 13} size={13} color={j === 2 ? blue : gold}>
            {n}{" "}
            {j === 0 ? v(p.vdd - p.vth - p.opP) : j === 1 ? v(q.vb2) : v(q.vb1)}
          </T>
        </Group>
      ))}
      <T x={274} y={166} color={color} bold id="outCm">
        {v(q.diff)} 差分
      </T>
      <T x={274} y={263} color={blue} id="iss" size={13}>
        {i(q.id)} / 支
      </T>
      <T x={274} y={284} size={12} color={dim} id="opN">
        Vᵢ꜀ₘ {v(q.vin)}
      </T>
      <Dot x={274} y={303} color={mint} />
      <Mos
        x={274}
        y={335}
        name="M9"
        gate="BN"
        current={q.itail}
        id="opTail"
        on={valid}
      />
      <Gnd x={274} y={367} />
      <T x={355} y={336} size={14} color={mint} id="iss">
        {i(q.itail)}
      </T>
    </>
  );
}

function Ruler({ ctx, q }: { ctx: Ctx; q: Budget }) {
  const p = ctx.p,
    h = 300,
    bottom = 347,
    x = 570,
    bar = 32;
  const pos = (a: number) => bottom - (h * range(0, p.vdd, a)) / p.vdd;
  const value = (y: number) => range(0, p.vdd, ((bottom - y) * p.vdd) / h);
  const cuts = [0, q.tail, q.tail + q.n, q.lo, q.hi, p.vdd - q.u, p.vdd];
  const parts = [
    ["尾管", "opTail", violet],
    ["M1/2", "opN", blue],
    ["M3/4", "opN", blue],
    ["", "outCm", mint],
    ["M5/6", "opP", gold],
    ["M7/8", "opP", gold],
  ];
  const labels = [
    {
      id: "opTail",
      text: "尾管",
      val: p.opTail,
      at: q.tail,
      min: 0.05,
      max: 1,
      color: violet,
      drag: (y: number) => value(y),
    },
    {
      id: "opN",
      text: "每层 n",
      val: p.opN,
      at: q.lo,
      min: 0.05,
      max: 0.8,
      color: blue,
      drag: (y: number) => (value(y) - q.tail) / 2,
    },
    {
      id: "opP",
      text: "每层 p",
      val: p.opP,
      at: q.hi,
      min: 0.05,
      max: 0.8,
      color: gold,
      drag: (y: number) => (p.vdd - value(y)) / 2,
    },
    {
      id: "outCm",
      text: "共模",
      val: p.outCm,
      at: p.outCm,
      min: 0,
      max: p.vdd,
      color: q.valid ? mint : red,
      drag: value,
    },
  ]
    .map((a) => ({ ...a, y: pos(a.at), ty: pos(a.at) }))
    .sort((a, b) => a.y - b.y);
  let last = 16;
  for (const a of labels) {
    a.ty = Math.max(a.y, last + 29);
    last = a.ty;
  }
  for (let j = labels.length - 1; j >= 0; j--)
    labels[j].ty = Math.min(
      labels[j].ty,
      j === labels.length - 1 ? 351 : labels[j + 1].ty - 29,
    );
  return (
    <>
      <T x={653} y={18} size={13} color={dim}>
        上下拖动圆点，分配饱和余量
      </T>
      {Array.from({ length: 7 }, (_, j) => (p.vdd * j) / 6).map((a, j) => (
        <g key={j}>
          <path d={"M" + (x - 10) + " " + pos(a) + "h10"} stroke="#617893" />
          <T x={x - 16} y={pos(a)} anchor="end" size={12.5} color={dim}>
            {num(a)} V
          </T>
        </g>
      ))}
      {parts.map(([label, id, color], j) => {
        const y = pos(cuts[j + 1]),
          height = pos(cuts[j]) - y;
        if (height <= 0) return null;
        return (
          <Group key={j} id={id}>
            <rect
              x={x}
              y={y}
              width={bar}
              height={height}
              fill={color}
              fillOpacity={j === 3 ? 0.09 : 0.27}
              stroke={color}
              strokeWidth={0.8}
            />
            {j === 3 && q.valid && (
              <rect
                x={x + 7}
                width={bar - 14}
                y={pos(p.outCm + q.pp / 2)}
                height={(h * q.pp) / p.vdd}
                fill={mint}
                fillOpacity={0.22}
              />
            )}
            {height >= 18 && label ? (
              <T x={x + bar / 2} y={y + height / 2} color={color} size={10}>
                {label}
              </T>
            ) : null}
          </Group>
        );
      })}
      {labels.map((a, j) => {
        const anchor = 638 + (j % 2) * 24;
        return (
          <g key={a.id}>
            <path
              d={"M" + x + " " + a.y + "H" + anchor + "L681 " + a.ty + "H690"}
              fill="none"
              stroke={a.color}
              strokeDasharray={a.id === "outCm" ? "" : "4 3"}
              strokeWidth={1.65}
            />
            <Grip
              ctx={ctx}
              id={a.id}
              label={a.text}
              x={anchor}
              y={a.y}
              value={a.val}
              lo={a.min}
              hi={a.max}
              step={0.01}
              color={a.color}
              read={a.drag}
            />
            <T
              x={696}
              y={a.ty}
              size={13}
              color={a.color}
              anchor="start"
              id={a.id}
            >
              {a.text} {v(a.val)}
            </T>
          </g>
        );
      })}
      <T x={645} y={378} color={q.valid ? mint : red} id="outCm" size={13}>
        {q.valid
          ? "每端 " + v(q.pp) + "pp   ·   " + v(q.lo) + " 至 " + v(q.hi)
          : "余量不足，请缩小过驱动或移动共模"}
      </T>
    </>
  );
}

export const telescopeLesson: Lesson = {
  id: "op-telescope",
  title: "3 V 套筒例题",
  group: "从工作点设计",
  question: "拖动电压尺，能同时达到 3 Vpp 和 2000 倍吗？",
  initial: telescopeDefaults,
  presets: [{}, { opLength: 2 }],
  adjust: (p, e) => ({ ...p, ...e }),
  solve(p) {
    const q = telescopeBudget(p),
      vmin = q.lo,
      vmax = q.hi;
    const cm = withSamples(
        grid(0, p.vdd, 211),
        vmin,
        vmax,
        (vmin + vmax) / 2,
        p.outCm,
      ),
      k = withSamples(grid(0.25, 4), p.opWidth),
      length = withSamples(grid(1, 3), p.opLength);
    const widths = k.map((opWidth) =>
      telescopeBudget({ ...p, opWidth, parasitics: 1 }),
    );
    const lengths = length.map((opLength) =>
      telescopeBudget({ ...p, opLength }),
    );
    const design = telescopeDesign(p);
    const lower = Math.max(q.lo, p.vth + p.opN + p.opTail),
      upper = Math.min(q.hi, q.vb1 - p.opN);
    const gap = q.valid
      ? "每端可在 " + v(vmin) + " 至 " + v(vmax) + " 工作。"
      : "堆叠后共模或栅偏置越界，增益与速度估计失效。";
    return {
      model: "课件 p.31–36 · 手算",
      width: 832,
      height: 398,
      diagram: (ctx) => (
        <>
          <Stage q={q} ctx={ctx} />
          <Ruler q={q} ctx={ctx} />
        </>
      ),
      actions: [
        action("3 V 原题", { ...telescopeDefaults }),
        action(
          "PMOS 的 W、L ×2",
          { opLength: p.opLength === 2 ? 1 : 2 },
          p.opLength === 2,
        ),
        {
          ...action("摆幅居中", { outCm: (vmin + vmax) / 2 }),
          disabled: vmin > vmax,
        },
        {
          ...action(
            "宽度和电流 ×2",
            { opWidth: p.opWidth === 2 ? 1 : 2 },
            p.opWidth === 2,
          ),
          plot: "同倍缩放",
        },
      ],
      metrics: [
        ["差分摆幅", q.diff, "V", "outCm", status(q.okSwing)],
        [
          "一阶增益",
          q.valid ? q.gain : null,
          "V/V",
          "opLength",
          status(q.okGain),
        ],
        ["总功耗", q.power, "W", "iss", status(q.okPower)],
        ["单端 Vpp", q.pp, "V", "outCm"],
        ["W/L · NMOS", q.wlN, "", "opN"],
        ["W/L · PMOS", q.wlP, "", "opP"],
        ["W/L · 尾管", q.wlTail, "", "opTail"],
        ["门面积", q.area * 1e12, "μm²", "opLength"],
        ["每端寄生估值", q.parasitic, "F", "parasitics"],
        ["估算 GBW", q.valid ? q.gbw : null, "Hz", "CL"],
      ],
      warning: !q.valid
        ? gap
        : !q.okPower
          ? "按 VDD 提供的三股电流计，功耗超出预算。"
          : !q.okSwing
            ? "输出静态点一侧的余量不足，请先将摆幅居中。"
            : !q.okGain
              ? "初始增益未达标。课件 p.33 标约 1250 倍，按表中 λ 代入得到约 1429 倍。可试着加长 PMOS。"
              : undefined,
      controls: [
        slider("opTail", "尾管过驱动", 0.05, 1, "V", 0.01),
        slider("opN", "每层 n 管过驱动", 0.05, 0.8, "V", 0.01),
        slider("opP", "每层 p 管过驱动", 0.05, 0.8, "V", 0.01),
        slider("outCm", "输出共模", 0, p.vdd, "V", 0.01),
        slider("opLength", "PMOS 的 W、L 倍率", 1, 3, "", 0.05, {
          group: "尺寸缩放",
        }),
        toggle("lambdaScale", "λ 随 1/L 缩小", { focus: "opLength" }),
        slider("opWidth", "全部 W 与电流倍率", 0.25, 4, "", 0.05),
        toggle("parasitics", "加入漏端寄生"),
        slider("iss", "基准尾电流", 0.1e-3, 5e-3, "A", 0.01e-3, {
          ...adv,
          group: "偏置与指标",
        }),
        slider("opBias", "每路基准支流", 10e-6, 1e-3, "A", 10e-6, adv),
        loading(true),
        slider("opGainGoal", "目标增益", 100, 10000, "V/V", 50, adv),
        slider("opSwingGoal", "目标差分 Vpp", 1, 5, "V", 0.1, adv),
        slider("pMax", "功耗预算", 1e-3, 0.05, "W", 0.1e-3, adv),
      ],
      extras: (ctx) => (
        <Rows
          heads={["管组", "W/L", "W / µm"]}
          rows={[
            ["M1–4", "opN", q.wlN, q.wn],
            ["M5–8", "opP", q.wlP, q.wp],
            ["M9", "opTail", q.wlTail, q.wt],
          ].map(([label, key, a, b]) => [
            <button type="button" onClick={() => ctx.select(String(key))}>
              {label}
            </button>,
            num(Number(a)),
            num(Number(b) * 1e6),
          ])}
        />
      ),
      plots: [
        {
          title: "共模与摆幅",
          x: cm,
          unit: "V",
          xUnit: "V",
          key: "outCm",
          cursor: p.outCm,
          yMin: 0,
          lines: [
            trace(
              "差分 Vpp",
              cm.map((c) => 4 * Math.max(0, Math.min(c - vmin, vmax - c))),
              mint,
              "outCm",
            ),
            trace(
              "单端 Vpp",
              cm.map((c) => 2 * Math.max(0, Math.min(c - vmin, vmax - c))),
              blue,
              "outCm",
            ),
          ],
          markers: [
            { y: p.opSwingGoal, label: "目标", color: gold },
            { x: vmin, label: "下界", color: blue },
            { x: vmax, label: "上界", color: gold },
          ],
          caption: "横轴为输出共模。对称反相时，差分峰峰值是单端峰峰值的两倍。",
        },
        {
          title: "管长与增益",
          x: length,
          unit: "V/V",
          xUnit: "倍",
          key: "opLength",
          cursor: p.opLength,
          lines: [
            trace(
              "一阶增益",
              lengths.map((z) => (z.valid ? z.gain : NaN)),
              mint,
              "opLength",
            ),
          ],
          markers: [{ y: p.opGainGoal, label: "目标", color: gold }],
          caption:
            "只改 PMOS 的 W、L，保持 W/L。关闭 λ 联动后，管长不再改变一阶增益。",
        },
        {
          title: "同倍缩放",
          x: k,
          unit: "Hz",
          xUnit: "倍",
          cursor: p.opWidth,
          key: "opWidth",
          lines: [
            trace(
              "只计外部 Cᴸ",
              widths.map((z) => (z.valid ? z.gmN / (2 * Math.PI * p.cl) : NaN)),
              blue,
              "CL",
            ),
            trace(
              "加入寄生",
              widths.map((z) => (z.valid ? z.gbw : NaN)),
              gold,
              "parasitics",
            ),
          ],
          caption:
            "固定 L，将全部 W 和电流乘横轴倍率。过驱动和一阶增益保持不变，寄生与功耗同时上升。",
        },
      ],
      probe: () => [
        ["下界", q.lo, "V", "opN"],
        ["上界", q.hi, "V", "opP"],
        ["偏置 B₁", q.vb1, "V", "opN"],
        ["偏置 B₂", q.vb2, "V", "opP"],
      ],
      links: [
        {
          ...send(
            "在器件模式复核",
            "op-ota",
            design,
            "复制尺寸与偏置。完整共源共栅还计入 rₒ₁+rₒ₂，增益会与一阶手算略有不同。",
          ),
          disabled: !q.valid,
        },
        {
          ...send(
            "加辅助放大器",
            "op-boost",
            design,
            "以当前 3 V 套筒尺寸和偏置建立局部环路。",
          ),
          disabled: !q.valid,
        },
      ],
      formula: "A₀ ≈ gₘ₁ [(gₘ₃rₙ²) ∥ (gₘ₅rₚ²)]　　P = VDD (Iₛₛ + 2 Iᵦ)",
      terms: {
        "gₘ₁": "opN",
        "gₘ₃": "opN",
        "gₘ₅": "opP",
        rₙ: "opN",
        rₚ: "opLength",
        Iₛₛ: "iss",
        Iᵦ: "opBias",
        VDD: "VDD",
        "A₀": "opLength",
      },
      steps: [
        "课件 p.31–33。M9 的最小压降加两层 n 管过驱动给出下界，VDD 减两层 p 管过驱动给出上界。" +
          gap,
        "每支电流 " +
          i(q.id) +
          "。取 μₙCₒₓ = 60、μₚCₒₓ = 30 µA/V²，W/L = 2I/(μCₒₓ Vₒᵥ²)。BN 和 BP 分别来自二极管连接的 B₁、B₂ 基准支路，镜像比例 " +
          num(q.itail / q.ib) +
          "、" +
          num(q.id / q.ib) +
          "。",
        "取 λₙ = 0.1、初始 λₚ = 0.2 V⁻¹。当前 λₚ = " +
          num(q.lambdaP) +
          " V⁻¹。只留 gₘrₒ² 项，下支 " +
          r(q.down) +
          " 与上支 " +
          r(q.up) +
          " 并联。原题代入约 1429 倍，课件 p.33 标为约 1250 倍。",
        "共栅偏置 B₁ = 下界 + Vₜₕ，B₂ = 上界 − |Vₜₕ|。固定 B₁ 时，将输入与输出直接相接还要满足 vₒ ≤ B₁ − Vₒᵥ₃，重叠区为 " +
          (upper >= lower ? v(lower) + " 至 " + v(upper) : "空集") +
          "。",
        "最小 L 为 0.5 µm。门面积统计 9 只主管和两只基准管，不含布线。按每端漏边缘 0.35 fF/µm 估算寄生，RₒCₒᵤₜ 主极点为 " +
          (q.valid ? f(q.fp) : "无效") +
          "。",
      ],
      insight:
        "加长 PMOS 主要靠降低 λ 提升增益，代价是面积和寄生。只提高宽度和电流，跨导增加的同时本征电阻下降。",
    };
  },
};
