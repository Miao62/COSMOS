import {
  type Lesson,
  action,
  choice,
  slider,
  toggle,
  blue,
  mint,
  gold,
  dim,
  red,
  violet,
} from "../../studio/types";
import { T as Text, Wire, Box, Dot, Group, Cap, Gnd } from "../../studio/svg";
import {
  timing,
  timingDefaults,
  fixHold,
  windowDefaults,
  sampleWindow,
  gateDefaults,
  gating,
  borrowing,
  borrowDefaults,
} from "../../digital/sequential/timing";
import { ps, ns, reached, snap } from "../../digital/sequential/time";
import {
  logic,
  mark,
  band,
  send,
  sec,
  vddKnob,
  capacitance,
  tt,
  tone,
  Head,
  Node,
  EdgeFF,
  MiniTable,
} from "./shared";

const signed = (v: number) => (v > 0 ? "+" : "") + tt(v);
const result = (v: number) => (v === 0 ? "warn" : v > 0 ? "ok" : "bad");
const status = (v: number) => (v === 0 ? gold : v > 0 ? mint : red);
const clamp = (x: number, min: number, max: number) =>
  Math.min(max, Math.max(min, x));
const focusTiming = send(
  "看差模再生",
  "bistable",
  { q0: 0.6005, qb0: 0.5995, vdd: 1.2 },
  "采样冲突只代表输出未知。另用 1 mV 初始差模观察再生。",
);
function rising(t: number, T: number, s = 0) {
  let f = (t - s) / T;
  if (Math.abs(f - Math.round(f)) < 1e-12) f = Math.round(f);
  return f - Math.floor(f) < 0.5 - 1e-13;
}
export const timingLesson: Lesson = {
  id: "timing",
  title: "寄存器路径",
  group: "时序预算",
  question: "拖动 s 和 T，让两个裕量都非负。",
  initial: timingDefaults,
  adjust(p, e) {
    const q = { ...p, ...e };
    if ("launchFall" in e) {
      q.period = clamp(Math.round((2 * e.launchFall) / ps) * ps, 50 * ps, 1);
      delete q.launchFall;
    }
    return q;
  },
  solve(p) {
    const r = timing(p),
      repair = fixHold(p);
    const T = p.period,
      s = p.skew,
      group = "寄存器",
      holdSpan = Math.max(
        120 * ps,
        Math.abs(s) * 1.6,
        r.aMin * 1.8,
        r.rHold * 1.6,
      );
    const a = Math.min(-T * 0.125, s - T * 0.065, r.rSetup - 0.08 * T),
      b = Math.max(
        1.18 * T,
        r.capture + 0.1 * T,
        r.aMax + 0.1 * T,
        r.rHold + 0.1 * T,
      );
    const windows = [band(s, r.rHold, red), band(r.rSetup, r.capture, gold)];
    const fullTimes = [
      a,
      b,
      0,
      s,
      r.aMax,
      r.aMin,
      r.rHold,
      r.rSetup,
      ...[-1, -0.5, 0, 0.5, 1, 1.5, 2].flatMap((k) => [T * k, T * k + s]),
    ].filter((t) => t >= a && t <= b);
    const holdTimes = [
      -holdSpan / 2,
      holdSpan,
      0,
      s,
      r.rHold,
      r.aMin,
      s - holdSpan * 0.05,
    ];
    const warn = !r.valid
      ? "最小延迟超过对应最大值，请检查两个路径角和缓冲器。"
      : Math.abs(p.skew) >= T
        ? "偏斜达到或超过一个周期，需重新确认发射和捕获的对应边沿。"
        : !r.feasible
          ? r.hold < 0
            ? "同沿保持违例。放慢时钟不改变 hold 裕量。"
            : "数据到得太迟，下一拍无法保证捕获。"
          : !r.hold || !r.setup
            ? "刚好压线，尚未留出波动余量。"
            : undefined;
    return {
      model: p.locked ? "路径导入 · 时序预算" : "最大 / 最小路径预算",
      metrics: [
        ["Setup 裕量", r.setup, "s", "setup", result(r.setup)],
        ["Hold 裕量", r.hold, "s", "hold", result(r.hold)],
        ["最小周期", r.minPeriod > 0 ? r.minPeriod : null, "s", "period"],
        [
          "可用上限",
          r.fmax ?? "未闭合",
          "Hz",
          "period",
          r.fmax ? "ok" : "warn",
        ],
        ["最晚到达", r.aMax, "s", "tpd"],
        ["最早到达", r.aMin, "s", "tcd"],
        ["建立截止", r.rSetup, "s", "setup"],
        ["保持至", r.rHold, "s", "hold"],
        ["偏斜下界", r.skewMin, "s", "skew"],
        ["偏斜上界", r.skewMax, "s", "skew"],
      ],
      actions: [
        action("s +20 ps", { skew: 20 * ps }),
        action("s −20 ps", { skew: -20 * ps }),
        action(
          p.buffer ? "移除缓冲" : "插入缓冲",
          { buffer: +!p.buffer },
          !!p.buffer,
        ),
        {
          label: "修复 hold",
          set: repair ?? {},
          disabled: !repair || r.hold >= 0,
          title: repair
            ? "保持周期，尝试缓冲器和时钟偏斜"
            : "已知的缓冲器和偏斜不能同时满足两条约束",
        },
      ],
      links: [
        focusTiming,
        send(
          "单沿采样窗",
          "seq-window",
          { setup: p.setup, hold: p.hold },
          "复制捕获端 setup 与 hold。",
        ),
      ],
      extras: ({ set }) => (
        <div className="st-inline">
          {p.locked ? (
            <button onClick={() => set({ locked: 0 })}>解锁 tpd</button>
          ) : null}
          <button onClick={() => set({ period: 2 * ns })}>2 ns</button>
          <button onClick={() => set({ period: 1 })}>1 s</button>
          <button
            disabled={r.minPeriod <= 0 || r.minPeriod > 1}
            onClick={() => set({ period: Math.max(50 * ps, r.minPeriod) })}
          >
            按最小周期
          </button>
        </div>
      ),
      controls: [
        slider(
          "period",
          "周期 T",
          50 * ps,
          Math.max(2500 * ps, p.period),
          "s",
          ps,
          { group: "时钟", log: p.period > 10 * ns },
        ),
        sec(
          "skew",
          "捕获偏斜 s",
          -Math.max(200 * ps, Math.abs(s)),
          Math.max(200 * ps, Math.abs(s)),
        ),
        sec(
          "tpd",
          p.locked ? "最大 tpd · 锁定" : "最大 tpd",
          0,
          Math.max(1500 * ps, p.tpd),
          {
            group: "组合路径",
            disabled: !!p.locked,
            hint: p.locked ? "已复制上游计算结果。最小角独立设置。" : undefined,
          },
        ),
        sec("tcd", "最小 tcd", 0, Math.max(200 * ps, p.tcd)),
        toggle("buffer", "串入延迟单元", { group: "缓冲器" }),
        ...(p.buffer
          ? [
              choice("branch", "位置", ["共用", "仅快支", "仅慢支"]),
              sec("bufMin", "最小延迟", 0, Math.max(200 * ps, p.bufMin)),
              sec("bufMax", "最大延迟", 0, Math.max(200 * ps, p.bufMax)),
            ]
          : []),
        sec("setup", "建立 setup", 0, Math.max(250 * ps, p.setup), { group }),
        sec("hold", "保持 hold", 0, Math.max(250 * ps, p.hold)),
        sec("pcq", "最大 clk→Q", 0, Math.max(250 * ps, p.pcq), {
          advanced: true,
        }),
        sec("ccq", "最小 clk→Q", 0, Math.max(250 * ps, p.ccq), {
          advanced: true,
        }),
      ],
      warning: warn,
      formula:
        "Sₛ = T + s − tsetup − (tpcq + tpd)     Sₕ = tccq + tcd − s − thold",
      terms: {
        T: "period",
        s: "skew",
        tsetup: "setup",
        tpcq: "pcq",
        tpd: "tpd",
        tccq: "ccq",
        tcd: "tcd",
        thold: "hold",
      },
      steps: [
        "发射沿记为 0。捕获时钟同沿在 " +
          tt(s) +
          "，下一上升沿在 " +
          tt(r.capture) +
          "。",
        "慢角到达 " +
          tt(r.aMax) +
          "，建立截止 " +
          tt(r.rSetup) +
          "，相减得 " +
          signed(r.setup) +
          "。",
        "快角到达 " +
          tt(r.aMin) +
          "，保持禁区至 " +
          tt(r.rHold) +
          "，相减得 " +
          signed(r.hold) +
          "。两条线表示同一位的两种延迟边界。",
        "本路径由 setup 给出的周期下界是 " +
          tt(r.minPeriod) +
          "。只有 hold 也合格，才可用其倒数表示这个固定模型的频率上界。",
      ],
      insight:
        "正偏斜给慢路径更多时间，也把保持禁区推迟。共用缓冲器会同时增加快角和慢角延迟。",
      plots: [
        logic(
          "路径两角",
          fullTimes,
          [
            ["发射", (t) => rising(t, T), blue, "period"],
            ["捕获", (t) => rising(t, T, s), gold, "skew"],
            ["D 慢角", (t) => reached(t, r.aMax), violet, "tpd"],
            ["D 快角", (t) => reached(t, r.aMin), mint, "tcd"],
          ],
          {
            cursor: r.aMax,
            markers: [
              mark(s, "s", gold, "skew"),
              mark(T / 2, "T/2", blue, "launchFall", "period"),
              mark(T, "T", blue, "period"),
              mark(r.aMax, "最晚", violet),
              mark(r.aMin, "最早", mint),
            ],
            bands: windows,
            caption:
              "红带检查同沿 hold，金带检查下一沿 setup。快、慢角分别取上下界。",
          },
        ),
        logic(
          "同沿放大",
          holdTimes,
          [
            ["发射", (t) => t >= 0, blue, "period"],
            ["捕获", (t) => reached(t, s), gold, "skew"],
            ["D 快角", (t) => reached(t, r.aMin), mint, "tcd"],
          ],
          {
            cursor: r.aMin,
            markers: [
              mark(s, "s", gold, "skew"),
              mark(r.rHold, "禁止至", red),
              mark(r.aMin, "最早", mint),
            ],
            bands: [windows[0]],
            caption: "只看本次发射与捕获沿，不随下一拍推远而缩小。",
          },
        ),
      ],
      diagram: ({ x, set }) => (
        <>
          <Head x={26} y={31} color={blue} anchor="start">
            发射沿 0
          </Head>
          <Head x={692} y={31} color={gold} anchor="end">
            下一捕获沿 {tt(r.capture)}
          </Head>
          <EdgeFF
            x={95}
            y={128}
            id="pcq"
            label="FF_L"
            sub={x >= 0 ? "发射" : "等待"}
            clock="0"
          />
          <EdgeFF
            x={607}
            y={128}
            id="setup"
            label="FF_C"
            sub="捕获"
            clock={tt(s)}
            color={r.feasible ? mint : red}
          />
          <Wire d="M20 128H43 M147 128H190V80H246 M190 128V176H246" />
          <Dot x={190} y={128} />
          <Text x={180} y={111} size={12}>
            Q
          </Text>
          <Box
            x={246}
            y={55}
            w={132}
            h={50}
            label="组合 · 慢角"
            sub={tt(p.tpd)}
            color={violet}
            id="tpd"
          />
          <Box
            x={246}
            y={151}
            w={132}
            h={50}
            label="组合 · 快角"
            sub={tt(p.tcd)}
            color={mint}
            id="tcd"
          />
          {[80, 176].map((y, j) => {
            const inserted = p.buffer && (j ? p.branch !== 2 : p.branch !== 1),
              arrived = x >= (j ? r.aMin : r.aMax);
            return (
              <Group
                key={y}
                id="buffer"
                onClick={() => set({ buffer: +!p.buffer })}
                title="切换延迟单元"
              >
                <Wire
                  d={"M378 " + y + "H419 M459 " + y + "H514V128"}
                  color={arrived ? (j ? mint : violet) : dim}
                />
                {inserted ? (
                  <path
                    d={"M419 " + (y - 14) + "v28l40 -14Z"}
                    fill="#142633"
                    stroke={gold}
                    strokeWidth={1.7}
                  />
                ) : (
                  <Wire d={"M419 " + y + "H459"} />
                )}
                <Text
                  x={439}
                  y={y - 25}
                  color={inserted ? gold : dim}
                  size={12}
                >
                  {inserted ? tt(j ? p.bufMin : p.bufMax) : "＋缓冲"}
                </Text>
              </Group>
            );
          })}
          <Dot x={514} y={128} />
          <Wire d="M514 128H555 M659 128H692" />
          <Text x={682} y={108} color={r.feasible ? mint : red} bold>
            {r.feasible ? "Q✓" : "Q=X"}
          </Text>
          <Wire d="M95 200V231H607V200" color={gold} id="skew" />
          <Wire d="M17 231H95" color={gold} />
          <Node
            x={95}
            y={231}
            id="period"
            label={"T " + tt(T)}
            dy={20}
            color={blue}
          />
          <Box
            x={279}
            y={212}
            w={130}
            h={38}
            id="skew"
            label={"s " + signed(s)}
            color={gold}
          />
          <Head x={235} y={278} id="setup" color={status(r.setup)}>
            setup {signed(r.setup)}
          </Head>
          <Head x={485} y={278} id="hold" color={status(r.hold)}>
            hold {signed(r.hold)}
          </Head>
        </>
      ),
      probe: ({ x }) => [
        ["发射 CLK", +rising(x, T), "", "period"],
        ["捕获 CLK", +rising(x, T, s), "", "skew"],
        ["快角", reached(x, r.aMin) ? "已达" : "途中", "", "tcd"],
        ["慢角", reached(x, r.aMax) ? "已达" : "途中", "", "tpd"],
        ["Q_C", r.feasible ? "可采样" : "X", "", "setup"],
      ],
    };
  },
};
export const sampleLesson: Lesson = {
  id: "seq-window",
  title: "单沿采样窗",
  group: "时序预算",
  question: "把 D 的变化拖到禁区两侧。",
  initial: windowDefaults,
  adjust(p, e) {
    const r = { ...p, ...e };
    if ("leftEdge" in e) r.setup = clamp(p.edge - e.leftEdge, 0, 250 * ps);
    if ("rightEdge" in e) r.hold = clamp(e.rightEdge - p.edge, 0, 250 * ps);
    delete r.leftEdge;
    delete r.rightEdge;
    return r;
  },
  solve(p) {
    const r = sampleWindow(p),
      legal = r.valid;
    return {
      model: "触发器 · 建立与保持",
      metrics: [
        ["采样结果", r.q, "", "data", legal ? "ok" : "bad"],
        [r.check + " 裕量", r.slack, "s", "edge", result(r.slack)],
        ["稳定起点", r.start, "s", "setup"],
        ["稳定终点", r.end, "s", "hold"],
      ],
      warning: r.collision
        ? "D 与时钟同时切换，采样不确定。"
        : !legal
          ? r.check + " 违例，Q 的逻辑值无法保证。"
          : !r.slack
            ? "恰好满足边界，余量为零。"
            : undefined,
      controls: [
        sec("data", "数据跳变 D", 700 * ps, 1300 * ps),
        sec("edge", "采样沿 tₑ", 800 * ps, 1200 * ps),
        sec("setup", "建立 setup", 0, 250 * ps),
        sec("hold", "保持 hold", 0, 250 * ps),
      ],
      actions: [940, 960, 1010, 1030].map((t) =>
        action(t + " ps", { data: t * ps }, snap(p.data - t * ps) === 0),
      ),
      links: [focusTiming],
      formula: "D 稳定区间 = [ tₑ − tsetup , tₑ + thold ]",
      terms: { D: "data", tₑ: "edge", tsetup: "setup", thold: "hold" },
      steps: [
        "只在采样上升沿附近检查 D。",
        "时钟到达 " +
          tt(p.edge) +
          "，两侧需要 " +
          tt(p.setup) +
          " 与 " +
          tt(p.hold) +
          " 的稳定时间。",
        "数据跳变在 " +
          tt(p.data) +
          "，此时 " +
          r.check +
          " 判定为 " +
          (r.valid ? "通过" : "无法保证") +
          "。",
      ],
      insight:
        "X 表示无法保证采样结果。即使捕获到确定的比特，也不能据此认定没有违例。",
      plots: [
        logic(
          "采样窗口",
          [
            Math.min(700 * ps, r.start - 40 * ps),
            r.start,
            p.data,
            p.edge,
            r.end,
            Math.max(1300 * ps, r.end + 40 * ps),
          ],
          [
            ["D", (t) => reached(t, p.data), blue, "data"],
            ["CLK", (t) => reached(t, p.edge), gold, "edge"],
          ],
          {
            cursor: p.edge,
            markers: [
              mark(p.data, "D", blue, "data"),
              mark(p.edge, "tₑ", gold, "edge"),
              mark(r.start, "建立", mint, "leftEdge", "setup"),
              mark(r.end, "保持", red, "rightEdge", "hold"),
            ],
            bands: [band(r.start, p.edge), band(p.edge, r.end, red)],
          },
        ),
      ],
      diagram: ({ x }) => (
        <>
          <EdgeFF
            x={359}
            y={104}
            id="edge"
            label="D FF"
            clock={tt(p.edge)}
            color={legal ? blue : red}
          />
          <Wire d="M107 104H307" color={tone(x >= p.data)} id="data" />
          <Node
            x={107}
            y={104}
            id="data"
            label={"D = " + +reached(x, p.data)}
            color={blue}
          />
          <Wire d="M411 104H607" color={legal ? mint : red} />
          <Node
            x={607}
            y={104}
            id="edge"
            label={"Q = " + (x < p.edge ? "—" : r.q)}
            color={legal ? mint : red}
          />
          <Wire d="M359 176H109" color={gold} />
          <Text x={88} y={176} color={gold}>
            CLK
          </Text>
          <Wire d="M74 235H646" />
          <Wire d="M359 215V249" color={gold} />
          <Group id="setup">
            <Wire d="M213 228V242 M213 235H359" color={gold} />
            <Text x={286} y={216} color={gold}>
              setup {tt(p.setup)}
            </Text>
          </Group>
          <Group id="hold">
            <Wire d="M508 228V242 M359 235H508" color={red} />
            <Text x={432} y={216} color={red}>
              hold {tt(p.hold)}
            </Text>
          </Group>
          <Text x={213} y={263}>
            {tt(r.start)}
          </Text>
          <Text x={359} y={263} color={gold}>
            {tt(p.edge)}
          </Text>
          <Text x={508} y={263}>
            {tt(r.end)}
          </Text>
        </>
      ),
    };
  },
};

