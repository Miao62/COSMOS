import { useContext, type PointerEvent, type ReactNode } from "react";
import { T, Wire, Dot, Group, Gnd, Cap, SelectContext } from "../../studio/svg";
import {
  type Action,
  type Ctx,
  type Params,
  type Metric,
  type Control,
  slider,
  toggle,
  choice,
  blue,
  dim,
  mint,
  gold,
  red,
  fmt,
} from "../../studio/types";
import { topologyNames, modeNames, biasNames } from "../../analog/design";
import type { OperatingPoint } from "../../analog/operating";

export const adv = { advanced: true };
// Put the working point on the sampled curve. A cursor snaps to real samples,
// so an off-grid bias would otherwise show a different gain or headroom.
export function withSamples(base: number[], ...points: number[]) {
  const x = [...base];
  for (const a of points) {
    if (!(a >= base[0] && a <= base[base.length - 1])) continue;
    const j = x.findIndex(
      (b) => Math.abs(a - b) <= 1e-12 * Math.max(Math.abs(a), Math.abs(b)),
    );
    if (j < 0) x.push(a);
    else x[j] = a;
  }
  return x.sort((a, b) => a - b);
}
export const v = (a: number) => fmt(Math.abs(a) < 1e-12 ? 0 : a, "V", 3);
export const i = (a: number) => fmt(Math.abs(a) < 1e-15 ? 0 : a, "A", 3);
export const f = (a: number) => fmt(a, "Hz", 3);
export const r = (a: number) => fmt(a, "Ω", 3);
export const s = (a: number) => fmt(a, "s", 3);
export const num = (a: number) => fmt(a, "", 4);
export const pct = (a: number) => fmt(100 * a, "%", 3);
export const str = (a: number) => (Number.isFinite(a) ? fmt(a, "", 3) : "—");
export const send = (
  label: string,
  target: string,
  values: Params = {},
  note?: string,
): Action => ({ label, send: { target, values, note } });
export const none = (ok: boolean, n: number) => (ok ? n : null);
export const log = { log: true };
export const loading = (advanced = false) =>
  slider("cl", "外部负载 Cᴸ", 0.01e-12, 200e-12, "F", undefined, {
    advanced,
    log: true,
    focus: "CL",
  });
export const feedback = (advanced = false) =>
  slider("beta", "反馈系数 β", 0.001, 1, "", undefined, {
    advanced,
    log: true,
    focus: "beta",
  });
export const freq = (advanced = false) =>
  slider("sineHz", "频率 f", 1, 1e10, "Hz", undefined, {
    advanced,
    log: true,
    focus: "freq",
  });
export const topo = (advanced = false) =>
  choice("topo", "结构", topologyNames, { advanced, focus: "topo" });
export const mode = (advanced = false) =>
  choice("mode", "参数来源", modeNames, { advanced });
export const power = (advanced = false) =>
  slider("vdd", "电源 VDD", 0.8, 6, "V", 0.01, { advanced, focus: "VDD" });
export const inputCM = (advanced = false) =>
  slider("vcm", "输入共模", 0, 6, "V", 0.01, { advanced, focus: "inCM" });
export const outputCM = (p: Params, advanced = false): Control =>
  p.useCM && p.topo > 0 && p.topo < 4
    ? slider("cmScale", "带隙缓冲倍数", 0.2, 4, "", 0.01, {
        advanced,
        focus: "CM",
      })
    : slider("outCm", "输出静态点", 0, 6, "V", 0.01, { advanced, focus: "CM" });
export const branch = (p: Params, advanced = false): Control =>
  p.bias && p.mode === 0
    ? slider("mirror", "基准镜像比", 0.1, 200, "", undefined, {
        advanced,
        focus: "tail",
        log: true,
      })
    : slider("iss", "尾电流 Iₛₛ", 0.1e-6, 0.1, "A", undefined, {
        advanced,
        focus: "tail",
        log: true,
      });
export const biasControl = (p: Params, advanced = false): Control =>
  choice("bias", "偏置来源", biasNames, {
    advanced,
    disabled: !!p.mode,
    focus: "tail",
    hint: p.mode
      ? "等效参数下由单独的电流上限决定压摆。"
      : "更换偏置源会改变尾电流和工作点。",
  });
export const second = (p: Params, advanced = false) =>
  slider(
    "i2",
    p.linkSecond && p.mode === 0 ? "第二级基准电流" : "第二级电流",
    0.1e-6,
    0.1,
    "A",
    undefined,
    { advanced, log: true, focus: "M6" },
  );
export const foldCurrent = (advanced = false) =>
  slider("ifold", "每侧上支电流", 0.1e-6, 0.06, "A", undefined, {
    advanced,
    log: true,
    focus: "M9",
  });
