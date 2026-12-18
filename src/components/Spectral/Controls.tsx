import { useState, useRef, useEffect } from "react";
import { eng as E } from "../../spectral/math";
import type { Params, FrequencyPatch } from "../../spectral/frequency";
import { matrixUnits } from "../../spectral/views";
import {
  editingValue,
  parseEntry,
  sliderValue,
  thumb,
} from "../../spectral/interaction";
import { explainLabel } from "./guide";
import { Icon } from "../Icon";
export const choices: Record<string, string[]> = {
  high: ["取样", "低通", "高通"],
  method: ["分析", "精确 KCL", "Miller", "主极点"],
  approx: ["分析", "精确 KCL", "三极点"],
  asym: ["渐近线", "关闭", "叠加"],
  flickerOn: ["噪声源", "仅热噪声", "叠加 1/f"],
  pink: ["频谱", "白噪声", "1/f"],
  norton: ["模型", "戴维南", "诺顿"],
  bias: ["偏置", "直接 gₘ", "ID / Vov"],
  full: ["网络", "教材", "节点求解"],
  amp: ["拓扑", "电阻 CS", "有源 CS", "互补 CS", "跟随器", "共栅", "Cascode"],
  sign: ["符号", "负反馈", "正反馈"],
  multi: ["前向", "单极点", "双极点"],
  dynamic: ["返回", "常数 β", "低通 β"],
  virtual: ["接法", "缓冲", "同相", "反相"],
  sense: ["输出检测", "电压 V", "电流 I"],
  ret: ["输入返回", "电压 V", "电流 I"],
  inv: ["接法", "同相", "反相"],
  broken: ["环路", "闭合", "断开"],
  injection: ["注入", "电压", "电流"],
  basis: ["输入矩阵", "Z", "Y", "H", "G"],
  form: ["转换为", "Z", "Y", "H", "G"],
  test: ["置零", "第二变量", "第一变量"],
};
type Spec = [string, string, number, number, number?];
const names: Record<string, string> = {
  gm: "gₘ",
  gm2: "gₘ₂",
  gmb: "gₘᵦ",
  ro: "rₒ",
  ro2: "rₒ₂",
  rs: "RS",
  rd: "RD",
  gs: "Cgs",
  gd: "Cgd",
  cl: "CL",
  dbCap: "Cdb",
  sb: "Csb",
  cf: "CF",
  cp: "Cp",
  rss: "Rss",
  rb: "RB",
  cb: "CB",
  cs: "Cs",
  zs: "Rs",
  rin: "Zin",
  rout: "Zout",
  rf: "RF",
  c1: "C₁",
  c2: "C₂",
  g22: "g₂₂",
  g11: "g₁₁",
  fp: "fp₁",
  fp2: "fp₂",
  fb: "fβ",
  fs: "fs",
  corner: "fc",
  low: "fL",
  highF: "fH",
};
const specs: Record<string, Spec> = {
  gain: ["A₀ / K", "", -100, 100, 0.1],
  local: ["局部 Aᵥ", "", -50, 1, 0.01],
  mis: ["ΔRD / RD", "", -0.3, 0.3, 0.001],
  stages: ["级数 N", "", 1, 6, 1],
  temp: ["T", "K", 100, 500, 1],
  gamma: ["γ", "", 0.1, 3, 0.01],
  seed: ["随机种子", "", 1, 9999, 1],
  sigma: ["单源 RMS", "V", 1e-7, 0.1],
  rho: ["相关系数 ρ", "", -1, 1, 0.01],
  sample: ["采样时间", "s", 1e-12, 1e-3],
  w: ["W", "m", 0.1e-6, 1e-3],
  l: ["L", "m", 0.05e-6, 20e-6],
  K: ["K", "", 1e-29, 1e-21],
  cox: ["Cox", "F/m²", 0.0001, 0.05],
  id: ["ID", "A", 1e-6, 0.01],
  ov: ["Vov", "V", 0.05, 0.6, 0.001],
  vdd: ["VDD", "V", 0.8, 5, 0.01],
  inoise: ["iₙ", "A/√Hz", 1e-15, 1e-9],
  ratio: ["镜像比 N", "", 0.1, 20, 0.1],
  vid: ["vid", "V", -0.05, 0.05, 0.0005],
  m: ["比例 m", "", 0.1, 10],
  a: ["A₀", "V/V", 0.1, 1e5],
  b: ["β", "", 0, 1, 0.001],
  x: ["输入 X", "V", 1e-5, 5],
  rail: ["Vmax", "V", 0.1, 5, 0.01],
  dt: ["ΔT", "K", -100, 100, 1],
  tail: ["gₘ · 尾管", "S", 0, 0.01, 0.00001],
  sig: ["信号 RMS", "V", 1e-9, 10],
  budget: ["输出预算", "V", 1e-10, 1],
  hz: ["f₀", "Hz", 1, 1e12],
  zeta: ["阻尼比 ζ", "", 0.01, 0.999, 0.001],
};
export function spec(k: string, p: Params, id: string): Spec {
  const passive = ["rc", "resistor", "ktc", "enbw", "psd"].includes(id);
  const n =
      passive && k === "rd"
        ? "电阻 R"
        : passive && k === "cl"
          ? "电容 C"
          : (names[k] ?? k),
    top = id === "topology",
    v = top && p.ret,
    i = top && p.sense;
  if (top && k === "a") {
    if (i && !v) return ["Gₘ", "S", 1e-6, 0.2];
    if (!i && v) return ["R₀", "Ω", 1, 1e7];
    if (i && v) return ["Aᵢ", "A/A", 0.1, 1e5];
  }
  if (top && k === "b") {
    if (i && !v) return ["RF", "Ω", 1, 1e6];
    if (!i && v) return ["Gᵦ", "S", 1e-8, 0.1];
  }
  if (k === "x" && (v || (id === "breaking" && p.injection)))
    return ["输入 X", "A", 1e-9, 0.01];
  if (k === "a" && id === "linearity") return ["A₀", "V/V", 1, 100];
  if (k === "a" && id === "breaking" && p.injection)
    return ["A₀", "A/A", 0.1, 1e5];
  if ((k === "sig" || k === "budget") && id === "mirrorNoise")
    return [specs[k][0], "A", 1e-14, 0.1];
  if (/^m[12][12]$/.test(k))
    return [
      k,
      matrixUnits(p.basis)[["m11", "m12", "m21", "m22"].indexOf(k)],
      -1e6,
      1e6,
      0.00001,
    ];
  if (id === "mos" && k === "id") return ["ID", "A", 1e-9, 0.1];
  if (id === "mos" && k === "gm") return ["gₘ", "S", 1e-9, 4];
  if (specs[k]) return specs[k];
  if (["proc", "dg", "dr", "dbeta"].includes(k))
    return [
      (
        {
          proc: "工艺",
          dg: "Δgₘ / gₘ",
          dr: "Δrₒ / rₒ",
          dbeta: "Δβ / β",
        } as Record<string, string>
      )[k],
      "",
      -0.8,
      0.8,
      0.01,
    ];
  if ("fp fp2 fb fs corner low highF".split(" ").includes(k))
    return [
      n,
      "Hz",
      k === "low" ? 0 : k === "fs" ? 1e3 : 1,
      k === "low" ? 1e7 : k === "fs" ? 1e6 : 1e12,
    ];
  if ("gm gm2 gmb g11".split(" ").includes(k))
    return [n, "S", k === "gmb" || k === "g11" ? 0 : 1e-6, 0.1];
  if ("cl gs gd dbCap sb cf cp cb cs c1 c2".split(" ").includes(k))
    return [
      n,
      "F",
      ["gd", "gs", "cp", "cb", "cs", "sb", "dbCap"].includes(k) ? 0 : 1e-15,
      1e-9,
    ];
  return [n, "Ω", ["rs", "rb", "rf", "g22"].includes(k) ? 0 : 1, 1e8];
}
export function Slider({
  k,
  p,
  id,
  on,
  focus,
}: {
  k: string;
  p: Params;
  id: string;
  on: (k: string, v: number) => void;
  focus?: (s: string) => void;
}) {
  const [editing, edit] = useState(false),
    [draft, type] = useState(""),
    [error, invalid] = useState(""),
    input = useRef<HTMLInputElement>(null),
    v = p[k],
    opt = choices[k];
  useEffect(() => {
    if (editing) input.current?.select();
  }, [editing]);
  if (opt)
    return (
      <div className="sp-choice" data-control={k}>
        <span>{opt[0]}</span>
        {opt.length > 5 ? (
          <select
            aria-label={opt[0]}
            value={v}
            onChange={(e) => on(k, Number(e.target.value))}
          >
            {opt.slice(1).map((t, i) => (
              <option key={t} value={i}>
                {t}
              </option>
            ))}
          </select>
        ) : (
          <div>
            {opt.slice(1).map((t, i) => (
              <button key={t} aria-pressed={i === v} onClick={() => on(k, i)}>
                {t}
              </button>
            ))}
          </div>
        )}
      </div>
    );

  const [name, u, min, max, step] = spec(k, p, id);
  const x = Math.min(1, Math.max(0, thumb(v, min, max, step)));
  const { shown } = editingValue(v, u);
  const range = E(min, u) + " – " + E(max, u);
  function entry() {
    type(editingValue(v, u).draft);
    invalid("");
    edit(true);
  }
  function commit(blur = false) {
    if (!editing) return;
    const w = parseEntry(draft, u, shown);
    if (
      !Number.isFinite(w) ||
      w < min ||
      w > max ||
      (step === 1 && !Number.isInteger(w))
    ) {
      invalid("请输入" + (step === 1 ? "整数 " : " ") + range);
      if (blur) edit(false);
      else input.current?.select();
      return;
    }
    if (draft !== editingValue(v, u).draft) on(k, w);
    invalid("");
    edit(false);
  }
  const node = ["rs", "gs", "gd", "gm", "w", "l"].includes(k)
    ? id === "cg"
      ? "S"
      : "G"
    : k === "cp" || k === "rss"
      ? "P"
      : k === "cf"
        ? "F"
        : k === "gm2" && id === "cas"
          ? "X"
          : "Y";
  function nudge(direction: number, fast: boolean) {
    const increment =
      min === -1e6
        ? Math.max(
            0.000001,
            10 ** (Math.floor(Math.log10(Math.abs(v) || 0.01)) - 2),
          )
        : (step ??
          (v ? 10 ** (Math.floor(Math.log10(Math.abs(v))) - 2) : max * 1e-7));
    const n = v + direction * (fast ? 10 : 1) * increment;
    on(k, Math.min(max, Math.max(min, Number(n.toPrecision(10)))));
    invalid("");
  }
  return (
    <div
      className="sp-slider"
      data-control={k}
      onPointerEnter={() => focus?.(node)}
      onPointerLeave={() => focus?.("")}
    >
      <div>
        <span>{explainLabel(id, k, name)}</span>
        {editing ? (
          <label>
            <input
              ref={input}
              autoFocus
              autoComplete="off"
              aria-invalid={!!error}
              aria-label={name + " 精确值"}
              type="text"
              spellCheck={false}
              value={draft}
              onChange={(e) => {
                type(e.target.value);
                invalid("");
              }}
              onBlur={() => commit(true)}
              onKeyDown={(e) => {
                if (e.nativeEvent.isComposing) return;
                if (e.key === "Enter") {
                  e.preventDefault();
                  commit();
                }
                if (e.key === "Escape") {
                  e.stopPropagation();
                  edit(false);
                  invalid("");
                }
              }}
            />
            {shown}
          </label>
        ) : (
          <button title={"输入数值或带单位的数值 · " + range} onClick={entry}>
            {E(v, u)}
          </button>
        )}
      </div>
      {error && (
        <small className="sp-invalid" role="alert">
          {error}
        </small>
      )}
      <input
        aria-label={name}
        aria-valuetext={E(v, u, 7)}
        title={range + " · 方向键微调，Shift 加速"}
        type="range"
        min={0}
        max={1}
        step="any"
        value={x}
        style={{
          background:
            "linear-gradient(to right,#5e9fd7 " +
            x * 100 +
            "%,#263849 " +
            x * 100 +
            "%) center / 100% 3px no-repeat",
        }}
        onKeyDown={(e) => {
          if (
            ["ArrowRight", "ArrowUp", "ArrowLeft", "ArrowDown"].includes(e.key)
          ) {
            e.preventDefault();
            nudge(
              ["ArrowRight", "ArrowUp"].includes(e.key) ? 1 : -1,
              e.shiftKey,
            );
          } else if (e.key === "Enter") {
            e.preventDefault();
            entry();
          }
        }}
        onChange={(e) => {
          invalid("");
          on(k, sliderValue(Number(e.target.value), min, max, step));
        }}
      />
    </div>
  );
}
export function PatchEditor({
  ps,
  change,
  i,
  select,
}: {
  ps: FrequencyPatch[];
  change: (v: FrequencyPatch[], i: number, drag?: boolean) => void;
  i: number;
  select: (i: number) => void;
}) {
  const z = ps[i],
    apply = (patch: Partial<FrequencyPatch>) =>
      change(
        ps.map((a, j) => (i === j ? { ...a, ...patch } : a)),
        i,
        "hz" in patch || "zeta" in patch,
      );
  const list = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = list.current?.children[i] as HTMLElement | undefined;
    if (el && list.current) {
      const y = el.offsetTop;
      if (
        y < list.current.scrollTop ||
        y + el.offsetHeight > list.current.scrollTop + list.current.clientHeight
      )
        list.current.scrollTop = y;
    }
  }, [i, ps.length]);
  function add(pole: boolean) {
    change([...ps, { pole, right: false, hz: 1e5 }], ps.length);
  }
  return (
    <section>
      <div className="sp-tools">
        <h3>PATCHES</h3>
        <button onClick={() => add(true)}>＋ 极点</button>
        <button onClick={() => add(false)}>＋ 零点</button>
      </div>
      <div className="sp-list" ref={list}>
        {ps.map((a, j) => (
          <div key={j}>
            <button aria-pressed={i === j} onClick={() => select(j)}>
              <b>
                {a.pole ? "×" : "○"} {a.pole ? "P" : "Z"}
                {j + 1}
              </b>
              <span>
                {a.origin
                  ? "原点"
                  : (a.right ? "RHP" : "LHP") + (a.pair ? " ×2" : "")}
              </span>
              {E(a.hz, "Hz")}
            </button>
            <button
              aria-label={"移除补丁 " + (j + 1)}
              onClick={() => {
                change(
                  ps.filter((_, n) => n !== j),
                  Math.max(0, Math.min(ps.length - 2, i - (j < i ? 1 : 0))),
                );
              }}
            >
              <Icon name="close" size={12} />
            </button>
          </div>
        ))}
      </div>
      {z && (
        <>
          <div className="sp-buttons">
            {["LHP", "RHP", "原点"].map((t, j) => (
              <button
                key={t}
                aria-pressed={j === (z.origin ? 2 : +z.right)}
                onClick={() =>
                  apply({
                    origin: j === 2,
                    right: j === 1,
                    pair: j !== 2 && z.pair,
                  })
                }
              >
                {t}
              </button>
            ))}
            {!z.origin && (
              <button
                aria-pressed={!!z.pair}
                onClick={() => apply({ pair: !z.pair })}
              >
                共轭
              </button>
            )}
          </div>
          {(z.pair ? ["hz", "zeta"] : ["hz"]).map((k) => (
            <Slider
              key={i + k}
              id="pz"
              k={k}
              p={{ hz: z.hz, zeta: z.zeta ?? 0.5 }}
              on={(k, v) => apply({ [k]: v })}
            />
          ))}
        </>
      )}
    </section>
  );
}
