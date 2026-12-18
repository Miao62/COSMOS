import { abs, phase } from "../../spectral/math";
import type { Analysis } from "../../analog/stability/analysis";
import { classifyReturn, phaseClose } from "../../analog/stability/analysis";
import { factorPoles } from "../../analog/stability/factors";
import { millerCurrents } from "../../analog/stability/physics";
import { topologyNames } from "../../analog/design";
import {
  Box,
  Cap,
  Dot,
  Gnd,
  Group,
  Mos,
  R,
  Source,
  Supply,
  T,
  Wire,
} from "../../studio/svg";
import {
  blue,
  dim,
  gold,
  mint,
  red,
  violet,
  type Ctx,
} from "../../studio/types";
import { activePoint, hz, normHz, num, unit } from "./shared";

type Props = { a: Analysis; ctx: Ctx };
type Point = { x: number; y: number };
export function Arrow({
  x,
  y,
  dir = 0,
  color = blue,
  k = 1,
}: Point & { dir?: number; color?: string; k?: number }) {
  return (
    <path
      d="M0 0l-8 -4 1.8 4 -1.8 4Z"
      fill={color}
      stroke="none"
      transform={`translate(${x} ${y}) rotate(${dir}) scale(${k})`}
    />
  );
}
function Stage({
  x,
  y = 99,
  w = 86,
  label,
  sub,
  id,
  color = blue,
}: Point & {
  w?: number;
  label: string;
  sub: string;
  id: string;
  color?: string;
}) {
  return (
    <Group id={id} title={"定位 " + label}>
      <path
        d={`M${x} ${y - 34}v68l${w} -34Z`}
        fill="#0d1c2c"
        stroke={color}
        strokeWidth="1.7"
      />
      <T x={x + w * 0.33} y={y} size={15} color={color}>
        {label}
      </T>
      <T x={x + w * 0.4} y={y + 50} size={13} color={dim}>
        {sub}
      </T>
    </Group>
  );
}
function Phasor({ a, ctx }: Props) {
  const { f, mag, angle, source } = activePoint(a, ctx);
  const valid = Number.isFinite(mag + angle) && !a.reason;
  const phi = valid ? phaseClose(angle + 180) : 0;
  const gain = valid ? 10 ** (mag / 20) : 0;
  const x = 602,
    y = 114,
    r = 64;
  const norm = Math.max(1, gain),
    len = (r * gain) / norm,
    reference = r / norm;
  return (
    <Group id="beta" title="返回量 −T 与原扰动的相位差。两根箭头共用比例。">
      <T x={x} y={18} color={dim} size={13}>
        {source} · {unit(f, "Hz")}
      </T>
      <circle
        cx={x}
        cy={y}
        r={r}
        fill="#0b1522"
        opacity=".86"
        stroke="#364f68"
        strokeWidth="1.4"
      />
      <circle
        cx={x}
        cy={y}
        r={r * 0.5}
        stroke="#283b50"
        strokeDasharray="3 3"
        fill="none"
      />
      <path
        d={`M${x - r - 6} ${y}h${2 * r + 12}M${x} ${y - r - 6}v${2 * r + 12}`}
        stroke="#31445c"
        strokeWidth="1.1"
      />
      {valid && (
        <>
          <Wire d={`M${x} ${y}h${reference}`} color={blue} />
          {reference > 6 && <Arrow x={x + reference} y={y} color={blue} />}
          <g transform={`rotate(${-phi} ${x} ${y})`}>
            <Wire d={`M${x} ${y}h${len}`} color={gold} />
            {len > 6 && <Arrow x={x + len} y={y} color={gold} />}
          </g>
          <Dot x={x} y={y} r={2.4} color="#dce5ee" />
        </>
      )}
      <T x={x} y={200} color={blue} size={13}>
        原扰动 1 ∠ 0°
      </T>
      <T
        x={x}
        y={222}
        color={gold}
        size={gain > 1e6 || gain < 0.0001 ? 13 : 15}
        bold
      >
        −T = {valid ? unit(gain, "", 4) + " ∠ " + num(phi, 1) + "°" : "—"}
      </T>
      <T x={x} y={247} color={dim} size={12.5}>
        {a.reason ? "模型无效" : classifyReturn(mag, angle)}
      </T>
    </Group>
  );
}

