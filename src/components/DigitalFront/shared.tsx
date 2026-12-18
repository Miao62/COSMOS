import type { PointerEvent, ReactNode } from "react";
import { Dot, Gnd, Group, T, Wire } from "../../studio/svg";
import {
  blue,
  mint,
  gold,
  dim,
  type Action,
  type Params,
  type Metric,
} from "../../studio/types";
import type { Branch } from "../../digital/mos";
import { clamp } from "../../device/physics";

export const volts = (value: number, digits = 3) =>
  Number.isFinite(value) ? +value.toFixed(digits) + " V" : "—";
export const scalar = (v: number, digits = 3) =>
  Number.isFinite(v) ? String(+v.toFixed(digits)) : "—";
export const reg = (m: Branch) =>
  m.region === "cutoff" ? "截止" : m.region === "triode" ? "线性" : "饱和";
export const tone = (v: number, vdd: number) =>
  v >= 0.7 * vdd ? blue : v <= 0.3 * vdd ? mint : gold;
export const logic = (
  v: number,
  vdd: number,
  lo = 0.3 * vdd,
  hi = 0.7 * vdd,
) => (v <= lo ? "0" : v >= hi ? "1" : "X");
export const nonzero = (i: number) => (Math.abs(i) > 1e-15 ? i : 0);
export const send = (
  label: string,
  target: string,
  values: Params,
  note: string,
  disabled = false,
): Action => ({ label, send: { target, values, note }, disabled });
export const eventTime = (
  label: string,
  value: number,
  focus?: string,
): Metric => [
  label,
  Number.isFinite(value) ? value : "未完成",
  "s",
  focus,
  Number.isFinite(value) ? undefined : "warn",
];
export const dash = (
  label: string,
  y: number[],
  color: string,
  focus?: string,
) => ({ label, y, color, focus, dash: true });
export const branchOn = (v: boolean, color: string) => (v ? color : "#5d7388");
export function Aux({ children }: { children: ReactNode }) {
  return <div className="st-inline">{children}</div>;
}
export function DataTable({
  rows,
  labels,
}: {
  rows: (string | number | ReactNode)[][];
  labels: string[];
}) {
  return (
    <table className="st-table">
      <thead>
        <tr>
          {labels.map((k) => (
            <th key={k}>{k}</th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((row, i) => (
          <tr key={i}>
            {row.map((v, j) => (
              <td key={j}>{v}</td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
export function VoltageSource({
  x,
  y,
  id,
  label,
  color = blue,
  right = false,
  ground = true,
}: {
  x: number;
  y: number;
  id: string;
  label?: string;
  color?: string;
  right?: boolean;
  ground?: boolean;
}) {
  return (
    <Group id={id}>
      <Wire d={`M${x} ${y - 32}v15M${x} ${y + 17}v15`} color={color} />
      <circle
        cx={x}
        cy={y}
        r={17}
        fill="#0d1926"
        stroke={color}
        strokeWidth="1.6"
      />
      <path
        d={`M${x - 4} ${y - 7}h8m-4 -4v8M${x - 4} ${y + 7}h8`}
        stroke={color}
        strokeWidth="1.5"
      />
      {label && (
        <T
          x={x + (right ? 25 : -25)}
          y={y}
          anchor={right ? "start" : "end"}
          color={color}
        >
          {label}
        </T>
      )}
      {ground && <Gnd x={x} y={y + 32} />}
    </Group>
  );
}
type GaugeProps = {
  x: number;
  y: number;
  height: number;
  value: number;
  vdd: number;
  label: string;
  id: string;
  set: (v: number) => void;
  marks?: number[];
};
export function VoltageHandle({
  x,
  y,
  height: h,
  value,
  vdd,
  label,
  id,
  set,
  marks = [],
}: GaugeProps) {
  function pick(e: PointerEvent<SVGGElement>) {
    const m = e.currentTarget.getScreenCTM();
    if (!m) return;
    const { y: py } = new DOMPoint(e.clientX, e.clientY).matrixTransform(
      m.inverse(),
    );
    set(clamp(+(vdd * (1 - (py - y) / h)).toFixed(3), 0, vdd));
  }
  const screen = (v: number) => y + h * (1 - v / vdd);
  const knob = screen(value),
    ink = tone(value, vdd);
  return (
    <g
      role="slider"
      tabIndex={0}
      data-drag={id}
      aria-valuemin={0}
      aria-valuemax={vdd}
      aria-valuenow={value}
      aria-label={label + " 电压"}
      style={{ cursor: "ns-resize", touchAction: "none" }}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        pick(e);
      }}
      onPointerMove={(e) => {
        if (e.currentTarget.hasPointerCapture(e.pointerId)) pick(e);
      }}
      onKeyDown={(e) => {
        if (["ArrowDown", "ArrowUp", "End", "Home"].includes(e.key)) {
          e.preventDefault();
          set(
            e.key === "End"
              ? vdd
              : e.key === "Home"
                ? 0
                : clamp(value + (e.key === "ArrowUp" ? 1 : -1) * 0.01, 0, vdd),
          );
        }
      }}
    >
      <title>{"拖动 " + label + " 改变节点电压"}</title>
      <rect
        x={x - 18}
        y={y - 12}
        width={78}
        height={h + 24}
        fill="transparent"
      />
      <Wire d={`M${x} ${y}v${h}`} color="#34495e" />
      <Wire d={`M${x} ${knob}V${y + h}`} color={ink} />
      {marks.map((v, i) =>
        Number.isFinite(v) && v >= 0 && v <= vdd ? (
          <path
            key={i}
            d={`M${x - 8} ${screen(v)}h16`}
            stroke={gold}
            strokeWidth={1.5}
          />
        ) : null,
      )}
      <T x={x} y={y - 22} color={dim} size={12}>
        {volts(vdd)}
      </T>
      <T x={x} y={y + h + 22} color={dim} size={12}>
        0 V
      </T>
      <Dot x={x} y={knob} r={6.5} color={ink} />
      <T x={x + 11} y={knob} anchor="start" color={ink} size={14} bold>
        {label}
      </T>
    </g>
  );
}
