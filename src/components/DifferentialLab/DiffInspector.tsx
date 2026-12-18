import { useState, type CSSProperties, type ReactNode } from "react";
import { Icon } from "../Icon";
import { fmt, fromLog, toLog } from "../../amplifier/units";
import { stacks } from "../../differential/solver";
import { readings } from "./readings";
import type {
  DiffDesign,
  DiffAnalysis,
  DiffValues,
  CrossLabTarget,
} from "../../differential/types";
import { loads } from "./DiffSidebar";
import { parseEntry } from "../../spectral/interaction";
import { primaryGroups, type Display, type Field, type Group } from "./session";

export function Seg<T extends string>({
  items,
  value,
  set,
}: {
  items: Record<T, string>;
  value: T;
  set: (key: T) => void;
}) {
  return (
    <div className="dx-seg">
      {(Object.keys(items) as T[]).map((k) => (
        <button key={k} aria-pressed={k === value} onClick={() => set(k)}>
          {items[k]}
        </button>
      ))}
    </div>
  );
}
export function Slider({
  label,
  value,
  min,
  max,
  step,
  unit,
  scale,
  log,
  onChange,
  id,
  field,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  unit: string;
  scale: number;
  log: boolean;
  onChange: (n: number) => void;
  id: string;
  field?: Field;
}) {
  const [draft, edit] = useState<string | null>(null),
    n = value * scale;
  const [error, warn] = useState(false);
  const parsed =
    draft === null ? n : field ? readNumber(draft, unit) : Number(draft);
  const valid = Number.isFinite(parsed) && parsed >= min && parsed <= max;
  const ratio = Math.min(
    1,
    Math.max(0, log ? toLog(n, min, max) : (n - min) / (max - min)),
  );
  const change = (v: number) =>
    onChange(Math.max(min, Math.min(v, max)) / scale);
  return (
    <div className="dx-slider" data-knob={id} data-field={field}>
      <div>
        <label htmlFor={"dx-" + id}>{label}</label>
        <input
          aria-label={label + " 精确值"}
          title={
            field
              ? min + " – " + max + " " + unit + "，可输入带单位的数值"
              : undefined
          }
          aria-invalid={error || undefined}
          data-editing={field && draft !== null ? "true" : undefined}
          inputMode="decimal"
          value={draft ?? (isFinite(n) ? Number(n.toPrecision(5)) : "∞")}
          onFocus={(ev) => ev.currentTarget.select()}
          onChange={(ev) => {
            warn(false);
            edit(ev.target.value);
          }}
          onKeyDown={(ev) => {
            if (ev.key === "Enter") {
              if (field && draft !== null && !valid) {
                warn(true);
                ev.currentTarget.select();
              } else ev.currentTarget.blur();
            }
            if (ev.key === "Escape") {
              edit(null);
              warn(false);
            }
          }}
          onBlur={() => {
            if (draft?.trim() && (field ? valid : isFinite(parsed)))
              change(parsed);
            edit(null);
            warn(false);
          }}
        />
        <small>{unit}</small>
      </div>
      {error && (
        <small role="alert">
          请输入 {min} 至 {max} {unit}
        </small>
      )}
      <input
        id={"dx-" + id}
        type="range"
        min={log ? 0 : min}
        max={log ? 1000 : max}
        step={log ? 1 : step}
        value={log ? Math.round(ratio * 1000) : Math.max(min, Math.min(n, max))}
        style={{ "--fill": ratio * 100 + "%" } as CSSProperties}
        onChange={(ev) => {
          const x = +ev.target.value;
          change(log ? Number(fromLog(x / 1000, min, max).toPrecision(4)) : x);
        }}
      />
    </div>
  );
}

function readNumber(s: string, unit: string) {
  const si: Record<string, [string, number]> = {
    mV: ["V", 1e3],
    V: ["V", 1],
    mS: ["S", 1e3],
    kΩ: ["Ω", 1e-3],
    Ω: ["Ω", 1],
    µA: ["A", 1e6],
    fF: ["F", 1e15],
    MHz: ["Hz", 1e-6],
    µm: ["m", 1e6],
  };
  const str = s.trim().replace("−", "-").replace(/μ/g, "µ");
  const conversion = si[unit];
  if (conversion)
    return Number(
      (parseEntry(str, conversion[0], unit) * conversion[1]).toPrecision(14),
    );
  const raw =
    unit && str.endsWith(unit) ? str.slice(0, -unit.length).trim() : str;
  return raw ? Number(raw) : NaN;
}

