import type { FrequencyPatch } from "../../spectral/frequency";
import type { Design } from "../../spectral/interaction";
import type { Result } from "../../spectral/catalog";
import { topology } from "../../spectral/feedback";
import { patchSweep, rc } from "../../spectral/frequency";
import { eng as E, abs, at } from "../../spectral/math";
import { Bar, type Action } from "./Bar";
import {
  poleFrequency,
  changePorts,
  scaleArea,
  factorsForPreset,
} from "./operations";
import { choices } from "../Spectral/Controls";

function matchesPreset(ps: FrequencyPatch[], sel: number, key: string) {
  const preset = factorsForPreset(ps, sel, key);
  return (
    ps.length === preset.length &&
    preset.every((z, i) => {
      const f = ps[i];
      return (
        !f.origin &&
        z.pole === f.pole &&
        z.right === f.right &&
        z.hz === f.hz &&
        !!z.pair === !!f.pair &&
        (!z.pair || z.zeta === f.zeta)
      );
    })
  );
}

export function SpectralActions({
  id,
  d,
  r,
  point,
  factor,
  setFactor,
  change,
  apply,
  selectPlot,
  locate,
}: {
  locate: (key: string, plot: string) => void;
  id: string;
  d: Design;
  r: Result;
  point: number;
  factor?: number;
  setFactor: (ratio: number) => void;
  change: (k: string, v: number) => void;
  apply: (n: Design) => void;
  selectPlot: (name: string) => void;
}) {
  const { p, ps, sel } = d;
  const metric = (s: string) => r.metrics.find((t) => t[0] === s)?.[1] ?? "—";
  const bar = (
    key: string,
    plot: string,
    hint: string,
    actions: Action[],
    reading?: string,
  ) => (
    <Bar
      {...{ hint, actions, reading }}
      start={{ key, plot, run: () => locate(key, plot) }}
    />
  );
  const knob = (
    k: string,
    values: number[],
    labels?: string[],
    unit = "",
  ): Action[] =>
    values.map((v, i) => [
      labels?.[i] ?? E(v, unit),
      () => change(k, v),
      Math.abs(p[k] - v) < Math.max(1e-16, Math.abs(v) * 1e-9),
    ]);
  const caps = knob("cl", [1e-12, 10e-12, 100e-12], undefined, "F");
  const ohms = knob("rd", [1e3, 1e4, 1e5], undefined, "Ω");
  const beta = knob("b", [0, 0.1, 0.25], ["断开", "β = 10%", "β = 25%"]);
  const area: Action[] = [0.5, 2].map((k) => [
    k === 2 ? "W、L 各 ×2" : "W、L 各 ÷2",
    () => {
      const n = scaleArea(d, k);
      if (n) apply(n);
    },
    undefined,
    !scaleArea(d, k),
  ]);
  switch (id) {
    case "rc": {
      const f = poleFrequency(d);
      const where = point / f;
      return bar(
        "cl",
        "Bode",
        Math.abs(where - 1) < 1e-5
          ? "调[电容]，拐点幅值是通带的 1/√2"
          : p.high
            ? "调[电容]，观察低频衰减"
            : "调[电容]，观察高频衰减",
        [0.1, 1, 10].map((v, i) => [
          ["0.1 fc", "拐点 fc", "10 fc"][i],
          () => setFactor(v),
          factor === v,
        ]),
        "fc = " +
          E(f, "Hz") +
          "   ·   |H| = " +
          E(abs(at(rc(p.rd, p.cl, !!p.high), point)), "", 4),
      );
    }
    case "pz": {
      const b = patchSweep([point], p.gain, ps);
      return bar(
        ps.length ? "hz" : "gain",
        "合成响应",
        ps[sel]?.origin
          ? "改变[参考频率]，观察原点项的增益尺度"
          : ps.length === 2 &&
              ps[0].hz === ps[1].hz &&
              ps[0].pole &&
              !ps[0].right &&
              !ps[1].pole &&
              !ps.some((z) => z.pair || z.origin)
            ? ps[1].right
              ? "两项[频率]相同，幅值不变，仍有相移"
              : "两项[频率]相同，零极点完全相消"
            : ps.length
              ? "拖动[补丁频率]，观察幅值与相位"
              : "调[增益]，再加一个极点或零点",
        ["单极点", "双极点", "同频相消", "全通", "共轭极点"].map((k) => [
          k,
          () => apply({ ...d, ps: factorsForPreset(ps, sel, k), sel: 0 }),
          matchesPreset(ps, sel, k),
        ]),
        E(b.mag[0], "dB", 3) + " · " + E(b.angle[0], "°", 3),
      );
    }
    case "miller":
      return bar(
        "local",
        "等效电容",
        "改变[局部增益]，比较输入等效电容",
        knob("local", [-10, 0.9, -1], ["共源 −10", "跟随 +0.9", "叠接 −1"]),
        "Cᵢ = " + metric("Ci · DC"),
      );
    case "cs":
      return bar(
        "gd",
        "Bode",
        "改变[栅漏电容]，看带宽和右半平面零点",
        knob("gd", [0, 40e-15, 160e-15], ["无 Cgd", "40 fF", "160 fF"]),
      );
    case "sf":
      return bar(
        "rs",
        "阻抗 · dBΩ",
        "把[信号源电阻]调到 1/gₘ，观察输出阻抗",
        [0.5, 1, 2].map((n) => [
          (n === 1 ? "1" : String(n)) + "/gₘ",
          () => {
            change("rs", n / p.gm);
            selectPlot("阻抗");
          },
          Math.abs(p.rs * p.gm - n) < 1e-8,
          n / p.gm > 1e8,
        ]),
      );
    case "cg":
      return bar(
        "rs",
        "Bode",
        "改变[源端电阻]，比较输入和输出极点",
        knob("rs", [100, 1000, 1e4], undefined, "Ω"),
      );
    case "cas":
      return bar(
        "gm2",
        "Bode",
        "增大[上管跨导]，观察 X 点与米勒电容",
        knob("gm2", [0.0005, 0.002, 0.008], undefined, "S"),
        "Cᵢ ≈ " + metric("Ci · Cas"),
      );
    case "diff":
      return bar(
        "mis",
        "CMRR",
        "改变[负载失配]，观察高频共模抑制",
        knob("mis", [0, 0.01, 0.05], ["匹配", "1%", "5%"]),
      );
    case "ota":
      return bar(
        "cf",
        "Bode",
        "改变[镜像节点电容]，观察慢路径",
        knob("cf", [50e-15, 150e-15, 1e-12], undefined, "F"),
      );
    case "gbw":
      return bar(
        "stages",
        "Bode",
        "增加[级联级数]，看总带宽如何变化",
        knob("stages", [1, 2, 3, 4], ["一级", "两级", "三级", "四级"]),
      );
    case "resistor":
      return bar(
        "rd",
        "ASD",
        "把[电阻]调到四倍，观察电压噪声密度",
        knob("rd", [1000, 4000, 16000], undefined, "Ω"),
        "RMS " + metric("输出 RMS"),
      );
    case "mos":
      if (!p.flickerOn)
        return bar(
          p.bias ? "id" : "gm",
          "PSD · dB",
          p.bias ? "改变[漏极电流]，观察热噪声" : "调[跨导]，再叠加 1/f 噪声",
          [
            ["叠加 1/f 噪声", () => change("flickerOn", 1)],
            ...knob(
              p.bias ? "id" : "gm",
              p.bias ? [50e-6, 200e-6] : [0.001, 0.004],
              undefined,
              p.bias ? "A" : "S",
            ),
          ],
        );
      return bar(
        "w",
        "PSD · dB",
        "增大[沟道宽度]，看 1/f 噪声如何变",
        area,
        E(p.w, "m") + " × " + E(p.l, "m"),
      );
    case "flicker":
      return bar(
        "w",
        "PSD · dB",
        "增大[沟道宽度]，看 1/f 噪声如何变",
        area,
        E(p.w, "m") + " × " + E(p.l, "m"),
      );
    case "ktc":
      return bar(
        "rd",
        "线性面积",
        "改变[电阻]，对比带内与全频 RMS",
        ohms,
        "带内 " + metric("带内解析"),
      );
    case "enbw":
      return bar("cl", "线性面积", "改变[电容]，比较曲线与等面积矩形", caps);
    case "stats":
      return bar(
        "rho",
        "时域",
        "改变[相关系数]，观察两路噪声合成",
        knob("rho", [-1, 0, 1], ["反相关", "不相关", "同相相关"]),
      );
    case "psd":
      return bar(
        "highF",
        "PSD · dB",
        "调整[积分上限]，观察带内总噪声",
        knob("highF", [1e4, 1e6, 1e8], undefined, "Hz"),
      );
    case "refer":
      return bar(
        "zs",
        "输入折算",
        "改变[信号源阻抗]，看电流噪声的影响",
        knob("zs", [100, 1e3, 1e4], undefined, "Ω"),
      );
    case "single":
      return bar(
        "cl",
        "输入折算",
        "调[输出电容]，比较逐频折算和直流折算",
        caps,
        "RMS / |A₀| " + metric("RMS / |A₀|"),
      );
    case "mirrorNoise":
      return bar(
        "ratio",
        "PSD · dB",
        "改变[复制比]，比较参考管与输出管贡献",
        knob("ratio", [1, 2, 4, 8], ["1 ×", "2 ×", "4 ×", "8 ×"]),
      );
    case "pairNoise":
      return bar(
        "mis",
        "PSD · dB",
        "引入[负载偏差]，观察尾源噪声泄漏",
        knob("mis", [0, 0.01, 0.1], ["匹配", "1%", "10%"]),
      );
    case "trade":
      return bar(
        "m",
        "功耗权衡",
        "调[缩放倍数]，比较噪声和功耗",
        knob("m", [0.5, 1, 2, 4], ["½ ×", "1 ×", "2 ×", "4 ×"]),
      );
    case "loop":
      return bar(
        !p.b || p.sign ? "b" : "a",
        "开环 / 闭环",
        !p.b
          ? "[反馈系数]为零，闭环增益等于 A"
          : p.sign
            ? "当前为正反馈，调[反馈系数]时留意稳定性"
            : "调[开环增益 A]，看闭环增益怎样靠近 1/β",
        beta,
        p.sign
          ? "T₀ = " + metric("T₀")
          : "Aβ = " + metric("T₀") + (p.b ? "   ·   1/β = " + E(1 / p.b) : ""),
      );
    case "sensitivity":
      return bar(
        "proc",
        "有限扰动",
        "改变[开环增益偏差]，比较闭环误差",
        knob("proc", [-0.3, 0, 0.3], ["−30%", "无偏差", "+30%"]),
        "D = " + metric("D"),
      );
    case "virtual":
      return bar(
        "a",
        "限幅",
        "提高[开环增益]，看两输入端的电压差",
        knob("a", [10, 100, 1000], ["A = 10", "100", "1000"]),
      );
    case "degen":
      return bar(
        "rs",
        "静态传输",
        "增大[源极电阻]，看反馈如何降低跨导",
        knob("rs", [0, 500, 1500], ["无退化", "500 Ω", "1.5 kΩ"]),
      );
    case "topology":
      return bar(
        "sense",
        "1 V 端口测试",
        "切换[输出检测]，再看输入返回",
        [
          [0, 0],
          [1, 0],
          [0, 1],
          [1, 1],
        ].map(([sense, ret]) => [
          topology(sense, ret),
          () => apply(changePorts(d, sense, ret)),
          sense === p.sense && ret === p.ret,
        ]),
        (p.sense ? "测电流" : "测电压") +
          " → " +
          (p.ret ? "回送电流" : "回送电压"),
      );
    case "capacitive":
      return bar(
        "c2",
        "开环 / 闭环",
        "改变[电容 C₂]，观察反馈系数",
        knob("c2", [1e-12, 4e-12, 9e-12], undefined, "F"),
        "β = " + metric("β"),
      );
    case "breaking":
      return bar("b", "环路增益", "改变[反馈系数]，测量返回信号", beta);
    case "band":
      return bar("b", "开环 / 闭环", "增大[反馈系数]，比较带宽和增益", beta);
    case "linearity":
      return bar("b", "静态传输", "增大[反馈系数]，比较线性范围与失真", beta);
    case "fbNoise":
      return bar(
        "rf",
        "噪声密度",
        "改变[反馈网络电阻]，观察附加热噪声",
        knob("rf", [0, 1e3, 1e4], ["理想", "1 kΩ", "10 kΩ"]),
      );
    case "loading":
      return bar(
        "rin",
        "开环 / 闭环",
        "改变[输入阻抗]，看加载对增益的影响",
        knob("rin", [1e3, 1e4, 1e5], undefined, "Ω"),
      );
    case "two":
      return bar(
        "form",
        "端口测试",
        "切换[输出矩阵]，比较开路和短路条件",
        knob(
          "form",
          [0, 1, 2, 3],
          choices.form.slice(1).map((t) => "转 " + t),
        ),
      );
  }
  return null;
}

