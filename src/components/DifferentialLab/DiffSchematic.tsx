import type { ReactNode } from "react";
import { Icon } from "../Icon";
import { targets, type Field } from "./session";
import type {
  DiffAnalysis,
  DiffDesign,
  CircuitViewMode as View,
  LargeSignalPoint,
  CrossLabTarget,
} from "../../differential/types";
import { fmt } from "../../amplifier/units";
import { stacks } from "../../differential/solver";
import { Seg } from "./DiffInspector";
const blue = "#78baff",
  gold = "#f2bd70",
  mint = "#53d9c1",
  gray = "#9aafc6",
  white = "#d3e1f1",
  red = "#ff977c";
export function wire(d: string, c = gray, w = 1.7) {
  return (
    <path
      d={d}
      stroke={c}
      strokeWidth={w}
      fill="none"
      strokeLinejoin="round"
      strokeLinecap="round"
    />
  );
}
export function flow(d: string, c: string, p: number) {
  return (
    <>
      {wire(d, c, 1.4 + Math.max(0, p) * 3.2)}
      {p > 0.002 && (
        <path
          d={d}
          stroke="#e1f6ff"
          fill="none"
          className="dx-flow"
          strokeWidth={1.4 + p * 2}
          strokeDasharray="2 25"
          strokeLinecap="round"
          style={{ animationDuration: 1.45 - p * 0.9 + "s" }}
        />
      )}
    </>
  );
}
export function dot(x: number, y: number, c = gray, r = 3.5) {
  return <circle cx={x} cy={y} r={r} fill={c} />;
}
export function label(
  x: number,
  y: number,
  t: ReactNode,
  c = white,
  size = 13,
  anchor: "start" | "end" | "middle" = "middle",
) {
  return (
    <text x={x} y={y} textAnchor={anchor} fill={c} fontSize={size}>
      {t}
    </text>
  );
}
export function ground(x: number, y: number, c = gray) {
  return wire("M" + (x - 12) + " " + y + "h24m-20 5h16m-12 5h8", c);
}
export function res(x: number, y: number, h: number, c: string) {
  return (
    <g transform={"translate(" + x + " " + y + ") scale(1 " + h / 42 + ")"}>
      {wire("M0 0v5l-6 3 12 6 -12 6 12 6 -12 6 6 3v7", c, 1.9)}
    </g>
  );
}
export function source(x: number, y: number, c = mint, controlled = false) {
  return (
    <g transform={"translate(" + x + " " + y + ")"}>
      {controlled ? (
        wire("M0 -18L16 0 0 18 -16 0Z", c)
      ) : (
        <circle r="16" stroke={c} fill="#0d1722" strokeWidth="1.7" />
      )}
      {wire("M0 -9V9m-5 -6 5 6 5 -6", c, 2)}
    </g>
  );
}
export function mos(
  x: number,
  y: number,
  side: number,
  c: string,
  pm = false,
  tie = false,
  mini = false,
) {
  return (
    <g transform={"translate(" + x + " " + y + ") scale(" + side + " 1)"}>
      {wire("M0 -28V-16H-15V16H0V28M-21 -19V19M-21 0H-41", c, 2)}
      {wire("M-15 -20V20", c, 3.6)}
      <path d={pm ? "M-12 -16l8 -4v8Z" : "M-2 16l-8 4v-8Z"} fill={c} />
      {tie
        ? wire("M-15 0H7V" + (pm ? -16 : 16) + "H0", c, 1.3)
        : !mini && (
            <>
              {wire("M-15 0H3", gray, 1.3)}
              <g transform={"scale(" + side + " 1)"}>
                {label(19 * side, 4, "B₀", gray, 11)}
              </g>
            </>
          )}
    </g>
  );
}
export function acMos(
  x: number,
  y: number,
  s: number,
  c: string,
  ro: boolean,
  body: boolean,
) {
  return (
    <>
      {wire("M" + x + " " + (y - 28) + "v10m0 36v10", c)}
      {source(x, y, c, true)}
      {label(x - 62 * s, y + 19, body ? "gₘvgs + gₘᵦvbs" : "gₘvgs", c, 12)}
      {ro && (
        <>
          {wire(
            "M" + x + " " + (y - 28) + "h" + 50 * s + "v7m0 42v7h" + -50 * s,
            gray,
          )}
          {res(x + 50 * s, y - 21, 42, gray)}
          {label(x + s * 73, y + 4, "rₒ", gray)}
        </>
      )}
    </>
  );
}
function Gilbert({ d, a }: { d: DiffDesign; a: DiffAnalysis }) {
  const { gilbert: g } = a,
    v = d.values;
  return (
    <>
      {wire(
        "M165 22H595M210 22V35M550 22V35M210 75V111H135V135M550 75V94H285V135M210 111H625V135M550 94H475V135",
        gray,
      )}
      {dot(210, 22)}
      {dot(550, 22)}
      {dot(210, 111)}
      {dot(550, 94)}
      {dot(285, 94)}
      {dot(475, 94)}
      {label(380, 16, "VDD  " + fmt(v.vdd, "V"))}
      {res(210, 34, 42, blue)}
      {res(550, 34, 42, gold)}
      {label(148, 59, "RD  " + fmt(v.rd, "Ω"), blue)}
      {label(612, 59, "RD  " + fmt(v.rd, "Ω"), gold)}
      {wire("M210 82H74", blue)}
      {wire("M550 82H686", gold)}
      {dot(210, 82, blue)}
      {dot(550, 82, gold)}
      {label(68, 86, "Vo₁", blue, 14, "end")}
      {label(692, 86, "Vo₂", gold, 14, "start")}
      {[0, 1].map((j) => {
        const x = j ? 550 : 210,
          c = j ? gold : blue,
          r = (j ? g.iss2 : g.iss1) / v.iss;
        return (
          <g key={j}>
            {mos(x - 75, 163, 1, c, false, false, true)}
            {mos(x + 75, 163, -1, c, false, false, true)}
            {label(x - 131, 167, "v+", c)}
            {label(x + 131, 167, "v−", c)}
            {label(x, 151, j ? "B · 交叉" : "A · 同向", c, 15)}
            {label(x, 174, fmt(j ? g.gmB : g.gmA, "S"), white)}
            {flow("M" + (x - 75) + " 191v8h150v-8", c, r / 2)}
            {dot(x, 199, c)}
            {flow("M" + x + " 199V225H" + (j ? 465 : 295) + "V237", c, r)}
            {label(
              x,
              244,
              "ISS" + (j ? "₂  " : "₁  ") + fmt(j ? g.iss2 : g.iss1, "A"),
              c,
              15,
            )}
            {mos(j ? 465 : 295, 265, j ? -1 : 1, c, false, false, true)}
            {label(j ? 543 : 217, 269, j ? "Vctrl−" : "Vctrl+", c)}
          </g>
        );
      })}
      {wire("M295 293V302H465V293M380 302V310M380 342V350", mint)}
      {dot(380, 302, mint)}
      {source(380, 326)}
      {ground(380, 350)}
      {label(410, 330, fmt(v.iss, "A"), mint, 14, "start")}
      {label(380, 259, "Av", gray)}
      {label(380, 280, fmt(g.avNet, "V/V"), mint, 17)}
      {label(79, 328, "A₁ + B₂ → Vo₁", blue)}
      {label(681, 328, "A₂ + B₁ → Vo₂", gold)}
    </>
  );
}

