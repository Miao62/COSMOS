import {
  Cap,
  Dot,
  Gnd,
  Group,
  Inv,
  Mos,
  Supply,
  T,
  Wire,
} from "../../studio/svg";
import {
  action,
  blue,
  choice,
  dim,
  fmt,
  gold,
  grid,
  mint,
  slider,
  toggle,
  trace,
  violet,
  type Ctx,
  type Graph,
  type Lesson,
  type Model,
  type Params,
} from "../../studio/types";
import {
  balanceSize,
  bestChain,
  bufferDefaults,
  evaluateChain,
  ringOscillator,
  sizeDefaults,
  sized,
  type Sizes,
} from "../../digital/front/design";
import { ordered } from "../../digital/front/math";
import { DataTable, dash, scalar, send, volts } from "./shared";

const sizeInitial = { ...sizeDefaults, vdd: 1.2, edge: 0, prevRiseR: 2e3 };
export const sizes: Lesson = {
  id: "sw-size",
  title: "尺寸与扇出",
  group: "反相器",
  question: "只把上管加宽，前级会快吗？",
  initial: sizeInitial,
  presets: [{ ...sizeInitial }, { ...sizeInitial, ap: 2, linked: 1 }],
  solve(p): Model {
    const { vdd, ap, an, cl, linked, ext, prevR, prevRiseR, fanout } = p;
    const params: Sizes = { ap, an, cl, linked, ext, prevR, prevRiseR, fanout };
    const one = sized(params);
    const x = ordered([...grid(0.25, 16, 161), ap]);
    const all = x.map((ap) => sized({ ...params, ap }));
    const original = sized({ ...params, an: 1, ap: 1 });
    const optimum = balanceSize(params);
    const up = !p.edge,
      active = up ? gold : mint;
    const total = an + ap,
      prev = up ? one.previousHL : one.previousLH;
    const current = up ? one.tplh : one.tphl;
    const input = up ? mint : blue;
    const charge = ((up ? 1 : -1) * vdd) / (2 * (up ? one.rp : one.rn));
    const delay = (key: keyof typeof one) => all.map((t) => t[key]);
    const improvement = (original.worst - one.worst) / original.worst;
    return {
      model: "两级 RC · 分段预算",
      actions: [
        action("只增大 Wp", { an: 1, ap: 2 }, ap === 2 && an === 1),
        action("同时加倍", { an: 2, ap: 2 }, an === 2 && ap === 2),
        action("加一级扇出", { linked: 1, fanout: Math.min(32, fanout + 1) }),
        action(
          "等面积平衡",
          { an: optimum.an, ap: optimum.ap },
          Math.abs(one.tplh - one.tphl) < 1e-17,
        ),
      ],
      links: [
        send(
          "测量波形",
          "switching",
          {
            vdd,
            mode: 0,
            rn: one.rn,
            rp: one.rp,
            cl: one.cl,
            slew: 0,
            width: Math.max(
              500e-12,
              Math.min(1e-8, 10 * Math.max(one.rn, one.rp) * one.cl),
            ),
          },
          "按当前尺寸折算两个电阻和总 CL。电容已计入尺寸代价。",
        ),
        send(
          "时序预算",
          "timing",
          { tpd: one.worst, locked: 1 },
          "传递前级和本级按实际边沿方向相加后的最坏值。",
        ),
        send(
          "缓冲链",
          "sw-buffer",
          { c1: one.cin, load: one.cl },
          "用当前输入电容作链首 Cin，总 CL 作末级输出负载。",
          one.cl < one.cin,
        ),
      ],
      metrics: [
        ["本级 tPLH", one.tplh, "s", "up"],
        ["本级 tPHL", one.tphl, "s", "down"],
        ["前级延时", prev, "s", "prev"],
        ["最坏路径", one.worst, "s", "Y"],
        ["本级输入", one.cin, "F", "Cin"],
        ["总负载", one.cl, "F", "C"],
        ["终点上升", one.pathLH, "s", "up"],
        ["终点下降", one.pathHL, "s", "down"],
        ["总宽度", total, "", "area"],
      ],
      controls: [
        choice("linked", "电容", ["冻结 CL", "联动 CL"], {
          group: "负载",
          focus: "C",
        }),
        choice("edge", "观察输出", ["上升", "下降"], { focus: "Y" }),
        slider("ap", "上管 aₚ", 0.25, 16, "倍", 0.05, {
          focus: "up",
          log: true,
          group: "尺寸",
        }),
        slider("an", "下管 aₙ", 0.25, 16, "倍", 0.05, {
          focus: "down",
          log: true,
        }),
        ...(linked
          ? [
              slider("ext", "固定外载", 1e-15, 100e-15, "F", 0.25e-15, {
                focus: "C",
                group: "电容",
              }),
              slider("fanout", "额外扇出", 0, 32, "个", 1, {
                focus: "C",
                hint: "每个后级输入为 2 fF",
              }),
            ]
          : [
              slider("cl", "固定 CL", 1e-15, 200e-15, "F", 0.25e-15, {
                focus: "C",
                group: "电容",
              }),
            ]),
        slider("prevR", "前级下拉", 200, 20e3, "Ω", 100, {
          group: "前级",
          focus: "prev",
          advanced: true,
        }),
        slider("prevRiseR", "前级上拉", 200, 20e3, "Ω", 100, {
          focus: "prev",
          advanced: true,
        }),
        slider("vdd", "供电 VDD", 0.8, 3.3, "V", 0.05, {
          focus: "VDD",
          advanced: true,
        }),
      ],
      plots: [
        {
          title: "单级延时",
          x,
          unit: "s",
          key: "ap",
          lines: [
            trace("tPLH", delay("tplh"), gold, "up"),
            trace("tPHL", delay("tphl"), mint, "down"),
            dash(
              "前级",
              delay(up ? "previousHL" : "previousLH"),
              violet,
              "prev",
            ),
          ],
          caption: "横轴为上管尺寸 aₚ。虚线显示前级为本级输入电容付出的延时。",
        },
        {
          title: "两级路径",
          x,
          unit: "s",
          key: "ap",
          lines: [
            trace("↓ → ↑", delay("pathLH"), gold, "up"),
            trace("↑ → ↓", delay("pathHL"), mint, "down"),
          ],
          caption: "输出上升配前级下降，输出下降配前级上升。分段延时相加。",
        },
        {
          title: "电容",
          x,
          unit: "F",
          key: "ap",
          lines: [
            trace("Cin", delay("cin"), blue, "Cin"),
            trace("CL", delay("cl"), gold, "C"),
            dash("P 扩散", delay("dp"), violet, "up"),
          ],
          caption: linked
            ? "两管扩散电容与外载相加。"
            : "CL 冻结，扩散电容只作对照。",
        },
      ],
      formula: "t路径 = ln(2) [R前·Cin + R本·CL]",
      terms: {
        R前: "prev",
        Cin: "Cin",
        R本: up ? "up" : "down",
        CL: "C",
        t路径: "Y",
      },
      steps: [
        "Rn = 2 kΩ / aₙ = " +
          fmt(one.rn, "Ω") +
          "，Rp = 4 kΩ / aₚ = " +
          fmt(one.rp, "Ω") +
          "。",
        "Cin = (aₙ + aₚ) fF = " +
          fmt(one.cin, "F") +
          "。" +
          (linked
            ? "CL = 外部电容 + 两管扩散 = " + fmt(one.cl, "F") + "。"
            : "CL 冻结在 " + fmt(one.cl, "F") + "，与尺寸无关。"),
        "终点" +
          (up ? "上升" : "下降") +
          "时，前级 " +
          fmt(prev, "s") +
          " 加本级 " +
          fmt(current, "s") +
          "，得到 " +
          fmt(prev + current, "s") +
          "。两段均按满摆幅的一阶半幅时间估算。",
        "固定 aₙ + aₚ = " +
          scalar(total) +
          " 和外载，搜索两边延时差的零点。" +
          (optimum.balanced
            ? "平衡尺寸 aₙ = " +
              scalar(optimum.an) +
              "，aₚ = " +
              scalar(optimum.ap) +
              "。"
            : "尺寸上下限内没有严格平衡点，选择差值较小的端点。"),
      ],
      insight:
        "与同负载单倍尺寸相比，最坏路径" +
        (Math.abs(improvement) < 1e-8
          ? "不变"
          : (improvement > 0 ? "缩短 " : "延长 ") +
            scalar(Math.abs(100 * improvement), 1) +
            "%") +
        "。前级所见 Cin = " +
        fmt(one.cin, "F") +
        "。",
      width: 704,
      height: 290,
      diagram: (ctx) => (
        <>
          <T x={105} y={70} color={dim}>
            前级
          </T>
          <T x={105} y={94} color={violet} bold>
            {fmt(prev, "s")}
          </T>
          <Wire d="M40 143H73" color={up ? blue : mint} />
          <Dot x={40} y={143} color={up ? blue : mint} />
          <Inv x={105} y={143} color={violet} id="prev" />
          <Wire
            d="M137 143H247V80H281 M247 143V206H281"
            color={input}
            id="Vin"
          />
          <T x={195} y={123} color={input} bold>
            Vin {up ? "↓" : "↑"}
          </T>
          <Dot x={247} y={143} color={input} />
          <Dot x={194} y={143} color={input} />
          <Wire d="M194 143V174" color={input} />
          <Cap x={194} y={206} id="Cin" color={input} />
          <Gnd x={194} y={238} />
          <T id="Cin" x={170} y={206} anchor="end" color={input}>
            Cin · {fmt(one.cin, "F")}
          </T>
          <Supply x={323} y={34} id="VDD" label={volts(vdd)} />
          <Wire
            d="M323 34V48 M323 112V143"
            color={up ? gold : dim}
            flow={up ? charge : 0}
          />
          <Mos
            id="up"
            x={323}
            y={80}
            p
            name={"Wp × " + scalar(ap)}
            on={up}
            current={up ? charge : 0}
            body="VDD"
          />
          <Wire
            d="M323 143V174 M323 238V252"
            color={!up ? mint : dim}
            flow={!up ? -charge : 0}
          />
          <Mos
            id="down"
            x={323}
            y={206}
            name={"Wn × " + scalar(an)}
            on={!up}
            current={!up ? -charge : 0}
            body="GND"
          />
          <Gnd x={323} y={252} />
          <Dot x={323} y={143} color={active} />
          <Wire id="Y" d="M323 143H574" color={active} flow={charge} />
          <T
            id="Y"
            x={516}
            y={108}
            color={active}
            bold
            onClick={() => ctx.set({ edge: +!p.edge })}
          >
            Y {up ? "↑" : "↓"} · {volts(vdd / 2)}
          </T>
          <T id="Y" x={516} y={84} color={dim}>
            半幅时刻 · {fmt(current, "s")}
          </T>
          {linked ? (
            <>
              <Dot x={453} y={143} color={active} />
              <Wire d="M453 143V174" color={active} />
              <Cap id="area" x={453} y={206} color={active} />
              <Gnd x={453} y={238} />
              <T x={453} y={269} color={active}>
                扩散 {fmt(one.dn + one.dp, "F")}
              </T>
            </>
          ) : null}
          <Dot x={574} y={143} color={active} />
          <Wire d="M574 143V174" color={active} />
          <Cap id="C" x={574} y={206} color={active} />
          <Gnd x={574} y={238} />
          <T x={582} y={269} color={active}>
            {linked ? "外载 " : "冻结 "}
            {fmt(linked ? one.external : one.cl, "F")}
          </T>
        </>
      ),
    };
  },
};

