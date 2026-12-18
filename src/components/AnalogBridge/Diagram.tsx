import {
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
  gold,
  mint,
  red,
  dim,
  violet,
  fmt,
  type Ctx,
} from "../../studio/types";
import { type Analysis, cases, loadCase } from "../../analog/chain";
import { selfBias } from "../../analog/reference/bias";
import { biasNames, topologyNames } from "../../analog/design";
import { finiteZero } from "../../analog/network";
import { TAU } from "../../spectral/math";
const amp = (i: number) => fmt(i, "A", 3);
type Props = { d: Analysis; ctx: Ctx };
function Reference({ d: { o, p, valid } }: Props) {
  const c = valid ? mint : red;
  const idx = p.mode ? 0 : p.bias;
  if (idx === 2) {
    const b = selfBias(p);
    return (
      <>
        <Wire d="M48 31H196M48 31V35M196 31V35" id="vdd" />
        <Supply x={122} y={31} label={fmt(p.vdd, "V")} />
        <Mos x={48} y={67} p flip color={gold} id="refK" name="P₄" />
        <Mos x={196} y={67} p color={gold} id="refK" name="P₃" />
        <Wire d="M90 67H154M125 67V104H196" color={gold} id="refK" />
        <Dot x={125} y={67} color={gold} />
        <Dot x={196} y={104} color={gold} />
        <Wire d="M48 99V136M196 99V136" flow={o.ref} color={c} id="refRs" />
        <Wire d="M90 168H154M122 168V123H48" color={blue} id="mu" />
        <Dot x={122} y={168} color={blue} />
        <Dot x={48} y={123} color={blue} />
        <Mos
          x={48}
          y={168}
          flip
          color={blue}
          name="B₁"
          id="mu"
          current={o.ref}
        />
        <Mos
          x={196}
          y={168}
          color={blue}
          name="KB₁"
          id="refK"
          current={o.ref}
        />
        <Wire d="M48 200V264" flow={o.ref} color={c} id="bias" />
        <Gnd x={48} y={264} />
        <R x={196} y={232} id="refRs" color={c} />
        <Gnd x={196} y={264} />
        <T x={175} y={230} anchor="end" color={c} id="refRs">
          {p.refSC ? "Rₑq " : "Rₛ "}
          {fmt(b.r, "Ω", 3)}
        </T>
        <T x={124} y={294} id="refK" size={16} color={c} bold>
          Iref = {amp(o.ref)}
        </T>
        <T x={124} y={316} id="refStart" size={14} color={dim}>
          {b.valid ? "恒跨导 · 启动后" : "偏置未建立"}
        </T>
      </>
    );
  }
  if (idx === 0) {
    // The left plot uses the actual input pair. gm is independent of the
    // current budget in equivalent mode. The device sweep holds ISS fixed.
    const horizontal = p.mode ? "I尾" : "μ / μ₀";
    const nice = (v: number) => {
      const k = 10 ** Math.floor(Math.log10(Math.max(v, 1e-15)));
      return ([1, 2, 5, 10].find((x) => x * k >= v) ?? 10) * k;
    };
    const span = p.mode
      ? nice(Math.max(1e-7, o.itail * 1.2))
      : Math.max(2, p.mu);
    const gmAt = (x: number) =>
      p.mode ? o.gm1 : p.mu > 0 ? o.gm1 * Math.sqrt(x / p.mu) : 0;
    const limit = nice(1.1 * gmAt(span));
    const X = (x: number) => 32 + (194 * x) / span,
      Y = (x: number) => 213 - (91 * gmAt(x)) / limit;
    const here = p.mode ? o.itail : p.mu;
    const curve = Array.from({ length: 101 }, (_, i) => {
      const x = (span * i) / 100;
      return (i ? "L" : "M") + X(x) + " " + Y(x);
    }).join("");
    return (
      <>
        <T x={128} y={34} color={blue} size={17} id="mode" bold>
          {p.mode ? "等效参数实验" : "恒流偏置"}
        </T>
        <T x={128} y={60} size={14} color={dim}>
          {p.mode ? "独立指定 gm、R" : "固定输入对尾电流"}
        </T>
        <Group
          id={p.mode ? "gm1" : "mu"}
          title={p.mode ? "修改第一级跨导" : "修改迁移率"}
        >
          <T x={128} y={88} size={16} color={blue}>
            gm₁ = {fmt(o.gm1, "S", 4)}
          </T>
          <path
            d="M32 213H226M32 213V122"
            fill="none"
            stroke={dim}
            strokeWidth={1.5}
          />
          <path
            d="M32 122H226"
            stroke={dim}
            strokeDasharray="3 5"
            opacity={0.55}
          />
          <T x={32} y={111} anchor="start" size={13} color={dim}>
            {fmt(limit, "S", 3)}
          </T>
          <path d={curve} stroke={blue} strokeWidth={2.4} fill="none" />
          <path
            d={"M" + X(here) + " 213V" + Y(here) + "H32"}
            fill="none"
            stroke={mint}
            strokeDasharray="3 4"
          />
          <circle
            cx={X(here)}
            cy={Y(here)}
            r={4.5}
            fill={mint}
            stroke="#0c1823"
            strokeWidth={1.5}
          />
          <T x={32} y={227} size={13} color={dim}>
            0
          </T>
          <T x={128} y={228} size={14} color={dim}>
            {horizontal}
          </T>
          <T x={226} y={228} anchor="end" size={13} color={dim}>
            {fmt(span, p.mode ? "A" : "", 3)}
          </T>
          <T x={128} y={253} size={15} color={blue}>
            {p.mode
              ? "gm 独立于限流预算"
              : "gm ∝ √μ　·　" + fmt(p.mu, "", 3) + "×"}
          </T>
        </Group>
        <T x={128} y={282} color={mint} size={16} id="iss">
          I尾 = {amp(o.itail)}
        </T>
        <T x={128} y={308} color={dim} size={14} id="mode">
          {p.mode ? "切换到器件设计接入偏置" : "改用恒 gm，比较功耗"}
        </T>
      </>
    );
  }
  return (
    <>
      <T x={130} y={40} color={gold} id="bias" size={17} bold>
        {biasNames[idx]}
      </T>
      <T x={130} y={68} color={dim} id="bias" size={14}>
        {idx === 4
          ? "VBG / RVI"
          : idx === 3
            ? "ΔVBE / R₁"
            : "电阻与二极管连接管"}
      </T>
      <Supply x={121} y={109} label={fmt(p.vdd, "V")} />
      <Source x={121} y={141} color={c} id="bias" label="Iref" />
      <Wire d="M121 173V193M79 225H55V184H121" color={c} id="mirror" />
      <Dot x={121} y={184} color={c} />
      <Mos x={121} y={225} color={blue} current={o.ref} id="mirror" name="1×" />
      <Gnd x={121} y={257} />
      <T x={126} y={298} color={c} id="bias" bold size={17}>
        Iref = {amp(o.ref)}
      </T>
    </>
  );
}
function Tail({ d: { o, p, valid } }: Props) {
  const gain = !p.mode && p.bias !== 0;
  const c = valid ? mint : red,
    field = gain ? "mirror" : "iss";
  return (
    <>
      {gain && (
        <Group id="mirror" title="理想镜像。虚线表示电流复制关系">
          <Wire d="M229 277H278V249H424" dash color={c} />
          <path d="M412 244l12 5-12 5" fill="none" stroke={c} strokeWidth={2} />
          <T x={347} y={236} size={15} color={c} bold>
            {fmt(p.mirror)}× 镜像
          </T>
        </Group>
      )}
      <Source x={440} y={249} color={c} id={field} />
      <Gnd x={440} y={281} />
      <T x={467} y={249} color={c} anchor="start" bold id={field} size={16}>
        I尾 {amp(o.itail)}
      </T>
    </>
  );
}
export function Circuit(props: Props) {
  const {
    d: { o, p, valid },
  } = props;
  const input = p.mode ? "gm1" : "mu",
    load = p.mode ? "r1" : "linkR",
    output = p.mode ? "gm2" : "i2",
    c = valid ? mint : red;
  const i = valid ? o.id : 0;
  return (
    <>
      <Reference {...props} />
      <Wire d="M257 18V235" color="#283d52" dash />
      {o.two || p.topo === 0 ? (
        <g>
          <Wire
            d={
              o.two
                ? "M357 31H713M357 31V35M523 31V35M713 31V35"
                : "M357 31H523M357 31V35M523 31V35"
            }
          />
          <Supply x={440} y={31} id="vdd" label={fmt(p.vdd, "V")} />
          <Mos x={357} y={67} p flip color={gold} name="M₃" id={load} />
          <Mos x={523} y={67} p color={gold} name="M₄" id={load} />
          <Wire d="M399 67H481M440 67V109H357" color={gold} id="mirrorPole" />
          <Dot x={440} y={67} color={gold} />
          <Dot x={357} y={109} color={gold} />
          <Wire d="M357 99V133M523 99V133" flow={i} color={c} id={input} />
          <T x={344} y={118} color={c} anchor="end" id={input}>
            {amp(i)}
          </T>
          <T x={510} y={118} color={c} anchor="end" id={input}>
            {amp(i)}
          </T>
          <Mos x={357} y={165} color={blue} id={input} name="M₁" current={i} />
          <Mos
            x={523}
            y={165}
            flip
            color={blue}
            id={input}
            name="M₂"
            current={i}
          />
          <Wire
            d="M357 197V211H440M523 197V211H440M440 211V217"
            color={c}
            flow={i}
            id={input}
          />
          <Dot x={440} y={211} color={c} />
          <T x={440} y={191} id="vcm" color={dim}>
            P {valid ? fmt(o.vp, "V", 3) : "—"}
          </T>
          <T x={554} y={148} id="stepV" anchor="middle" color={blue}>
            vin
          </T>
          <Wire d="M315 165H289V317H572" color={violet} id="beta" />
          <T x={298} y={149} color={violet} id="beta">
            vfb
          </T>
          <Dot x={523} y={109} color={blue} id={load} />
          {o.two ? (
            <g>
              <Wire d="M523 109H655V67H671" color={blue} id={load} />
              <T x={605} y={90} color={blue} size={15} id={load} bold>
                E {valid ? fmt(o.nodeE, "V", 3) : "—"}
              </T>
              <Mos
                x={713}
                y={67}
                p
                color={gold}
                id={output}
                name="M₆"
                current={valid ? o.i2 : 0}
              />
              <Wire
                d="M713 99V206"
                color={c}
                flow={valid ? o.i2 : 0}
                id={output}
              />
              <Source x={713} y={238} color={c} id="i2" />
              <Gnd x={713} y={270} />
              <T x={736} y={238} color={c} anchor="start" id="i2">
                {amp(o.i2)}
              </T>
              <Wire d="M713 124H828" color={c} id="outCm" />
              <Dot x={713} y={124} color={c} />
              {p.cc > 0 ? (
                <Group id="cc" title="连接 E 与 A 的补偿支路">
                  <Wire d="M578 109V193H572M700 193H713" color={gold} />
                  <Dot x={578} y={109} color={gold} />
                  <Dot x={713} y={193} color={gold} />
                  <Cap x={604} y={193} color={gold} horizontal />
                  {p.rz > 0 ? (
                    <R id="rz" x={668} y={193} color={gold} horizontal />
                  ) : (
                    <Wire d="M636 193H700" color={gold} />
                  )}
                  <T x={603} y={214} color={gold}>
                    Cc
                  </T>
                  <T x={669} y={214} id="rz" color={gold}>
                    {p.rz ? "Rz" : "直连"}
                  </T>
                </Group>
              ) : (
                <T x={635} y={197} id="cc" size={16} color={dim}>
                  无补偿
                </T>
              )}
            </g>
          ) : (
            <Wire d="M523 109H632V124H828" color={c} id="outCm" />
          )}
          <T x={787} y={104} id="outCm" color={c} bold size={16}>
            A {valid ? fmt(o.ocm, "V", 3) : "—"}
          </T>
          <Wire d="M783 124V143M828 124V317H649" color={violet} id="beta" />
          <Dot x={783} y={124} color={c} />
          <Cap x={783} y={175} id="cl" color={blue} label="CL" />
          <Gnd x={783} y={207} />
          <Group id="beta" color={violet}>
            <path
              d="M649 301L572 317 649 333Z"
              fill="#191c30"
              stroke={violet}
              strokeWidth={1.7}
            />
            <T x={620} y={317} color={violet} size={14}>
              β
            </T>
            <T x={695} y={302} color={violet} size={15}>
              {fmt(p.beta)}
            </T>
          </Group>
        </g>
      ) : (
        <Other {...props} />
      )}
      {!o.differential && <Tail {...props} />}
    </>
  );
}

