import { positive, requireRange } from "./math";
import { switching, type Run, type Switching } from "./transient";

export function idealEnergy(
  c: number,
  vdd: number,
  alpha: number,
  freq: number,
) {
  positive("C", c);
  positive("VDD", vdd);
  requireRange("0→1 活动率", alpha, 0);
  requireRange("频率", freq, 0);
  const energy = c * vdd * vdd;
  return {
    energy,
    stored: energy * 0.5,
    chargeLoss: energy * 0.5,
    dischargeLoss: energy * 0.5,
    power: energy * alpha * freq,
  };
}
export function powerMetrics(
  p: Switching,
  run: Run,
  alpha: number,
  freq: number,
) {
  const ideal = idealEnergy(p.cl, p.vdd, alpha, freq);
  const { last, charges, average } = run;
  const defined = run.fullCycle && charges > 0;
  const staticPower = p.vdd * (p.leak ?? 0);
  const switched = defined ? (last.supply - last.leakage) / charges : NaN;
  const power = defined ? switched * alpha * freq + staticPower : NaN;
  const operation = defined ? last.supply / charges : NaN;
  const pdp = average >= 0 ? power * average : NaN;
  const edp = average >= 0 ? operation * average : NaN;
  return {
    ideal: defined ? ideal : null,
    staticPower,
    switched,
    power,
    operation,
    pdp,
    edp,
  };
}

export type EnergyDesign = Switching & {
  wn: number;
  wp: number;
  scale: number;
  cinUnit: number;
  cdUnit: number;
};
/** Area and capacitance are in units of W/L at a fixed L. CL on the input
 * design is external; the returned CL includes the two diffusion caps. */
export function scaleDesign(p: EnergyDesign) {
  positive("尺寸倍率", p.scale);
  positive("Wn", p.wn);
  positive("Wp", p.wp);
  requireRange("单位 Cin", p.cinUnit, 0);
  requireRange("单位 Cd", p.cdUnit, 0);
  const area = p.scale * (p.wn + p.wp),
    cin = area * p.cinUnit;
  const cl = p.cl + area * p.cdUnit;
  return {
    ...p,
    bn: p.bn * p.scale,
    bp: p.bp * p.scale,
    wn: p.wn * p.scale,
    wp: p.wp * p.scale,
    cl,
    area,
    cin,
  };
}
export type EnergyLimits = {
  limit: number;
  minHigh: number;
  maxArea: number;
  freq: number;
  driver: number;
};
export type DesignPoint = {
  vdd: number;
  scale: number;
  delay: number;
  energy: number;
  area: number;
  high: number;
  late: boolean;
  low: boolean;
  large: boolean;
  valid: boolean;
  frontier: boolean;
  failed: boolean;
};

/** Each candidate uses a fresh, finite-ramp MOS integration. The upstream
 * gate is budgeted as a separate first-order stage driving gate capacitance.
 * Reject points without an observable output event or a restored output. */
export function pareto(
  p: EnergyDesign,
  limits: EnergyLimits,
  voltages = [0.8, 0.9, 1, 1.1, 1.2, 1.35, 1.5, 1.65, 1.8],
  sizes = [0.5, 0.75, 1, 1.5, 2, 3, 4],
) {
  positive("路径预算", limits.limit);
  positive("面积上限", limits.maxArea);
  requireRange("驱动电阻", limits.driver, 0);
  requireRange("高电平下限", limits.minHigh, 0);
  requireRange("频率", limits.freq, 0);
  const target = Math.min(
    limits.limit,
    limits.freq > 0 ? 0.5 / limits.freq : Infinity,
  );
  const points: DesignPoint[] = [];
  for (const vdd of voltages)
    for (const scale of sizes) {
      const q = scaleDesign({ ...p, vdd, scale, mode: 1, topo: 3, gl: 0 });
      const { area, cin } = q;
      let delay = NaN,
        energy = NaN,
        high = NaN,
        failed = false;
      if (vdd <= p.vt + (p.vtp ?? p.vt)) failed = true;
      else {
        try {
          const run = switching(q, undefined, 0.75);
          delay = Math.LN2 * limits.driver * cin + Math.max(run.tplh, run.tphl);
          energy = run.last.supply + cin * vdd ** 2;
          high = run.measurements[0].endpoint;
          failed = !(
            run.fullCycle &&
            Number.isFinite(delay) &&
            delay >= 0 &&
            Number.isFinite(energy)
          );
        } catch (e) {
          if (!(e instanceof RangeError)) throw e;
          failed = true;
        }
      }
      const late = delay > target,
        low = high < limits.minHigh,
        large = area > limits.maxArea;
      points.push({
        vdd,
        scale,
        delay,
        energy,
        area,
        high,
        late,
        low,
        large,
        failed,
        valid: !failed && !late && !low && !large,
        frontier: false,
      });
    }
  const feasible = points
    .filter((q) => q.valid)
    .sort((a, b) => a.energy - b.energy || a.delay - b.delay);
  let fastest = Infinity;
  for (const q of feasible)
    if (q.delay < fastest) {
      fastest = q.delay;
      q.frontier = true;
    }
  const front = feasible.filter((q) => q.frontier).reverse();
  return { target, points, best: feasible[0], front, feasible };
}
