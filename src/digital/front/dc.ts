import { bisect, mos, type Circuit, type Fet } from "../mos";
import { ordered, positive, requireRange, samples } from "./math";

export type Cmos = {
  vdd: number;
  vt: number;
  vtp?: number;
  bn: number;
  bp: number;
  lambda?: number;
};
/** topo 0: R, 1: diode-connected NMOS, 2: pseudo-NMOS, 3: CMOS.
 * gl models a separate DC load to ground. vbn,bpBias are positive reverse
 * biases on rail-tied sources. The enhancement load always has body at GND.
 */
export type Inverter = Cmos & {
  topo?: number;
  r?: number;
  gl?: number;
  gamma?: number;
  phi?: number;
  vbn?: number;
  bpBias?: number;
  vtLoad?: number;
  vcrit?: number;
};
export const defaultCMOS = {
  vdd: 1.8,
  vt: 0.4,
  vtp: 0.4,
  bn: 200e-6,
  bp: 200e-6,
  lambda: 0,
};
export type DCRoot = {
  lo: number;
  hi: number;
  value: number;
  valid: boolean;
  unique: boolean;
  kind: "point" | "floating" | "plateau" | "ceiling" | "invalid";
};
function root(lo: number, hi = lo, kind: DCRoot["kind"] = "point"): DCRoot {
  const valid = Number.isFinite(lo + hi) && lo <= hi;
  return {
    lo,
    hi,
    value: (lo + hi) / 2,
    valid,
    unique: valid && lo === hi,
    kind: valid ? kind : "invalid",
  };
}
export function validateInverter(p: Inverter) {
  positive("VDD", p.vdd);
  positive("βn", p.bn);
  positive("βp", p.bp);
  positive("Vtn", p.vt);
  positive("|Vtp|", p.vtp ?? p.vt);
  positive("Vt,load", p.vtLoad ?? p.vt);
  if (![0, 1, 2, 3].includes(p.topo ?? 3)) throw RangeError("上拉连接未定义");
  if (p.topo === 0) positive("R", p.r ?? 1e4);
  requireRange("λ", p.lambda ?? 0, 0);
  requireRange("反偏", p.vbn ?? 0, 0);
  requireRange("反偏", p.bpBias ?? 0, 0);
  requireRange("G 负载", p.gl ?? 0, 0);
  requireRange("γ", p.gamma ?? 0, 0);
  positive("2φF", p.phi ?? 0.6);
  if (p.vcrit !== undefined) positive("Vcrit", p.vcrit);
}
export function inverterCircuit(
  p: Inverter,
  vin: number | ((t: number) => number),
  y0: number,
  cl: number,
  wn: number,
  wp: number,
): Circuit {
  validateInverter(p);
  positive("Cᵧ", cl);
  requireRange("Y 初值", y0, 0, p.vdd);
  if (typeof vin === "number") requireRange("输入", vin, 0, p.vdd);
  const n: Fet = {
    id: "Mn",
    type: "n",
    g: "Vin",
    s: "0",
    d: "Y",
    b: p.vbn ? "Bn" : "0",
    wl: wn,
    model: "digital-n",
  };
  const devices = [n];
  if (p.topo === 1)
    devices.push({
      id: "Ml",
      type: "n",
      g: "VDD",
      d: "VDD",
      s: "Y",
      b: "0",
      wl: wp,
      model: "digital-load",
    });
  else if (p.topo !== 0)
    devices.push({
      id: "Mp",
      type: "p",
      g: p.topo === 2 ? "0" : "Vin",
      d: "Y",
      s: "VDD",
      b: p.bpBias ? "Bp" : "VDD",
      wl: wp,
      model: "digital-p",
    });
  const fixed: Record<string, number> = { "0": 0, VDD: p.vdd };
  if (p.vbn) fixed.Bn = -p.vbn;
  if (p.bpBias) fixed.Bp = p.vdd + p.bpBias;
  const nodes = Object.entries({
    ...fixed,
    Vin: typeof vin === "number" ? vin : vin(0),
    Y: y0,
  }).map(([id, initial]) => ({
    id,
    name: id,
    initial,
    c: id === "Y" ? cl : 0,
  }));
  return {
    devices,
    nodes,
    sources: [
      ...Object.entries(fixed).map(([node, value]) => ({ node, value })),
      { node: "Vin", value: vin },
    ],
  };
}

