import { T, Dot, Wire, Group, Cap, Mos, Gnd, Supply } from "../../studio/svg";
import {
  blue,
  mint,
  gold,
  dim,
  violet,
  fmt,
  type Ctx,
  type Params,
  type Action,
} from "../../studio/types";
import { cell } from "../../digital/memory/array";
import type { SRPoint, Sram } from "../../digital/memory/sram";
import { digital } from "../../digital/memory/numeric";

export const tone = (v: number, rail: number) =>
  digital(v, rail) === "1" ? gold : digital(v, rail) === "0" ? blue : violet;
export const volts = (x: number) => fmt(Math.abs(x) < 1e-10 ? 0 : x, "V", 3);
export const send = (
  label: string,
  target: string,
  values: Params,
  note?: string,
): Action => ({ label, send: { target, values, note } });
export const binary = (bit: number | null) =>
  bit === null ? "X" : String(bit);
export const adv = { advanced: true };
export function Hmos({
  x,
  y,
  id,
  p = false,
  on,
  above = true,
  i = 0,
}: {
  x: number;
  y: number;
  id: string;
  p?: boolean;
  on?: boolean;
  above?: boolean;
  i?: number;
}) {
  return (
    <g transform={"translate(" + x + "," + y + ") rotate(-90)"}>
      <Mos
        id={id}
        x={0}
        y={0}
        flip={above}
        p={p}
        on={on}
        current={Math.abs(i) > 1e-16 ? i : 0}
      />
    </g>
  );
}
export function Switch({
  x,
  y,
  closed,
  id,
  horizontal = false,
  color = mint,
}: {
  x: number;
  y: number;
  closed: boolean;
  id: string;
  horizontal?: boolean;
  color?: string;
}) {
  const ink = closed ? color : dim;
  return (
    <Group id={id}>
      <g
        transform={
          "translate(" +
          x +
          "," +
          y +
          ") rotate(" +
          (horizontal ? -90 : 0) +
          ")"
        }
      >
        <Dot x={0} y={-11} r={2.6} color={ink} />
        <Dot x={0} y={11} r={2.6} color={ink} />
        <Wire d={"M0 -11L" + (closed ? 0 : 10) + " 11"} color={ink} />
        <rect x="-10" y="-12" width="23" height="24" fill="transparent" />
      </g>
    </Group>
  );
}
export function Meter({
  x,
  y,
  w,
  label,
  value,
  full,
  color,
  id,
}: {
  x: number;
  y: number;
  w: number;
  label: string;
  value: number;
  full: number;
  color: string;
  id: string;
}) {
  return (
    <Group id={id}>
      <T x={x} y={y} anchor="start" size={13} color={color}>
        {label}
      </T>
      <T x={x + w} y={y} anchor="end" size={13} color={color}>
        {fmt(value, "C", 3)}
      </T>
      <rect x={x} y={y + 13} width={w} height={5} rx={2} fill="#263443" />
      <rect
        x={x}
        y={y + 13}
        width={w * Math.min(1, Math.max(0, value / full))}
        height={5}
        rx={2}
        fill={color}
      />
    </Group>
  );
}
export function MiniArray({ ctx }: { ctx: Ctx }) {
  const { p, set, focus } = ctx,
    rows = [0, 1, 2, 3];
  const color =
    focus === "BLB"
      ? violet
      : focus === "SAE"
        ? gold
        : focus === "PRE"
          ? mint
          : blue;
  return (
    <g transform="translate(538 54)">
      <T x={82} y={-23} size={14} color={dim}>
        WL{p.row} · BL{p.col}
      </T>
      {rows.map((r) => (
        <g key={r}>
          <Wire
            id={"WL"}
            d={"M5 " + (20 + r * 39) + "H161"}
            color={r === p.row ? mint : "#344455"}
          />
          <Wire
            id={"BL"}
            d={"M" + (25 + r * 39) + " 0V157"}
            color={r === p.col ? color : "#344455"}
          />
        </g>
      ))}
      {rows.flatMap((r) =>
        rows.map((c) => {
          const x = 25 + c * 39,
            y = 20 + r * 39,
            selected = r === p.row && c === p.col,
            bit = selected ? p.bit : cell(p, r, c);
          return (
            <Group
              key={r + "-" + c}
              onClick={() => set({ row: r, col: c })}
              title={"选择第 " + r + " 行第 " + c + " 列"}
            >
              <rect
                x={x - 13}
                y={y - 13}
                width="26"
                height="26"
                rx={4}
                fill={selected ? "#214365" : "#101d2b"}
                stroke={
                  selected
                    ? mint
                    : r === p.row
                      ? mint
                      : c === p.col
                        ? color
                        : "#334557"
                }
                strokeWidth={selected ? 2 : 1}
              />
              <T
                x={x}
                y={y}
                size={14}
                color={bit ? gold : blue}
                bold={selected}
              >
                {bit}
              </T>
            </Group>
          );
        }),
      )}
      <T x={84} y={179} size={13} color={dim}>
        点单元切换地址
      </T>
    </g>
  );
}
export function SRAMCell({
  p,
  row,
  off = false,
  powered = false,
}: {
  p: Sram;
  row: SRPoint;
  off?: boolean;
  powered?: boolean;
}) {
  const { q, qb, bl, blb, wl, forced, pre } = row;
  const supply = off && !powered ? 0 : p.vdd;
  const qText = off ? "Q · X" : "Q  " + volts(q),
    qbText = off ? "QB · X" : "QB  " + volts(qb);
  const c1 = off ? dim : tone(q, p.vdd),
    c2 = off ? dim : tone(qb, p.vdd);
  return (
    <>
      <Supply
        x={360}
        y={31}
        label={off && !powered ? "断电" : "VDD · " + volts(supply)}
        color={off ? dim : gold}
        id="VDD"
      />
      <Wire d="M177 57V31H544V57" id="VDD" color={off ? dim : gold} />
      <Mos
        flip
        p
        x={177}
        y={89}
        id="P1"
        name="P1"
        on={!off && supply - qb > p.vtp}
        current={off || Math.abs(row.p1) < 1e-16 ? 0 : row.p1}
      />
      <T x={213} y={190} size={13} color={qb > p.vt ? blue : dim}>
        N1
      </T>
      <Mos
        flip
        x={177}
        y={211}
        id="N1"
        on={!off && qb > p.vt}
        current={off || Math.abs(row.n1) < 1e-16 ? 0 : row.n1}
      />
      <Mos
        p
        x={544}
        y={89}
        id="P2"
        name="P2"
        on={!off && supply - q > p.vtp}
        current={off || Math.abs(row.p2) < 1e-16 ? 0 : row.p2}
      />
      <T x={509} y={190} size={13} color={q > p.vt ? blue : dim}>
        N2
      </T>
      <Mos
        x={544}
        y={211}
        id="N2"
        on={!off && q > p.vt}
        current={off || Math.abs(row.n2) < 1e-16 ? 0 : row.n2}
      />
      <Wire d="M177 243V263H544V243" />
      <Gnd x={360} y={263} />
      <Wire
        d="M177 121V179M177 133H236Q241 122 246 133H479M479 89V211M479 89H502M479 211H502"
        id="Q"
        color={c1}
      />
      <Wire
        d="M544 121V179M544 166H485Q480 177 475 166H241M241 89V211M241 89H219M241 211H219"
        id="QB"
        color={c2}
      />
      <Dot x={177} y={133} color={c1} />
      <Dot x={479} y={133} color={c1} />
      <Dot x={241} y={166} color={c2} />
      <Dot x={544} y={166} color={c2} />
      <T x={360} y={114} color={c1} bold id="Q">
        {qText}
      </T>
      <T x={360} y={185} color={c2} bold id="QB">
        {qbText}
      </T>
      <T x={360} y={66} color={mint}>
        {off
          ? powered
            ? "已供电 · 状态未知"
            : "电源移除 · 状态失效"
          : row.phase}
      </T>
      <T x={360} y={225} color={dim} size={13}>
        {off ? "重新写入后再读" : "ΔBL  " + volts(row.diff)}
      </T>
      {[false, true].map((right) => {
        const x = right ? 672 : 48,
          a = right ? 620 : 100,
          b = right ? blb : bl,
          node = right ? qb : q,
          cap = right ? 578 : 142,
          iq = right ? row.a2 : row.a1,
          color = right ? violet : blue,
          id = right ? "BLB" : "BL";
        return (
          <g key={id}>
            <Supply x={x} y={35} label={off ? "—" : "VDD"} />
            <Mos
              p
              x={x}
              y={67}
              flip={!right}
              on={pre && !off}
              gate="PRE̅"
              id="PRE"
            />
            <Wire d={"M" + x + " 99V185"} color={color} id={id} />
            <Wire
              d={"M" + x + " 150H" + (right ? a + 32 : a - 32)}
              color={color}
              id={id}
              flow={off ? 0 : iq}
            />
            <Hmos
              x={a}
              y={150}
              id={right ? "A2" : "A1"}
              on={!off && wl && p.vdd - Math.min(b, node) > p.vt}
              i={off ? 0 : right ? -iq : iq}
            />
            <T x={a} y={97} size={13} id="WL" color={!off && wl ? mint : dim}>
              WL
            </T>
            <T x={a} y={176} size={12} color={dim}>
              {right ? "A2" : "A1"}
            </T>
            <Wire
              d={
                "M" +
                (right ? a - 32 : a + 32) +
                " 150H" +
                (right ? 544 : 177) +
                "M" +
                cap +
                " 150V185"
              }
              color={right ? c2 : c1}
              id={right ? "QB" : "Q"}
            />
            <Dot x={cap} y={150} color={right ? c2 : c1} />
            <Dot x={right ? 544 : 177} y={150} color={right ? c2 : c1} />
            <Dot x={x} y={150} color={color} />
            <Cap
              x={cap}
              y={217}
              id={right ? "QB" : "Q"}
              color={right ? c2 : c1}
            />
            <Gnd x={cap} y={249} />
            <Cap x={x} y={217} id={id} color={color} />
            <Gnd x={x} y={249} />
            <T x={right ? 660 : 54} y={281} color={color} size={12} id={id}>
              {id} {off ? "—" : volts(b)}
            </T>
            {!off && forced && !pre && (
              <T
                x={x + (right ? 8 : -8)}
                y={116}
                color={gold}
                size={12}
                anchor={right ? "start" : "end"}
              >
                写
              </T>
            )}
          </g>
        );
      })}
    </>
  );
}
