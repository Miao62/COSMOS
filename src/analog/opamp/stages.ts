import { solveLargeSignalPoint } from "../../differential/solver";
import { operating, type OperatingPoint } from "../operating";
import { mobility, otaDefaults } from "../design";
import type { Params } from "../../studio/types";

const clamp = (x: number, lo: number, hi: number) =>
  lo <= hi ? Math.max(lo, Math.min(hi, x)) : NaN;
const over = (current: number, b: number) =>
  Math.sqrt((2 * Math.max(0, current)) / b);
export type BranchPoint = ReturnType<typeof branchPoint>;

// Re-use ch.4 current steering. Positive input is on the right if a second
// inverting stage is present. Reflect the folded PMOS pair about VDD.
export function branchPoint(
  p: Params,
  o: OperatingPoint = operating(p),
  vid = p.vdiff,
) {
  const { folded, telescope, two, differential } = o;
  const vv = two ? -vid : vid;
  const pair = solveLargeSignalPoint(
    folded ? -vv : vv,
    folded ? p.vdd - p.vcm : p.vcm,
    o.itail,
    o.bIn,
    folded ? p.vthp : p.vth,
    p.vdd,
    0,
    0,
    0,
  );
  const delta = p.mode
    ? clamp(o.gm1 * (folded ? -vv : vv), -o.itail, o.itail)
    : pair.idiff;
  const iL = p.mode ? (o.itail + delta) / 2 : pair.id1,
    iR = o.itail - iL;
  const vp = folded ? p.vdd - pair.vp : pair.vp;
  const vL = p.vcm + vv / 2,
    vR = p.vcm - vv / 2;
  const ref = p.vdd - p.vthp - over(iL, p.kp * p.wlP);
  const cm = o.ocm;
  const sink = o.id + o.ifold;
  const bottomLeft = folded ? sink - iL : iL,
    bottomRight = folded ? sink - iR : iR;
  const foldedStarved = folded && Math.min(bottomLeft, bottomRight) < 0;
  const signal = folded ? clamp(-delta, -2 * o.ifold, 2 * o.ifold) : delta;
  const stage1 = (two ? o.nodeE : cm) + signal * o.r1;
  const vE = two
    ? clamp(stage1, Math.max(0, o.vp + o.vov), p.vdd - o.vovP)
    : NaN;
  const iSecond = two ? clamp(-o.gm2 * (vE - o.nodeE), -o.i2, o.i2) : 0;
  const idealPlus = two
    ? cm + iSecond * o.r2
    : differential
      ? cm + (signal * o.r1) / 2
      : stage1;
  const idealMinus = differential ? cm - (signal * o.r1) / 2 : 0;
  const high = clamp(idealPlus, o.vmin, o.vmax),
    low = differential ? clamp(idealMinus, o.vmin, o.vmax) : 0;
  const clipped =
    (two && vE !== stage1) ||
    high !== idealPlus ||
    (differential && low !== idealMinus);
  const vbN = o.nodeE + p.vth + o.vovCas,
    vbP = p.vdd - p.vthp - 2 * o.vovP;
  const casB = folded ? p.kn * p.wlN : o.bIn;
  const x = vbN - p.vth - over(bottomLeft, casB),
    y = vbN - p.vth - over(bottomRight, casB);
  const icap = two ? iSecond : signal / (differential ? 2 : 1);
  const currentHeld = (time: number) => {
    const d =
      icap * o.rout * -Math.expm1(-Math.max(time, 0) / (o.rout * o.cout));
    const a = clamp(cm + d, o.vmin, o.vmax),
      b = differential ? clamp(cm - d, o.vmin, o.vmax) : 0;
    const ii = icap - (a - cm) / o.rout;
    return {
      a,
      b,
      ic: (a >= o.vmax && ii > 0) || (a <= o.vmin && ii < 0) ? 0 : ii,
    };
  };
  return {
    iL,
    iR,
    delta,
    signal,
    vp,
    vL,
    vR,
    vE,
    ref,
    high,
    low,
    cm: differential ? (high + low) / 2 : cm,
    out: differential ? high - low : high,
    stage1,
    iSecond,
    foldedStarved,
    clipped,
    steered: p.mode ? Math.abs(delta) >= o.itail : pair.fullySteered,
    sink,
    bottomLeft,
    bottomRight,
    vbN,
    vbP,
    x,
    y,
    icap,
    currentHeld,
  };
}

export type Device = {
  id: string;
  type: "n" | "p";
  gate: string;
  drain: string;
  source: string;
  current: number;
  vgs: number;
  vds: number;
  ov: number;
  margin: number;
  region: "饱和" | "边界" | "线性" | "截止" | "反偏" | "未定";
};