export const ring: Lesson = {
  id: "sw-ring",
  title: "环形振荡",
  group: "反馈",
  question: "断开反馈，或把级数改为偶数",
  initial: {
    n: 5,
    delay: 20.79e-12,
    closed: 1,
    symmetric: 0,
    tap: 1,
    vdd: 1.2,
  },
  adjust: (p, e) => {
    const q = { ...p, ...e };
    q.tap = Math.min(q.tap, q.n);
    return q;
  },
  solve(p): Model {
    const { n, delay, closed, symmetric, tap, vdd } = p;
    const unit = ringOscillator(n, delay, !!closed, !!symmetric);
    const x = grid(0, 4 * n * delay, n * 32 + 1);
    const edge = (i: number) => x.map((t) => vdd * unit.sample(t, i));
    const stages = ordered([tap, (tap % n) + 1, ((tap + n - 2) % n) + 1]);
    const data = stages.map((s, j) => ({
      ...trace("Y" + s, edge(s), [blue, mint, gold][j], "Y" + s),
      step: true,
    }));
    const ys = (ctx: Ctx, i: number) => unit.sample(ctx.x, i);
    const positions = Array.from({ length: n }, (_, i) => {
      const a = (2 * Math.PI * i) / n;
      return { x: 350 + 245 * Math.sin(a), y: 158 - 113 * Math.cos(a) };
    });
    return {
      model: "理想门延时事件",
      controls: [
        slider("n", "级数 N", 3, 11, "级", 1, { group: "环路" }),
        slider("delay", "单级平均延时", 1e-12, 5e-9, "s", 0.01e-12, {
          log: true,
          focus: "delay",
        }),
        toggle("closed", "闭合反馈", { focus: "feedback" }),
        toggle("symmetric", "完全对称初态", { focus: "feedback" }),
        slider("tap", "探针级", 1, n, "级", 1, { focus: "Y" + tap }),
        slider("vdd", "供电 VDD", 0.8, 3.3, "V", 0.05, { advanced: true }),
      ],
      actions: [
        action("5 级闭环", { n: 5, closed: 1, symmetric: 0 }),
        action("6 级闭环", { n: 6, closed: 1, symmetric: 0 }),
        action(closed ? "开环" : "闭环", { closed: +!closed }),
        action(
          symmetric ? "施加扰动" : "对称初态",
          { symmetric: +!symmetric },
          !!symmetric,
        ),
      ],
      metrics: [
        ["周期", unit.period, "s", "feedback"],
        ["频率", unit.freq, "Hz", "feedback"],
        ["单程延时", n * delay, "s", "delay"],
        ["启动条件", unit.reason ? "不能保证" : "假设已启动", "", "feedback"],
      ],
      warning: unit.reason ? unit.reason + "，不保证启动。" : undefined,
      plots: [
        {
          title: "传播事件",
          x,
          unit: "V",
          xUnit: "s",
          play: !unit.reason,
          events: grid(0, 4 * n * delay, 4 * n + 1),
          cursor: 0,
          yMin: 0,
          yMax: vdd * 1.1,
          lines: data,
          caption: unit.reason
            ? "当前无可靠振荡频率，不绘制虚构波形。"
            : "由反相和固定传播延时生成逻辑事件。波形幅值取理想电源轨。",
        },
      ],
      formula: "T ≈ 2 N tpd   ·   f ≈ 1 / T",
      terms: { tpd: "delay", T: "feedback", f: "feedback" },
      steps: [
        "闭合奇数级反相链，并假定已由扰动触发。",
        "一个边沿经过 N 级需要 " +
          fmt(n * delay, "s") +
          "，绕行一周后极性翻转。",
        "相同极性再次到达需要两周。" +
          (unit.reason
            ? "目前没有可报告的启动状态。"
            : "T = " +
              fmt(unit.period, "s") +
              "，f ≈ " +
              fmt(unit.freq, "Hz") +
              "。"),
      ],
      insight:
        "级数增加会降低事件频率。实际振幅、噪声和能否起振仍需模拟电路模型。",
      width: 700,
      height: 316,
      probe: (ctx) =>
        unit.reason
          ? []
          : stages.map((i) => ["Y" + i, ys(ctx, i) * vdd, "V", "Y" + i]),
      diagram: (ctx) => (
        <>
          {positions.map((p, i) => {
            const a = positions[(i + n - 1) % n],
              b = p,
              dx = b.x - a.x,
              dy = b.y - a.y;
            const x = (a.x + b.x) / 2,
              y = (a.y + b.y) / 2,
              len = Math.hypot(dx, dy),
              angle = (Math.atan2(dy, dx) * 180) / Math.PI;
            const k = Math.min(1, len / 88),
              value = ys(ctx, i + 1),
              ink = unit.reason ? dim : value ? blue : mint;
            const pinColor = unit.reason ? dim : ys(ctx, i || n) ? blue : mint;
            const norm = Math.hypot((x - 350) / 245 ** 2, (y - 158) / 113 ** 2);
            const labelX = x + (32 * (x - 350)) / 245 ** 2 / norm,
              labelY = y + (32 * (y - 158)) / 113 ** 2 / norm;
            const half = len / 2;
            return (
              <Group
                key={i}
                id={"Y" + (i + 1)}
                title={"探针 Y" + (i + 1)}
                onClick={() => ctx.set({ tap: i + 1 })}
              >
                <g transform={`translate(${x} ${y}) rotate(${angle})`}>
                  <Wire d={`M${-half} 0L${-32 * k} 0`} color={pinColor} />
                  <g transform={`scale(${k})`}>
                    <Inv x={0} y={0} color={tap === i + 1 ? gold : ink} />
                  </g>
                  <Wire
                    d={`M${32 * k} 0H${closed || i !== n - 1 ? half : 32 * k + 1}`}
                    color={ink}
                  />
                </g>
                <Dot x={b.x} y={b.y} color={ink} r={tap === i + 1 ? 5 : 3} />
                <T
                  x={labelX}
                  y={labelY}
                  color={tap === i + 1 ? gold : ink}
                  size={13}
                  bold
                >
                  Y{i + 1}
                </T>
              </Group>
            );
          })}
          <g transform={n === 3 ? "translate(0 -13)" : undefined}>
            <Group
              id="feedback"
              title="切换反馈"
              onClick={() => ctx.set({ closed: +!closed })}
            >
              <T
                x={350}
                y={134}
                color={unit.reason ? gold : mint}
                bold
                size={18}
              >
                {unit.reason ? "未保证起振" : fmt(unit.freq, "Hz")}
              </T>
              <T x={350} y={163} color={dim}>
                {closed ? "闭环" : "开环"} · {n} 级
              </T>
              <T x={350} y={190} color={blue}>
                {unit.reason
                  ? "检查反馈与初态"
                  : "Y" + tap + " = " + ys(ctx, tap)}
              </T>
            </Group>
          </g>
        </>
      ),
    };
  },
};

