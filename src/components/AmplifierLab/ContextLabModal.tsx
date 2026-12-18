import { useState, type ReactNode } from "react";
import { Modal } from "../Modal";
import {
  analyze,
  effective,
  models,
  degeneration,
  casResistance,
  swing,
  loadG,
} from "../../amplifier/topologies";
import { compare, rows, presets, directGain } from "../../amplifier/compare";

import { fmt, fromLog, toLog } from "../../amplifier/units";
import type { Design, Values } from "../../amplifier/types";
import { Dial, field } from "./ParamInspector";

type Props = {
  d: Design;
  saved: Design | null;
  capture: (a: Design) => void;
  set: (d: Design) => void;
  compareMode: boolean;
  close: () => void;
};
function Compare({ d, saved, capture, set, close }: Props) {
  const [choice, choose] = useState(saved ? -1 : 0);
  const item = presets[choice];
  const a = item?.a ?? saved ?? d,
    b = item?.b ?? d,
    A = compare(a, item?.direct),
    B = compare(b);
  return (
    <div className="al-compare">
      <nav>
        <h3>Designs</h3>
        <button
          aria-pressed={choice === -1}
          onClick={() => {
            if (!saved) capture(d);
            choose(-1);
          }}
        >
          我的 A ↔ 当前 B
        </button>
        <button
          onClick={() => {
            capture(d);
            choose(-1);
          }}
        >
          保存当前配置为 A
        </button>
        <h3>Presets · 08</h3>
        {presets.map((p, i) => (
          <button
            data-preset={i}
            key={p.name}
            aria-pressed={choice === i}
            onClick={() => choose(i)}
          >
            <code>0{i + 1}</code>
            {p.name}
          </button>
        ))}
      </nav>
      <div>
        <table>
          <thead>
            <tr>
              <th>对比量</th>
              <th>Design A</th>
              <th>Design B</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((k, i) => (
              <tr key={k}>
                <td>{k}</td>
                <td>{A[i]}</td>
                <td>{B[i]}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p>
          {item?.note ??
            "修改工作台参数即可更新 B。高输出阻抗有利于电压增益和电流源，电压缓冲器通常需要较低输出阻抗。"}
        </p>
        <small>
          偏置功耗按 VDD·ID 估计，摆幅列为上下饱和边界之差，未计入前级。直驱时
          Rin 指负载，Rout 指源内阻。
        </small>
        <div className="al-btns">
          {!item?.direct && (
            <button
              onClick={() => {
                set(a);
                close();
              }}
            >
              载入 A
            </button>
          )}
          <button
            onClick={() => {
              set(b);
              close();
            }}
          >
            载入 B
          </button>
        </div>
      </div>
    </div>
  );
}
function Pair({ items }: { items: [string, ReactNode][] }) {
  return (
    <div className="al-pairs">
      {items.map(([k, v]) => (
        <div key={k}>
          <small>{k}</small>
          <strong>{v}</strong>
        </div>
      ))}
    </div>
  );
}
function Curve({
  a,
  b,
  x,
  labels,
}: {
  a: number[];
  b: number[];
  x: number;
  labels: string[];
}) {
  const values = [...a, ...b]
    .filter((y) => isFinite(y) && y > 0)
    .map((y) => Math.log10(y));
  const low = Math.floor(Math.min(...values, 0)),
    high = Math.max(1, Math.ceil(Math.max(...values)));
  function line(ns: number[], stroke: string) {
    const path = ns
      .map((n, i) =>
        n > 0 && isFinite(n)
          ? (i ? "L" : "M") +
            (55 + (535 * i) / (ns.length - 1)) +
            " " +
            (146 - (127 * (Math.log10(n) - low)) / (high - low))
          : "",
      )
      .join(" ");
    return path.startsWith("M") ? (
      <path d={path} stroke={stroke} fill="none" strokeWidth={2} />
    ) : null;
  }
  return (
    <>
      <div className="al-curves">
        <span>{labels[0]}</span>
        <span>{labels[1]}</span>
        <small>双对数坐标</small>
      </div>
      <svg className="al-plot" viewBox="0 0 620 175">
        {Array.from({ length: high - low + 1 }, (_, i) => {
          const y = 146 - (i * 127) / (high - low);
          return (
            <g key={i}>
              <path d={"M55 " + y + "h535"} stroke="#293441" />
              <text x={46} y={y + 4} textAnchor="end">
                {fmt(10 ** (i + low))}
              </text>
            </g>
          );
        })}
        {[2, 3, 4, 5, 6, 7, 8].map((e, i) => (
          <text key={e} x={55 + (535 * i) / 6} y={166} textAnchor="middle">
            {fmt(10 ** e, "Ω")}
          </text>
        ))}
        {line(a, "#7dbbff")}
        {line(b, "#5ec4d4")}
        {Number.isFinite(x) && (
          <path
            d={"M" + (55 + 535 * Math.max(0, toLog(x, 100, 1e8))) + " 15v132"}
            stroke="#d5a373"
            strokeDasharray="3 4"
          />
        )}
      </svg>
    </>
  );
}
function Experiment({ d, set }: { d: Design; set: (d: Design) => void }) {
  const [out, adjust] = useState(0.8);
  const v = effective(d),
    r = analyze(d),
    p = d.patches;
  const dial = (k: keyof Values) => field(d, k, set);
  const patch = (key: "rs" | "rl" | "rsig") => (
    <button
      aria-pressed={p[key]}
      onClick={() => set({ ...d, patches: { ...p, [key]: !p[key] } })}
    >
      {p[key] ? "关闭" : "启用"} {key.toUpperCase()}
    </button>
  );
  const samples = Array.from({ length: 81 }, (_, i) =>
    fromLog(i / 80, 100, 1e8),
  );
  switch (d.topology) {
    case "cs": {
      const z = degeneration(v.gm, v.gmb, v.ro1, v.rs);
      return (
        <>
          <p className="al-law">D = 1 + (gₘ + gₘᵦ) Rₛ + Rₛ / rₒ₁</p>
          <div className="al-btns">
            {patch("rs")}
            <button
              onClick={() => set({ ...d, patches: { ...p, ro1: !p.ro1 } })}
            >
              切换 rₒ₁
            </button>
          </div>
          {p.rs && dial("rs")}
          {!d.linked && dial("gm")}
          <Pair
            items={[
              ["退化因子 D", fmt(z.D)],
              ["Gm = gₘ / D", fmt(r.gmEff, "S")],
              ["Ro,eff = rₒ₁ D", fmt(z.R, "Ω")],
              ["直流余量损耗 ID RS", fmt(v.id === 0 ? 0 : v.id * v.rs, "V")],
            ]}
          />
          <p>
            本征增益守恒　Gm Ro,eff = gₘ rₒ₁　
            {isFinite(z.R) && r.gmEff !== null
              ? fmt(r.gmEff * z.R) + " = " + fmt(v.gm * v.ro1)
              : "有限电阻下成立，开路按极限处理"}
          </p>
          <div
            className={
              "al-feedback" + (v.rs > 0 && isFinite(v.rs) ? " active" : "")
            }
          >
            <span>ID ↑</span>→<span>VS ↑</span>→<span>VGS ↓</span>→
            <span>抑制 ΔID</span>
          </div>
          <p>
            RS 分担直流电压，也使端口跨导按 D 缩小。Ro,eff
            只描述下拉支路，接入负载后总增益仍会改变。
          </p>
        </>
      );
    }
    case "sf": {
      const q = { ...d, patches: { ...p, rl: true, rsig: true } },
        w = effective(q),
        gain = analyze(q).avTotal,
        a = directGain(w.rsig, w.rl);
      const R = 1 / (w.gmb + 1 / w.ro1 + 1 / w.ro2 + 1 / w.rl);
      const current = (val: number | null) =>
        fmt(val === null ? null : (0.001 * Math.abs(val)) / w.rl, "A");
      return (
        <>
          <p className="al-law">
            1·vᵢₙ　⟶　1/gₘ　⟶　R = 1/(gₘᵦ + gds₁ + gds₂ + 1/RL)
          </p>
          <p>
            戴维南源的内阻 {fmt(1 / w.gm, "Ω")} 与负载 R = {fmt(R, "Ω")}{" "}
            分压。1/gₘ 已在源内，仅其余并联支路计入 R。
          </p>
          <div className="al-btns">
            <button
              onClick={() =>
                set({ ...q, values: { ...d.values, rsig: 50000, rl: 1000 } })
              }
            >
              一键对比 · 50 kΩ 前级驱动 1 kΩ
            </button>
          </div>
          {field(q, "rsig", set)}
          {field(q, "rl", set)}
          <Pair
            items={[
              ["直驱 · 系统增益", fmt(a)],
              ["插入 SF · 系统增益", fmt(gain)],
              ["直驱 |IL| @ 1 mV", current(a)],
              ["缓冲 |IL| @ 1 mV", current(gain)],
            ]}
          />
          <p>
            按上方 Rsig 与 RL 同时接入测试。负载电流倍率{" "}
            {fmt(a && gain !== null && isFinite(w.rl) ? gain / a : null)}{" "}
            ×。直流仍有 VGS 电平偏移。
          </p>
        </>
      );
    }
    case "cg": {
      const rd = 1 / (loadG(d) + 1 / v.rl);
      const curve = samples.map(
        (n) =>
          analyze({
            ...d,
            load: "resistor",
            values: { ...d.values, rd: n },
            patches: { ...p, rl: false },
          }).rin,
      );
      const approx = 1 / (v.gm + v.gmb);
      const goal =
        0.02 + (v.ro1 === Infinity ? 0 : (rd / 50 - 1) / v.ro1) - v.gmb;
      const match =
        Number.isFinite(rd) && goal >= 0.00001 && goal <= 0.05 && !d.linked;
      return (
        <>
          <p className="al-law">Rᵢₙ = (1 + Rᴅ′ / rₒ₁) / (gₘ + gₘᵦ + 1/rₒ₁)</p>
          <Curve
            a={samples.map(() => approx)}
            b={curve}
            x={rd}
            labels={["近似 Rin / Ω", "实际 Rin / Ω　随 RD′"]}
          />
          <Pair
            items={[
              ["Rᴅ′ · 计入 RL", fmt(rd, "Ω")],
              ["Rin / 目标 50 Ω", fmt(r.rin, "Ω")],
              ["vs → vo", fmt(r.avNode)],
              ["vsig → vo", fmt(r.avTotal)],
            ]}
          />
          {d.load === "resistor" ? dial("rd") : dial("ro2")}
          {!d.linked && dial("gm")}
          <div className="al-btns">
            <button
              disabled={!match}
              onClick={() =>
                set({
                  ...d,
                  values: { ...d.values, gm: goal, rsig: 50 },
                  patches: { ...p, rsig: true },
                })
              }
            >
              匹配 50 Ω
            </button>
            {patch("rsig")}
          </div>
          <p>
            {!match ? "请在小信号模式下选择可匹配的有限负载。" : ""}当 RD′ ≪ rₒ₁
            且 gₘrₒ₁ ≫ 1 时，Rin 接近 1/(gₘ + gₘᵦ)。
          </p>
        </>
      );
    }
    case "cascode": {
      const z = casResistance(v.ro1, v.ro2, v.gm2 + v.gmb),
        head = swing(d, out);
      const curve = (stack: boolean) =>
        samples.map((rl) => {
          const design: Design = {
            ...d,
            linked: false,
            topology: stack ? "cascode" : "cs",
            load: stack ? d.load : "resistor",
            patches: { ...p, rl: true, rs: false },
            values: { ...v, rd: 1 / loadG(d, v), rl },
          };
          return Math.abs(analyze(design).avNode ?? 0);
        });
      return (
        <>
          <p>
            将 M2 的源退化电阻代入 RS = rₒ₁，可得 Rcas = rₒ₁ + rₒ₂ + (gₘ₂ +
            gₘᵦ₂) rₒ₁rₒ₂ = {fmt(z, "Ω")}。
          </p>
          <Curve
            a={curve(false)}
            b={curve(true)}
            x={v.rl}
            labels={["普通 CS · |Av|", "Cascode · |Av|　随 RL"]}
          />
          <div className="al-btns">
            {patch("rl")}
            <small>共用相同的上拉等效阻抗 {fmt(1 / loadG(d), "Ω")}</small>
          </div>
          {p.rl && dial("rl")}
          <div className="al-ruler">
            {[head.theoretical, head.minimum, head.maximum, out].map((x, i) => (
              <i
                key={i}
                style={{
                  left: Math.max(0, Math.min(100, (x / v.vdd) * 100)) + "%",
                  background: ["#7dbbff", "#d5a373", "#d97757", "#5ec4d4"][i],
                }}
              />
            ))}
          </div>
          <div className="al-scale">
            <span>理论 ≥ {fmt(head.theoretical, "V")}</span>
            <span>实际下限 {fmt(head.minimum, "V")}</span>
            <span>上限 {fmt(head.maximum, "V")}</span>
            <span>VOUT {fmt(out, "V")}</span>
          </div>
          {!d.linked && (
            <>
              {dial("vx")}
              {dial("vov")}
              {dial("vov2")}
            </>
          )}
          <Dial
            id="VOUT"
            label="VOUT"
            min={0}
            max={v.vdd}
            unit="V"
            value={out}
            change={adjust}
          />
          <p>
            <b>{head.limit}</b>　VX 低于 VOV1 时 M1 已失去饱和。否则下扫 VOUT
            时，M2 在 VX + VOV2 处首先碰到边界。
            {d.linked ? "VX 由 M1 的 VDS 给定。" : ""}
          </p>
        </>
      );
    }
    case "comp-cs": {
      const ref = analyze({ ...d, topology: "cs", load: "pmos" });
      const single = analyze({
        ...d,
        topology: "cs",
        load: "pmos",
        patches: { ...p, ro2: false },
      });
      return (
        <>
          <p className="al-law">Gₘ = gₘN + gₘP　·　Iᴅ = {fmt(v.id, "A")}</p>
          <div className="al-feedback active">
            <span>vin ↑</span>→<span>上拉 ↓</span>＋<span>下拉 ↑</span>→
            <span>vo ↓</span>
          </div>
          {!d.linked && (
            <>
              {dial("gm")}
              {dial("gm2")}
              {dial("id")}
            </>
          )}
          <Pair
            items={[
              [
                "CS · |Gm| / ID",
                fmt(
                  v.id && ref.gmEff !== null ? ref.gmEff / v.id : null,
                  "S/A",
                ),
              ],
              [
                "互补 · |Gm| / ID",
                fmt(v.id && r.gmEff !== null ? r.gmEff / v.id : null, "S/A"),
              ],
              ["理想上拉 CS · Rout", fmt(single.rout, "Ω")],
              ["互补 · Rout", fmt(r.rout, "Ω")],
            ]}
          />
          <p>
            两只管子的直流支路电流相同。PMOS
            由固定偏置改为信号驱动后，短路跨导从 {fmt(ref.gmEff, "S")} 增至{" "}
            {fmt(r.gmEff, "S")}。若两级使用相同的有限 rₒP，输出电阻均为{" "}
            {fmt(ref.rout, "Ω")}。
          </p>
        </>
      );
    }
  }
}
export function ContextLabModal(props: Props) {
  return (
    <Modal
      title={
        props.compareMode
          ? "Design A ↔ B　·　对比实验"
          : models[props.d.topology].lab +
            "　·　" +
            models[props.d.topology].name
      }
      close={props.close}
    >
      <div className="al-experiment">
        {props.compareMode ? (
          <Compare {...props} />
        ) : (
          <Experiment d={props.d} set={props.set} />
        )}
      </div>
    </Modal>
  );
}