export function DiffSchematic({
  d,
  a,
  t,
  view,
  setView,
  go,
  links,
  note,
  jump,
  active: linked,
  zoom,
  expand,
}: {
  d: DiffDesign;
  a: DiffAnalysis;
  t: LargeSignalPoint;
  view: View;
  setView: (v: View) => void;
  go: (t: CrossLabTarget) => void;
  links: CrossLabTarget[];
  note: string;
  jump: (key: Field) => void;
  active?: Field;
  zoom: boolean;
  expand: (value: boolean) => void;
}) {
  const { eff: e, matrix: m } = a,
    { values: v, patches: p } = d,
    gil = d.experiment === "gilbert";
  const half = view === "dm-half",
    cm = view === "cm-equiv",
    ac = view === "small-signal",
    orig = view === "original";
  const { n: cn, p: cp } = stacks(d),
    split = e.rs > 0 && d.degenTopo === "split-tail";
  const extended = cn || cp,
    H = gil ? 370 : extended ? 482 : 360;
  const oy = cp ? 169 : 108,
    gy = oy + (cn ? 132 : 70),
    sy = gy + 28,
    ty = sy + 51;
  const matched =
    e.gm1 === e.gm2 &&
    e.ro1 === e.ro2 &&
    (e.rd1 === e.rd2 || d.load !== "resistor");
  const virtual =
    d.inputPattern === "pure-dm" &&
    matched &&
    !p.pseudoDiff &&
    Math.abs(t.vdiff) < 1e-8 &&
    !split;
  const active = d.load !== "resistor";
  const target = targets(d);
  type Area = [
    field: Field,
    name: string,
    x: number,
    y: number,
    width: number,
    height: number,
  ];
  // Use the same branch coordinates as the drawing so that the hit regions
  // follow changes in stack height and the half-circuit transformations.
  const areas: Area[] = [];
  if (orig) areas.push(["vdd", "电源 VDD", 305, 0, 150, 23]);
  if (gil) {
    areas.push(
      ["iss", "总尾电流", 357, 306, 150, 42],
      [target.gilbert, "净增益", 312, 246, 136, 46],
    );
    for (const j of [0, 1]) {
      const x = j ? 550 : 210;
      areas.push(
        ["rd", j ? "右侧负载" : "左侧负载", j ? 535 : 97, 30, 128, 48],
        ["gilbertVinAmp", j ? "信号 B" : "信号 A", x - 151, 137, 302, 50],
        [
          target.gilbert,
          j ? "B 支路控制" : "A 支路控制",
          j ? 450 : 145,
          227,
          165,
          65,
        ],
      );
    }
  } else if (!half && !p.pseudoDiff) {
    if (split && !cm) {
      areas.push(
        ["rs", "桥接电阻 2RS", 304, ty - 33, 152, 44],
        ["vcm", "桥接中点", 318, ty + 12, 124, 25],
      );
    } else {
      areas.push([
        "vcm",
        "尾节点 VP",
        cm ? 367 : 302,
        ty - 34,
        cm ? 200 : 156,
        46,
      ]);
      if (orig) areas.push(["iss", "尾电流 ISS", 359, ty + 16, 144, 42]);
      if (p.rss) areas.push(["rss", "尾阻 RSS", 148, ty + 12, 157, 51]);
      if (p.cp) areas.push(["cp", "尾电容 CP", 509, ty + 12, 168, 51]);
    }
  }
  function hotspots() {
    return areas.map(([field, name, x, y, width, height], i) => (
      <g
        key={name + i}
        data-node={field}
        data-linked={linked === field || undefined}
        role="button"
        aria-label={"调节" + name}
        tabIndex={0}
        onClick={() => jump(field)}
        onKeyDown={(ev) => {
          if (ev.key === " " || ev.key === "Enter") {
            ev.preventDefault();
            jump(field);
          }
        }}
      >
        <title>{name} · 点击定位参数</title>
        <rect x={x} y={y} width={width} height={height} rx="6" />
      </g>
    ));
  }
  function branch(j: number) {
    const x = cm ? 380 : half ? (j ? 555 : 205) : j ? 538 : 222,
      s = j ? -1 : 1,
      c = cm ? mint : j ? gold : blue;
    const i = j ? t.id2 : t.id1,
      r = i / Math.max(1e-15, t.id1 + t.id2);
    const g = j ? t.vin2 : t.vin1,
      vo = j ? t.vout2 : t.vout1,
      gs = j ? t.vgs2 : t.vgs1;
    const len = cm ? 150 : 114,
      xg = x - len * s,
      xo = x + 68 * s,
      ym = gy - 2;
    const rd = (j ? e.rd2 : e.rd1) / (cm ? 2 : 1),
      dr = cp ? 1 : 0;
    const anchor = s > 0 ? "end" : "start",
      a2 = s > 0 ? "start" : "end";
    const lead = (d: string) =>
      orig ? flow(d, c, Math.min(1, r)) : wire(d, c);
    const drop = e.rs > 0 && (!split || half) && !(cm && split);
    const side = cm ? "共模" : j ? "右" : "左";
    const output = j ? target.right : target.output;
    const add = (
      key: Field,
      name: string,
      offset: number,
      y: number,
      width: number,
      height: number,
    ) =>
      areas.push([
        key,
        side + name,
        x + s * offset - (j ? width : 0),
        y,
        width,
        height,
      ]);
    add(
      active ? "gmP" : output,
      "负载",
      active ? -44 : -15,
      34,
      active ? 97 : 115,
      57,
    );
    if (d.load === "hybrid") add("alpha", "恒流分担", 58, 34, 110, 70);
    if (cp) add("gmCasP", "PMOS 叠接管", -87, 99, 135, 51);
    if (cn) add("gmCasN", "NMOS 叠接管", -87, oy + 18, 135, 51);
    add(output, "输出", -174, oy - 19, 103, 40);
    const field: Field = orig ? (j ? "vin2" : "vin1") : cm ? "vcm" : "vdiff";
    add(field, "输入", -len - 100, gy - 24, 108, 47);
    add(
      target.device,
      "输入管",
      ac ? -102 : -45,
      gy - 23,
      ac ? 128 : 182,
      ac ? 48 : 40,
    );
    if (p.clm || p.body)
      add(
        target.body,
        p.body ? "体效应" : "沟道调制",
        ac ? 33 : 34,
        ac ? gy - 25 : gy + 17,
        ac ? 68 : 103,
        ac ? 50 : 20,
      );
    if (drop) add("rs", "退化电阻", -110, sy + 3, 123, 43);
    if (split && !cm && !half && !p.pseudoDiff) {
      add("iss", "尾电流", -94, ty + 17, 112, 45);
      if (p.rss || p.cp)
        add(p.rss ? "rss" : "cp", "尾阻抗", 49, ty + 13, 85, 46);
    }
    if (orig)
      areas.push(["vdiff", side + "支路电流", j ? 611 : 7, 23, 142, 47]);
    return (
      <g
        key={j}
        className="dx-leg"
        style={
          {
            "--shift": (cm ? -150 : half ? 40 * s : 0) + "px",
          } as React.CSSProperties
        }
      >
        {dot(x, 24, c)}
        {!active ? (
          <>
            {lead("M" + x + " 24V43M" + x + " 87V" + (gy - 28))}
            {res(x, 43, 44, c)}
            {label(
              x + 24 * s,
              62,
              cm ? "RD / 2" : "RD" + (j ? "₂" : "₁"),
              gray,
              13,
              a2,
            )}
            {label(x + 24 * s, 80, fmt(rd, "Ω"), white, 14, a2)}
          </>
        ) : (
          <>
            {wire("M" + x + " 24V36M" + x + " 92V" + (cp ? 97 : oy), c)}
            {mos(x, 64, s, c, true, true)}
            {label(
              x + 25 * s,
              67,
              cp
                ? "M" + (j ? 8 : 7)
                : d.load === "pmos-cs"
                  ? "P" + (j ? 2 : 1)
                  : "Pᴅ",
              c,
            )}
            {d.load === "pmos-cs" ? (
              label(x - s * 60, 68, "VBₚ", gray)
            ) : (
              <>
                {wire("M" + (x - 41 * s) + " 64v34h" + 41 * s, c)}
                {dot(x, 98, c)}
              </>
            )}
            {d.load === "hybrid" && (
              <>
                {wire("M" + (x + 100 * s) + " 24v12m0 56v16H" + x, c)}
                {dot(x + 100 * s, 24, c)}
                {mos(x + 100 * s, 64, -s, c, true, true)}
                {!j && label(380, 68, "VB", gray, 12)}
                {label(x + 76 * s, 48, "α", c, 13)}
              </>
            )}
            {cp && (
              <>
                {mos(x, 125, s, c, true, true)}
                {wire("M" + x + " 153V169", c)}
                {label(x - s * 62, 129, "VB₂", gray)}
                {label(x + 24 * s, 129, j ? "M6" : "M5", c)}
              </>
            )}
            {!cn && lead("M" + x + " " + oy + "V" + (gy - 28))}
          </>
        )}
        {cn && (
          <>
            {mos(
              x,
              oy + 39,
              s,
              c,
              false,
              p.body && d.bodyTie === "source",
              true,
            )}
            {wire("M" + x + " " + oy + "v11m0 56v37", c)}
            {label(x - s * 63, oy + 43, "VB₁", gray)}
            {label(x + s * 26, oy + 43, j ? "M4" : "M3", c)}
            {label(x + 48 * s, oy + 89, "vₓ" + (j ? "₂" : "₁"), gray, 12)}
          </>
        )}
        {wire("M" + x + " " + oy + "H" + (x - 68 * s), c)}
        {dot(x, oy, c)}
        {dot(x - 68 * s, oy, c, 3)}
        {label(
          x - 77 * s,
          oy - 4,
          cm ? "vout,CM" : j ? "Vout₂" : "Vout₁",
          c,
          13,
          anchor,
        )}
        {label(
          x - 77 * s,
          oy + 15,
          orig
            ? fmt(vo, "V")
            : fmt(cm ? m.aCmCm : j ? m.avSe2Dm : m.avSe1Dm, "V/V"),
          white,
          15,
          anchor,
        )}
        {wire("M" + xg + " " + gy + "H" + (x - (ac ? 32 : 41) * s), c)}
        {dot(xg, gy, c, 3.6)}
        {ac ? (
          <>
            {dot(x - 32 * s, gy, c)}
            {acMos(x, gy, s, c, !!p.clm, p.body && d.bodyTie === "ground")}
          </>
        ) : (
          mos(x, gy, s, c, false, d.bodyTie === "source")
        )}
        {label(
          xg - s * 9,
          ym - 5,
          orig ? (j ? "Vin₂" : "Vin₁") : cm ? "vicm" : j ? "−vid/2" : "+vid/2",
          c,
          14,
          anchor,
        )}
        {orig && label(xg - s * 9, ym + 15, fmt(g, "V"), white, 15, anchor)}
        {!ac && (
          <>
            {label(
              x + 39 * s,
              gy - 11,
              cm ? "2gₘ" : j ? "M2" : "M1",
              white,
              15,
              a2,
            )}
            {label(
              x + 39 * s,
              gy + 10,
              orig
                ? "VGS " + fmt(gs, "V")
                : cm
                  ? fmt(e.gmAvg * 2, "S")
                  : fmt(j ? e.gm2 : e.gm1, "S"),
              gray,
              13,
              a2,
            )}

            {(p.clm || p.body) &&
              label(
                x + 39 * s,
                gy + 29,
                p.body
                  ? d.bodyTie === "source"
                    ? "B = S"
                    : "gₘᵦ " + fmt(j ? e.gmb2 : e.gmb1, "S")
                  : "rₒ " + fmt(j ? e.ro2 : e.ro1, "Ω"),
                gray,
                12,
                a2,
              )}
          </>
        )}
        {drop ? (
          <>
            {lead("M" + x + " " + sy + "v6m0 39v6")}
            {res(x, sy + 6, 39, c)}
            {label(
              x - 21 * s,
              sy + 30,
              cm ? "RS / 2" : fmt(e.rs, "Ω"),
              c,
              13,
              anchor,
            )}
          </>
        ) : (
          lead("M" + x + " " + sy + "V" + ty)
        )}
        {half || p.pseudoDiff ? (
          <>
            {ground(x, ty, c)}
            {label(x, ty + 36, p.pseudoDiff ? "GND" : "虚交流地", mint, 14)}
            {half &&
              label(x, ty + 62, fmt(j ? m.avSe2Dm : m.avSe1Dm, "V/V"), c, 18)}
          </>
        ) : split && !cm ? (
          <>
            {dot(x, ty, c)}
            {wire("M" + x + " " + ty + "v21m0 32v15", mint)}
            {source(x, ty + 37)}
            {ground(x, ty + 68)}
            {label(x - 24 * s, ty + 42, "ISS/2", mint, 14, anchor)}
            {(p.rss || p.cp) && (
              <>
                {wire("M" + x + " " + ty + "h" + 65 * s + "v11m0 42v15", gray)}
                {res(x + 65 * s, ty + 11, 42, gray)}
                {ground(x + 65 * s, ty + 68)}
                {label(x + 104 * s, ty + 49, "2Zₛₛ", gray)}
              </>
            )}
          </>
        ) : (
          !cm && lead("M" + x + " " + ty + "H380")
        )}
        {orig && d.experiment === "signals" && (
          <g>
            <rect
              x={j ? 679 : 33}
              y="221"
              width="48"
              height="74"
              fill="#21334a"
              rx="3"
            />
            <rect
              x={j ? 679 : 33}
              y={295 - Math.min(1, Math.max(0, g / v.vdd)) * 74}
              width="48"
              height={Math.min(1, Math.max(0, g / v.vdd)) * 74}
              fill={c}
              rx="3"
              opacity=".86"
            />
            {label(j ? 703 : 57, 313, j ? "Vin₂" : "Vin₁", c)}
          </g>
        )}
        {orig && (
          <g>
            {label(j ? 682 : 78, 36, j ? "ID₂  ↓" : "ID₁  ↓", c, 13)}
            {label(j ? 682 : 78, 63, fmt(i, "A"), c, 21)}
          </g>
        )}
      </g>
    );
  }

  const tail = ty + 74;
  const l = links.find(
    (l) => l.ampTopology === (cm ? "sf" : extended ? "cascode" : "cs"),
  );
  const msg = !orig && !matched ? "失配时半电路仅作对称参考" : note;
  return (
    <section
      className="dx-schematic"
      data-zoom={zoom || undefined}
      onKeyDown={(e) => {
        if (e.key === "Escape") expand(false);
      }}
    >
      <div className="dx-row dx-view">
        {gil ? (
          <b>交叉耦合 · 电流合成</b>
        ) : (
          <Seg
            items={{
              original: "原理图",
              "dm-half": "差模半电路",
              "cm-equiv": "共模等效",
              "small-signal": "小信号",
            }}
            value={view}
            set={setView}
          />
        )}
        <div className="dx-view-tools">
          {orig || ac ? (
            <span
              className={
                "dx-status " +
                (!gil && (a.icmr.warnings.length || m.status !== "ok") && orig
                  ? "bad"
                  : "")
              }
              title={[msg, ...a.warnings].join(" · ")}
            >
              {msg}
            </span>
          ) : (
            l && (
              <button className="dx-link" onClick={() => go(l)}>
                {cm
                  ? "Source Follower"
                  : extended
                    ? "Cascode"
                    : "Common Source"}{" "}
                ↗
              </button>
            )
          )}
          <button
            className="dx-zoom"
            aria-pressed={zoom}
            aria-label={zoom ? "还原电路" : "放大电路"}
            title={zoom ? "还原电路" : "放大电路"}
            onClick={() => expand(!zoom)}
          >
            <Icon name={zoom ? "restore" : "max"} size={15} />
          </button>
        </div>
      </div>
      <svg
        role="group"
        aria-label="差分电路"
        viewBox={"0 0 760 " + H}
        key={view + d.experiment}
      >
        {gil ? (
          <Gilbert d={d} a={a} />
        ) : (
          <>
            {wire(cm ? "M325 24H435" : "M106 24H654", gray)}
            {label(
              380,
              16,
              orig ? "VDD   " + fmt(v.vdd, "V") : "交流地",
              white,
              14,
            )}
            {branch(0)}
            {!cm && branch(1)}
            {half && (
              <>
                <path
                  d={"M380 42V" + (H - 18)}
                  stroke={gray}
                  strokeDasharray="4 6"
                  opacity=".4"
                />
                {label(
                  380,
                  H - 14,
                  matched
                    ? "每侧只承受一半差模输入"
                    : "失配 · 对称拆分失效，数值取完整网络",
                  matched ? gray : red,
                  13,
                )}
              </>
            )}
            {!half &&
              !p.pseudoDiff &&
              (split && !cm ? (
                <>
                  {wire("M222 " + ty + "H359m42 0H538", mint)}
                  <g transform={"translate(359 " + ty + ") rotate(-90)"}>
                    {res(0, 0, 42, mint)}
                  </g>
                  {label(380, ty - 12, "2RS  " + fmt(2 * e.rs, "Ω"), mint, 14)}
                  {label(380, ty + 28, "中点 " + fmt(t.vp, "V"), white, 14)}
                  {label(380, ty + 67, "双尾源 · 关注噪声与失配", gray, 12)}
                </>
              ) : (
                <>
                  {dot(380, ty, mint, 5)}
                  {orig && (
                    <circle cx={380} cy={ty} r="10" fill={mint} opacity=".2" />
                  )}
                  {label(
                    cm ? 402 : 380,
                    ty - 13,
                    orig
                      ? "VP  " + fmt(t.vp, "V")
                      : cm
                        ? "vₚ / vcm  " + fmt(m.vpOverVcm)
                        : "vₚ / vid  " + fmt(m.vpOverVid),
                    mint,
                    16,
                    cm ? "start" : "middle",
                  )}
                  {orig ? (
                    <>
                      {flow("M380 " + ty + "v21m0 32v21", mint, 0.9)}
                      {source(380, ty + 37)}
                      {label(
                        405,
                        ty + 42,
                        "ISS  " + fmt(v.iss, "A"),
                        mint,
                        15,
                        "start",
                      )}
                      {ground(380, tail, mint)}
                    </>
                  ) : (
                    !p.rss &&
                    !p.cp && (
                      <>
                        {wire("M380 " + ty + "v34", mint)}
                        {label(380, ty + 58, "理想尾源 · 交流开路", mint)}
                      </>
                    )
                  )}
                  {p.rss && (
                    <>
                      {wire("M380 " + ty + "h-90v16m0 42v16", mint)}
                      {dot(290, ty, mint)}
                      {res(290, ty + 16, 42, mint)}
                      {ground(290, tail, mint)}
                      {label(
                        273,
                        ty + 42,
                        "RSS  " + fmt(e.rss, "Ω"),
                        mint,
                        14,
                        "end",
                      )}
                    </>
                  )}
                  {p.cp && (
                    <>
                      {wire(
                        "M380 " + ty + "h145v33m-12 0h24m-24 7h24m-12 0v34",
                        mint,
                      )}
                      {dot(525, ty, mint)}
                      {label(
                        545,
                        ty + 42,
                        "CP  " + fmt(e.cp * 1e15) + " fF",
                        mint,
                        14,
                        "start",
                      )}
                      {ground(525, tail, mint)}
                    </>
                  )}
                  {virtual &&
                    orig &&
                    label(380, H - 7, "纯差模小信号 · 虚交流地", gray, 12)}
                  {cm &&
                    label(
                      380,
                      H - 7,
                      matched
                        ? "两支路并联，电流同向叠加"
                        : "失配时无法精确合并",
                      matched ? gray : red,
                    )}
                </>
              ))}
            {ac &&
              label(380, H - 7, "受控源向下为正 · B₀ 为衬底交流地", gray, 12)}
          </>
        )}
        {hotspots()}
      </svg>
    </section>
  );
}