function Sum({ x, y }: Point) {
  return (
    <>
      <circle
        cx={x}
        cy={y}
        r={14}
        fill="#0c1b2a"
        stroke={blue}
        strokeWidth={1.7}
      />
      <path
        d={`M${x - 6} ${y - 6}l12 12m-12 0l12 -12`}
        stroke={blue}
        strokeWidth={1.5}
      />
      <T x={x - 20} y={y - 16} color={mint} size={16}>
        +
      </T>
      <T x={x - 18} y={y + 22} color={gold} size={17}>
        −
      </T>
    </>
  );
}
function Factors({ a }: { a: Analysis }) {
  const { p } = a;
  const xs = factorPoles(p);
  const zero = p.stZero;
  const n = 1 + xs.length + Number(!!zero);
  const gap = 12,
    w = (339 - gap * (n - 1)) / n;
  const cells = [
    ["stGain", "A₀", num(p.stGain, 3), blue],
    ...xs.map((f, i) => [
      "stPole" + (p.stTogether ? 1 : i + 1),
      "p" + (i + 1),
      normHz(f),
      mint,
    ]),
    ...(zero
      ? [
          [
            "stZeroHz",
            zero === 1 ? "z · L" : "z · R",
            normHz(p.stZeroHz),
            zero === 1 ? violet : red,
          ],
        ]
      : []),
  ];
  return (
    <>
      <T x={264} y={28} size={15} color={dim}>
        K = βA₀ = {num(a.k, 4)}
      </T>
      <Wire d="M80 101H458" color={blue} />
      {cells.map(([id, title, sub, color], i) => (
        <Group id={id} key={i}>
          <Box
            x={103 + i * (gap + w)}
            y={75}
            w={w}
            h={52}
            label={title}
            sub={sub}
            color={color}
          />
          {i > 0 && <Arrow x={102 + i * (gap + w)} y={101} k={0.85} />}
        </Group>
      ))}
      <T x={267} y={157} size={14} color={dim}>
        {p.stZero
          ? p.stZero === 1
            ? "左半平面零点 · 1 + s/ωz"
            : "右半平面零点 · 1 − s/ωz"
          : "每个极点贡献 1 / (1 + s/ωp)"}
      </T>
    </>
  );
}

export function LoopCircuit({ a, ctx }: Props) {
  const { o, p, independent } = a;
  return (
    <>
      <T x={26} y={82} color={blue} size={15}>
        vᵢ
      </T>
      <Wire d="M18 101H52" color={blue} />
      <Arrow x={51} y={101} />
      <Sum x={66} y={101} />
      {!independent && (
        <>
          <T x={101} y={87} size={14} color={blue}>
            e
          </T>
          {o.two ? (
            <>
              <Wire d="M80 101H130M218 101H310M398 101H458" color={blue} />
              <Arrow x={129} y={101} />
              <Arrow x={309} y={101} />
              <Stage
                x={130}
                y={101}
                w={88}
                label="−A₁"
                sub={unit(o.gm1 * o.r1, "", 4) + " 倍"}
                id="gm1"
              />
              <Stage
                x={310}
                y={101}
                w={88}
                label="−A₂"
                sub={unit(o.gm2 * o.r2, "", 4) + " 倍"}
                id="gm2"
              />
              <Dot x={253} y={101} id="c1" color={mint} />
              <T x={255} y={119} color={mint} id="c1">
                E
              </T>
              {p.cc > 0 ? (
                <Group id="cc" title="跨接 E、A 的补偿支路">
                  <Wire d="M253 101V43H276M404 43H428V101" color={gold} />
                  {p.rz > 0 ? (
                    <R
                      x={308}
                      y={43}
                      horizontal
                      id="rz"
                      label="Rz"
                      color={gold}
                    />
                  ) : (
                    <Wire d="M276 43H340" color={gold} />
                  )}
                  <Cap x={372} y={43} horizontal label="Cc" color={gold} />
                  <Dot x={428} y={101} color={gold} />
                </Group>
              ) : (
                <T x={342} y={41} color={dim} id="cc">
                  Cc 断开
                </T>
              )}
              {p.mirrorPole === 1 && (
                <T x={173} y={48} size={12} color={mint} id="cmirror">
                  含镜像极点
                </T>
              )}
            </>
          ) : (
            <>
              <Wire d="M80 101H176M302 101H458" color={blue} />
              <Arrow x={175} y={101} />
              <Stage
                x={176}
                y={101}
                w={126}
                id="gm1"
                label="A(s)"
                sub={topologyNames[p.topo]}
              />
              <Cap x={378} y={138} id="cl" label="CL" color={mint} />
              <Wire d="M378 101V106" color={mint} />
              <Dot x={378} y={101} color={mint} />
              <Gnd x={378} y={170} />
              <T x={242} y={42} color={dim} size={14} id="r1">
                A₀ = {unit(o.a0, "V/V")}
              </T>
            </>
          )}
        </>
      )}
      {independent && <Factors a={a} />}
      <Wire d="M458 101H489" color={mint} />
      <Dot x={458} y={101} color={mint} id="cl" />
      <T x={476} y={82} color={mint} id="cl">
        {o.differential ? "vₒd" : "vₒ"}
      </T>
      <Arrow x={489} y={101} color={mint} />
      <Group id="beta" title="反馈网络 · 选择 β">
        <Wire d="M458 101V203H318" color={gold} />
        <Wire d="M210 203H66V115" color={gold} dash={!p.beta} />
        {p.beta > 0 && (
          <>
            <Arrow x={319} y={203} dir={180} color={gold} />
            <Arrow x={66} y={116} dir={-90} color={gold} />
          </>
        )}
        <Box
          x={210}
          y={184}
          w={108}
          h={38}
          label={"β = " + num(p.beta, 4)}
          color={gold}
        />
      </Group>
      <T x={264} y={247} color={dim} size={13}>
        e = vᵢ − βvₒ　·　T = βA
      </T>
      <Phasor a={a} ctx={ctx} />
    </>
  );
}

