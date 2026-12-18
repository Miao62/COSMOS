import { useLayoutEffect, useRef, type ReactNode } from "react";
import { Param, type Controls } from "./controls";
import {
  derived,
  engineering,
  metricText,
  regionNames,
  type Metric,
} from "../../device/notation";
import type { Variable } from "../../device/physics";
export function Formula({
  c,
  title,
  expanded,
}: {
  c: Controls;
  title: ReactNode;
  expanded: Metric | null;
}) {
  const { o, p } = c,
    n = p.polarity === "NMOS";
  const slot = useRef<HTMLDivElement>(null),
    last = useRef<HTMLElement | null>(null);
  useLayoutEffect(() => {
    const current = slot.current?.firstElementChild as HTMLElement | undefined;
    if (!current) return;
    const prior = last.current;
    last.current = current.cloneNode(true) as HTMLElement;
    if (!prior || matchMedia("(prefers-reduced-motion:reduce)").matches) return;
    prior.classList.add("dl-formula-ghost");
    prior.setAttribute("aria-hidden", "true");
    prior.inert = true;
    prior.querySelectorAll("[data-var]").forEach((el) => {
      el.removeAttribute("data-var");
      el.removeAttribute("role");
    });
    slot.current!.appendChild(prior);
    const leaving = prior.animate(
      [{ opacity: 0.85 }, { opacity: 0, transform: "translateY(-3px)" }],
      { duration: 150, fill: "both" },
    );
    const entering = current.animate(
      [
        { opacity: 0.05, transform: "translateY(3px)" },
        { opacity: 1, transform: "none" },
      ],
      { duration: 210, easing: "ease-out" },
    );
    leaving.onfinish = () => prior.remove();
    return () => {
      leaving.cancel();
      entering.cancel();
      prior.remove();
    };
  }, [o.region, p.polarity, p.clm]);
  const sym = (v: Variable, s: React.ReactNode) => (
    <Param c={c} k={v}>
      {s}
    </Param>
  );
  const bias = (key: "gate" | "drain") =>
    sym(
      key,
      <i>
        V<sub>{key === "gate" ? (n ? "GS" : "SG") : n ? "DS" : "SD"}</sub>
      </i>,
    );
  const th = sym(
    "threshold",
    <i>
      {n ? "" : "|"}V<sub>{n ? "TH" : "TP"}</sub>
      {n ? "" : "|"}
    </i>,
  );
  const over = (
    <span
      className="dl-over"
      data-focus={
        c.focus === "overdrive" ||
        c.focus === "threshold" ||
        c.focus === "gate" ||
        undefined
      }
      onPointerEnter={() => c.setFocus("overdrive")}
      onPointerLeave={() => c.setFocus(null)}
    >
      ({bias("gate")} − {th})
    </span>
  );
  const ratio = (
    <span className="dl-frac">
      {sym("width", <i>W</i>)}
      {sym("length", <i>L</i>)}
    </span>
  );
  const mu = sym(
    "muEff",
    <i>
      μC<sub>ox</sub>
    </i>,
  );
  const half = (
    <span className="dl-frac dl-half">
      <span>1</span>
      <span>2</span>
    </span>
  );
  const regionText =
    o.region === "cutoff"
      ? n
        ? "VGS ≤ VTH"
        : "VSG ≤ |VTP|"
      : (n ? "VDS" : "VSD") + (o.region === "triode" ? " < VOV" : " ≥ VOV");
  return (
    <div className="dl-formula">
      <header className="dl-heading">
        {title}
        <div className="dl-regime">
          <span className={"dl-dot " + o.region} />
          {regionNames[o.region]}
          <b />{" "}
          <code>
            {o.region === "cutoff" ? (
              regionText
            ) : (
              <>
                {regionText.split("VOV")[0]}
                <Param c={c} k="overdrive">
                  VOV
                </Param>
              </>
            )}
          </code>
        </div>
      </header>
      <div className="dl-equation-slot" ref={slot}>
        <div
          className="dl-equation"
          key={o.region + p.polarity}
          aria-label="当前工作区方程"
        >
          <i>
            {n ? "" : "|"}I<sub>D</sub>
            {n ? "" : "|"}
          </i>
          <em>=</em>
          {o.region === "cutoff" ? (
            <span className="dl-dominant">0</span>
          ) : o.region === "triode" ? (
            <>
              {mu}
              {ratio}
              <span>[</span>
              <span className="dl-dominant">{over}</span>
              {bias("drain")}
              <em>−</em>
              {half}
              {bias("drain")}
              <sup>2</sup>
              <span>]</span>
            </>
          ) : (
            <>
              {half}
              {mu}
              {ratio}
              <span className="dl-dominant">
                {over}
                <sup>2</sup>
              </span>
              {p.clm && (
                <span className="dl-clm">
                  (1 + {sym("lambda", <i>λ</i>)}
                  {bias("drain")})
                </span>
              )}
            </>
          )}
          {o.region !== "cutoff" && (
            <span className="dl-answer">
              <em>=</em> {engineering(o.current, "A")}
            </span>
          )}
        </div>
      </div>

      <div className="dl-explanation">
        {expanded ? (
          <div className="dl-derived" role="status">
            {derived(expanded, p, o)}
            {expanded === "gm" && p.bodyEffect && (
              <small>gₘᵦ = {metricText("gm", { ...o, gm: o.gmb })}</small>
            )}
          </div>
        ) : p.bodyEffect && (c.focus === "body" || c.focus === "threshold") ? (
          <div className="dl-derived">
            |V<sub>TH</sub>| = |V<sub>TH0</sub>(T)| + γ (√(2φ<sub>F</sub> + V
            <sub>{n ? "SB" : "BS"}</sub>) − √2φ<sub>F</sub>)
          </div>
        ) : (
          <>
            <Param c={c} k="overdrive">
              <i>
                V<sub>OV</sub>
              </i>{" "}
              = {o.overdrive.toFixed(2)} V
            </Param>
            <span>
              <i>K</i> = {engineering(o.k, "A/V²")}
            </span>
          </>
        )}
      </div>
    </div>
  );
}