/** F, ∂F/∂Vin and ∂F/∂Y use precisely the branch and terminal voltages
 * used by both the physical circuit view and the transient integrator. */
export function branches(p: Inverter, vin: number, y: number) {
  const {
    vdd,
    vt,
    vtp = vt,
    bn,
    bp,
    topo = 3,
    r = 1e4,
    gl = 0,
    lambda = 0,
    gamma = 0,
    phi = 0.6,
    vbn = 0,
    bpBias = 0,
    vtLoad = vt,
    vcrit,
  } = p;
  const n = mos(vin, y, bn, vt, { lambda, gamma, phi, vsb: vbn, vcrit });
  const up =
    topo === 0
      ? null
      : topo === 1
        ? mos(vdd - y, vdd - y, bp, vtLoad, {
            lambda,
            gamma,
            phi,
            vsb: y,
            vcrit,
          })
        : mos(topo === 2 ? vdd : vdd - vin, vdd - y, bp, vtp, {
            lambda,
            gamma,
            phi,
            vsb: bpBias,
            vcrit,
          });
  const ip = up?.i ?? (vdd - y) / r,
    in_ = n.i,
    il = gl * y;
  const net = ip - in_ - il;
  const fx = -n.gm - (topo === 3 && up ? up.gm : 0);
  const fy =
    -n.gds -
    gl -
    (up ? up.gds : 1 / r) -
    (topo === 1 && up ? up.gm * (1 + gamma / (2 * Math.sqrt(phi + y))) : 0);
  return {
    n,
    up,
    ip,
    in: in_,
    il,
    net,
    fx,
    fy,
    slope: fy === 0 ? (fx < 0 ? -Infinity : NaN) : -fx / fy,
  };
}

export function enhancementCeiling(p: Inverter) {
  const { vdd, vtLoad = p.vt, gamma = 0, phi = 0.6 } = p;
  const u = (y: number) =>
    vdd - y - (vtLoad + gamma * (Math.sqrt(phi + y) - Math.sqrt(phi)));
  if (u(0) < 0) return NaN;
  if (u(0) === 0) return 0;
  // Choose the zero-current side of the threshold, including its final
  // floating-point rounding. A tiny positive overdrive is a different branch.
  let lo = 0,
    hi = vdd;
  for (let i = 0; i < 64; i++) {
    const y = (lo + hi) / 2;
    if (y === lo || y === hi) break;
    if (u(y) > 0) lo = y;
    else hi = y;
  }
  return hi;
}

/** The purely quadratic model has *sets* of zero-current equilibria.
 * Resolve these analytically before a bracketed search for a unique root.
 * A plateau's midpoint is just an API convenience. Retain history for Y. */
function solveDC(p: Inverter, vin: number): DCRoot {
  const { vdd, topo = 3, gl = 0, lambda = 0 } = p;
  const low = branches(p, vin, 0),
    high = branches(p, vin, vdd);
  if (!gl && low.n.u <= 0) {
    if (!low.ip) return root(0, vdd, "floating");
    if (topo === 1) return root(enhancementCeiling(p), vdd, "ceiling");
    return root(vdd);
  }
  if (!low.ip) return root(0);
  if (!lambda && !gl && topo >= 2 && low.up && low.n.u > 0 && low.up.u > 0) {
    const lo = low.n.sat,
      hi = vdd - low.up.sat;
    if (
      hi > lo &&
      Math.abs(low.ip - high.in) <= 3e-13 * Math.max(low.ip, high.in)
    )
      return root(lo, hi, "plateau");
  }
  if (high.net === 0) return root(vdd);
  if (!(low.net >= 0 && high.net <= 0)) return root(NaN);
  const v = bisect((y) => branches(p, vin, y).net, 0, vdd, 1e-14);
  if (
    !Number.isFinite(v) ||
    Math.abs(branches(p, vin, v).net) >
      1e-10 * Math.max(low.ip, high.in, high.il, 1e-13)
  )
    return root(NaN);
  return root(v);
}
export function inverterDC(p: Inverter, vin: number) {
  validateInverter(p);
  requireRange("Vin", vin, 0, p.vdd);
  return solveDC(p, vin);
}