export function DiffInspector({
  d,
  a,
  set,
  save,
  saved,
  compare,
  device,
  go,
  tab,
  display,
  show,
  jump,
  active,
  canvas,
}: {
  d: DiffDesign;
  a: DiffAnalysis;
  set: (n: DiffDesign) => void;
  save: (k: number) => void;
  saved: (DiffDesign | null)[];
  compare: () => void;
  device: CrossLabTarget;
  go: (t: CrossLabTarget) => void;
  tab: string;
  display: Display;
  show: (p: Partial<Display>) => void;
  jump: (k: Field) => void;
  active?: Field;
  canvas: () => void;
}) {
  const { input, groups } = display;
  const { values: v, patches: p, experiment: id } = d,
    { eff: e, point: t, linear: l } = a;
  const gil = id === "gilbert",
    cas = id === "cascode",
    small = d.paramMode === "small-signal";
  const put = (values: Partial<DiffValues>) =>
    set({ ...d, values: { ...v, ...values } });
  function knob(
    k: keyof DiffValues,
    label: string,
    min: number,
    max: number,
    step: number,
    unit = "",
    scale = 1,
    log = false,
    x = v[k],
    apply?: (n: number) => void,
  ) {
    return (
      <Slider
        key={k + label}
        id={k + (apply ? "-derived" : "")}
        field={apply ? (k === "vcm" ? "vin1" : "vin2") : k}
        label={label}
        value={x}
        min={
          Number.isFinite(x) && (!log || x > 0) ? Math.min(min, x * scale) : min
        }
        max={Number.isFinite(x) ? Math.max(max, x * scale) : max}
        step={step}
        unit={unit}
        scale={scale}
        log={log}
        onChange={apply ?? ((n) => put({ [k]: n }))}
      />
    );
  }
  const ohm = (k: keyof DiffValues, label: string, max = 2000) =>
    knob(k, label, 0.1, max, 0.1, "kΩ", 0.001, true);
  const mS = (k: keyof DiffValues, label: string) =>
    knob(k, label, 0.01, 8, 0.01, "mS", 1000);
  const vd = Math.round(
    Math.max(0.45, Math.abs(v.vdiff), l.vdiffMaxFull * 1.2) * 1000,
  );

  const { title, items } = readings(d, a, tab);
  const primary = primaryGroups(d, tab);
  const panels: Partial<Record<Group, [string, ReactNode]>> = {};
  if (!gil)
    panels.input = [
      "输入电压",
      <>
        <button
          className="dx-swap"
          onClick={() => show({ input: input === "both" ? "legs" : "both" })}
        >
          {input === "both" ? "调 Vin1 / Vin2" : "调 VCM / Vdiff"} ⇄
        </button>
        {input === "both" ? (
          <>
            {knob("vdiff", "差模 Vdiff", -vd, vd, 1, "mV", 1000)}
            {knob("vcm", "共模 VCM", 0, Math.max(2, v.vdd), 0.005, "V")}
          </>
        ) : (
          <>
            {knob(
              "vcm",
              "左输入 Vin1",
              -0.5,
              4,
              0.005,
              "V",
              1,
              false,
              t.vin1,
              (n) => put({ vcm: (n + t.vin2) / 2, vdiff: n - t.vin2 }),
            )}
            {knob(
              "vdiff",
              "右输入 Vin2",
              -0.5,
              4,
              0.005,
              "V",
              1,
              false,
              t.vin2,
              (n) => put({ vcm: (t.vin1 + n) / 2, vdiff: t.vin1 - n }),
            )}
            <div className="dx-note">
              VCM {fmt(v.vcm, "V")} · Vdiff {fmt(v.vdiff, "V")}
            </div>
          </>
        )}
      </>,
    ];
  if (!p.pseudoDiff || d.load === "resistor")
    panels.bias = [
      "偏置与负载",
      <>
        {" "}
        {!p.pseudoDiff && knob("iss", "尾电流 ISS", 10, 1000, 1, "µA", 1e6)}
        {d.load === "resistor" &&
          knob("rd", "负载 RD₁", 0.1, 20, 0.1, "kΩ", 0.001)}
      </>,
    ];
  if (p.rs)
    panels.degeneration = [
      "源极退化",
      <>
        {" "}
        {knob("rs", "退化 RS", 0, 5000, 10, "Ω")}
        <Seg
          items={{ classic: "每侧 RS", "split-tail": "双尾源 · 2RS" }}
          value={d.degenTopo}
          set={(degenTopo) => set({ ...d, degenTopo })}
        />
      </>,
    ];
  if ((p.rss && !p.pseudoDiff) || p.cp || tab === "频响")
    panels.tail = [
      "尾节点",
      <>
        {p.rss && !p.pseudoDiff && ohm("rss", "尾阻 RSS", 10000)}
        {p.cp && knob("cp", "尾电容 CP", 0, 1500, 5, "fF", 1e15)}
        {(p.cp || tab === "频响") &&
          knob("freqHz", "观察频率", 0.01, 10000, 0.01, "MHz", 1e-6, true)}
      </>,
    ];
  if (p.mismatch)
    panels.mismatch = [
      "失配",
      <>
        {" "}
        {d.load === "resistor" &&
          knob("deltaRdPct", "ΔRD / RD₁", -60, 60, 0.1, "%")}
        {knob("deltaGmPct", "Δgₘ 独立微调", -60, 60, 0.1, "%")}
        {p.clm && knob("deltaRoPct", "Δrₒ / rₒ", -60, 60, 0.1, "%")}
        {knob("deltaVthMv", "VTH₁ − VTH₂", -80, 80, 0.1, "mV")}
        {!small && knob("deltaWlPct", "Δ(W/L) / (W/L)", -60, 60, 0.1, "%")}
        <div className="dx-note">
          RD₂ {fmt(e.rd2, "Ω")} · gₘ₁ {fmt(e.gm1, "S")} · gₘ₂ {fmt(e.gm2, "S")}
          <br />
          rₒ₁ {fmt(e.ro1, "Ω")} · rₒ₂ {fmt(e.ro2, "Ω")}
          <br />
          VTH₁ {fmt(e.vth1, "V")} · VTH₂ {fmt(e.vth2, "V")}
        </div>
        <Seg
          items={{
            differential: "全差分 CMRR",
            "single-ended": "单端 · 左",
          }}
          value={d.cmrrMode}
          set={(cmrrMode) => set({ ...d, cmrrMode })}
        />
      </>,
    ];
  if (gil) {
    panels.gilbert = [
      "下层电流分配",
      <>
        {" "}
        <Seg
          items={{ differential: "差分控制", manual: "手动分配" }}
          value={d.gilbertMode}
          set={(gilbertMode) => set({ ...d, gilbertMode })}
        />
        {d.gilbertMode === "manual"
          ? knob("gilbertRatio", "A 支路占比", 0, 100, 1, "%", 100)
          : knob("gilbertVctrl", "控制电压 Vctrl", -600, 600, 1, "mV", 1000)}
      </>,
    ];
    panels.multiplier = [
      "乘法激励",
      <>
        {knob("gilbertVinAmp", "信号振幅", 0, 300, 1, "mV", 1000)}
        {knob("gilbertVctrlAmp", "控制振幅", 0, 400, 1, "mV", 1000)}
      </>,
    ];
  }
  if ((!cas && !gil && id !== "vga" && !p.pseudoDiff) || d.load !== "resistor")
    panels.load = [
      "漏极负载",
      <>
        {!cas && !gil && id !== "vga" && !p.pseudoDiff && (
          <>
            <Seg
              items={loads}
              value={d.load}
              set={(load) => set({ ...d, load })}
            />
          </>
        )}
        {d.load !== "resistor" && (
          <>
            {d.load === "hybrid" &&
              knob("alpha", "恒流分担 α", 0, 100, 1, "%", 100)}
            {mS("gmP", "PMOS gₘ @ ISS/2")}
            {ohm("roP", "PMOS rₒ")}
            {stacks(d).biased
              ? knob("vBias", "目标输出共模", 0, v.vdd, 0.01, "V")
              : knob("vtP", "|VTH,P|", 0.2, 1, 0.01, "V")}
          </>
        )}
      </>,
    ];
  if (cas)
    panels.stack = [
      "共源共栅结构",
      <>
        <Seg
          items={{ none: "普通", nmos: "NMOS", pmos: "PMOS", both: "双侧" }}
          value={d.cascodeMode}
          set={(cascodeMode) => set({ ...d, cascodeMode })}
        />
        {stacks(d).n && (
          <>
            {mS("gmCasN", "gₘ₃")}
            {ohm("roCasN", "rₒ₃")}
            {knob("vovCasN", "VOV₃", 0.05, 0.5, 0.005, "V")}
          </>
        )}
        {stacks(d).p && (
          <>
            {mS("gmCasP", "gₘ₅")}
            {ohm("roCasP", "rₒ₅")}
            {knob("vovCasP", "VOV₅", 0.05, 0.5, 0.005, "V")}
          </>
        )}
      </>,
    ];
  if (tab === "波形" || id === "mismatch" || id === "signals")
    panels.wave = [
      "交流激励",
      <>
        <Seg
          items={{
            "pure-dm": "纯差模",
            "pure-cm": "纯共模",
            mixed: "混合",
          }}
          value={d.inputPattern}
          set={(inputPattern) => set({ ...d, inputPattern })}
        />
        {knob("dmSigAmp", "差模振幅", 0, 100, 1, "mV", 1000)}
        <Seg
          items={{ input: "输入端干扰", output: "输出端干扰" }}
          value={d.interference}
          set={(interference) => set({ ...d, interference })}
        />
        {knob("cmNoiseAmp", "相关干扰", 0, 300, 1, "mV", 1000)}
        {knob("randNoiseAmp", "独立噪声峰值", 0, 50, 0.5, "mV", 1000)}
      </>,
    ];
  panels.device = [
    "输入管",
    <>
      <button className="dx-swap" onClick={() => go(device)}>
        Device Lab ↗
      </button>
      {small ? (
        <>
          {mS("gm", "跨导 gₘ")}
          {p.clm && ohm("ro", "输出电阻 rₒ")}
          {p.body && mS("gmb", "衬底跨导 gₘᵦ")}
          <div className="dx-note">用 K = gₘ² / ISS 反推平方律参考曲线。</div>
        </>
      ) : (
        <>
          {knob("wUm", "宽度 W", 0.2, 80, 0.1, "µm")}
          {knob("lUm", "长度 L", 0.18, 4, 0.01, "µm")}
          {knob("muCoxUaV2", "μₙ Cₒₓ", 15, 700, 1, "µA/V²")}
          {p.clm && knob("lambda", "沟道调制 λ", 0, 0.3, 0.005, "V⁻¹")}
          {p.body && knob("gamma", "体效应 γ", 0, 1, 0.01, "√V")}
        </>
      )}
      {p.body && (
        <Seg
          items={{ ground: "衬底接地", source: "衬底接源" }}
          value={d.bodyTie}
          set={(bodyTie) => set({ ...d, bodyTie })}
        />
      )}
      <div className="dx-chips">
        {[
          ["gₘ", fmt(e.gm1, "S")],
          ["VOV", fmt(e.vov0, "V")],
          ["rₒ", fmt(e.ro1, "Ω")],
          ["gₘᵦ", fmt(e.gmb1, "S")],
        ].map(([k, x]) => (
          <button key={k} onClick={() => go(device)}>
            {k} {x} ↗
          </button>
        ))}
      </div>
      {knob("vth0", "阈值 VTH₀", 0.18, 1.1, 0.005, "V")}
    </>,
  ];
  panels.supply = [
    "电源与余量",
    <>
      {!gil &&
        !p.pseudoDiff &&
        knob("vovTail", "尾管 VOV", 0.05, 0.6, 0.005, "V")}
      {knob("vdd", "电源 VDD", 1, 3.3, 0.01, "V")}
      <div className="dx-note">
        功耗估计 {fmt(a.powerW, "W")} · 不计偏置网络
      </div>
    </>,
  ];
  const order = [...new Set([...primary, ...(Object.keys(panels) as Group[])])];
  const summaries: Partial<Record<Group, string>> = {
    input: "ΔV " + fmt(v.vdiff, "V"),
    bias: p.pseudoDiff ? fmt(v.rd, "Ω") : fmt(v.iss, "A"),
    degeneration: fmt(v.rs, "Ω"),
    tail: p.cp ? fmt(v.cp * 1e15) + " fF" : fmt(e.rss, "Ω"),
    mismatch:
      d.load === "resistor"
        ? "ΔRD " + fmt(v.deltaRdPct, "%")
        : "Δgₘ " + fmt(v.deltaGmPct, "%"),
    load: loads[d.load],
    stack: { none: "普通", nmos: "NMOS", pmos: "PMOS", both: "双侧" }[
      d.cascodeMode
    ],
    wave: { "pure-cm": "纯共模", "pure-dm": "纯差模", mixed: "混合" }[
      d.inputPattern
    ],
    device: small ? "gₘ " + fmt(v.gm, "S") : "W/L " + fmt(v.wUm / v.lUm),
    supply: fmt(v.vdd, "V"),
    gilbert:
      d.gilbertMode === "manual"
        ? fmt(v.gilbertRatio * 100, "%")
        : fmt(v.gilbertVctrl, "V"),
    multiplier: fmt(v.gilbertVinAmp, "V"),
  };
  return (
    <aside className="dx-right" aria-label="差分参数">
      <div className="dx-metrics">
        <div className="dx-row">
          <b>{title}</b>
          <small>
            点节点<span>或读数</span>调参
          </small>
          <button className="dx-to-canvas" onClick={canvas}>
            回到电路 ↑
          </button>
        </div>
        <div>
          {items.map(([label, val, key]) => (
            <button
              key={label}
              data-metric={key}
              data-linked={active === key || undefined}
              onClick={() => jump(key)}
              title={"定位影响" + label + "的参数"}
            >
              <small>{label}</small>
              <strong>{val}</strong>
            </button>
          ))}
        </div>
      </div>
      <div className="dx-scroll" key={id} tabIndex={-1}>
        {!gil && id !== "vga" && (
          <Seg
            items={{ device: "器件模式", "small-signal": "小信号模式" }}
            value={d.paramMode}
            set={(paramMode) => set({ ...d, paramMode })}
          />
        )}
        {order.map((key) => {
          const panel = panels[key];
          if (!panel) return null;
          const open = groups[key] ?? primary.includes(key);
          return (
            <section className="dx-group" key={key} data-dx-group={key}>
              <button
                type="button"
                className="dx-fold"
                aria-expanded={open}
                aria-controls={"pair-" + key}
                onClick={() => show({ groups: { ...groups, [key]: !open } })}
              >
                <Icon name={open ? "chevron" : "right"} size={13} />
                {panel[0]}
                {!open && <small>{summaries[key]}</small>}
              </button>
              <div id={"pair-" + key} hidden={!open}>
                {panel[1]}
              </div>
            </section>
          );
        })}
      </div>
      <div className="dx-designs">
        <div className="dx-save">
          {["A", "B"].map((k, i) => (
            <button
              key={k}
              onClick={() => save(i)}
              title={(saved[i] ? "用当前参数更新 " : "保存当前参数至 ") + k}
            >
              <Icon name={saved[i] ? "check" : "save"} size={13} />
              {saved[i] ? "已存 " : "保存 "}
              {k}
            </button>
          ))}
        </div>
        <button
          className="dx-compare"
          onClick={compare}
          title="查看对比、加载 A / B 或选择预设"
        >
          <Icon name="panel" size={14} />
          设计对比 <small>A / B</small>
        </button>
      </div>
    </aside>
  );
}
