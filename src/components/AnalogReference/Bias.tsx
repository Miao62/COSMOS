import {
  action,
  choice,
  slider,
  toggle,
  trace,
  blue,
  mint,
  gold,
  red,
  violet,
  fmt,
  type Params,
  type Control,
} from "../../studio/types";
import { biasNames, mobility } from "../../analog/design";
import { resistorBias, selfBias } from "../../analog/reference/bias";
import { referencePorts } from "../../analog/reference/ports";
import {
  constantGmPreset,
  t0,
  tMin,
  tMax,
} from "../../analog/reference/defaults";
import { startup, switched } from "../../analog/reference/startup";
import {
  lab,
  link,
  otaLinks,
  mirrorLink,
  current,
  voltage,
  rail,
  temp,
  tc,
  R,
  K,
  B,
  starts,
  mirror,
  mobilityControl,
  optional,
  range,
  degreeAxis,
} from "./common";
import { SelfCell, MirrorSource, fifthMirror } from "./BiasCircuit";

const rs = (p: Params): Control[] =>
  p.refSC
    ? [
        slider("refCs", "飞跨电容 Cₛ", 1e-12, 100e-12, "F", 0.1e-12, {
          log: true,
        }),
        slider("refF", "时钟 fCK", 0.2e6, 100e6, "Hz", 0.1e6, { log: true }),
      ]
    : [R];
const effective = (p: Params) => (p.refSC ? "Cₛ · fCK" : "Rₛ");
const refR = slider("refR", "偏置电阻 R", 1e4, 6e5, "Ω", 1e3, { log: true });
const direct = slider("iss", "理想尾电流", 1e-6, 500e-6, "A", 1e-6, {
  log: true,
});
const inject = slider("refStrength", "注入强度", 0, 3, "×", 0.01);
const init = slider("refInit", "初态 I / I*", 0, 1.5, "", 0.01);
const selfGrain = (p: Params) => (p.refSC ? "refCs" : "refRs");
const errors = (p: Params) => selfBias(p).reason || undefined;
const formula = "I* = 2(1 − 1/√K)² / (B₁ Rₛ²)";
const ids = (p: Params) => ({
  "B₁": "bRef",
  Rₛ: selfGrain(p),
  K: "refK",
  "I*": "refK",
  IREF: "refR",
});
const showFlow = (p: Params) => ({ bias: 2, mode: 0, mirror: p.mirror });
const route = (p: Params) =>
  link(
    "看启动",
    "ref-start",
    showFlow(p),
    "保留几何、电阻和初值，用同一偏置驱动器件。",
  );

