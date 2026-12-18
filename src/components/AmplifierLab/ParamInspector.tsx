import { useState, useRef, type ReactNode } from "react";
import { fmt, db, toLog, fromLog } from "../../amplifier/units";
import type {
  Design,
  Values,
  SmallSignalResult,
  FormulaAST,
} from "../../amplifier/types";
import { effective, patches } from "../../amplifier/topologies";
import { deviceLink } from "../../amplifier/deviceLink";
import { labels, units, regionNames } from "../../device/notation";
import {
  range,
  setValue,
  readValue,
  type Variable,
} from "../../device/physics";
import { symbol, MathExpr } from "./FormulaStage";
import { Icon } from "../Icon";

type Field = {
  id: string;
  label: ReactNode;
  value: number;
  min: number;
  max: number;
  unit: string;
  log?: boolean;
  change: (n: number) => void;
  focus?: (k: string) => void;
};
export function Dial({
  id,
  label,
  value,
  min,
  max,
  unit,
  log,
  change,
  focus,
}: Field) {
  const open = value === Infinity,
    [entry, edit] = useState(false),
    [last, remember] = useState(10000);
  const scale = unit === "S" || unit === "A" ? 1000 : 1;
  const u = (scale === 1000 ? "m" : "") + unit;
  const t = open
    ? 1
    : log
      ? value === 0
        ? 0
        : toLog(value, Math.max(1, min), max)
      : (value - min) / (max - min);
  const set = (p: number) => {
    p = Math.max(0, Math.min(1, p));
    change(
      Number(
        (log
          ? p === 0 && !min
            ? 0
            : fromLog(p, Math.max(min, 1), max)
          : min + p * (max - min)
        ).toPrecision(6),
      ),
    );
  };
  const drag = useRef<{ x: number; t: number } | null>(null);
  const precise = () => edit(true);
  return (
    <div
      className="al-dial"
      data-param={id}
      onPointerEnter={() => focus?.(id)}
      onPointerLeave={() => focus?.("")}
    >
      <span>{label}</span>
      <input
        aria-label={id}
        type="range"
        min={0}
        max={1000}
        step={1}
        value={Math.round(t * 1000)}
        onChange={(e) => set(+e.target.value / 1000)}
        style={{
          background:
            "linear-gradient(90deg,var(--tint) " +
            t * 100 +
            "%, #273443 " +
            t * 100 +
            "%)",
        }}
      />
      {entry ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            change(Number(new FormData(e.currentTarget).get("n")) / scale);
            edit(false);
          }}
        >
          <input
            type="number"
            name="n"
            aria-label={"精确输入 " + id}
            autoFocus
            required
            onFocus={(e) => e.target.select()}
            onBlur={() => edit(false)}
            defaultValue={open ? last : value * scale}
            min={min * scale}
            max={max * scale}
            step="any"
            onKeyDown={(e) => {
              if (e.key === "Escape") {
                e.stopPropagation();
                edit(false);
              }
            }}
          />
          {u}
        </form>
      ) : (
        <button
          className="al-number"
          title={"拖动调节 · 双击输入 " + u}
          onDoubleClick={precise}
          onKeyDown={(e) => {
            if (e.key === "Enter") precise();
          }}
          onPointerDown={(e) => {
            drag.current = { x: e.clientX, t };
            e.currentTarget.setPointerCapture(e.pointerId);
          }}
          onPointerMove={(e) => {
            const g = drag.current;
            if (g && e.buttons && Math.abs(e.clientX - g.x) > 1)
              set(g.t + (e.clientX - g.x) / (e.shiftKey ? 1800 : 260));
          }}
          onLostPointerCapture={() => (drag.current = null)}
        >
          {unit === "S" || unit === "A" || unit === "Ω"
            ? fmt(value, unit)
            : fmt(value) + " " + unit}
        </button>
      )}
      {log && (
        <button
          className="al-infty"
          aria-label={id + " 开路"}
          aria-pressed={open}
          onClick={() => {
            if (!open) remember(value);
            change(open ? last : Infinity);
          }}
        >
          ∞
        </button>
      )}
    </div>
  );
}
export function field(
  d: Design,
  k: keyof Values,
  set: (d: Design) => void,
  focus?: (k: string) => void,
) {
  const log = k.startsWith("r"),
    si = k.startsWith("g"),
    curr = k === "id";
  return (
    <Dial
      key={k}
      id={k}
      label={symbol(k, d)}
      value={d.values[k]}
      log={log}
      min={
        log
          ? k === "rs" || k === "rsig"
            ? 0
            : 1
          : si
            ? k === "gmb"
              ? 0
              : 1e-5
            : curr
              ? 0.000001
              : k === "vdd"
                ? 1
                : 0.01
      }
      max={log ? 1e8 : si ? 0.05 : curr ? 0.005 : k === "vdd" ? 5 : 2.5}
      unit={log ? "Ω" : si ? "S" : curr ? "A" : "V"}
      change={(n) => set({ ...d, values: { ...d.values, [k]: n } })}
      focus={focus}
    />
  );
}
export function ParamInspector({
  d,
  set,
  r,
  f,
  focus,
}: {
  d: Design;
  set: (d: Design) => void;
  r: SmallSignalResult;
  f: FormulaAST;
  focus: (k: string) => void;
}) {
  const v = effective(d),
    m = d.topology,
    l = d.load,
    active = patches(d).filter((k) => d.patches[k]);
  const { op } = deviceLink(d);
  const transistor: (keyof Values)[] = ["gm"],
    passive: (keyof Values)[] = [];
  if (m === "cascode" || m === "comp-cs" || l === "diode")
    transistor.push("gm2");
  if (l === "stack") transistor.push("gm3");
  if (active.includes("body") && d.tie === "ground") transistor.push("gmb");
  if (active.includes("ro1")) transistor.push("ro1");
  if (active.includes("ro2") || l === "nmos" || (m === "cg" && l === "pmos"))
    transistor.push("ro2");
  if (m === "cascode" && l !== "resistor") transistor.push("ro3");
  if (l === "stack") transistor.push("ro4");
  if (l === "resistor") passive.push("rd");
  for (const k of ["rs", "rl", "rsig"] as const)
    if (active.includes(k)) passive.push(k);
  const dial = (k: keyof Values) => field(d, k, set, focus);
  return (
    <aside className="al-right">
      <h3>
        <Icon name="pulse" />
        Readouts <span data-ok={r.status === "ok"}>● MNA</span>
      </h3>
      <div className="al-cards">
        <div>
          <span>
            Aᵥ <small>节点增益</small>
          </span>
          <strong>
            {r.status === "unbounded" ? "无界" : fmt(r.avNode)}{" "}
            <small>V/V</small>
          </strong>
          <code>{fmt(db(r.avNode), "dB")}</code>
        </div>
        <div>
          <span>
            Gₘ <small>有效跨导</small>
          </span>
          <strong>{fmt(r.gmEff, "S")}</strong>
          <code title="短路电流取从输出端流向交流地为正">
            −i<sub>sc</sub> / v<sub>in</sub>
          </code>
        </div>
        <div>
          <span>
            Rᵢₙ <small>输入阻抗</small>
          </span>
          <strong>{fmt(r.rin, "Ω")}</strong>
          <code>不含 Rsig</code>
        </div>
        <div>
          <span>
            Rₒᵤₜ <small>输出阻抗</small>
          </span>
          <strong>{fmt(r.rout, "Ω")}</strong>
          <code>断开 RL</code>
        </div>
      </div>
      <div className="al-totals">
        <span>Av,total · 含 Rsig</span>
        <code>{fmt(r.avTotal, "V/V")}</code>
        <span>Rout ∥ RL · 带载</span>
        <code>{fmt(r.routLoaded, "Ω")}</code>
      </div>
      <div className="al-check" data-good={f.applicable}>
        <header>
          近似误差
          <b>
            {f.applicable ? "适用" : "慎用"} · {fmt(f.error, "%")}
          </b>
        </header>
        <div>
          Aᵥ ≈ <MathExpr d={d} e={f.approx} focus={focus} />
        </div>
        <small>{f.condition}</small>
      </div>
      <h3>
        <Icon name="switch" />
        Parameters
      </h3>
      <div className="al-tabs">
        {["Small-Signal", "Device-Linked"].map((k, i) => (
          <button
            key={k}
            aria-label={k + " Mode"}
            aria-pressed={!!i === d.linked}
            onClick={() => set({ ...d, linked: !!i })}
          >
            {k}
          </button>
        ))}
      </div>
      <div className="al-fields">
        {d.linked ? (
          <>
            {(
              [
                "width",
                "length",
                "gate",
                "drain",
                "lambda",
                "gamma",
              ] as Variable[]
            ).map((k) => (
              <Dial
                key={k}
                id={k}
                label={labels(d.device)[k]}
                value={readValue(d.device, k)}
                min={range(d.device, k)[0]}
                max={range(d.device, k)[1]}
                unit={units[k]}
                change={(n) => set({ ...d, device: setValue(d.device, k, n) })}
              />
            ))}
            <div
              className="al-op"
              title="局部工作点。辅助管按同电流配宽，开关独立控制交流项。"
            >
              <b className={op.region !== "saturation" ? "al-warn" : ""}>
                {regionNames[op.region]}
              </b>{" "}
              · VOV {fmt(op.overdrive, "V")} · ID {fmt(op.current, "A")}
              <br />
              {transistor.map((k) => (
                <span key={k}>
                  {symbol(k, d)} {fmt(v[k], k.startsWith("r") ? "Ω" : "S")}　
                </span>
              ))}
              <p>
                {op.region !== "saturation"
                  ? "偏置超出饱和区，余量估计不适用。"
                  : "局部工作点 · 辅助管同电流配宽"}
              </p>
            </div>
          </>
        ) : (
          transistor.map(dial)
        )}
        {passive.map(dial)}
      </div>
      <details>
        <summary>直流假设与余量</summary>
        {(["vdd", "id", "vov", "vov2", "vx"] as const)
          .filter(
            (k) =>
              (k === "vdd" || !d.linked) && (k !== "vx" || m === "cascode"),
          )
          .map(dial)}
        <p>用于静态功耗、摆幅和小信号边界估计。小信号模式下与交流参数独立。</p>
      </details>
      <small className="al-hint">拖动数值 · 双击精确输入 · Shift 微调</small>
    </aside>
  );
}
