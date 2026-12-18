import {
  action,
  slider,
  trace,
  blue,
  mint,
  gold,
  red,
  dim,
  fmt,
  type Params,
} from "../../studio/types";
import {
  Wire,
  Mos,
  Supply,
  R,
  Gnd,
  T,
  Dot,
  Group,
  Box,
  Source,
} from "../../studio/svg";
import { precision } from "../../analog/reference/precision";
import { sweep, trimHigh, trimLow } from "../../analog/reference/temperature";
import {
  lab,
  link,
  current,
  voltage,
  temp,
  rail,
  degreeAxis,
  optional,
  Meter,
} from "./common";
import { startBG } from "./Band";
import { Pnp } from "./BandCircuit";
const layers = ["自偏置共栅", "局部稳压", "独立启动", "浮动输出"];
type Layer = { p: Params; q: ReturnType<typeof precision> };
function Stacks({ q }: Layer) {
  return (
    <>
      <g transform="translate(15 2) scale(.715)">
        {[180, 400].map((x, i) => (
          <g key={x}>
            <Supply x={x} y={28} label="VDDL" id="bgReg" />
            {[60, 124, 268, 332].map((y, j) => (
              <Mos
                key={y}
                x={x}
                y={y}
                p={j < 2}
                flip={!i}
                color={j === 0 || j === 3 ? blue : gold}
                id="bgLayer"
              />
            ))}
            <Wire d={"M" + x + " 156V164M" + x + " 228V236"} />
            <R x={x} y={196} color={mint} id="bgLayer" />
            <T x={i ? 429 : 151} y={196} color={mint} size={19}>
              {i ? "R₃" : "R₂"}
            </T>
            <Dot x={x} y={164} />
            <Dot x={x} y={228} />
            {i ? (
              <Wire d="M400 364V399" />
            ) : (
              <g transform="translate(180 381.5) scale(1 .547)">
                <R x={0} y={0} color={blue} id="bgR" />
              </g>
            )}
            <Pnp x={x} y={424} id="bgN" name={i ? "Q₂ · A" : "Q₁ · nA"} />
          </g>
        ))}
        <T x={154} y={382} color={blue} size={18} id="bgR">
          R₁
        </T>
        <Wire d="M222 60H358M246 60V164H180" color={blue} id="bgLayer" />
        <Wire
          d="M222 124H239Q246 111 253 124H358M273 124V228H180"
          color={gold}
          id="bgLayer"
        />
        <Wire d="M222 332H358M335 332V228H400" color={blue} id="bgLayer" />
        <Wire
          d="M222 268H328Q335 255 342 268H358M308 268V164H400"
          color={gold}
          id="bgLayer"
        />
        {[
          [246, 60],
          [273, 124],
          [308, 268],
          [335, 332],
        ].map(([x, y]) => (
          <Dot key={y} x={x} y={y} />
        ))}
      </g>
      <T x={386} y={45} anchor="start" size={17} bold color={mint}>
        R₂、R₃ 就地建立偏置
      </T>
      <T x={386} y={81} anchor="start" size={14} color={blue}>
        蓝色镜像管取电阻的一端
      </T>
      <T x={386} y={110} anchor="start" size={14} color={gold}>
        金色共栅管取另一端
      </T>
      <T x={386} y={139} anchor="start" size={14} color={dim}>
        两端压降分开栅压，省去外部偏置。
      </T>
      <Wire d="M388 167H713" color="#283d55" />
      <Meter
        x={386}
        y={203}
        label="单对 ΔVBE"
        value={voltage(q.delta)}
        id="bgN"
        color={blue}
      />
      <Meter
        x={556}
        y={203}
        label="完整双对 PTAT"
        value={q.n > 1 ? current(q.i) : "—"}
        id="bgR"
        color={gold}
      />
      <T x={386} y={276} anchor="start" size={13} color={dim}>
        这里只画一对结。完整电路中两对结串叠。
      </T>
      <T x={386} y={303} anchor="start" size={13} color={dim}>
        R₁ 上的总压差为 2 Vₜ ln n，需额外电压余量。
      </T>
    </>
  );
}
function Regulation({ p, q }: Layer) {
  const start = p.bgLayer === 2,
    live = !!p.bgStart,
    c = live ? mint : red;
  return (
    <>
      <Group id="bgReg" title="局部稳压运放">
        <path
          d="M89 54L191 110L89 166Z"
          fill="#102137"
          stroke={blue}
          strokeWidth={1.8}
        />
        <T x={105} y={85} color={blue} size={19}>
          +
        </T>
        <T x={105} y={135} color={blue} size={19}>
          −
        </T>
        <T x={135} y={110} color={blue}>
          Aᵣ
        </T>
      </Group>
      <Supply x={131} y={48} id="vdd" />
      <Wire d="M131 48V77" />
      <Wire d="M191 110H446V142" id="bgReg" color={blue} />
      <Dot x={268} y={110} id="bgReg" color={blue} />
      <T x={345} y={87} id="bgReg" color={blue}>
        VDDL · {voltage(q.vddl)}
      </T>
      <Wire d="M268 110V120M268 184V202M268 266V280" />
      <R x={268} y={152} label="Rᵣ₁" id="bgReg" />
      <R x={268} y={234} label="Rᵣ₂" id="bgReg" />
      <Gnd x={268} y={280} />
      <Wire d="M268 193H64V135H89" id="bgReg" color={blue} />
      <Dot x={268} y={193} id="bgReg" />
      <Wire d="M446 222V316H26V85H89" id="bgM" color={c} />
      <Box
        x={366}
        y={142}
        w={160}
        h={80}
        id="bgM"
        color={c}
        label="带隙核"
        sub="Q₁ … Q₄ 与 Rₘ"
      />
      <T x={459} y={259} anchor="start" size={14} color={c} id="bgM">
        VR₁ · {voltage(q.vr)}
      </T>
      <T x={160} y={250} size={13} color={dim} id="bgReg">
        VDDL / VR₁
      </T>
      <T x={160} y={275} color={blue} size={16} id="bgReg">
        {fmt(p.bgReg + 1, "倍")}
      </T>
      {start ? (
        <>
          <Supply x={645} y={57} id="vdd" />
          <Wire d="M645 57V98" color={c} dash={!live} />
          <Source x={645} y={130} id="bgStart" color={c} />
          <Wire
            d={
              live ? "M645 162V316H446" : "M645 162V185L622 208M645 215V316H446"
            }
            dash={!live}
            color={c}
            id="bgStart"
          />
          <Dot x={446} y={316} color={c} />
          <T x={670} y={130} anchor="start" color={c} size={13} id="bgStart">
            独立注入
          </T>
          <T x={660} y={241} anchor="start" size={13} color={c} id="bgStart">
            {live ? "启动后退出" : "已断开"}
          </T>
        </>
      ) : (
        <>
          <Meter
            x={637}
            y={145}
            center
            label="可用外部压差"
            value={voltage(p.vdd - q.vddl)}
            id="vdd"
            color={p.vdd >= q.vddl ? mint : red}
          />
          <T x={637} y={207} size={13} color={dim}>
            未含稳压器压降
          </T>
        </>
      )}
    </>
  );
}
function Floating({ q }: Layer) {
  return (
    <>
      <Supply x={184} y={30} label="VDDL" id="bgReg" />
      <Mos x={184} y={62} p gate="PTAT 镜像" name="M10" id="bgR" color={gold} />
      <Wire d="M184 104V120H323" color={gold} />
      <Wire
        d="M184 94V104H255V57H363"
        color={gold}
        id="bgM"
        flow={q.ok ? q.i : 0}
      />
      <Wire d="M427 57H538V120" color={gold} id="bgM" />
      <Dot x={184} y={104} color={gold} />
      <R x={395} y={57} horizontal label="R₅" id="bgM" color={gold} />
      <Wire d="M184 180H323" color={blue} />
      <Mos
        x={184}
        y={212}
        name="M9"
        gate="M11 · 栅"
        id="bgPrecRatio"
        color={blue}
      />
      <R x={184} y={276} label="R₆" id="bgPrecRatio" color={blue} />
      <Gnd x={184} y={308} />
      <Wire
        d="M255 180V243H363M427 243H538V180"
        color={blue}
        id="bgPrecRatio"
      />
      <Dot x={255} y={180} color={blue} />
      <R x={395} y={243} horizontal label="R₄" color={blue} id="bgPrecRatio" />
      <T x={157} y={118} color={gold}>
        E
      </T>
      <T x={157} y={178} color={blue}>
        F
      </T>
      <Group id="bgPrecCenter" title="浮动输出 · 全差分运放">
        <path
          d="M323 92L459 150L323 208Z"
          fill="#102137"
          stroke={mint}
          strokeWidth={1.8}
        />
        <T x={339} y={120} color={gold} size={19}>
          +
        </T>
        <T x={339} y={180} color={blue} size={19}>
          −
        </T>
        <T x={371} y={150} color={mint}>
          A₁
        </T>
        <T x={383} y={135} color={gold}>
          −
        </T>
        <T x={383} y={165} color={blue}>
          +
        </T>
      </Group>
      <Wire d="M393 120H575M393 180H575" color={mint} />
      <Dot x={538} y={120} color={mint} />
      <Dot x={538} y={180} color={mint} />
      <T x={598} y={120} anchor="start" color={gold} id="bgPrecCenter">
        − {voltage(q.minus)}
      </T>
      <T x={598} y={180} anchor="start" color={blue} id="bgPrecCenter">
        + {voltage(q.plus)}
      </T>
      <T x={388} y={285} color={dim}>
        E ≈ F · 两端都不接地
      </T>
      <Meter
        x={644}
        y={255}
        center
        label="差分输出"
        value={q.ok ? voltage(q.diff) : "未建立"}
        id="bgPrecCenter"
        color={q.ok ? mint : red}
      />
    </>
  );
}
export const precisionLesson = lab({
  id: "ref-precision",
  title: "精密基准分层",
  group: "基准精度",
  question: "沿四层连接，找出互相等待的启动路径",
  solve(p) {
    const q = precision(p),
      k = p.bgLayer;
    const t = sweep(p).t,
      axis = degreeAxis(t, p);
    const rows = t.map((temp) => precision({ ...p, temp }));
    const cm = slider("bgPrecCenter", "浮动共模示例", 0, 3, "V", 0.01);
    const rm = slider("bgM", "权重 m", trimLow, trimHigh, "倍", 0.005, {
      log: true,
      disabled: !!p.bgLockM,
    });
    const reg = slider("bgReg", "局部分压 Rᵣ₁ / Rᵣ₂", 0.1, 2, "倍", 0.01);
    const ratio = slider("bgPrecRatio", "缩放 R₄ / R₆", 0.25, 2, "倍", 0.01);
    const area = slider("bgN", "等流面积比 n", 1, 32, "倍", 0.1);
    const f = [
      "I = 2 Vₜ ln n / R₁",
      "VDDL ≈ (1 + Rᵣ₁ / Rᵣ₂) VR₁",
      "VR₁ = |VBE₃| + I Rₘ",
      "Vdiff = (R₄ / R₆) |VBE₄| + 2 (R₅ / R₁) Vₜ ln n",
    ];
    const why = [
      "层叠管提高输出电阻，减少供电对电流的影响，也需要更大的压降。",
      "局部稳压减弱供电扰动，增加一条反馈环，要另外检查稳定性。",
      "从外部电源注入启动电流，正常后应关断，避免持续改写工作点。",
      "固定差值仍可平移两个输出。共模由示例缓冲器指定，不能从差分基准反推。",
    ];
    return {
      model: "§12.8 · 分层原理与理想压降",
      width: 760,
      height: 341,
      actions: layers.map((name, i) => ({
        ...action(name, { bgLayer: i }, k === i),
        plot: i === 3 ? "浮动输出" : "局部电源",
      })),
      metrics: [
        ["双对 PTAT", q.ok ? q.i : null, "A", "bgR"],
        ["VR₁ 目标", q.vr, "V", "bgM"],
        ["VDDL 目标", q.vddl, "V", "bgReg"],
        ["差分输出", q.ok ? q.diff : null, "V", "bgPrecCenter"],
        ["Rₘ", q.rm, "Ω", "bgM"],
        ["R₅", q.r5, "Ω", "bgM"],
      ],
      controls:
        k === 3
          ? [cm, ratio, rm, temp, rail, ...optional(reg, area, startBG)]
          : [
              ...(k === 2 ? [startBG] : []),
              ...(k === 0
                ? [
                    area,
                    slider("bgR", "电阻 R₁", 1e3, 50e3, "Ω", 10, { log: true }),
                  ]
                : [reg]),
              rail,
              temp,
              rm,
              ...optional(
                ...(k !== 0 ? [area] : [reg]),
                ...(k !== 2 ? [startBG] : []),
                cm,
                ratio,
              ),
            ],
      plots: [
        {
          ...axis,
          title: "局部电源",
          unit: "V",
          lines: [
            trace(
              "VR₁ 目标",
              rows.map((o) => o.vr),
              mint,
              "bgM",
            ),
            trace(
              "VDDL 目标",
              rows.map((o) => o.vddl),
              blue,
              "bgReg",
            ),
            trace(
              "外部 VDD",
              rows.map(() => p.vdd),
              gold,
              "vdd",
            ),
          ],
          caption: "各轨只画理想目标。局部电源不能高于外部电源。",
        },
        {
          ...axis,
          title: "浮动输出",
          unit: "V",
          lines: [
            trace(
              "V+",
              rows.map((o) => (o.ok ? o.plus : NaN)),
              blue,
              "bgPrecCenter",
            ),
            trace(
              "V−",
              rows.map((o) => (o.ok ? o.minus : NaN)),
              gold,
              "bgPrecCenter",
            ),
            trace(
              "差值",
              rows.map((o) => (o.ok ? o.diff : NaN)),
              mint,
              "bgPrecRatio",
            ),
          ],
          caption: "改变输出共模，差值保持不变，越过供电轨时暂停。",
        },
      ],
      diagram: () =>
        k === 0 ? (
          <Stacks p={p} q={q} />
        ) : k < 3 ? (
          <Regulation p={p} q={q} />
        ) : (
          <Floating p={p} q={q} />
        ),
      formula: f[k],
      terms: {
        Vₜ: "temp",
        n: "bgN",
        "R₁": "bgR",
        "R₄": "bgPrecRatio",
        "R₆": "bgPrecRatio",
        "R₅": "bgM",
        Rₘ: "bgM",
        "Rᵣ₁": "bgReg",
        "Rᵣ₂": "bgReg",
        VDDL: "bgReg",
        "VR₁": "bgM",
        Vdiff: "bgPrecCenter",
      },
      warning: q.error || undefined,
      insight: why[k],
      steps: [
        "这是独立的等流案例。把两对相同的结串叠，PTAT 压差加倍。R₂、R₃ 在级联管栅极间建立压降。",
        "按示例取 Rₘ = (m + 1)R₁ / 2，则 VR₁ = |VBE₄| + m ΔVBE，局部稳压器按分压比放大 VR₁。",
        "局部供电依赖内部 VR₁，内部结又需要供电。图中折算成独立注入路径，仅检查冷启动依赖。",
        "令 E ≈ F，M9、M11 匹配，R₆ 上得到 |VBE₄|。M10 复制 PTAT 电流，R₅ 取 m R₁ / 2。差分输出是 R₄ 与 R₅ 两端压降之和。",
        "理想数值未包括失调、共源共栅压降、内部回路稳定性和版图失配。此处不把案例的差分电压送到其他实验。",
      ],
      links: [link("数值带隙", "ref-band"), link("连接基准端口", "ref-link")],
    };
  },
});