// For the three balanced topologies show the differential half circuit and
// the load as seen by one pin. The full biased schematic lives in op-ota.
function Other({ d: { o, p, valid }, ctx }: Props) {
  const c = valid ? mint : red,
    gm = p.mode ? "gm1" : "mu",
    load = p.mode || !p.linkR ? "r1" : "linkR";
  return (
    <>
      <T x={287} y={28} anchor="start" color={blue} id="topo" size={17} bold>
        {topologyNames[p.topo]} · 差模半电路
      </T>
      <T
        x={830}
        y={28}
        color={dim}
        anchor="end"
        size={14}
        onClick={() => ctx.send({ target: "op-ota", values: {} })}
      >
        查看晶体管连接 ↗
      </T>
      <Wire
        d="M396 109V84H784M524 84V109M658 84V109M396 173V187H658V173M524 173V188"
        color={blue}
      />
      <Source x={396} y={141} id={gm} up color={mint} />
      <R x={524} y={141} color={gold} label="R₁" id={load} />
      <Cap x={658} y={141} color={blue} label="Cout" id="cl" />
      <Dot x={524} y={84} color={blue} />
      <Dot x={658} y={84} color={blue} />
      <Dot x={524} y={187} />
      <Gnd x={524} y={188} />
      <T x={350} y={141} id={gm} color={mint} size={15}>
        gm·vid/2
      </T>
      <T x={524} y={64} id={load} color={gold} size={16}>
        {fmt(o.r1, "Ω", 3)}
      </T>
      <T x={658} y={64} id="cl" color={blue} size={16}>
        {fmt(o.cout, "F", 3)}
      </T>
      <T x={794} y={84} color={blue} anchor="start" id="outCm" size={16}>
        vod/2
      </T>
      <T x={560} y={234} color={c} size={17} id={gm} bold>
        I尾 {amp(o.itail)}　→　每支 {amp(o.id)}　→　gm {fmt(o.gm1, "S", 3)}
      </T>
      <T x={557} y={265} color={dim} size={14} id="cl">
        {p.crossLoad ? "跨接电容折算为每端 2CL" : "每端单独驱动 CL"}
        {p.parasitics ? "，已加漏结寄生" : ""}
      </T>
      <T x={560} y={296} color={dim} size={14} id="beta">
        vid = vin − βvod
        {o.telescope || o.folded
          ? "　·　内部节点极点 " + fmt(o.fX, "Hz", 3)
          : ""}
      </T>
      {p.bias > 0 && !p.mode && (
        <Wire d="M238 277H272V234H328" dash color={mint} id="mirror" />
      )}
    </>
  );
}
export function Equivalent(props: Props) {
  const {
    d: { o, p },
    ctx,
  } = props;
  if (o.differential)
    return (
      <>
        <Reference {...props} />
        <Other {...props} />
      </>
    );
  const g1 = p.mode ? "gm1" : "mu",
    r1 = p.mode || !p.linkR ? "r1" : "linkR",
    r2 = p.mode || !p.linkR ? "r2" : "linkR";
  const z = finiteZero(o.gm2, p.cc, p.rz);
  return (
    <>
      <T x={32} y={22} anchor="start" color={blue} bold size={17}>
        {o.two ? "两节点 KCL" : "一级跨导负载"}
      </T>
      <T x={815} y={22} anchor="end" id="beta" color={violet} size={16}>
        e = vin − {fmt(p.beta)} vout
      </T>
      <Wire
        d="M81 148V117H337V148M208 117V148M81 212V232H337V212M208 212V232"
        color={blue}
      />
      <Dot x={208} y={117} color={blue} />
      <Dot x={208} y={232} />
      <Gnd x={208} y={232} />
      <Source x={81} y={180} up={!o.two} id={g1} color={blue} label="Gₘ₁ e" />
      <R x={208} y={180} color={gold} id={r1} label="R₁" />
      <Cap
        x={337}
        y={180}
        color={blue}
        id={o.two ? "c1" : "cl"}
        label={o.two ? "C₁" : "CL"}
      />
      <T x={81} y={273} color={blue} id={g1} size={17}>
        {fmt(o.gm1, "S", 3)}
      </T>
      <T x={208} y={273} color={gold} id={r1} size={17}>
        {fmt(o.r1, "Ω", 3)}
      </T>
      <T x={337} y={273} color={blue} id={o.two ? "c1" : "cl"} size={17}>
        {fmt(o.two ? o.c1 : o.cout, "F", 3)}
      </T>
      {o.two ? (
        <g>
          <Wire
            d="M513 148V117H777V148M645 117V148M513 212V232H777V212M645 212V232"
            color={mint}
          />
          <Dot x={645} y={117} color={mint} />
          <Dot x={645} y={232} />
          <Gnd x={645} y={232} />
          <Source
            x={513}
            y={180}
            color={mint}
            id={p.mode ? "gm2" : "i2"}
            label="gm₂ vE"
          />
          <R x={645} y={180} color={gold} label="R₂" id={r2} />
          <Cap x={777} y={180} color={mint} label="Cout" id="cl" />
          <T x={513} y={273} color={mint} id={p.mode ? "gm2" : "i2"} size={17}>
            {fmt(o.gm2, "S", 3)}
          </T>
          <T x={645} y={273} color={gold} id={r2} size={17}>
            {fmt(o.r2, "Ω", 3)}
          </T>
          <T x={777} y={273} color={mint} id="cl" size={17}>
            {fmt(o.cout, "F", 3)}
          </T>
          {p.cc > 0 ? (
            <g>
              <Wire d="M337 117V73H361M489 73H513V117" color={gold} id="cc" />
              <Cap x={393} y={73} id="cc" color={gold} horizontal />
              {p.rz > 0 ? (
                <R x={457} y={73} horizontal color={gold} id="rz" />
              ) : (
                <Wire d="M425 73H489" id="rz" color={gold} />
              )}
              <T x={385} y={48} id="cc" color={gold} size={14}>
                {fmt(p.cc, "F", 3)}
              </T>
              <T x={466} y={48} id="rz" color={gold} size={14}>
                {fmt(p.rz, "Ω", 3)}
              </T>
              <T x={425} y={111} id="rz" color={gold} size={14}>
                {!Number.isFinite(z)
                  ? "无有限零点"
                  : (z > 0 ? "RHP " : "LHP ") + fmt(Math.abs(z) / TAU, "Hz", 3)}
              </T>
            </g>
          ) : (
            <T x={425} y={73} id="cc" color={dim} size={16}>
              无补偿
            </T>
          )}
          <Dot x={337} y={117} color={blue} />
          <Dot x={513} y={117} color={mint} />
          <T x={271} y={95} id={r1} color={blue} bold size={16}>
            E
          </T>
          <T x={570} y={95} id={r2} color={mint} bold size={16}>
            A
          </T>
        </g>
      ) : (
        <g>
          <Wire d="M337 117H466" id={r1} color={mint} />
          <T x={483} y={117} id={r1} anchor="start" color={mint} size={17}>
            vout
          </T>
          <T x={586} y={178} id={r1} color={blue} size={20}>
            A₀ = Gₘ₁ R₁
          </T>
          <T x={586} y={214} id="cl" color={dim} size={16}>
            fp ≈ {fmt(o.fp, "Hz", 3)}
          </T>
        </g>
      )}
      <T x={425} y={315} id="mirrorPole" size={15} color={dim}>
        {p.mirrorPole
          ? "Gₘ₁ 含电流镜快慢路径　·　fp,m = " + fmt(o.fMirror, "Hz", 3)
          : (o.two ? "Yc = sCc / (1 + sRzCc)　·　" : "") +
            "交流小信号，地为交流参考"}
      </T>
    </>
  );
}
const regression = cases();
export function CaseTable({ d, ctx }: Props) {
  const data = [...regression, d];
  const columns = [
    "方案",
    "I尾",
    "Gₘ₁",
    "R₁",
    "A₀ (V/V)",
    "GX (MHz)",
    "PM",
    "核心功耗",
  ];
  const pos = [31, 190, 284, 376, 471, 576, 674, 779];
  return (
    <>
      <T x={27} y={22} anchor="start" size={17} color={blue} bold>
        只变输入与参考管迁移率
      </T>
      <T x={819} y={22} anchor="end" color={dim} size={14}>
        点击任一参考行载入整组条件
      </T>
      {columns.map((label, i) => (
        <T
          key={label}
          x={pos[i]}
          y={62}
          size={14}
          anchor={i ? "middle" : "start"}
          color={dim}
        >
          {label}
        </T>
      ))}
      {data.map(({ o, l }, i) => {
        const current = i === 3,
          highlight = i === d.controlled.id;
        const color = current ? mint : highlight ? blue : "#c9d8e5";
        const row = [
          current ? "当前设计" : regression[i].label + " ↗",
          amp(o.itail),
          fmt(o.gm1, "S", 4),
          fmt(o.r1, "Ω", 3),
          fmt(o.a0, "", 5),
          fmt(l.gx / 1e6, "", 5),
          fmt(l.pm, "°", 4),
          fmt(o.corePower, "W", 3),
        ];
        return (
          <Group
            key={i}
            title={current ? "当前设计" : "载入 " + regression[i].label}
            onClick={current ? undefined : () => ctx.set(loadCase(d.p, i))}
          >
            <rect
              x={14}
              y={80 + 45 * i}
              width={825}
              height={41}
              rx={5}
              fill={
                current
                  ? "#10302f"
                  : highlight
                    ? "#162f49"
                    : i % 2
                      ? "#101e30"
                      : "#0e1826"
              }
            />
            {row.map((value, j) => (
              <T
                key={j}
                x={pos[j]}
                y={101 + 45 * i}
                anchor={j ? "middle" : "start"}
                size={15}
                bold={current}
                color={color}
              >
                {j > 0 && !o.valid ? "—" : value}
              </T>
            ))}
          </Group>
        );
      })}
      <T
        x={29}
        y={280}
        anchor="start"
        size={15}
        color={d.controlled.id >= 0 ? mint : gold}
      >
        {d.controlled.id >= 0
          ? "✓ 当前条件与参考行一致"
          : "已离开参考条件 · " + d.controlled.reasons.slice(0, 3).join("、")}
      </T>
      <T x={29} y={312} color={dim} anchor="start" size={14}>
        参考行固定第二级、λ 和电容。左侧两管电流增加后，ro 下降，即使 gm
        不变也会降低 A₀。
      </T>
    </>
  );
}
