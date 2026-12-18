import {
  T,
  Wire,
  Dot,
  Mos,
  Source,
  R,
  Cap,
  Supply,
  Gnd,
  Group,
} from "../../studio/svg";
import {
  type Ctx,
  type Params,
  type Metric,
  mint,
  blue,
  gold,
  red,
  dim,
  violet,
  fmt,
} from "../../studio/types";
import type { OperatingPoint } from "../../analog/operating";
import {
  branchPoint,
  terminalTable,
  type Device,
  type BranchPoint,
} from "../../analog/opamp/stages";
import { Readout, GroundCap, Rows, Pin, i, v, f, r, num } from "./shared";

const bad = (m: Device) => m.region === "线性" || m.region === "反偏";
const trim = (s: string) => s.replace(" ", "");
type Props = {
  ctx: Ctx;
  o: OperatingPoint;
  point?: BranchPoint;
  design?: Params;
  allowStage?: boolean;
};

export function deviceProbe(
  ctx: Ctx,
  o: OperatingPoint,
  b: BranchPoint,
): Metric[] {
  const table = terminalTable(ctx.p, o, b);
  const d = table.devices.find((t) => t.id === ctx.focus);
  if (d)
    return [
      [d.id, o.valid ? d.region : "未偏置", "", d.id],
      ["I", o.valid ? d.current : null, "A", d.id],
      [d.type === "p" ? "VSG" : "VGS", !ctx.p.mode ? d.vgs : null, "V", d.id],
      [d.type === "p" ? "VSD" : "VDS", !ctx.p.mode ? d.vds : null, "V", d.id],
    ];
  const a = table.at[ctx.focus];
  if (Number.isFinite(a) && ctx.focus !== "VDD")
    return [
      [ctx.focus, o.valid ? a : null, "V", ctx.focus],
      ["M1", o.valid ? b.iL : null, "A", "M1"],
      ["M2", o.valid ? b.iR : null, "A", "M2"],
    ];
  return [
    ["M1", o.valid ? b.iL : null, "A", "M1"],
    ["M2", o.valid ? b.iR : null, "A", "M2"],
    [
      o.two ? "节点 E" : "节点 P",
      o.valid ? (o.two ? b.vE : b.vp) : null,
      "V",
      o.two ? "E" : "P",
    ],
    [
      o.differential ? "差分" : "输出",
      o.valid ? b.out : null,
      "V",
      o.differential ? "R" : "A",
    ],
  ];
}
export function DeviceTable({
  ctx,
  o,
  b,
}: {
  ctx: Ctx;
  o: OperatingPoint;
  b: BranchPoint;
}) {
  const table = terminalTable(ctx.p, o, b);
  if (ctx.p.mode)
    return (
      <p className="st-note">
        等效模式只使用整级 Gₘ、R 和 C。切到器件设计可查各管端电压与饱和余量。
      </p>
    );
  return (
    <>
      <Rows
        heads={["管号", "G · D · S", "电流", "过驱动", "饱和余量", "工作区"]}
        rows={table.devices.map((d) => [
          <button type="button" onClick={() => ctx.select(d.id)}>
            {d.id}
          </button>,
          d.gate + " · " + d.drain + " · " + d.source,
          o.valid ? i(d.current) : "—",
          v(d.ov),
          d.region === "截止" ? "—" : v(d.margin),
          <span style={{ color: bad(d) ? red : mint }}>
            {o.valid ? d.region : "工作点无效"}
          </span>,
        ])}
      />
      <p className="st-note">
        n 管体接地，p 管体接 VDD。IN1 在左，IN2 在右。饱和余量按 VDS−VOV 或
        VSD−|VOV| 计算。等于零记为边界，进入线性区后不再用该电流估计实际增益。
      </p>
    </>
  );
}