export const borrowLesson: Lesson = {
  id: "seq-borrow",
  title: "锁存器借时",
  group: "时序预算",
  question: "推迟 L₂ 输入，看下一级还剩多久。",
  initial: borrowDefaults,
  adjust(p, e) {
    const next = { ...p, ...e };
    if (e.period !== undefined) {
      next.open2 = (p.open2 * e.period) / p.period;
      next.close1 = (p.close1 * e.period) / p.period;
    }
    return next;
  },
  solve(p) {
    const r = borrowing(p),
      T = p.period;
    const windows = [
      band(0, p.close1, blue),
      band(p.open2, T, gold),
      band(T, r.closeNext, blue),
    ];
    const label =
      r.setup < 0 ? "未建立" : r.transparent ? "窗内通过" : "等待开窗";
    const gap = snap(p.open2 - p.close1);
    return {
      model: "两相透明窗 · 事件模型",
      metrics: [
        ["借用时间", r.setup < 0 ? null : r.borrow, "s", "arrival"],
        [
          "下段可用",
          r.budget,
          "s",
          "close1",
          r.budget === null ? "bad" : result(r.budget),
        ],
        ["本段裕量", r.setup, "s", "setup", result(r.setup)],
        ["L₂ 输出", r.setup < 0 ? "X" : r.launch, "s", "latency"],
        ["下次截止", r.nextLimit, "s", "close1"],
        ["直通余量", r.overlap ? r.shortest : null, "s", "shortest"],
      ],
      warning:
        r.setup < 0
          ? "输入晚于关窗前的建立截止，本拍输出无法保证。"
          : r.overlap
            ? r.through
              ? "两相重叠，最短路径可能在同一窗口穿过两级。"
              : "两相有重叠。本例最短路径大于重叠时间。"
            : undefined,
      controls: [
        sec("arrival", "到达 L₂", 0, Math.max(1300 * ps, T * 1.3, p.arrival), {
          group: "数据",
        }),
        sec("open2", "L₂ 开窗", 50 * ps, T - 10 * ps, { group: "两相时钟" }),
        sec("close1", "L₁ 关窗", 50 * ps, T - 10 * ps),
        sec("period", "周期 T", 600 * ps, 2 * ns),
        sec("setup", "建立时间", 0, 150 * ps),
        sec("latency", "单锁存延迟", 0, 200 * ps, { group: "传播延迟" }),
        sec("shortest", "组合最短路径", 0, 200 * ps),
      ],
      actions: [
        action("借 120 ps", borrowDefaults),
        action("到达 990 ps", { ...borrowDefaults, arrival: 990 * ps }),
        action("非重叠", {
          ...borrowDefaults,
          close1: 450 * ps,
          open2: 550 * ps,
        }),
        action("重叠", {
          ...borrowDefaults,
          close1: 550 * ps,
          open2: 450 * ps,
        }),
      ],
      formula:
        "tQ₂ = max(t开窗 , t到达) + t锁存     预算 = t下次关窗 − tsetup − tQ₂",
      terms: {
        "tQ₂": "latency",
        t开窗: "open2",
        t到达: "arrival",
        t锁存: "latency",
        t下次关窗: "close1",
        tsetup: "setup",
      },
      steps: [
        "假设 L₁ 已合法产生本拍输入。名义级边界为 " + tt(T / 2) + "。",
        "L₂ 在 " +
          tt(p.open2) +
          " 开窗，输入最晚 " +
          tt(r.limit) +
          " 才能稳定捕获。当前状态为" +
          label +
          "。",
        r.setup < 0
          ? "违例时不把下一段预算当作有效结果。"
          : "下一次 L₁ 关窗在 " +
            tt(r.closeNext) +
            "。扣掉 setup 与实际发射时刻，还剩 " +
            tt(r.budget) +
            "。",
        "若两相同时透明，比较两只锁存器和最短组合路径的总延迟与重叠时长。这只检查本例的直通风险。",
      ],
      insight: "晚到的数据仍可穿过透明的 L₂，但拖晚了下一级的起点。",
      plots: [
        logic(
          "两相窗口",
          [
            0,
            p.close1,
            p.open2,
            p.arrival,
            r.limit,
            T,
            r.launch,
            r.nextLimit,
            r.closeNext,
            Math.max(1.68 * T, r.closeNext + 0.06 * T),
          ],
          [
            [
              "L₁",
              (t) => t < p.close1 || (t >= T && t < r.closeNext),
              blue,
              "close1",
            ],
            ["L₂", (t) => t >= p.open2 && t < T, gold, "open2"],
            ["D₂", (t) => t >= p.arrival, violet, "arrival"],
            [
              "Q₂",
              (t) =>
                r.setup < 0 && t >= T ? 2 : t >= r.launch && r.setup >= 0,
              mint,
              "latency",
            ],
          ],
          {
            cursor: p.arrival,
            bands: windows,
            markers: [
              mark(p.arrival, "D₂", violet, "arrival"),
              mark(p.open2, "开", gold, "open2"),
              mark(p.close1, "关", blue, "close1"),
              mark(r.limit, "截止", red),
              mark(r.nextLimit, "下次截止", red),
            ],
            caption: "蓝色为 L₁，金色为 L₂。重合的开关沿也可单独调节。",
          },
        ),
      ],
      diagram: ({ x }) => (
        <>
          <Box
            x={44}
            y={76}
            w={90}
            h={74}
            label="L₁"
            sub={x < p.close1 ? "透明" : "已发射"}
            id="close1"
            color={blue}
          />
          <Wire d="M134 113H173 M274 113H317 M407 113H446 M547 113H586" />
          <Box
            x={173}
            y={88}
            w={101}
            h={50}
            label="逻辑 1"
            id="arrival"
            color={violet}
          />
          <Box
            x={317}
            y={76}
            w={90}
            h={74}
            label="L₂"
            sub={x >= p.open2 && x < T ? "透明" : "锁存"}
            id="open2"
            color={gold}
          />
          <Box
            x={446}
            y={88}
            w={101}
            h={50}
            label="逻辑 2"
            id="shortest"
            color={mint}
          />
          <Box
            x={586}
            y={76}
            w={90}
            h={74}
            label="下拍 L₁"
            sub={x >= T && x < r.closeNext ? "透明" : "锁存"}
            id="close1"
            color={blue}
          />
          <Node
            x={295}
            y={113}
            id="arrival"
            label={"D₂ " + tt(p.arrival)}
            dy={-61}
            color={violet}
          />
          <Node
            x={428}
            y={113}
            id="latency"
            label={r.setup < 0 ? "Q₂ X" : "Q₂ " + tt(r.launch)}
            dy={55}
            color={r.setup < 0 ? red : mint}
          />
          <Wire d="M89 150V210H631V150" color={blue} id="close1" />
          <Wire d="M362 150V238H89" color={gold} id="open2" />
          <Text x={67} y={210} color={blue}>
            φ₁
          </Text>
          <Text x={67} y={238} color={gold}>
            φ₂
          </Text>
          <Head x={360} y={274} color={r.setup < 0 || r.through ? red : mint}>
            {label}　·　
            {gap < 0
              ? "重叠 " + tt(-gap)
              : gap > 0
                ? "死区 " + tt(gap)
                : "两窗相接"}
          </Head>
        </>
      ),
      probe: ({ x }) => [
        ["L₂", x >= p.open2 && x < T ? "透明" : "保持", "", "open2"],
        ["D₂", x >= p.arrival ? 1 : 0, "", "arrival"],
        [
          "Q₂",
          r.setup < 0 && x >= T ? "X" : +(x >= r.launch && r.setup >= 0),
          "",
          "latency",
        ],
      ],
    };
  },
};

