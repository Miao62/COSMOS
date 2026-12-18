import { useState, type ReactNode } from "react";
import type { Design, SmallSignalResult, Values } from "../../amplifier/types";
import { effective, analyze, loadG } from "../../amplifier/topologies";
import { fmt } from "../../amplifier/units";
import { Icon } from "../Icon";
const blue = "#7dbbff",
  cyan = "#5ec4d4",
  gold = "#d5a373",
  purple = "#98a9e8",
  grey = "#7e94ac",
  white = "#cedae6";
const views = ["Original Circuit", "Small-Signal", "Equivalent"];
function ground(x: number, y: number) {
  return <path stroke={grey} d={`M${x - 12} ${y}h24m-20 5h16m-12 5h8`} />;
}
function dot(x: number, y: number, color = "currentColor", port = false) {
  return (
    <circle
      cx={x}
      cy={y}
      r={port ? 5 : 3.3}
      fill={port ? "#080b10" : color}
      stroke={color}
      strokeWidth={port ? 2 : 0}
    />
  );
}
function txt(
  x: number,
  y: number,
  label: string,
  color = "currentColor",
  size = 14,
  align: "start" | "end" | "middle" = "start",
) {
  return (
    <text
      x={x}
      y={y}
      fill={color}
      fontSize={size}
      textAnchor={align}
      stroke="none"
    >
      {label}
    </text>
  );
}
function wire(d: string, tone = "currentColor", flow = false) {
  return (
    <>
      <path d={d} stroke={tone} />
      {flow && (
        <path
          d={d}
          className="al-flow"
          stroke={tone}
          strokeWidth="3"
          pathLength="100"
        />
      )}
    </>
  );
}
function resistor(x: number, y: number, horizontal = false, open = false) {
  return (
    <g transform={`translate(${x} ${y}) rotate(${horizontal ? -90 : 0})`}>
      {open ? (
        <>
          {wire("M0 -26V-10M0 10V26")}
          {dot(0, -10)}
          {dot(0, 10)}
        </>
      ) : (
        <path d="M0 -26v5l-7 3.5 14 7-14 7 14 7-14 7 14 7-7 3.5v5" />
      )}
    </g>
  );
}
function source(x: number, y: number, dependent = true, up = false) {
  return (
    <g transform={`translate(${x} ${y})`}>
      {dependent ? (
        <path d="M0 -24L18 0 0 24 -18 0Z" />
      ) : (
        <>
          <circle r={20} />
          {wire("M0 -24v4M0 24v-4")}
        </>
      )}
      <g transform={up ? "scale(1 -1)" : ""}>
        <path d="M0 -11V10m-5 -6 5 7 5 -7" />
      </g>
    </g>
  );
}
type Props = {
  d: Design;
  r: SmallSignalResult;
  focus: string;
  playing: boolean;
  speed: number;
  amplitude: number;
};
export function SchematicCanvas({
  d,
  r,
  focus,
  playing,
  speed,
  amplitude,
}: Props) {
  const [view, change] = useState(0),
    [hover, tip] = useState<{ id: string; text: string } | null>(null);
  const c = d.topology,
    v = effective(d),
    l = d.load,
    p = d.patches;
  const cs = c === "cs",
    sf = c === "sf",
    cg = c === "cg",
    cas = c === "cascode",
    comp = c === "comp-cs";
  const x = 358,
    out = cas ? 213 : sf ? 235 : 158,
    base = cas ? 431 : 378;
  const name = (k: keyof Values) => fmt(v[k], k.startsWith("r") ? "Ω" : "S");
  const vin = v.rsig === Infinity ? null : amplitude / (1 + v.rsig / r.rin),
    vo = r.avTotal === null ? null : r.avTotal * amplitude;
  function part(id: string, color: string, text: string, children: ReactNode) {
    const hot = (!!focus && id.split(" ").includes(focus)) || hover?.id === id;
    return (
      <g
        data-part={id}
        data-lit={hot || undefined}
        color={color}
        stroke="currentColor"
        onPointerEnter={() => tip({ id, text })}
        onPointerLeave={() => tip(null)}
      >
        {children}
      </g>
    );
  }
  function vr(
    id: string,
    x: number,
    a: number,
    b: number,
    label: string,
    value: string,
    color = gold,
    left = false,
  ) {
    const z = (a + b) / 2,
      u = x + (left ? -19 : 19),
      align = left ? "end" : "start";
    return part(
      id,
      color,
      label + " · " + value,
      <>
        {wire(`M${x} ${a}V${z - 26}M${x} ${z + 26}V${b}`)}
        {resistor(x, z, false, value.includes("∞"))}
        {txt(u, z - 2, label, color, 16, align)}
        {txt(u, z + 16, value, grey, 12, align)}
      </>,
    );
  }
  function fet(y: number, num: number, pm = false, tied = false) {
    const first = num === 1,
      bulk = cas ? num === 2 : first && !comp;
    const body = bulk && p.body,
      src = pm ? -1 : 1;
    const gm = first ? v.gm : num === 2 ? v.gm2 : v.gm3;
    const ro = v[("ro" + num) as keyof Values];
    const key = first
      ? "gm ro1 D Rcas alpha"
      : num === 2
        ? "gm2 ro2 alpha Rcas"
        : "gm3 ro" + num + " Rp";
    const label = comp ? (pm ? "MP" : "MN") : "M" + num;
    const pinColor = body ? purple : grey;
    const bodyGround = bulk && !tied && (!p.body || d.tie === "ground");
    return (
      <g transform={`translate(${x} ${y})`}>
        {part(
          key,
          white,
          label +
            " · " +
            (pm ? "PMOS" : "NMOS") +
            "　gm " +
            fmt(gm, "S") +
            "　ro " +
            fmt(ro, "Ω"),
          <>
            <path d="M-40 -25V25M-32 -26v13m0 7v12m0 7v13M-32 -20H0v-17M-32 20H0v17" />
            {txt(-53, -9, "G", grey, 11)}
            {txt(9, -26, pm ? "S" : "D", grey, 11)}
            {txt(9, 34, pm ? "D" : "S", grey, 11)}
            {txt(68, -5, label, white, 18)}
            {txt(68, 12, pm ? "PMOS" : "NMOS", grey, 11)}
            {Number.isFinite(ro) && txt(68, 29, "rₒ " + fmt(ro, "Ω"), gold, 12)}
          </>,
        )}
        {part(
          bulk ? "gmb D alpha Rcas" : "bulk" + num,
          pinColor,
          bodyGround
            ? "体接交流地 · vbs = −vs，gmb " + name("gmb")
            : "体源相连 · vbs = 0",
          <>
            <path d={bodyGround ? "M-32 0H40v12" : `M-32 0H0V${src * 20}`} />
            <path
              d={pm ? "M-23 -4l9 4-9 4Z" : "M-14 -4l-9 4 9 4Z"}
              fill="currentColor"
            />
            {txt(8, -5, "B", pinColor, 11)}
            {bodyGround ? ground(40, 12) : dot(0, src * 20)}
          </>,
        )}
      </g>
    );
  }
  function input(y: number, end: number, extra = "") {
    const start = 87;
    return (
      <>
        {part(
          "sig",
          blue,
          "信号源峰值 · " + fmt(amplitude, "V"),
          <>
            {wire(`M${start} ${y}v25m0 40v17`, blue)}
            <circle cx={start} cy={y + 45} r={20} />
            <path d={`M${start - 13} ${y + 45}q6 -16 13 0t13 0`} />
            {ground(start, y + 82)}
            {txt(start - 16, y - 14, "vₛᵢg", blue, 15)}
          </>,
        )}
        {part(
          "rsig",
          p.rsig ? gold : blue,
          p.rsig ? "串联源内阻 · " + name("rsig") : "理想信号源 · Rsig = 0",
          p.rsig && v.rsig !== 0 ? (
            <>
              {wire(`M87 ${y}H133M185 ${y}H232`)}
              {resistor(159, y, true, !isFinite(v.rsig))}
              {txt(159, y - 17, "Rsig", gold, 14, "middle")}
              {txt(159, y + 23, name("rsig"), grey, 12, "middle")}
            </>
          ) : (
            wire(`M87 ${y}H232`, blue, true)
          ),
        )}
        {part(
          "in",
          blue,
          "输入节点峰值 · " + fmt(vin, "V"),
          <>
            {wire(`M232 ${y}H${end}` + extra, blue, true)}
            {dot(232, y)}
            {txt(232, y - 15, "vᵢₙ", blue, 18, "middle")}
            {txt(232, y + 24, fmt(vin, "V"), blue, 12, "middle")}
          </>,
        )}
      </>
    );
  }
  function output(a: number, y: number, bot: number) {
    return (
      <>
        {part(
          "out",
          cyan,
          "输出峰值 · " +
            fmt(vo === null ? null : Math.abs(vo), "V") +
            "　节点增益 " +
            fmt(r.avNode),
          <>
            {wire(`M${a} ${y}H667`, cyan, true)}
            {dot(a, y)}
            {dot(667, y, cyan, true)}
            {txt(667, y - 15, "vₒᵤₜ", cyan, 18, "middle")}
            {txt(
              667,
              y + 24,
              fmt(vo === null ? null : Math.abs(vo), "V"),
              cyan,
              12,
              "middle",
            )}
          </>,
        )}
        {p.rl && (
          <>
            {dot(580, y, cyan)}
            {vr("rl", 580, y, bot, "RL", name("rl"))}
            {ground(580, bot)}
          </>
        )}
      </>
    );
  }
  function bias(y: number, num: number) {
    return part(
      "bias" + num,
      grey,
      "固定偏置 Vb" + num + " · 交流短路至地",
      <>
        {wire(`M${x - 40} ${y}H218`)}
        {dot(218, y, grey, true)}
        {txt(205, y + 5, "Vb" + num, grey, 16, "end")}
      </>,
    );
  }
  function original() {
    const main = cas ? 363 : sf ? 140 : 236,
      src = cg ? 291 : main,
      ytop = 30;
    const pm = l === "stack" ? 163 : cas ? 120 : 94;
    return (
      <>
        {part(
          "supply",
          grey,
          "直流电源 " + fmt(v.vdd, "V") + " · 交流地",
          <>
            {wire("M340 30h36")}
            {txt(358, 19, "VDD", grey, 15, "middle")}
          </>,
        )}
        {l === "resistor" ? (
          vr("rd", x, ytop, out, "RD", name("rd"), white)
        ) : sf ? (
          wire("M358 30V103", grey)
        ) : (
          <>
            {l === "stack" && (
              <>
                {fet(76, 4, true, true)}
                {bias(76, 4)}
                {wire("M358 30V39M358 113V126")}
              </>
            )}
            {fet(pm, cas ? 3 : 2, true, true)}
            {wire(
              `M358 ${pm + 37}V${out}` +
                (l !== "stack" ? `M358 30V${pm - 37}` : ""),
            )}
            {comp ? (
              <>
                {wire("M318 94H274V236", blue)}
                {dot(274, 236, blue)}
              </>
            ) : cs ? (
              <g key={l} className="al-rewire">
                {part(
                  "gate2 gm2 ro2 Zp",
                  gold,
                  l === "diode"
                    ? "栅漏短接 · 负载 " + fmt(1 / loadG(d), "Ω")
                    : "固定 Vb · 负载 " + fmt(1 / loadG(d), "Ω"),
                  l === "diode" ? (
                    <>
                      {wire("M318 94H261V145H358")}
                      {dot(358, 145)}
                      {txt(248, 116, "G = D", gold, 14, "end")}
                    </>
                  ) : (
                    <>
                      {wire("M318 94H215")}
                      {dot(215, 94, gold, true)}
                      {txt(199, 99, "Vb", gold, 16, "end")}
                    </>
                  ),
                )}
              </g>
            ) : (
              bias(pm, cas ? 3 : 2)
            )}
          </>
        )}
        {!sf && wire(`M358 ${out}V${cas ? 231 : main - 37}`)}
        {cas && (
          <>
            {fet(268, 2)}
            {bias(268, 2)}
            {wire("M358 305V326")}
            {part(
              "x Rcas alpha",
              purple,
              "中间节点 · 直流 VX = " + fmt(v.vx, "V"),
              <>
                {dot(358, 316, purple)}
                {txt(340, 322, "X", purple, 14, "end")}
              </>,
            )}
          </>
        )}
        {fet(main, 1, false, comp || cas || (cs && !v.rs))}
        {cg ? bias(main, 1) : null}
        {input(src, cg ? 358 : 318, cg ? "V273" : "")}
        {sf ? (
          <>
            {wire("M358 177V235")}
            {l === "ideal" ? (
              <>
                {wire("M358 235V284M358 332V378", grey)}
                {source(x, 308, false)}
                {txt(394, 313, "Iᵦ", grey, 17)}
              </>
            ) : (
              <>
                {wire("M358 235V270M358 344V378")}
                {fet(307, 2, false, true)}
                {bias(307, 2)}
              </>
            )}
          </>
        ) : cg ? null : cs && v.rs !== 0 ? (
          <>
            {vr("rs D", 358, 273, 378, "RS", name("rs"), gold, true)}
            {part(
              "source rs D",
              purple,
              "源端负反馈 · 直流压降 " + fmt(v.id ? v.id * v.rs : 0, "V"),
              <>
                {dot(358, 286, purple)}
                {txt(376, 293, "vₛ", purple, 14)}
              </>,
            )}
          </>
        ) : (
          wire(`M358 ${main + 37}V${base}`, grey)
        )}
        {!cg && ground(358, base)}
        {output(x, out, base)}
        {part(
          "id",
          grey,
          "静态支路电流估计 · " + fmt(v.id, "A"),
          <g transform={`translate(509 ${cas ? 75 : sf ? 66 : 89})`}>
            <path d="M0 -12V14m-4 -5 4 5 4 -5" />
            {txt(11, 4, "ID", grey, 13)}
            {txt(11, 20, fmt(v.id, "A"), grey, 12)}
          </g>,
        )}
        {cs &&
          l !== "resistor" &&
          txt(218, 63, "Zᴘ = " + fmt(1 / loadG(d), "Ω"), gold, 13, "end")}
      </>
    );
  }
  function diamond(
    id: string,
    x: number,
    a: number,
    b: number,
    label: string,
    color: string,
    up = false,
  ) {
    const z = (a + b) / 2;
    return part(
      id,
      color,
      label,
      <>
        {wire(`M${x} ${a}V${z - 24}M${x} ${z + 24}V${b}`)}
        {source(x, z, true, up)}
        {txt(x + 27, z + 5, label, color, 13)}
      </>,
    );
  }
  function small() {
    const top = sf ? 57 : 140,
      bottom = sf ? 236 : cas ? 354 : 295,
      mid = cas ? 245 : bottom,
      y = sf ? bottom : top;
    const group = (a: number, b: number, upper = false) => {
      const one = upper ? "2" : "1",
        ro = upper ? v.ro2 : v.ro1,
        body = !!v.gmb && upper === cas;
      const right = isFinite(ro) ? 497 : body ? 397 : 288;
      return (
        <g key={one}>
          {wire(`M288 ${a}H${right}M288 ${b}H${right}`)}
          {diamond(
            upper ? "gm2 alpha Rcas" : "gm D",
            288,
            a,
            b,
            "gₘ" + (upper ? "₂" : "₁") + "vgs" + one,
            white,
          )}
          {body && (
            <>
              {diamond("gmb alpha D", 397, a, b, "gₘᵦvbs", purple)}
              {dot(397, a, purple)}
              {dot(397, b, purple)}
            </>
          )}
          {isFinite(ro) && (
            <>
              {vr("ro" + one + " Rcas D", 497, a, b, "rₒ" + one, fmt(ro, "Ω"))}
              {dot(497, a, gold)}
              {dot(497, b, gold)}
            </>
          )}
        </g>
      );
    };
    return (
      <>
        {input(cg ? bottom : cas ? 294 : sf ? 137 : 211, cg ? 288 : 253)}
        {!cg && (
          <>
            {dot(253, cas ? 294 : sf ? 137 : 211, blue, true)}
            {txt(
              244,
              cas ? 261 : sf ? 103 : 179,
              cas ? "G₁" : comp ? "Gₙ, Gₚ" : "G",
              blue,
              13,
            )}
          </>
        )}
        {cas && (
          <>
            {group(top, mid, true)}
            {dot(288, mid, purple)}
            {txt(266, mid + 5, "X", purple, 14)}
          </>
        )}
        {group(cas ? mid : top, bottom)}
        {!sf && (
          <>
            {wire("M288 140H430")}
            {l === "resistor" ? (
              vr("rd", 430, 42, 140, "RD", name("rd"), white)
            ) : l === "stack" ? (
              vr("Rp ro3 ro4 gm3", 430, 42, 140, "Rᴘ", fmt(1 / loadG(d), "Ω"))
            ) : (
              <>
                {isFinite(cas ? v.ro3 : v.ro2) &&
                  vr(
                    cas ? "ro3" : "ro2",
                    430,
                    42,
                    140,
                    cas ? "rₒ3" : "rₒ2",
                    name(cas ? "ro3" : "ro2"),
                  )}
                {(comp || l === "diode") && (
                  <>
                    {diamond(
                      "gm2 Zp",
                      288,
                      42,
                      140,
                      comp ? "gₘ₂vᵢₙ" : "gₘ₂vₒ",
                      gold,
                      true,
                    )}
                    {ground(288, 42)}
                  </>
                )}
              </>
            )}
            {l === "resistor" ||
            l === "stack" ||
            isFinite(cas ? v.ro3 : v.ro2) ? (
              <>
                {ground(430, 42)}
                {dot(430, 140, grey)}
              </>
            ) : (
              txt(425, 86, "Iᵦ → open", grey, 14)
            )}
          </>
        )}
        {sf && (
          <>
            {ground(288, 57)}
            {isFinite(v.ro2) ? (
              <>
                {vr("ro2", 417, 236, 351, "rₒ2", name("ro2"))}
                {ground(417, 351)}
                {dot(417, 236, gold)}
              </>
            ) : (
              txt(368, 311, "Iᵦ → open", grey, 15)
            )}
          </>
        )}
        {!sf &&
          !cg &&
          (v.rs ? (
            <>
              {vr("rs D", 288, bottom, 389, "RS", name("rs"))}
              {ground(288, 389)}
            </>
          ) : (
            ground(288, bottom)
          ))}
        {cg && dot(288, bottom, blue)}
        {output(288, y, 350)}
        {txt(
          58,
          36,
          cg
            ? "G → AC GND"
            : cas
              ? "G₂ → AC GND"
              : sf
                ? "D → AC GND"
                : "VDD → AC GND",
          grey,
          13,
        )}
        {txt(
          58,
          58,
          v.gmb ? (cas ? "vbs₂ = −vx" : "vbs = −vs") : "gₘᵦvbs = 0",
          purple,
          13,
        )}
      </>
    );
  }
  function equivalent() {
    const unloaded = analyze({ ...d, patches: { ...p, rl: false } });
    const R = 1 / (v.gmb + 1 / v.ro1 + 1 / v.ro2);
    const g = r.gmEff;
    return (
      <>
        {input(144, 269)}
        {dot(269, 144, blue, true)}
        {cg && (
          <>
            {vr(
              "rsig ro1 gmb",
              269,
              144,
              320,
              "Rin",
              fmt(r.rin, "Ω"),
              blue,
              true,
            )}
            {ground(269, 320)}
          </>
        )}
        {sf ? (
          <>
            {part(
              "gm",
              white,
              "单位增益受控电压源",
              <>
                {wire("M352 144V203M352 259V320M352 144H393")}
                <path d="M352 203l21 28-21 28-21 -28Z" />
                {txt(352, 225, "+", white, 15, "middle")}
                {txt(352, 248, "−", white, 15, "middle")}
                {txt(303, 237, "1·vᵢₙ", blue, 14, "end")}
                {ground(352, 320)}
                {resistor(419, 144, true, !v.gm)}
                {wire("M445 144H496")}
                {txt(419, 114, "1/gₘ", white, 15, "middle")}
                {txt(419, 182, fmt(1 / v.gm, "Ω"), grey, 12, "middle")}
              </>,
            )}
            {vr("gmb ro1 ro2", 496, 144, 320, "Rᵢ", fmt(R, "Ω"))}
            {ground(496, 320)}
            {txt(
              380,
              383,
              "R = Rᵢ ∥ RL     ·     1/Rᵢ = gₘᵦ + gds₁ + gds₂",
              grey,
              15,
              "middle",
            )}
          </>
        ) : (
          <>
            {diamond(
              "gm gm2 gmb D rs alpha",
              352,
              144,
              320,
              "|Gₘ|vᵢₙ",
              white,
              (g ?? 0) < 0,
            )}
            {wire("M352 144H496")}
            {ground(352, 320)}
            {vr(
              "rd ro1 ro2 ro3 ro4 Rcas Rp D Zp",
              496,
              144,
              320,
              "Rₒ*",
              fmt(unloaded.routClamped, "Ω"),
            )}
            {ground(496, 320)}
            {txt(353, 112, "Gₘ = " + fmt(g, "S"), white, 15, "middle")}
            {txt(
              380,
              381,
              "Rₒ* · 固定输入节点，断开 RL     /     Av = −Gₘ (Rₒ* ∥ RL)",
              grey,
              14,
              "middle",
            )}
          </>
        )}
        {output(496, 144, 320)}
      </>
    );
  }
  return (
    <section className="al-canvas" data-view={view}>
      <header>
        <h3>
          <Icon name="layers" size={15} />
          Schematic
        </h3>
        <div className="al-tabs">
          {views.map((s, i) => (
            <button
              key={i}
              aria-pressed={i === view}
              onClick={() => {
                tip(null);
                change(i);
              }}
            >
              {s}
            </button>
          ))}
        </div>
      </header>
      <div className="al-svg">
        <svg
          key={c + view}
          viewBox={cas && view === 0 ? "0 0 760 462" : "0 0 760 410"}
          role="img"
          aria-label={views[view] + " · " + c}
          strokeWidth="1.85"
          color={white}
          stroke="currentColor"
          fill="none"
          strokeLinecap="round"
          strokeLinejoin="round"
          style={{
            animationPlayState: playing ? "running" : "paused",
            animationDuration: 1.6 / speed + "s",
          }}
        >
          {view === 0 ? original() : view === 1 ? small() : equivalent()}
        </svg>
      </div>
      <footer>
        {hover ? (
          <span className="al-tip">{hover.text}</span>
        ) : r.reason ? (
          <span className="al-warn">{r.reason}</span>
        ) : (
          <>
            <span style={{ color: blue }}>输入</span>
            <span style={{ color: cyan }}>输出</span>
            <span style={{ color: gold }}>模型修正</span>
            <span style={{ color: purple }}>体端 / 反馈</span>
            <small>悬停查看节点与器件</small>
          </>
        )}
      </footer>
    </section>
  );
}