function loadPair(
  x1: number,
  x2: number,
  sy: number,
  y: number,
  cross: boolean,
  folded = false,
) {
  const center = (x1 + x2) / 2;
  return cross ? (
    <>
      <Wire
        d={
          "M" +
          x1 +
          " " +
          sy +
          "H" +
          (center - 32) +
          " M" +
          (center + 32) +
          " " +
          sy +
          "H" +
          x2
        }
        color={blue}
        id="CL"
      />
      <Cap x={center} y={sy} horizontal id="CL" color={blue} />
      <T x={center} y={sy - 15} size={12} id="CL" color={blue}>
        跨端 Cᴸ
      </T>
    </>
  ) : (
    <>
      {[x1, x2].map((x, j) => (
        <g key={j}>
          <Wire d={"M" + x + " " + sy + "V" + y} color={blue} id="CL" />
          <GroundCap x={x} y={y} id="CL" name={folded && j === 0 ? "" : "Cᴸ"} />
          {folded && j === 0 && (
            <T x={x - 20} y={y + 35} id="CL" color={blue} size={12}>
              Cᴸ
            </T>
          )}
        </g>
      ))}
    </>
  );
}
function KeyGate({
  left,
  right,
  y,
  label,
  id,
  color = gold,
}: {
  left: number;
  right: number;
  y: number;
  label: string;
  id: string;
  color?: string;
}) {
  return (
    <Group id={id}>
      <Wire
        d={"M" + (left + 42) + " " + y + "H" + (right - 42)}
        color={color}
      />
      <T x={(left + right) / 2} y={y - 13} size={12.5} color={color}>
        {label}
      </T>
    </Group>
  );
}
function Headroom({
  x,
  y,
  p,
  o,
}: {
  x: number;
  y: number;
  p: Params;
  o: OperatingPoint;
}) {
  const left = x,
    right = x + 190;
  const at = (v: number) => left + 190 * Math.max(0, Math.min(v / p.vdd, 1));
  // Frozen Vb1: X=Vb1−VGS3 is the upper limit of the input drain voltage.
  const inputHi = o.telescope ? Math.min(o.icmrHi, o.nodeE + p.vth) : o.icmrHi;
  const lo = Math.max(o.icmrLo, o.vmin),
    hi = Math.min(inputHi, o.vmax);
  return (
    <>
      <T x={x} y={y} anchor="start" color={dim} size={12}>
        跟随器 · 固定偏置
      </T>
      {[
        [o.icmrLo, inputHi, blue, "输入"],
        [o.vmin, o.vmax, gold, "输出"],
        [lo, hi, mint, "交集"],
      ].map(([a, b, ink, label], k) => {
        const yy = y + 30 + 41 * k,
          valid = Number(a) <= Number(b),
          color = valid ? String(ink) : red;
        return (
          <Group id={k ? "CM" : "inCM"} key={k}>
            <T x={x} y={yy - 7} anchor="start" size={12} color={color}>
              {label} {valid ? v(Number(a)) + " ~ " + v(Number(b)) : "空集"}
            </T>
            <path
              d={"M" + left + " " + (yy + 6) + "H" + right}
              stroke="#263b52"
              strokeWidth={4}
            />
            {valid && (
              <path
                d={"M" + at(Number(a)) + " " + (yy + 6) + "H" + at(Number(b))}
                stroke={color}
                strokeWidth={4}
                strokeLinecap="round"
              />
            )}
          </Group>
        );
      })}
    </>
  );
}

