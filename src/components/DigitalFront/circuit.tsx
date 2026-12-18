import type { ReactNode } from "react";
import {
  Cap,
  Dot,
  Gnd,
  Group,
  Inv,
  Mos,
  R,
  Supply,
  T,
  Wire,
} from "../../studio/svg";
import { blue, mint, gold, red, dim, fmt, type Ctx } from "../../studio/types";
import { branches, type Inverter, type DCRoot } from "../../digital/front/dc";
import {
  branchOn,
  logic,
  nonzero,
  reg,
  scalar,
  tone,
  VoltageSource,
  volts,
} from "./shared";

export function formatRoot(r: DCRoot) {
  return !r.valid
    ? "未知"
    : r.unique
      ? volts(r.value, 4)
      : r.kind === "ceiling"
        ? volts(r.lo, 4)
        : "[" + scalar(r.lo) + ", " + scalar(r.hi) + "] V";
}
export type Operating = {
  x: number;
  y: number;
  ip: number;
  in: number;
  net: number;
  il: number;
};
export const topologies = ["电阻", "增强 NMOS", "伪 NMOS", "互补 CMOS"];
type Props = {
  ctx: Ctx;
  q: Inverter;
  op: Operating;
  cl: number;
  tail?: ReactNode;
  equivalent?: { rp: number; rn: number };
  automatic?: boolean;
  idealSwitches?: boolean;
  inputAction?: () => void;
  outputAction?: () => void;
  level?: string;
  vague?: boolean;
};

/** Identical rail, gate, Y, NMOS and capacitor coordinates across the
 * four DC topologies, the time-domain view and the equivalent RC view. */
export function InverterDrawing({
  ctx,
  q,
  op,
  cl,
  tail,
  equivalent,
  automatic,
  inputAction,
  outputAction,
  level,
  vague,
  idealSwitches,
}: Props) {
  const { vdd, topo = 3 } = q,
    { x, y } = op;
  const ip = nonzero(op.ip),
    down = nonzero(op.in),
    net = nonzero(op.net);
  const dc = branches(q, x, y);
  const pOn = equivalent || idealSwitches ? x < vdd : !dc.up || dc.up.u > 0,
    nOn = equivalent || idealSwitches ? x > 0 : dc.n.u > 0;
  const upper = branchOn(pOn, topo === 1 ? blue : gold),
    lower = branchOn(nOn, mint);
  const xColor = tone(x, vdd),
    yColor = vague ? gold : tone(y, vdd);
  const loaded = !!(q.gl && !equivalent);
  const status = level ?? logic(y, vdd);
  const onUpper = ctx.focus === "up",
    onLower = ctx.focus === "down";
  const upBody = q.bpBias ? volts(vdd + q.bpBias) : "VDD",
    lowBody = q.vbn ? volts(-q.vbn) : "GND";
  return (
    <>
      <Supply
        id="VDD"
        x={249}
        y={35}
        label={"VDD · " + volts(vdd)}
        color={blue}
      />
      <Wire id="Vin" d="M83 184V150H157" color={xColor} />
      <VoltageSource x={83} y={216} id="Vin" color={xColor} />
      <Dot
        id="Vin"
        x={83}
        y={150}
        color={xColor}
        onClick={inputAction}
        title={inputAction ? "翻转输入" : "输入探针"}
      />
      <T id="Vin" x={83} y={132} color={xColor} bold onClick={inputAction}>
        Vin · {volts(x)}
      </T>
      {equivalent ? (
        <>
          <Wire d="M157 150V126H219M157 150V174H219" dash color={xColor} />
          <Dot x={157} y={150} color={xColor} />
          <Wire d="M249 35V46" color={upper} flow={ip} />
          <R
            id="up"
            x={249}
            y={78}
            color={upper}
            label={x === vdd ? "Rp" : fmt(equivalent.rp / (1 - x / vdd), "Ω")}
          />
          <Switch up closed={pOn} color={upper} amps={ip} />
          <Switch closed={nOn} color={lower} amps={down} />
          <R
            id="down"
            x={249}
            y={222}
            color={lower}
            label={!x ? "Rn" : fmt(equivalent.rn / (x / vdd), "Ω")}
          />
          <Wire d="M249 254V267" color={lower} flow={down} />
        </>
      ) : (
        <>
          <Wire id="up" d="M249 35V51" color={upper} flow={ip} />
          {topo === 0 ? (
            <R
              id="up"
              x={249}
              y={83}
              label={fmt(q.r ?? 1e4, "Ω")}
              color={upper}
            />
          ) : (
            <>
              {topo === 1 && (
                <>
                  <Wire d="M207 83H157V43H249" id="up" color={blue} />
                  <Dot x={249} y={43} color={blue} />
                </>
              )}
              {topo === 2 && (
                <>
                  <Wire id="up" d="M207 83H157V92" color={mint} />
                  <Gnd x={157} y={92} />
                </>
              )}
              {topo === 3 && (
                <>
                  <Wire id="Vin" d="M157 150V83H207" color={xColor} />
                  <Dot x={157} y={150} color={xColor} />
                </>
              )}
              <Mos
                id="up"
                x={249}
                y={83}
                p={topo !== 1}
                name={topo === 1 ? "ML" : "Mp"}
                body={topo === 1 ? "GND" : upBody}
                current={ip}
                on={pOn}
                color={upper}
                title={topologies[topo] + " · " + (dc.up ? reg(dc.up) : "")}
              />
            </>
          )}
          <Wire id="up" d="M249 115V150" color={upper} flow={ip} />
          <Wire id="down" d="M249 150V185" color={lower} flow={down} />
          <Wire d="M157 150V217H207" color={xColor} id="Vin" />
          <Mos
            id="down"
            x={249}
            y={217}
            name="Mn"
            body={lowBody}
            current={down}
            on={nOn}
            color={lower}
            title={"NMOS · " + reg(dc.n)}
          />
          <Wire d="M249 249V267" color={lower} flow={down} />
          <T
            id="up"
            x={236}
            y={topo === 1 ? 65 : 64}
            size={11}
            anchor="end"
            color={dim}
          >
            {topo === 0 ? "" : topo === 1 ? "D" : "S"}
          </T>
          <T id="up" x={236} y={103} size={11} anchor="end" color={dim}>
            {topo === 0 ? "" : topo === 1 ? "S" : "D"}
          </T>
          <T id="down" x={236} y={198} size={11} anchor="end" color={dim}>
            D
          </T>
          <T id="down" x={236} y={237} size={11} anchor="end" color={dim}>
            S
          </T>
        </>
      )}
      <Gnd x={249} y={267} />
      <T
        id="up"
        x={264}
        y={128}
        color={upper}
        anchor="start"
        bold={onUpper}
        size={13}
      >
        I↑ {fmt(ip, "A")}
      </T>
      <T
        id="down"
        x={264}
        y={172}
        color={lower}
        anchor="start"
        bold={onLower}
        size={13}
      >
        I↓ {fmt(down, "A")}
      </T>
      <Wire
        d={loaded ? "M249 150H358" : "M249 150H420"}
        id="Y"
        color={yColor}
        flow={nonzero(net + op.il)}
      />
      <Dot x={249} y={150} color={yColor} />
      {loaded && (
        <>
          <Wire d="M358 150H420" id="Y" color={yColor} flow={net} />
          <Dot x={358} y={150} color={yColor} />
          <Wire id="gl" d="M358 150V185" flow={op.il} color={dim} />
          <R id="gl" x={358} y={217} color={dim} />
          <Wire d="M358 249V267" />
          <Gnd x={358} y={267} />
          <T x={343} y={217} anchor="end" color={dim} size={12} id="gl">
            RL
          </T>
        </>
      )}
      <Wire id="C" d="M420 150V185" color={yColor} flow={net} />
      <Cap id="C" x={420} y={217} label={fmt(cl, "F")} color={yColor} />
      <Wire d="M420 249V267" color={yColor} flow={net} />
      <Gnd x={420} y={267} />
      <Dot
        x={420}
        y={150}
        id="Y"
        r={5}
        color={yColor}
        title={outputAction ? "扰动 Y" : "输出探针"}
        onClick={outputAction}
      />
      <T x={420} y={116} bold color={yColor} id="Y" onClick={outputAction}>
        Y · {volts(y)}
      </T>
      <T x={420} y={134} size={12} color={yColor} id="Y">
        {status}
        {automatic ? "" : " · 探针"}
      </T>
      {tail}
    </>
  );
}
function Switch({
  up,
  closed,
  color,
  amps,
}: {
  up?: boolean;
  closed: boolean;
  color: string;
  amps: number;
}) {
  const y = up ? 110 : 150,
    a = y + (up ? 6 : 11),
    b = y + (up ? 29 : 34);
  return (
    <Group id={up ? "up" : "down"}>
      <Wire
        d={`M249 ${y}V${a} M249 ${a}L${closed ? 249 : 233} ${b}M249 ${b}V${y + 40}`}
        color={color}
        flow={amps}
      />
      <Dot x={249} y={a} color={color} r={2.8} />
      <Dot x={249} y={b} color={color} r={2.8} />
    </Group>
  );
}

