import { T, Dot, Wire, Group, Cap, Gnd, Supply, R } from "../../studio/svg";
import {
  blue,
  mint,
  gold,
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
  type Control,
} from "../../studio/types";
import { clockTree, clockDefaults, trimClock } from "../../digital/memory/io";
import { linear } from "../../digital/memory/numeric";
import { adv, send, volts } from "./symbols";

function Buffer({
  x,
  y,
  id,
  color,
}: {
  x: number;
  y: number;
  id: string;
  color: string;
}) {
  return (
    <Group id={id}>
      <g transform={"translate(" + x + " " + y + ")"}>
        <path
          d="M-28 0H-16M-16 -16V16L15 0ZM15 0H28"
          fill="#101c2d"
          stroke={color}
          strokeWidth={2}
          strokeLinejoin="round"
        />
      </g>
    </Group>
  );
}
function Tree({ ctx, m }: { ctx: Ctx; m: ReturnType<typeof clockTree> }) {
  const { p, x: t } = ctx;
  return (
    <>
      <T x={77} y={104} color={mint}>
        根时钟
      </T>
      <Wire d="M25 161H34V139H51V161H68V139H81V150" color={mint} id="freq" />
      <Wire d="M81 150H115M115 68V218" color={mint} id="common" />
      <Dot x={115} y={150} color={mint} />
      <T x={74} y={190} color={dim} size={12}>
        {fmt(p.freq, "Hz")}
      </T>
      {[m.a, m.b].map((z, i) => {
        const y = i ? 218 : 68,
          name = i ? "B" : "A",
          key = name.toLowerCase(),
          c = i ? gold : blue,
          v = z.level(t);
        const sender = p.swap ? i === 1 : i === 0;
        return (
          <g key={i}>
            <Wire d={"M115 " + y + "H147"} color={mint} />
            <Buffer x={175} y={y} id={"d" + key} color={c} />
            <T x={175} y={y - 30} id={"d" + key} color={c}>
              BUF {name}
            </T>
            <T x={175} y={y + 34} color={dim} size={12}>
              {fmt(z.td, "s")}
            </T>
            {z.extra ? (
              <>
                <g transform={"translate(219 " + y + ") scale(.5)"}>
                  <R x={0} y={0} horizontal id={"r" + key} color={c} />
                </g>
                <Wire d={"M235 " + y + "H251"} color={c} />
                <Buffer x={279} y={y} color={mint} id="extra" />
                <Wire d={"M307 " + y + "H321"} color={c} />
                <Dot x={239} y={y} color={mint} />
                <g transform={"translate(239 " + (y + 19.2) + ") scale(.6)"}>
                  <Cap x={0} y={0} color={mint} id="cin" />
                  <Gnd x={0} y={32} />
                </g>
                <T x={274} y={y - 30} size={12} color={mint} id="extra">
                  补偿
                </T>
              </>
            ) : (
              <Wire d={"M203 " + y + "H321"} color={c} id="extra" />
            )}
            <R
              x={353}
              y={y}
              horizontal
              id={z.extra ? "rcell" : "r" + key}
              color={c}
            />
            <T x={353} y={y - 23} color={c} size={12}>
              {fmt(z.extra ? p.rcell : z.r, "Ω")}
            </T>
            <Wire d={"M385 " + y + "H411"} color={c} />
            {z.rw ? (
              <R x={443} y={y} horizontal color={c} id={"rw" + key} />
            ) : (
              <Wire d={"M411 " + y + "H475"} color={c} id={"rw" + key} />
            )}
            <T x={443} y={y - 23} color={dim} size={12}>
              Rw {fmt(z.rw, "Ω")}
            </T>
            <Wire d={"M475 " + y + "H598"} id={"c" + key} color={c} />
            <Dot x={520} y={y} color={c} />
            <g transform={"translate(520 " + (y + 21.12) + ") scale(.66)"}>
              <Cap x={0} y={0} color={c} id={"c" + key} />
              <Gnd x={0} y={32} />
            </g>
            <T x={538} y={y + 22} color={c} size={12} anchor="start">
              {fmt(z.c, "F")}
            </T>
            <T x={544} y={y - 23} color={c} id={"c" + key}>
              {volts(v)}
            </T>
            <Group
              onClick={() => ctx.set({ swap: i })}
              title={"让 " + name + " 发射"}
            >
              <rect
                x={598}
                y={y - 32}
                width={92}
                height={64}
                stroke={c}
                fill="#0e1a2a"
                rx={4}
              />
              <Wire d={"M598 " + (y - 8) + "l9 8 -9 8"} color={c} />
              <T x={648} y={y - 10} color={c}>
                CK{name}
              </T>
              <T x={648} y={y + 11} size={12}>
                {sender ? "发射" : "捕获"}
              </T>
            </Group>
            <T x={395} y={y + 36} size={13} color={c}>
              t₅₀ {fmt(z.time, "s")} · {fmt(z.power, "W", 3)}
            </T>
          </g>
        );
      })}
      <T x={371} y={145} color={mint} id="common" bold>
        共用路径 {fmt(p.common, "s")} · s {fmt(m.skew, "s")}
      </T>
    </>
  );
}
export const clockLesson: Lesson = {
  id: "clock-tree",
  title: "时钟树与偏斜",
  group: "时钟与工艺",
  question: "交换发射和捕获端，偏斜会怎样变化？",
  initial: { ...clockDefaults },
  presets: [{}, { swap: 1 }],
  solve(p) {
    const m = clockTree(p),
      comp = trimClock(p),
      ok = Number.isFinite(m.skew);
    const trim = comp ? clockTree({ ...p, ...comp }) : null;
    const fields = (key: string): Control[] => [
      slider("r" + key, "驱动 R" + key.toUpperCase(), 100, 5000, "Ω", 50, {
        group: "分支 " + key.toUpperCase(),
      }),
      slider(
        "c" + key,
        "当地 C" + key.toUpperCase(),
        1e-15,
        500e-15,
        "F",
        1e-15,
      ),
      slider("rw" + key, "线阻 Rw" + key.toUpperCase(), 0, 5000, "Ω", 50, {
        ...adv,
        group: "布线 " + key.toUpperCase(),
      }),
      slider(
        "d" + key,
        "单元延迟 " + key.toUpperCase(),
        0,
        500e-12,
        "s",
        1e-12,
        adv,
      ),
    ];
    return {
      model: "独立支路 · 一阶 RC",
      actions: [
        action("交换 A/B", { swap: 1 - p.swap }),
        {
          label: "插入补偿",
          set: comp ?? {},
          disabled: !comp,
          title: comp
            ? "在较快端加一级缓冲并调延迟"
            : "额外缓冲本征延迟超过目标，或没有有效交越",
        },
        action("撤下补偿", { extra: 0 }, !p.extra),
      ],
      metrics: [
        ["A 端 t50", m.a.time, "s", "ca"],
        ["B 端 t50", m.b.time, "s", "cb"],
        ["偏斜 s", ok ? m.skew : "无交越", "s", "common", ok ? "ok" : "warn"],
        ["当地总功率", m.power, "W", "freq"],
        ["A 端 10–90%", m.a.complete ? m.a.rise : null, "s", "ca"],
        ["B 端 10–90%", m.b.complete ? m.b.rise : null, "s", "cb"],
        ["A 功率", m.a.power, "W", "ca"],
        ["B 功率", m.b.power, "W", "cb"],
        ["补偿后功率", trim?.power ?? null, "W", "cin"],
      ],
      controls: [
        choice("swap", "发射 → 捕获", ["A → B", "B → A"]),
        slider("freq", "时钟频率", 0, 20e9, "Hz", 0.1e9),
        ...fields("a"),
        ...fields("b"),
        slider("common", "共用路径延迟", 0, 1e-9, "s", 1e-12, {
          group: "共用路径",
        }),
        choice("extra", "额外缓冲", ["无", "A 端", "B 端"]),
        ...(p.extra
          ? [
              slider("td", "补偿单元延迟", 0, 5e-9, "s", 1e-13, {
                focus: "extra",
              }),
              slider("cin", "附加 Cin", 1e-15, 50e-15, "F", 1e-15),
              slider("rcell", "新驱动电阻", 100, 5000, "Ω", 100),
            ]
          : []),
        slider("vdd", "电源", 0.9, 3.3, "V", 0.05, adv),
      ],
      plots: [
        {
          title: "时钟到达",
          x: m.x,
          xUnit: "s",
          unit: "V",
          play: true,
          cursor: ok ? (m.a.time + m.b.time) / 2 : m.x.at(-1),
          events: [m.a.time, m.b.time]
            .filter(Number.isFinite)
            .sort((a, b) => a - b),
          lines: [
            trace("CKA", m.x.map(m.a.level), blue, "ca"),
            trace("CKB", m.x.map(m.b.level), gold, "cb"),
            {
              ...trace(
                "根时钟",
                m.x.map((t) => (t < m.half ? p.vdd : 0)),
                mint,
                "freq",
              ),
              step: true,
              dash: true,
            },
          ],
          markers: [
            { x: m.a.time, label: "A", color: blue },
            { x: m.b.time, label: "B", color: gold },
            { y: p.vdd / 2, label: "50%", color: dim },
          ],
        },
        {
          title: "负载与偏斜",
          x: linear(1e-15, 500e-15),
          xUnit: "F",
          unit: "s",
          key: "cb",
          lines: [
            trace(
              "偏斜 s",
              linear(1e-15, 500e-15).map(
                (cb) => clockTree({ ...p, cb }, false).skew,
              ),
              gold,
              "cb",
            ),
          ],
          markers: [{ y: 0, label: "平衡" }],
        },
      ],
      diagram: (ctx) => (
        <Tree
          ctx={
            ctx.plot === "时钟到达"
              ? ctx
              : { ...ctx, x: Math.max(m.a.potential, m.b.potential) }
          }
          m={m}
        />
      ),
      probe: (ctx) =>
        ctx.plot === "时钟到达"
          ? [
              ["CKA", m.a.level(ctx.x), "V", "ca"],
              ["CKB", m.b.level(ctx.x), "V", "cb"],
              ["频率", p.freq, "Hz", "freq"],
            ]
          : [
              ["CB", p.cb, "F", "cb"],
              ["偏斜", m.skew, "s", "common"],
            ],
      warning: !ok
        ? "高电平窗口内至少一端未达到 50%，无法传递有效偏斜。"
        : !m.a.complete || !m.b.complete
          ? "有端点尚未升至 90%。功率为全摆幅预算，不代表实测值。"
          : p.extra
            ? "缓冲输入电容已计入上一级的延时和动态功耗。"
            : undefined,
      formula: "t50 = t共 + t单元 + ln(2) (R驱 + Rw) C     s = t捕获 − t发射",
      terms: {
        t共: "common",
        R驱: "ra",
        Rw: "rwa",
        C: "ca",
        t捕获: p.swap ? "ca" : "cb",
        t发射: p.swap ? "cb" : "ca",
      },
      steps: [
        "每支按缓冲器再生阶跃、有效输出电阻和集中线阻、电容计算。t50 取本次上升沿的半幅交越，10–90% 时间为 ln(9) RC。",
        "两端共用路径只计一次。" +
          (p.swap
            ? "B 发射，A 捕获，s = tA − tB。"
            : "A 发射，B 捕获，s = tB − tA。") +
          "同一公共延迟在差值中抵消。",
        "时钟频率决定首个高脉冲宽度与当地满摆幅功耗 CVDD²f。频率为零时只演示单次阶跃。",
        "插入补偿时，原缓冲先驱动额外 Cin，再经指定延时重新驱动最终负载。功耗包含该 Cin，不含短路电流、根路径和内部寄生。该实验未做全芯片 CTS。",
      ],
      insight:
        "较早的分支可以加延时来减小偏斜，但会增加负载与功耗。把带符号的偏斜送入时序实验可检查建立和保持裕量。",
      links: [
        {
          ...send(
            "寄存器时序",
            "timing",
            { skew: m.skew },
            (p.swap ? "B 发射 → A 捕获。" : "A 发射 → B 捕获。") +
              "接收端采用捕获时钟减发射时钟的约定。",
          ),
          disabled: !ok,
        },
      ],
    };
  },
};

