import type {
  Action,
  Control,
  Lesson,
  Params,
  Graph,
} from "../../studio/types";
import {
  slider,
  toggle,
  fmt,
  dim,
  gold,
  mint,
  blue,
  red,
} from "../../studio/types";
import { Group, T } from "../../studio/svg";
import { sharedLesson } from "../../analog/design";
import {
  fullParams,
  referenceDefaults,
  tMin,
  tMax,
  zeroC,
} from "../../analog/reference/defaults";
import { referencePorts } from "../../analog/reference/ports";
export const extra = { advanced: true };
export const voltage = (x: number) => fmt(x, "V");
export const current = (x: number) => fmt(x, "A");
export const atK = (t: number) => Number((t - zeroC).toFixed(2)) + " °C";
export const rail = slider("vdd", "电源 VDD", 0.55, 5, "V", 0.005);
export const temp = slider("temp", "绝对温度 T", tMin, tMax, "K", 0.05);
export const mirror = slider("mirror", "输出镜像比", 0.1, 10, "×", 0.1);
export const K = slider("refK", "尺寸比 K", 1, 16, "×", 0.05);
export const mobilityControl = slider("mu", "迁移率比例", 0.25, 2, "×", 0.01);
export const B = slider("bRef", "B₁ · 标称", 0.1e-3, 2e-3, "A/V²", 1e-6);
export const R = slider("refRs", "源极电阻 Rₛ", 2e3, 1e5, "Ω", 10, {
  log: true,
});
export const tc = slider("refTc", "电阻温系数 / K", -0.005, 0.005, "", 0.00001);
export const starts = toggle("refStart", "启动注入");
export const optional = (...rows: Control[]) =>
  rows.map((c) => ({ ...c, ...extra }));
export function lab(x: Omit<Lesson, "initial"> & { initial?: Params }): Lesson {
  return sharedLesson({
    ...x,
    initial: { ...referenceDefaults, ...x.initial },
    solve: (v) => x.solve(fullParams(v)),
  });
}
export function link(
  label: string,
  target: string,
  values: Params = {},
  note?: string,
  disabled = false,
): Action {
  return { label, send: { target, values, note }, disabled };
}
export function mirrorLink(p: Params, bias = p.bias): Action {
  const q = referencePorts({ ...p, bias });
  return link(
    "05 · 复制电流",
    "current-mirror-lab",
    { ref: q.ref, ratio: p.mirror },
    q.valid
      ? current(q.ref) +
          " 经 " +
          fmt(p.mirror) +
          " 倍镜像得到 " +
          current(q.ref * p.mirror) +
          "。仅复制电流与比例。"
      : q.reason,
    !q.valid,
  );
}
export function otaLinks(p: Params, bias = p.bias): Action[] {
  const q = referencePorts({ ...p, bias });
  const values = {
    bias,
    mode: 0,
    mirror: p.mirror,
    ...(bias === 4 ? { viR: p.viR } : {}),
  };
  const note = q.valid
    ? "器件模式下，镜像后的尾电流为 " + current(q.ref * p.mirror) + "。"
    : q.reason;
  return [
    mirrorLink(p, bias),
    link("09 · 偏置 OTA", "op-ota", values, note, !q.valid),
    link("10 · 看环路", "st-loop", values, note, !q.valid),
  ];
}
export const degreeAxis = (
  t: number[],
  p: Params,
): Pick<Graph, "x" | "xUnit" | "cursor" | "pick"> => ({
  x: t.map((x) => Number((x - zeroC).toFixed(8))),
  xUnit: "°C",
  cursor: p.temp - zeroC,
  pick: (c) => ({ temp: c + zeroC }),
});
export const range = (
  lo: number,
  hi: number,
  count = 201,
  ...more: number[]
) => {
  const u = [
    ...Array.from(
      { length: count },
      (_, i) => lo + ((hi - lo) * i) / (count - 1),
    ),
    ...more.filter((x) => x >= lo && x <= hi && Number.isFinite(x)),
  ];
  return Array.from(new Set(u))
    .sort((a, b) => a - b)
    .filter(
      (v, j, xs) => !j || v - xs[j - 1] > Math.max(1e-18, Math.abs(v) * 1e-12),
    );
};
export function Port({
  x,
  y,
  label,
  value,
  amp = false,
  sink = false,
  id,
  invalid = false,
  click,
}: {
  x: number;
  y: number;
  label: string;
  value: number;
  amp?: boolean;
  sink?: boolean;
  id?: string;
  invalid?: boolean;
  click?: () => void;
}) {
  const color = invalid ? red : amp ? mint : gold;
  return (
    <Group id={id} onClick={click} title={label}>
      <path
        d={
          amp
            ? "M" + x + " " + (y - 5) + (sink ? "l-8 5 8 5z" : "l8 5 -8 5z")
            : "M" + (x - 5) + " " + y + "l5 -5 5 5 -5 5z"
        }
        stroke={color}
        fill={amp ? color : "#111a27"}
        strokeWidth={1.7}
      />
      <T x={x + 15} y={y - 10} anchor="start" size={13} color={color}>
        {label}
      </T>
      <T x={x + 15} y={y + 10} anchor="start" size={15} color={color} bold>
        {invalid ? "未建立" : fmt(value, amp ? "A" : "V")}
      </T>
    </Group>
  );
}
export function Meter({
  x,
  y,
  label,
  value,
  id,
  color = blue,
  center = false,
  onClick,
}: {
  x: number;
  y: number;
  label: string;
  value: string;
  id?: string;
  color?: string;
  center?: boolean;
  onClick?: () => void;
}) {
  return (
    <Group id={id} title={label + " " + value} onClick={onClick}>
      {onClick && (
        <rect
          x={x - (center ? 50 : 0)}
          y={y - 10}
          width={100}
          height={43}
          fill="transparent"
        />
      )}
      <T x={x} y={y} size={13} anchor={center ? "middle" : "start"} color={dim}>
        {label}
      </T>
      <T
        x={x}
        y={y + 21}
        size={16}
        anchor={center ? "middle" : "start"}
        color={color}
        bold
      >
        {value}
      </T>
    </Group>
  );
}
