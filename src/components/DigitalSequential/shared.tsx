import type { ReactNode } from "react";
import {
  type Action,
  type Params,
  type Control,
  type Marker,
  type Graph,
  type Trace,
  blue,
  gold,
  mint,
  dim,
  red,
  violet,
  fmt,
  slider,
} from "../../studio/types";
import { T, Wire, Dot, Group, Mos, Cap, Gnd, Inv } from "../../studio/svg";
import { ps, fF, events, timeline, level } from "../../digital/sequential/time";

export const tt = (t: number | null) =>
  t === null ? "未到达" : Number.isFinite(t) ? fmt(t, "s") : "无交越";
export const vv = (v: number) => fmt(v, "V", 3);
export const tone = (on: boolean | number) =>
  on === 2 ? red : on ? mint : dim;
export const vColor = (v: number, vdd: number) =>
  v >= (2 * vdd) / 3 ? mint : v <= vdd / 3 ? blue : gold;
export const vLabel = (v: number, vdd: number) => vv(v) + " · " + level(v, vdd);
export const send = (
  label: string,
  target: string,
  values: Params,
  note?: string,
): Action => ({ label, send: { target, values, note } });
export const sec = (
  key: string,
  label: string,
  min: number,
  max: number,
  more: Partial<Control> = {},
  step = ps,
) => slider(key, label, min, max, "s", step, more);
export const capacitance = (
  key: string,
  label: string,
  focus: string,
  extra: Partial<Control> = {},
) => slider(key, label, 1 * fF, 100 * fF, "F", fF, { focus, ...extra });
export const ohms = (
  key: string,
  label: string,
  focus: string,
  extra: Partial<Control> = {},
) => slider(key, label, 500, 20e3, "Ω", 100, { focus, ...extra });
export const volt = (
  key: string,
  label: string,
  min: number,
  max: number,
  extra: Partial<Control> = {},
) => slider(key, label, min, max, "V", 0.01, extra);
export const vddKnob = (extra: Partial<Control> = {}) =>
  volt("vdd", "电源 VDD", 0.8, 2.5, { advanced: true, ...extra });
export const rkKnob = (extra: Partial<Control> = {}) =>
  slider("rk", "保持器 Rₖ", 1e3, 150e3, "Ω", 1e3, {
    focus: "PK",
    log: true,
    ...extra,
  });
export const mark = (
  x: number,
  label: string,
  color = gold,
  key?: string,
  focus?: string,
): Marker => ({ x, label, color, key, focus });
export const band = (from: number, to: number, color = gold) => ({
  from,
  to,
  color,
});
export const line = (
  label: string,
  y: number[],
  color: string,
  focus = label,
  step = false,
): Trace => ({ label, y, color, focus, step });
export const logic = (
  title: string,
  times: number[],
  rows: [
    label: string,
    fn: (t: number) => number | boolean,
    color?: string,
    id?: string,
  ][],
  extra: Partial<Graph> = {},
): Graph => {
  const list = events(...times),
    offsets = [blue, gold, mint, violet, red, "#9fd689"];
  const x = timeline(list[0], list.at(-1)!, 310, ...list);
  const lines = rows.map(([label, fn, color, id], j) => {
    const offset = 2 * (rows.length - j - 1);
    return {
      ...line(
        label,
        x.map((t) => {
          const v = +fn(t);
          return v > 1 ? NaN : v + offset;
        }),
        color ?? offsets[j % offsets.length],
        id,
        true,
      ),
      offset,
    };
  });
  return {
    title,
    x,
    lines,
    play: true,
    unit: "",
    xUnit: "s",
    events: list,
    yMin: -0.3,
    yMax: rows.length * 2 - 0.7,
    ...extra,
  };
};
export const volts = (
  title: string,
  x: number[],
  lines: Trace[],
  extra: Partial<Graph> = {},
): Graph => ({ title, x, lines, unit: "V", xUnit: "s", play: true, ...extra });