export function NoiseStage({
  ctx,
  noise,
  input,
  level,
  output,
  correct,
}: {
  ctx: Ctx;
  noise: number;
  input: number;
  level: string;
  output: DCRoot;
  correct: boolean | null;
}) {
  const ink =
    level === "越轨" ? red : level === "1" ? blue : level === "0" ? mint : gold;
  const out = output.unique ? tone(output.value, ctx.p.vdd) : gold;
  return (
    <>
      <Wire id="noise" d="M420 150H489 M525 150H560" color={ink} />
      <Group
        id="noise"
        onClick={() => ctx.set({ noise: -noise })}
        title="翻转噪声极性"
      >
        <circle
          cx={507}
          cy={150}
          r={18}
          fill="#0b1620"
          stroke={gold}
          strokeWidth={1.6}
        />
        <T x={507} y={149} color={gold}>
          {noise >= 0 ? "− +" : "+ −"}
        </T>
        <T x={507} y={114} color={gold}>
          {fmt(noise, "V")}
        </T>
      </Group>
      <Dot id="noise" x={547} y={150} color={ink} />
      <T id="noise" x={548} y={183} color={ink} size={13}>
        {volts(input)} · {level}
      </T>
      <Inv x={592} y={150} id="stage2" color={ink} />
      <Wire d="M624 150H674" color={out} id="stage2" />
      <Dot x={674} y={150} color={out} />
      <T id="stage2" x={644} y={121} color={out} size={13}>
        Y₂
      </T>
      <T id="stage2" x={586} y={63} color={out} bold>
        {"Y₂ · " + formatRoot(output)}
      </T>
      <T
        id="stage2"
        x={586}
        y={86}
        size={13}
        color={correct === false ? red : dim}
      >
        {correct === null ? "没有保证" : correct ? "仍可恢复" : "未恢复原电平"}
      </T>
    </>
  );
}