const phases = ["静置", "过冲注入", "PNP 导通", "NPN 回授", "持续回授"];
function CrossSection({ ctx, step }: { ctx: Ctx; step: number }) {
  const { p } = ctx,
    divert = !!(p.guard || p.tap || p.low),
    trigger = step > 0 && step < 4,
    active = !divert && step >= 2;
  const npn = active && step >= 3;
  return (
    <>
      <rect
        x={38}
        y={113}
        width={644}
        height={142}
        rx={4}
        stroke="#726f9d"
        fill="#28243d"
      />
      <path
        d="M65 113H353V180Q353 201 331 201H87Q65 201 65 180Z"
        stroke="#4d759f"
        fill="#15324b"
        strokeWidth={1.6}
      />
      <T x={125} y={186} color={blue}>
        n-well
      </T>
      <T x={365} y={237} color={violet}>
        p-substrate
      </T>
      {[
        [96, 0],
        [178, 1],
        [317, 1],
        [489, 0],
        [625, 1],
      ].map(([x, isP]) => (
        <g key={x}>
          <rect
            x={x - 23}
            y={113}
            width={46}
            height={26}
            fill={isP ? "#694f46" : "#295474"}
            stroke={isP ? gold : blue}
          />
          <T x={x} y={126} color={isP ? gold : blue}>
            {isP ? "p⁺" : "n⁺"}
          </T>
        </g>
      ))}
      <Wire d="M96 113V66H178V113" color={gold} id="well" />
      <Supply x={137} y={66} id="well" color={gold} />
      <Wire d="M489 113V66H625V113" color={blue} id="sub" />
      <g transform="translate(557 66) rotate(180)">
        <Gnd x={0} y={0} />
      </g>
      <T x={364} y={23} color={trigger ? gold : dim} bold>
        {step === 0 ? "静置" : divert ? "增设回流路径" : phases[step]}
      </T>
      <Wire d="M317 72V113" color={trigger ? gold : dim} id="inject" />
      <T x={317} y={57} color={trigger ? gold : dim} size={12}>
        PAD
      </T>
      {trigger && <path d="M311 97L317 109L323 97Z" fill={gold} />}
      <Wire
        d="M96 139V159H119M183 159H225"
        color={p.low ? mint : dim}
        id="well"
      />
      <R x={151} y={159} horizontal id="well" color={p.low ? mint : dim} />
      <Dot x={225} y={159} color={blue} />
      <T x={229} y={177} size={12} color={blue}>
        W
      </T>
      <T x={125} y={215} color={p.low ? mint : dim} id="well">
        Rwell {p.low ? "↓" : ""}
      </T>
      <Wire
        d="M465 159H536M600 159H625V139"
        color={p.low ? mint : dim}
        id="sub"
      />
      <R x={568} y={159} horizontal id="sub" color={p.low ? mint : dim} />
      <Dot x={465} y={159} color={violet} />
      <T x={468} y={177} size={12} color={violet}>
        S
      </T>
      <T x={604} y={197} color={p.low ? mint : dim} id="sub">
        Rsub {p.low ? "↓" : ""}
      </T>
      <Wire
        d="M178 140Q253 223 453 175"
        color={active ? gold : dim}
        id="PNP"
        dash={!active}
      />
      <Wire
        d="M489 139Q445 146 241 150"
        color={npn ? blue : dim}
        id="NPN"
        dash={!npn}
      />
      {trigger && (
        <Wire d="M317 139Q334 171 383 170" color={gold} dash id="inject" />
      )}
      {active && <path d="M447 171L460 173L450 182Z" fill={gold} />}
      {npn && <path d="M245 144L234 150L245 156Z" fill={blue} />}
      <T x={266} y={216} color={active ? gold : dim} id="PNP">
        寄生 PNP
      </T>
      <T x={471} y={216} color={npn ? blue : dim} id="NPN">
        寄生 NPN
      </T>
      {!!p.guard && (
        <>
          <rect
            x={385}
            y={113}
            width={42}
            height={26}
            fill="#694f46"
            stroke={mint}
          />
          <T x={406} y={126} color={mint} size={12}>
            p⁺
          </T>
          <Wire d="M406 113V66H489" color={mint} id="guard" />
          <T x={440} y={49} color={mint} size={12}>
            护环
          </T>
          {trigger && (
            <>
              <Wire d="M364 177Q403 171 406 142" color={mint} id="guard" dash />
              <path d="M400 147L406 139L410 149Z" fill={mint} />
            </>
          )}
        </>
      )}
      {!!p.tap && (
        <>
          <rect
            x={224}
            y={113}
            width={39}
            height={26}
            fill="#295474"
            stroke={mint}
          />
          <T x={243} y={126} color={mint} size={12}>
            n⁺
          </T>
          <Wire d="M243 113V66H178M243 139L225 159" color={mint} id="tap" />
          <T x={211} y={49} color={mint} size={12}>
            tap
          </T>
        </>
      )}
      <T x={360} y={277} size={13} color={divert ? mint : step ? gold : dim}>
        {!step
          ? "点「输入过冲」查看 PNPN 通路"
          : divert
            ? "载流子可经低阻路径返回，回授减弱"
            : step === 4
              ? "移除过冲后，寄生回路仍可能维持"
              : "W、S 分别表示局部井电位和局部衬底电位"}
      </T>
    </>
  );
}
function BipolarPair({ ctx, step }: { ctx: Ctx; step: number }) {
  const { p } = ctx,
    divert = !!(p.guard || p.tap || p.low),
    active = !divert && step >= 2,
    npn = active && step >= 3;
  const top = active ? gold : dim,
    bot = npn ? blue : dim;
  return (
    <>
      <Supply x={365} y={31} color={gold} />
      <Wire d="M158 60V31H365V65" color={gold} />
      <R
        x={158}
        y={92}
        label="Rwell"
        id="well"
        color={p.low || p.tap ? mint : dim}
      />
      <Wire d="M158 124V198H330M158 135H281V94H325" color={top} id="well" />
      <Dot x={158} y={135} color={top} />
      <T x={127} y={135} color={top}>
        W
      </T>
      <Wire
        d="M365 65L325 84M325 104L365 121V139H557M325 74V114"
        color={top}
        id="PNP"
      />
      <path d="M341 71L329 82L345 81Z" fill={top} />
      <T x={399} y={93} color={top} id="PNP" anchor="start">
        PNP
      </T>
      <Wire
        d="M330 198H367L407 179M407 169V214M407 202L367 224V265H557V226"
        color={bot}
        id="NPN"
      />
      <path d="M376 212L367 224L382 221Z" fill={bot} />
      <Wire d="M407 191H470V139M557 139V162" color={bot} id="sub" />
      <Dot x={470} y={139} color={bot} />
      <T x={283} y={227} color={bot} id="NPN">
        NPN
      </T>
      <R
        x={557}
        y={194}
        label="Rsub"
        id="sub"
        color={p.low || p.guard ? mint : dim}
      />
      <Gnd x={367} y={265} />
      <T x={578} y={139} color={bot}>
        S
      </T>
      <Wire
        d="M470 85V139"
        color={step > 0 && step < 4 ? gold : dim}
        dash
        id="inject"
      />
      <T x={505} y={68} size={13} color={step > 0 && step < 4 ? gold : dim}>
        过冲注入
      </T>
      {!!p.guard && (
        <Wire d="M557 139H650V265H557" color={mint} dash id="guard" />
      )}
      {!!p.tap && <Wire d="M158 31H88V135H158" color={mint} dash id="tap" />}
      <T x={151} y={244} color={dim} size={12}>
        {p.tap ? "井接触分流" : "NPN 集电极接 W"}
      </T>
      <T x={562} y={284} color={dim} size={12}>
        {p.guard ? "接地护环分流" : "PNP 集电极接 S"}
      </T>
    </>
  );
}
export const latchLesson: Lesson = {
  id: "io-latchup",
  title: "闩锁效应",
  group: "时钟与工艺",
  question: "过冲移除后，寄生双极管为何还会导通？",
  initial: { guard: 0, tap: 0, low: 0, phase: 0 },
  presets: [{ phase: 4 }, { phase: 4, guard: 1, tap: 1 }],
  solve(p) {
    const diverted = !!(p.guard || p.tap || p.low),
      x = [0, 1, 2, 3, 4];
    return {
      model: "PNPN · 原理视图",
      views: ["器件截面", "寄生双极管"],
      actions: [
        { label: "输入过冲", set: { phase: 1 }, cursor: 1 },
        {
          label: "下一阶段",
          set: { phase: (p.phase + 1) % 5 },
          cursor: (p.phase + 1) % 5,
        },
        { label: "移除过冲", set: { phase: 4 }, cursor: 4 },
        { label: "断电复位", set: { phase: 0 }, cursor: 0 },
      ],
      metrics: [
        ["寄生回路", diverted ? "减弱" : "可回授", "", "PNP"],
        ["基区电阻", p.low ? "较低" : "原始", "", "well"],
        ["护环", p.guard ? "接地" : "无", "", "guard"],
        ["井接触", p.tap ? "加密" : "原始", "", "tap"],
      ],
      controls: [
        toggle("guard", "接地 p⁺ 护环"),
        toggle("tap", "增加井接触"),
        toggle("low", "降低基区电阻", { focus: "well" }),
      ],
      diagram: (ctx) =>
        ctx.view === "寄生双极管" ? (
          <BipolarPair ctx={ctx} step={ctx.index} />
        ) : (
          <CrossSection ctx={ctx} step={ctx.index} />
        ),
      plots: [
        {
          title: "事件顺序",
          x,
          unit: "",
          play: true,
          cursor: p.phase,
          events: x,
          pick: (_, __, i) => ({ phase: i }),
          lines: [
            { ...trace("过冲", [0, 1, 1, 1, 0], gold, "inject"), step: true },
            {
              ...trace(
                "PNP 示例",
                [0, 0, 1, 1, 1].map((v) => (diverted ? 0 : v)),
                mint,
                "PNP",
              ),
              step: true,
            },
            {
              ...trace(
                "回授示例",
                [0, 0, 0, 1, 1].map((v) => (diverted ? 0 : v)),
                blue,
                "NPN",
              ),
              step: true,
            },
            {
              ...trace(
                "分流路径",
                [0, 1, 1, 1, 0].map((v) => (diverted ? v : 0)),
                violet,
                "guard",
              ),
              step: true,
            },
          ],
          caption:
            "横轴为事件编号。1 表示该示例路径被激活，不代表真实导通阈值。",
        },
      ],
      probe: (ctx) => [
        ["阶段", ctx.index && diverted ? "低阻分流" : phases[ctx.index]],
        ["表示方法", "拓扑事件"],
      ],
      formula: "PNP 集电极 → Rsub 压降 → NPN 导通 → Rwell 压降 → PNP",
      terms: { PNP: "PNP", NPN: "NPN", Rsub: "sub", Rwell: "well" },
      steps: [
        "正向过冲使连接到 PAD 的 p⁺ 扩散区与 n-well 结正向偏置，向基区注入载流子。",
        "寄生 PNP 的集电流抬高局部 p 型衬底电位，可能使接地 n⁺ 对应的 NPN 基射结导通。",
        "NPN 再从 n-well 收集电流，Rwell 上的压降使局部井电位下降，电源侧 PNP 的基射结更容易继续正偏。",
        "护环可以收集载流子。提高井接触密度或降低基区电阻会减小相应压降。图中分流只是机理示例，不能据此判断触发电流、维持电流或可靠性。",
      ],
      insight: "增加护环和接触孔需要版图面积，能为注入电流提供更短的回流路径。",
    };
  },
  adjust(p, e) {
    return { ...p, ...e, phase: Math.round(e.phase ?? p.phase) };
  },
};