export function StageCircuit({
  ctx,
  o,
  point,
  design,
  allowStage = false,
}: Props) {
  const p = design ?? ctx.p;
  const b = point ?? branchPoint(p, o);
  const votes = terminalTable(p, o, b);
  const dc = ctx.view === "节点电压";
  const { two, differential, folded, telescope, valid } = o;
  const flow = (n: number) => (valid && Number.isFinite(n) ? n : 0);
  const voltage = (n: number) => (valid ? v(n) : "—");
  const device = (
    n: number,
    x: number,
    y: number,
    flip = false,
    gate?: string,
  ) => {
    const d = votes.devices.find((v) => v.id === "M" + n)!;
    const on = d.region !== "截止" && valid;
    const desc = p.mode
      ? "等效跨导未与尺寸联动"
      : bad(d)
        ? d.region + " · 裕量 " + v(d.margin)
        : d.region + " · " + i(d.current);
    const label =
      d.id +
      (dc && d.region !== "未定"
        ? " " + (bad(d) ? d.region : trim(v(d.ov)))
        : "");
    const role =
      n <= 2
        ? "04 差分输入对"
        : two && n === 6
          ? "03 共源驱动级"
          : d.source === "VDD"
            ? "05 偏置与镜像"
            : d.source === "GND"
              ? "05 恒流支路"
              : "03 放大级";
    return (
      <Mos
        p={d.type === "p"}
        x={x}
        y={y}
        key={d.id}
        id={d.id}
        name={label}
        gate={gate}
        title={d.id + " · " + role + " · " + desc}
        current={on ? flow(d.current) : 0}
        flip={flip}
        color={!valid || bad(d) ? red : undefined}
        on={on}
      />
    );
  };
  const branchI = (n: number) => (valid ? i(n) : "—");
  const norm = valid ? mint : red;
  if (folded) {
    // X and Z each receive current from one p-input and one n-cascode.
    // The right input route bridges the unrelated X conductor.
    return (
      <>
        <Wire
          d="M205 35H654M205 35V50M471 35V40M654 35V40"
          color={gold}
          id="VDD"
        />
        <Supply x={338} y={35} color={gold} />
        {device(11, 205, 82, false, "BT")}
        <Wire
          d="M205 114V127M125 127H285M125 127V134M285 127V134"
          id="P"
          color={mint}
        />
        <Dot x={205} y={127} color={mint} id="P" />
        <T x={268} y={104} size={13} id="P" color={mint}>
          P {voltage(b.vp)}
        </T>
        {device(1, 125, 166, false, "+")}
        {device(2, 285, 166, true, "−")}
        <Wire d="M125 198V290H471" flow={flow(b.iL)} color={blue} id="X" />
        <Wire
          d="M285 198V267H463q8 -14 16 0H654"
          flow={flow(b.iR)}
          color={violet}
          id="Z"
        />
        <T x={50} y={209} anchor="start" id="M1" size={12.5} color={blue}>
          {branchI(b.iL)}
        </T>
        <T x={269} y={226} anchor="end" id="M2" size={12.5} color={violet}>
          {branchI(b.iR)}
        </T>
        <T x={44} y={330} anchor="start" color={dim} size={13}>
          折叠节点 X · KCL
        </T>
        <T
          x={44}
          y={355}
          anchor="start"
          id="X"
          color={b.foldedStarved ? red : mint}
          size={14}
        >
          {branchI(b.iL)} + {branchI(b.bottomLeft)} = {branchI(b.sink)}
        </T>
        <T x={44} y={376} anchor="start" size={12} color={dim}>
          输入管 + 共栅管 = 下拉支路
        </T>
        {[471, 654].map((x, k) => (
          <g key={x}>
            {device(9 + k, x, 72, !k)}
            {device(7 + k, x, 136, !k)}
            {device(3 + k, x, 222, !k)}
            {device(5 + k, x, 334, !k)}
            <Wire
              d={"M" + x + " 168V190M" + x + " 254V302"}
              color={k ? violet : blue}
              id={k ? "Z" : "X"}
            />
            <Wire
              d={"M" + x + " 181H" + (k ? 751 : 376)}
              id={k ? "R" : "L"}
              color={norm}
            />
            <Dot x={x} y={181} color={norm} id={k ? "R" : "L"} />
            <Dot
              x={x}
              y={k ? 267 : 290}
              color={k ? violet : blue}
              id={k ? "Z" : "X"}
            />
            <T
              x={k ? 715 : 408}
              y={167}
              id={k ? "R" : "L"}
              color={norm}
              size={13}
            >
              {(k ? "R+ " : "L− ") + voltage(k ? b.high : b.low)}
            </T>
            <T
              x={k ? 722 : 401}
              y={k ? 272 : 307}
              color={k ? violet : blue}
              size={12.5}
              id={k ? "Z" : "X"}
            >
              {k ? "Z " : "X "}
              {voltage(k ? b.y : b.x)}
            </T>
            <Gnd x={x} y={366} />
          </g>
        ))}
        <KeyGate left={471} right={654} y={72} label="BP" id="M9" />
        <KeyGate left={471} right={654} y={136} label="BCP" id="M7" />
        <KeyGate
          left={471}
          right={654}
          y={222}
          label="BCN"
          id="M3"
          color={blue}
        />
        <KeyGate
          left={471}
          right={654}
          y={334}
          label="BS"
          id="M5"
          color={blue}
        />
        {loadPair(376, 751, 181, 181, !!p.crossLoad, true)}
      </>
    );
  }
  const y = differential && telescope ? 175 : 154;
  const gy = telescope ? 275 : 227,
    ty = telescope ? 343 : 317;
  return (
    <>
      <Wire
        d={"M170 35H" + (two ? 650 : 390) + "M170 35V43M390 35V43"}
        id="VDD"
        color={gold}
      />
      <Supply x={280} y={35} label={"VDD " + v(p.vdd)} color={gold} />
      {device(telescope ? 7 : 3, 170, 75, true)}
      {device(telescope ? 8 : 4, 390, 75)}
      {differential ? (
        <KeyGate
          left={170}
          right={390}
          y={75}
          label={dc ? "BP " + v(votes.at.BP) : "BP"}
          id={telescope ? "M7" : "M3"}
        />
      ) : (
        <>
          <Wire d="M212 75H348M259 75V126H170" id="F" color={gold} />
          <Dot x={259} y={75} color={gold} id="F" />
          <Dot x={170} y={126} color={gold} id="F" />
          <T x={145} y={132} anchor="end" color={gold} id="F" size={13}>
            F {voltage(b.ref)}
          </T>
          <T x={281} y={56} size={12} color={gold} id="F">
            1 ∶ 1
          </T>
        </>
      )}
      {telescope ? (
        <>
          {device(5, 170, 139, true)}
          {device(6, 390, 139)}
          {device(3, 170, 211, true)}
          {device(4, 390, 211)}
          <Wire d="M170 171V179M390 171V179" color={norm} />
          <KeyGate
            left={170}
            right={390}
            y={139}
            id="M5"
            label={"BCP " + v(b.vbP)}
          />
          <KeyGate
            left={170}
            right={390}
            y={211}
            id="M3"
            label={"BCN " + v(b.vbN)}
            color={blue}
          />
          <T x={149} y={242} color={blue} size={12} id="X" anchor="end">
            X {voltage(b.x)}
          </T>
          <T x={410} y={242} color={blue} size={12} id="Z" anchor="start">
            Z {voltage(b.y)}
          </T>
        </>
      ) : (
        <>
          <Wire
            d="M170 107V195"
            id={differential ? "L" : "F"}
            flow={flow(b.iL)}
          />
          <Wire
            d="M390 107V154"
            id={differential ? "R" : two ? "E" : "A"}
            flow={flow(differential ? o.id : b.iL)}
          />
          <Wire d="M390 154V195" flow={flow(b.iR)} />
        </>
      )}
      {device(1, 170, gy, false, two ? "−" : "+")}
      {device(2, 390, gy, true, two ? "+" : "−")}
      <T x={101} y={gy + 21} anchor="end" id="IN1" color={blue} size={13}>
        {voltage(b.vL)}
      </T>
      <T x={430} y={gy + 21} id="IN2" color={blue} size={13}>
        {voltage(b.vR)}
      </T>
      <Wire
        d={"M170 " + (gy + 32) + "V" + (ty - 32) + "H280"}
        flow={flow(b.iL)}
        id="M1"
      />
      <Wire
        d={"M390 " + (gy + 32) + "V" + (ty - 32) + "H280"}
        flow={flow(b.iR)}
        id="M2"
      />
      <Dot x={280} y={ty - 32} id="P" color={norm} />
      <T x={280} y={ty - 49} id="P" size={13} color={norm}>
        P {voltage(b.vp)}
      </T>
      {device(telescope ? 9 : 5, 280, ty, false, "BN")}
      <Gnd x={280} y={ty + 32} />
      <T x={391} y={ty} anchor="start" size={13} id="tail" color={mint}>
        Iₛₛ {branchI(o.itail)}
      </T>
      {!telescope && (
        <>
          <T x={201} y={185} size={13} id="M1" color={blue}>
            {branchI(b.iL)}
          </T>
          <T x={354} y={185} size={13} id="M2" color={blue}>
            {branchI(b.iR)}
          </T>
        </>
      )}
      {differential ? (
        <>
          {[170, 390].map((x, k) => (
            <g key={x}>
              <Wire
                d={"M" + x + " " + y + "H" + (k ? 517 : 54)}
                color={norm}
                id={k ? "R" : "L"}
              />
              <Dot x={x} y={y} color={norm} id={k ? "R" : "L"} />
              <T
                x={k ? 481 : 83}
                y={y - 14}
                color={norm}
                size={13}
                id={k ? "R" : "L"}
              >
                {(k ? "R+ " : "L− ") + voltage(k ? b.high : b.low)}
              </T>
            </g>
          ))}
          {loadPair(54, 517, y, y, !!p.crossLoad)}
          <Readout
            x={593}
            y={54}
            id="R"
            label="vₒd · R − L"
            value={voltage(b.out)}
          />
          <Readout
            x={593}
            y={118}
            id="CM"
            label="vₒcm · 平均值"
            value={voltage(b.cm)}
            color={gold}
          />
          <Headroom x={593} y={200} p={p} o={o} />
        </>
      ) : two ? (
        <>
          <Wire d="M650 35V55" color={gold} flow={flow(o.i2 + b.iSecond)} />
          {device(6, 650, 87)}
          {device(7, 650, 266, false, "BD")}
          <Wire
            d="M390 154H480V87H608"
            color={gold}
            id="E"
            flow={flow(b.delta)}
          />
          <Dot x={390} y={154} id="E" color={gold} />
          <Dot x={480} y={154} id="E" color={gold} />
          <T x={436} y={136} id="E" color={gold} size={13}>
            E {voltage(b.vE)}
          </T>
          <GroundCap x={480} y={154} name="C₁" id="E" color={gold} />
          {p.cc > 0 && (
            <>
              <Wire
                d="M480 154H503M567 154H576M640 154H650"
                color={violet}
                id="Cc"
              />
              {p.rz > 0 ? (
                <R
                  horizontal
                  x={535}
                  y={154}
                  id="Rz"
                  color={violet}
                  label="Rz"
                />
              ) : (
                <Wire d="M503 154H567" color={violet} id="Rz" />
              )}
              <Cap
                horizontal
                x={608}
                y={154}
                label="C꜀"
                id="Cc"
                color={violet}
              />
            </>
          )}
          <Wire d="M650 119V234M650 154H755" id="A" color={norm} />
          <Dot x={650} y={154} id="A" color={norm} />
          <T x={713} y={136} size={14} id="A" color={norm}>
            A {voltage(b.high)}
          </T>
          <GroundCap x={755} y={154} />
          <Gnd x={650} y={298} />
          <T x={621} y={351} size={14} color={dim} id="M6">
            共源反相 · I₂ {branchI(o.i2)}
          </T>
        </>
      ) : (
        <>
          <Wire d="M390 154H689" color={norm} id="A" flow={flow(b.icap)} />
          <Dot x={390} y={154} id="A" color={norm} />
          <T x={689} y={127} color={norm} id="A">
            A {voltage(b.high)}
          </T>
          <GroundCap x={689} y={154} color={norm} />
          <T x={688} y={257} size={13} color={dim} id="CL">
            {fmt(o.cout, "F", 3)}
          </T>
          <Readout
            x={535}
            y={50}
            id="M4"
            label="镜像合流 · I₁ − I₂"
            value={branchI(b.icap)}
            color={blue}
          />
          {allowStage && (
            <Group
              id="E"
              onClick={() => ctx.set({ topo: 4 })}
              title="把输出作为节点 E，接入第二级共源"
            >
              <Dot x={536} y={154} color={gold} r={5} />
              <rect
                x={483}
                y={167}
                width={140}
                height={28}
                rx={6}
                fill="#162c3a"
                stroke="#46617c"
              />
              <T x={553} y={181} color={gold} size={13}>
                E ＋ 接第二级
              </T>
            </Group>
          )}
          <T x={572} y={319} size={13} color={dim} id="tail">
            {p.bias && !p.mode
              ? "基准 " + branchI(o.ref) + " × " + num(p.mirror)
              : "尾源 · " + branchI(o.itail)}
          </T>
        </>
      )}
    </>
  );
}

