import {
  type Graph,
  type Control,
  type Ctx,
  type Action,
  fmt,
  choice,
  toggle,
  slider,
  trace,
  grid,
  blue,
  gold,
  mint,
  dim,
} from "../../studio/types";
import { type Analysis, caseNames } from "../../analog/chain";
import { biasNames, modeNames, topologyNames } from "../../analog/design";
import { operating } from "../../analog/operating";
import { stepAnalysis, analyzeLoop } from "../../analog/loop";

export function controls({ p, o }: Analysis) {
  const more = { advanced: true };
  const log = { ...more, log: true };
  const fields: Control[] = [
    choice("mode", "参数来源", modeNames, {
      group: "工作点",
      hint: p.mode
        ? "gm、R 独立输入。电流仅用于限流和功耗预算。"
        : "补偿值保持原设置，电流与尺寸决定跨导。",
    }),
    ...(p.mode
      ? [
          slider("gm1", "输入跨导 gm₁", 1e-6, 0.05, "S", undefined, {
            log: true,
          }),
          slider("r1", "一级电阻 R₁", 1e3, 1e10, "Ω", undefined, { log: true }),
          ...(o.two
            ? [
                slider("gm2", "二级跨导 gm₂", 1e-5, 0.1, "S", undefined, {
                  log: true,
                }),
                slider("r2", "二级电阻 R₂", 100, 1e8, "Ω", undefined, {
                  log: true,
                }),
              ]
            : []),
        ]
      : [
          choice("bias", "尾电流来源", biasNames),
          slider("mu", "输入对与参考管 μ", 0.2, 2, "×", 0.01, {
            hint: "只缩放输入对与 B₁，不改变第二级和 λ。",
          }),
          ...(p.bias
            ? [slider("mirror", "电流镜比例 N", 0.1, 20, "倍", 0.05)]
            : []),
        ]),
    ...(o.two
      ? [
          slider("cc", "补偿电容 Cc", 0, 20e-12, "F", 0.01e-12, {
            group: "补偿与反馈",
          }),
          slider(
            "rz",
            "调零电阻 Rz",
            0,
            o.gm2 > 0 ? Math.max(1e4, 3 / o.gm2) : 1e4,
            "Ω",
            undefined,
            {
              disabled: !p.cc,
              hint: p.cc
                ? o.gm2 > 0
                  ? "1/gm₂ = " + fmt(1 / o.gm2, "Ω")
                  : "二级跨导尚未建立。"
                : "Cc 已断开，Rz 不接入电路。",
            },
          ),
        ]
      : []),
    slider("beta", "反馈系数 β", 0.001, 1, "", undefined, {
      group: o.two ? undefined : "反馈",
      log: true,
    }),
    slider("stepV", "输入阶跃 Δv", 0.1e-3, 2, "V", undefined, { log: true }),
    slider(
      "cl",
      o.differential && p.crossLoad ? "跨接电容 CL" : "每端负载 CL",
      0.01e-12,
      5e-9,
      "F",
      undefined,
      { log: true },
    ),
    ...(!p.mode && !p.bias
      ? [slider("iss", "恒定尾电流", 1e-6, 5e-3, "A", undefined, { log: true })]
      : []),
    choice("topo", "电路结构", topologyNames, { ...more, group: "电路与电源" }),
    slider("vdd", "电源 VDD", 0.6, 5, "V", 0.01, more),
    slider("vcm", "输入共模", 0, 5, "V", 0.01, more),
    ...(p.useCM && o.differential
      ? [slider("cmScale", "VBG 缓冲比例", 0.05, 5, "倍", 0.01, more)]
      : [slider("outCm", "输出共模", 0, 5, "V", 0.01, more)]),
    slider("temp", "绝对温度", 233.15, 398.15, "K", undefined, more),
    toggle("ambient", "迁移率另乘 (T / 300)⁻¹·⁵", more),
    ...(p.mode
      ? [slider("iss", "限流预算 I尾", 1e-6, 5e-3, "A", undefined, log)]
      : [
          slider("wlN", "NMOS · W/L", 0.1, 1000, "", undefined, log),
          slider("wlP", "PMOS · W/L", 0.1, 1000, "", undefined, log),
          toggle("linkR", "电流联动 rₒ", more),
          ...(!p.linkR
            ? [
                slider("r1", "固定 R₁", 1e3, 1e10, "Ω", undefined, log),
                ...(o.two
                  ? [slider("r2", "固定 R₂", 100, 1e8, "Ω", undefined, log)]
                  : []),
              ]
            : []),
          ...(p.bias === 2
            ? [
                slider("refK", "尺寸比 K", 1, 32, "", 0.1, {
                  ...more,
                  group: "自偏置",
                }),
                ...(p.refSC
                  ? []
                  : [
                      slider(
                        "refRs",
                        "参考电阻 Rₛ",
                        1e3,
                        200e3,
                        "Ω",
                        undefined,
                        log,
                      ),
                    ]),
                toggle("refStart", "开启启动支路", more),
              ]
            : []),
        ]),
    ...(o.two
      ? [
          slider(
            "i2",
            p.linkSecond && !p.mode ? "尾流 20 µA 时 I₂" : "第二级电流 I₂",
            0.5e-6,
            5e-3,
            "A",
            undefined,
            { ...log, group: "内部节点" },
          ),
          ...(p.mode ? [] : [toggle("linkSecond", "第二级随尾流变化", more)]),
          slider("c1", "一级外加 C₁", 0.001e-12, 20e-12, "F", undefined, log),
        ]
      : []),
    ...(p.topo === 0 || o.two
      ? [toggle("mirrorPole", "加入镜像极点与零点", more)]
      : []),
    toggle("parasitics", "按尺寸加入寄生电容", more),
    slider("targetPM", "最低 PM", 1, 90, "°", 0.5, {
      ...more,
      group: "设计目标",
    }),
    slider("ts", "最长建立时间", 0.1e-9, 1e-3, "s", undefined, log),
    slider("errDyn", "动态误差限值", 0.0001, 0.2, "", undefined, {
      ...log,
      percent: true,
    }),
    slider("errDC", "静态误差限值", 0.00001, 0.2, "", undefined, {
      ...log,
      percent: true,
    }),
    slider("otaBWMin", "最低预估 GBW", 1e3, 5e9, "Hz", undefined, log),
    slider("otaSwingMin", "每端最小摆幅 Vpp", 0.01, 5, "V", 0.01, more),
    slider("otaSrMin", "每端最低 SR", 1e3, 1e10, "V/s", undefined, log),
    slider("pMax", "总功耗上限", 1e-6, 0.1, "W", undefined, log),
    slider("noiseL", "噪声下限", 1e-3, 1e6, "Hz", undefined, {
      ...log,
      group: "噪声预算",
    }),
    slider("noiseH", "噪声上限", 1, 1e10, "Hz", undefined, log),
    slider("otaNoiseMax", "输入 RMS 上限", 1e-7, 0.1, "V", undefined, log),
  ];
  return fields;
}

