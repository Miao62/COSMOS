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
  type Ctx,
  type Model,
  type Action,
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
  Inv,
} from "../../studio/svg";
import {
  aoiPath,
  stick,
  bitsFor,
  physicalDefaults,
  placed,
  placementEdit,
  lutDefaults,
} from "../../digital/logic/method";
import { gateDefaults } from "../../digital/logic/gates";
import { fF, ps, timingCopy } from "../../digital/logic/stack";
import {
  abc,
  ink,
  Reality,
  toSynth,
  text,
  truthBox,
  truthGraph,
  widthControls,
  timeLink,
} from "./gate";
import { CellGate } from "./Effort";
type Study = ReturnType<typeof aoiPath>;
export const bits3 = (p: Params) => ({ a: p.a, b: p.b, c: p.c });
const levels = ["系统", "RTL", "门级", "晶体管", "版图"];
const domains = ["行为", "结构", "物理"];
const styleNames = ["全定制", "标准单元", "门阵列", "FPGA"];
const styleRows = [
  ["管宽、扩散与走线", "每层掩模", "6 管起，另计互连", "前期投入大，周期长"],
  ["单元与时序弧", "布局和布线", "1 个 AOI21 单元", "交付依赖库表征"],
  ["预制器件阵列", "定制互连层", "按可用基阵列计", "复用底层，加快交付"],
  ["LUT、触发器、路由", "现场改配置", "1 个 LUT3", "试错快，互连开销大"],
];
const flow = [
  ["规格与 RTL", "输入、时限", "功能描述与仿真向量"],
  ["逻辑综合", "RTL、单元库", "映射网表"],
  ["布局布线", "网表与物理约束", "实例坐标与互连"],
  ["DRC", "版图与设计规则", "违规几何位置"],
  ["LVS", "网表、版图提取图", "不一致连接与器件"],
  ["STA", "时序弧、寄生、约束", "时序路径和裕量"],
  ["签核", "工艺角与可靠性数据", "完整后端验证报告"],
];
function Gated({
  g,
  x = 0,
  y = 0,
  k = 1,
}: {
  g: Study;
  x?: number;
  y?: number;
  k?: number;
}) {
  const { a, b, c, cell } = g.group.p,
    v = Number(g.path.y);
  return (
    <g transform={"translate(" + x + " " + y + ") scale(" + k + ")"}>
      {cell ? (
        <>
          <CellGate x={130} y={122} kind="NAND2" id="cell" />
          <Wire d="M48 112H91" color={ink(a)} id="a" />
          <Wire d="M48 132H91" color={ink(b)} id="b" />
          <Wire d="M168 122H193" color={ink(Number(!(a && b)))} />
          <Inv x={225} y={122} color={ink(a * b)} />
          <Wire d="M257 122H301V171H336" color={ink(a * b)} />
          <CellGate x={375} y={181} kind="NOR2" />
          <Wire d="M48 191H336" id="c" color={ink(c)} />
          <Wire d="M413 181H468" id="Y" color={ink(v)} />
          <T x={501} y={181} color={ink(v)} id="Y">
            Y {v}
          </T>
          {["A", "B", "C"].map((s, i) => (
            <T
              key={s}
              x={25}
              y={[112, 132, 191][i]}
              color={ink([a, b, c][i])}
              id={s.toLowerCase()}
            >
              {s} {[a, b, c][i]}
            </T>
          ))}
        </>
      ) : (
        <>
          <Box
            x={176}
            y={85}
            w={154}
            h={138}
            label="AOI21"
            sub="¬(AB + C)"
            color={blue}
            id="cell"
          />
          {[a, b, c].map((t, i) => (
            <g key={i}>
              <Wire
                d={"M81 " + (116 + 38 * i) + "H176"}
                color={ink(t)}
                id={"abc"[i]}
              />
              <T x={54} y={116 + 38 * i} color={ink(t)}>
                {"ABC"[i]} {t}
              </T>
            </g>
          ))}
          <Wire d="M330 154H421" id="Y" color={ink(v)} />
          <T x={454} y={154} id="Y" color={ink(v)}>
            Y {v}
          </T>
        </>
      )}
    </g>
  );
}
export function StickDiagram({
  p,
  ctx,
  x = 0,
  y = 0,
  k = 1,
}: {
  p: Params;
  ctx: Ctx;
  x?: number;
  y?: number;
  k?: number;
}) {
  const s = stick(p),
    X = (u: number) => 112 + 40 * u;
  const m = (n: string) =>
    ctx.focus === n
      ? "#fff"
      : n === "Y"
        ? mint
        : n === "U"
          ? blue
          : n === "VDD"
            ? gold
            : dim;
  const b = ["A", "B", "C"];
  return (
    <g transform={"translate(" + x + " " + y + ") scale(" + k + ")"}>
      {[0, 1].map((j) => (
        <g key={j}>
          <path
            d={"M88 " + (105 + j * 126) + "H615"}
            stroke={j ? mint : gold}
            strokeWidth={19}
            opacity=".38"
          />
          <T x={54} y={105 + j * 126} color={j ? mint : gold}>
            {j ? "n+" : "p+"}
          </T>
        </g>
      ))}
      {s.poly.map((u, i) => (
        <Group
          id={b[i].toLowerCase()}
          key={i}
          onClick={() =>
            ctx.set({ [b[i].toLowerCase()]: p[b[i].toLowerCase()] ? 0 : 1 })
          }
        >
          <path
            d={"M" + X(u) + " 58V265"}
            stroke={i===1&&ctx.focus==="move"?gold:p[b[i].toLowerCase()] ? violet : "#746994"}
            strokeWidth={10}
          />
          <T x={X(u)} y={36} color={violet}>
            {b[i]} {p[b[i].toLowerCase()]}
          </T>
        </Group>
      ))}
      <Wire d="M112 105V68H432V105" id="U" color={m("U")} />
      <Wire
        d={
          "M272 105V166H112V231 M272 166H592" +
          (p.missing ? "" : "V231") +
          " M592 166H679"
        }
        id="Y"
        color={m("Y")}
      />
      <Dot x={272} y={166} color={m("Y")} />
      {!p.missing && <Dot x={592} y={166} color={m("Y")} />}
      <T id="Y" x={672} y={149} color={m("Y")} bold>
        Y
      </T>
      <Wire d="M592 105V53" color={gold} />
      <Supply x={592} y={53} color={gold} />
      <Wire d="M432 231V270" color={dim} />
      <Gnd x={432} y={270} />
      {s.pads.map((t, i) => (
        <Group
          key={i}
          id={t.i === 3 && t.j === 1 ? "missing" : t.net}
          title={t.net + " · " + (t.contact ? "接触孔" : "缺失连接")}
          onClick={
            t.i === 3 && t.j === 1
              ? () => ctx.set({ missing: p.missing ? 0 : 1 })
              : undefined
          }
        >
          <rect
            x={X(t.x) - 6}
            y={99 + 126 * t.j}
            width={12}
            height={12}
            fill={t.net === "X" ? "transparent" : "#0d1823"}
            stroke={t.contact ? m(t.net) : red}
            strokeWidth={2}
            strokeDasharray={t.contact ? "" : "3 2"}
          />
          <T x={X(t.x) + 15} y={87 + 126 * t.j} color={m(t.net)}>
            {t.net}
          </T>
        </Group>
      ))}
      {s.clearance.map((v) => (
        <g key={v.i}>
          <rect
            x={X(v.x) - 44}
            y={78}
            width={88}
            height={173}
            stroke={red}
            strokeDasharray="4 4"
            fill={red}
            fillOpacity=".07"
          />
          <T x={X(v.x)} y={289} color={red}>
            间距 {v.g}
          </T>
        </g>
      ))}
      {p.missing === 1 && (
        <T x={592} y={272} color={red}>
          Y 断开
        </T>
      )}
      <T x={293} y={314} size={12} color={dim}>
        同层重复的 Y、U 分别由金属连接 · 紫色为多晶硅
      </T>
    </g>
  );
}
const stickControl = [
  slider("move", "B 栅偏移", -2, 2, "格", 1),
  toggle("missing", "断开右下 Y 接触孔"),
];
const basics = {
  ...gateDefaults,
  kind: 3,
  cell: 0,
  move: 0,
  missing: 0,
  level: 2,
  domain: 1,
  style: 1,
  evaluate: 1,
  domino: 0,
  keeper: 0,
  restore: 0,
};
function yChart(ctx: Ctx) {
  const { p } = ctx;
  return (
    <g>
      {[29, 49, 69, 89, 109].map((r, j) => (
        <circle
          key={j}
          cx={149}
          cy={155}
          r={r}
          fill="none"
          stroke={4 - p.level === j ? "#668bac" : "#263847"}
          strokeDasharray={4 - p.level === j ? "" : "4 5"}
        />
      ))}
      {domains.map((name, i) => {
        const color = [blue, mint, gold][i],
          a = ((-150 + 120 * i) * Math.PI) / 180,
          dx = Math.cos(a),
          dy = Math.sin(a);
        return (
          <g key={i}>
            <Wire d={"M149 155l" + 111 * dx + " " + 111 * dy} color={color} />
            <T
              id="domain"
              x={149 + 131 * dx}
              y={155 + 131 * dy}
              size={16}
              color={color}
              onClick={() => ctx.set({ domain: i })}
              bold={p.domain === i}
            >
              {name}
            </T>
            {levels.map((l, j) => (
              <Dot
                key={j}
                x={149 + dx * (109 - j * 20)}
                y={155 + dy * (109 - j * 20)}
                title={name + " · " + l}
                color={p.domain === i && p.level === j ? "#fff" : color}
                r={p.domain === i && p.level === j ? 7 : 4}
                onClick={() => ctx.set({ domain: i, level: j })}
              />
            ))}
          </g>
        );
      })}
      <T x={149} y={155} color={blue} size={13}>
        Y
      </T>
    </g>
  );
}
const notes = [
  [
    "抑制条件成立时关断输出",
    "assign Y = ~((A & B) | C);",
    "Y = ¬(A·B + C)",
    "PDN 在 AB 或 C 成立时导通",
    "重复网络必须电气等价",
  ],
  [
    "控制逻辑模块与端口",
    "三个输入，一位组合输出",
    "宏单元与分解门链",
    "互补上下拉网络",
    "三根栅贯穿两行扩散",
  ],
  [
    "芯片区域与外部接口",
    "寄存器边界与约束",
    "单元引脚与走线",
    "沟道尺寸与接触",
    "扩散、栅与金属连接",
  ],
];
function YFigure({ ctx, g }: { ctx: Ctx; g: Study }) {
  const { p } = ctx;
  return (
    <g>
      {yChart(ctx)}
      <T x={148} y={37} size={12} color={dim}>
        外圈系统　内圈版图
      </T>
      <T x={515} y={28} color={mint} size={16} bold>
        {domains[p.domain]} · {levels[p.level]}
      </T>
      {p.domain === 0 ? (
        <g>
          <T x={515} y={104} color={blue} size={17}>
            Y = ¬(A · B + C)
          </T>
          <T x={515} y={141} color={dim}>
            assign Y = ~((A &amp; B) | C);
          </T>
          <T x={515} y={202} size={22} color={ink(g.path.y)}>
            ¬({p.a} · {p.b} + {p.c}) = {g.path.y}
          </T>
        </g>
      ) : p.level === 3 ? (
        <g transform="translate(296 46)">
          <Reality g={g.group} ctx={ctx} w={430} h={211} show={false} />
        </g>
      ) : p.level === 4 ? (
        <StickDiagram p={p} ctx={ctx} x={298} y={59} k={0.61} />
      ) : (
        <Gated g={g} x={300} y={33} k={0.82} />
      )}
      <T x={515} y={279} color={dim} size={14}>
        {notes[p.domain][p.level]}
      </T>
    </g>
  );
}
export const chart: Lesson = {
  id: "method-map",
  title: "同一函数的五个层次",
  group: "从功能到版图",
  initial: basics,
  question: "点 Y 图上的圆点，保持输入不变换个看法。",
  solve(p): Model {
    const g = aoiPath(p),
      r = stick(p),
      v = g.path.y;
    return {
      views: ["Y 图", "门级", "晶体管", "棒图"],
      height: 324,
      model: "AOI21 · 6T",
      actions: abc(p),
      metrics: [
        ["输出 Y", String(v), "", "Y"],
        ["真值校验", g.table.correct + " / 8"],
        ["晶体管", g.group.n.devices.length, "个"],
        ["最慢 RC", g.table.worst, "s", "cl"],
        [
          "教学几何",
          r.clean ? "满足" : "间距违规",
          "",
          "move",
          r.clean ? "ok" : "bad",
        ],
        [
          "教学连通",
          r.matches ? "一致" : "不一致",
          "",
          "missing",
          r.matches ? "ok" : "bad",
        ],
      ],
      controls: [
        choice("domain", "观察域", domains),
        choice("level", "抽象层", levels),
        choice("cell", "表示", ["AOI21", "分解门链"]),
        slider("cl", "负载 Cʟ", fF, 200 * fF, "F", undefined, { log: true }),
      ],
      extras: (ctx) => (
        <>
          {ctx.view === "棒图" ? (
            <div className="st-inline">
              <button
                aria-pressed={!!p.move}
                onClick={() => ctx.set({ move: p.move ? 0 : 2 })}
              >
                移动 B 栅
              </button>
              <button
                aria-pressed={!!p.missing}
                onClick={() => ctx.set({ missing: p.missing ? 0 : 1 })}
              >
                切换接触孔
              </button>
            </div>
          ) : null}
          {truthBox(g.group, g.table.rows, ctx)}
        </>
      ),
      links: [
        toSynth(g.group),
        {
          label: "几何与连通",
          send: {
            target: "stick",
            values: { ...bits3(p), move: p.move, missing: p.missing },
          },
        },
        {
          label: "摆放与布线",
          send: { target: "route", values: { ...bits3(p), cell: p.cell } },
        },
        {
          label: "生成 LUT3",
          send: { target: "lut", values: { ...lutDefaults, ...bits3(p) } },
        },
      ],
      formula: "Y = ¬(A B + C)　　 Y = NOR(INV(NAND(A, B)), C)",
      terms: { Y: "Y", A: "a", B: "b", C: "c" },
      plots: [
        truthGraph(g.group, g.table),
        {
          ...truthGraph(g.group, g.table),
          title: "延迟预算",
          unit: "s",
          yMin: 0,
          yMax: undefined,
          lines: [
            trace(
              "AOI21",
              g.table.rows.map((x) => x.delay),
              mint,
              "cl",
            ),
          ],
        },
      ],
      diagram: (ctx) =>
        ctx.view === "Y 图" ? (
          <YFigure ctx={ctx} g={g} />
        ) : ctx.view === "门级" ? (
          <Gated g={g} x={84} y={-5} k={1.04} />
        ) : ctx.view === "晶体管" ? (
          <Reality g={g.group} w={720} h={324} ctx={ctx} />
        ) : (
          <StickDiagram ctx={ctx} p={p} />
        ),
      warning:
        !r.clean || !r.matches
          ? "棒图中存在教学规则违规。参考真值仍由原网表生成。"
          : undefined,
      steps: [
        "行为描述消去结构，只保留函数与时序要求。assign Y = ~((A & B) | C);",
        "NAND 后接反相得到 AB，再与 C 送入 NOR。一个 AOI21 单元也能完成同样的运算。",
        "门级表示可以切换，延迟预算始终取本章固定 6T AOI21。PUN 与 PDN 都从综合器生成。",
        "相同栅序 A、B、C 可以共用扩散。棒图保留接触关系，没有版图比例或工艺尺寸。",
      ],
      insight:
        "同样的真值可以有不同的门数、引脚电容和布线。进入物理表示才看得到这些差异。",
    };
  },
};
export const sticks: Lesson = {
  id: "stick",
  title: "几何与连通",
  group: "从功能到版图",
  initial: basics,
  question: "移动栅线或删除接触孔，区分两类错误。",
  solve(p): Model {
    const s = stick(p),
      g = aoiPath(p),
      x = [-2, -1, 0, 1, 2];
    return {
      height: 333,
      model: "棒图 · 教学规则",
      actions: [
        action("间距违规", { move: 2, missing: 0 }),
        action("断开 Y", { move: 0, missing: 1 }),
        action("修复", { move: 0, missing: 0 }),
      ],
      metrics: [
        [
          "几何检查",
          s.clean ? "满足" : "违规",
          "",
          "move",
          s.clean ? "ok" : "bad",
        ],
        [
          "连通检查",
          s.matches ? "一致" : "不一致",
          "",
          "missing",
          s.matches ? "ok" : "bad",
        ],
        ["最小间距", Math.min(...s.gap), "格", "move"],
        ["正确器件", s.devices.filter((v) => v.match).length + " / 6"],
      ],
      controls: stickControl,
      extras: () => (
        <div className="logic-table">
          <table className="st-table">
            <thead>
              <tr>
                <th>扩散</th>
                <th>端点</th>
                <th>匹配</th>
              </tr>
            </thead>
            <tbody>
              {s.devices.map((d) => (
                <tr key={d.name}>
                  <td>{d.name}</td>
                  <td>
                    {d.u} · {d.v}
                  </td>
                  <td style={{ color: d.match ? mint : red }}>
                    {d.match ? "是" : "否"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ),
      plots: [
        {
          title: "多晶硅边缘间距",
          x,
          xUnit: "格",
          unit: "格",
          key: "move",
          lines: [0, 1].map((i) => ({
            ...trace(
              i ? "B 至 C" : "A 至 B",
              x.map((move) => stick({ ...p, move }).gap[i]),
              i ? gold : blue,
              "move",
            ),
            dots: true,
          })),
          markers: [{ y: 2, label: "最小间距", color: red }],
        },
      ],
      diagram: (ctx) => <StickDiagram ctx={ctx} p={p} />,
      probe: () => [
        ["p 扩散", "U → Y → U → VDD"],
        ["n 扩散", "Y → X → GND → Y"],
      ],
      warning: !s.clean
        ? "B 与相邻栅间距不足或覆盖接触孔。"
        : !s.matches
          ? "右下 Y 缺少接触孔。N_C 扩散端脱离金属 Y。"
          : undefined,
      links: [toSynth(g.group)],
      formula: "边缘间距 = |xᵢ − xⱼ| − 1 ≥ 2 格",
      terms: { 边缘间距: "move" },
      steps: [
        "格点取 1，每根栅宽 1，栅中心默认位于 2、6、10。相邻边缘间距至少 2。",
        "检查接触中心与栅中心的横向距离是否小于 1。移动 B 栅即重新计算。",
        "同网金属合并扩散端，未连接的接触端独立编号。按类型、栅和无序源漏端对照 6 管原网表。",
        "这两类规则只覆盖图中固定拓扑的测试项。没有连接真实 PDK、提取或签核工具。",
      ],
      insight:
        "合法间距不能证明连接正确。同一网表也可能画出不满足间距的几何图形。",
    };
  },
};

function Routed({ ctx, r }: { ctx: Ctx; r: ReturnType<typeof placed> }) {
  const { p } = ctx;
  const X = (x: number) => 55 + 25 * x,
    Y = (y: number) => 82 + 25 * y;
  const xy = [0, 1, 2].map((i) => [X(p["x" + i]), Y(p["y" + i])]);
  const [[x0, y0], [x1, y1], [x2, y2]] = xy,
    j = Y(p.jog);
  const clamp = (n: number, max: number) =>
    Math.max(0, Math.min(max, Math.round(n)));
  const drag = (e: React.PointerEvent<SVGGElement>, i: number) => {
    if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
    const transform = e.currentTarget.getScreenCTM();
    if (!transform) return;
    const point = new DOMPoint(e.clientX, e.clientY).matrixTransform(
      transform.inverse(),
    );
    const x = clamp((point.x - 55) / 25, 25),
      y = clamp((point.y - 82) / 25, 7);
    ctx.set(i === 3 ? { jog: y } : { ["x" + i]: x, ["y" + i]: y });
  };
  const bind = (i: number) => ({
    onPointerDown: (e: React.PointerEvent<SVGGElement>) => {
      e.stopPropagation();
      e.currentTarget.setPointerCapture(e.pointerId);
      ctx.select(i === 3 ? "jog" : "x" + i);
    },
    onPointerMove: (e: React.PointerEvent<SVGGElement>) => drag(e, i),
    onKeyDown: (e: React.KeyboardEvent<SVGGElement>) => {
      if (!e.key.startsWith("Arrow")) return;
      e.preventDefault();
      const horiz = e.key === "ArrowRight" || e.key === "ArrowLeft",
        change = ["ArrowRight", "ArrowDown"].includes(e.key) ? 1 : -1;
      const key = i === 3 ? "jog" : (horiz ? "x" : "y") + i;
      ctx.set({ [key]: clamp(p[key] + change, key.startsWith("x") ? 25 : 7) });
    },
  });
  const cells = ["FF₀", p.cell ? "门链" : "AOI21", "FF₁"],
    v = Number(!(p.a * p.b || p.c));
  const markX = (x1 + x2) / 2;
  return (
    <g>
      <T x={26} y={24} anchor="start" color={dim} size={13}>
        每格 {text(p.pitch, "m")}　·　拖动单元和金色走线
      </T>
      <T x={705} y={24} anchor="end" color={mint} size={15}>
        L = {text(r.length, "m")}
      </T>
      {Array.from({ length: 26 }, (_, i) => (
        <path d={"M" + X(i) + " 53V290"} stroke="#223444" key={i} />
      ))}
      {Array.from({ length: 8 }, (_, i) => (
        <path d={"M28 " + Y(i) + "H707"} stroke="#263949" key={i} />
      ))}
      <path
        d={"M" + x0 + " " + y0 + "H" + x1 + "V" + y1}
        fill="none"
        stroke={blue}
        strokeWidth={2.8}
      />
      <g
        className="logic-drag"
        data-drag="jog"
        role="slider"
        tabIndex={0}
        aria-label="走线轨道"
        aria-valuenow={p.jog}
        aria-valuemin={0}
        aria-valuemax={7}
        {...bind(3)}
      >
        <path
          d={"M" + x1 + " " + y1 + "V" + j + "H" + x2 + "V" + y2}
          fill="none"
          stroke={gold}
          strokeWidth={3}
        />
        <path
          d={"M" + x1 + " " + j + "H" + x2}
          stroke="transparent"
          strokeWidth={19}
        />
        <rect
          x={markX - 16}
          y={j - 6}
          width={32}
          height={12}
          rx={4}
          stroke={gold}
          fill="#392716"
        />
        <path
          d={"M" + (markX - 8) + " " + (j - 1) + "h16m-16 3h16"}
          stroke={gold}
          strokeWidth={1.1}
        />
        <T x={markX} y={j - 18} color={gold} size={13}>
          Y = {v}　{Math.round(r.length / p.pitch)} 格
        </T>
      </g>
      {xy.map(([x, y], i) => {
        const w = i === 1 && p.cell ? 99 : 66,
          c = r.collides ? red : i === 1 ? mint : blue;
        return (
          <g
            key={i}
            role="button"
            data-drag={"cell" + i}
            aria-label={"移动 " + cells[i]}
            tabIndex={0}
            className="logic-drag"
            {...bind(i)}
          >
            <path d={"M" + x + " " + y + "v-8"} stroke={c} />
            <rect
              x={x - w / 2}
              y={y - 35}
              width={w}
              height={28}
              fill="#0d1d2c"
              stroke={c}
              rx={4}
            />
            <T x={x} y={y - 21} color={c} size={13}>
              {cells[i]}
            </T>
            <Dot x={x} y={y} color={c} r={5} />
            <T x={x} y={y + 16} color={dim} size={11}>
              ({p["x" + i]}, {p["y" + i]})
            </T>
          </g>
        );
      })}
      {p.branches > 0 && (
        <>
          <Wire d={"M" + x2 + " " + y2 + "v32h-46"} color={mint} />
          <T x={x2 - 51} y={y2 + 32} color={mint} size={12} anchor="end">
            ×{p.branches} 分支
          </T>
        </>
      )}
      <T x={28} y={317} size={13} anchor="start" color={blue}>
        起始互连　{text(r.first, "s")}
      </T>
      <T x={365} y={317} size={13} color={mint}>
        {r.arcs.map((v) => v.type).join(" → ")}
      </T>
      <T x={705} y={317} size={13} anchor="end" color={gold}>
        末段　{text(r.wire, "s")}
      </T>
    </g>
  );
}
export const route: Lesson = {
  id: "route",
  title: "摆放与布线",
  group: "从功能到版图",
  initial: physicalDefaults,
  adjust: placementEdit,
  question: "拖动右侧触发器，再拖金色走线绕行。",
  solve(p): Model {
    const q = placed(p),
      t = q.signoff;
    const range = grid(0, 7, 8),
      scan = range.map((jog) => placed({ ...p, jog }));
    const time = timingCopy(p, q.tpd);
    const send: Action = {
      label: "定位寄存器路径",
      disabled: q.collides,
      send: {
        target: "timing",
        values: time,
        note: "复制当前走线、分支与门级弧形成的最大路径，最小角单独指定。",
      },
    };
    return {
      model: "抽象单元 · Manhattan",
      height: 342,
      metrics: [
        ["线阻", q.r, "Ω", "width"],
        ["线容", q.c, "F", "cd"],
        ["0.38 RC", q.ideal, "s", "jog"],
        ["Setup", t.setup, "s", "period", t.setup >= 0 ? "ok" : "bad"],
        ["Hold", t.hold, "s", "skew", t.hold >= 0 ? "ok" : "bad"],
        ["组合预算", q.tpd, "s"],
        ["末段长度", q.length, "m"],
        ["含端接末段", q.wire, "s"],
      ],
      actions: [
        action("长线基准", { ...physicalDefaults }),
        action("绕行", { jog: p.y1 <= 3 ? 7 : 0 }),
        action("拉近", { x2: Math.min(25, p.x1 + 7), y2: p.y1, jog: p.y1 }),
      ],
      controls: [
        choice("cell", "逻辑级", ["AOI21", "三级门链"]),
        slider("jog", "水平轨道", 0, 7, "格", 1),
        slider("width", "金属宽 w", 0.05e-6, 1e-6, "m", 0.01e-6),
        slider("rs", "方阻 R□", 0.02, 1, "Ω", 0.01),
        slider("cd", "单位线容 C′", 0.02e-9, 1e-9, "F/m", 0.01e-9),
        slider("branches", "远端分支数", 0, 12, "个", 1, {
          group: "端接",
          hint: "每条支路的输入电容为 3 fF。",
        }),
        slider("rx", "接收电容", 0, 100 * fF, "F", fF),
        slider("drv", "驱动电阻", 0, 5e3, "Ω", 10),
        slider("period", "周期 T", 100 * ps, 3e-9, "s", ps, { group: "时序" }),
        slider("skew", "偏斜 s", -100 * ps, 100 * ps, "s", ps),
        slider("tcd", "独立最小角", 0, 150 * ps, "s", ps, { advanced: true }),
        ...[0, 1, 2].flatMap((i) => [
          slider("x" + i, ["FF0", "组合级", "FF1"][i] + " X", 0, 25, "格", 1, {
            advanced: true,
            group: "引脚坐标",
          }),
          slider("y" + i, ["FF0", "组合级", "FF1"][i] + " Y", 0, 7, "格", 1, {
            advanced: true,
            group: "引脚坐标",
          }),
        ]),
      ],
      warning: q.collides
        ? "水平位置不满足单元间隔，请保持 FF₀、逻辑级、FF₁ 依次从左到右。"
        : !t.valid
          ? "最小路径大于最大路径。"
          : !t.feasible
            ? "存在时序违例，可点「定位寄存器路径」查看发生位置。"
            : undefined,
      extras: (ctx) => (
        <div className="logic-table">
          <table className="st-table">
            <thead>
              <tr>
                <th>时序弧</th>
                <th>Cᵢₙ</th>
                <th>预算</th>
              </tr>
            </thead>
            <tbody>
              {q.arcs.map((a) => (
                <tr key={a.type}>
                  <td>{a.type}</td>
                  <td>{text(a.pin, "F")}</td>
                  <td>{text(a.delay, "s")}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {!t.feasible && !q.collides && (
            <div className="st-inline">
              <button onClick={() => ctx.send(send.send!)}>查看违例 →</button>
            </div>
          )}
        </div>
      ),
      links: [
        send,
        {
          label: "分段 RC 验证",
          disabled: q.r === 0 || q.c === 0 || q.collides,
          send: {
            target: "sw-wire",
            values: { rw: q.r, cw: q.c, rd: p.drv, rx: q.far },
            note: "复制金色路径的实际线阻、线容、驱动和接收负载。",
          },
        },
      ],
      formula: "R = R□ L / w　　 C = C′ L　　 t₅₀ ≈ 0.38 R C",
      terms: { "R□": "rs", w: "width", "C′": "cd", L: "jog" },
      steps: [
        "每格 100 µm。取引脚间折线路径绝对水平与垂直位移之和，首段和金色末段分别求解。",
        "末段 R = " +
          text(q.r, "Ω") +
          "，C = " +
          text(q.c, "F") +
          "。理想低阻驱动与开路接收时，均匀分布 RC 线的过半时间约 0.38 RC。",
        "端接项另加 ln2 · [Rdrv (C + Cfar) + R Cfar]，Cfar 包含接收端与分支。首段使用所选第一个单元的引脚电容。",
        "时序预算累加两段线和表中明确给出的教学弧。建立采用 tpcq = 60 ps、tsetup = 45 ps。保持采用 tccq = 22 ps、thold = 35 ps，最小路径单列。",
        "抽象原点代表引脚，单元宽度只用于横向保留间距。门链内部用固定弧估算，没有真实布线提取或 Liberty 定时库。",
      ],
      insight:
        "相同截面下，同一路径加长会同时增加电阻、电容。绕线使理想分布延迟按长度平方上升。",
      diagram: (ctx) => <Routed ctx={ctx} r={q} />,
      probe: () => [
        ["首段", q.first, "s"],
        ["末段", q.wire, "s"],
        ["Setup", t.setup, "s", "period"],
        ["Hold", t.hold, "s", "skew"],
      ],
      plots: [
        {
          title: "绕线延迟",
          x: range,
          unit: "s",
          xUnit: "格",
          key: "jog",
          lines: [
            {
              ...trace(
                "金色末段",
                scan.map((r) => r.wire),
                gold,
                "jog",
              ),
              dots: true,
            },
            {
              ...trace(
                "组合最大",
                scan.map((v) => v.tpd),
                mint,
              ),
              dots: true,
            },
          ],
          caption: "横轴为水平轨道的行号 · 拖动图中的亮点或单元重新计算。",
        },
        {
          title: "时序裕量",
          x: range,
          xUnit: "格",
          unit: "s",
          key: "jog",
          lines: [
            {
              ...trace(
                "建立",
                scan.map((r) => r.signoff.setup),
                blue,
                "period",
              ),
              dots: true,
            },
            trace(
              "保持",
              scan.map((r) => r.signoff.hold),
              gold,
              "skew",
            ),
          ],
          markers: [{ y: 0, label: "边界", color: red }],
        },
      ],
    };
  },
};

import { lut, maskFields, lutMask, aoiTruth } from "../../digital/logic/method";
import { LutTree, configGraph } from "./Lut";
function DynamicAOI({ ctx, g }: { ctx: Ctx; g: Study }) {
  const { p } = ctx,
    c = ink(g.dynamic),
    a = g.active,
    i = !!(p.domino || p.keeper);
  return (
    <g>
      <Supply x={268} y={32} />
      <Mos p x={268} y={64} gate="ϕ" name="预充" on={!a} id="evaluate" />
      <Wire d="M268 96V116 M188 139V116H348V179 M188 203V217 M188 281V296H348V243 M268 296V304" />
      <Mos
        x={188}
        y={171}
        gate={"A " + p.a}
        on={!!p.a}
        id="a"
        onClick={() => ctx.set({ a: 1 - p.a })}
      />
      <Mos
        x={188}
        y={249}
        gate={"B " + p.b}
        on={!!p.b}
        id="b"
        onClick={() => ctx.set({ b: 1 - p.b })}
      />
      <Mos
        x={348}
        y={211}
        gate={"C " + p.c}
        on={!!p.c}
        id="c"
        onClick={() => ctx.set({ c: 1 - p.c })}
      />
      <Dot x={268} y={296} />
      <Mos x={268} y={336} gate="ϕ" name="Footer" on={a} id="evaluate" />
      <Gnd x={268} y={368} />
      <Dot x={268} y={116} id="Y" color={c} />
      <Wire d="M348 116H464" color={c} />
      <Dot x={348} y={116} color={c} />
      <T x={402} y={97} color={c} id="Y" size={17}>
        X = {g.dynamic}
      </T>
      {i && (
        <>
          <Inv x={496} y={116} color={mint} id="domino" />
          <Wire d="M528 116H603" color={ink(1 - g.dynamic)} />
          <T x={558} y={140} color={ink(1 - g.dynamic)}>
            ¬X {1 - g.dynamic}
          </T>
        </>
      )}
      {p.keeper === 1 && (
        <>
          <Supply x={472} y={31} />
          <Mos
            x={472}
            y={63}
            p
            gate=""
            name="K"
            flip
            on={!!g.dynamic}
            id="keeper"
          />
          <Wire d="M472 95V101H444V116 M514 63H558V116" color={violet} />
          <Dot x={444} y={116} />
          <Dot x={558} y={116} />
        </>
      )}
      {p.domino && p.restore ? (
        <>
          <Inv x={635} y={116} id="restore" color={c} />
          <T x={703} y={116} color={c}>
            Y {g.output}
          </T>
        </>
      ) : null}
      <T x={530} y={214} anchor="start" color={dim}>
        {a ? "ϕ = 1 · 求值" : "ϕ = 0 · 预充"}
      </T>
      <T x={530} y={253} anchor="start" color={ink(g.output)} size={21}>
        输出 {p.domino && !p.restore ? "¬X" : "X"} = {g.output}
      </T>
      <T x={530} y={292} anchor="start" color={dim}>
        {g.dynCount} T　·　{g.equal ? "等价" : "未满足等价条件"}
      </T>
    </g>
  );
}
export const logicTour: Lesson = {
  id: "logic-tour",
  title: "同一函数的四种实现",
  group: "综合实验",
  question: "切换动态级和 LUT，逐行核对输出极性。",
  initial: { ...basics, ...lutDefaults, domino: 1, restore: 0 },
  presets: [{ domino: 0 }, { domino: 1, restore: 1 }],
  solve(p): Model {
    const g = aoiPath(p),
      r = lut(p),
      data = Array.from({ length: 8 }, (_, i) => i);
    const nv = data.map((i) =>
      !g.active
        ? p.domino && !p.restore
          ? 0
          : 1
        : p.domino && !p.restore
          ? 1 - aoiTruth(i)
          : aoiTruth(i),
    );
    const transfer = {
      ...bits3(p),
      kind: 3,
      cl: p.cl,
      ...Object.fromEntries(
        g.group.n.devices.map((d, i) => ["w" + i, g.group.w[d.id]]),
      ),
    };
    return {
      model: "AOI21 · 0x" + r.code,
      views: ["晶体管", "门级", "动态级", "LUT", "棒图"],
      width: 764,
      height: 396,
      actions: [...abc(p), action("复原 LUT", maskFields(lutMask(3)))],
      metrics: [
        ["静态 Y", Number(g.path.y), "", "Y"],
        ["当前 RC₅₀", g.path.delay, "s", "cl"],
        ["动态输出", g.output, "", "domino", g.equal ? "ok" : "warn"],
        [
          "LUT 等价",
          8 - r.wrong.length + " / 8",
          "",
          undefined,
          r.wrong.length ? "bad" : "ok",
        ],
        ["静态器件", g.group.n.devices.length, "个"],
        ["动态器件", g.dynCount, "个", "keeper"],
        ["最慢 RC", g.table.worst, "s", "cl"],
      ],
      lead: ["evaluate","domino","restore"],
      extras: (ctx) => truthBox(g.group, g.table.rows, ctx),
      controls: [
        slider("cl", "静态 Cʟ", fF, 200 * fF, "F", fF),
        toggle("evaluate", "求值相 ϕ", { group: "动态级" }),
        toggle("domino", "Domino 反相输出"),
        ...(p.domino ? [toggle("restore", "再反相以恢复极性")] : []),
        toggle("keeper", "反馈保持管"),
        choice("cell", "门级表示", ["单元", "分解"]),
        ...widthControls(g.group),
      ],
      warning: !g.active
        ? "动态级处于预充相，不能读取求值结果。"
        : !g.equal
          ? "Domino 输出 AB + C，与目标极性相反。请再加一级反相。"
          : r.wrong.length
            ? "LUT 有 " + r.wrong.length + " 行不匹配，点「复原 LUT」重新检查。"
            : undefined,
      links: [
        toSynth(g.group),
        {
          label: "组合门尺寸",
          send: {
            target: "gate-net",
            values: transfer,
            note: "复制全部 6 个 W/L、输入和负载。",
          },
        },
        {
          label: "两级 Domino",
          send: {
            target: "domino",
            values: { ...bits3(p), keeper: p.keeper },
            note: "用两级动态门实现 AB+C。两级版本的晶体管数与这里的单级网络不同。",
          },
        },
        {
          label: "配置与布线",
          send: {
            target: "lut",
            values: { ...lutDefaults, ...bits3(p), low: p.low, high: p.high },
            note: "保留本次修改过的配置位，切换到 LUT3。",
          },
        },
        timeLink(g.table.worst),
      ],
      diagram: (ctx) =>
        ctx.view === "晶体管" ? (
          <Reality g={g.group} ctx={ctx} w={764} h={396} />
        ) : ctx.view === "门级" ? (
          <Gated g={g} x={70} y={0} k={1.2} />
        ) : ctx.view === "LUT" ? (
          <LutTree r={r} ctx={ctx} x={12} y={26} />
        ) : ctx.view === "棒图" ? (
          <StickDiagram ctx={ctx} p={p} x={13} y={27} />
        ) : (
          <DynamicAOI ctx={ctx} g={g} />
        ),
      plots: [
        {
          ...configGraph(p, r),
          title: "逐行核对",
          lines: [
            {
              ...trace(
                "静态",
                g.table.rows.map((r) => Number(r.y)),
                mint,
                "Y",
              ),
              step: true,
              dots: true,
            },
            {
              ...trace(g.active ? "动态" : "预充", nv, gold, "domino"),
              step: true,
              dash: true,
            },
            {
              ...trace("LUT", r.bits, violet),
              step: true,
              dots: true,
              dash: true,
            },
          ],
          caption:
            "横轴为 4A + 2B + C　·　点选一行后切换视图，保留当前输入与网名。",
        },
        {
          ...truthGraph(g.group, g.table),
          title: "静态延迟",
          yMin: 0,
          yMax: undefined,
          unit: "s",
          lines: [
            {
              ...trace(
                "RC₅₀",
                g.table.rows.map((v) => v.delay),
                blue,
                "cl",
              ),
              dots: true,
            },
          ],
          caption:
            "静态互补门 RC 预算，未将不同逻辑极性和不同评价相的结果混在一起。",
        },
      ],
      formula: "Y = ¬(A B + C)　　Xₑᵥₐₗ = Y　　Domino = ¬Xₑᵥₐₗ",
      terms: { Y: "Y", A: "a", B: "b", C: "c", Domino: "domino" },
      probe: () => [
        ["A", p.a, "", "a"],
        ["B", p.b, "", "b"],
        ["C", p.c, "", "c"],
        ["Y", Number(g.path.y), "", "Y"],
        ["SRAM[ i ]", r.y],
      ],
      steps: [
        "按同一函数由综合器生成物理网表。每行重新寻找完整 PUN 或 PDN，当前 " +
          g.table.correct +
          " / 8 行等价。",
        "读取实际 W/L 与 Cʟ 求静态 RC。门级保留功能，棒图保留扩散与金属，均没有工艺面积。",
        "动态单级包含 3 只求值管、预充管和 footer。反馈保持器附加 1 管并需要 2 管反相器，可与 Domino 共享。恢复原极性另加两管。",
        "预充结束后，求值期间输入只允许维持或单调上升。恢复极性的末端不能任意直接级联到下个 n 型动态级。",
        "LUT 按 4A+2B+C 选择真值，点 SRAM 可验证错误配置。没有跨度量的面积评分或动态功耗推断。",
      ],
      insight:
        "比较器件数之前先确认逻辑与相位。只有稳定求值并恢复极性后，动态输出才能与目标逐行对照。",
    };
  },
};
export const methodology: Lesson = {
  id: "flow",
  title: "工艺与设计流程",
  group: "可编程逻辑",
  initial: { ...basics, ...lutDefaults, step: 1 },
  question: "切换实现方式，沿流程查看每一步需要的输入。",
  solve(p): Model {
    const g = aoiPath(p),
      r = lut(p),
      row = styleRows[p.style];
    return {
      model: "教学设计流程",
      height: 320,
      actions: abc(p),
      controls: [
        choice("style", "设计方式", styleNames),
        choice(
          "step",
          "当前步骤",
          flow.map((t) => t[0]),
        ),
      ],
      metrics: [
        [p.style===3?"LUT 输出":"逻辑输出", p.style===3?r.y:Number(g.path.y), "", "Y"],
        ["映射", styleNames[p.style], "", "style"],
        ["当前步骤", flow[p.step][0], "", "step"],
        p.style===3?["等价输入",(8-r.wrong.length)+" / 8","","Y",r.wrong.length?"warn":"ok"]:["后端", "教学流程"],
      ],
      warning:p.style===3&&r.wrong.length?"配置与目标不同，地址 "+r.wrong.join("、")+"。点相应 SRAM 位可以修复。":undefined,
plots: [p.style===3?configGraph(p,r):truthGraph(g.group, g.table)],
      diagram: (ctx) => (
        <g>
          {flow.map((f, i) => (
            <g key={i}>
              {i > 0 && (
                <Wire
                  d={"M" + (21 + i * 102 - 15) + " 56H" + (21 + i * 102)}
                  color={i <= p.step ? blue : dim}
                />
              )}
              <Box
                x={21 + i * 102}
                y={33}
                w={87}
                h={46}
                label={f[0]}
                color={p.step === i ? mint : dim}
                id="step"
                onClick={() => ctx.set({ step: i })}
              />
            </g>
          ))}
          <T x={360} y={111} color={mint} size={15}>
            {flow[p.step][1]}　→　{flow[p.step][2]}
          </T>
          {p.style === 0 ? (
            <StickDiagram p={p} ctx={ctx} x={35} y={126} k={0.56} />
          ) : p.style === 1 ? (
            <Gated g={g} x={10} y={88} k={0.83} />
          ) : p.style === 2 ? (
            <g transform="translate(27 129)">
              <Reality ctx={ctx} g={g.group} w={400} h={180} show={false} />
              <T x={202} y={172} size={12} color={dim}>
                预制器件 · 按需连接
              </T>
            </g>
          ) : (
            <LutTree ctx={ctx} r={r} x={19} y={128} scale={0.55} />
          )}
          {row.map((s, i) => (
            <T
              key={s}
              x={449}
              y={161 + 34 * i}
              color={i ? dim : blue}
              size={14}
              anchor="start"
            >
              {s}
            </T>
          ))}
        </g>
      ),
      extras: () => (
        <div className="logic-table">
          <table className="st-table">
            <thead>
              <tr>
                <th>步骤</th>
                <th>输出</th>
              </tr>
            </thead>
            <tbody>
              {flow.map((v, i) => (
                <tr key={v[0]} aria-current={i === p.step}>
                  <td>{v[0]}</td>
                  <td>{v[2]}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ),
      links: [
        ...(p.style===3?[{label:"检查 LUT 配置",send:{target:"lut",values:{...bits3(p),k:3,low:p.low,high:p.high}}}]:[]),
{ label: "教学规则检查", send: { target: "stick", values: bits3(p) } },
        { label: "路径预算", send: { target: "route", values: bits3(p) } },
      ],
      formula: (p.style===3?"目标 Y = ¬(A B + C)　·　配置 0x"+r.code+"　":"Y = ¬(A B + C)　　") + styleNames[p.style] + "　·　" + row[2],
      steps: [
        "全定制直接决定器件和版图，前期工程成本高。标准单元复用已表征的门与触发器，依赖可靠的库与寄生模型。",
        "门阵列复用预制器件，保留互连定制。FPGA 使用已制造的 LUT、触发器和路由网络，通过配置位改变连接。",
        "DRC 检查几何限制，LVS 比较提取图与原图，STA 从时序弧和约束找最迟、最早路径。签核另需工艺角、可靠性和完整后端数据。",
      ],
      insight:
        "这里提供功能、固定规则和路径预算。面积分别按管、单元或 LUT 表达，不能跨工艺直接排序。",
    };
  },
};