export const cc = (advanced = false) =>
  slider("cc", "补偿 C꜀", 0, 50e-12, "F", 0.01e-12, { advanced, focus: "Cc" });
export const rz = (advanced = false) =>
  slider("rz", "串联 Rz", 0, 1e6, "Ω", undefined, { advanced, focus: "Rz" });
export const edge = (advanced = false) =>
  slider("stepV", "输入阶跃", 1e-6, 3, "V", undefined, {
    advanced,
    log: true,
    focus: "in",
  });
export const status = (flag: boolean) =>
  flag ? ("ok" as const) : ("bad" as const);

export const Pin = ({
  x,
  y,
  id,
  text,
  color = blue,
  onClick,
  title,
  left = false,
}: {
  x: number;
  y: number;
  id: string;
  text: string;
  color?: string;
  onClick?: () => void;
  title?: string;
  left?: boolean;
}) => (
  <Group id={id} onClick={onClick} title={title}>
    <circle
      cx={x}
      cy={y}
      r={3.4}
      fill="#0b1623"
      stroke={color}
      strokeWidth={1.7}
    />
    <T
      x={x + (left ? -8 : 8)}
      y={y}
      size={13}
      anchor={left ? "end" : "start"}
      color={color}
    >
      {text}
    </T>
  </Group>
);

