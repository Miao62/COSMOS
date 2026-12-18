import type { Chapter, Result } from "../../spectral/catalog";
import type { Params } from "../../spectral/frequency";
import { abs, at, c, eng as E, sub, TAU, phase } from "../../spectral/math";
import { commonSource, ota } from "../../spectral/frequency";
const blue = "#84bcff",
  gold = "#e2af7e",
  aqua = "#6bd1c6",
  wire = "#9eafc3",
  ink = "#101923";
const path = (d: string, stroke = wire, flow = false) => (
  <path
    d={d}
    fill="none"
    stroke={stroke}
    strokeWidth={flow ? 2 : 1.75}
    className={flow ? "sp-flow" : ""}
  />
);
const label = (x: number, y: number, t: string, color = wire, size = 14) => (
  <text x={x} y={y} fontSize={size} fill={color} textAnchor="middle">
    {t}
  </text>
);
const arrow = (x: number, y: number, angle = 0, color = aqua) => (
  <path
    d="M-7 -4L1 0L-7 4Z"
    fill={color}
    transform={"translate(" + x + " " + y + ") rotate(" + angle + ")"}
  />
);
const dot = (x: number, y: number, clr = aqua) => (
  <circle cx={x} cy={y} r="3.6" fill={clr} />
);
const ground = (x: number, y: number) => (
  <g transform={"translate(" + x + " " + y + ")"}>
    {path("M0 0v7m-11 0h22m-18 4h14m-10 4h6")}
  </g>
);
const blockShape = (
  x: number,
  y: number,
  name: string,
  v: string,
  col = blue,
  w = 118,
) => (
  <g>
    <rect
      x={x - w / 2}
      y={y - 27}
      width={w}
      height="54"
      rx="5"
      fill={ink}
      stroke={col}
    />
    {label(x, y - 4, name, col, 15)}
    {label(x, y + 16, v, "#c8d4df", 13)}
  </g>
);
function passiveShape(
  x: number,
  y: number,
  name: string,
  cap = false,
  h = false,
  len = 60,
) {
  return (
    <g transform={"translate(" + x + " " + y + ")"}>
      <g transform={h ? "rotate(-90)" : ""}>
        {path("M0 " + -len / 2 + "V-18M0 18V" + len / 2)}
        {path(
          cap
            ? "M0 -18V-4M-13 -4H13M-13 4H13M0 4V18"
            : "M0 -18l-6 3 12 6-12 6 12 6-12 6 12 6-6 3",
          cap ? gold : blue,
        )}
      </g>
      {label(h ? 0 : 28, h ? -18 : 5, name, cap ? gold : blue)}
    </g>
  );
}
function transistorShape(
  x: number,
  y: number,
  n: string,
  mirror = false,
  pm = false,
) {
  return (
    <g transform={"translate(" + x + " " + y + ")"}>
      <g transform={mirror ? "scale(-1 1)" : ""}>
        {path(
          "M0 -30V-14H-15V14H0V30M-21 -17V17M-51 0H" + (pm ? "-29" : "-21"),
        )}
        {pm && (
          <circle cx="-25" r="4" stroke={wire} strokeWidth="1.6" fill={ink} />
        )}
        {arrow(pm ? -14 : 0, pm ? -14 : 14, pm ? 180 : 0, wire)}
      </g>
      {label(mirror ? -26 : 26, 5, n, blue)}
    </g>
  );
}
const noise = (
  x: number,
  y: number,
  t: string,
  on: boolean,
  fn: () => void,
) => (
  <g
    role="button"
    aria-label={t + " 噪声"}
    tabIndex={0}
    onClick={fn}
    onKeyDown={(e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        fn();
      }
    }}
    style={{ cursor: "pointer" }}
    transform={"translate(" + x + " " + y + ")"}
  >
    <circle r="14" fill={on ? "#59412b" : ink} stroke={gold} />
    {path("M-9 0h3l2-5 3 10 3-7 2 4 2-2h3", gold)}
    <title>{t}</title>
  </g>
);
type Props = {
  ch: Chapter;
  id: string;
  p: Params;
  r: Result;
  probe: number;
  focus: string;
  controls: string[];
  jump: (k: string) => void;
  activeControl: string;
  part: number;
  choose: (n: number) => void;
  change: (k: string, v: number) => void;
  equiv: boolean;
};
export function Circuit({
  ch,
  id,
  p,
  r,
  probe,
  focus,
  controls,
  jump,
  activeControl,
  part,
  choose,
  change,
  equiv,
}: Props) {
  const link = (
    key: string | undefined,
    name: string,
    shape: React.ReactElement,
    x: number,
    y: number,
    w: number,
    h: number,
  ) => {
    if (!key || !controls.includes(key)) return shape;
    const open = () => jump(key);
    return (
      <g
        role="button"
        tabIndex={0}
        aria-label={"调节 " + name}
        data-adjust={key}
        className={"sp-adjust" + (activeControl === key ? " active" : "")}
        onClick={open}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            open();
          }
        }}
      >
        <title>定位 {name} 参数</title>
        <rect
          x={x - w / 2}
          y={y - h / 2}
          width={w}
          height={h}
          rx={5}
          className="sp-target"
        />
        {shape}
      </g>
    );
  };
  function passive(...arg: Parameters<typeof passiveShape>) {
    const [x, y, name, , horizontal] = arg;
    const mapped: Record<string, string> = {
      R: "rd",
      RD: "rd",
      "RD₁": "rd",
      "RD₂": "mis",
      RS: "rs",
      RB: "rb",
      Rss: "rss",
      Cp: "cp",
      CL: "cl",
      C: "cl",
      Co: "cl",
      Cgs: "gs",
      Cgd: "gd",
      CB: "cb",
      "C₁": "c1",
      "C₂": "c2",
      "R₁": "b",
      "R₂": "b",
      Zi: "rin",
      Zo: "rout",
    };
    return link(
      mapped[name],
      name,
      passiveShape(...arg),
      x,
      y,
      horizontal ? 42 : 26,
      horizontal ? 24 : 42,
    );
  }
  function fet(...arg: Parameters<typeof transistorShape>) {
    const [x, y, n] = arg;
    const key =
      n === "M₁"
        ? "gm"
        : id === "ota"
          ? n === "M₂"
            ? "gm"
            : "gm2"
          : id === "diff"
            ? "gm"
            : "gm2";
    return link(
      ch === "noise" ? undefined : key,
      n,
      transistorShape(...arg),
      x,
      y,
      46,
      44,
    );
  }
  function box(...arg: Parameters<typeof blockShape>) {
    const [x, y, n, , , w = 118] = arg;
    const key =
      n === "β(s)"
        ? "b"
        : ["A(s)", "A₀ / Lin Lout", "tanh · A"].includes(n)
          ? "a"
          : undefined;
    return link(key, n, blockShape(...arg), x, y, w + 6, 60);
  }
  const node = (x: number, y: number, n: string, dx = 0, dy = -12) => (
    <g>
      {focus === n && <circle cx={x} cy={y} r="14" fill={aqua} opacity=".24" />}
      {dot(x, y)}
      {label(x + dx, y + dy, n, aqua)}
    </g>
  );
  const tag = (i: number, x: number, y: number) =>
    ch === "noise" &&
    r.parts?.[i] &&
    noise(x, y, r.parts[i].name, i === part, () => choose(i));
  const D = r.labels,
    cs = commonSource(p);
  function render() {
    if (equiv && id === "ota") {
      const model = ota(p),
        a = at(model.fast, probe),
        b = at(model.slow, probe),
        sum = at(model.exact, probe),
        k = 92 / Math.max(abs(sum), abs(a), abs(b), 1e-28);
      const arrowVec = (x: number, y: number, v: typeof a, color: string) => (
        <g>
          {path("M" + x + " " + y + "l" + v.re * k + " " + -v.im * k, color)}
          {arrow(x + v.re * k, y - v.im * k, -phase(v), color)}
        </g>
      );
      return (
        <>
          {path("M48 115H269M152 10V221", "#37495d")}
          {label(275, 120, "Re")}
          {label(164, 18, "j")}
          {arrowVec(152, 115, sum, aqua)}
          {arrowVec(152, 115, a, blue)}
          {arrowVec(152 + a.re * k, 115 - a.im * k, b, gold)}
          {label(409, 45, E(probe, "Hz"), wire, 16)}
          {[a, b, sum].map((v, i) => (
            <g key={i}>
              {label(
                410,
                84 + i * 37,
                ["快路径", "慢路径", "合成"][i] +
                  "     " +
                  E(abs(v)) +
                  " ∠ " +
                  E(phase(v), "°"),
                [blue, gold, aqua][i],
                16,
              )}
            </g>
          ))}
          {label(
            405,
            205,
            "镜像修正  " + E(abs(at(model.mirror, probe))),
            wire,
          )}
        </>
      );
    }
    if (equiv && id === "topology") {
      const d = 1 + p.a * p.b,
        zi = p.rin * (p.ret ? 1 / d : d),
        zo = p.rout * (p.sense ? d : 1 / d);
      return (
        <>
          {[zi, zo].map((z, i) => (
            <g key={i} transform={"translate(" + i * 290 + " 0)"}>
              {path("M75 97V55H206M75 137V184H206")}
              {path("M75 97V55H206", aqua, true)}
              {arrow(164, 55)}
              <circle cx="75" cy="117" r="20" stroke={blue} fill={ink} />
              {label(75, 122, "1 V", blue)}
              {ground(75, 184)}
              {passive(206, 119.5, i ? "Zo" : "Zi", false, false, 129)}
              {label(
                143,
                35,
                (i ? "输出" : "输入") + "  " + E(z, "Ω"),
                blue,
                16,
              )}
              {label(146, 222, "I = " + E(1 / z, "A"), aqua, 15)}
              {label(
                140,
                124,
                (i ? p.sense : !p.ret) ? "× D" : "÷ D",
                gold,
                16,
              )}
            </g>
          ))}
        </>
      );
    }

    if (id === "stats" || id === "refer")
      return (
        <>
          {box(
            145,
            65,
            id === "stats" ? "A · Gaussian" : "eₙ",
            id === "stats" ? D[0] : "A(f)",
          )}
          {box(
            145,
            183,
            id === "stats" ? "B · Gaussian" : "iₙ",
            id === "stats" ? D[1] : "Zs(f) A(f)",
            gold,
          )}
          {path("M204 65H345V104M204 183H345V144M365 124H518", wire)}
          {path("M204 65H345V104M204 183H345V144M365 124H518", aqua, true)}
          {arrow(345, 104, 90)}
          {arrow(345, 144, -90)}
          {arrow(518, 124)}
          <circle cx="345" cy="124" r="19" stroke={aqua} fill={ink} />
          {label(345, 130, "Σ", aqua, 18)}
          {label(160, 128, "ρ = " + E(p.rho), aqua)}
          {label(453, 110, D[2] ?? "Sout", aqua)}
          {tag(0, 70, 65)}
          {tag(1, 70, 183)}
        </>
      );
    if (["rc", "psd", "ktc", "enbw", "resistor"].includes(id)) {
      const high = !!p.high,
        n = id === "resistor" && p.norton;
      return (
        <>
          {id === "resistor" ? (
            <>
              {path(
                n
                  ? "M180 62H424M180 62V98M180 138V192H330"
                  : "M180 62V98M180 138V192",
              )}
              {n
                ? passive(330, 127, "R", false, false, 130)
                : passive(302, 62, "R", false, true, 244)}
              <circle cx="180" cy="118" r="20" fill={ink} stroke={blue} />
              {n ? (
                <>
                  {path("M180 130v-24", blue)}
                  {arrow(180, 106, -90, blue)}
                </>
              ) : (
                label(180, 125, "∿", blue, 24)
              )}
              {ground(180, 192)}
              {label(138, 122, n ? "iₙ" : "vₙ", gold)}
              {node(424, 62, "Y")}
              {tag(0, 377, 112)}
            </>
          ) : (
            <>
              {passive(240, 70, high ? "C" : "R", high, true, 254)}
              {node(113, 70, "IN")}
              {node(367, 70, "Y")}
              {passive(367, 132, high ? "R" : "C", !high, false, 124)}
              {ground(367, 194)}
              {path("M113 70H216M264 70H367V109", aqua, true)}
              {arrow(326, 70)}
              {tag(0, 208, 39)}
              {label(195, 154, "τ = " + E(p.rd * p.cl, "s"), aqua, 16)}
              {label(195, 177, "fc = " + E(1 / TAU / p.rd / p.cl, "Hz"))}
            </>
          )}
        </>
      );
    }
    if (id === "miller") {
      const z = at({ n: [p.local, p.rd * p.gd], d: [1, p.rd * p.gd] }, probe),
        dv = abs(sub(c(1), z));
      return (
        <>
          {path(
            "M75 139H84M176 139H245M343 139H356M450 139H535M195 139V55M475 139V55",
          )}{" "}
          {label(91, 93, "|VY| " + E(abs(z), "V"), aqua)}
          {passive(335, 55, "Cgd", true, true, 280)}
          <path
            d="M245 96L343 139L245 182Z"
            stroke={blue}
            strokeWidth="1.7"
            fill={ink}
          />
          {label(282, 144, "Aᵥ", blue, 19)}
          {passive(130, 139, "RS", false, true, 92)}
          {passive(403, 139, "RD", false, true, 94)}
          {node(195, 139, "G", 0, 22)}
          {node(475, 139, "Y", 0, 22)}
          {dv * p.gd > 0 && path("M195 117V55H313M356 55H475V118", gold, true)}
          <g opacity={Math.min(1, Math.sqrt(dv * TAU * probe * p.gd * 1e5))}>
            <g className="sp-charge">
              <path stroke={blue} strokeWidth="4" d="M323 43v24" />
              <path stroke={gold} strokeWidth="4" d="M347 43v24" />
            </g>
          </g>
          {label(
            300,
            211,
            "|ΔV| = " +
              E(dv, "V") +
              "   ·   |iC| = " +
              E(dv * TAU * probe * p.gd, "A") +
              "   ·   |VG| = 1 V",
            aqua,
          )}
        </>
      );
    }
    if (id === "two")
      return (
        <>
          {path("M90 76H224M90 171H224M376 76H510M376 171H510")}
          {arrow(200, 76)}
          {arrow(400, 76, 180)}
          <rect
            x="224"
            y="41"
            width="152"
            height="164"
            rx="6"
            fill={ink}
            stroke={blue}
          />
          {label(300, 115, ["Z", "Y", "H", "G"][p.form], blue, 30)}
          {label(300, 145, D[0] + " = 0 · " + D[1], gold)}
          {[90, 510].map((x, i) => (
            <g key={x}>
              {dot(x, 76)}
              {dot(x, 171)}
              {label(x, 60, i ? "I₂" : "I₁")}
              {label(x + 30, 127, i ? "V₂" : "V₁")}
              {p.test === 1 - i &&
                D[1] === "短路" &&
                path("M" + x + " 76V171", gold)}
            </g>
          ))}
        </>
      );
    if (id === "virtual" || id === "capacitive") {
      const inv = id === "virtual" ? p.virtual === 2 : p.inv,
        cap = id === "capacitive";
      return (
        <>
          {path("M104 73H258M209 127H258M209 127V191M360 100H502M449 100V191")}
          <path
            d="M258 46L360 100L258 154Z"
            fill={ink}
            stroke={blue}
            strokeWidth="2"
          />
          {label(273, 78, "+", blue, 18)}
          {label(273, 131, "−", gold, 20)}
          {label(301, 105, cap ? "OTA" : "A", aqua, 18)}
          {inv ? ground(104, 73) : node(104, 73, "Vin")}
          {id === "virtual" && !p.virtual ? (
            path("M209 191H449")
          ) : (
            <>
              {" "}
              {passive(329, 191, cap ? "C₁" : "R₁", cap, true, 240)}
              {passive(132, 191, cap ? "C₂" : "R₂", cap, true, 154)}
              {inv ? node(55, 191, "Vin") : ground(55, 191)}
            </>
          )}
          {dot(449, 100)}
          {dot(209, 127)}
          {label(154, 114, cap ? "V−" : D[3], gold)}
          {label(499, 85, cap ? "Y" : D[2], aqua)}
          {path("M449 100V191H355M304 191H209V127H255", gold, true)}
          {arrow(255, 127, 0, gold)}
        </>
      );
    }
    if (ch === "feedback" && id !== "degen") {
      const disconnected = id === "loop" && p.b === 0;
      const cut = id === "breaking" && p.broken,
        top = id === "topology",
        load = id === "loading";
      return (
        <>
          {path(
            "M35 84H120M160 84H230M362 84H560M455 84V188H360M232 188H140V104",
          )}
          {path("M35 84H120M160 84H230M362 84H560", aqua, true)}
          {!disconnected && path("M455 84V188H360M232 188H140V104", gold, true)}
          {box(
            296,
            84,
            load ? "A₀ / Lin Lout" : id === "linearity" ? "tanh · A" : "A(s)",
            D[4],
            blue,
            132,
          )}
          {box(296, 188, "β(s)", D[5], gold, 128)}
          <circle cx="140" cy="84" r="20" fill={ink} stroke={wire} />
          {label(140, 89, "Σ", aqua, 17)}
          {label(114, 78, "+")}
          {label(126, 124, "−", gold, 18)}
          {arrow(120, 84)}
          {arrow(227, 84)}
          {arrow(559, 84)}
          {!disconnected && arrow(362, 188, 180, gold)}
          {!disconnected && arrow(140, 105, -90, gold)}
          {label(71, 60, "X  " + D[0])}
          {label(193, 61, (cut ? "Test  " : "E  ") + D[1], aqua, 13)}
          {label(496, 58, "Y  " + D[2], aqua)}
          {label(455, 213, (cut ? "Return  " : "βY  ") + D[3], gold)}
          {top && p.sense ? (
            <>{box(455, 84, "I", "串联", aqua, 55)}</>
          ) : (
            dot(455, 84)
          )}
          {top && (
            <>
              {label(99, 158, p.ret ? "并联 · I" : "串联 · V", blue)}
              {label(501, 142, p.sense ? "检测 I" : "并联 · V", aqua)}
            </>
          )}
          {load && (
            <>
              {label(146, 34, "g₂₂ = " + E(p.g22, "Ω"), gold)}
              {label(455, 34, "g₁₁ = " + E(p.g11, "S"), gold)}
            </>
          )}
          {id === "breaking" && (
            <g
              role="button"
              aria-label="切换断环"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  change("broken", +!cut);
                }
              }}
              onClick={() => change("broken", +!cut)}
              style={{ cursor: "pointer" }}
            >
              <rect x="167" y="71" width="48" height="28" fill="#0b1119" />
              {dot(171, 84)}
              {dot(211, 84)}
              {path(cut ? "M171 84L209 68" : "M171 84H211", gold)}
            </g>
          )}
        </>
      );
    }
    if (id === "gbw") {
      const n = p.stages,
        w = 486 / n;
      return (
        <>
          {path("M34 118H566", aqua, true)}
          {Array.from({ length: n }, (_, i) => (
            <g key={i} transform={"translate(" + (57 + w * i) + " 118)"}>
              <path
                d={"M0 -36L" + Math.min(107, w * 0.76) + " 0L0 36Z"}
                stroke={blue}
                fill={ink}
              />
              {label(Math.min(36, w * 0.21), 5, "A" + (i + 1), blue)}
            </g>
          ))}
          {label(
            300,
            198,
            "A₁ = " +
              E(p.gm * p.rd) +
              "     ·     BW₁ = " +
              E(1 / TAU / p.rd / p.cl, "Hz"),
            gold,
          )}
        </>
      );
    }
    if (id === "diff" || id === "pairNoise" || id === "ota") {
      const otaMode = id === "ota";
      return (
        <>
          {label(300, 12, "VDD", wire, 12)}
          {path(
            "M192 15H408M192 89V97M408 89V97M192 157V171H408V157M300 171V181M300 213V217",
          )}
          {otaMode ? (
            <>
              {fet(192, 45, "M₃", true, true)}
              {fet(408, 45, "M₄", false, true)}
              {path("M192 75V89M408 75V89M243 45H357M274 45V85H192")}
              {node(192, 85, "F", -18, 4)}
              {dot(274, 45)}
            </>
          ) : (
            <>
              {passive(192, 52, "RD₁", false, false, 74)}
              {passive(408, 52, "RD₂", false, false, 74)}
              {node(192, 89, "Y₁", -20, 4)}
            </>
          )}
          {fet(192, 127, "M₁")}
          {fet(408, 127, "M₂", true)}
          {label(113, 132, "Vin+", blue)}
          {label(487, 132, "Vin−", gold)}
          {node(408, 89, "Y", 18, 4)}
          {node(300, 171, "P", -17, -8)}
          <circle cx="300" cy="197" r="16" stroke={wire} fill={ink} />
          {path("M300 186v21")}
          {arrow(300, 207, 90)}
          {ground(300, 217)}
          {otaMode ? (
            <>
              {label(261, 203, "M₅")}
              {path("M192 85H274V45H357", gold, true)}
              {path("M408 96V78", aqua, true)}
              {label(88, 49, "镜像 · 慢", gold)}
              {label(508, 49, "直达 · 快", aqua)}
            </>
          ) : (
            <>
              {passive(379, 198, "Cp", true, false, 54)}
              {passive(205, 198, "Rss", false, false, 54)}
              {ground(205, 225)}
              {ground(379, 225)}
            </>
          )}
          {ch === "noise" && path("M192 153V92M408 153V92", gold, true)}
          {pickDevice("M1", 192, 127)}
          {pickDevice("M2", 408, 127)}
          {tag(0, 142, 101)}
          {tag(3, 459, 101)}
          {tag(6, 259, 198)}
          {tag(2, 154, 51)}
          {tag(5, 370, 51)}
        </>
      );
    }
    if (id === "mirrorNoise")
      return (
        <>
          {fet(173, 154, "M₁", true)}
          {fet(427, 154, "M₂")}
          {ground(173, 184)}
          {ground(427, 184)}
          {path("M173 40V124M173 96H238V154H224M362 154H376M427 50V124")}
          {passive(300, 154, "RB", false, true, 124)}
          {passive(362, 187, "CB", true, false, 66)}
          {ground(362, 220)}
          {node(173, 96, "F", -16, 4)}
          {node(427, 50, "Y")}
          {dot(362, 154)}
          {label(173, 28, "Iref")}
          {path("M238 154H280M321 154H376", gold, true)}
          {pickDevice("M₁", 173, 154)}
          {pickDevice("M₂", 427, 154)}
          {tag(0, 119, 155)}
          {tag(1, 482, 155)}
          {tag(2, 300, 98)}
        </>
      );
    const single = id === "single",
      sf = id === "sf" || (single && p.amp === 3),
      cg = id === "cg" || (single && p.amp === 4),
      cas = id === "cas" || (single && p.amp === 5),
      de = id === "degen",
      act = single && (p.amp === 1 || p.amp === 2),
      mos = id === "mos" || id === "flicker";
    function pickDevice(n: string, x: number, y: number) {
      const group =
        r.parts
          ?.map((v, i) => ({ ...v, i }))
          .filter((t) => t.name.startsWith(n)) ?? [];
      if (ch !== "noise" || !group.length) return null;
      const action = () =>
        choose(
          group[(group.findIndex((t) => t.i === part) + 1) % group.length].i,
        );
      return (
        <g
          role="button"
          aria-label={n + " 器件贡献"}
          tabIndex={0}
          style={{ cursor: "pointer" }}
          onClick={action}
          onKeyDown={(e) => {
            if (e.key === "Enter") action();
          }}
        >
          <rect
            x={x - 32}
            y={y - 22}
            width="64"
            height="44"
            rx="7"
            fill={gold}
            opacity={group.some((t) => t.i === part) ? 0.12 : 0}
          />
          <title>
            {group.map((v) => v.name + " " + E(100 * v.share, "%")).join(" · ")}
          </title>
        </g>
      );
    }
    const idx = (term: string) =>
      r.parts?.findIndex((t) => t.name.startsWith(term)) ?? -1;
    const Y = sf ? 163 : cas ? 60 : 86,
      M = sf ? 109 : cas ? 168 : 133;
    if (equiv && !cg && !sf && !cas)
      return (
        <>
          {node(152, 75, "G")}
          {node(509, 75, "Y")}
          {path("M134 75H165M319 75H509M150 190H508M300 190V202")}
          {passive(242, 75, "Cgd", true, true, 154)}
          {dot(319, 75)}
          {passive(86, 75, "RS", false, true, 96)}
          {node(38, 75, "IN")}
          {passive(150, 132.5, "Cgs", true, false, 115)}
          {passive(397, 132.5, "R", false, false, 115)}
          {dot(397, 75)}
          {passive(492, 132.5, "Co", true, false, 115)}
          {path("M319 75V112M319 154V190")}
          {path("M319 112l18 21-18 21-18-21Z", aqua)}
          {path("M319 122v22", aqua)}
          {arrow(319, 144, 90)}
          {label(274, 138, "gₘvgs", aqua)}
          {ground(300, 202)}
        </>
      );
    return (
      <>
        {!mos &&
          !sf &&
          !act &&
          passive(308, (Y + 10) / 2, "RD", false, false, Y - 10)}
        {act && (
          <>
            {fet(308, 40, "M₂", false, true)}
            {path("M308 70V86")}
            {label(230, 45, p.amp === 2 ? "Vin" : "Vb")}
          </>
        )}
        {!mos && label(281, 16, "VDD")}
        {cas && (
          <>
            {fet(308, 97, "M₂")}
            {path("M308 60V67M308 127V138")}
            {node(308, 133, "X", 18, 4)}
            {label(237, 102, "Vb")}
          </>
        )}
        {sf && path("M308 10V79M308 139V163")}
        {!sf && !cas && path("M308 86V103")}
        {fet(308, M, "M₁")}
        {!sf && !cg && !de && ground(308, M + 30)}
        {sf && (
          <>
            {passive(388, 190, "CL", true, false, 54)}
            {ground(388, 217)}
            {path("M308 163H388")}
            {node(308, 163, "S", -15, 6)}
            {single && (
              <>
                {path("M308 163V177M308 209V217")}
                <circle cx="308" cy="193" r="16" fill={ink} stroke={wire} />
                {path("M308 182v21")}
                {arrow(308, 203, 90)}
                {ground(308, 217)}
                {label(275, 199, "M₂")}
              </>
            )}
          </>
        )}
        {de && (
          <>
            {passive(308, 190, "RS", false, false, 54)}
            {ground(308, 217)}
            {node(308, 163, "S", -18, 7)}
            {path("M290 166H180V146", gold, true)}
            {arrow(180, 146, -90, gold)}
            {label(184, 191, "Vₛ = i RS", gold)}
          </>
        )}
        {!sf && (
          <>
            {path("M308 " + Y + "H456")}
            {node(456, Y, "Y")}
            {!mos && !de && (
              <>
                {passive(433, (Y + 198) / 2, "CL", true, false, 198 - Y)}
                {ground(433, 198)}
              </>
            )}
          </>
        )}
        {cg ? (
          <>
            {ground(257, M)}
            {path("M308 163V197H263")}
            {ch === "frequency"
              ? passive(183, 197, "RS", false, true, 160)
              : path("M103 197H263")}
            {node(308, 197, "S", 22, 4)}
            {node(103, 197, "IN")}
          </>
        ) : (
          <>
            {ch === "frequency"
              ? passive(150, M, "RS", false, true, 102)
              : path("M99 " + M + "H257")}
            {path("M201 " + M + "H257")}
            {node(99, M, "IN")}
            {node(231, M, "G")}
            {ch === "frequency" && (
              <>
                {path("M231 " + M + "V" + (cas ? 133 : sf ? 33 : 86))}
                {passive(
                  269.5,
                  cas ? 133 : sf ? 33 : 86,
                  "Cgd",
                  true,
                  true,
                  77,
                )}
                {sf ? (
                  <>
                    {passive(231, 136, "Cgs", true, false, 54)}
                    {path("M231 163H308")}
                  </>
                ) : (
                  <>
                    {passive(209, (M + 216) / 2, "Cgs", true, false, 216 - M)}
                    {ground(209, 216)}
                  </>
                )}
              </>
            )}
          </>
        )}
        {pickDevice("M₁", 308, M)}
        {(cas || act) && pickDevice("M₂", 308, cas ? 97 : 40)}
        {tag(0, 365, M)}
        {tag(idx("M₁ · 1/f"), 365, M + 34)}
        {tag(idx("RD"), 385, 39)}
        {tag(idx("M₂"), cas ? 375 : sf ? 254 : 225, cas ? 104 : sf ? 167 : 38)}
        {ch === "noise" && !sf && path("M318 " + Y + "H443", gold, true)}
        {ch === "frequency" && !cg && (
          <>
            {path("M200 " + M + "H250", blue, true)}
            {path(sf ? "M308 163H388" : "M308 " + Y + "H451", aqua, true)}
          </>
        )}
        {ch === "frequency" && cg && (
          <>
            {passive(375, 140, "Cgd", true, false, 108)}
            {ground(375, 194)}
            {path("M308 197H497")}
            {passive(497, 160, "Cgs + Csb", true, false, 74)}
            {ground(497, 108)}
            {path("M204 197H308V165", aqua, true)}
          </>
        )}
        {ch === "frequency" &&
          id === "cs" &&
          label(130, 50, "|Aᵥ| = " + E(abs(at(cs.exact, probe))), aqua)}
        {ch === "frequency" &&
          id === "cas" &&
          label(123, 61, "X · 低摆幅节点", aqua)}
        {mos &&
          label(
            166,
            48,
            "栅端折算 · " + E(p.bias ? (2 * p.id) / p.ov : p.gm, "S"),
            aqua,
          )}
      </>
    );
  }
  return (
    <svg
      className="sp-circuit"
      viewBox="0 0 600 242"
      role="group"
      aria-label="动态电路与信号路径"
    >
      {render()}
    </svg>
  );
}
