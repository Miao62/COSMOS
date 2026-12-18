import {
  action,
  blue,
  dim,
  fmt,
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
  type Control,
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
  R,
  Inv,
} from "../../studio/svg";
import {
  stack,
  stackDefaults,
  logical,
  effortDefaults,
  fF,
  ps,
} from "../../digital/logic/stack";
import { timeLink, text } from "./gate";

function StackFigure({
  p,
  x,
  y,
  t,
  rc,
}: {
  p: Params;
  x: number;
  y: number;
  t: number;
  rc: boolean;
}) {
  const nor = !!p.nor,
    high = p.late,
    edge = nor ? "1 → 0" : "0 → 1";
  const a = (nor ? high : !high) ? "A " + edge : "A " + (nor ? "0" : "1");
  const b = (nor ? !high : high) ? "B " + edge : "B " + (nor ? "0" : "1");
  const va = nor ? p.vdd : 0;
  const at = (n: number) => (nor ? 342 - n : n);
  const i1 = Math.abs(y - x) / p.near,
    i2 = Math.abs(x - va) / p.far;
  const name = (v: boolean) => (v ? (nor ? b : a) : nor ? a : b);
  return (
    <g>
      <T x={33} y={32} size={13} color={dim} anchor="start">
        {nor ? "NOR2  ·  tPLH" : "NAND2  ·  tPHL"}
      </T>
      <T x={33} y={64} anchor="start" color={blue} bold>
        {a}
      </T>
      <T x={33} y={90} anchor="start" color={blue} bold>
        {b}
      </T>
      <T x={33} y={259} color={dim} anchor="start" size={12}>
        边沿后
      </T>
      <T x={33} y={282} color={mint} anchor="start" size={17}>
        {text(t, "s")}
      </T>
      {rc ? (
        <>
          <Wire d={"M318 " + at(142) + "H401"} color={mint} />
          <Dot x={318} y={at(142)} color={mint} />
        </>
      ) : (
        <>
          {nor ? <Gnd x={318} y={at(34)} /> : <Supply x={318} y={at(34)} />}
          <Wire
            d={
              "M239 " +
              at(60) +
              "V" +
              at(34) +
              "H397V" +
              at(60) +
              " M239 " +
              at(124) +
              "V" +
              at(142) +
              "H397V" +
              at(124)
            }
            color={dim}
          />
          <Dot x={318} y={at(34)} color={dim} />
          {[239, 397].map((v, i) => (
            <Mos
              key={i}
              x={v}
              y={at(92)}
              p={!nor}
              on={false}
              name={(nor ? "N" : "P") + (i ? "B" : "A")}
              gate={i ? "B" : "A"}
            />
          ))}
        </>
      )}
      <Wire d={"M318 " + at(142) + "H595"} color={mint} />
      <Dot x={318} y={at(142)} color={mint} id="cl" />
      <T x={597} y={at(142) - 16} color={mint} id="cl">
        Y　{text(y, "V")}
      </T>
      <Wire d={"M595 " + at(142) + "v15"} color={mint} />
      <Cap id="cl" x={595} y={at(142) + 47} label="Cʏ" color={mint} />
      <Gnd x={595} y={at(142) + 79} />
      {[true, false].map((near, i) => {
        const yy = at(181 + i * 84),
          id = near ? "near" : "far",
          r = p[id];
        return (
          <g key={i}>
            {rc ? (
              <R
                x={318}
                y={yy}
                label={text(r, "Ω")}
                id={id}
                color={near ? mint : gold}
              />
            ) : (
              <Mos
                x={318}
                y={yy}
                on
                p={nor}
                gate={name(near)}
                name={(nor ? "P" : "N") + name(near)[0]}
                color={near ? mint : gold}
                id={id}
                current={near ? i1 : i2}
              />
            )}
          </g>
        );
      })}
      {nor ? <Supply x={318} y={32} color={gold} /> : <Gnd x={318} y={310} />}
      <Wire
        d={nor ? "M318 119V129 M318 193V200" : "M318 142V149 M318 213V223"}
        color={mint}
        flow={rc ? i1 : 0}
      />
      <Wire
        d={nor ? "M318 32V45 M318 109V119" : "M318 223V233 M318 297V310"}
        color={gold}
        flow={rc ? i2 : 0}
      />
      <Wire d={"M318 " + at(223) + "H465V" + (at(223) + 8)} color={gold} />
      <Dot id="cx" x={318} y={at(223)} color={gold} />
      <T x={465} y={at(223) - 16} color={gold} id="cx">
        X　{text(x, "V")}
      </T>
      <Cap id="cx" x={465} y={at(223) + 40} label="Cₓ" color={gold} />
      <Gnd x={465} y={at(223) + 72} />
    </g>
  );
}
export const nand: Lesson = {
  id: "nand-stack",
  title: "栈内电荷",
  group: "静态逻辑",
  question: "换一个输入最后翻转，观察 X 如何改变过半时间。",
  initial: stackDefaults,
  solve(p) {
    const s = stack(p),
      other = stack({ ...p, late: p.late ? 0 : 1 });
    const t = [
        ...new Set([...grid(0, s.elmore * 3.6, 421), s.delay, s.elmore]),
      ].sort((a, b) => a - b),
      d = t.map(s.at);
    const vi = p.nor ? "tPLH" : "tPHL";
    const input = p.nor ? (p.late ? "A" : "B") : p.late ? "B" : "A";
    return {
      height: 342,
      views: ["晶体管", "导通 RC"],
      model: "双节点 · 解析解",
      actions: [
        action("A 最后", { late: p.nor ? 1 : 0 }, input === "A"),
        action("B 最后", { late: p.nor ? 0 : 1 }, input === "B"),
        action("两侧等强", { near: 1000, far: 1000 }),
      ],
      metrics: [
        [vi, s.delay, "s", "cl"],
        ["X 初值", s.at(0).x, "V", "cx"],
        ["Elmore τ", s.elmore, "s", "far"],
        ["忽略 Cₓ", s.tau0, "s", "cx"],
        ["反序边沿", other.delay, "s"],
        ["初始 dY/dt", s.slope, "V/s"],
        ["τ 快", 1 / s.hi, "s"],
        ["τ 慢", 1 / s.lo, "s"],
      ],
      controls: [
        choice("nor", "拓扑", ["NAND2", "NOR2"]),
        slider("cx", "内部 Cₓ", 0.1 * fF, 40 * fF, "F", undefined, {
          log: true,
        }),
        slider("cl", "输出 Cʏ", 0.1 * fF, 50e-12, "F", undefined, {
          log: true,
        }),
        toggle("weak", "弱电平初值", {
          hint: "用阈值损失修正 X 的预充，边沿后仍按开关电阻求解。",
        }),
        ...(p.weak ? [slider("vt", "阈值幅度", 0.1, 0.65, "V", 0.01)] : []),
        slider("near", "靠输出的电阻", 30, 200000, "Ω", undefined, {
          log: true,
          group: "驱动通路",
        }),
        slider("far", "靠电源轨的电阻", 30, 200000, "Ω", undefined, {
          log: true,
        }),
        slider("vdd", "电源 VDD", 0.8, 2, "V", 0.01, { advanced: true }),
      ],
      plots: [
        {
          title: "节点电压",
          x: t,
          xUnit: "s",
          unit: "V",
          cursor: s.delay,
          play: true,
          events: [s.delay, s.elmore],
          lines: [
            trace(
              "Y",
              d.map((v) => v.y),
              mint,
              "cl",
            ),
            trace(
              "X",
              d.map((v) => v.x),
              gold,
              "cx",
            ),
            {
              ...trace(
                "反序 Y",
                t.map((a) => other.at(a).y),
                blue,
              ),
              dash: true,
            },
          ],
          markers: [
            { x: s.delay, label: "50%", color: mint },
            { x: s.elmore, label: "τᴇ", color: gold },
          ],
          caption:
            "反序虚线仅改变预置输入。电阻模型不含实际沟道与有限输入边沿。",
        },
        {
          title: "通路电流",
          x: t,
          xUnit: "s",
          unit: "A",
          cursor: s.delay,
          play: true,
          lines: [
            trace(
              "近端",
              d.map((v) => Math.abs(v.y - v.x) / p.near),
              mint,
              "near",
            ),
            trace(
              "远端",
              d.map((v) => Math.abs(v.x - (p.nor ? p.vdd : 0)) / p.far),
              gold,
              "far",
            ),
          ],
        },
      ],
      diagram: (ctx) => (
        <StackFigure
          p={p}
          {...s.at(ctx.x)}
          t={ctx.x}
          rc={ctx.view === "导通 RC"}
        />
      ),
      probe: (ctx) => [
        ["Y", s.at(ctx.x).y, "V", "cl"],
        ["X", s.at(ctx.x).x, "V", "cx"],
        ["末跳输入", input],
        ["过半", ctx.x >= s.delay ? "已达" : "未达"],
      ],
      links: [
        timeLink(
          Math.max(s.delay, other.delay),
          "复制两种顺序中较慢的边沿作为最大预算。",
        ),
        {
          label: "尺寸与时序",
          send: {
            target: "path",
            values: { cx: p.cx, vdd: p.vdd, real: 1 },
            note: "把单位栈电容复制到 NAND 路径，打开双节点计算。",
          },
        },
      ],
      formula: "τᴇ = R₂ (Cₓ + Cʏ) + R₁ Cʏ　　t₅₀ = " + text(s.delay, "s"),
      terms: { "R₂": "far", "R₁": "near", Cₓ: "cx", Cʏ: "cl" },
      steps: [
        "R₁ 靠近输出，R₂ 靠近电源轨。" +
          (p.nor
            ? "NOR2 以 VDD − V 镜像成放电问题。"
            : "NAND2 取 A 在上、B 近地。"),
        "Cʏ dY/dt = (X − Y)/R₁，Cₓ dX/dt = (Y − X)/R₁ − X/R₂。以预置电压为初值，解两个实极点。",
        "从 Y(t) = VDD/2 求实际过半时刻。" +
          input +
          " 最后翻转时得到 " +
          text(s.delay, "s") +
          "，交换顺序为 " +
          text(other.delay, "s") +
          "。",
        "τᴇ 按全部节点同时预充求一阶矩，忽略内部电容会少算 " +
          text(s.elmore - s.tau0, "s") +
          "。它和某次过半时间含义不同。",
      ],
      insight:
        "X 初值与 Y 相等时，输出端起初没有压差，必须先改变 X 才能带动 Y。",
    };
  },
};

