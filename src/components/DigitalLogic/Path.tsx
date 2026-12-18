import {
  action,
  blue,
  dim,
  gold,
  grid,
  mint,
  red,
  trace,
  violet,
  slider,
  choice,
  toggle,
  type Lesson,
  type Params,
  type Graph,
} from "../../studio/types";
import {
  T,
  Wire,
  Dot,
  Mos,
  Supply,
  Gnd,
  Group,
  Cap,
  Box,
} from "../../studio/svg";
import {
  pathDefaults,
  pathOptions,
  pathBudget,
  timingCopy,
  fF,
  ps,
} from "../../digital/logic/stack";
import { fixHold } from "../../digital/sequential/timing";
import { text } from "./gate";
function PathFigure({ p, r }: { p: Params; r: ReturnType<typeof pathBudget> }) {
  const sign = r.signoff,
    fast = Math.max(r.d0, r.d1);
  return (
    <g>
      <Box x={18} y={119} w={80} h={58} label="FF₀" sub="Q ↓" id="pcq" />
      <Wire d="M98 148H118V95H137 M118 148V201H137" color={blue} />
      <Dot x={118} y={148} color={blue} />
      <Supply x={179} y={45} />
      <Wire d="M179 45V63 M179 127V169 M179 233V260" />
      <Mos x={179} y={95} p name="×2" on color={mint} />
      <Mos x={179} y={201} name="×1" on={false} />
      <Gnd x={179} y={260} />
      <Wire d="M179 148H266V81H324 M266 148V181H391" color={mint} />
      <Dot x={179} y={148} color={mint} />
      <Dot x={266} y={148} color={mint} />
      <T x={220} y={133} color={mint} id="k">
        U₁ ↑
      </T>
      <Wire d="M220 148V183" color={mint} />
      <Dot x={220} y={148} color={mint} />
      <Cap x={220} y={215} id="k" color={mint} />
      <Gnd x={220} y={247} />
      <T x={220} y={277} size={13} color={mint}>
        {text(r.x, "F")}
      </T>
      <Supply x={433} y={31} />
      <Wire d="M366 49V31H500V49 M366 113V136H500V113 M433 136V149 M433 213V224 M433 288V298" />
      <Dot x={433} y={31} />
      <Dot x={433} y={136} color={gold} />
      <Mos x={366} y={81} p on={false} name="P₁" id="k" />
      <Mos x={500} y={81} p on={false} flip name="P₂" id="k" />
      <Mos x={433} y={181} on id="k" color={gold} name="N₁" />
      <Mos x={433} y={256} on id="k" flip name="N₂" color={gold} />
      <Wire d="M542 81H572 M475 256H507" color={blue} />
      <T x={579} y={81} color={blue} anchor="start">
        U₂ = 1
      </T>
      <T x={513} y={256} color={blue} anchor="start">
        U₂
      </T>
      <Gnd x={433} y={298} />
      <T x={391} y={48} color={dim} size={11}>
        ×{text(2 * p.k)}
      </T>
      <Wire
        d={p.buffer ? "M433 136H593 M639 136H692" : "M433 136H692"}
        color={gold}
      />
      {p.buffer === 1 && (
        <Group id="buffer">
          <path
            d="M593 124L616 136L593 148Z M616 124L639 136L616 148Z"
            fill="#182c3c"
            stroke={violet}
          />
          <T x={615} y={164} color={violet} size={12}>
            +Δt
          </T>
        </Group>
      )}
      <Dot x={547} y={136} color={gold} />
      <Wire d="M547 136V159" color={gold} />
      <Cap id="cl" x={547} y={191} color={gold} />
      <Gnd x={547} y={223} />
      <T x={567} y={192} anchor="start" color={gold} size={13}>
        {text(r.y, "F")}
      </T>
      <T x={544} y={119} color={gold}>
        Y ↓
      </T>
      {p.real === 1 && (
        <>
          <Dot x={433} y={219} color={violet} />
          <Wire d="M433 219H339V229" color={violet} />
          <T x={359} y={207} color={violet}>
            X
          </T>
          <Cap id="cx" x={339} y={261} label="kCₓ" color={violet} />
          <Gnd x={339} y={293} />
        </>
      )}
      <Box
        x={692}
        y={108}
        w={83}
        h={56}
        label="FF₁"
        sub="采样"
        id="period"
        color={sign.feasible ? mint : red}
      />
      <T x={731} y={191} color={sign.setup >= 0 ? mint : red} size={13}>
        {text(sign.setup, "s")}
      </T>
      <T x={731} y={214} color={sign.hold >= 0 ? mint : red} size={13}>
        {text(sign.hold, "s")}
      </T>
      <T x={640} y={190} color={dim} size={11}>
        Setup
      </T>
      <T x={640} y={214} color={dim} size={11}>
        Hold
      </T>
      {[r.d0, r.d1].map((d, i) => (
        <g key={i} transform={"translate(" + (30 + 382 * i) + " 340)"}>
          <T x={0} y={0} size={13} anchor="start" color={i ? gold : mint}>
            {i ? "NAND2" : "INV₀"}
          </T>
          <rect x={62} y={-4} width={184} height={8} rx={4} fill="#1b2837" />
          <rect
            x={62}
            y={-4}
            width={(184 * d) / fast}
            height={8}
            rx={4}
            fill={i ? gold : mint}
          />
          <T x={257} y={0} anchor="start" size={14}>
            {text(d, "s", 4)}
          </T>
        </g>
      ))}
    </g>
  );
}
export const pathLesson: Lesson = {
  id: "path",
  title: "一条能过时序的路径",
  group: "综合实验",
  question: "试试加宽 NAND2，再修复保持违例。",
  initial: pathDefaults,
  presets: [{ k: 1 }, { k: 2 }],
  solve(p) {
    const r = pathBudget(p),
      opt = pathOptions(p),
      s = r.signoff,
      fix = fixHold({ ...p, tpd: r.tpd });
    const x = Array.from(
      new Set([
        ...grid(0.5, 8, 241),
        p.k,
        opt.best,
        ...(opt.pick ? [opt.pick] : []),
      ]),
    ).sort((a, b) => a - b);
    const rows = x.map((k) => pathBudget(p, k));
    const base = {
      x,
      unit: "s",
      key: "k",
      xUnit: "",
      caption: "横轴为 NAND2 尺寸 k · 组合预算不含时钟与延迟单元。",
    };
    const graphs: Graph[] = [
      {
        ...base,
        title: "负载与延迟",
        lines: [
          trace(
            "总计",
            rows.map((v) => v.tpd),
            blue,
            "k",
          ),
          trace(
            "前级",
            rows.map((v) => v.d0),
            mint,
            "c0",
          ),
          trace(
            "NAND2",
            rows.map((v) => v.d1),
            gold,
            "cl",
          ),
        ],
        bands:
          opt.low != null
            ? [{ from: opt.low, to: opt.high!, color: mint }]
            : [],
        markers: [
          { x: opt.best, label: "最快", color: blue },
          { y: p.target, label: "目标", key: "target", color: gold },
        ],
      },
      {
        ...base,
        title: "裕量",
        lines: [
          trace(
            "Setup",
            rows.map((v) => v.signoff.setup),
            blue,
            "period",
          ),
          trace(
            "Hold",
            rows.map((v) => v.signoff.hold),
            gold,
            "skew",
          ),
        ],
        markers: [{ y: 0, label: "临界", color: red }],
        caption: "k 改变最大延迟。最小角单独给定，负值表示违例。",
      },
      {
        ...base,
        title: "能量",
        unit: "J",
        lines: [
          trace(
            "每轮",
            rows.map((v) => v.energy),
            gold,
            "vdd",
          ),
        ],
        caption: "仅计算 U₁ 与 Y 两节点各完整充放一次的能量。",
      },
    ];
    if (r.rc) {
      const t = [...new Set([...grid(0, 4 * r.rc.elmore), r.rc.delay])].sort(
          (a, b) => a - b,
        ),
        d = t.map(r.rc.at);
      graphs.push({
        title: "栈瞬态",
        x: t,
        xUnit: "s",
        unit: "V",
        cursor: r.rc.delay,
        play: true,
        events: [r.rc.delay],
        lines: [
          trace(
            "Y",
            d.map((v) => v.y),
            gold,
            "cl",
          ),
          trace(
            "X",
            d.map((v) => v.x),
            violet,
            "cx",
          ),
        ],
        markers: [{ x: r.rc.delay, label: "50%" }],
      });
    }
    const locked = timingCopy(p, r.tpd);
    const budget =
      opt.low === null
        ? "当前目标不可达"
        : text(opt.low, "", 4) + " – " + text(opt.high!, "", 4);
    return {
      model: p.real ? "双节点 RC · 下拉边沿" : "分段 RC 预算",
      width: 792,
      height: 364,
      actions: [
        action("最快 k", { k: opt.best }),
        {
          label: "最小达标 k",
          set: { k: opt.pick ?? p.k },
          disabled: opt.pick === null,
        },
        {
          label: "修复 Hold",
          set: fix ?? {},
          disabled: !fix || s.hold >= 0,
          title: "优先插入定时单元，必要时调整偏斜，保持时钟周期",
        },
      ],
      metrics: [
        ["组合延迟", r.tpd, "s", "k", r.tpd <= p.target ? "ok" : "warn"],
        ["两节点能量", r.energy, "J", "vdd"],
        ["Setup", s.setup, "s", "period", s.setup >= 0 ? "ok" : "bad"],
        ["Hold", s.hold, "s", "skew", s.hold >= 0 ? "ok" : "bad"],
        ["可行 k", budget, "", "target"],
        ["最快 k", opt.best, "", "k"],
        ["INV₀", r.d0, "s"],
        ["NAND2", r.d1, "s"],
        ["每输入电容", r.cn, "F", "k"],
        ["含缓冲最大", s.maxPath, "s", "buffer"],
      ],
      extras: (ctx) => (
        <div className="st-inline">
          <button onClick={() => ctx.set({ ...pathDefaults, k: 1 })}>
            k = 1
          </button>
          <button onClick={() => ctx.set({ ...pathDefaults, k: 2 })}>
            k = 2
          </button>
          <button onClick={() => ctx.set({ skew: p.skew ? 0 : 10 * ps })}>
            {p.skew ? "清除偏斜" : "偏斜 +10 ps"}
          </button>
        </div>
      ),
      controls: [
        slider("k", "NAND2 尺寸 k", 0.5, 8),
        slider("target", "组合目标", 150 * ps, 600 * ps, "s", ps, {
          hint: "可行 k　" + budget,
        }),
        choice("grid", "枚举步长", ["连续", "0.1", "0.5", "1"]),
        toggle("real", "计入栈内电荷", {
          hint: p.real
            ? "U₂ 保持高电平，U₁ 上升，X 初值为 0。"
            : "手算基准忽略输入 slew 和栈内节点。",
        }),
        ...(p.real
          ? [
              slider("cx", "单位内部 Cₓ", 0.1 * fF, 40 * fF, "F", undefined, {
                log: true,
              }),
            ]
          : []),
        toggle("buffer", "插入延迟单元", {
          group: "时序",
          hint: "min +10 ps　max +20 ps",
        }),
        slider("skew", "时钟偏斜 s", -100 * ps, 100 * ps, "s", ps),
        slider("period", "时钟周期 T", 150 * ps, 1200 * ps, "s", ps),
        slider("vdd", "VDD", 0.8, 2, "V", 0.01, {
          group: "负载",
          advanced: true,
        }),
        slider("cl", "固定负载", 10 * fF, 200 * fF, "F", fF, {
          advanced: true,
        }),
        slider("tcd", "组合最小角", 0, 100 * ps, "s", ps, {
          advanced: true,
          group: "最小延迟",
        }),
        slider("hold", "t_hold", 0, 120 * ps, "s", ps, { advanced: true }),
        slider("setup", "t_setup", 0, 120 * ps, "s", ps, { advanced: true }),
      ],
      links: [
        {
          label: "送至寄存器路径",
          send: {
            target: "timing",
            values: locked,
            note: "传递两级组合最大预算，以及独立最小延迟、缓冲、偏斜和寄存器约束。",
          },
        },
        {
          label: "查看 NAND2 电荷",
          send: {
            target: "nand-stack",
            values: {
              near: p.r0 / (2 * p.k),
              far: p.r0 / (2 * p.k),
              nor: 0,
              late: 0,
              cx: p.cx * p.k,
              cl: r.y,
              vdd: p.vdd,
            },
            note: "使用当前器件电阻、内部与输出电容。",
          },
        },
      ],
      plots: graphs,
      diagram: () => <PathFigure p={p} r={r} />,
      warning: !s.valid
        ? "最小延迟大于最大延迟，请校正独立角。"
        : opt.pick === null
          ? "该目标下找不到满足步长约束的尺寸。"
          : undefined,
      formula: p.real
        ? "tₚ = ln(2) R₀ Cᵤ + t₅₀(X, Y)"
        : "tₚ = ln(2) R₀ C₀ (5 + 4k + " + text(p.cl / p.c0) + "/k)",
      terms: { k: "k", "t₅₀": "cx", Cᵤ: "k", "R₀": "k" },
      steps: [
        "每个 NAND2 输入占 4k C₀，U₁ 另有 2 C₀ 寄生。Y 上有 3k C₀ 与 " +
          text(p.cl, "F") +
          " 固定负载。R₀ = 10 kΩ，C₀ = 1 fF。",
        "INV 延迟 " +
          text(r.d0, "s", 5) +
          "。" +
          (p.real
            ? "按 2k 宽串联管对应的 R₀/(2k) 解 X、Y 两节点，X 初值为 0。"
            : "用 R₀/k 放电，按一阶 RC 估算。") +
          " NAND 延迟 " +
          text(r.d1, "s", 5) +
          "。分段预算忽略输入上升时间。",
        "最快 k = " +
          text(opt.best, "", 5) +
          "，当前步长最小可行 k = " +
          (opt.pick === null ? "无" : text(opt.pick, "", 5)) +
          "。两节点能量为 (Cᵤ + Cʏ)VDD²，不含 FF、内部 X 和支路短路。",
        "Setup = T + s − tsetup − tpcq − tmax。Hold = tccq + tmin − s − thold。tpcq = 40 ps，tccq = 15 ps，最小路径单独给定。",
      ],
      insight:
        "加宽 NAND2 会加重 INV 负担。放宽周期只能救建立时间，修复保持需要延后最早数据或调整偏斜。",
    };
  },
};
