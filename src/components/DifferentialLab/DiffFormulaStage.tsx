import { Fragment } from "react";
import type {
  DiffFormulaBlock,
  CrossLabTarget,
  DiffAnalysis,
} from "../../differential/types";
import { Seg } from "./DiffInspector";
import { fmt } from "../../amplifier/units";
function math(s: string) {
  return s
    .split(/(_[a-zA-Z0-9α→,]+)/g)
    .map((x, i) =>
      x.startsWith("_") ? (
        <sub key={i}>{x.slice(1)}</sub>
      ) : (
        <Fragment key={i}>{x}</Fragment>
      ),
    );
}
export function DiffFormulaStage({
  f,
  go,
  a,
  level,
  show,
}: {
  f: DiffFormulaBlock;
  go: (t: CrossLabTarget) => void;
  a: DiffAnalysis;
  level: string;
  show: (v: string) => void;
}) {
  return (
    <section
      className={"dx-formula " + (level === "精简" ? "" : "expanded")}
      onKeyDown={(e) => {
        if (e.key === "Escape") show("精简");
      }}
    >
      <div className="dx-row">
        <div className="dx-equation">
          {f.currentParts.map((p, i) => (
            <span key={i} className={p.diff ? "change" : ""}>
              {math(p.text)}
            </span>
          ))}
        </div>
        <Seg
          items={{ 精简: "精简", 推导: "推导", 物理: "物理解释" }}
          set={show}
          value={level}
        />
      </div>
      {level !== "精简" && (
        <div className="dx-explain">
          {level === "推导" ? (
            <>
              <div className="dx-row">
                <small>匹配电阻基准　{math(f.baseLatex)}</small>
                <small>{math(f.approxLatex)}</small>
              </div>
              <ol>
                {f.derivation.map((s, i) => (
                  <li key={i}>{math(s)}</li>
                ))}
              </ol>
            </>
          ) : (
            <>
              <p>{f.insight}</p>
              <p>{f.condition}</p>
              <p>
                匹配半电路 Rₒ 为 {fmt(a.matrix.routHalf, "Ω")}，两输出之间为{" "}
                {fmt(a.matrix.routDm, "Ω")}。支路差跨导{" "}
                {fmt(a.matrix.gmBranchDiff, "S")}，真正跨端的诺顿跨导为{" "}
                {fmt(a.matrix.gmPortNorton, "S")}。
              </p>
            </>
          )}
          <div className="dx-note">
            参考推导的假设随拓扑变化。{a.icmr.topologyNote}。
            {a.warnings.join(" ")}
          </div>
          <div className="dx-links">
            {f.crossLinks.map((link, i) => (
              <button
                key={link.label}
                title={link.hint}
                onClick={() => go(link)}
              >
                {
                  [
                    "Device Lab · M1",
                    "CS · D-Factor",
                    "Source Follower",
                    "Cascode",
                  ][i]
                }{" "}
                ↗
              </button>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
