import {
  action,
  blue,
  dim,
  gold,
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
  type Graph,
} from "../../studio/types";
import { T, Wire, Dot, Group, Box } from "../../studio/svg";
import {
  aoiTruth,
  bitsFor,
  lutDefaults,
  lutMask,
  maskFields,
  editBit,
  lut,
  lutKeys,
  lutChange,
  programmable,
} from "../../digital/logic/method";
import { abc, ink } from "./gate";
type Tree = ReturnType<typeof lut>;
function Mux({
  x,
  y,
  v,
  active,
  onClick,
  id,
}: {
  x: number;
  y: number;
  v: number;
  active: boolean;
  id: string;
  onClick: () => void;
}) {
  const c = active ? gold : dim;
  return (
    <Group title={"切换 " + id.toUpperCase()} onClick={onClick} id={id}>
      <path
        d={"M" + (x - 15) + " " + (y - 19) + "l30 9v20l-30 9Z"}
        fill={active ? "#322516" : "#121e2a"}
        stroke={c}
        strokeWidth={1.7}
      />
      <path
        d={"M" + (x - 15) + " " + (y + (v ? 8 : -8)) + "L" + (x + 15) + " " + y}
        stroke={c}
        strokeWidth={1.5}
      />
      <T x={x - 8} y={y - 10} color={c} size={9}>
        0
      </T>
      <T x={x - 8} y={y + 10} color={c} size={9}>
        1
      </T>
    </Group>
  );
}
export function LutTree({
  ctx,
  r,
  scale = 1,
  x = 0,
  y = 0,
}: {
  ctx: Ctx;
  r: Tree;
  scale?: number;
  x?: number;
  y?: number;
}) {
  const { p } = ctx,
    start = (r.addr >> 3) * 8,
    step = 36,
    d = p.k === 3 ? 147 : 96;
  const change = (i: number) => () =>
    ctx.set({ [lutKeys[i]]: p[lutKeys[i]] ? 0 : 1 });
  const place = (level: number) => 79 + level * d;
  const Y = (level: number, j: number) =>
    52 + (j * (1 << level) + ((1 << level) - 1) / 2) * step;
  return (
    <g transform={"translate(" + x + " " + y + ") scale(" + scale + ")"}>
      <T x={69} y={17} color={dim} size={12}>
        配置 SRAM
      </T>
      {r.bits.slice(start, start + 8).map((value, j) => {
        const i = start + j;
        return (
          <Group
            key={i}
            title={"切换 Bit " + i}
            id={"bit" + i}
            onClick={() => ctx.set(editBit(p, i))}
          >
            <rect
              x={19}
              y={Y(0, j) - 13}
              width={95}
              height={26}
              rx={3}
              stroke={
                i === r.addr ? gold : r.wrong.includes(i) ? red : "#344354"
              }
              fill={i === r.addr ? "#332818" : "#101c2a"}
            />
            <T x={31} y={Y(0, j)} anchor="start" size={12} color={dim}>
              Bit {i}
            </T>
            <T x={99} y={Y(0, j)} size={15} bold color={ink(value)}>
              {value}
            </T>
          </Group>
        );
      })}
      {Array.from({ length: p.k }, (_, i) => {
        const n = lutKeys[i],
          v = p[n],
          xx = place(i + 1);
        return (
          <g key={n}>
            <T x={xx} y={17} color={blue} id={n} onClick={change(i)} bold>
              {n.toUpperCase()} = {v}
            </T>
            {Array.from({ length: i < 3 ? 4 >> i : 1 }, (_, j) => {
              const output = i < 3 ? Y(i + 1, j) : Y(3, 0),
                active = i < 3 ? (r.addr % 8) >> (i + 1) === j : true;
              const x0 = i === 0 ? 114 : place(i) + 15;
              return (
                <g key={j}>
                  {[0, 1].map((bit) => {
                    const prior = i < 3 ? Y(i, j * 2 + bit) : output,
                      selected = active && bit === v;
                    const tail = output + (bit ? 8 : -8);
                    if (i >= 3 && bit !== v) {
                      const sibling = (r.addr >> i) ^ 1;
                      return (
                        <g key={bit}>
                          <Wire
                            d={
                              "M" +
                              (xx - 49) +
                              " " +
                              (tail + (bit ? 40 : -40)) +
                              "V" +
                              tail +
                              "H" +
                              (xx - 15)
                            }
                            color={dim}
                            dash
                          />
                          <T
                            x={xx - 49}
                            y={tail + (bit ? 55 : -55)}
                            size={11.5}
                            color={dim}
                          >
                            子树 {r.levels[i][sibling]}
                          </T>
                        </g>
                      );
                    }
                    return (
                      <path
                        key={bit}
                        d={
                          "M" +
                          x0 +
                          " " +
                          prior +
                          "H" +
                          (xx - 35) +
                          "V" +
                          tail +
                          "H" +
                          (xx - 15)
                        }
                        stroke={selected ? gold : "#44566b"}
                        fill="none"
                        strokeWidth={selected ? 2.7 : 1.3}
                      />
                    );
                  })}
                  <Mux
                    x={xx}
                    y={output}
                    id={n}
                    v={v}
                    active={active}
                    onClick={change(i)}
                  />
                </g>
              );
            })}
          </g>
        );
      })}
      <Wire
        d={"M" + (place(p.k) + 15) + " " + Y(3, 0) + "H710"}
        color={gold}
        id="Y"
      />
      <Dot x={710} y={Y(3, 0)} color={ink(r.y)} />
      <T x={697} y={Y(3, 0) - 24} color={ink(r.y)} bold id="Y">
        Y {r.y}
      </T>
      <T x={414} y={304} color={dim} size={13}>
        {p.k > 3
          ? "展开第 " + start / 8 + " 组 8 位，折叠未选子树"
          : "点击任一配置位翻转　·　点击 MUX 切换选择线"}
      </T>
    </g>
  );
}
function Clb({ ctx, r }: { ctx: Ctx; r: Tree }) {
  const { p } = ctx,
    c = ink(r.y);
  return (
    <g>
      <Box
        x={28}
        y={100}
        w={134}
        h={96}
        color={c}
        label={"LUT" + p.k}
        sub={"地址 " + r.addr + "  ·  " + r.y}
        id="k"
      />
      <Wire d="M162 148H207V93H393V140H430 M207 148V206H258" color={c} />
      <Dot x={207} y={148} color={c} />
      <Box
        x={258}
        y={176}
        w={87}
        h={60}
        label="DFF"
        sub={"Q = " + p.q}
        id="q"
        onClick={() => ctx.set({ q: r.y })}
        color={p.ff ? mint : dim}
      />
      <Wire d="M345 206H393V156H430" color={p.ff ? mint : dim} />
      <T
        x={302}
        y={260}
        size={13}
        id="q"
        onClick={() => ctx.set({ q: r.y })}
        color={blue}
      >
        ↑ 锁存 D
      </T>
      <Mux
        id="ff"
        x={445}
        y={148}
        v={p.ff}
        active={true}
        onClick={() => ctx.set({ ff: 1 - p.ff })}
      />
      <T x={445} y={112} size={13} color={gold}>
        {p.ff ? "寄存" : "直出"}
      </T>
      <Wire d="M460 148H524" color={ink(r.out)} />
      {Array.from({ length: 3 }, (_, i) => (
        <g key={i}>
          <Wire d={"M" + (550 + 58 * i) + " 58V260"} color="#2b4257" />
          <Wire d={"M516 " + (90 + 58 * i) + "H711"} color="#2b4257" />
        </g>
      ))}
      <Group id="route" onClick={() => ctx.set({ route: 1 - p.route })}>
        <path
          d={"M524 148L550 " + (p.route ? 148 : 130)}
          stroke={p.route ? mint : dim}
          strokeWidth={2}
        />
        <Dot x={524} y={148} />
        <Dot x={550} y={148} />
        <T x={538} y={111} size={13}>
          S₁
        </T>
      </Group>
      <Wire d="M550 148H608V206" color={p.route ? mint : dim} />
      <Dot x={608} y={148} />
      <Group id="tap" onClick={() => ctx.set({ tap: 1 - p.tap })}>
        <path
          d={"M608 206L635 " + (p.tap ? 206 : 188)}
          stroke={p.tap ? mint : dim}
          strokeWidth={2}
        />
        <Dot x={608} y={206} />
        <Dot x={635} y={206} />
        <T x={621} y={227}>
          S₂
        </T>
      </Group>
      <Wire d="M635 206H704" color={ink(r.pin)} />
      <T x={681} y={187} color={ink(r.pin)} bold>
        IO {r.pin}
      </T>
      <T x={378} y={302} color={dim} size={13}>
        两处 pass 开关控制物理连接，选择器控制组合或寄存输出
      </T>
    </g>
  );
}
export function configGraph(p: Params, r: Tree): Graph {
  return {
    title: "配置与真值",
    unit: "",
    cursor: r.addr,
    x: r.bits.map((_, i) => i),
    pick: (_, __, i) => bitsFor(i, p.k),
    lines: [
      { ...trace("LUT", r.bits, mint, "Y"), step: true, dots: true },
      {
        ...trace(
          "原函数",
          r.bits.map((_, i) => aoiTruth(i)),
          dim,
        ),
        dash: true,
        step: true,
      },
    ],
    yMin: -0.16,
    yMax: 1.2,
    caption:
      "横轴是配置地址 · 点图切换输入，点 SRAM 修改输出。高位输入默认不参与原函数。",
  };
}