export function CellGate({
  x,
  y,
  kind,
  id,
}: {
  x: number;
  y: number;
  kind: string;
  id?: string;
}) {
  const inv = kind === "INV",
    nor = kind.startsWith("NOR"),pins = Number(kind.match(/\d+$/)?.[0]??2);
  return inv ? (
    <Inv x={x} y={y} label={kind} id={id} />
  ) : (
    <Group id={id}>
      <g
        transform={"translate(" + x + " " + y + ")"}
        stroke={blue}
        strokeWidth={1.8}
        fill="#102234"
      >
        <path
          d={
            nor
              ? "M-28 -23Q-12 0 -28 23Q7 23 23 0Q7 -23 -28 -23Z"
              : "M-24 -22H0A22 22 0 0 1 0 22H-24Z"
          }
        />
        <circle cx={27} cy={0} r="4" />
        <path d="M31 0H38"/>
{Array.from({length:pins},(_,i)=>{const y=-10+i*20/(pins-1); return <path key={i} d={"M-39 "+y+"H"+(nor?-20-8*(y/23)**2:-24)}/>})}
      </g>
      <T x={x} y={y - 35} color={blue} size={13}>
        {kind}
      </T>
    </Group>
  );
}
export const effort: Lesson = {
  id: "effort",
  title: "逻辑努力",
  group: "静态逻辑",
  question: "加入一条等比分支，观察最优尺寸如何改变。",
  initial: effortDefaults,
  presets: [{}, { branch: 2, load: 162 * fF }],
  adjust: (p, e) => ({
    ...p,
    ...e,
    ...("kind" in e && ![0, 1].includes(e.kind) && !("branch" in e)
      ? { branch: 1 }
      : {}),
  }),
  solve(p) {
    const r = logical(p),
      load = [
        ...new Set([
          ...grid(0, 1, 281).map((r) => 0.1 * fF * 500000 ** r),
          p.load,
        ]),
      ].sort((a, b) => a - b);
    const split = (kind: number, l: number) =>
      logical({ ...p, kind, load: l, branch: 1, parasitic: 0 }).total;
    const single = p.kind === 2,
      alt = p.kind >= 3;
    const extra: Control[] = r.stages.map((v, i) =>
      slider("p" + (i + 1), "级 " + (i + 1) + "　p", 0, 15, "", 0.1, {
        group: "寄生估计",
        hint: i === 0 ? "输入按扩散寄生或实测折算的归一化 p。" : undefined,
      }),
    );
    return {
      model: "连续优化 · 等级努力",
      actions: [
        action("三门", { ...effortDefaults }),
        action("等比分支", { ...effortDefaults, branch: 2, load: 162 * fF }),
        action("FO4", { ...effortDefaults, kind: 2, load: 8 * fF }),
      ],
      metrics: [
        ["路径延迟", r.total, "s", "tau"],
        ["每级努力 f", r.f, "", "load"],
        ["路径努力 F", r.F, "", "branch"],
        ["归一化延迟", r.d, "τ"],
        ["逻辑努力 G", r.G],
        ["分支 B", r.B],
        ["电气努力 H", r.H],
        ["寄生 P", r.P],
      ],
      controls: [
        choice("kind", "门链", [
          "INV · NAND · INV",
          "INV · NOR · INV",
          "单个 INV",
          "单个 NAND4",
          "分解 NAND4",
        ]),
        ...(!single && !alt ? [slider("n", "扇入 n", 2, 8, "", 1)] : []),
        slider("load", "末端负载 Cʟ", 0.1 * fF, 50e-12, "F", undefined, {
          log: true,
        }),
        slider("c1", "首级输入 C₁", 0.1 * fF, 2e-12, "F", undefined, {
          log: true,
        }),
        ...(!single && !alt
          ? [
              slider("branch", "中间级分支 b", 1, 6, "", 0.05, {
                hint: "支路电容随主路径输入等比例变化。",
              }),
            ]
          : []),
        slider("tau", "工艺延迟 τ", 1 * ps, 2e-9, "s", undefined, {
          log: true,
        }),
        toggle("parasitic", "自定寄生延时"),
        ...(p.parasitic ? extra : []),
      ],
      formula:
        "F = G B H = " +
        text(r.F) +
        "　　 f = F¹⁄ᴺ = " +
        text(r.f) +
        "　　 D = N f + P",
      terms: { G: "kind", B: "branch", H: "load", P: "parasitic" },
      steps: [
        "按单位反相器归一化。NANDₙ 的单输入 g = (n+2)/3，NORₙ 的 g = (2n+1)/3。各输入对称且匹配最坏驱动。",
        "计算 F = " +
          text(r.G) +
          " × " +
          text(r.B) +
          " × " +
          text(r.H) +
          "，末端到首级递推 Cᵢ = gᵢ bᵢ Cᵢ₊₁ / f。",
        "每级 d = g·h + p，当前总寄生为 " +
          text(r.P) +
          " τ。" +
          (p.parasitic
            ? "p 采用自定估计。"
            : "INV 取 1，NAND 与 NOR 取扇入数。"),
        "比较 NAND4 直接驱动与 NAND2、NOR2、INV 分解。默认相同输入、相同负载，无分支，分解的另一 NAND2 对称。",
      ],
      insight:
        "增大门宽能带动更大负载，也会加重前级。等努力给出连续的目标电容，实际单元需要取整后重新验证。",
      plots: [
        {
          title: "负载扫描",
          x: load,
          log: true,
          xUnit: "F",
          unit: "s",
          key: "load",
          lines: [
            trace(
              "总延迟",
              load.map((v) => logical({ ...p, load: v }).total),
              mint,
              "load",
            ),
          ],
          caption: "横轴为实际末级负载。拖动曲线可改设计。",
        },
        {
          title: "单门与分解",
          x: load,
          log: true,
          xUnit: "F",
          unit: "s",
          key: "load",
          lines: [
            trace(
              "NAND4",
              load.map((v) => split(3, v)),
              blue,
            ),
            trace(
              "三级分解",
              load.map((v) => split(4, v)),
              gold,
            ),
          ],
          caption:
            "同为 NAND4，保持首级输入与最终负载不变，按教材 p 重新优化。",
        },
      ],
      diagram: (ctx) => (
        <g>
          {r.stages.map((v, i) => {
            const x = r.stages.length === 1 ? 326 : 124 + i * 212,
              inv = v.name === "INV",
              k = inv ? 32 : 38,
              next = i < r.stages.length - 1 ? r.stages[i + 1] : null;
            return (
              <g key={i}>
                <T
                  x={x}
                  y={37}
                  size={17}
                  color={mint}
                  id={i === 0 ? "c1" : "load"}
                >
                  {text(v.cin, "F")}
                </T>
                <T x={x} y={61} size={13} color={dim}>
                  g {text(v.g)}　h {text(v.h)}
                </T>
                <CellGate x={x} y={132} kind={v.name} id="kind" />
                {!inv && <Wire d={"M" + (x - 39) + " 142h-10"} />}
                {i === 0 && (
                  <>
                    <Wire
                      d={
                        "M" + (x - 76) + " " + (inv ? 132 : 122) + "H" + (x - k)
                      }
                    />
                    <T x={x - 82} y={inv ? 132 : 122} anchor="end" color={blue}>
                      A
                    </T>
                  </>
                )}
                <Wire
                  d={
                    "M" +
                    (x + k) +
                    " 132H" +
                    (next ? x + 140 : 665) +
                    (next
                      ? "V" +
                        (next.name === "INV" ? 132 : 122) +
                        "H" +
                        (x + 212 - (next.name === "INV" ? 32 : 39))
                      : "")
                  }
                  color={mint}
                />
                <Dot x={x + 66} y={132} color={mint} />
                {v.b > 1 && (
                  <>
                    <Wire d={"M" + (x + 66) + " 132v30"} color={gold} />
                    <Cap id="branch" x={x + 66} y={194} color={gold} />
                    <Gnd x={x + 66} y={226} />
                    <T x={x + 86} y={194} anchor="start" size={12} color={gold}>
                      {text(v.total - v.on, "F")}
                    </T>
                  </>
                )}
                <T x={x} y={200} size={13} color={dim}>
                  d = {text(v.d)} τ
                </T>
                <T x={x} y={222} color={blue}>
                  {text(v.delay, "s")}
                </T>
                <T x={x} y={265} size={13}>
                  所见负载 {text(v.total, "F")}
                </T>
              </g>
            );
          })}
          <Cap x={665} y={164} id="load" color={mint} />
          <Gnd x={665} y={196} />
          <T x={665} y={114} id="load" color={mint}>
            {text(p.load, "F")}
          </T>
        </g>
      ),
      probe: () =>
        r.stages.map((v, i) => ["C" + (i + 1), v.cin, "F", i ? "load" : "c1"]),
      links: [
        timeLink(
          r.total,
          "复制离散单元取整前的最优路径预算，最小延迟请独立设置。",
        ),
        {
          label: "双节点 RC",
          send: {
            target: "nand-stack",
            values: { cl: p.load },
            note: "复制末端负载，观察内部电荷。",
          },
        },
      ],
    };
  },
};