/** Ignore unrelated lesson state, especially CL and any topology selector. */
function onlyCMOS(p: Cmos): Cmos {
  const { vdd, vt, vtp, bn, bp, lambda } = p;
  return { vdd, vt, vtp, bn, bp, lambda };
}
export function cmosDC(p: Cmos, vin: number) {
  return inverterDC(onlyCMOS(p), vin);
}
export function retain(point: DCRoot, initial: number) {
  return point.valid ? Math.min(point.hi, Math.max(point.lo, initial)) : NaN;
}
export function idealVM(p: Cmos) {
  const q = Math.sqrt(p.bn / p.bp);
  return (p.vdd - (p.vtp ?? p.vt) + q * p.vt) / (1 + q);
}
export function ratioForVM(p: Cmos, vm: number) {
  validateInverter(p);
  if (p.lambda || !(p.vt < vm && vm < p.vdd - (p.vtp ?? p.vt))) return NaN;
  return ((p.vdd - (p.vtp ?? p.vt) - vm) / (vm - p.vt)) ** 2;
}
export function ratioDesign(p: Cmos, vm: number, mobilityRatio: number) {
  const ratio = ratioForVM(p, vm);
  return { ratio, widthRatio: positive("μn/μp", mobilityRatio) / ratio };
}

export function inverterVTC(p: Inverter, conservative = false) {
  validateInverter(p);
  const { vdd, topo = 3, gl = 0 } = p;
  const on0 = solveDC(p, 0),
    on1 = solveDC(p, vdd);
  const endHigh =
    on0.kind === "ceiling" ? on0.lo : on0.unique ? on0.value : NaN;
  const endLow = on1.unique ? on1.value : NaN;
  const atRail = branches(p, 0, 0),
    vtn = atRail.n.vth,
    vtp = atRail.up?.vth ?? 0;
  const lowSupply =
    vtn >= vdd ||
    (topo === 3 && vtn + vtp >= vdd) ||
    (topo !== 0 && vtp >= vdd);
  const ideal = topo === 3 && !gl && !p.lambda && !p.vcrit;
  const vm = lowSupply
    ? NaN
    : ideal
      ? idealVM({ ...p, vt: vtn, vtp })
      : bisect((v) => branches(p, v, v).net, 0, vdd, 1e-14);
  // dY/dVin = -Fx/Fy. Locate Fx=Fy without dividing by zero at a vertical segment.
  function derivativeResidual(x: number) {
    const r = solveDC(p, x);
    if (!r.valid || r.kind === "floating") return NaN;
    const { fx, fy } = branches(p, x, r.value);
    if (fx === 0 && fy === 0) return 1;
    return fx - fy;
  }
  // Include the transitions to n/p saturation. Even for a very small VDD-Vtn-|Vtp|
  // the steep part can be much narrower than the drawing grid.
  const edge =
    vtn >= vdd
      ? NaN
      : bisect((x) => branches(p, x, x - vtn).net, vtn, vdd, 1e-14);
  const anchors = ordered(
    [...samples(0, vdd, 33), vtn, vdd - vtp, edge, vm].filter(
      (x) => x >= 0 && x <= vdd,
    ),
  );
  const roots: number[] = [];
  if (!lowSupply && Number.isFinite(endLow + endHigh)) {
    let last = derivativeResidual(anchors[0]);
    for (let j = 1; j < anchors.length; j++) {
      const left = anchors[j - 1],
        right = anchors[j];
      const next = derivativeResidual(right);
      if (next * last <= 0) {
        const crossing = bisect(derivativeResidual, left, right, 1e-13);
        if (Number.isFinite(crossing)) {
          const point = solveDC(p, crossing);
          // At a discontinuous derivative (e.g. an ideal diode load) a sign
          // change alone does not prove that the -1 tangent exists.
          if (
            point.unique &&
            Math.abs(branches(p, crossing, point.value).slope + 1) < 1e-5 &&
            (!roots.length || crossing - roots[roots.length - 1] > 1e-9)
          )
            roots.push(crossing);
        }
      }
      last = next;
    }
  }
  const vil = roots[0] ?? NaN,
    vih = roots[1] ?? NaN;
  const yIL = Number.isFinite(vil) ? solveDC(p, vil).value : NaN;
  const yIH = Number.isFinite(vih) ? solveDC(p, vih).value : NaN;
  const voh = conservative ? yIL : endHigh,
    vol = conservative ? yIH : endLow;
  const valid =
    roots.length === 2 &&
    vol < vil &&
    vil < vih &&
    vih < voh &&
    Number.isFinite(vm);
  const reason = valid
    ? ""
    : lowSupply
      ? "过驱动不足，强反型模型无法保证级联。"
      : !Number.isFinite(endHigh + endLow)
        ? "端点没有唯一逻辑电平。"
        : roots.length !== 2
          ? "找不到两处有效的 −1 切线，不满足级联要求。"
          : "输出范围与输入边界重叠，不满足级联要求。";
  return {
    valid,
    reason,
    vm,
    vil,
    vih,
    yIL,
    yIH,
    voh,
    vol,
    endHigh,
    endLow,
    nml: valid ? vil - vol : NaN,
    nmh: valid ? voh - vih : NaN,
  };
}
export function cmosVTC(p: Cmos, conservative = false) {
  return inverterVTC(onlyCMOS(p), conservative);
}

