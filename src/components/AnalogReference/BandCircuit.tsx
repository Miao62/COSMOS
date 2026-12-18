import type { Ctx, Params } from "../../studio/types";
import { blue, dim, gold, mint, red, violet, fmt } from "../../studio/types";
import {
  Mos,
  Supply,
  Gnd,
  R,
  Wire,
  Dot,
  Group,
  T,
  Box,
} from "../../studio/svg";
import type { BandPoint } from "../../analog/reference/bandgap";
import { Port, Meter, voltage, current } from "./common";

// Grounded base and collector. The emitter arrow points into the vertical base.
export function Pnp({
  x,
  y,
  id,
  name,
  color = blue,
}: {
  x: number;
  y: number;
  id: string;
  name: string;
  color?: string;
}) {
  return (
    <Group id={id} title={name + " · 寄生 PNP"}>
      <g
        transform={"translate(" + x + " " + y + ")"}
        fill="none"
        stroke={color}
        strokeWidth={1.85}
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M0 -25V-17L-14 -7M-14 7L0 17V26M-14 -15V15M-14 0H-34V26H0" />
        <path d="M-12 -9L-8 -17L-3 -11Z" fill={color} stroke="none" />
        <circle cx="0" cy="26" r="2.3" fill={color} />
      </g>
      <T x={x + 10} y={y} color={color} size={13} anchor="start">
        {name}
      </T>
      <Gnd x={x} y={y + 26} />
    </Group>
  );
}
type Props = { p: Params; g: BandPoint; ctx: Ctx; only?: boolean };
export const bandViews = ["电路", "反馈方向"];
function FeedbackPath({ p, g }: Props) {
  const reverse = !!p.bgReverse;
  const color = reverse ? red : mint;
  const x = p.bgSense === 1,
    y = p.bgSense === 2;
  return (
    <>
      <T x={380} y={26} size={17} color={color} bold>
        {reverse ? "输入互换 · 正反馈" : "负反馈抵消扰动"}
      </T>
      <T x={380} y={52} color={dim}>
        从 Y 上升一点开始，沿箭头走一圈
      </T>
      <Box
        x={36}
        y={104}
        w={143}
        h={64}
        label="Y − X ↑"
        sub="输入差模扰动"
        color={gold}
        id="bgSense"
      />
      <Wire d="M179 136H237" color={color} flow={1} />
      <Box
        x={237}
        y={104}
        w={122}
        h={64}
        label={reverse ? "P ↓" : "P ↑"}
        sub={reverse ? "输出取反" : "运放同相端"}
        color={color}
        id="bgReverse"
      />
      <Wire d="M359 136H417" color={color} flow={1} />
      <Box
        x={417}
        y={104}
        w={126}
        h={64}
        label={reverse ? "I₄ ↑" : "I₄ ↓"}
        sub="PMOS · −gₘ"
        color={color}
        id="bgRatio"
      />
      <Wire d="M543 136H590" color={color} flow={1} />
      <Box
        x={590}
        y={104}
        w={137}
        h={64}
        label={reverse ? "Iᵣ R₁ ↑" : "Iᵣ R₁ ↓"}
        sub="两结共模近似消除"
        color={color}
        id="bgR"
      />
      <Wire d="M659 168V211H107V168" flow={1} color={color} />
      <T x={380} y={193} color={color} size={14}>
        {reverse ? "差值被进一步放大" : "Y − X 回落，反向纠正"}
      </T>
      <Meter
        x={100}
        y={260}
        center
        label="X · |VBE₁|"
        value={g.coreValid ? voltage(g.x) : "未建立"}
        color={x ? mint : blue}
        id="bgVbe"
      />
      <Meter
        x={295}
        y={260}
        center
        label="Y · |VBE₂| + Iᵣ R₁"
        value={g.coreValid ? voltage(g.y) : "未建立"}
        color={y ? mint : gold}
        id="bgR"
      />
      <Meter
        x={479}
        y={260}
        center
        label="X − Y"
        value={g.coreValid ? voltage(g.error) : "未建立"}
        id="bgVos"
        color={color}
      />
      <Meter
        x={658}
        y={260}
        center
        label="P · 运放输出"
        value={g.coreValid ? voltage(g.vg) : "未建立"}
        id="bgGain"
        color={violet}
      />
    </>
  );
}

