import { Fragment, useState } from "react";
import type {
  Expr,
  Design,
  FormulaAST,
  SmallSignalResult,
} from "../../amplifier/types";
import { effective, models, ids } from "../../amplifier/topologies";
import { evaluate } from "../../amplifier/formulas";
import { fmt } from "../../amplifier/units";
import { Icon } from "../Icon";
export function symbol(key: string, d: Design) {
  if (key === "alpha") return "α";
  if (key === "D") return "D";
  const pair = d.topology === "comp-cs",
    cas = d.topology === "cascode";
  const [letter, ...sub] =
    (
      {
        gm: pair ? "gmN" : cas ? "gm1" : "gm",
        gm2: pair ? "gmP" : "gm2",
        gm3: "gm3",
        gmb: cas ? "gmb2" : "gmb",
        ro1: pair ? "roN" : "ro1",
        ro2: pair ? "roP" : "ro2",
        rd: "RD",
        rl: "RL",
        rs: "RS",
        rsig: "Rsig",
        Rcas: "Rcas",
        Rp: "RP",
        Zp: "ZP",
        vov: "VOV1",
        vov2: "VOV2",
        vx: "VX",
        id: "ID",
        vdd: "VDD",
      } as Record<string, string>
    )[key] ?? key;
  return (
    <i>
      {letter}
      <sub>{sub.join("")}</sub>
    </i>
  );
}
export function MathExpr({
  e,
  d,
  focus = () => {},
  parent = "",
}: {
  e: Expr;
  d: Design;
  focus?: (k: string) => void;
  parent?: string;
}) {
  if (e.kind === "number") return <span>{e.value}</span>;
  if (e.kind === "symbol")
    return (
      <span
        className={e.diff ? "al-diff" : ""}
        data-symbol={e.name}
        onPointerEnter={() => focus(e.name)}
        onPointerLeave={() => focus("")}
      >
        {symbol(e.name, d)}
      </span>
    );
  const parts = e.args.map((x, i) => (
    <MathExpr e={x} key={i} parent={e.kind} d={d} focus={focus} />
  ));
  if (e.kind === "div")
    return (
      <span className="al-frac">
        {parts.map((p, i) => (
          <span key={i}>{p}</span>
        ))}
      </span>
    );
  if (e.kind === "neg") return <span>−{parts}</span>;
  const parens =
    (parent === "mul" || parent === "neg") &&
    (e.kind === "sum" || e.kind === "parallel");
  const sign = { sum: " + ", parallel: " ∥ ", mul: " " }[e.kind];
  return (
    <span>
      {parens ? "(" : ""}
      {parts.map((p, i) => (
        <Fragment key={i}>
          {i > 0 && <em>{sign}</em>}
          {p}
        </Fragment>
      ))}
      {parens ? ")" : ""}
    </span>
  );
}
export function FormulaStage({
  d,
  f,
  r,
  focus,
}: {
  d: Design;
  f: FormulaAST;
  r: SmallSignalResult;
  focus: (k: string) => void;
}) {
  const [level, open] = useState(0);
  const v = effective(d),
    idx = ids.indexOf(d.topology);
  const math = (e: Expr) => <MathExpr e={e} d={d} focus={focus} />;
  const same = JSON.stringify(f.exact) === JSON.stringify(f.base);
  return (
    <section
      className="al-stage"
      onKeyDown={(e) => {
        if (e.key === "Escape") open(0);
      }}
    >
      <header>
        <div>
          <h3>{idx < 3 ? "Model 0" + (idx + 1) : "Composite 0" + (idx - 2)}</h3>
          <h1>
            {models[d.topology].name} <small>{models[d.topology].cn}</small>
          </h1>
        </div>
        <div className="al-tabs">
          {["Compact", "Derivation", "Insight"].map((q, i) => (
            <button
              aria-pressed={i === level}
              key={q}
              onClick={() => open(i === level ? 0 : i)}
            >
              {q}
            </button>
          ))}
        </div>
      </header>
      <div
        className="al-math"
        key={JSON.stringify([f.exact, f.definitions, d.patches, d.tie])}
      >
        <i>
          A<sub>v</sub>
        </i>{" "}
        ={" "}
        {!same && (
          <>
            <span className="al-base">{math(f.base)}</span>
            <Icon name="arrow" size={21} />
          </>
        )}
        {math(f.exact)}
        <em>=</em>
        <strong>{r.status === "unbounded" ? "无界" : fmt(r.avNode)}</strong>
      </div>
      <div className="al-defs">
        {Object.entries(f.definitions).map(([k, x]) => (
          <span key={k}>
            {symbol(k, d)} = {math(x)} ={" "}
            {fmt(
              evaluate(x, v, f.definitions),
              k.startsWith("R") || k === "Zp" ? "Ω" : "",
            )}
          </span>
        ))}
        {d.patches.rsig && (
          <span
            className="al-diff"
            data-symbol="rsig"
            onPointerEnter={() => focus("rsig")}
            onPointerLeave={() => focus("")}
          >
            A<sub>v,tot</sub> = A<sub>v</sub> / (1 + R<sub>sig</sub> / R
            <sub>in</sub>) = {fmt(r.avTotal)}
          </span>
        )}
      </div>
      {!!level && (
        <div className="al-drawer">
          <header>
            <h3>
              {level === 1 ? "02   /   节点方程与推导" : "03   /   物理解释"}
            </h3>
            <button aria-label="收起公式" onClick={() => open(0)}>
              <Icon name="close" />
            </button>
          </header>
          <p className="al-law">
            i<sub>d</sub> = g<sub>m</sub>(v<sub>g</sub> − v<sub>s</sub>) + g
            <sub>mb</sub>(v<sub>b</sub> − v<sub>s</sub>) + (v<sub>d</sub> − v
            <sub>s</sub>) / r<sub>o</sub>
          </p>
          {level === 1 ? (
            <>
              {f.steps.map((s, i) => (
                <p key={s}>
                  <b>0{i + 1}</b>
                  {s}
                </p>
              ))}
              <p>
                取输出端流向交流地的短路电流为正，Gm =
                −isc/vin。固定输入节点时，Av = −Gm × {fmt(r.routClamped, "Ω")}
                。信号源置零测得的带载输出阻抗为 {fmt(r.routLoaded, "Ω")}
                ，系统增益用 −Gm,sig × (Rout ∥ RL)，其中 Gm,sig ={" "}
                {fmt(r.gmSystem, "S")}。
              </p>
            </>
          ) : (
            <>
              <p>{f.insight}</p>
              <p>
                NMOS 和 PMOS 的增量电流均以漏到源为正。rₒ
                表示工作点处输出曲线斜率的倒数，在漏源之间并联建模。只有 vbs ≠ 0
                时，体跨导才贡献电流。
              </p>
              <p>
                固定电压源的增量为零，交流等效为短路。理想恒流源的增量电流为零，交流等效为开路。直流偏置与小信号增益分开计算。
              </p>
            </>
          )}
          <p className="al-approx">
            Aᵥ ≈ {math(f.approx)} = {fmt(f.estimate)}　误差 {fmt(f.error, "%")}
          </p>
          <p>{f.condition}。按十倍量级检查，误差超过 10% 时提示慎用。</p>
        </div>
      )}
    </section>
  );
}