/** A gate must restore either logic level. Budget the worse rail-input
 * supply power, independently of any transient Y probe or control voltage. */
export function inverterBudget(
  p: Inverter,
  limits: { minLow: number; minHigh: number; maxPower: number },
  vtc = inverterVTC(p),
) {
  const { minLow, minHigh, maxPower } = limits;
  requireRange("低电平裕量目标", minLow, 0);
  requireRange("高电平裕量目标", minHigh, 0);
  requireRange("静态功耗预算", maxPower, 0);
  const ph = Number.isFinite(vtc.endHigh)
    ? p.vdd * branches(p, 0, vtc.endHigh).ip
    : NaN;
  const pl = Number.isFinite(vtc.endLow)
    ? p.vdd * branches(p, p.vdd, vtc.endLow).ip
    : NaN;
  const worstPower = Math.max(ph, pl);
  const failures: string[] = [];
  if (!vtc.valid) failures.push("不满足级联要求");
  else {
    if (vtc.nml + 1e-12 < minLow) failures.push("低裕量不足");
    if (vtc.nmh + 1e-12 < minHigh) failures.push("高裕量不足");
  }
  if (!Number.isFinite(worstPower)) failures.push("静态功耗不确定");
  else if (worstPower > maxPower + 1e-15) failures.push("静态功耗超限");
  return { ph, pl, worstPower, failures, ok: failures.length === 0 };
}

export function sweepVTC(p: Inverter, count = 161, extra: number[] = []) {
  const thresholds = inverterVTC(p),
    vm = thresholds.vm;
  const grid = ordered(
    [
      ...samples(0, p.vdd, count),
      vm,
      thresholds.vil,
      thresholds.vih,
      ...extra,
      ...Array.from(
        { length: 12 },
        (_, i) =>
          vm +
          ((i % 2 === 0 ? -1 : 1) * p.vdd) /
            count /
            Math.pow(4, 1 + Math.floor(i / 2)),
      ),
    ].filter((v) => v >= 0 && v <= p.vdd),
  );
  const x: number[] = [],
    y: number[] = [],
    ip: number[] = [],
    states: string[] = [];
  for (const vin of grid) {
    const point = solveDC(p, vin);
    const outputs =
      point.kind === "floating"
        ? [NaN]
        : point.kind === "ceiling"
          ? [point.lo]
          : point.unique
            ? [point.value]
            : [point.hi, point.lo];
    for (const v of outputs) {
      x.push(vin);
      y.push(v);
      if (!Number.isFinite(v)) {
        ip.push(NaN);
        states.push("floating");
        continue;
      }
      const op = branches(p, vin, v);
      ip.push(op.ip);
      states.push(op.n.region + "/" + (op.up?.region ?? "R"));
    }
  }
  return { x, y, ip, states };
}
export function cascade(
  p: Inverter,
  y: number,
  noise: number,
  margins = inverterVTC(p),
) {
  const nextInput = y + noise;
  if (nextInput < 0 || nextInput > p.vdd)
    return { nextInput, level: "越轨", correct: null, output: root(NaN) };
  const output = inverterDC(p, nextInput);
  const level = !margins.valid
    ? "未知"
    : nextInput <= margins.vil
      ? "0"
      : nextInput >= margins.vih
        ? "1"
        : "X";
  const correct = !margins.valid
    ? null
    : y <= margins.vol
      ? output.lo >= margins.vih
      : y >= margins.voh
        ? output.hi <= margins.vil
        : null;
  return { nextInput, level, output, correct };
}
