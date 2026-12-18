import { Box, Dot, Wire, T, Gnd, Group, Source } from "../../studio/svg";
import {
  type Ctx,
  type Model,
  type Params,
  type Graph,
  action,
  choice,
  toggle,
  slider,
  trace,
  blue,
  mint,
  gold,
  dim,
  red,
  violet,
  fmt,
} from "../../studio/types";
import { sharedLesson } from "../../analog/design";
import { operating } from "../../analog/operating";
import { TAU, abs, grid, type Complex, db } from "../../spectral/math";
import {
  errorDefaults,
  inputNoise,
  rejection,
} from "../../analog/opamp/quality";
import { StageCircuit } from "./Circuit";
import {
  topo,
  withSamples,
  freq,
  branch,
  send,
  adv,
  v,
  f,
  s,
  r,
  i,
  status,
  pct,
  num,
  Rows,
  Pin,
  Readout,
} from "./shared";

type Disturbance = ReturnType<ReturnType<typeof rejection>["sample"]>;
function Injection({
  ctx,
  z,
  noise,
}: {
  ctx: Ctx;
  z: Disturbance;
  noise: ReturnType<typeof inputNoise>;
}) {
  const p = ctx.p;
  const channels = [
    ["vdiff", "差模", p.vdiff, "Aᴅ", z.ad, z.od, mint],
    ["commonDrive", "共模", p.commonDrive, "Aᴄₘ", z.ac, z.oc, blue],
    ["supplyDrive", "电源", p.supplyDrive, "Aᴅᴅ", z.supply, z.os, gold],
  ] as const;
  return (
    <>
      <T x={214} y={25} color={dim} size={13}>
        输入峰值
      </T>
      <T x={416} y={25} color={dim} size={13}>
        复数增益 · {f(p.sineHz)}
      </T>
      <T x={611} y={25} color={dim} size={13}>
        输出峰值
      </T>
      {channels.map(([key, label, value, name, h, sig, color], j) => {
        const y = 79 + j * 89;
        return (
          <Group
            key={key}
            id={key}
            title={"切换" + label + "扰动"}
            onClick={() =>
              ctx.set({ [key]: value ? 0 : [1e-5, 0.01, 0.01][j] })
            }
          >
            <circle
              cx={79}
              cy={y}
              r={21}
              stroke={value ? color : dim}
              strokeWidth={1.8}
              fill="#101d2b"
            />
            <path
              d={"M65 " + y + "q7 -19 14 0t14 0"}
              fill="none"
              stroke={value ? color : dim}
              strokeWidth={2}
            />
            <T x={79} y={y + 34} size={13} color={color}>
              {label}
            </T>
            <Wire d={"M100 " + y + "H317"} color={value ? color : dim} />
            <T x={212} y={y - 14} color={color}>
              {v(value)}
            </T>
            <Box
              x={317}
              y={y - 30}
              w={198}
              h={60}
              label={name}
              sub={abs(h) > 0 ? num(abs(h)) + " V/V" : "未接入"}
              color={color}
            />
            <Wire
              d={
                "M515 " +
                y +
                "H651" +
                (j === 0 ? "V149" : j === 2 ? "V187" : "")
              }
              color={value ? color : dim}
            />
            <T x={583} y={y - 14} color={color}>
              {v(abs(sig))}
            </T>
          </Group>
        );
      })}
      <circle
        cx={651}
        cy={168}
        r={19}
        fill="#122636"
        stroke={mint}
        strokeWidth={1.5}
      />
      <T x={651} y={168} color={mint} bold>
        Σ
      </T>
      <Wire d="M670 168H745" color={mint} id="out" />
      <Dot x={745} y={168} color={mint} id="out" />
      <T x={721} y={144} color={z.saturated ? red : mint} id="out">
        {v(z.amplitude)}
      </T>
      <Readout
        x={100}
        y={327}
        label="输入失调 · DC"
        value={v(p.offset)}
        id="offset"
        color={violet}
      />
      <Readout
        x={354}
        y={327}
        label="输入噪声 · RMS"
        value={v(noise.rms)}
        id="noiseH"
        color={blue}
      />
      <Readout
        x={605}
        y={327}
        label="输出失调 · DC"
        value={v(z.dc)}
        id="offset"
        color={violet}
      />
    </>
  );
}
export const errorLesson = sharedLesson({
  id: "op-error",
  title: "噪声与抗扰",
  group: "非理想项",
  question: "分别注入共模、电源扰动，能否从输出区分？",
  initial: { topo: 0, mode: 0, ...errorDefaults },
  solve(values): Model {
    const p: Params = { ...errorDefaults, ...values };
    const o = operating(p);
    const n = inputNoise(p, o),
      rej = rejection(p, o),
      z = rej.sample(p.sineHz);
    const x = withSamples(grid(1, 1e10, 301), p.sineHz),
      sweep = x.map(rej.sample);
    const t = grid(0, 2 / p.sineHz, 301, false);
    const phasor = (a: Complex, ti: number) =>
      a.re * Math.cos(TAU * p.sineHz * ti) -
      a.im * Math.sin(TAU * p.sineHz * ti);
    const response = (a: Complex) =>
      t.map((ti) => (o.valid ? phasor(a, ti) : NaN));
    const dv = response(z.od),
      cm = response(z.oc),
      dd = response(z.os);
    const y = dv.map((v, j) => v + cm[j] + dd[j] + z.dc);
    const level = (v: number) =>
      Math.min(
        o.differential ? o.swing : o.vmax - o.ocm,
        Math.max(o.differential ? -o.swing : o.vmin - o.ocm, v),
      );
    const snr =
      n.valid && n.rms > 0 && p.vdiff
        ? db(Math.abs(p.vdiff) / (Math.SQRT2 * n.rms))
        : NaN;
    const plots: Graph[] = [
      {
        title: "输入噪声",
        x: n.f,
        xUnit: "Hz",
        unit: "V/√Hz",
        log: true,
        cursor: n.corner,
        lines: [
          trace("合计", n.psd.map(Math.sqrt), mint, "noiseH"),
          trace(
            "热噪声",
            n.f.map(() => Math.sqrt(n.white)),
            blue,
            "opGamma",
          ),
          trace(
            "闪烁",
            n.f.map((freq) => Math.sqrt(n.coefficient / freq)),
            gold,
            "opKf",
          ),
        ],
        markers:
          n.valid && n.corner > p.noiseL && n.corner < p.noiseH
            ? [{ x: n.corner, label: "1/f 拐点", color: dim }]
            : [],
        caption:
          "按输入端单边幅度谱显示。积分前先平方成 PSD，失调为独立直流项。",
      },
      {
        title: "抑制比",
        x,
        xUnit: "Hz",
        unit: "dB",
        log: true,
        cursor: p.sineHz,
        key: "sineHz",
        lines: [
          trace(
            "CMRR",
            sweep.map((q) => (o.valid ? q.cmDb : NaN)),
            blue,
            "opImbalance",
          ),
          trace(
            "PSRR",
            sweep.map((q) => (o.valid ? q.psDb : NaN)),
            gold,
            "opSupplyG",
          ),
        ],
        caption:
          "拖动游标改变注入频率。没有相应耦合路径时不画曲线，不宣称无限抑制。",
      },
      {
        title: "叠加输出",
        x: t,
        xUnit: "s",
        unit: "V",
        play: true,
        cursor: t[25],
        lines: [
          trace("差模", dv, mint, "vdiff"),
          trace("共模", cm, blue, "commonDrive"),
          trace("电源", dd, gold, "supplyDrive"),
          { ...trace("总和含失调", y, violet, "out"), dash: z.saturated },
          ...(z.saturated ? [trace("余量边界", y.map(level), red, "out")] : []),
        ],
        caption:
          "输入均为同频同相余弦。各路经复数增益后相加，失调单独按 DC 计入。红线只展示可用余量。",
      },
    ];
    const ok = o.valid,
      flags = [
        ["输入共模", z.commonOK],
        ["输出摆幅", !z.saturated],
        ["负载驱动", z.driveOK],
        ["压缩 < 1%", !p.mode && z.compression < 0.01],
      ] as const;
    const noCM = !p.opImbalance,
      noPS = !p.opSupplyG && !p.opSupplyC;
    const warning = !ok
      ? o.reason
      : !n.valid
        ? "噪声频带须满足 0 < fᴸ < fᴴ。"
        : !z.commonOK
          ? "输入共模越界，失配换算不再可靠。"
          : z.saturated
            ? "线性外推已超过输出压降边界，请减小输入或失调。"
            : !z.driveOK
              ? "负载所需电流超过每端可用上限，实际波形会受压摆限制。"
              : noCM || noPS
                ? "未启用的耦合路径不报告抑制比。"
                : undefined;
    return {
      views: ["扰动注入", "晶体管"],
      width: 824,
      height: 404,
      diagram: (ctx) =>
        ctx.view === "晶体管" ? (
          <StageCircuit ctx={ctx} o={o} />
        ) : (
          <Injection ctx={ctx} z={z} noise={n} />
        ),
      plots,
      actions: [
        {
          ...action("只加差模", {
            vdiff: 1e-5,
            commonDrive: 0,
            supplyDrive: 0,
          }),
          plot: "叠加输出",
        },
        {
          ...action("只加共模", {
            vdiff: 0,
            commonDrive: 0.01,
            supplyDrive: 0,
            opImbalance: 0.01,
          }),
          plot: "叠加输出",
        },
        {
          ...action("只加电源", {
            vdiff: 0,
            commonDrive: 0,
            supplyDrive: 0.01,
            opSupplyG: 1e-6,
            opSupplyC: 2e-15,
          }),
          plot: "叠加输出",
        },
        {
          ...action("断开耦合", { opImbalance: 0, opSupplyG: 0, opSupplyC: 0 }),
          plot: "抑制比",
        },
      ],
      metrics: [
        ["输入 RMS", n.valid ? n.rms : null, "V", "noiseH"],
        ["输入失调", p.offset, "V", "offset"],
        ["CMRR", !ok || noCM ? "未建模" : z.cmDb, "dB", "opImbalance"],
        ["PSRR", !ok || noPS ? "未建模" : z.psDb, "dB", "opSupplyG"],
        ["共模抑制", !ok || noCM ? null : z.cmrr, "V/V", "opImbalance"],
        ["电源抑制", !ok || noPS ? null : z.psrr, "V/V", "opSupplyG"],
        ["差模输入信噪比", snr, "dB", "vdiff"],
        ["输出交流峰值", ok ? z.amplitude : null, "V", "out"],
        ["每端所需电流", ok ? z.current : null, "A", "CL"],
        ["输入对压缩", !ok || p.mode ? null : 100 * z.compression, "%", "M1"],
      ],
      warning,
      controls: [
        topo(),
        slider("noiseL", "噪声下限", 0.1, 1e8, "Hz", undefined, { log: true }),
        slider("noiseH", "噪声上限", 1, 1e10, "Hz", undefined, { log: true }),
        slider("offset", "输入失调", -1e-3, 1e-3, "V", 1e-6),
        freq(),
        slider("vdiff", "差模峰值", -0.1, 0.1, "V", 1e-6, {
          group: "独立注入",
        }),
        slider("commonDrive", "共模峰值", 0, 0.5, "V", 0.001),
        slider("supplyDrive", "电源峰值", 0, 0.5, "V", 0.001),
        slider("opImbalance", "差模转换失配", 0, 0.1, "", 0.001),
        slider("opSupplyG", "供电耦合电导", 0, 100e-6, "S", 0.01e-6),
        slider("opSupplyC", "供电前馈系数", 0, 100e-15, "F", 0.1e-15, adv),
        slider("opGamma", "沟道热噪声 γ", 0.2, 2, "", 0.01, adv),
        slider("opKf", "1/f 系数 K", 0, 1e-23, "", 1e-26, adv),
        slider("temp", "温度", 220, 450, "K", 1, adv),
      ],
      lead: ["topo", "vdiff", "commonDrive", "supplyDrive"],
      report: () => (
        <Rows
          heads={["独立检查", "结果"]}
          rows={flags.map(([text, pass], j) => [
            text,
            !ok || (j === 3 && p.mode) ? (
              "未评估"
            ) : (
              <span style={{ color: pass ? mint : red }}>
                {pass ? "满足" : "越界"}
              </span>
            ),
          ])}
        />
      ),
      probe: (ctx) =>
        ctx.plot === "输入噪声"
          ? [
              ["频率", ctx.x, "Hz", "noiseH"],
              ["幅度谱", n.asd(ctx.x), "V/√Hz", "opKf"],
              ["拐点", n.corner, "Hz", "opKf"],
            ]
          : ctx.plot === "抑制比"
            ? [
                ["|Aᴅ|", abs(z.ad), "V/V", "vdiff"],
                ["|Aᴄₘ|", abs(z.ac), "V/V", "commonDrive"],
                ["|Aᴅᴅ|", abs(z.supply), "V/V", "supplyDrive"],
              ]
            : [
                ["差模", dv[ctx.index], "V", "vdiff"],
                ["共模", cm[ctx.index], "V", "commonDrive"],
                ["电源", dd[ctx.index], "V", "supplyDrive"],
                ["总和", y[ctx.index], "V", "out"],
              ],
      formula: "CMRR = |Aᴅ/Aᴄₘ|　　PSRR = |Aᴅ/Aᴅᴅ|　　vₙ = √∫ Sᵢₙ df",
      terms: {
        Aᴅ: "vdiff",
        Aᴄₘ: "commonDrive",
        Aᴅᴅ: "supplyDrive",
        CMRR: "opImbalance",
        PSRR: "opSupplyG",
        Sᵢₙ: "noiseH",
        vₙ: "noiseH",
      },
      steps: [
        "复用第 7 章的单边谱和分段幂律积分。单管热噪声为 4kTγ/gₘ，闪烁为 K/(CₒₓWL f)，Cₒₓ = 6 fF/µm²。各管视为独立噪声源。",
        "输入对与有源负载按电流噪声折回输入。折叠级加下拉源，两级把第二级除以前级增益再折入。忽略偏置网络、相关噪声及高频噪声增益变化。",
        "差模 Aᴅ 取完整开环传函。有限尾源 rₜ = " +
          r(rej.tailR) +
          "，共模转换取 Aᴅ·失配/(1+2gₘrₜ)。供电按 (gᴅᴅ + sCᴅᴅ) 注入电流，输出乘 Rₒ ∥ 1/(sCₒ)。只计该可调通路。",
        "输入失调不与随机噪声平方相加，按 A₀Vₒₛ 单独显示。检查摆幅用各路相量和加直流偏移，驱动按每端 2πfCₒVₚₖ。",
        "压缩量按 1 − |ΔI|/(gₘ |vᵢd|) 估算。完全转向后用整股尾电流代替 ΔI。这项只检查峰值，未计算谐波谱。",
      ],
      details: () => (
        <Rows
          heads={["噪声源", "类型", "输入 RMS", "方差占比"]}
          rows={n.contributions.map((a) => [
            a.source.device,
            a.source.kind === "thermal" ? "热噪声" : "1/f",
            v(Math.sqrt(a.variance)),
            pct(a.share),
          ])}
        />
      ),
      links: [send("检查压摆", "op-slew"), send("回到工作点", "op-ota")],
      insight:
        "降低输入失调不能降低随机噪声。抑制比也取决于干扰从哪个节点耦合进来。",
    };
  },
});