export function MillerCircuit({ a, ctx }: Props) {
  const { p, o } = a;
  const point = activePoint(a, ctx);
  const currents = millerCurrents(p, o, point.f);
  const active = !!p.cc && !a.reason;
  const direction = (z: { re: number; im: number }) =>
    unit(abs(z), "A", 3) + " ∠" + num(phase(z), 1) + "°";
  return (
    <>
      <T x={22} y={23} color={dim} anchor="start" size={13}>
        交流 e = 1 mV ∠0°
      </T>
      <T x={22} y={45} color={blue} anchor="start" size={13}>
        {point.source} · {unit(point.f, "Hz")}
      </T>
      <T x={22} y={70} color={dim} anchor="start" size={12.5}>
        {p.mirrorPole ? "含镜像双通路" : "小信号 · 两节点 KCL"}
      </T>
      <Group id="cc" title="等效前馈与反馈分量，支路净电流为两相量之差">
        {active ? (
          <>
            <Wire d="M267 126V43H318M446 43H501V126" color={gold} />
            {p.rz > 0 ? (
              <R
                x={350}
                y={43}
                id="rz"
                color={gold}
                horizontal
                label={"Rz " + unit(p.rz, "Ω", 3)}
              />
            ) : (
              <Wire d="M318 43H382" color={gold} />
            )}
            <Cap x={414} y={43} color={gold} horizontal />
            <T x={437} y={25} color={gold} size={13}>
              Cc {unit(p.cc, "F", 3)}
            </T>
            <Wire d="M288 65H478" color={violet} flow={abs(currents.iEA)} />
            <Wire d="M478 95H288" color={mint} flow={abs(currents.iAE)} />
            <T x={517} y={52} anchor="start" size={13} color={violet}>
              前馈　Yc vE →
            </T>
            <T x={517} y={72} anchor="start" size={13} color={violet}>
              {direction(currents.iEA)}
            </T>
            <T x={251} y={86} anchor="end" size={13} color={mint}>
              ← 反馈　Yc vₒ
            </T>
            <T x={251} y={105} anchor="end" size={13} color={mint}>
              {direction(currents.iAE)}
            </T>
          </>
        ) : (
          <>
            <Wire d="M267 126V53H354M414 53H501V126" dash color={dim} />
            <Dot x={354} y={53} />
            <Dot x={414} y={53} />
            <T x={384} y={29} color={dim}>
              补偿支路断开
            </T>
          </>
        )}
      </Group>
      <Wire d="M106 126H316M410 126H650" color={blue} />
      <Arrow x={649} y={126} color={mint} />
      <T x={651} y={108} id="cl" color={mint}>
        A · vₒ
      </T>
      <Wire d="M316 126V177H390" dash color={blue} />
      <Arrow x={389} y={177} />
      <T x={332} y={115} color={blue} bold id="c1">
        E
      </T>
      <Wire d="M32 177H86" dash color={blue} />
      <Arrow x={85} y={177} />
      <T x={38} y={160} id="gm1" color={blue} size={14}>
        e
      </T>
      {[106, 190, 267, 410, 501, 585].map((x, i) => (
        <g key={x}>
          <Wire d={`M${x} 126V145`} />
          <Wire d={`M${x} 209V218`} />
          {i !== 0 && i !== 3 && <Dot x={x} y={126} />}
          <Gnd x={x} y={218} />
        </g>
      ))}
      <Source x={106} y={177} id="gm1" color={blue} />
      <R x={190} y={177} id="r1" label="R₁" color={blue} />
      <Cap x={267} y={177} id="c1" label="C₁" color={blue} />
      <Source x={410} y={177} id="gm2" color={mint} />
      <R x={501} y={177} id="r2" label="R₂" color={mint} />
      <Cap x={585} y={177} id="cl" label="CL" color={mint} />
      <T x={106} y={249} color={blue} id="gm1" size={13}>
        gm₁ e
      </T>
      <T x={227} y={249} color={dim} size={13}>
        {unit(o.r1, "Ω", 3)} · {unit(o.c1, "F", 3)}
      </T>
      <T x={410} y={249} color={mint} id="gm2" size={13}>
        gm₂ vE
      </T>
      <T x={554} y={249} color={dim} size={13}>
        {unit(o.r2, "Ω", 3)} · {unit(o.cout, "F", 3)}
      </T>
    </>
  );
}