export function Triangle({
  x,
  y,
  w = 115,
  h = 100,
  id,
  label,
  color = blue,
  invert = false,
  reverse = false,
  children,
}: {
  x: number;
  y: number;
  w?: number;
  h?: number;
  id: string;
  label: string;
  color?: string;
  invert?: boolean;
  reverse?: boolean;
  children?: ReactNode;
}) {
  const q = reverse ? -1 : 1;
  return (
    <Group id={id}>
      <path
        d={
          "M" +
          x +
          " " +
          (y - h / 2) +
          " L" +
          (x + q * w) +
          " " +
          y +
          " L" +
          x +
          " " +
          (y + h / 2) +
          "Z"
        }
        fill="#11263b"
        stroke={color}
        strokeWidth={1.9}
      />
      <T x={x + q * 13} y={y - h / 4} size={15} color={color}>
        {invert ? "−" : "+"}
      </T>
      <T x={x + q * 13} y={y + h / 4} size={15} color={color}>
        {invert ? "+" : "−"}
      </T>
      <T x={x + q * w * 0.39} y={y} size={14} bold color={color}>
        {label}
      </T>
      {children}
    </Group>
  );
}
export function GroundCap({
  x,
  y,
  id = "CL",
  name = "Cᴸ",
  color = blue,
}: {
  x: number;
  y: number;
  name?: string;
  id?: string;
  color?: string;
}) {
  return (
    <>
      <Dot x={x} y={y} id={id} color={color} />
      <Cap x={x} y={y + 32} label={name} id={id} color={color} />
      <Gnd x={x} y={y + 64} />
    </>
  );
}
export function Rows({
  rows,
  heads,
}: {
  rows: ReactNode[][];
  heads: string[];
}) {
  return (
    <table className="st-table">
      <thead>
        <tr>
          {heads.map((h, k) => (
            <th key={k}>{h}</th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((row, k) => (
          <tr key={k}>
            {row.map((t, n) => (
              <td key={n}>{t}</td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
export function opStatus(p: Params, o: OperatingPoint) {
  if (!o.valid) return o.reason;
  if (p.mode) return "等效参数已解除器件联动。电流和供电只用于估算压摆及范围。";
  if (!p.linkR) return "已冻结端口电阻。改变电流仍会更新跨导与余量。";
  return undefined;
}
export function deviceLinks(p: Params, o: OperatingPoint): Action[] {
  const valid = o.valid && !p.mode;
  const stacked = o.telescope || o.folded;
  return [
    {
      ...send(
        "03 单级",
        "amplifier-lab",
        {
          gm: o.two ? o.gm2 : o.gm1,
          id: o.two ? o.i2 : o.id,
          vdd: p.vdd,
          ro: o.two ? o.rDrive : o.folded ? o.rFold : o.roN,
          rd: o.two ? o.rSink : o.rP,
          topo: stacked ? 3 : 0,
          ...(stacked
            ? {
                gm2: o.gmCas,
                ro2: 1 / (o.lambdaN * (o.folded ? o.ifold : o.id)),
                gmb: o.gmCas * p.eta,
              }
            : {}),
        },
        o.two
          ? "第二级共源等效到 03 的小信号工作点。"
          : stacked
            ? "将下支折为共源共栅半电路，负载取上支总电阻。第 3 章按共源反相约定计算。"
            : "复制输入跨导和两支路本征电阻。第 3 章按共源反相约定计算。",
      ),
      disabled: !valid,
    },
    {
      ...send(
        "04 差分对",
        "differential-lab",
        {
          vdiff: o.folded || o.two ? -p.vdiff : p.vdiff,
          vcm: o.folded ? p.vdd - p.vcm : p.vcm,
          iss: o.itail,
          vdd: p.vdd,
        },
        o.folded
          ? "将 PMOS 输入反射到 NMOS 等效电压，偏置电流不变。"
          : "按当前左右端口的实际输入和尾电流复核。第 4 章使用自己的器件尺寸与负载。",
      ),
      disabled: !valid,
    },
    {
      ...send(
        "05 电流镜",
        "current-mirror-lab",
        p.bias && !p.mode
          ? { ref: o.ref, ratio: p.mirror, vdd: p.vdd }
          : { ref: o.itail, ratio: 1, vdd: p.vdd },
        p.mode
          ? "等效实验已断开偏置源。请先切换到器件设计。"
          : p.bias
            ? "复制已建立的参考电流和尾源镜像比。"
            : "理想恒流源按当前尾电流与单位镜像比复制。",
      ),
      disabled: !valid,
    },
  ];
}

export function Grip({
  ctx,
  id,
  x,
  y,
  label,
  value,
  lo,
  hi,
  step,
  read,
  color = gold,
  children,
}: {
  ctx: Ctx;
  id: string;
  x: number;
  y: number;
  label: string;
  value: number;
  lo: number;
  hi: number;
  step: number;
  read: (y: number) => number;
  color?: string;
  children?: ReactNode;
}) {
  // A persistent selection also reveals the right-side control. During a drag
  // that would scroll the entire diagram away on a phone. Highlight in place.
  const { hover } = useContext(SelectContext);
  const update = (v: number) =>
    ctx.set({
      [id]: Number(
        Math.max(lo, Math.min(hi, Math.round(v / step) * step)).toPrecision(11),
      ),
    });
  const drag = (e: PointerEvent<SVGGElement>) => {
    if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
    const matrix = e.currentTarget.getScreenCTM();
    if (!matrix) return;
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(
      matrix.inverse(),
    );
    update(read(p.y));
  };
  return (
    <g
      role="slider"
      tabIndex={0}
      aria-label={label}
      aria-valuemin={lo}
      aria-valuemax={hi}
      aria-valuenow={value}
      data-drag={id}
      data-part={id}
      style={{ cursor: "ns-resize", touchAction: "none" }}
      onPointerEnter={() => hover(id)}
      onPointerLeave={() => hover("")}
      onFocus={() => hover(id)}
      onBlur={() => hover("")}
      onPointerDown={(e) => {
        e.stopPropagation();
        e.preventDefault();
        e.currentTarget.setPointerCapture(e.pointerId);
        hover(id);
      }}
      onPointerMove={drag}
      onPointerUp={(e) => {
        if (e.currentTarget.hasPointerCapture(e.pointerId))
          e.currentTarget.releasePointerCapture(e.pointerId);
      }}
      onKeyDown={(e) => {
        if (e.key === "ArrowUp" || e.key === "ArrowDown") {
          e.preventDefault();
          e.stopPropagation();
          hover(id);
          update(value + (e.key === "ArrowUp" ? 1 : -1) * step);
        }
      }}
    >
      <title>{label + " · 上下拖动或按方向键"}</title>
      <circle cx={x} cy={y} r={12} fill="transparent" />
      <circle
        cx={x}
        cy={y}
        r={ctx.focus === id ? 7 : 5}
        fill="#0a1825"
        stroke={color}
        strokeWidth={2}
      />
      <path
        d={"M" + (x - 2.5) + " " + (y - 1.3) + "h5m-5 2.6h5"}
        stroke={color}
        strokeWidth={1.4}
      />
      {children}
    </g>
  );
}
export function Readout({
  x,
  y,
  label,
  value,
  color = mint,
  id,
}: {
  x: number;
  y: number;
  label: string;
  value: string;
  color?: string;
  id?: string;
}) {
  return (
    <Group id={id}>
      <T x={x} y={y} size={12.5} anchor="start" color={dim}>
        {label}
      </T>
      <T x={x} y={y + 20} size={16} color={color} anchor="start" bold>
        {value}
      </T>
    </Group>
  );
}
export const range = (min: number, max: number, x: number) =>
  Math.min(max, Math.max(min, x));
export const result = (
  ok: boolean,
  label: string,
  val: number,
  unit: string,
  focus: string,
): Metric => [label, none(ok, val), unit, focus];