type XY = { x: number; y: number };
export function Head({
  x,
  y,
  children,
  color = dim,
  id,
  size = 14,
  anchor = "middle",
}: XY & {
  children: ReactNode;
  color?: string;
  id?: string;
  size?: number;
  anchor?: "middle" | "start" | "end";
}) {
  return (
    <T x={x} y={y} bold color={color} id={id} size={size} anchor={anchor}>
      {children}
    </T>
  );
}
export function Node({
  x,
  y,
  id,
  label,
  color = blue,
  dx = 0,
  dy = -16,
  anchor = "middle",
  onClick,
  title,
}: XY & {
  id: string;
  label?: string;
  color?: string;
  dx?: number;
  dy?: number;
  anchor?: "middle" | "start" | "end";
  onClick?: () => void;
  title?: string;
}) {
  return (
    <Group id={id} onClick={onClick} title={title}>
      <Dot x={x} y={y} color={color} />
      <T x={x + dx} y={y + dy} size={14} color={color} anchor={anchor} bold>
        {label ?? id}
      </T>
    </Group>
  );
}
export function GroundCap({
  x,
  y,
  id,
  label,
  color,
}: XY & { id: string; label: string; color?: string }) {
  return (
    <Group id={id}>
      <Cap x={x} y={y + 32} color={color} label={label} />
      <Gnd x={x} y={y + 64} />
    </Group>
  );
}
/** Horizontal switch. Positive conventional current flows left to right. */
export function Switch({
  x,
  y,
  id,
  p = false,
  on,
  current = 0,
  gate,
  label,
  body,
  color,
  flip = false,
}: XY & {
  id: string;
  p?: boolean;
  on: boolean;
  current?: number;
  gate: string;
  label?: string;
  body?: string;
  color?: string;
  flip?: boolean;
}) {
  const sign = flip ? -1 : 1;
  return (
    <Group
      id={id}
      title={
        (label ?? id) + " · G=" + gate + " · B=" + (body ?? (p ? "VDD" : "GND"))
      }
    >
      <g transform={"translate(" + x + " " + y + ") rotate(" + 90 * sign + ")"}>
        <Mos
          x={0}
          y={0}
          p={p}
          on={on}
          current={-sign * current}
          color={color}
        />
      </g>
      <T x={x} y={y - 53 * sign} color={on ? (p ? gold : blue) : dim} size={13}>
        {gate}
      </T>
      {label && (
        <T x={x} y={y + 17 * sign} size={13} color={on ? mint : dim}>
          {label}
        </T>
      )}
    </Group>
  );
}
export function TG({
  x,
  y,
  id,
  gate,
  bar,
  on,
  nOn = on,
  pOn = on,
  n = 0,
  p = 0,
  compact = false,
}: XY & {
  id: string;
  gate: string;
  bar: string;
  on: boolean;
  nOn?: boolean;
  pOn?: boolean;
  n?: number;
  p?: number;
  compact?: boolean;
}) {
  const k = compact ? 0.78 : 1;
  return (
    <g transform={"translate(" + x + " " + y + ")"}>
      <Group id={id}>
        <Wire
          d="M-42 0H-32V-10 M-32 0V10 M32 -10V10 M32 0H42"
          color={on ? mint : dim}
        />
      </Group>
      <g transform={"scale(1 " + k + ")"}>
        <Switch x={0} y={-10 / k} id={id} gate={gate} on={nOn} current={n} />
        <Switch
          x={0}
          y={10 / k}
          id={id}
          gate={bar}
          on={pOn}
          current={p}
          p
          flip
        />
      </g>
    </g>
  );
}
export function ClockInverter({
  x,
  y,
  high,
  name = "CLK",
  bar = "CLKB",
}: XY & { high: boolean; name?: string; bar?: string }) {
  return (
    <Group id="CLK">
      <Inv x={x} y={y} color={dim} />
      <T x={x - 39} y={y} color={tone(high)} anchor="end">
        {name}
      </T>
      <T x={x + 39} y={y} color={tone(!high)} anchor="start">
        {bar}
      </T>
    </Group>
  );
}
export function EdgeFF({
  x,
  y,
  id,
  label,
  sub,
  clock,
  color = blue,
}: XY & {
  id: string;
  label: string;
  sub?: string;
  clock: string;
  color?: string;
}) {
  return (
    <Group id={id}>
      <rect
        x={x - 52}
        y={y - 40}
        width={104}
        height={80}
        rx={5}
        fill="#0c1724"
        stroke={color}
        strokeWidth={1.6}
      />
      <T x={x} y={y - 19} color={color} bold>
        {label}
      </T>
      <T x={x - 42} y={y} size={12}>
        D
      </T>
      <T x={x + 42} y={y} size={12}>
        Q
      </T>
      {sub && (
        <T x={x} y={y + 7} size={12} color={dim}>
          {sub}
        </T>
      )}
      <Wire d={"M" + (x - 7) + " " + (y + 40) + "l7 -9l7 9"} color={color} />
      <Wire d={"M" + x + " " + (y + 40) + "v32"} color={gold} />
      <T x={x + 10} y={y + 58} color={gold} size={13} anchor="start">
        {clock}
      </T>
    </Group>
  );
}
export function MiniTable({
  labels,
  rows,
}: {
  labels: string[];
  rows: ReactNode[][];
}) {
  return (
    <table className="st-table">
      <thead>
        <tr>
          {labels.map((l, j) => (
            <th key={j}>{l}</th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((r, i) => (
          <tr key={i}>
            {r.map((v, j) => (
              <td key={j}>{v}</td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