/** First stage as a Thévenin source. Its voltage and series R reproduce
 * −gm1 e in parallel with R1. M9 is the PMOS second stage from lecture p44. */
export function PMOSCircuit({ a }: { a: Analysis }) {
  const { o, p } = a;
  return (
    <>
      <T x={24} y={23} size={14} color={dim} anchor="start">
        一级戴维宁等效
      </T>
      <T x={24} y={45} size={13} color={blue} anchor="start">
        {p.mirrorPole ? "v₁ = −gm₁R₁∙HM e" : "v₁ = −gm₁R₁ e"}
      </T>
      <Wire d="M66 127V91H127M191 91H344" />
      <circle
        cx={66}
        cy={147}
        r={20}
        stroke={blue}
        strokeWidth={1.6}
        fill="#0d1927"
      />
      <T x={66} y={138} color={blue}>
        +
      </T>
      <T x={66} y={156} color={blue}>
        −
      </T>
      <T x={35} y={147} color={blue} id="gm1">
        v₁
      </T>
      <Wire d="M66 167V212" />
      <Gnd x={66} y={212} />
      <R x={159} y={91} horizontal label="R₁" id="r1" color={blue} />
      <Dot x={209} y={91} />
      <Wire d="M209 91V122M209 186V212" />
      <Gnd x={209} y={212} />
      <Cap x={209} y={154} label="C₁" id="c1" color={blue} />
      <Dot x={280} y={91} color={blue} />
      <T x={280} y={73} color={blue} id="c1">
        E
      </T>
      <Mos x={386} y={91} p name="M9" id="gm2" color={mint} />
      <Supply x={386} y={34} />
      <Wire d="M386 34V59M386 123V152H650" color={mint} />
      <Dot x={386} y={152} color={mint} />
      <T x={438} y={138} color={mint}>
        A
      </T>
      <T x={654} y={133} color={mint}>
        vₒ
      </T>
      <Arrow x={648} y={152} color={mint} />
      <Wire d="M490 152V164M490 228V235M584 152V164M584 228V235" />
      <Dot x={490} y={152} />
      <Dot x={584} y={152} />
      <R x={490} y={196} label="R₂" id="r2" color={mint} />
      <Cap x={584} y={196} label="CL" id="cl" color={mint} />
      <Gnd x={490} y={235} />
      <Gnd x={584} y={235} />
      {p.cc > 0 ? (
        <Group id="cc">
          <Wire d="M280 91V195H286M414 195H425V152" color={gold} />
          {p.rz > 0 ? (
            <R horizontal x={318} y={195} id="rz" label="Rz" color={gold} />
          ) : (
            <Wire d="M286 195H350" color={gold} />
          )}
          <Cap x={382} y={195} horizontal label="Cc" color={gold} />
          <Dot x={425} y={152} color={gold} />
        </Group>
      ) : (
        <T x={352} y={199} color={dim} id="cc">
          未接补偿
        </T>
      )}
      <T x={535} y={30} color={dim} size={13}>
        二级 PMOS 共源
      </T>
      <T x={535} y={54} color={mint} id="gm2">
        gm₂ = {unit(o.gm2, "S")}
      </T>
      <T x={535} y={77} color={mint} id="r2">
        R₂ = {unit(o.r2, "Ω")}
      </T>
      <T x={535} y={100} color={mint} id="cl">
        CL = {unit(o.cout, "F")}
      </T>
      <T x={119} y={247} size={12.5} color={dim}>
        交流地含理想电源
      </T>
      <T x={353} y={242} size={12.5} color={gold}>
        {p.cc > 0 ? unit(p.rz, "Ω") + " · " + unit(p.cc, "F") : ""}
      </T>
    </>
  );
}

