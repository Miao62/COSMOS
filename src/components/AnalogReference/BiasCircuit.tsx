import {
  Wire,
  Dot,
  T,
  R,
  Supply,
  Gnd,
  Mos,
  Cap,
  Source,
  Group,
} from "../../studio/svg";
import {
  fmt,
  mint,
  gold,
  blue,
  red,
  dim,
  violet,
  type Ctx,
  type Params,
} from "../../studio/types";
import { selfBias, resistorBias } from "../../analog/reference/bias";
import { referencePorts } from "../../analog/reference/ports";
import type { startup } from "../../analog/reference/startup";
import { mobility } from "../../analog/design";
import { design, setRatio, solveMirror } from "../../mirror/model";
import { Port, Meter, current, voltage } from "./common";

// Re-use the chapter-5 branch at the chapter-12 working point. Mobility has
// already been temperature-scaled, so keep the device library at its T0.
export function fifthMirror(p: Params, ref: number) {
  const point = setRatio(
    {
      ...design("basic"),
      vdd: p.vdd,
      out: p.vdd / 2,
      ref,
      w: (p.bRef * mobility(p)) / p.kn,
      l: 1,
      mob: p.kn * 1e6,
      vt: p.vth,
      clm: false,
      temp: 300,
    },
    p.mirror,
  );
  return ref > 0 ? solveMirror(point) : null;
}
export function MirrorSource({ ctx, p }: { ctx: Ctx; p: Params }) {
  if (p.bias === 2) return <SelfCell p={p} ctx={ctx} />;
  const z = referencePorts(p),
    res = p.bias === 1,
    invalid = !z.valid;
  const m = fifthMirror(p, z.ref),
    iref = z.ref;
  const color = invalid ? red : mint;
  const click = () => ctx.set({ bias: res ? 2 : 1, mode: 0 });
  return (
    <>
      <Supply x={190} y={35} label={"VDD  " + voltage(p.vdd)} id="vdd" />
      <Wire d="M190 35V51" />
      <Wire d="M190 115V187" color={color} flow={iref} />
      <Group
        id={res ? "refR" : "iss"}
        onClick={click}
        title={res ? "换成自偏置" : "把理想 IREF 换成电阻偏置"}
      >
        <rect x={172} y={55} width={147} height={56} fill="transparent" />
        {res ? (
          <R x={190} y={83} color={gold} />
        ) : (
          <Source x={190} y={83} color={color} />
        )}
        <T x={213} y={72} anchor="start" color={res ? gold : color}>
          {res
            ? "R " + fmt(resistorBias(p).r, "Ω")
            : p.bias === 3
              ? "PTAT 取样"
              : p.bias === 4
                ? "带隙经 V/I"
                : "理想 IREF"}
        </T>
        <T x={213} y={94} anchor="start" color={dim} size={12}>
          {res ? "点击换自偏置" : "点击换电阻"}
        </T>
      </Group>
      <Meter
        x={30}
        y={79}
        label="参考 IREF"
        value={invalid ? "未建立" : current(iref)}
        color={color}
        id={res ? "refR" : "iss"}
        onClick={click}
      />
      <Mos
        x={190}
        y={219}
        flip
        name="M1"
        id="bRef"
        color={color}
        current={iref}
      />
      <Mos
        x={474}
        y={219}
        name="M2"
        id="mirror"
        color={blue}
        current={m?.o.i}
      />
      <Wire d="M190 251V276H474V251M332 276V284" />
      <Gnd x={332} y={284} />
      <Wire d="M190 143H265V219M232 219H432" color={color} id="bRef" />
      <Dot x={190} y={143} color={color} />
      <Dot x={265} y={219} color={color} />
      <T x={341} y={199} color={color} id="bRef">
        VG {m ? voltage(m.r.gate) : "—"}
      </T>
      <T x={341} y={242} color={dim} size={13}>
        IG = 0
      </T>
      <Wire d="M524 92H474V187" color={blue} flow={m?.o.i} />
      <Dot x={474} y={92} color={blue} />
      <Port
        x={524}
        y={92}
        amp
        sink
        label="镜像下拉电流"
        value={m?.o.i ?? 0}
        id="mirror"
        invalid={invalid}
      />
      <T x={492} y={151} color={blue} anchor="start" id="vdd">
        Vo = {voltage(p.vdd / 2)}
      </T>
      <T x={519} y={219} color={blue} anchor="start" id="mirror">
        {fmt(p.mirror)} × (W/L)₁
      </T>
      <T
        x={519}
        y={243}
        anchor="start"
        color={m?.o.valid ? mint : red}
        size={13}
      >
        {m?.o.valid ? "满足饱和" : invalid ? "无电流" : "余量不足"}
      </T>
    </>
  );
}
export function SelfCell({
  p,
  ctx,
  run,
  showStartup = false,
}: {
  p: Params;
  ctx: Ctx;
  run?: ReturnType<typeof startup>;
  showStartup?: boolean;
}) {
  const z = run?.point ?? selfBias(p),
    at = run ? Math.min(run.t.length - 1, ctx.index) : 0;
  const v = run ? run.supply[at] : p.vdd,
    i = run ? run.i[at] : z.current,
    inject = run ? run.inj[at] : 0;
  const x = run ? run.gates[at] : z.valid ? z.x : NaN,
    y = i > 0 ? v - p.vthp - Math.sqrt((2 * i) / z.bp) : NaN;
  const col = i > 0 ? mint : dim,
    up = i > 0 ? gold : dim;
  const shunt = showStartup && !!p.refStart;
  const edit = () => ctx.set({ refStart: +!p.refStart });
  const key = p.refSC ? "refCs" : "refRs";
  const scLive = ctx.plot === "时钟纹波";
  const phase = scLive ? (ctx.x * p.refF) % 1 : 0;
  const charge = phase < p.refClockDuty;
  return (
    <>
      <Supply x={280} y={32} label={"VDD  " + voltage(v)} id="vdd" />
      <Wire d="M160 35V32H618V35M400 32V35" />
      <Dot x={400} y={32} />
      <Mos x={160} y={67} flip p name="M4" color={up} id="vdd" current={i} />
      <Mos x={400} y={67} p name="M3" color={up} id="vdd" current={i} />
      <Wire
        d="M202 67H358M338 67V110H400M400 110H523V67H576"
        color={up}
        id="vdd"
      />
      <Dot x={338} y={67} color={up} />
      <Dot x={400} y={110} color={up} />
      <Wire d="M160 99V156" color={col} flow={i} />
      <Wire d="M400 99V156" color={col} flow={i} />
      <Mos x={160} y={188} flip name="M1" id="bRef" color={col} current={i} />
      <Mos x={400} y={188} name="M2" id="refK" color={col} current={i} />
      <Wire d="M160 132H213V188M202 188H358" color={col} id="bRef" />
      <Dot x={160} y={132} color={col} />
      <Dot x={213} y={188} color={col} />
      <Meter
        x={21}
        y={115}
        label="X · 栅压"
        value={voltage(x)}
        color={col}
        id="bRef"
      />
      <T x={416} y={132} anchor="start" id="vdd" color={up}>
        Y {voltage(y)}
      </T>
      <T x={132} y={207} anchor="end" size={13} color={col} id="bRef">
        B₁
      </T>
      <T x={444} y={188} anchor="start" size={14} color={col} id="refK">
        {fmt(p.refK)} B₁
      </T>
      <Wire d="M160 220V287" />
      <Gnd x={160} y={287} />
      {shunt ? (
        <Group id="refStrength" onClick={edit} title="受控启动支路，点击断开">
          <Wire d="M338 110H273V117M273 181V188" color={violet} flow={inject} />
          <Source x={273} y={149} color={inject > 0 ? violet : dim} />
          <Dot x={338} y={110} color={up} />
          <Dot x={273} y={188} color={col} />
          <T
            x={294}
            y={148}
            size={12}
            color={inject > 0 ? violet : dim}
            anchor="start"
          >
            {inject > 0
              ? "注入"
              : run && run.t[at] < run.start
                ? "待机"
                : "退出"}
          </T>
        </Group>
      ) : showStartup ? (
        <T x={278} y={143} id="refStart" onClick={edit} color={red}>
          启动断开
        </T>
      ) : (
        <T x={277} y={139} size={14} color={col} id="refK">
          {i > 0 ? current(i) : "零状态"}
        </T>
      )}
      {ctx.plot === "交点" && !!p.refDivided && (
        <T x={278} y={164} color={red} id="zero" size={13}>
          约掉 I = 0
        </T>
      )}
      {!p.refSC ? (
        <>
          <Wire d="M400 220V222" />
          <R
            x={400}
            y={254}
            id={key}
            label={"Rₛ  " + fmt(z.r, "Ω")}
            color={blue}
          />
          <Gnd x={400} y={286} />
        </>
      ) : (
        <Group id="refCs" title="开关电容替代退化电阻">
          <Wire d="M400 220V225M400 244V249H490V257M490 279V291" color={blue} />
          <Wire
            d={
              charge
                ? "M400 225V244M490 257L500 276"
                : "M400 225L390 241M490 257V279"
            }
            color={blue}
          />
          <Dot x={400} y={225} color={blue} />
          <Dot x={400} y={244} color={blue} />
          <Dot x={490} y={257} color={blue} />
          <Dot x={490} y={279} color={blue} />
          <Cap x={400} y={281} label="Cₛ" color={blue} />
          <Gnd x={400} y={313} />
          <Gnd x={490} y={291} />
          <T x={370} y={231} color={charge ? gold : dim}>
            φ₁
          </T>
          <T x={525} y={269} color={charge ? dim : gold}>
            φ₂
          </T>
          <Wire d="M523 110V125" color={blue} />
          <Dot x={523} y={110} color={blue} />
          <Dot x={400} y={249} color={blue} />
          <Cap x={523} y={157} color={blue} label="Cᵦ" id="refCB" />
          <Gnd x={523} y={189} />
          <T x={529} y={231} anchor="start" color={blue}>
            RΣ ≈ {fmt(z.r, "Ω")}
          </T>
        </Group>
      )}
      <T x={p.refSC ? 229 : 270} y={244} size={13} color={dim} id={key}>
        I Rₛ
      </T>
      <T x={p.refSC ? 229 : 270} y={265} color={blue} id={key}>
        {voltage(i * z.r)}
      </T>
      <Mos
        x={618}
        y={67}
        name="Mₒ"
        p
        id="mirror"
        current={p.mirror * i}
        color={up}
      />
      <Wire d="M618 99V126" color={col} flow={i * p.mirror} />
      <Wire d="M618 126V135H635" color={col} />
      <Port
        x={635}
        y={135}
        label="I 尾"
        value={i * p.mirror}
        amp
        id="mirror"
        invalid={!z.feasible}
      />
      <T x={616} y={182} id="mirror" color={dim}>
        {fmt(p.mirror)} × IREF
      </T>
      {showStartup && (
        <Meter
          x={566}
          y={247}
          label="启动电流"
          value={current(inject)}
          id="refStrength"
          color={violet}
        />
      )}
      {!showStartup && !p.refSC && (
        <Meter
          x={570}
          y={246}
          label="gₘ₁"
          value={z.valid ? fmt(z.gm, "S") : "—"}
          color={mint}
          id="refRs"
        />
      )}
      {scLive && p.refSC && (
        <Meter
          x={571}
          y={264}
          label="旁路 ΔV"
          value={z.valid ? voltage(ctx.at("旁路 ΔV")) : "—"}
          color={mint}
          id="refCB"
        />
      )}
    </>
  );
}