// Preserve the displayed node identities in a typed terminal table. The dc
// estimates are branch-current solutions under saturation, not SPICE results.
export function terminalTable(
  p: Params,
  o: OperatingPoint,
  b = branchPoint(p, o),
) {
  const devices: Device[] = [];
  const v = p.vdd;
  const { two, folded, telescope, differential } = o;
  const stack = folded || telescope;
  const output = two ? b.vE : b.high;
  const at: Record<string, number> = {
    VDD: v,
    GND: 0,
    P: b.vp,
    F: b.ref,
    E: b.vE,
    A: b.high,
    L: b.low,
    R: b.high,
    X: b.x,
    Z: b.y,
    IN1: b.vL,
    IN2: b.vR,
    BP: v - p.vthp - o.vovP,
    BN: p.vth + o.vovTail,
    BCN: b.vbN,
    BCP: b.vbP,
    U: v - o.vovP,
    V: v - o.vovP,
    BS: p.vth + o.vovFold,
    BD: p.vth + o.vovSink,
    BT: v - p.vthp - o.vovTail,
  };
  function add(
    id: string,
    type: "n" | "p",
    gate: string,
    drain: string,
    source: string,
    current: number,
  ) {
    const sign = type === "n" ? 1 : -1;
    const vgs = sign * (at[gate] - at[source]),
      vds = sign * (at[drain] - at[source]),
      ov = vgs - (type === "n" ? p.vth : p.vthp);
    const margin = vds - ov,
      tol = 1e-9;
    const region =
      !Number.isFinite(margin) || p.mode
        ? "未定"
        : ov <= tol
          ? "截止"
          : vds < -tol || current < 0
            ? "反偏"
            : margin < -tol
              ? "线性"
              : Math.abs(margin) < tol
                ? "边界"
                : "饱和";
    devices.push({
      id,
      type,
      gate,
      drain,
      source,
      current,
      vgs,
      vds,
      ov,
      margin,
      region,
    });
  }
  add(
    "M1",
    folded ? "p" : "n",
    "IN1",
    stack ? "X" : differential ? "L" : "F",
    "P",
    b.iL,
  );
  add(
    "M2",
    folded ? "p" : "n",
    "IN2",
    stack ? "Z" : differential ? "R" : two ? "E" : "A",
    "P",
    b.iR,
  );
  if (stack) {
    add("M3", "n", "BCN", "L", "X", b.bottomLeft);
    add("M4", "n", "BCN", "R", "Z", b.bottomRight);
    if (folded) {
      add("M5", "n", "BS", "X", "GND", b.sink);
      add("M6", "n", "BS", "Z", "GND", b.sink);
    }
    const c = folded ? 7 : 5,
      s = folded ? o.ifold : o.id;
    add("M" + c, "p", "BCP", "L", "U", s);
    add("M" + (c + 1), "p", "BCP", "R", "V", s);
    add("M" + (c + 2), "p", "BP", "U", "VDD", s);
    add("M" + (c + 3), "p", "BP", "V", "VDD", s);
    if (folded) add("M11", "p", "BT", "P", "VDD", o.itail);
    else add("M9", "n", "BN", "P", "GND", o.itail);
  } else {
    const g = differential ? "BP" : "F",
      load = differential ? o.id : b.iL;
    add("M3", "p", g, differential ? "L" : "F", "VDD", load);
    add("M4", "p", g, differential ? "R" : two ? "E" : "A", "VDD", load);
    add("M5", "n", "BN", "P", "GND", o.itail);
    if (two) {
      add("M6", "p", "E", "A", "VDD", o.i2 + b.iSecond);
      add("M7", "n", "BD", "A", "GND", o.i2);
    }
  }
  return { devices, at };
}

export const sizingDefaults: Params = {
  opFraction: 0.4,
  opVn: 0.2,
  opVp: 0.2,
  opVtail: 0.2,
  opFirst: 0,
  opSecond: 2,
  opAuxBudget: 0,
};
// Solve beta from allocated branch currents. Folded uses Wp for the input
// pair, which is also the shared geometry of the upper load; its Vov is
// recomputed at Ifold. The fold sink and the n cascode likewise share Wn/Ln.
export function sizeAtPower(values: Params, topo = values.topo) {
  const p: Params = { ...otaDefaults, ...sizingDefaults, ...values, topo };
  const split = topo === 3 || topo === 4;
  const ref = p.opAuxBudget;
  const available = p.pMax / p.vdd - ref;
  if (!(
    p.opVn > 0 &&
    p.opVp > 0 &&
    p.opVtail > 0 &&
    available > 0 &&
    p.opFraction > 0 &&
    p.opFraction < 1 &&
    p.kn > 0 &&
    p.kp > 0 &&
    mobility(p) > 0
  ))
    throw RangeError("功耗须能供给所有偏置支路，过驱动和电流份额必须为正。");
  const iss = split ? available * p.opFraction : available;
  const ifold = topo === 3 ? (available - iss) / 2 : p.ifold;
  const i2 = topo === 4 ? available - iss : p.i2;
  const fold = topo === 3;
  const wlN =
    (fold ? iss + 2 * ifold : iss / mobility(p)) / (p.kn * p.opVn ** 2);
  const wlP = iss / (p.kp * p.opVp ** 2 * (fold ? mobility(p) : 1));
  const wlTail = (2 * iss) / ((fold ? p.kp : p.kn) * p.opVtail ** 2);
  const wlSink = (2 * i2) / (p.kn * p.opVn ** 2),
    wlDrive = (2 * i2) / (p.kp * p.opVp ** 2);
  return {
    topo,
    mode: 0,
    bias: 0,
    useCM: 0,
    vdiff: 0,
    iss,
    ifold,
    i2,
    ibExtra: ref,
    linkR: 1,
    linkSecond: 0,
    wlN,
    wlP,
    wlTail,
    wlDrive,
    wlSink,
  };
}