export function SingleCircuit({ a }: { a: Analysis }) {
  const { o, p } = a;
  const mirror = p.topo === 0;
  if (!mirror)
    return o.telescope ? <CascodeHalf a={a} /> : <SingleSmall a={a} />;
  return (
    <>
      <Supply x={230} y={28} />
      <Wire d="M146 38V28H314V38" />
      <Dot x={230} y={28} />
      <Mos x={146} y={70} p flip name="M3" id="cmirror" color={gold} />
      <Mos x={314} y={70} p name="M4" id="cmirror" color={gold} />
      <Wire d="M146 102V122M314 102V122" color={gold} />
      <Wire d="M188 70H272M207 70V111H146" id="cmirror" color={gold} />
      <Dot x={207} y={70} color={gold} />
      <Dot x={146} y={111} color={gold} />
      <T x={124} y={100} color={gold} id="cmirror">
        M
      </T>
      <Mos x={146} y={154} name="M1" id="gm1" gate="e⁺" color={blue} />
      <Mos x={314} y={154} flip name="M2" id="gm1" gate="e⁻" color={blue} />
      <Wire d="M146 186V191H314V186" color={blue} />
      <Dot x={230} y={191} />
      <Source x={230} y={223} label="ISS" id="iss" />
      <Gnd x={230} y={255} />
      <Wire d="M314 111H482" color={mint} />
      <Dot x={314} y={111} color={mint} />
      <Dot x={422} y={111} color={mint} />
      <Wire d="M422 111V137M422 201V218" color={mint} />
      <Gnd x={422} y={218} />
      <Cap x={422} y={169} label="CL" color={mint} id="cl" />
      <T x={477} y={94} color={mint} id="cl">
        A
      </T>
      <Arrow x={482} y={111} color={mint} />
      {p.mirrorPole === 1 && (
        <>
          <Wire d="M146 111H43V131M43 195V218" color={gold} />
          <Cap x={43} y={163} label="CM" id="cmirror" color={gold} />
          <Gnd x={43} y={218} />
        </>
      )}
      <T x={575} y={38} id="r1" size={13} color={dim}>
        输出主极点 pA
      </T>
      <T x={575} y={61} id="cl" size={17} color={mint}>
        {hz(o.fp)}
      </T>
      <T x={575} y={112} id="mirrorPole" size={13} color={dim}>
        镜像节点 pM
      </T>
      <T x={575} y={135} id="cmirror" size={17} color={gold}>
        {p.mirrorPole ? hz(o.fMirror) : "忽略"}
      </T>
      <T x={575} y={186} id="gm1" color={blue} size={14}>
        Gm = {unit(o.gm1, "S")}
      </T>
      <T x={575} y={211} id="r1" color={blue} size={14}>
        Rₒ = {unit(o.rout, "Ω")}
      </T>
      <T x={575} y={238} id="iss" color={dim} size={12}>
        {p.mode ? "等效实验 · gm、Rₒ 独立" : "静态 ISS = " + unit(o.itail, "A")}
      </T>
    </>
  );
}
export function SingleSmall({ a }: { a: Analysis }) {
  const { p, o } = a;
  const mirror = p.topo === 0 && p.mirrorPole === 1,
    inner = o.telescope || o.folded;
  return (
    <>
      <T x={23} y={23} color={dim} size={13} anchor="start">
        {topologyNames[p.topo]} · {o.differential ? "差模半电路" : "单端小信号"}
      </T>
      <T x={26} y={133} color={blue} id="gm1">
        {o.differential ? "e/2" : "e"}
      </T>
      <Wire d="M52 133H86" color={blue} />
      <Arrow x={86} y={133} />
      {mirror ? (
        <Group id="cmirror" title="直达支路与电流镜支路各占一半">
          <Wire d="M86 133V92H112M245 92H264V133M86 133V176H112M245 176H264V133" />
          <Box x={112} y={73} w={133} h={38} label="½ · 直达" color={blue} />
          <Box
            x={112}
            y={157}
            w={133}
            h={38}
            label="½ / (1+sτM)"
            color={gold}
          />
          <Dot x={86} y={133} />
          <Dot x={264} y={133} />
          <T x={177} y={222} color={gold} size={13}>
            pM · {normHz(o.fMirror)}
          </T>
        </Group>
      ) : (
        <Group id={inner ? "cx" : "gm1"}>
          <Box
            x={86}
            y={100}
            w={178}
            h={66}
            color={inner ? gold : blue}
            label={inner ? "共栅内部节点 X" : "输入差分对"}
            sub={inner ? "1 / (1+sτX)" : "忽略内部极点"}
          />
          {inner && (
            <T x={175} y={187} color={gold}>
              pX · {normHz(o.fX)}
            </T>
          )}
        </Group>
      )}
      <Wire d="M264 133H327" dash color={blue} />
      <Arrow x={327} y={133} />
      <Source x={347} y={133} up id="gm1" color={blue} />
      <T x={344} y={222} color={blue} id="gm1" size={13}>
        Gm = {unit(o.gm1, "S")}
      </T>
      <Wire d="M347 101V76H642M347 165V181M446 76V101M446 165V181M545 76V101M545 165V181" />
      <R x={446} y={133} label="Rₒ" id="r1" color={mint} />
      <Cap
        x={545}
        y={133}
        label={p.crossLoad && o.differential ? "2CL+Cp" : "CL+Cp"}
        id="cl"
        color={mint}
      />
      <Dot x={446} y={76} />
      <Dot x={545} y={76} />
      <Gnd x={347} y={181} />
      <Gnd x={446} y={181} />
      <Gnd x={545} y={181} />
      <Arrow x={642} y={76} color={mint} />
      <T x={651} y={59} id="cl" color={mint}>
        {o.differential ? "vₒd/2" : "vₒ"}
      </T>
      <T x={494} y={32} id="cl" color={mint}>
        pA · {hz(o.fp)}
      </T>
      <T x={529} y={222} id="r1" color={mint} size={13}>
        {unit(o.rout, "Ω")} · {unit(o.cout, "F")}
      </T>
      <T x={349} y={253} color={dim} size={13}>
        增大 Rₒ 会同时提高 A₀、降低 fₚ。主极点近似下两者相消。
      </T>
    </>
  );
}