export const supplyLesson = lab({
  id: "ref-bias",
  title: "第一股电流",
  group: "偏置电流",
  question: "点 IREF 替换电流源，再扫供电",
  adjust: (p, edits) => {
    const q = { ...p, ...edits };
    if (
      edits.mirror !== undefined &&
      p.bias === 0 &&
      q.bias === 0 &&
      edits.iss === undefined
    )
      q.iss = (p.iss * q.mirror) / p.mirror;
    if (edits.bias !== undefined) q.mode = 0;
    return q;
  },
  solve(p) {
    const z = referencePorts(p),
      s = selfBias(p),
      r = resistorBias(p),
      first = p.bias === 0,
      load = p.bias === 1,
      self = p.bias === 2;
    const point = fifthMirror(p, z.ref);
    const directPort = !self;
    const iout = directPort ? (point?.o.i ?? 0) : z.ref * p.mirror;
    const grid = range(0.55, 5, 253, p.vdd, s.required, p.vth);
    const leg = grid.map((vdd) => resistorBias({ ...p, vdd }));
    const vs = grid.map((v) =>
      s.exists && s.seeded && v >= s.required - 1e-10 ? s.target : NaN,
    );
    const legend = first ? "理想源" : biasNames[p.bias];
    const source: Control = choice("bias", "电流来源", biasNames);
    const on = [direct, refR, K];
    const patches = p.bias < 3 ? [on[p.bias]] : [];
    const candidates = first
      ? [
          trace(
            "理想源",
            grid.map(() => z.ref),
            mint,
            "iss",
          ),
        ]
      : p.bias >= 3
        ? [
            trace(
              legend,
              grid.map((vdd) => {
                const q = referencePorts({ ...p, vdd });
                return q.valid ? q.ref : NaN;
              }),
              mint,
              "bias",
            ),
          ]
        : [];
    const next =
      p.bias === 3
        ? link("追踪 PTAT", "ref-ptat")
        : p.bias === 4
          ? link("查看转换", "ref-link", { bgPort: 1 })
          : self
            ? route(p)
            : link("找出零解", "ref-self", showFlow(p));
    return {
      model: "长沟道 · 理想镜像",
      width: 760,
      height: p.refSC && self ? 344 : 322,
      metrics: [
        [
          "IREF",
          z.valid ? z.ref : null,
          "A",
          first ? "iss" : load ? "refR" : "bias",
        ],
        ["镜像输出", z.valid ? iout : null, "A", "mirror"],
        ["电阻支路斜率", r.valid ? r.slope : null, "A/V", "vdd"],
        ["自偏置 I*", s.valid ? s.current : null, "A", "refK"],
      ],
      controls: [
        source,
        rail,
        ...patches,
        ...(self ? rs(p) : []),
        mirror,
        ...optional(
          ...(load ? [] : [refR]),
          B,
          mobilityControl,
          ...(self ? [] : [K, ...rs(p)]),
          starts,
          tc,
          temp,
          slider("vth", "NMOS 阈值", 0.1, 1.2, "V", 0.005),
        ),
      ],
      actions: [
        action("理想源", { bias: 0 }, first),
        action("电阻偏置", { bias: 1 }, load),
        action("自偏置", { bias: 2 }, self),
      ],
      plots: [
        {
          title: "电流与供电",
          x: grid,
          xUnit: "V",
          unit: "A",
          key: "vdd",
          lines: [
            trace(
              "电阻偏置",
              leg.map((z) => z.current),
              blue,
              "refR",
            ),
            trace("自偏置", vs, gold, "refK"),
            ...candidates,
          ],
          markers: s.exists
            ? [
                {
                  x: s.required,
                  label: "自偏置下限",
                  color: gold,
                  focus: "vdd",
                },
              ]
            : [],
          caption: "拖动 VDD。自偏置仅绘出满足工作区的非零解。",
        },
        {
          title: "电源灵敏度",
          x: grid,
          xUnit: "V",
          unit: "A/V",
          key: "vdd",
          lines: [
            trace(
              "电阻偏置",
              leg.map((z) => z.slope),
              blue,
              "refR",
            ),
            trace(
              "自偏置",
              vs.map((v) => (Number.isFinite(v) ? 0 : NaN)),
              gold,
              "refK",
            ),
          ],
        },
      ],
      diagram: (ctx) => <MirrorSource p={p} ctx={ctx} />,
      formula: first
        ? "Iout = IREF × n"
        : load
          ? "VDD = IREF R + VTH + √(2 IREF / B₁)"
          : self
            ? formula
            : p.bias === 3
              ? "IPTAT = ΔVBE / R₁"
              : "IREF = VBG / RVI",
      terms: {
        ...ids(p),
        IREF: first ? "iss" : load ? "refR" : "bias",
        VDD: "vdd",
        n: "mirror",
        R: "refR",
        VTH: "vth",
        IPTAT: "bias",
        VBG: "bias",
      },
      steps: [
        "先复用第 5 章的二极管连接 M1 与镜像输出 M2。理想源指定电流，调整镜像倍数时保持源电流不变。",
        "换成电阻后，串联压降为 IR + VGS。解过驱动的正根，当前电阻支路得到 " +
          current(r.current) +
          "。",
        "对 VDD 求导，dI/dVDD = 1 / (R + 1/gₘ)，此处为 " +
          fmt(r.slope, "A/V") +
          "。",
        "自偏置用两支路的栅源压差建立电流。只有启动成功且 M2 与 M4 保持饱和，理想电流才与电源无关。",
      ],
      warning: !z.valid
        ? z.reason
        : first && point && point.r.gate > p.vdd + 1e-10
          ? "理想源需承受反向压降。实际偏置源无法从当前电源提供此电流。"
          : directPort && !point?.o.valid
            ? "Vo = VDD / 2 时第 5 章镜像不满足饱和条件。"
            : undefined,
      insight: self
        ? "自偏置多耗一条支路，仍受迁移率、电阻和供电余量限制。"
        : "下拉镜的输出端取 VDD / 2。曲线比较镜像前的电流。",
      links: [next, ...otaLinks(p)],
    };
  },
});