export function Equivalent({ ctx, o, design }: Props) {
  const p = design ?? ctx.p;
  const two = o.two;
  const half = ctx.view === "半电路";
  const mirror = !!p.mirrorPole && (two || p.topo === 0);
  if (half && (o.folded || o.telescope))
    return (
      <>
        <R
          x={413}
          y={68}
          label={"Rₚ " + r(o.rP)}
          color={gold}
          id={o.folded ? "M7" : "M5"}
        />
        <T x={413} y={18} size={12} color={dim}>
          交流地
        </T>
        <path d="M401 36h24" stroke={dim} strokeWidth={2} />
        <Wire d="M413 100V131H625M413 131V166" color={mint} id="R" />
        <Dot x={413} y={131} color={mint} />
        <Pin x={625} y={131} text="vₒ+" id="R" color={mint} />
        <GroundCap x={566} y={131} name={p.crossLoad ? "2Cᴸ" : "Cᴸ"} />
        <Mos x={413} y={198} name="M4" on gate="交流地" id="M4" />
        <Wire d="M413 230V254H167V275M413 254V275" color={blue} id="Z" />
        <Dot x={413} y={254} color={blue} id="Z" />
        <T x={440} y={254} color={blue} id="Z">
          Z
        </T>
        <Source x={167} y={307} up id="M2" label="gₘ₂ vᵢd / 2" />
        <R
          x={413}
          y={307}
          color={blue}
          id="M2"
          label={o.folded ? "rₒ₂ ∥ rₒ₆" : "rₒ₂"}
        />
        <Gnd x={167} y={339} />
        <Gnd x={413} y={339} />
        <Wire d="M314 254V275" color={violet} id="cx" />
        <Dot x={314} y={254} color={violet} />
        <GroundCap x={314} y={275} id="cx" name="Cₓ" color={violet} />
        <Readout x={65} y={59} label="看入下支" value={r(o.rN)} id="M4" />
        {!!(p.mode || !p.linkR) && (
          <T x={412} y={379} size={12.5} color={gold}>
            器件支路供对照，开环传函使用固定的 R₁。
          </T>
        )}
        <Readout
          x={65}
          y={126}
          label="看入输出"
          value={r(o.rout)}
          id="R"
          color={gold}
        />
        <Readout
          x={601}
          y={266}
          label="内部极点"
          value={f(o.fX)}
          id="cx"
          color={violet}
        />
      </>
    );
  const L = two ? 79 : 170,
    C = two ? 290 : 640;
  return (
    <>
      <T x={L} y={48} anchor="start" size={14} color={dim} id="M1">
        {two
          ? "一级 · 共源反相"
          : o.differential
            ? "右侧半电路 · 左侧反相"
            : "镜像合流 · 单端"}
      </T>
      <Wire d={"M" + L + " 166H" + C} color={gold} id={two ? "E" : "A"} />
      <Source x={L} y={213} up={!two} id="M1" />
      <Wire d={"M" + L + " 166V181"} color={mint} id="M1" />
      <Gnd x={L} y={245} />
      <T x={L} y={292} color={mint} id="M1">
        {o.differential ? "Gₘ₁ vᵢd / 2" : mirror ? "Gₘ₁ Hꜰ vᵢd" : "Gₘ₁ vᵢd"}
      </T>
      <T x={L} y={316} size={13} color={dim} id="M1">
        {fmt(o.gm1, "S", 3)}
      </T>
      {two ? (
        <>
          <R x={186} y={198} color={blue} id="r1" label="R₁" />
          <Dot x={186} y={166} id="r1" />
          <Gnd x={186} y={230} />
          <GroundCap x={290} y={166} name="C₁" id="E" />
          <Wire
            d="M290 166V99H347M411 99H432M496 99H540V166"
            dash={!p.cc}
            color={p.cc ? violet : dim}
            id="Cc"
          />
          {p.cc > 0 ? (
            <>
              {p.rz ? (
                <R
                  x={379}
                  y={99}
                  horizontal
                  label="Rz"
                  color={violet}
                  id="Rz"
                />
              ) : (
                <Wire d="M347 99H411" color={violet} />
              )}
              <Cap
                x={464}
                y={99}
                horizontal
                label="C꜀"
                color={violet}
                id="Cc"
              />
            </>
          ) : (
            <T x={422} y={99} color={dim} size={13} id="Cc">
              支路断开
            </T>
          )}
          <T x={273} y={145} color={gold} id="E" bold>
            E
          </T>
          <Wire d="M540 166H741" color={mint} id="A" />
          <Source x={540} y={198} id="M6" />
          <Dot x={540} y={166} color={mint} id="A" />
          <Gnd x={540} y={230} />
          <R x={645} y={198} color={blue} label="R₂" id="r2" />
          <Dot x={645} y={166} id="r2" />
          <Gnd x={645} y={230} />
          <GroundCap x={741} y={166} />
          <T x={741} y={145} color={mint} id="A" bold>
            A
          </T>
          <T x={540} y={292} color={mint} id="M6">
            gₘ₂ vᴇ
          </T>
          <T x={540} y={316} color={dim} id="M6">
            {fmt(o.gm2, "S", 3)}
          </T>
          <T x={380} y={352} size={13} color={dim}>
            {p.cc
              ? "两次反相 · 补偿支路直接连接 E 和 A"
              : "两次反相 · 补偿支路已断开"}
          </T>
        </>
      ) : (
        <>
          {(p.mode || !p.linkR ? [o.r1] : [o.rN, o.rP]).map((a, j) => {
            const x = p.mode || !p.linkR ? 405 : 335 + 152 * j;
            return (
              <g key={x}>
                <R
                  x={x}
                  y={198}
                  id={j ? "rP" : "r1"}
                  color={j ? gold : blue}
                  label={p.mode || !p.linkR ? "R₁" : j ? "Rₚ" : "Rₙ"}
                />
                <Dot x={x} y={166} />
                <Gnd x={x} y={230} />
                <T x={x} y={293} id={j ? "rP" : "r1"} color={j ? gold : blue}>
                  {r(a)}
                </T>
              </g>
            );
          })}
          <GroundCap
            x={640}
            y={166}
            name={o.differential && p.crossLoad ? "2Cᴸ" : "Cᴸ"}
          />
          <T x={640} y={293} id="CL" color={blue}>
            {fmt(o.cout, "F", 3)}
          </T>
          <T x={642} y={144} color={mint} id="A">
            vₒ
          </T>
          <T x={410} y={96} color={gold} id="r1">
            Rₒ = {r(o.rout)}
          </T>
          <T
            x={400}
            y={354}
            size={13.5}
            color={dim}
            id={mirror ? "F" : o.folded || o.telescope ? "cx" : "CL"}
          >
            {p.topo === 0 && p.mirrorPole
              ? "输入电流含直接、镜像两条等权路径，镜像带宽 " + f(o.fMirror)
              : o.telescope || o.folded
                ? "跨导还经过内部极点 " + f(o.fX) + "，见半电路。"
                : "单极点由 Rₒ 和每端 Cₒᵤₜ 形成。"}
          </T>
        </>
      )}
      {mirror && (
        <T x={412} y={381} size={13} color={gold} id="F">
          Hꜰ = ½[1 + 1/(1 + s/ωꜰ)]　·　fꜰ = {f(o.fMirror)}
        </T>
      )}
    </>
  );
}