export function CascodeHalf({ a }: { a: Analysis }) {
  const { o, p } = a;
  return (
    <>
      <T x={23} y={24} color={dim} size={13} anchor="start">
        套筒 OTA · 差模半电路
      </T>
      <g transform="translate(42 2) scale(.8)">
        <Supply x={240} y={26} />
        <Mos x={240} y={58} p name="P₁" gate="Vbp" id="r1" color={gold} />
        <Mos x={240} y={122} p name="P₂" gate="Vbpc" id="r1" color={gold} />
        <Wire d="M240 154V176" />
        <Mos x={240} y={208} name="M4" gate="Vbn" id="cx" color={blue} />
        <Mos x={240} y={280} name="M2" gate="−e/2" id="gm1" color={blue} />
        <Wire d="M240 240V248" />
        <Gnd x={240} y={312} />
        <Wire d="M240 165H475" color={mint} />
        <Arrow x={475} y={165} color={mint} />
        <T x={463} y={147} id="cl" color={mint} size={17}>
          vₒd/2
        </T>
        <Wire d="M387 165V193M387 257V287" color={mint} />
        <Cap x={387} y={225} color={mint} id="cl" />
        <T x={404} y={225} color={mint} id="cl" anchor="start" size={16}>
          {p.crossLoad ? "2CL+Cp" : "CL+Cp"}
        </T>
        <Gnd x={387} y={287} />
        <Dot x={387} y={165} color={mint} />
        <Dot x={240} y={165} color={mint} />
        <Wire d="M240 244H92V250" color={violet} />
        <Dot x={240} y={244} color={violet} />
        <Cap x={92} y={282} color={violet} id="cx" label="CX" />
        <Gnd x={92} y={314} />
        <T x={117} y={229} id="cx" color={violet} size={17}>
          X
        </T>
      </g>
      <T x={560} y={45} id="cl" color={mint}>
        pA · {hz(o.fp)}
      </T>
      <T x={560} y={74} id="r1" color={mint}>
        Rₒ · {unit(o.rout, "Ω")}
      </T>
      <T x={560} y={127} id="cx" color={violet}>
        pX · {hz(o.fX)}
      </T>
      <T x={560} y={156} id="cx" color={violet}>
        CX · {unit(o.cx, "F")}
      </T>
      <T x={560} y={210} color={dim} size={13}>
        M2 源端为差模交流地
      </T>
      <T x={560} y={234} color={dim} size={13}>
        共栅管 M4 的源端为 X
      </T>
    </>
  );
}