export const selfLesson = lab({
  id: "ref-self",
  title: "自偏置与零解",
  group: "偏置电流",
  question: "两边约去 √I，少了哪个交点？",
  solve(p) {
    const q = selfBias(p),
      divided = !!p.refDivided;
    const x = range(0, Math.max(5e-6, 2.2 * q.target), 241, q.target);
    const a = x.map((i) => q.factor * Math.sqrt((2 * i) / q.b)),
      b = x.map((i) => i * q.r);
    const ks = range(1, 16, 201, p.refK);
    const zs = ks.map((refK) => selfBias({ ...p, refK }));
    const divide = () => ({ refDivided: +!divided });
    const original = divided ? "恢复根式" : "两边除以 √I";
    return {
      model: "Fig. 12.3(a) · 平方律",
      width: 760,
      height: p.refSC ? 344 : 322,
      actions: [
        {
          label: original,
          set: divide,
          focus: "zero",
          active: divided,
          plot: "交点",
          cursor: 0,
        },
        action("K = 1", { refK: 1 }, p.refK === 1),
        action("K = 4", { refK: 4 }, p.refK === 4),
      ],
      metrics: [
        ["实际 IREF", q.feasible ? q.current : null, "A", "refK"],
        ["非零解 gₘ₁", q.valid ? q.gm : null, "S", selfGrain(p)],
        [
          "M2 余量",
          q.exists ? q.margin2 : null,
          "V",
          "vdd",
          q.margin2 < 0 ? "bad" : "ok",
        ],
        [
          "M4 余量",
          q.exists ? q.margin4 : null,
          "V",
          "vdd",
          q.margin4 < 0 ? "bad" : "ok",
        ],
        ["最小 VDD", q.exists ? q.required : null, "V", "vdd"],
        ["B₁", q.b, "A/V²", "bRef"],
      ],
      controls: [
        K,
        ...rs(p),
        rail,
        B,
        starts,
        ...optional(mirror, mobilityControl, init, inject),
      ],
      plots: [
        {
          title: "交点",
          x,
          xUnit: "A",
          unit: "V",
          cursor: divided ? 0 : q.target,
          lines: [
            trace("ΔVGS", a, gold, "refK"),
            trace("IRₛ", b, blue, selfGrain(p)),
          ],
          markers: [
            {
              x: 0,
              y: 0,
              label: divided ? "约掉的 I = 0" : "零解",
              color: divided ? red : mint,
              focus: "zero",
            },
            ...(q.exists
              ? [
                  {
                    x: q.target,
                    label: q.feasible ? "非零交点" : "候选解失效",
                    color: q.feasible ? mint : red,
                    focus: "refK",
                  },
                ]
              : []),
          ],
          caption: divided
            ? "原式仍经过原点。约分要求 I > 0，丢掉了零电流解。"
            : "横轴为支路电流，纵轴为两边压降。",
        },
        {
          title: "改变 K",
          x: ks,
          xUnit: "×",
          key: "refK",
          unit: "A",
          lines: [
            trace(
              "可建立的电流",
              zs.map((z) => (z.feasible ? z.current : NaN)),
              mint,
              "refK",
            ),
            trace(
              "零解",
              ks.map(() => 0),
              red,
              "zero",
            ),
          ],
        },
      ],
      diagram: (ctx) => <SelfCell ctx={ctx} p={p} />,
      warning: errors(p),
      formula: divided
        ? "I > 0　·　√(2/B₁) (1 − 1/√K) = √I Rₛ"
        : "√(2I/B₁) (1 − 1/√K) = I Rₛ",
      terms: { ...ids(p), "I > 0": "zero", "√I": "zero" },
      steps: [
        "M3 与 M4 的栅源电压相同。忽略失配、体效应和沟道长度调制，两路电流相等。",
        "M1 与 M2 共栅，VGS₁ − VGS₂ = IRₛ。用平方律写出两管过驱动。",
        "代入 I = 0，等式两侧均为零。仅对 I > 0 才能两边同除 √I，再平方得 " +
          formula +
          "。",
        "M2 要求 Y − IRₛ ≥ VOV₂，M4 要求 VDD − X ≥ |VOV₄|。" +
          (q.valid ? "当前 I* = " + current(q.target) + "。" : q.reason + "。"),
      ],
      details: (ctx) => (
        <div className="st-inline">
          <button
            onClick={() => {
              ctx.set(divide());
              ctx.select("zero");
              ctx.seek(0, "交点");
            }}
          >
            {original}
          </button>
          <span style={{ color: divided ? red : mint }}>
            I = 0　{divided ? "不在约分后的定义域" : "仍是静态解"}
          </span>
        </div>
      ),
      insight: divided
        ? "非零交点只回答能否维持电流。冷启动还需要离开原点。"
        : "开机时四管可能全部截止。进入启动实验检查注入过程。",
      links: [
        route(p),
        link("恒跨导", "ref-gm", showFlow(p)),
        mirrorLink(p, 2),
      ],
    };
  },
});