function And({
  x,
  y,
  id,
  high,
}: {
  x: number;
  y: number;
  id: string;
  high: boolean;
}) {
  return (
    <Group id={id}>
      <path
        d={"M" + (x - 26) + " " + (y - 22) + "h28a22 22 0 0 1 0 44h-28Z"}
        fill="#101e30"
        stroke={tone(high)}
        strokeWidth={1.8}
      />
      <Text x={x - 2} y={y} color={tone(high)}>
        &amp;
      </Text>
    </Group>
  );
}
export const gatingLesson: Lesson = {
  id: "seq-gating",
  title: "无毛刺门控",
  group: "时序预算",
  question: "拖动 EN 边沿，比较两路时钟。",
  initial: gateDefaults,
  adjust(p, e) {
    const q = { ...p, ...e };
    if (e.period !== undefined) {
      q.en = (p.en * q.period) / p.period;
      q.gateTime = Math.min(q.gateTime, 0.2 * q.period);
      q.latency = Math.min(q.latency, 0.2 * q.period);
    }
    return q;
  },
  solve(p) {
    const r = gating(p),
      T = p.period;
    const first = r.direct[0],
      shortWidth =
        first && r.direct.find((d) => snap(d.end - d.start - T / 2) < 0);
    return {
      model: "ICG · 低相锁存 + AND",
      metrics: [
        [
          "直接 AND",
          shortWidth ? shortWidth.end - shortWidth.start : "无短脉冲",
          "s",
          "direct",
          shortWidth ? "bad" : "ok",
        ],
        ["ICG 首沿", r.safe[0]?.start ?? "无脉冲", "s", "safe"],
        ["直接功率", r.pDirect, "W", "cl"],
        ["ICG 功率", r.pSafe, "W", "extra"],
        ["门控开销", r.overhead, "W", "extra"],
        ["时钟频率", 1 / T, "Hz", "period"],
      ],
      controls: [
        sec("en", "EN 边沿", 0, 2.4 * T, { group: "输入" }),
        choice("fall", "方向", ["0 → 1", "1 → 0"]),
        sec("period", "周期 T", 500 * ps, 2 * ns),
        capacitance("cl", "时钟负载", "cl", { group: "功耗估算" }),
        capacitance("extra", "锁存及门控电容", "extra"),
        vddKnob(),
        sec("gateTime", "AND 延迟", 0, 0.2 * T, { advanced: true }),
        sec("latency", "锁存延迟", 0, 0.2 * T, { advanced: true }),
      ],
      warning:
        r.edgeAtRise || r.nearRise
          ? "EN 贴近采样上升沿。下图按事件顺序示意，硬件还需满足建立与保持。"
          : undefined,
      actions: [
        action("高相开启", { en: 0.2 * T, fall: 0 }),
        action("低相开启", { en: 0.7 * T, fall: 0 }),
        action("高相关闭", { en: 0.2 * T, fall: 1 }),
      ],
      formula: "Pclk ≈ ( α Cclk + Cicg ) VDD² / T",
      terms: { Cclk: "cl", Cicg: "extra", VDD: "vdd", T: "period", α: "en" },
      steps: [
        "直接 AND 会在 CLK 已高时响应 EN。变化时刻为 " + tt(p.en) + "。",
        "低电平锁存器只在 CLK 为低时让 EN 进入。高相保持，避免在脉冲中途开、关。",
        "按三周期内实际的有效上升沿次数计算 α，并把门控单元另计为每周期都翻转的等效时钟电容。",
        "采用整幅跳变的能量预算。窄脉冲实际幅度和短路电流取决于电路，此处没有求解。",
      ],
      insight:
        "门控能省去空闲周期的负载充电。锁存器和 AND 本身占面积，也增加输入电容和时钟延迟。",
      plots: [
        logic(
          "门控脉冲",
          r.boundaries,
          [
            ["CLK", (t) => r.at(t).clk, blue, "period"],
            ["EN", (t) => r.at(t).en, gold, "en"],
            ["直接", (t) => r.at(t).direct, red, "direct"],
            ["锁存", (t) => r.at(t).latched, violet, "latency"],
            ["ICG", (t) => r.at(t).safe, mint, "safe"],
          ],
          {
            cursor: 0.31 * T,
            markers: [mark(p.en, "EN", gold, "en")],
            bands: r.direct
              .filter((d) => snap(d.end - d.start - T / 2) < 0)
              .map((d) => band(d.start, d.end, red)),
          },
        ),
      ],
      details: () => (
        <MiniTable
          labels={["有效上升沿", "第 1 拍", "第 2 拍", "第 3 拍"]}
          rows={[
            ["直接", ...r.countsDirect],
            ["ICG", ...r.countsSafe],
          ]}
        />
      ),
      diagram: ({ x }) => {
        const z = r.at(x);
        return (
          <>
            <Head x={85} y={42} color={dim}>
              直接门控
            </Head>
            <Head x={85} y={165} color={dim}>
              锁存门控
            </Head>
            <Wire d="M65 84H380 M65 106H380" color={dim} />
            <Text x={43} y={84} color={tone(z.en)}>
              EN
            </Text>
            <Text x={43} y={106} color={tone(z.clk)}>
              CLK
            </Text>
            <And x={406} y={95} id="direct" high={!!z.direct} />
            <Wire d="M430 95H616" color={tone(z.direct)} id="direct" />
            <Node
              x={560}
              y={95}
              id="direct"
              label={"直连 " + z.direct}
              color={r.short ? red : mint}
            />
            <GroundLoad x={616} y={95} />
            <Wire d="M65 208H150 M65 230H102V260H293V230H380 M210 260V242 M270 208H380" />
            <Dot x={210} y={260} />
            <Text x={43} y={208} color={tone(z.en)}>
              EN
            </Text>
            <Text x={43} y={230} color={tone(z.clk)}>
              CLK
            </Text>
            <Box
              x={150}
              y={177}
              w={120}
              h={65}
              label="低相锁存"
              sub={z.clk ? "保持" : "透明"}
              id="latency"
              color={violet}
            />
            <circle
              cx={210}
              cy={247}
              r={5}
              stroke={violet}
              fill="#0b1725"
              strokeWidth={1.4}
            />
            <Node
              x={323}
              y={208}
              id="latency"
              label={"EN_lat " + z.latched}
              color={violet}
            />
            <And x={406} y={219} id="safe" high={!!z.safe} />
            <Wire d="M430 219H616" color={tone(z.safe)} id="safe" />
            <Node
              x={560}
              y={219}
              id="safe"
              label={"ICG " + z.safe}
              color={mint}
            />
            <GroundLoad x={616} y={219} />
            <Text x={388} y={277} color={dim} size={13}>
              每拍上升沿　直连 {r.countsDirect.join(" / ")}　　ICG{" "}
              {r.countsSafe.join(" / ")}
            </Text>
          </>
        );
      },
      probe: ({ x }) => [
        ["CLK", r.at(x).clk, "", "period"],
        ["EN", r.at(x).en, "", "en"],
        ["EN_lat", r.at(x).latched, "", "latency"],
        ["直连", r.at(x).direct, "", "direct"],
        ["ICG", r.at(x).safe, "", "safe"],
      ],
    };
  },
};
function GroundLoad({ x, y }: { x: number; y: number }) {
  return (
    <Group id="cl">
      <g transform={"translate(" + x + " " + y + ") scale(.78)"}>
        <Cap x={0} y={32} label="Cclk" />
        <Gnd x={0} y={64} />
      </g>
    </Group>
  );
}