export function LoadCircuit({ a }: { a: Analysis }) {
  const { p } = a;
  const cap = unit(p.cl, "F");
  return (
    <>
      <T x={24} y={25} size={13} color={dim} anchor="start">
        同一外接 CL · 每端对地
      </T>
      <Stage
        x={123}
        y={83}
        label="A₁"
        id="stCompare"
        sub={p.stCompare ? "套筒" : "五管"}
      />
      <Wire d="M56 83H123M209 83H590" color={blue} />
      <Arrow x={122} y={83} />
      <Arrow x={589} y={83} />
      <T x={47} y={83} color={blue}>
        e
      </T>
      <T x={604} y={83} color={blue}>
        A
      </T>
      <Stage x={123} y={196} label="−A₁" sub="一级" id="gm1" />
      <Stage x={381} y={196} label="−A₂" sub="二级" id="gm2" color={gold} />
      <Wire d="M56 196H123M209 196H381M467 196H590" color={gold} />
      <Arrow x={122} y={196} color={gold} />
      <Arrow x={380} y={196} color={gold} />
      <Arrow x={589} y={196} color={gold} />
      <T x={47} y={196} color={gold}>
        e
      </T>
      <T x={604} y={196} color={gold}>
        A
      </T>
      <T x={302} y={213} id="c1">
        E
      </T>
      {p.cc > 0 && (
        <>
          <Wire d="M302 196V140H330M458 140H483V196" color={mint} />
          <Dot x={302} y={196} color={mint} />
          <Dot x={483} y={196} color={mint} />
          {p.rz > 0 ? (
            <R x={362} y={140} id="rz" horizontal label="Rz" color={mint} />
          ) : (
            <Wire d="M330 140H394" color={mint} />
          )}
          <Cap x={426} y={140} horizontal id="cc" label="Cc" color={mint} />
        </>
      )}
      {[83, 196].map((y, i) => (
        <Group key={y} id="cl">
          <Dot x={528} y={y} />
          <Cap x={528} y={y + 32} color={i ? gold : blue} />
          <Gnd x={528} y={y + 64} />
          <T x={610} y={y + 33} color={i ? gold : blue}>
            CL {cap}
          </T>
        </Group>
      ))}
      <T x={354} y={50} color={dim} size={13} id="beta">
        两路均取 β = {num(p.beta, 4)}
      </T>
    </>
  );
}