export const startLesson = lab({
  id: "ref-start",
  title: "上电与启动",
  group: "偏置电流",
  question: "改变初态，观察注入何时退出",
  solve(p) {
    const s = startup(p),
      q = s.point;
    const events = Array.from(
      new Set(
        [0, s.enable, s.exit, s.settle, p.refRamp, s.end].filter(
          (v) => v >= 0 && v <= s.end && Number.isFinite(v),
        ),
      ),
    ).sort((a, b) => a - b);
    const common = {
      x: s.t,
      xUnit: "s",
      play: true,
      events,
      cursor: Number.isFinite(s.start)
        ? s.start
        : Number.isFinite(s.enable)
          ? s.enable
          : 0,
    };
    const pump = Number.isFinite(s.start);
    const marks = pump
      ? [
          {
            x: s.start,
            label: "开始注入",
            color: violet,
            focus: "refStrength",
          },
          { x: s.exit, label: "退出", color: mint, focus: "refStart" },
        ].filter((m) => Number.isFinite(m.x))
      : [];
    return {
      model: "归一化电流状态 · RK4",
      width: 760,
      height: p.refSC ? 344 : 322,
      actions: [
        action(
          "滞留零解",
          { refInit: 0, refStart: 0 },
          !p.refInit && !p.refStart,
        ),
        action(
          "启动注入",
          { refInit: 0, refStart: 1, refStrength: 1 },
          !!p.refStart && p.refStrength === 1,
        ),
        action(
          "保留初值",
          { refInit: 0.15, refStart: 0 },
          !p.refStart && !!p.refInit,
        ),
      ],
      metrics: [
        ["最终电流", q.feasible ? s.i.at(-1)! : null, "A", "refInit"],
        ["注入峰值", Math.max(...s.inj), "A", "refStrength"],
        ["退出时刻", s.exit, "s", "refStart"],
        ["进入 1% 带", s.settle, "s", "refTau"],
      ],
      controls: [
        starts,
        { ...inject, disabled: !p.refStart },
        slider("refRamp", "电源上升时间", 0, 100e-6, "s", 0.1e-6),
        init,
        rail,
        slider("refTau", "状态时间常数 τ", 0.5e-6, 10e-6, "s", 0.1e-6),
        ...optional(K, ...rs(p), B, mirror),
      ],
      diagram: (ctx) => <SelfCell p={p} ctx={ctx} run={s} showStartup />,
      plots: [
        {
          ...common,
          title: "启动电流",
          unit: "A",
          lines: [
            trace("IREF", s.i, mint, "refInit"),
            trace("注入", s.inj, violet, "refStrength"),
          ],
          markers: [
            ...marks,
            ...(q.feasible ? [{ y: q.target, label: "I*", color: gold }] : []),
          ],
          caption: "电源达到工作区下限后释放反馈。注入随内部电流建立而退出。",
        },
        {
          ...common,
          title: "电源斜坡",
          unit: "V",
          lines: [
            trace("VDD", s.supply, blue, "refRamp"),
            trace("X", s.gates, mint, "bRef"),
          ],
          markers: q.exists
            ? [{ y: q.required, label: "工作下限", color: gold, focus: "vdd" }]
            : [],
        },
      ],
      probe: (ctx) => [
        ["IREF", s.i[ctx.index], "A"],
        ["VDD", s.supply[ctx.index], "V"],
        ["注入", s.inj[ctx.index], "A"],
      ],
      warning: s.reason || undefined,
      formula: "τ dx/dt = x(1 − √x) + u　·　x = I / I*",
      terms: { τ: "refTau", x: "refInit", u: "refStrength", "I*": "refK" },
      steps: [
        "这是启动辅助源的降阶模型。x 表示归一化内部驱动，x(0) = " +
          fmt(s.seed) +
          "，τ = " +
          fmt(p.refTau, "s") +
          "。",
        "线性爬升的 VDD 低于 " +
          voltage(q.required) +
          " 时，驱动按 τ dx/dt = −x 泄放，非零目标电流不可用。",
        "供电就绪后，压降差正比于 √x − x，跨导正比于 √x，合成 x(1 − √x)。x = 0、1 均使反馈项为零。",
        "启动项 u = S · max(0, 1 − 2x)，注入等效电流为 u I*。当前 S = " +
          fmt(s.drive) +
          "。数值积分检查注入是否退出、最终是否进入 ±1%。",
      ],
      insight:
        "启动支路用受控注入源近似。实际器件还要检查漏电、寄生和不同上电斜率。",
      links: [
        link("查看非零解", "ref-self"),
        link("测恒跨导", "ref-gm", showFlow(p)),
        mirrorLink(p, 2),
      ],
    };
  },
});