export function BandCircuit({ p, g, ctx, only = false }: Props) {
  if (ctx.view === "反馈方向") return <FeedbackPath p={p} g={g} ctx={ctx} />;
  const left = only ? 195 : 146,
    right = only ? 465 : 376,
    mid = (left + right) / 2,
    out = 586;
  const ok = g.coreValid,
    good = g.valid,
    low = !!p.bgLow,
    rev = !!p.bgReverse;
  const c = rev ? red : ok ? mint : dim,
    cc = good ? gold : red;
  const selected = (n: number) =>
    ctx.focus === "bgX"
      ? n === 1
      : ctx.focus === "bgY"
        ? n === 2
        : p.bgSense === n;
  const sense = (n: number) => () =>
    ctx.set({ bgSense: p.bgSense === n ? 0 : n });
  const xv = selected(1) ? mint : ok ? blue : dim,
    yv = selected(2) ? mint : ok ? gold : dim;
  const gx = (x: number) => x - mid;
  const d = low ? 94 : 78;
  const off = p.bgVos !== 0;
  const trace = selected(1)
    ? "X 取自 Q₁"
    : selected(2)
      ? "Y 取自 Q₂ + R₁"
      : rev
        ? "正反馈"
        : Math.abs(g.error) > 1e-9
          ? "X − Y"
          : "X ≈ Y";
  return (
    <>
      {([left, right, ...(only ? [] : [out])] as number[]).map((x) => (
        <Supply key={x} x={x} y={31} label="VDD" id="vdd" />
      ))}
      <Mos
        x={left}
        y={63}
        p
        flip
        id="bgRatio"
        color={ok ? blue : red}
        name="M3"
        current={ok ? g.i3 : 0}
      />
      <Mos
        x={right}
        y={63}
        p
        id="bgRatio"
        color={ok ? blue : red}
        name="M4"
        current={ok ? g.i4 : 0}
      />
      <Wire
        d={"M" + (left + 42) + " 63H" + (right - 42)}
        color={c}
        id="bgGain"
      />
      <Wire d={"M" + mid + " 63V80"} color={c} id="bgGain" />
      <Dot x={mid} y={63} color={c} id="bgGain" />
      <T x={mid} y={43} size={13} color={c} id="bgGain">
        P · {ok ? voltage(g.vg) : "—"}
      </T>
      <T x={left - 10} y={104} anchor="end" id="bgRatio" color={blue} size={13}>
        {ok ? current(g.i3) : "—"}
      </T>
      <T
        x={right + 10}
        y={104}
        anchor="start"
        id="bgRatio"
        color={blue}
        size={13}
      >
        {ok ? current(g.i4) : "—"}
      </T>
      <Wire d={"M" + left + " 95V148"} color={xv} flow={ok ? g.i3 : 0} />
      <Wire d={"M" + right + " 95V148"} color={yv} flow={ok ? g.i4 : 0} />
      <g transform={"translate(" + mid + " 0)"}>
        <Group id="bgReverse" title="运放 · 反接输入可观察反馈方向">
          <path
            d="M0 80L-48 130H48Z"
            fill="#0c1d2e"
            stroke={c}
            strokeWidth={1.9}
            strokeLinejoin="round"
          />
          <T x={0} y={107} size={14} color={c}>
            A
          </T>
        </Group>
        {([1, 2] as const).map((n) => {
          const first = n === 1,
            clr = first ? xv : yv,
            s = first ? -1 : 1;
          return (
            <Group
              key={n}
              id={first ? "bgX" : "bgY"}
              onClick={sense(n)}
              title={first ? "追踪 X 端" : "追踪 Y 端"}
            >
              <rect
                x={first ? gx(left) : 23}
                y={111}
                width={gx(right) - 23}
                height={44}
                fill="transparent"
              />
              <rect
                x={s * 23 - 14}
                y={106}
                width={28}
                height={43}
                rx={4}
                stroke="none"
                fill={selected(n) ? clr + "35" : "transparent"}
              />
              <T x={s * 23} y={120} color={rev ? red : clr} size={19} bold>
                {first !== rev ? "−" : "+"}
              </T>
              <Wire
                d={"M" + s * 23 + " 130V148H" + gx(first ? left : right)}
                color={clr}
              />
              <Dot x={gx(first ? left : right)} y={148} color={clr} />
            </Group>
          );
        })}
        {off && (
          <Group id="bgVos" title="输入失调 · 正号在运放一端">
            <circle
              cx={60}
              cy={148}
              r={13}
              fill="#0c1724"
              stroke={violet}
              strokeWidth={1.5}
            />
            <T x={60} y={148} color={violet} size={12}>
              + −
            </T>
            <T x={60} y={126} size={11} color={violet}>
              VOS
            </T>
          </Group>
        )}
        <T x={0} y={179} id="bgSense" color={c} bold>
          {trace}
        </T>
        <T x={0} y={200} size={13} color={c} id="bgVos">
          {ok
            ? Math.abs(g.error) > 1e-9
              ? voltage(g.error)
              : "负反馈"
            : "未建立"}
        </T>
        <T x={-4} y={247} size={13} color={dim} id="bgN">
          J₁ / J₂
        </T>
        <T x={-4} y={268} size={16} bold color={g.n > 1 ? mint : red} id="bgN">
          n = {fmt(g.n)}
        </T>
      </g>
      <T
        x={left - 8}
        y={131}
        anchor="end"
        color={xv}
        id="bgX"
        onClick={sense(1)}
      >
        X {ok ? voltage(g.x) : "—"}
      </T>
      <T
        x={right + 8}
        y={131}
        anchor="start"
        color={yv}
        id="bgY"
        onClick={sense(2)}
      >
        Y {ok ? voltage(g.y) : "—"}
      </T>
      <Wire
        d={"M" + left + " 148V243"}
        color={xv}
        flow={ok ? g.i1 : 0}
        id="bgVbe"
      />
      <Pnp x={left} y={268} name="Q₁" id="bgVbe" color={xv} />
      <Wire d={"M" + right + " 148V166"} color={yv} />
      <R x={right} y={198} color={yv} label="R₁" id="bgR" />
      <Wire
        d={"M" + right + " 230V243"}
        color={yv}
        flow={ok ? g.iptat : 0}
        id="bgR"
      />
      <Pnp x={right} y={268} name="Q₂" id="bgN" color={yv} />
      {low &&
        [left - d, right + d].map((x, i) => (
          <g key={x}>
            <Wire
              d={"M" + (i ? right : left) + " 148H" + x + "V193"}
              color={blue}
              flow={ok ? (i ? g.iCTAT : g.x / g.r3) : 0}
            />
            <R x={x} y={225} color={blue} id="bgM" label={i ? "R₂" : "R₃"} />
            <Wire d={"M" + x + " 257V294"} color={blue} />
            <Gnd x={x} y={294} />
          </g>
        ))}
      {only ? (
        <>
          <T x={654} y={52} color={dim} size={13}>
            R₁ 电流取样
          </T>
          <Port
            x={594}
            y={100}
            label="IPTAT"
            id="bgR"
            amp
            value={g.iptat}
            invalid={!ok}
          />
          <Meter
            x={652}
            y={172}
            id="temp"
            center
            label="热电压 Vₜ"
            value={voltage(g.vt)}
            color={blue}
          />
          <Meter
            x={652}
            y={248}
            id="bgN"
            center
            label="ΔVBE"
            value={voltage(g.delta)}
            color={gold}
          />
        </>
      ) : (
        <>
          <Mos
            x={out}
            y={63}
            p
            color={cc}
            current={good ? g.i5 : 0}
            gate="P"
            name="M5"
            id="bgMirrorErr"
          />
          <T
            x={out + 10}
            y={104}
            anchor="start"
            id="bgMirrorErr"
            color={cc}
            size={13}
          >
            {good ? current(g.i5) : "—"}
          </T>
          <Wire
            d={"M" + out + " 95V148"}
            color={cc}
            flow={good ? g.i5 : 0}
            id="bgMirrorErr"
          />
          <Wire d={"M" + out + " 148H620"} color={cc} />
          <Dot x={out} y={148} color={cc} />
          <Port
            x={620}
            y={148}
            label={low ? "VBG" : "VREF"}
            id={low ? "bgScale" : "bgM"}
            value={g.vo}
            invalid={!good}
          />
          <Wire d={"M" + out + " 148V" + (low ? 193 : 166)} color={cc} />
          <R
            x={out}
            y={low ? 225 : 198}
            label={low ? "R₄" : "R₂"}
            id={low ? "bgScale" : "bgM"}
            color={cc}
          />
          {low ? (
            <>
              <Wire d={"M" + out + " 257V294"} color={cc} />
              <Gnd x={out} y={294} />
            </>
          ) : (
            <>
              <Wire d={"M" + out + " 230V243"} color={cc} />
              <Pnp x={out} y={268} id="bgVbe" name="Q₃" />
            </>
          )}
          <Meter
            x={687}
            y={216}
            center
            label={low ? "R₄ / R₂" : "R₂ / R₁"}
            value={fmt(low ? p.bgScale : g.ratio)}
            id={low ? "bgScale" : "bgM"}
            color={gold}
          />
        </>
      )}
    </>
  );
}
