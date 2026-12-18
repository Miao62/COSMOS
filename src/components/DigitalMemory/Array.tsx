import {
  T,
  Dot,
  Wire,
  Group,
  Cap,
  Mos,
  Gnd,
  Supply,
  Box,
} from "../../studio/svg";
import {
  blue,
  mint,
  gold,
  red,
  dim,
  violet,
  fmt,
  choice,
  action,
  slider,
  toggle,
  trace,
  type Ctx,
  type Lesson,
  type Params,
} from "../../studio/types";
import {
  arrayDefaults,
  cell,
  decode,
  flash,
  flashDefaults,
  flashAction,
  flashEdit,
  flashCharge,
  flashPages,
  rom,
  romDefaults,
  maskROM,
} from "../../digital/memory/array";
import { share } from "../../digital/memory/dram";
import { linear, times } from "../../digital/memory/numeric";
import { send, volts, Switch, adv, binary } from "./symbols";
const rows = [0, 1, 2, 3];
function ArrayFigure({ ctx, m }: { ctx: Ctx; m: ReturnType<typeof decode> }) {
  const { p, set } = ctx,
    baseRow = Math.floor(p.row / 4) * 4,
    baseCol = Math.floor(p.col / 4) * 4;
  const sel = p.col % 4,
    wire = ctx.plot === "字线传播";
  const wl = wire ? m.wl.at(ctx.x, m.n) * p.vdd : p.vdd;
  const sharing = ctx.plot === "DRAM 分享";
  const bl = sharing
    ? share(cell(p, p.row, p.col) * p.vdd, p.vdd / 2, p.cl, m.cbl, p.ra, ctx.x)
        .bl
    : m.shared[p.col];
  return (
    <>
      <T x={98} y={22} color={dim}>
        行译码
      </T>
      <T x={370} y={22} color={dim}>
        地址 {m.addr.binary}
      </T>
      <T x={628} y={22} color={mint}>
        {m.n} × {m.n}
      </T>
      {rows.map((j) => {
        const x = 222 + j * 86,
          c = baseCol + j,
          active = c === p.col;
        return (
          <g key={c}>
            <T x={x} y={49} size={13} id="BL" color={active ? blue : dim}>
              BL{c}
            </T>
            <Wire
              d={"M" + x + " 62V217"}
              color={active ? blue : "#334a64"}
              id={active ? "BL" : undefined}
              onClick={() => set({ col: c })}
            />
            <Switch x={x} y={228} closed={active} id={"C" + c} color={blue} />
            <Wire d={"M" + x + " 239V248"} color={active ? blue : dim} />
            <Dot x={x} y={248} color={active ? blue : dim} />
          </g>
        );
      })}
      {rows.map((i) => {
        const r = i + baseRow,
          y = 80 + 39 * i,
          selected = p.row === r,
          ink = selected ? mint : dim;
        return (
          <g key={r}>
            <Group
              id={selected ? "WL" : "R" + r}
              onClick={() => set({ row: r })}
              title={"选择 WL" + r}
            >
              <g transform={"translate(90 " + y + ")"}>
                <path
                  d="M-12 -14H0A14 14 0 0 1 0 14H-12Z"
                  fill="#0d1b2b"
                  stroke={ink}
                  strokeWidth="1.8"
                />
                {[-7, 7].map((dy, k) => {
                  const inverted = !(i & (2 >> k));
                  return (
                    <g key={dy}>
                      <Wire
                        d={"M-41 " + dy + "H" + (inverted ? -18 : -12)}
                        color={ink}
                      />
                      {inverted && (
                        <circle
                          cx={-15}
                          cy={dy}
                          r={3}
                          fill="#0d1b2b"
                          stroke={ink}
                          strokeWidth={1.5}
                        />
                      )}
                      <T x={-46} y={dy} size={11} anchor="end" color={ink}>
                        {k ? "R₀" : "R₁"}
                      </T>
                    </g>
                  );
                })}
              </g>
              <T x={141} y={y - 10} size={12} color={ink}>
                WL{r}
              </T>
              <Wire d={"M104 " + y + "H515"} color={ink} />
            </Group>
            {rows.map((j) => {
              const c = baseCol + j,
                active = c === p.col && selected,
                x = 222 + 86 * j,
                b = cell(p, r, c);
              return (
                <Group
                  key={c}
                  title={"单元 " + r + "," + c}
                  onClick={() => set({ row: r, col: c })}
                >
                  <rect
                    x={x - 19}
                    y={y - 13}
                    width={38}
                    height={26}
                    rx={3}
                    fill={active ? "#1f4468" : "#0d1925"}
                    stroke={selected ? mint : c === p.col ? blue : "#394f65"}
                    strokeWidth={active ? 2 : 1}
                  />
                  <T
                    x={x}
                    y={y}
                    color={b === 1 ? gold : b === 0 ? blue : violet}
                    bold={active}
                  >
                    {b === 0 || b === 1 ? b : fmt(b * p.vdd, "", 2)}
                  </T>
                </Group>
              );
            })}
          </g>
        );
      })}
      <Wire d="M222 248H551" id="BL" color={blue} />
      <T x={353} y={275} color={dim}>
        列译码 C₁C₀ = {sel.toString(2).padStart(2, "0")} · 4 选 1
      </T>
      <Box
        x={551}
        y={229}
        w={147}
        h={38}
        label={"SA / 写入 · " + binary(m.sensed[p.col])}
        color={blue}
        id="SAE"
      />
      <T x={619} y={85} size={13} color={dim}>
        远端 WL
      </T>
      <T x={619} y={111} color={mint} bold id="WL">
        {volts(wl)}
      </T>
      <T x={619} y={155} size={13} color={dim}>
        {sharing ? "当前 BL" : "充分分享 BL"}
      </T>
      <T x={619} y={181} color={blue} bold id="BL">
        {volts(bl)}
      </T>
      {m.n > 4 && (
        <T x={110} y={264} size={12} color={dim}>
          高位选择 4×4 窗口
        </T>
      )}
    </>
  );
}
export const arrayLesson: Lesson = {
  id: "mem-array",
  title: "阵列与译码",
  group: "阵列与非易失",
  question: "点选一格，写入后再激活整行。",
  initial: { ...arrayDefaults, ra: 5000, lastValid: 0 },
  presets: [{}, { cwire: 280e-15 }],
  adjust(p, e) {
    const n = { ...p, ...e };
    if (e.size !== undefined) {
      n.row %= 4 * 2 ** e.size;
      n.col %= 4 * 2 ** e.size;
    }
    if (e.lastValid === undefined) n.lastValid = 0;
    return n;
  },
  solve(p) {
    const m = decode(p),
      x = times(linear(0, 1.5 * m.develop), [m.develop]),
      w = times(linear(0, m.delay * 6), [m.delay]);
    const write = (v: number) => decode(p, v).updated;
    const ct = (p.ra * p.cl * m.cbl) / (p.cl + m.cbl),
      u = linear(0, 8 * ct, 201);
    const dynamic = u.map((t) =>
      share(cell(p, p.row, p.col) * p.vdd, p.vdd / 2, p.cl, m.cbl, p.ra, t),
    );
    return {
      model: "行译码 · 位线恒流近似",
      diagram: (ctx) => <ArrayFigure ctx={ctx} m={m} />,
      actions: [
        action("写 0", write(1)),
        action("写 1", write(2)),
        action("激活整行", {
          ...write(3),
          lastValid: 1,
          lastBl: m.shared[p.col],
          lastSense: m.sensed[p.col] ?? -1,
        }),
        {
          ...action("双倍 CBL", { cwire: 2 * m.cbl - m.n * p.cpar }),
          disabled: 2 * m.cbl - m.n * p.cpar > 2e-12,
        },
      ],
      metrics: [
        ["地址 R / C", m.addr.binary],
        ["位线 CBL", m.cbl, "F", "BL"],
        ["ΔV 建立", m.develop, "s", "BL"],
        ["字线 t50", m.delay, "s", "WL"],
        ["整行读出", m.sensed.map(binary).join("")],
        ["单元电压", p.vdd * cell(p, p.row, p.col), "V", "X"],
      ],
      extras: p.lastValid
        ? () => (
            <p className="st-note">
              刚才的 BL 为 {volts(p.lastBl)}，判读{" "}
              {p.lastSense < 0 ? "X" : p.lastSense}。图中显示再读结果。
            </p>
          )
        : undefined,
      controls: [
        choice("size", "阵列规模", ["4×4", "8×8", "16×16"]),
        slider("row", "行地址", 0, m.n - 1, "", 1, { focus: "WL" }),
        slider("col", "列地址", 0, m.n - 1, "", 1, { focus: "BL" }),
        toggle("restore", "激活后整行恢复", { focus: "SAE" }),
        slider("iread", "位线读电流", 1e-6, 100e-6, "A", 1e-6, {
          group: "位线近似",
          focus: "BL",
        }),
        slider("threshold", "目标差值", 0.01, 0.3, "V", 0.005, { focus: "BL" }),
        slider("cwire", "位线布线电容", 10e-15, 2e-12, "F", 1e-15, {
          focus: "BL",
        }),
        slider("cpar", "每格位线寄生", 1e-15, 40e-15, "F", 1e-15, {
          ...adv,
          focus: "BL",
        }),
        slider("cl", "存储电容", 5e-15, 100e-15, "F", 1e-15, {
          ...adv,
          focus: "X",
        }),
        slider("ra", "访问电阻", 1e3, 30e3, "Ω", 100, { ...adv, focus: "BL" }),
        slider("rd", "驱动电阻", 100, 5000, "Ω", 100, { ...adv, focus: "WL" }),
        slider("rw", "每 4 列线阻", 100, 8000, "Ω", 100, {
          ...adv,
          focus: "WL",
        }),
        slider("cw", "每 4 列线容", 1e-15, 100e-15, "F", 1e-15, {
          ...adv,
          focus: "WL",
        }),
        slider("cgate", "每格栅负载", 1e-15, 15e-15, "F", 1e-15, {
          ...adv,
          focus: "WL",
        }),
      ],
      plots: [
        {
          title: "恒流建立",
          x,
          caption: "独立的位线斜坡预算，上方 BL 数值来自 DRAM 分享。",
          unit: "V",
          xUnit: "s",
          play: true,
          cursor: m.develop,
          lines: [
            trace(
              "|ΔBL|",
              x.map((t) => (p.iread * t) / m.cbl),
              blue,
              "BL",
            ),
          ],
          events: [m.develop],
          markers: [
            { y: p.threshold, label: "目标", key: "threshold" },
            { x: m.develop, label: "建立" },
          ],
        },
        {
          title: "DRAM 分享",
          x: u,
          xUnit: "s",
          unit: "V",
          play: true,
          cursor: 3 * ct,
          events: [ct, 3 * ct],
          lines: [
            trace(
              "BL",
              dynamic.map((q) => q.bl),
              blue,
              "BL",
            ),
            trace(
              "X",
              dynamic.map((q) => q.x),
              mint,
              "X",
            ),
          ],
          markers: [
            { x: ct, label: "τ" },
            { y: p.vdd / 2, label: "参考" },
          ],
        },
        {
          title: "字线传播",
          x: w,
          unit: "V",
          xUnit: "s",
          play: true,
          cursor: m.delay,
          lines: [
            trace(
              "近端",
              w.map((t) => m.wl.at(t, 0) * p.vdd),
              blue,
              "WL",
            ),
            trace(
              "远端",
              w.map((t) => m.wl.at(t, m.n) * p.vdd),
              mint,
              "WL",
            ),
          ],
          events: [m.delay],
          markers: [{ x: m.delay, label: "远端 50%" }],
        },
      ],
      formula: "CBL = Cwire + N行 Cpar     t建立 = CBL |ΔBL| / I读",
      terms: {
        CBL: "BL",
        Cwire: "BL",
        N行: "WL",
        Cpar: "BL",
        I读: "BL",
        ΔBL: "BL",
      },
      steps: [
        "高位选行，低位选列。2→4 译码器输入的圆点表示取反，大阵列先由地址高位选中当前 4×4 窗口。",
        "写操作仅选通目标单元。整行激活时每一列分别与 VDD/2 预充线分享电荷。关掉恢复后，单元格显示实际残留电压。整行恢复按差分符号理想判决，零差模保留未知。",
        "位线接入每格的寄生电容，不含隔离的储存电容。恒流近似只计算建立目标差值的 " +
          fmt(m.develop, "s") +
          "，不含译码、感放或回写。",
        "字线通过第 6 章分布 RC 模块按列划分 " +
          m.n +
          " 段。每段电容包含字线金属与访问栅，远端 50% 延迟 " +
          fmt(m.delay, "s") +
          "。",
      ],
      insight:
        "增加行数使更多单元共用读出通道，也会提高位线电容。增加列数则提高字线负载。",
      links: [
        send(
          "字线互连",
          "sw-wire",
          m.wire,
          "按当前阵列宽度复制驱动、总线阻与总线容。",
        ),
      ],
    };
  },
};
type ROM = ReturnType<typeof rom>;
function Nor({ ctx, m }: { ctx: Ctx; m: ROM }) {
  const { p, set } = ctx;
  return (
    <>
      {m.columns.map((col, j) => {
        const x = 154 + 134 * j;
        return (
          <g key={j}>
            <g transform={"translate(" + x + " 38) scale(.53)"}>
              <Mos p x={0} y={0} on={false} id="PRE" />
              <Supply x={0} y={-32} label="" />
            </g>
            <T
              x={x + 18}
              y={37}
              color={j === p.col ? blue : dim}
              anchor="start"
              id="BL"
              size={12}
            >
              BL{j} {volts(col.voltage(ctx.x))}
            </T>
            <Wire
              d={"M" + x + " 55V255"}
              id={j === p.col ? "BL" : "BL" + j}
              color={col.closed ? blue : dim}
              onClick={() => set({ col: j })}
            />
            <g transform={"translate(" + (x - 15) + " 268) scale(.45)"}>
              <Cap x={0} y={0} />
              <Gnd x={0} y={32} />
            </g>
            <Wire d={"M" + x + " 255H" + (x - 15)} />
            <T
              x={x + 18}
              y={266}
              anchor="start"
              color={col.ok ? mint : red}
              id="BL"
            >
              → {binary(col.bit)}
            </T>
          </g>
        );
      })}
      {rows.map((i) => {
        const y = 91 + i * 48;
        return (
          <g key={i}>
            <T
              x={62}
              y={y - 20}
              id="WL"
              color={i === p.row ? mint : dim}
              onClick={() => set({ row: i })}
            >
              WL{i}
            </T>
            <Wire
              d={"M92 " + (y - 20) + "H660"}
              color={i === p.row ? mint : "#405366"}
              id={i === p.row ? "WL" : "WL" + i}
              onClick={() => set({ row: i })}
            />
            {m.columns.map((col, j) => {
              const x = 154 + 134 * j,
                z = col.devices[i];
              return (
                <Group
                  key={j}
                  title={"读 ROM " + i + "," + j}
                  onClick={() => set({ row: i, col: j })}
                >
                  <rect
                    x={x + 4}
                    y={y - 18}
                    width={82}
                    height={39}
                    rx={3}
                    fill={
                      p.row === i && p.col === j ? "#20354c" : "transparent"
                    }
                  />
                  {z.transistor ? (
                    <>
                      <g
                        transform={
                          "translate(" + (x + 42) + " " + y + ") scale(.45)"
                        }
                      >
                        <Mos
                          x={0}
                          y={0}
                          on={z.on}
                          current={z.on ? col.voltage(ctx.x) / col.r : 0}
                        />
                        <Gnd x={0} y={32} />
                      </g>
                      <Wire
                        d={
                          "M" +
                          x +
                          " " +
                          (y - 14.4) +
                          "h42 M" +
                          (x + 23.1) +
                          " " +
                          y +
                          "v-20"
                        }
                        color={z.on ? mint : dim}
                      />
                      <Dot x={x} y={y - 14.4} r={2.5} />
                      <Dot x={x + 23.1} y={y - 20} r={2.5} />
                    </>
                  ) : (
                    <T x={x + 40} y={y} color={dim}>
                      ·
                    </T>
                  )}
                  <T
                    x={x + 74}
                    y={y}
                    color={z.transistor ? blue : gold}
                    size={12}
                  >
                    {maskROM[i][j]}
                  </T>
                </Group>
              );
            })}
          </g>
        );
      })}
      <T x={34} y={37} color={dim} anchor="start" id="PRE" size={12}>
        PRE̅ = 1
      </T>
    </>
  );
}
function NandRom({ ctx, m }: { ctx: Ctx; m: ROM }) {
  const { p, set } = ctx,
    z = m.selected,
    c = z.closed ? mint : dim;
  return (
    <>
      <T x={116} y={42} color={dim}>
        NAND · 列 {p.col}
      </T>
      {rows.map((i) => (
        <g key={i}>
          <T
            x={51}
            y={89 + i * 42}
            color={i === p.row ? mint : dim}
            onClick={() => set({ row: i })}
          >
            WL{i}
          </T>
          {rows.map((j) => (
            <Group
              key={j}
              onClick={() => set({ row: i, col: j })}
              title={"读 ROM " + i + "," + j}
            >
              <rect
                x={83 + 37 * j}
                y={74 + i * 42}
                width="28"
                height="30"
                fill={i === p.row && j === p.col ? "#274568" : "#0d1824"}
                stroke={i === p.row ? mint : j === p.col ? blue : dim}
                rx={3}
              />
              <T x={97 + j * 37} y={89 + i * 42}>
                {maskROM[i][j]}
              </T>
            </Group>
          ))}
        </g>
      ))}
      <T x={131} y={265} color={dim}>
        0 短接 · 1 门控
      </T>
      <g transform="translate(437 37) scale(.55)">
        <Supply x={0} y={-32} label="" />
        <Mos p x={0} y={0} on={false} gate="PRE̅" id="PRE" />
      </g>
      <Wire d="M437 54.6V68M437 61H548V93" color={blue} id="BL" />
      <Dot x={437} y={61} color={blue} />
      <Cap x={548} y={125} id="BL" label="CBL" />
      <Gnd x={548} y={157} />
      <T x={570} y={40} color={blue}>
        BL {volts(z.voltage(ctx.x))}
      </T>
      {z.devices.map((d, i) => {
        const y = 88 + i * 40;
        return (
          <Group key={i} onClick={() => set({ row: i })} title={"选择 WL" + i}>
            <T x={364} y={y} anchor="end" color={i === p.row ? gold : dim}>
              WL{i} {volts(d.gate)}
            </T>
            {d.transistor ? (
              <g transform={"translate(437 " + y + ") scale(.625)"}>
                <Mos
                  x={0}
                  y={0}
                  on={d.on}
                  current={z.closed ? z.voltage(ctx.x) / z.r : 0}
                />
              </g>
            ) : (
              <Wire d={"M437 " + (y - 20) + "v40"} color={c} />
            )}
            <T
              x={466}
              y={y}
              anchor="start"
              color={d.transistor ? blue : dim}
              size={12}
            >
              {d.transistor ? "管" : "短接"}
            </T>
          </Group>
        );
      })}
      <g transform="translate(437 248) scale(.625)">
        <Mos
          x={0}
          y={0}
          gate="读使能"
          on
          current={z.closed ? z.voltage(ctx.x) / z.r : 0}
        />
        <Gnd x={0} y={32} />
      </g>
      <T x={594} y={216} color={z.closed ? mint : gold}>
        {z.closed ? "串通路导通" : "串通路断开"}
      </T>
      <T x={594} y={247} color={z.ok ? blue : red}>
        读取 {binary(z.bit)}
      </T>
    </>
  );
}
export const romLesson: Lesson = {
  id: "mem-rom",
  title: "掩膜 ROM",
  group: "阵列与非易失",
  question: "切到 NAND，选中行为什么要拉低？",
  initial: { ...romDefaults },
  presets: [{}, { nand: 1 }],
  solve(p) {
    const m = rom(p),
      z = m.selected,
      x = linear(0, p.pulse, 241);
    return {
      model: "掩膜连接 · RC 读出",
      actions: rows.map((row) => action("行 " + row, { row }, p.row === row)),
      controls: [
        choice("nand", "连接", ["NOR", "NAND"]),
        choice("col", "位线", ["0", "1", "2", "3"], { focus: "BL" }),
        slider("pulse", "读取时间", 0.02e-9, 20e-9, "s", 1e-11, { log: true }),
        slider("cbl", "位线电容", 50e-15, 500e-15, "F", 5e-15, { focus: "BL" }),
        slider("ron", "单管电阻", 500, 20000, "Ω", 100),
        slider("threshold", "比较门限", 0.05, 1.15, "V", 0.01),
        ...(p.nand
          ? [slider("vpass", "非选 Vpass", 0, 1.8, "V", 0.05, { focus: "WL" })]
          : []),
      ],
      metrics: [
        ["掩膜行", maskROM[p.row]],
        [
          "门限判决",
          m.columns.map((c) => binary(c.bit)).join(""),
          "",
          "BL",
          m.columns.every((c) => c.ok) ? "ok" : "bad",
        ],
        ["选中列 BL", z.end, "V", "BL"],
        ["放电支路", z.closed ? "导通" : "断开", "", "WL"],
        ["导通时间常数", z.closed ? z.tau : null, "s", "BL"],
      ],
      diagram: (ctx) =>
        p.nand ? <NandRom ctx={ctx} m={m} /> : <Nor ctx={ctx} m={m} />,
      plots: [
        {
          title: "预充释放后",
          x,
          unit: "V",
          xUnit: "s",
          play: true,
          cursor: p.pulse,
          markers: [{ y: p.threshold, label: "读阈值", key: "threshold" }],
          lines: m.columns.map((c, j) =>
            trace(
              "BL" + j,
              x.map(c.voltage),
              [blue, mint, gold, violet][j],
              j === p.col ? "BL" : "BL" + j,
            ),
          ),
        },
      ],
      warning: m.columns.some((c) => !c.ok)
        ? "部分位线过慢或通路受阻。增大读脉宽并检查 Vpass。"
        : undefined,
      formula: "BL(t) = VDD exp[−t / (R串 CBL)]     无通路时保持 VDD",
      terms: { CBL: "BL", R串: "WL", "BL(t)": "BL" },
      steps: [
        "PRE̅ 先为 0，使 PMOS 预充各列，图中为预充已释放的读阶段。",
        "NOR 在存 0 的位置接一只 WL 控制的下拉管，存 1 处无管。只有被选 WL 为高。",
        "NAND 的 0 是永久短接，1 是门控 NMOS。选中 WL 拉低，其余 WL 施加 Vpass。只有全串导通才能放电，读使能管另计一份 Ron。",
        "比较器直接读取 BL(t) 和门限的关系。选中列在读窗口末端为 " +
          volts(z.end) +
          "。",
      ],
      insight:
        "NAND 串联减少并联接触点，读出所需时间还取决于串联通路与未选字线。",
    };
  },
};
export function GateSection({ p }: { p: Params }) {
  const z = flash(p),
    writing =
      p.power &&
      (p.command === 0 ||
        (p.command === 4 && flashPages[p.page][p.col] === "1")),
    erasing = p.power && (p.command === 1 || p.command === 5);
  const read = p.power && p.command === 2,
    active = read && p.read > z.vt;
  return (
    <>
      <T x={212} y={18} bold color={mint}>
        {!p.power
          ? "断电 · 电荷保留"
          : writing
            ? "编程 · 热电子注入"
            : erasing
              ? "擦除 · FN 隧穿"
              : read
                ? "读取 · 控制栅扫描"
                : "上电 · 浮栅保持"}
      </T>
      <Wire d="M212 39V51" id="CG" color={gold} />
      <rect
        x="105"
        y="51"
        width="214"
        height="27"
        rx={3}
        stroke={gold}
        fill="#443423"
      />
      <T x={212} y={64} color={gold} id="CG">
        控制栅 CG
      </T>
      <rect
        x="105"
        y="82"
        width="214"
        height="17"
        fill="#486077"
        opacity={0.45}
      />
      <T x={212} y={91} size={11} color={dim}>
        层间绝缘
      </T>
      <rect
        x="105"
        y="103"
        width="214"
        height="36"
        rx={3}
        stroke={mint}
        fill="#103531"
      />
      <T x={212} y={121} color={mint} id="QFG">
        浮栅 {fmt(p.qfg, "C", 3)}
      </T>
      {p.qfg < 0 &&
        [122, 141, 283, 302].map((x) => (
          <T key={x} x={x} y={121} size={13} color={blue}>
            −
          </T>
        ))}
      <rect
        x="105"
        y="143"
        width="214"
        height="16"
        fill="#607e96"
        opacity={0.55}
      />
      <T x={212} y={151} color="#bbcce2" size={11}>
        隧穿氧化层
      </T>
      <rect
        x="24"
        y="162"
        width="376"
        height="82"
        fill="#272642"
        stroke="#686495"
      />
      <rect
        x="45"
        y="162"
        width="85"
        height="38"
        fill="#1b4970"
        stroke={blue}
      />
      <rect
        x="294"
        y="162"
        width="85"
        height="38"
        fill="#1b4970"
        stroke={blue}
      />
      <T x={87} y={180} color={blue}>
        源 n⁺
      </T>
      <T x={337} y={180} color={blue}>
        漏 n⁺
      </T>
      <Wire d="M69 162V133M353 162V133" color={blue} id="BL" />
      <T x={69} y={120}>
        S
      </T>
      <T x={353} y={120}>
        D
      </T>
      <T x={212} y={222} color={violet}>
        p 型衬底
      </T>
      {active ? <Wire d="M130 168H294" color={mint} id="BL" /> : null}
      {writing ? (
        <>
          <Wire d="M144 177H271Q283 177 283 136" color={gold} />
          <path d="M278 140L283 130L288 140Z" fill={gold} />
          <T x={229} y={193} color={gold}>
            e⁻
          </T>
        </>
      ) : null}
      {erasing ? (
        <>
          <Wire d="M119 134V171" color={gold} />
          <path d="M114 168L119 178L124 168Z" fill={gold} />
          <T x={141} y={154} color={gold}>
            e⁻
          </T>
        </>
      ) : null}
      <T x={212} y={269} color={mint} id="QFG">
        VTH {volts(z.vt)} · ΔVTH {volts(z.shift)}
      </T>
    </>
  );
}
function FlashString({ p }: { p: Params }) {
  const m = flash(p),
    read = !!p.power && p.command === 2,
    closed = read && m.result === 0;
  return (
    <>
      <T x={566} y={20} color={blue}>
        {p.nand ? "NAND 串" : "NOR 并联"} · BL
      </T>
      {p.nand ? (
        <>
          <Wire
            d="M566 32V39M566 251V266"
            color={closed ? mint : dim}
            id="BL"
          />
          <g transform="translate(566 56) scale(.53)">
            <Mos x={0} y={0} on={read} id="BL" />
          </g>
          <T x={526} y={56} size={12} anchor="end">
            SGD
          </T>
          <g transform="translate(566 234) scale(.53)">
            <Mos x={0} y={0} on={read} id="BL" />
          </g>
          <T x={526} y={234} size={12} anchor="end">
            SGS
          </T>
          <Gnd x={566} y={266} />
        </>
      ) : (
        <>
          <Wire
            d="M566 32V45H674V238M546 64V238"
            id="BL"
            color={closed ? mint : dim}
          />
          <Gnd x={546} y={238} />
        </>
      )}
      {m.string.map((v, i) => {
        const y = p.nand ? 91 + 36 * i : 76 + i * 48,
          x = p.nand ? 566 : 617;
        return (
          <g key={i}>
            <g transform={"translate(" + x + " " + y + ") scale(.5625)"}>
              <Mos
                x={0}
                y={0}
                on={read && v.on}
                id={i === p.row ? "CG" : "pass"}
              />
            </g>
            {!p.nand && (
              <>
                <Wire
                  d={"M674 " + (y - 18) + "H617 M617 " + (y + 18) + "H546"}
                  color={read && v.on ? mint : dim}
                />
                <Dot x={674} y={y - 18} r={2.6} />
                <Dot x={546} y={y + 18} r={2.6} />
              </>
            )}
            <T
              x={p.nand ? 524 : 526}
              y={y}
              anchor="end"
              color={p.row === i ? gold : dim}
              size={12}
              id={i === p.row ? "CG" : "pass"}
            >
              WL{i} {read ? volts(v.gate) : "—"}
            </T>
            {p.nand ? (
              <T
                x={595}
                y={y}
                anchor="start"
                color={read && !v.on ? red : dim}
                size={12}
              >
                VT {volts(v.threshold)}
              </T>
            ) : null}
          </g>
        );
      })}
      <T
        x={p.nand ? 644 : 592}
        y={267}
        color={read && m.blocked ? red : mint}
        size={13}
      >
        {!read ? "未读取" : m.blocked ? "串阻断" : "读 " + binary(m.result)}
      </T>
    </>
  );
}
const flashEvents = [
  "译码",
  "升压泵就绪",
  "选择页 / 块",
  "转移电子",
  "撤压并校验",
];
function PageBlock({ ctx }: { ctx: Ctx }) {
  const { p, set } = ctx,
    phase = ctx.plot === "擦写事件" ? ctx.index : 4;
  const erase = p.command === 5,
    page = p.command === 4;
  return (
    <>
      <Box
        x={26}
        y={68}
        w={123}
        h={57}
        label="升压泵"
        sub={
          !p.power ? "断电" : phase === 0 || phase === 4 ? "关闭" : "偏置示意"
        }
        color={phase > 0 && phase < 4 && p.power ? gold : dim}
        id="pump"
      />
      <Box
        x={26}
        y={186}
        w={123}
        h={57}
        label="地址译码"
        sub={"WL " + p.row + " · BL " + p.col}
        id="CG"
        color={mint}
      />
      <Wire
        d="M149 96H181V153H236M149 212H181V199H236"
        color={p.power ? mint : dim}
      />
      <T x={375} y={23} bold color={mint}>
        4 × 4 教学块 · QFG / fC
      </T>
      {rows.map((c) => (
        <T
          key={c}
          x={273 + c * 70}
          y={51}
          size={12}
          color={c === p.col ? blue : dim}
        >
          BL{c}
        </T>
      ))}
      {rows.map((r) => (
        <g key={r}>
          <T x={212} y={84 + 46 * r} color={r === p.row ? mint : dim} size={12}>
            WL{r}
          </T>
          {rows.map((c) => {
            const x = 273 + 70 * c,
              y = 84 + 46 * r,
              selected = r === p.row && c === p.col;
            const zone = erase || (page && r === p.row);
            return (
              <Group
                key={c}
                onClick={() => set({ row: r, col: c })}
                title={"选择浮栅 " + r + "," + c}
              >
                <rect
                  x={x - 31}
                  y={y - 18}
                  width="62"
                  height="36"
                  fill={zone ? "#3c382d" : selected ? "#19354f" : "#0c1825"}
                  stroke={selected ? mint : zone ? gold : "#405166"}
                  strokeWidth={selected ? 2 : 1}
                  rx={4}
                />
                <T x={x} y={y} size={13} color={selected ? mint : blue}>
                  {fmt(flashCharge(p, r, c) * 1e15, "", 3)}
                </T>
              </Group>
            );
          })}
        </g>
      ))}
      <T x={617} y={74} color={gold}>
        页掩码
      </T>
      <T x={617} y={108} size={17}>
        {flashPages[p.page]}
      </T>
      <T x={617} y={161} color={mint}>
        {page ? "一页编程" : erase ? "整块擦除" : "单格演示"}
      </T>
      <T x={617} y={195} color={dim} size={12}>
        1 注入 · 0 抑制
      </T>
      <T x={361} y={275} color={dim}>
        {!p.power
          ? "断电后电荷仍保存"
          : "事件 " +
            phase +
            " · " +
            flashEvents[phase] +
            "，表中为最近一次操作完成后的净电荷"}
      </T>
    </>
  );
}
export const flashLesson: Lesson = {
  id: "mem-flash",
  title: "浮栅与多电平",
  group: "阵列与非易失",
  question: "断电后再读，浮栅电荷还在吗？",
  initial: { ...flashDefaults },
  presets: [
    { bitsMode: 1, bits: 2 },
    { bitsMode: 3, bits: 4 },
  ],
  solve(p) {
    const m = flash(p),
      range = 6 * p.sigma + Math.abs(p.drift) + Math.abs(p.reference),
      x = linear(0.4 - range, 1.6 + range, 601);
    const scan = times(linear(0, 2.4, 241), [p.read]),
      read = p.command === 2 && p.power;
    const series = m.means.map((mu, i) =>
      trace(
        "L" + i,
        x.map(
          (v) =>
            Math.exp(-0.5 * ((v - mu) / p.sigma) ** 2) /
            (Math.sqrt(2 * Math.PI) * p.sigma),
        ),
        [blue, mint, gold, violet][i % 4],
        "QFG",
      ),
    );
    const errors = linear(-0.3, 0.3, 121).map(
      (v) => flash({ ...p, reference: v }).ser,
    );
    return {
      model: "浮栅电容 · 正态积分",
      views: ["单元截面", "页与块"],
      extras: (ctx) => (
        <div className="st-inline">
          <button
            type="button"
            disabled={!p.power}
            onClick={() => ctx.set({ command: 4 })}
          >
            编一页
          </button>
          <button
            type="button"
            disabled={!p.power}
            onClick={() => ctx.set({ command: 5 })}
          >
            擦一块
          </button>
        </div>
      ),
      actions: ["编程", "擦除", "读取", p.power ? "断电" : "上电"].map(
        (name, i) => ({
          ...action(name, flashAction(p, i), p.command === i),
          disabled:
            i !== 3 && (!p.power || (i === 0 && p.qfg - p.stepQ < -3e-15)),
          ...(i === 2 ? { plot: "阈值扫描" } : {}),
        }),
      ),
      metrics: [
        ["阈值漂移", m.shift, "V", "QFG"],
        [
          "读结果",
          read ? (m.blocked ? "串阻断" : binary(m.result)) : "未读取",
          "",
          "BL",
          read && m.blocked ? "bad" : undefined,
        ],
        ["电平 / 门限", m.levels + " / " + m.thresholds.length, "", "CG"],
        ["符号错误率", m.ser.toExponential(3), "", "QFG"],
        ["浮栅 Q", p.qfg, "C", "QFG"],
        ["当前 VTH", m.vt, "V", "CG"],
        ["分布间距", m.spacing, "V", "QFG"],
      ],
      controls: [
        choice("nand", "阵列", ["NOR", "NAND"]),
        choice("row", "选中行", ["0", "1", "2", "3"], { focus: "CG" }),
        choice("col", "选中列", ["0", "1", "2", "3"], { focus: "BL" }),
        choice("page", "页掩码", flashPages, { ...adv, focus: "pump" }),
        slider("read", "读电压", 0, 2.4, "V", 0.01, {
          focus: "CG",
          disabled: !p.power,
        }),
        ...(p.nand
          ? [slider("vpass", "未选 Vpass", 0, 3, "V", 0.05, { focus: "pass" })]
          : []),
        choice("bitsMode", "存储", ["SLC", "MLC", "TLC", "QLC"], {
          group: "分布实验",
          focus: "QFG",
        }),
        slider("sigma", "分布宽度 σ", 0.01, 0.2, "V", 0.005, { focus: "QFG" }),
        slider("drift", "整体漂移", -0.3, 0.3, "V", 0.005, { focus: "QFG" }),
        slider("reference", "读参考偏移", -0.3, 0.3, "V", 0.005, {
          focus: "CG",
        }),
        slider("ccg", "耦合电容", 0.4e-15, 4e-15, "F", 0.05e-15, {
          ...adv,
          focus: "CG",
        }),
        slider("stepQ", "每次注入电荷量", 0.05e-15, 1e-15, "C", 0.05e-15, {
          ...adv,
          focus: "QFG",
        }),
      ],
      warning:
        read && m.blocked
          ? "有未选高阈值管无法导通，整串读失败。"
          : !p.power
            ? "外部电源已移除。浮栅净电荷保持。"
            : m.vt > 2.4
              ? "阈值超过扫描窗口。请擦除后减小注入量。"
              : undefined,
      diagram: (ctx) =>
        ctx.view === "页与块" ? (
          <PageBlock ctx={ctx} />
        ) : (
          <>
            <GateSection p={p} />
            <FlashString p={p} />
          </>
        ),
      plots: [
        {
          title: "阈值分布",
          x,
          unit: "V⁻¹",
          xUnit: "V",
          lines: series,
          legend: m.levels <= 4,
          markers: m.thresholds.map((v, i) => ({
            x: v,
            label: m.levels <= 8 ? "R" + (i + 1) : "",
            color: dim,
          })),
          caption: "横轴为阈值。各状态等概率，虚线为判决参考。",
        },
        {
          title: "阈值扫描",
          x: scan,
          unit: "",
          xUnit: "V",
          key: "read",
          lines: [
            {
              ...trace(
                "沟道",
                scan.map((v) => Number(!!p.power && v > m.vt)),
                blue,
                "CG",
              ),
              step: true,
            },
            {
              ...trace(
                "位线通路",
                scan.map((v) => Number(!!p.power && !m.blocked && v > m.vt)),
                mint,
                "BL",
              ),
              step: true,
              dash: true,
            },
          ],
          markers: [{ x: m.vt, label: "VTH" }],
          caption: "读出条件扫描，1 表示导通。编程与擦除仅作为电荷事件。",
        },
        {
          title: "判决错误",
          x: linear(-0.3, 0.3, 121),
          unit: "",
          xUnit: "V",
          key: "reference",
          lines: [trace("SER", errors, mint, "CG")],
          markers: [{ x: p.drift, label: "分布漂移" }],
        },
        {
          title: "擦写事件",
          x: [0, 1, 2, 3, 4],
          unit: "",
          play: true,
          events: [0, 1, 2, 3, 4],
          cursor: 3,
          lines: [
            { ...trace("升压", [0, 1, 1, 1, 0], gold, "pump"), step: true },
            { ...trace("选择", [0, 0, 1, 1, 0], mint, "CG"), step: true },
            { ...trace("电荷转移", [0, 0, 0, 1, 0], blue, "QFG"), step: true },
          ],
          caption:
            "示意事件序号。选择「页与块」观察路径，非真实偏置或擦写时间。",
        },
      ],
      probe: () => [
        ["FG", p.qfg, "C", "QFG"],
        ["VTH", m.vt, "V", "CG"],
        ["Vread", p.read, "V", "CG"],
        ["门限数", m.thresholds.length],
      ],
      formula: "ΔVTH = −ΔQFG / CCG     SER = Σ P(越过判界 | Lᵢ) / M",
      terms: { ΔQFG: "QFG", CCG: "CG", ΔVTH: "QFG", SER: "CG" },
      steps: [
        "热电子从漏端附近沟道注入浮栅，擦除示意电子从浮栅隧穿至源区。正常控制栅无直流通路。编程一次减少 " +
          fmt(p.stepQ, "C") +
          "，擦除回到零净电荷。事件不代表真实电压、速度或寿命。",
        "NOR 单元并联。NAND 读选中管时，上下选择管打开，非选字线必须高于各自阈值。把 Vpass 降低可观察整串阻断。",
        "固定 0.4–1.6 V 窗口，等概率布置 " +
          m.levels +
          " 个高斯中心。分别积分每个中心两侧越界概率，边缘状态只计一侧。四电平、σ = 50 mV 且无漂移时 SER = 1.5 Q(4)。",
        "SER 是理想符号错误率，未包含编码与 ECC。分布实验独立于左侧单管的电荷操作。",
        "页编程按掩码向当前行注入电子，0 为抑制。块擦除同时清空 16 格，模拟的是操作粒度。实际 NAND 多步校验、升压泵电压与控制器调度不在模型内。",
      ],
      insight:
        "窗口不变时，每格多存一位会缩小相邻中心间距。移动判决参考能抵消共同漂移，无法消除分布重叠。",
    };
  },
  adjust: flashEdit,
};