export const lutLesson: Lesson = {
  id: "lut",
  title: "SRAM 与 LUT",
  group: "可编程逻辑",
  question: "点某个配置位，检查哪一行输出改变。",
  initial: lutDefaults,
  adjust: lutChange,
  solve(p): Model {
    const r = lut(p),
      wrong = r.wrong;
    return {
      height: 326,
      width: 744,
      model: "LUT" + p.k + " · 0x" + r.code,
      views: ["选择树", "CLB 与路由"],
      actions: [...abc(p), action("恢复函数", maskFields(lutMask(p.k)))],
      metrics: [
        ["地址 i", r.addr],
        ["Y · LUT", r.y, "", "Y"],
        [
          "等价行数",
          r.bits.length - wrong.length + " / " + r.bits.length,
          "",
          undefined,
          wrong.length ? "bad" : "ok",
        ],
        ["路由输出", String(r.pin), "", "route"],
        ["2:1 MUX", r.count, "个"],
        ["配置位", r.bits.length, "bit"],
        ["函数个数", "2^" + r.bits.length],
      ],
      controls: [
        ...lutKeys
          .slice(3, p.k)
          .map((k) => choice(k, k.toUpperCase(), ["0", "1"])),
        toggle("ff", "通过触发器输出", { group: "CLB 与路由" }),
        toggle("route", "路由开关 S₁"),
        toggle("tap", "接收开关 S₂"),
      ],
      extras: (ctx) => (
        <>
          <div className="st-inline">
            {[3, 4, 6].map((k) => (
              <button
                key={k}
                aria-pressed={p.k === k}
                onClick={() => ctx.set({ k })}
              >
                LUT{k}
              </button>
            ))}
            <button onClick={() => ctx.set({ q: r.y })}>时钟 ↑</button>
          </div>
          <h4>配置字　0x{r.code}</h4>
          <div className="logic-grid">
            {r.bits.map((b, i) => (
              <button
                type="button"
                key={i}
                aria-label={"配置位 " + i}
                aria-pressed={!!b}
                aria-current={r.addr === i ? "true" : undefined}
                onClick={() =>
                  ctx.set({ ...editBit(p, i), ...bitsFor(i, p.k) })
                }
              >
                <small>{i}</small>
                {b}
              </button>
            ))}
          </div>
        </>
      ),
      report: (ctx) => (
          <div className="logic-truth">
            <table className="st-table">
              <thead>
                <tr>
                  <th>地址</th>
                  <th>
                    {lutKeys.slice(0, p.k).reverse().join("").toUpperCase()}
                  </th>
                  <th>目标</th>
                  <th>实际</th>
                </tr>
              </thead>
              <tbody>
                {r.bits.map((v, i) => (
                  <tr
                    key={i}
                    aria-current={r.addr === i ? "true" : undefined}
                    onClick={() => ctx.set(bitsFor(i, p.k))}
                  >
                    <td>
                      <button>{i}</button>
                    </td>
                    <td>{i.toString(2).padStart(p.k, "0")}</td>
                    <td>{aoiTruth(i)}</td>
                    <td style={{ color: v === aoiTruth(i) ? mint : red }}>
                      {v}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
      ),
      warning: wrong.length
        ? "与 AOI21 不等价，首个差异在地址 " + wrong[0] + "。"
        : r.pin === "Z"
          ? "路由开关断开，接收引脚高阻。"
          : undefined,
      plots: [configGraph(p, r)],
      diagram: (ctx) =>
        ctx.view === "选择树" ? (
          <LutTree ctx={ctx} r={r} />
        ) : (
          <Clb ctx={ctx} r={r} />
        ),
      probe: () => [
        ["配置", "0x" + r.code],
        ["Y", r.y, "", "Y"],
        ["Q", p.q, "", "q"],
        ["IO", String(r.pin), "", "tap"],
      ],
      links: [
        {
          label: "原函数与门级",
          send: {
            target: "method-map",
            values: { a: p.a, b: p.b, c: p.c },
            note: "传递 A、B、C 位，回到原始 AOI21 的表示，保留 LUT 修改。",
          },
        },
      ],
      formula:
        "i = " +
        (p.k === 6 ? "32F + 16E + " : "") +
        (p.k > 3 ? "8D + " : "") +
        "4A + 2B + C　　 Y = SRAM[i]",
      terms: { A: "a", B: "b", C: "c", D: "d", E: "e", F: "f", Y: "Y" },
      steps: [
        "LUT3 用 8 个 SRAM bit 和 7 个 2:1 MUX。选择位依次为 C、B、A。i = 0 到 7 的目标位依次是 10101000，按高位在左则是 00010101。",
        "当前用 " +
          r.bits.length +
          " 位配置，完整树有 " +
          r.count +
          " 个选择器，可表示 " +
          r.functions.toString() +
          " 种函数。较大 LUT 的右侧列出全部配置位，图中逐层展开选中的八位块。",
        "修改项直接写入实际配置字，再由每级选择树求 Y。每次对全部输入重新做等价检查。",
        "寄存模式只在时钟上升沿复制 D 到 Q。S₁ 与 S₂ 均接通时才把结果送达引脚。",
      ],
      insight:
        "LUT 的选择树负责函数，路由开关负责连接。改走线不会改 SRAM 中的真值。",
    };
  },
};
const connections = { prom: 21, or: 3, and0: 0, and1: 0 };
export const array: Lesson = {
  id: "pla",
  title: "可编程阵列",
  group: "可编程逻辑",
  initial: { ...connections, a: 0, b: 1, c: 0, array: 0 },
  question: "点阵列交点，观察哪些连接可以改变。",
  solve(p): Model {
    const r = programmable(p),
      prom = p.array === 2,
      pal = p.array === 1,
      rails = ["A", "¬A", "B", "¬B", "C", "¬C"];
    const index = 4 * p.a + 2 * p.b + p.c,
      nums = Array.from({ length: 8 }, (_, i) => i),
      y = nums.map((i) => programmable({ ...p, ...bitsFor(i) }).y);
    const count = y.filter((v, i) => v === aoiTruth(i)).length;
    const Y = (i: number) => (prom ? 65 + i * 29 : 114 + i * 108),
      X = (i: number) => 100 + i * 48;
    return {
      model: "乘积项与最小项",
      actions: [...abc(p), action("重接原函数", connections)],
      metrics: [
        ["输出 Y", r.y, "", "Y"],
        ["匹配行", count + " / 8", "", undefined, count === 8 ? "ok" : "warn"],
        ["AND 连接", r.terms.reduce((a, t) => a + t.links.length, 0), "个"],
        ["OR 连接", r.terms.filter((t) => t.or).length, "个"],
      ],
      controls: [choice("array", "结构", ["PLA", "PAL", "PROM"])],
      extras: () => (
        <div className="logic-table">
          <table className="st-table">
            <thead>
              <tr>
                <th>项</th>
                <th>导通</th>
                <th>送到 OR</th>
              </tr>
            </thead>
            <tbody>
              {r.terms.map((t, i) => (
                <tr key={i} aria-current={t.pass}>
                  <td>{t.term}</td>
                  <td>{+t.match}</td>
                  <td>{+t.or}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ),
      diagram: (ctx) => (
        <g>
          {rails.map((label, i) => (
            <g key={i}>
              <T x={X(i)} y={32} color={blue}>
                {label}
              </T>
              <Wire d={"M" + X(i) + " 46V282"} color="#354a5f" />
            </g>
          ))}
          <Wire d="M567 42V276 M567 159H663" color={ink(r.y)} />
          <Dot x={567} y={159} color={ink(r.y)} />
          <T x={682} y={159} color={ink(r.y)} id="Y">
            Y {r.y}
          </T>
          <T x={567} y={27} color={gold}>
            {pal ? "固定 OR" : "可编程 OR"}
          </T>
          {r.terms.map((t, i) => (
            <g key={i}>
              <T x={52} y={Y(i)} color={dim} size={12}>
                P{i}
              </T>
              <Wire
                d={"M73 " + Y(i) + "H362"}
                color={t.match ? blue : "#384c60"}
              />
              <path
                d={"M362 " + (Y(i) - 10) + "h13a10 10 0 1 1 0 20h-13Z"}
                fill="#17293b"
                stroke={t.match ? mint : dim}
              />
              <Wire d={"M385 " + Y(i) + "H567"} color={t.pass ? mint : dim} />
              <T x={472} y={Y(i) - 10} size={11} color={t.match ? mint : dim}>
                {t.term}
              </T>
              {rails.map((name, j) => (
                <Group
                  key={j}
                  title={prom ? "固定译码" : name + " × P" + i}
                  onClick={
                    prom
                      ? undefined
                      : () => ctx.set({ ["and" + i]: p["and" + i] ^ (1 << j) })
                  }
                >
                  <circle
                    cx={X(j)}
                    cy={Y(i)}
                    r={6}
                    stroke={prom ? dim : blue}
                    fill={t.links.includes(j) ? (prom ? dim : blue) : "#101925"}
                  />
                </Group>
              ))}
              <Group
                title={pal ? "固定 OR" : "OR × P" + i}
                onClick={
                  pal
                    ? undefined
                    : () =>
                        ctx.set(
                          prom
                            ? { prom: p.prom ^ (1 << i) }
                            : { or: p.or ^ (1 << i) },
                        )
                }
              >
                <circle
                  cx={567}
                  cy={Y(i)}
                  r={6}
                  fill={t.or ? gold : "#101925"}
                  stroke={pal ? dim : gold}
                />
              </Group>
            </g>
          ))}
          <T x={217} y={295} color={blue} size={12}>
            {prom ? "固定译码" : "可编程 AND"}
          </T>
        </g>
      ),
      plots: [
        {
          title: "逐行等价",
          x: nums,
          unit: "",
          cursor: index,
          lines: [
            { ...trace("实际", y, mint, "Y"), step: true, dots: true },
            {
              ...trace("目标", nums.map(aoiTruth), dim),
              dash: true,
              step: true,
            },
          ],
          pick: (_, __, i) => bitsFor(i),
          yMin: -0.12,
          yMax: 1.2,
        },
      ],
      formula:
        "Y = " +
        (r.terms
          .filter((t) => t.or)
          .map((t) => t.term)
          .join(" + ") || "0"),
      terms: { Y: "Y" },
      steps: [
        "原函数的高电平地址为 0、2、4。把仅一位不同的最小项合并，可得到 ¬A¬C 与 ¬B¬C。",
        "PLA 两层都能改连接。PAL 可改输入的与阵列，输出固定接入。PROM 使用固定的一位有效译码，再选择哪些最小项接入输出。",
        "实心为连接，空心为断开。每次编辑都重新生成 8 行输出并检查。完全没有输入的乘积项按逻辑 1 处理。",
      ],
      insight:
        "配置改变的是连接集合，两个输入互补轨同时接到同一乘积项会令该项恒为 0。",
    };
  },
};