export function plots({ p, o, l, a, step, settled }: Analysis) {
  const graphs: Graph[] = [];
  if (step) {
    const linear = stepAnalysis(l.closed, {
      amplitude: p.stepV,
      count: 301,
      span: step.span,
      band: p.errDyn,
    });
    graphs.push({
      title: "阶跃",
      x: step.t,
      xUnit: "s",
      unit: "V",
      play: true,
      events: [...step.events, settled],
      cursor: Number.isFinite(settled) ? settled : step.span * 0.5,
      lines: [
        trace(o.differential ? "差分输出" : "输出", step.y, mint, "stepV"),
        { ...trace("线性解", linear.y, dim, "beta"), x: linear.t, dash: true },
      ],
      markers: [
        ...(l.stable
          ? [{ y: step.final, label: "终值", color: blue, focus: "beta" }]
          : []),
        ...(Number.isFinite(settled)
          ? [{ x: settled, label: "建立", color: gold, focus: "stepV" }]
          : []),
      ],
      caption: "围绕静态点的增量。青线含限流与限幅，虚线为小信号解。",
    });
    const hi = Math.max(1e8, 50 * (l.gx || l.unity || o.fp)),
      lo = Math.min(10, Math.max(1e-3, o.fp / 200));
    const sweep = analyzeLoop(a, p.beta, { lo, hi, count: 331 });
    const marker = l.gainCrossovers
      .filter((f) => f >= lo && f <= hi)
      .map((f, i) => ({
        x: f,
        label: "GX" + (l.gainCrossovers.length > 1 ? i + 1 : ""),
        color: mint,
        focus: "beta",
      }));
    graphs.push(
      {
        title: "环路增益",
        x: sweep.f,
        xUnit: "Hz",
        unit: "dB",
        log: true,
        lines: [
          trace("|βA|", sweep.loop.mag, blue, "beta"),
          trace("闭环", sweep.cl.mag, gold, "cl"),
        ],
        markers: [{ y: 0, label: "0 dB", color: dim }, ...marker],
        cursor: l.gx || o.fp,
        caption: "单位增益交越由传递函数求根。闭环曲线表示 Vout/Vin。",
      },
      {
        title: "相位",
        x: sweep.f,
        xUnit: "Hz",
        unit: "°",
        log: true,
        lines: [trace("∠βA", sweep.loop.angle, gold, o.two ? "rz" : "beta")],
        markers: [{ y: -180, label: "−180°", color: dim }, ...marker],
        cursor: l.gx || o.fp,
        caption: "PM = 180° + ∠βA(GX)，稳定性再用全部闭环极点判断。",
      },
    );
  }
  if (!p.mode) {
    const x = grid(0.2, 2, 109);
    const scan = (bias: number) => x.map((mu) => operating({ ...p, mu, bias }));
    const fixed = scan(0),
      gm = scan(2);
    const series = (k: "gm1" | "a0", list: typeof fixed) =>
      list.map((q) => (q.valid ? q[k] : NaN));
    for (const key of ["gm1", "a0"] as const)
      graphs.push({
        title: key === "gm1" ? "μ → gm" : "μ → A₀",
        x,
        xUnit: "×",
        unit: key === "gm1" ? "S" : "V/V",
        key: "mu",
        lines: [
          trace("恒流", series(key, fixed), blue, "bias"),
          trace("恒 gm", series(key, gm), gold, "refK"),
        ],
        markers: [
          { x: 1, label: "标称", color: mint },
          { x: 0.5, label: "减半", color: dim },
        ],
        caption:
          "保留当前器件、补偿与温度，扫输入和参考管的相对迁移率。失去余量处留空。",
      });
  }
  return graphs;
}
export function links(d: Analysis): Action[] {
  const { o, p } = d;
  const gm = o.gm1;
  return [
    { label: "09 · 检查工作点", send: { target: "op-ota", values: {} } },
    { label: "10 · 调整相位裕度", send: { target: "st-loop", values: {} } },
    { label: "12 · 推导参考电流", send: { target: "ref-gm", values: {} } },
    {
      label: "05 · 验证镜像比",
      disabled: !o.valid || p.mode === 1 || !p.bias,
      title: !p.bias || p.mode ? "先切换到实际偏置" : "复制 Iref 和镜像比",
      send: {
        target: "current-mirror-lab",
        values: { ref: o.ref, ratio: p.mirror, vdd: p.vdd },
        note: "复制到基础镜像。电压余量与非理想性按第 5 章器件重新计算。",
      },
    },
    {
      label: "04 · 观察尾流分配",
      disabled: !o.valid || o.folded,
      title: o.folded ? "第 4 章采用 NMOS 输入对" : "观察该电流下的差分对",
      send: {
        target: "differential-lab",
        values: { iss: o.itail, vdiff: 0, vcm: p.vcm, vdd: p.vdd },
        note: "传递偏置与共模。第 4 章用自己的器件和电阻负载重建工作点。",
      },
    },
    {
      label: "03 · 共源等效",
      disabled: !o.valid,
      send: {
        target: "amplifier-lab",
        values: { gm, rd: o.r1, id: o.id, vdd: p.vdd, topo: 0 },
        note: "把一级等效电阻 R₁ 作为唯一负载，输入跨导取当前 Gₘ₁。",
      },
    },
  ];
}
export function Settings({ ctx, d }: { ctx: Ctx; d: Analysis }) {
  const { p, o } = d;
  const rz = 1 / o.gm2;
  const reasons = d.controlled.reasons;
  return (
    <>
      <div className="joint-sub">
        {p.mode ? (
          <button
            type="button"
            className="joint-note"
            title="保留当前补偿。由尺寸与电流计算跨导和已联动的输出电阻。"
            onClick={() => ctx.set({ mode: 0 })}
          >
            器件接管 gm{p.linkR ? "、ro" : ""} ↗
          </button>
        ) : (
          <span
            className="joint-note"
            title={reasons.join("、") || "条件与参考行一致"}
          >
            {d.controlled.id >= 0
              ? "✓ " + caseNames[d.controlled.id]
              : "已变更 · " + reasons[0]}
          </span>
        )}
        {o.two && (
          <div className="st-inline">
            <button
              aria-pressed={p.cc === 0}
              onClick={() =>
                ctx.set({
                  cc: p.cc > 0 ? 0 : p.otaLastCc || 1e-12,
                  otaLastCc: p.cc || p.otaLastCc || 1e-12,
                })
              }
            >
              {p.cc ? "断开 Cc" : "接回 Cc"}
            </button>
            {[0, 1, 2].map((i) => (
              <button
                key={i}
                aria-pressed={p.cc > 0 && Math.abs(p.rz - i * rz) < 1e-7}
                title={"Rz = " + fmt(i * rz, "Ω")}
                disabled={!(p.cc > 0 && Number.isFinite(rz))}
                onClick={() => ctx.set({ rz: i * rz })}
              >
                {i ? i + "/gm₂" : "Rz=0"}
              </button>
            ))}
          </div>
        )}
      </div>
      <details className="joint-checks">
        <summary>
          校核目标　
          {d.tests.filter((t) => !t.pass).length
            ? "待检查 " + d.tests.filter((t) => !t.pass).length + " 项"
            : "全部达到"}
        </summary>
        {d.tests.map((t) => (
          <div key={t.key} className={t.pass ? "ok" : "warn"}>
            <button data-goal={t.key} onClick={() => ctx.select(t.focus)}>
              {t.pass ? "✓" : "△"} {t.label} {t.goal} ↗
            </button>
            {!t.pass && (
              <p>
                {t.tip}{" "}
                <button
                  onClick={() => ctx.send({ target: t.target, values: {} })}
                >
                  去实验 ↗
                </button>
              </p>
            )}
          </div>
        ))}
      </details>
    </>
  );
}