export function Factors({
  d,
  probe,
  choose,
}: {
  d: Design;
  probe: number;
  choose: (i: number) => void;
}) {
  return (
    <div className="experiment-factors">
      <span>
        {d.ps.some((v) => v.origin) ? "K" : "A₀"} = {E(d.p.gain)}
      </span>
      {d.ps.map((z, i) => {
        const part = patchSweep([probe], 1, [z]);
        const mag = patchSweep(
          Array.from({ length: 61 }, (_, k) => z.hz * 10 ** ((k - 30) / 15)),
          1,
          [z],
        ).mag;
        const lo = Math.min(...mag),
          hi = Math.max(...mag);
        return (
          <button key={i} aria-pressed={d.sel === i} onClick={() => choose(i)}>
            <b>
              {z.pole ? "P" : "Z"}
              {i + 1}　{z.origin ? "原点" : z.right ? "RHP" : "LHP"}
              {z.pair ? " ×2" : ""}
            </b>
            <svg viewBox="0 0 130 46" role="img" aria-label="幅频贡献">
              <path
                d="M5 42H125M65 4V42"
                stroke="#30465c"
                strokeDasharray="3 3"
              />
              <polyline
                fill="none"
                stroke={z.pole ? "#83baff" : "#eab675"}
                strokeWidth={2}
                points={mag
                  .map((m, k) =>
                    [5 + 2 * k, 42 - (38 * (m - lo)) / (hi - lo || 1)].join(
                      ",",
                    ),
                  )
                  .join(" ")}
              />
            </svg>
            <span>{E(z.hz, "Hz")}</span>
            <small>
              {E(part.mag[0], "dB", 3)} · {E(part.angle[0], "°", 3)}
            </small>
          </button>
        );
      })}
    </div>
  );
}