const limits = (p: Params) => ({
  minN: p.minN,
  polarity: p.polarity,
  minCap: p.minCap,
  maxCap: p.maxCap,
});
const chainParams = (p: Params) => ({
  c1: p.c1,
  load: p.load,
  p: p.p,
  tau: p.tau,
});
function resolveChain(p: Params) {
  const q = chainParams(p),
    opt = bestChain(q, limits(p));
  const selected = opt.points[p.n - 1];
  const manualCaps = Array.from({ length: p.n }, (_, i) => p["cap" + (i + 1)]);
  const parasitics = Array.from({ length: p.n }, (_, i) => p["para" + (i + 1)]);
  const current = p.manual
    ? evaluateChain(q, manualCaps, parasitics)
    : selected;
  return { q, opt, current, selected };
}
function setChain(p: Params, e: Params) {
  const q = { ...p, ...e };
  if (e.f !== undefined) q.load = q.c1 * q.f;
  if (e.c1 !== undefined && e.f === undefined && e.load === undefined)
    q.load = q.c1 * p.f;
  q.f = q.load / q.c1;
  q.stage = Math.min(q.stage, q.n);
  if (
    ["c1", "f", "load", "p", "n", "minN", "polarity", "minCap", "maxCap"].some(
      (k) => e[k] !== undefined,
    )
  )
    q.manual = 0;
  const key = (prefix: string) => prefix + q.stage;
  if (e.capEdit !== undefined || e.parEdit !== undefined) {
    if (!q.manual) {
      resolveChain(p).current.stages.forEach((s, i) => {
        q["cap" + (i + 1)] = s.c;
        q["para" + (i + 1)] = s.p;
      });
    }
    if (e.capEdit !== undefined && q.stage !== 1) q[key("cap")] = e.capEdit;
    if (e.parEdit !== undefined) q[key("para")] = e.parEdit;
    q.manual = 1;
  }
  if (q.f >= 1 && q.f <= 4096 && q.n >= 1 && q.n <= 12) {
    const s = resolveChain(q).current.stages[q.stage - 1];
    q.capEdit = s.c;
    q.parEdit = s.p;
  }
  return q;
}
const chainDefault = {
  ...bufferDefaults,
  n: 4,
  f: 256,
  stage: 2,
  manual: 0,
  capEdit: 8e-15,
  parEdit: 1,
  minN: 1,
  polarity: 0,
  minCap: 0.25e-15,
  maxCap: 20e-12,
  high: 1,
};
export const buffer: Lesson = {
  id: "sw-buffer",
  title: "缓冲链",
  group: "互连与驱动",
  question: "点选一级，只加宽它再比较总延时",
  initial: chainDefault,
  adjust: setChain,
  solve(p): Model {
    const { n, stage, manual, f } = p;
    const { q, opt, current, selected } = resolveChain(p);
    const { best, points } = opt;
    const active = current.stages[stage - 1],
      upper = p.maxCap;
    const invalid = current.stages.some(
      (s) => s.c < p.minCap || s.c > p.maxCap,
    );
    const valid = selected.valid && !invalid;
    const nx = points.map((s) => s.n);
    const i = current.stages.map((_, j) => j + 1);
    const changed = current.delay - selected.delay;
    const stagePlot: Graph = {
      title: "逐级延时",
      x: i,
      unit: "s",
      xUnit: "级",
      cursor: stage,
      pick: (x) => ({ stage: Math.max(1, Math.min(n, Math.round(x))) }),
      lines: [
        {
          ...trace(
            "本级",
            current.stages.map((s) => s.delay),
            blue,
            "stage",
          ),
          dots: true,
        },
        {
          ...dash(
            "自动尺寸",
            selected.stages.map((s) => s.delay),
            gold,
          ),
          dots: true,
        },
      ],
      caption: "点选门级，右栏编辑其输入电容和本征延时。改变一级会影响相邻级。",
    };
    return {
      model: "逻辑努力 · 连续尺寸",
      actions: [
        {
          ...action("最短延时", { n: best?.n ?? n, manual: 0 }),
          disabled: !best,
        },
        {
          ...action("本级加宽", { capEdit: 2 * active.c }),
          disabled: stage === 1 || active.c * 2 > upper,
        },
        { ...action("恢复均分", { manual: 0 }), disabled: !manual },
        action("p = 0", { p: 0 }, p.p === 0),
      ],
      links: [
        send(
          "逻辑努力",
          "effort",
          { c1: p.c1, load: p.load, tau: p.tau },
          "复制首级输入、外部负载及单位延时，比较有分支路径。",
        ),
        send(
          "时序预算",
          "timing",
          { tpd: current.delay, locked: 1 },
          "采用当前缓冲链的级延时总和作为最大延时。",
          !valid,
        ),
      ],
      metrics: [
        ["总延时", current.delay, "s", "stage"],
        ["归一化 D/τ", current.normalized, "", "tau"],
        ["最优级数", best?.n ?? "无解", "级", "n"],
        ["输出极性", current.inverted ? "反相" : "同相", "", "polarity"],
        ["当前扇出", f, "倍", "load"],
        ["本级努力", active.effort, "", "stage"],
        ["本级延时", active.delay, "s", "stage"],
        ["相对自动尺寸", changed, "s", "stage"],
      ],
      controls: [
        slider("n", "反相级数 N", 1, 12, "级", 1, {
          focus: "n",
          group: "驱动路径",
        }),
        slider("p", "统一寄生 p", 0, 3, "", 0.05, { focus: "stage" }),
        slider("f", "总扇出 F", 1, 4096, "倍", 1, { log: true, focus: "load" }),
        slider("c1", "首级 Cin", 0.25e-15, 100e-15, "F", 0.25e-15, {
          log: true,
          focus: "C1",
        }),
        slider("load", "末端负载", p.c1, 4096 * p.c1, "F", undefined, {
          log: true,
          focus: "load",
        }),
        slider("stage", "编辑第几级", 1, n, "级", 1, {
          focus: "stage",
          group: "单级修改",
          disabled: n === 1,
        }),
        slider(
          "capEdit",
          "本级 Cin",
          Math.min(p.minCap, p.maxCap),
          Math.max(p.minCap, p.maxCap),
          "F",
          undefined,
          {
            log: true,
            disabled: stage === 1 || p.minCap >= p.maxCap,
            focus: "C" + stage,
          },
        ),
        slider("parEdit", "本级寄生", 0, 3, "", 0.05, { focus: "I" + stage }),
        choice("polarity", "输出要求", ["不限", "同相", "反相"], {
          group: "搜索约束",
          focus: "polarity",
        }),
        slider("minN", "最少级数", 1, 12, "级", 1),
        slider("minCap", "最小 Cin", 0.25e-15, 100e-15, "F", 0.25e-15, {
          log: true,
          advanced: true,
        }),
        slider("maxCap", "最大 Cin", 0.25e-15, 1e-9, "F", undefined, {
          log: true,
          advanced: true,
        }),
        slider("tau", "单位延时 τ", 1e-12, 1e-9, "s", 1e-12, {
          focus: "tau",
          advanced: true,
          log: true,
        }),
        toggle("high", "首级输入为 1", { focus: "Vin", advanced: true }),
      ],
      plots: [
        {
          title: "级数搜索",
          x: nx,
          key: "n",
          unit: "τ",
          xUnit: "级",
          lines: [
            {
              ...trace(
                "允许级数",
                points.map((v) => (v.valid ? v.normalized : NaN)),
                mint,
                "n",
              ),
              dots: true,
            },
            {
              ...dash(
                "全部候选",
                points.map((v) => v.normalized),
                dim,
              ),
              dots: true,
            },
          ],
          markers: best ? [{ x: best.n, label: "最优", color: mint }] : [],
          caption: "整数 N 从 1 到 12。灰色为候选，绿色为满足约束的级数。",
        },
        {
          title: "最优附近",
          x: nx,
          key: "n",
          unit: "τ",
          xUnit: "级",
          lines: [
            {
              ...trace(
                "局部候选",
                points.map((v) =>
                  best && v.valid && Math.abs(v.n - best.n) <= 2
                    ? v.normalized
                    : NaN,
                ),
                mint,
                "n",
              ),
              dots: true,
            },
          ],
          markers: best ? [{ x: best.n, label: "最优", color: mint }] : [],
          caption: "只放大最优点前后两级的有效候选。完整搜索仍检查全部 12 级。",
        },
        stagePlot,
        {
          title: "输入电容",
          x: stagePlot.x,
          unit: "F",
          xUnit: "级",
          pick: stagePlot.pick,
          cursor: stage,
          lines: [
            {
              ...trace(
                "Cin",
                current.stages.map((v) => v.c),
                blue,
                "stage",
              ),
              dots: true,
            },
          ],
          caption:
            "固定 L 与单位栅电容，Cin 与宽度成正比。末端负载为 " +
            fmt(q.load, "F") +
            "。",
        },
      ],
      warning: !best
        ? "没有满足全部约束的级数。检查首级尺寸和极性。"
        : !valid
          ? "当前设计超出" +
            (invalid ? "尺寸" : selected.reason) +
            "限制，不参与最优比较。"
          : selected.capped
            ? "末级 Cin 达到上限。前 N−1 级按相同努力分配。"
            : undefined,
      formula: "D / τ = Σ (pᵢ + Cᵢ₊₁ / Cᵢ)   ·   F = CL / C₁",
      terms: {
        D: "stage",
        τ: "tau",
        Cᵢ: "C" + stage,
        pᵢ: "I" + stage,
        CL: "load",
        "C₁": "C1",
      },
      steps: [
        "总扇出 F = " +
          fmt(q.load, "F") +
          " / " +
          fmt(q.c1, "F") +
          " = " +
          scalar(f) +
          "。本页 N 包含固定首级，对应课件超级缓冲器图中的 N+1。",
        "不触及尺寸边界、没有分支负载时，各级努力相同，Cᵢ = C₁ F^((i−1)/N)。归一化总延时为 N(p + F^(1/N))。",
        "枚举整数级数，检查极性、最少级数和电容范围。末级尺寸触顶时，固定该级后重新均分前段。",
        "第 " +
          stage +
          " 级的输入电容 " +
          fmt(active.c, "F") +
          "，所驱负载 " +
          fmt(active.load, "F") +
          "。d = τ(" +
          scalar(active.p) +
          " + " +
          scalar(active.effort) +
          ") = " +
          fmt(active.delay, "s") +
          "。",
        "手动调整局部 Cin 或 pᵢ 后逐级重算。改全局扇出、级数、搜索约束或统一 p 会返回自动尺寸。",
      ],
      insight: manual
        ? "与相同级数自动尺寸相比，总延时变化 " +
          fmt(changed, "s") +
          "。前一级的负载也随本级宽度改变。"
        : "最短链取决于负载和本征代价。偶数级保证同相输出。",
      details: () => (
        <DataTable
          labels={["级", "Cin", "负载", "努力", "pᵢ", "延时"]}
          rows={current.stages.map((s, i) => [
            i + 1,
            fmt(s.c, "F"),
            fmt(s.load, "F"),
            scalar(s.effort),
            scalar(s.p),
            fmt(s.delay, "s"),
          ])}
        />
      ),
      probe: () => [
        ["选中", stage, "级", "I" + stage],
        ["Cin", active.c, "F", "C" + stage],
        ["所驱负载", active.load, "F", "stage"],
        ["努力", active.effort, "", "stage"],
      ],
      width: 744,
      height: n <= 6 ? 226 : 336,
      diagram: (ctx) => {
        const cols = n <= 6 ? n : 6;
        const x0 = cols === 1 ? 355 : 135;
        const delta = cols === 1 ? 0 : 474 / (cols - 1);
        const row = (i: number) => (i < 6 ? 0 : 1);
        const centers = current.stages.map((s, i) => ({
          ...s,
          x: x0 + (row(i) ? 11 - i : i) * delta,
          y: n <= 6 ? 100 : row(i) ? 242 : 77,
          dir: row(i) ? -1 : 1,
          color: (p.high + i) % 2 ? blue : mint,
        }));
        const last = centers[n - 1],
          outX = last.dir > 0 ? 699 : Math.max(37, last.x - 94);
        const output = (p.high + n) % 2 ? blue : mint;
        return (
          <>
            <T
              id="Vin"
              x={58}
              y={centers[0].y - 24}
              color={centers[0].color}
              bold
            >
              源级
            </T>
            <Dot
              id="Vin"
              x={58}
              y={centers[0].y}
              color={centers[0].color}
              onClick={() => ctx.set({ high: +!p.high })}
            />
            {centers.map((s, i) => {
              const prev = centers[i - 1],
                ink = stage === i + 1 ? gold : s.color,
                pin = s.x - 40 * s.dir;
              const id = "I" + (i + 1),
                pick = () => ctx.set({ stage: i + 1 });
              const d =
                i === 0
                  ? `M58 ${s.y}H${s.x - 32}`
                  : i === 6
                    ? `M${prev.x + 32} ${prev.y}H701V${s.y}H${s.x + 32}`
                    : `M${prev.x + 32 * s.dir} ${s.y}H${s.x - 32 * s.dir}`;
              return (
                <g key={i}>
                  <Wire d={d} color={s.color} id={id} onClick={pick} />
                  <g transform={`translate(${s.x} ${s.y}) scale(${s.dir} 1)`}>
                    <Inv
                      id={id}
                      x={0}
                      y={0}
                      color={ink}
                      onClick={pick}
                      title={"编辑第 " + (i + 1) + " 级"}
                    />
                  </g>
                  <T
                    x={s.x}
                    y={s.y - 44}
                    id={id}
                    color={ink}
                    bold
                    onClick={pick}
                  >
                    INV{i + 1}
                  </T>
                  <T
                    x={s.x}
                    y={s.y - 26}
                    id={id}
                    size={12}
                    color={dim}
                    onClick={pick}
                  >
                    {fmt(s.delay, "s", 3)}
                  </T>
                  <Dot x={pin} y={s.y} color={s.color} />
                  <g transform={`translate(${pin} ${s.y}) scale(.7)`}>
                    <Cap
                      id={"C" + (i + 1)}
                      x={0}
                      y={32}
                      color={ink}
                      onClick={pick}
                    />
                    <Gnd x={0} y={64} />
                  </g>
                  <T
                    id={"C" + (i + 1)}
                    x={s.x - 5 * s.dir}
                    y={s.y + 64}
                    size={13}
                    bold={stage === i + 1}
                    color={ink}
                    onClick={pick}
                  >
                    {fmt(s.c, "F", 3)}
                  </T>
                </g>
              );
            })}
            <Wire
              d={`M${last.x + 32 * last.dir} ${last.y}H${outX}`}
              color={output}
            />
            <Dot x={outX} y={last.y} color={output} />
            <g transform={`translate(${outX} ${last.y}) scale(.7)`}>
              <Cap id="load" x={0} y={32} color={output} />
              <Gnd x={0} y={64} />
            </g>
            <T id="load" x={outX} y={last.y - 26} color={output}>
              CL
            </T>
            <T id="load" x={outX} y={last.y + 64} color={output} size={13}>
              {fmt(q.load, "F", 3)}
            </T>
          </>
        );
      },
    };
  },
};
