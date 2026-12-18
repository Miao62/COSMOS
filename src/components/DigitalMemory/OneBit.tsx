import { T, Dot, Wire, Cap, Gnd, Supply, Source, Inv } from "../../studio/svg";
import {
  blue,
  mint,
  gold,
  red,
  dim,
  violet,
  fmt,
  slider,
  toggle,
  trace,
  type Ctx,
  type Lesson,
  type Params,
  type Graph,
} from "../../studio/types";
import { oneStudy, oneDefaults, type One } from "../../digital/memory/one";
import { Hmos, send, adv, volts, SRAMCell } from "./symbols";
import { DRCell } from "./Dram";
import { CCPair } from "./Sense";

export const oneBit: Lesson = {
  id: "one-bit",
  title: "同一个比特",
  group: "综合实验",
  question: "写 1 后断开，等 2 ms 再读两次。",
  initial: { ...oneDefaults },
  presets: [{ restore: 1 }, { restore: 0 }],
  adjust(p, e) {
    const q = { ...p, ...e };
    if (e.power === 0) q.valid = 0;
    if (e.stage === 0 && q.power) q.valid = 1;
    return q;
  },
  solve(input) {
    const p = input as Params & One,
      m = oneStudy(p),
      { dr, drp, sp, stable: s, memory: r } = m;
    const rows = [...dr.first.points, ...dr.second.points];
    const readTimes = rows.map((z) => z.t - dr.readAt + p.hold);
    const read = (ctx: Ctx) => ctx.plot === "DRAM 读出";
    const sr = (ctx: Ctx) => ctx.plot === "SRAM 读出";
    const q = (ctx: Ctx) =>
      read(ctx)
        ? rows[ctx.index]
        : p.stage === 0
          ? dr.writes.at(-1)!
          : dr.holds.at(-1)!;
    const t = (ctx: Ctx) => (read(ctx) || sr(ctx) ? p.hold : ctx.x);
    const isWrite = (ctx: Ctx) =>
      ctx.plot === "保持" && ctx.x === 0 && p.stage === 0;
    const state = (ctx: Ctx) =>
      read(ctx)
        ? q(ctx).phase
        : sr(ctx)
          ? r?.rows[ctx.index].phase
          : ctx.x === 0
            ? isWrite(ctx)
              ? "写 1"
              : "断开"
            : "等待";
    const v = (ctx: Ctx) => m.high(t(ctx));
    const activeX = (ctx: Ctx) => (read(ctx) ? q(ctx).x : v(ctx));
    const activeQ = (ctx: Ctx) =>
      sr(ctx) ? (r?.rows[ctx.index].q ?? NaN) : (s?.q ?? NaN);
    const sample = dr.first;
    const error = !s
      ? "SRAM 已失去有效状态，重新供电后请再写入。"
      : !s.valid
        ? "泄漏超过高态供电能力，未找到接近电源轨的稳定解。"
        : !p.restore
          ? "只读不恢复。二读直接使用首读残留电压。"
          : undefined;
    const plots: Graph[] = [
      {
        title: "保持",
        x: m.floating,
        xUnit: "s",
        unit: "V",
        play: true,
        cursor: p.hold,
        events: [0.002, 0.01, m.retention].filter(
          (x) => Number.isFinite(x) && x > 0 && x <= m.floating.at(-1)!,
        ),
        markers: [
          { y: p.vih, label: "VIH", key: "vih" },
          { x: p.hold, label: "读时刻", key: "hold" },
        ],
        lines: [
          trace("浮点", m.floating.map(m.high), mint, "TG"),
          { ...trace("DRAM X", m.floating.map(m.high), blue, "X"), dash: true },
          trace(
            "SRAM Q",
            m.floating.map(() => s?.q ?? NaN),
            gold,
            "Q",
          ),
        ],
        caption:
          "TG 与 DRAM 在隔离时使用相同电容和漏电，曲线重合。拖“读时刻”改变等待时间。",
      },
      {
        title: "DRAM 读出",
        x: readTimes,
        xUnit: "s",
        origin: p.hold,
        unit: "V",
        play: true,
        cursor: p.hold + sample.span,
        events: [
          p.hold + sample.span,
          p.hold + drp.read,
          p.hold + dr.second.start - dr.first.start + dr.second.span,
        ],
        lines: [
          trace(
            "X",
            rows.map((z) => z.x),
            mint,
          ),
          trace(
            "BL",
            rows.map((z) => z.bl),
            blue,
          ),
          trace(
            "BLB",
            rows.map((z) => z.blb),
            violet,
          ),
        ],
        markers: [
          { x: p.hold + sample.span, label: "首读" },
          {
            x: p.hold + dr.second.start - dr.first.start + dr.second.span,
            label: "二读",
          },
        ],
      },
      ...(r
        ? [
            {
              title: "SRAM 读出",
              x: r.rows.map((z) => p.hold + z.t),
              xUnit: "s",
              origin: p.hold,
              unit: "V",
              play: true,
              cursor: p.hold + r.close,
              lines: [
                trace(
                  "Q",
                  r.rows.map((z) => z.q),
                  gold,
                ),
                trace(
                  "QB",
                  r.rows.map((z) => z.qb),
                  mint,
                ),
                trace(
                  "ΔBL",
                  r.rows.map((z) => z.diff),
                  blue,
                  "BL",
                ),
              ],
            },
          ]
        : []),
    ];
    return {
      model: "保持 · 共享 · 正反馈",
      views: ["三种实现", "DRAM", "SRAM", "位线再生"],
      actions: [
        { label: "写 1", set: { stage: 0 }, plot: "保持", cursor: 0 },
        { label: "断开", set: { stage: 1 }, plot: "保持", cursor: 0 },
        { label: "等待", set: { stage: 2 }, plot: "保持", cursor: p.hold },
        {
          label: "读",
          set: { stage: 3 },
          plot: "DRAM 读出",
          cursor: p.hold + sample.span,
        },
        {
          label: "再读",
          set: { stage: 4 },
          plot: "DRAM 读出",
          cursor: p.hold + dr.second.start - dr.first.start + dr.second.span,
        },
      ],
      metrics: [
        ["读前浮点", m.atHold, "V", "TG"],
        ["安全保持", p.leak ? m.retention : "无漏电", "s", "TG"],
        ["首读 ΔBL", sample.diff, "V", "BL"],
        ["二读 ΔBL", dr.second.diff, "V", "BLB"],
        ["SRAM 上拉", s?.current ?? null, "A", "Q"],
        ["静态功耗", s?.power ?? null, "W", "Q"],
        ["SRAM Q", s?.q ?? null, "V", "Q"],
        ["SRAM 读差分", r ? r.atClose[2] - r.atClose[3] : null, "V", "QB"],
        ["DRAM 再生种子", sample.amp.seed, "V", "SAE"],
      ],
      controls: [
        slider("hold", "读前等待", 0, 0.025, "s", 0.0001, { focus: "TG" }),
        slider("leak", "等效漏电", 0, 10e-12, "A", 0.1e-12, { focus: "TG" }),
        slider("cl", "存储电容", 5e-15, 100e-15, "F", 1e-15, { focus: "X" }),
        slider("vih", "后级 VIH", 0.1, p.vdd, "V", 0.01, { focus: "TG" }),
        toggle("restore", "DRAM 读后恢复", { focus: "SAE" }),
        toggle("power", "SRAM 供电", { focus: "Q" }),
        slider("cbl", "位线电容", 50e-15, 500e-15, "F", 5e-15, {
          ...adv,
          focus: "BL",
        }),
        slider("vos", "再生失调", -0.1, 0.1, "V", 0.001, {
          ...adv,
          focus: "SAE",
        }),
        slider("vdd", "电源 VDD", 0.95, 3.3, "V", 0.05, adv),
        slider("bn", "下拉 βn", 20e-6, 800e-6, "A/V²", 5e-6, {
          ...adv,
          focus: "Q",
        }),
        slider("bp", "上拉 βp", 10e-6, 500e-6, "A/V²", 5e-6, {
          ...adv,
          focus: "Q",
        }),
        slider("vt", "Vtn", 0.1, 0.7, "V", 0.01, adv),
        slider("vtp", "|Vtp|", 0.1, 0.7, "V", 0.01, adv),
        slider("lambda", "沟道调制 λ", 0, 0.4, "V⁻¹", 0.01, adv),
      ],
      warning: error,
      plots,
      extras: (ctx) => (
        <div className="st-inline">
          <button
            type="button"
            onClick={() => {
              ctx.set({ hold: 0.002 });
              ctx.seek(0.002);
            }}
          >
            2 ms
          </button>
          <button
            type="button"
            onClick={() => {
              ctx.set({ hold: 0.01 });
              ctx.seek(0.01);
            }}
          >
            10 ms
          </button>
          <button
            type="button"
            onClick={() => ctx.set({ restore: 0, hold: 0.002 })}
          >
            只读不恢复
          </button>
        </div>
      ),
      diagram: (ctx) => {
        const writing = isWrite(ctx),
          z = q(ctx),
          during = read(ctx),
          x = activeX(ctx),
          b = during ? z.bl : p.vdd / 2;
        const srRow = sr(ctx) ? r?.rows[ctx.index] : r?.rows.at(-1);
        if (ctx.view === "DRAM")
          return (
            <>
              <g transform="translate(112 0)">
                <DRCell
                  z={{
                    ...z,
                    x,
                    bl: writing ? p.vdd : b,
                    wl: during ? z.wl : writing ? drp.wl : 0,
                    driver: writing,
                    on: writing || (during && z.on),
                    phase: state(ctx) ?? "等待",
                  }}
                  p={drp}
                />
              </g>
            </>
          );
        if (ctx.view === "SRAM")
          return srRow ? (
            <SRAMCell p={m.sp} row={srRow} />
          ) : (
            <T x={360} y={143} color={dim}>
              状态 X · 重新上电后请写入
            </T>
          );
        if (ctx.view === "位线再生")
          return (
            <CCPair
              a={sr(ctx) && srRow ? srRow.bl : b}
              b={sr(ctx) && srRow ? srRow.blb : z.blb}
              vdd={p.vdd}
              active={during && z.sae}
            />
          );
        return (
          <>
            <T x={116} y={24} color={mint} bold>
              动态节点
            </T>
            <T x={360} y={24} color={blue} bold>
              1T1C DRAM
            </T>
            <T x={596} y={24} color={gold} bold>
              6T SRAM
            </T>
            <Wire d="M233 45V258M482 45V258" color="#304257" dash />
            <Supply x={36} y={91} />
            <Wire
              d="M36 91V149M36 103H68 M36 149H68M132 103H161V149H132"
              color={writing ? mint : dim}
            />
            <Hmos x={100} y={103} id="TG" p on={writing} />
            <Hmos x={100} y={149} id="TG" above={false} on={writing} />
            <T x={100} y={51} size={12} id="TG">
              EN̅
            </T>
            <T x={100} y={204} size={12} id="TG">
              EN
            </T>
            <Wire d="M161 126H202V169M161 149V169" color={mint} id="TG" />
            <Dot x={161} y={126} color={mint} />
            <T x={181} y={81} color={mint} id="TG">
              {volts(v(ctx))}
            </T>
            <Cap x={161} y={201} id="TG" color={mint} />
            <Gnd x={161} y={233} />
            <Source
              x={202}
              y={201}
              color={p.leak && v(ctx) > 0 ? gold : dim}
              id="TG"
            />
            <Gnd x={202} y={233} />
            <T x={119} y={275} color={v(ctx) >= p.vih ? mint : red}>
              裕量 {volts(v(ctx) - p.vih)}
            </T>
            <Wire
              d="M273 119V172M273 119H327M391 119H439V172"
              id="BL"
              color={blue}
            />
            <Hmos
              x={359}
              y={119}
              id="WL"
              i={during ? z.i : 0}
              on={writing || (during && z.on)}
            />
            <T
              x={359}
              y={62}
              color={writing || (during && z.on) ? gold : dim}
              id="WL"
            >
              WL
            </T>
            <T x={272} y={99} color={blue} id="BL">
              BL
            </T>
            <T x={438} y={99} color={mint} id="X">
              X
            </T>
            <Cap x={273} y={204} color={blue} id="BL" />
            <Gnd x={273} y={236} />
            <Cap x={439} y={204} color={mint} id="X" />
            <Gnd x={439} y={236} />
            <T x={310} y={161} color={blue}>
              {volts(writing ? p.vdd : b)}
            </T>
            <T x={404} y={161} color={mint}>
              {volts(x)}
            </T>
            <T x={358} y={275} color={blue}>
              ΔBL {volts(during ? z.bl - z.blb : 0)}
            </T>
            <Inv x={584} y={112} id="Q" color={s ? gold : dim} />
            <g transform="translate(584 191) rotate(180)">
              <Inv x={0} y={0} id="QB" color={s ? blue : dim} />
            </g>
            <Wire
              d="M552 112H522V191H552M616 112H649V191H616M649 152H689V171"
              color={s ? gold : dim}
              id="Q"
            />
            <Dot x={649} y={152} color={s ? gold : dim} />
            <T x={523} y={93} color={blue} id="QB">
              QB
            </T>
            <T x={649} y={93} color={gold} id="Q">
              Q
            </T>
            <T x={584} y={58} color={s ? mint : red}>
              {s ? "VDD " + volts(p.vdd) : "供电状态 X"}
            </T>
            <T x={584} y={152} color={gold} bold>
              {s ? volts(activeQ(ctx)) : "X"}
            </T>
            <Source x={689} y={203} color={s && p.leak ? gold : dim} id="Q" />
            <Gnd x={689} y={235} />
            <T x={587} y={234} color={mint}>
              上拉 {s ? fmt(s.current, "A") : "—"}
            </T>
            <T x={587} y={275} color={gold}>
              静耗 {s ? fmt(s.power, "W") : "—"}
            </T>
          </>
        );
      },
      probe: (ctx) => [
        ["操作", state(ctx) ?? "失效"],
        ["浮点", v(ctx), "V", "TG"],
        ["损失电荷", (p.vdd - v(ctx)) * p.cl, "C", "TG"],
        ["DRAM X", activeX(ctx), "V", "X"],
        ["Q", s ? activeQ(ctx) : "X", "V", "Q"],
      ],
      formula:
        "V浮 = VDD − I漏 t / C     ΔBL = C (X − Vref) / (C + CBL)     P静 = VDD I上拉",
      terms: {
        V浮: "TG",
        I漏: "TG",
        ΔBL: "BL",
        CBL: "BL",
        X: "X",
        P静: "Q",
        I上拉: "Q",
      },
      steps: [
        "把写 1 的末态作为起点。TG 断开后，电容和恒流漏电给出线性下跌，最低为 0。到 VIH 的时间为 " +
          (p.leak ? fmt(m.retention, "s") : "无穷长，此模型的漏电为零") +
          "。",
        "DRAM 在同样的电容和漏电下等待 " +
          fmt(p.hold, "s") +
          "。预充到 VDD/2 后打开访问管，分享末端 BL = " +
          volts(sample.sharedBL) +
          "。再次读取使用前次关断后的实际电压。",
        "初始差模减去失调后进入小信号再生。超过 0.2 V 后由理想 RC 驱动位线，WL 延续至恢复。再生只与模 C 的差分和正反馈概念对应。",
        "SRAM 以导入的 β、VT 与 λ 求 Q 高、QB 低的漏电平衡。读出另用四节点 KCL，忽略读脉冲内的微弱漏电。切断供电将使状态失效。",
      ],
      insight:
        "动态节点用电荷换取少量器件，DRAM 读后要恢复。SRAM 用供电补充漏电，代价是面积和静态功耗。",
      links: [
        send(
          "DRAM 读出",
          "dram",
          {
            ...drp,
            tech: 0,
            three: 0,
            phase: 2,
          },
          "复制本次 1T1C 的写入、等待、分享和恢复时序，沿用相同的漏电与感放失调。",
        ),
        {
          ...send(
            "6T 读出",
            "sram",
            {
              ...sp,
              power: p.power,
              valid: Number(!!r),
              bit: r ? sp.bit : -1,
              sweep: 0,
            },
            "使用相同的器件、电容和字线脉宽重演四节点读取。",
          ),
          disabled: !r,
          title: !r
            ? "SRAM 当前没有有效数据，请恢复供电并重新写入。"
            : undefined,
        },
        send("差模再生", "mem-sense", {
          vdd: p.vdd,
          vdiff: sample.diff,
          vcm: sample.saParams.vcm,
          cl: sample.saParams.cl,
          gm: sample.saParams.gm,
          go: sample.saParams.go,
          vos: p.vos,
        }),
      ],
    };
  },
};