export const gmLesson = lab({
  id: "ref-gm",
  title: "恒跨导与开关电容",
  group: "偏置电流",
  question: "将迁移率减半，比较电流与跨导",
  solve(p) {
    const q = selfBias(p),
      sc = switched(p),
      key = selfGrain(p);
    const ms = range(0.25, 2, 151, p.mu),
      z = ms.map((mu) => selfBias({ ...p, mu }));
    const ts = range(tMin, tMax, 166, t0, p.temp),
      a = ts.map((temp) => selfBias({ ...p, temp }));
    return {
      model: "平方律 · 开关电容按周期平均",
      width: 760,
      height: p.refSC ? 344 : 322,
      actions: [
        action("标称条件", constantGmPreset),
        action("迁移率减半", { mu: 0.5 }, p.mu === 0.5),
        {
          label: "开关电容",
          set: { refSC: +!p.refSC },
          active: !!p.refSC,
          plot: p.refSC ? "跨导" : "时钟纹波",
        },
      ],
      controls: [
        mobilityControl,
        ...rs(p),
        K,
        ...(p.refSC
          ? [slider("refCB", "旁路 Cᵦ", 1e-12, 2e-9, "F", 1e-12, { log: true })]
          : [tc]),
        temp,
        toggle("ambient", "计入 T⁻¹·⁵ 迁移率"),
        ...optional(
          rail,
          B,
          starts,
          mirror,
          ...(p.refSC
            ? [slider("refClockDuty", "传荷占空比", 0.1, 0.9, "", 0.01)]
            : []),
        ),
      ],
      metrics: [
        ["I*", q.valid ? q.current : null, "A", "mu"],
        ["gₘ₁", q.valid ? q.gm : null, "S", key],
        ["两支路功耗", q.valid ? 2 * p.vdd * q.current : null, "W", "vdd"],
        ["等效 Rₛ", q.r, "Ω", key],
        ["实际 B₁", q.b, "A/V²", "bRef"],
        ...(p.refSC
          ? [
              ["纹波峰峰值", sc.pp, "V", "refCB"] as [
                string,
                number,
                string,
                string,
              ],
            ]
          : []),
      ],
      plots: [
        {
          title: "跨导",
          x: ms,
          key: "mu",
          unit: "S",
          xUnit: "×",
          lines: [
            trace(
              "恒跨导",
              z.map((x) => (x.valid ? x.gm : NaN)),
              mint,
              key,
            ),
            trace(
              "恒流 10 µA",
              ms.map((mu) =>
                Math.sqrt(20e-6 * p.bRef * mobility({ ...p, mu })),
              ),
              gold,
              "mu",
            ),
          ],
          caption: "横轴为迁移率比例，恒流对照固定每支 10 µA。",
        },
        {
          title: "支路电流",
          x: ms,
          key: "mu",
          unit: "A",
          xUnit: "×",
          lines: [
            trace(
              "自偏置",
              z.map((x) => (x.valid ? x.current : NaN)),
              blue,
              "mu",
            ),
            trace(
              "恒流",
              ms.map(() => 10e-6),
              gold,
            ),
          ],
        },
        {
          title: "跨导温漂",
          ...degreeAxis(ts, p),
          unit: "S",
          lines: [
            trace(
              "gₘ₁",
              a.map((x) => (x.valid ? x.gm : NaN)),
              mint,
              p.refSC ? "refF" : "refTc",
            ),
          ],
        },
        ...(p.refSC
          ? [
              {
                title: "时钟纹波",
                x: sc.t,
                xUnit: "s",
                unit: "V",
                play: true,
                lines: [trace("旁路 ΔV", sc.ripple, violet, "refCB")],
                caption:
                  "周期平均电流不变，图示理想传荷脉冲在旁路上的交流分量。",
              },
            ]
          : []),
      ],
      diagram: (ctx) => <SelfCell p={p} ctx={ctx} />,
      warning:
        q.reason ||
        (p.refSC && sc.pp > q.ov * 0.2
          ? "纹波接近过驱动，平均模型只供估算。"
          : undefined),
      formula: p.refSC
        ? "gₘ₁ = 2 Cₛ fCK (1 − 1/√K)"
        : "gₘ₁ = 2 (1 − 1/√K) / Rₛ",
      terms: { ...ids(p), "gₘ₁": key, Cₛ: "refCs", fCK: "refF" },
      steps: [
        formula + "。B₁ 由标称值、迁移率比例和所选温度模型决定。",
        "把 I* 代入 gₘ₁ = √(2B₁ I*)，B₁ 约去，剩下 K 和 " +
          effective(p) +
          "。" +
          (q.valid
            ? "当前得到 " + fmt(q.gm, "S") + "。"
            : "当前不能使用恒跨导公式。"),
        "K = 4 且 Rₛ = 10 kΩ 时，B₁ 从 0.5 降到 0.25 mA/V²，电流从 10 增至 20 µA。温度若改变电阻，跨导也会变。",
        p.refSC
          ? "每周期转移 Q = I/fCK = " +
            fmt(sc.charge, "C") +
            "。图中旁路接在 PMOS 偏置线上。把等效脉冲宽度记为 dT，旁路纹波 ΔVpp ≈ I(1 − d)/(Cᵦ fCK) = " +
            voltage(sc.pp) +
            "。"
          : "两相开关可用 1/(Cₛ fCK) 代替电阻。启用后仅计算平均值与理想脉冲传荷纹波。",
      ],
      insight:
        p.mode || p.bias !== 2
          ? "当前预演恒跨导。点 09 或 10 接入镜像后的尾电流，核对增益和功耗。"
          : "保持 gₘ 需要改变电流。镜像后还会改变 OTA 的 rₒ、增益和功耗。",
      links: otaLinks(p, 2),
    };
  },
});
