import { dram, dramDefaults, holdHigh } from "./dram";
import { sram, sramDefaults, supplyHold } from "./sram";
import { linear, nonnegative, positive, times } from "./numeric";
export const oneDefaults = {
  vdd: 1.2,
  vt: 0.4,
  vtp: 0.4,
  bn: 200e-6,
  bp: 50e-6,
  lambda: 0,
  cl: 20e-15,
  cbl: 180e-15,
  leak: 1e-12,
  hold: 0.002,
  vih: 0.8,
  power: 1,
  valid: 1,
  restore: 1,
  vos: 0.005,
  stage: 2,
};
export type One = typeof oneDefaults;
export function oneStudy(p: One) {
  positive(p.cl, p.cbl, p.vdd, p.vih);
  nonnegative(p.hold, p.leak);
  if (p.vih > p.vdd) throw RangeError("下级 VIH 不应高于电源");
  const { vdd, vt, vtp, bn, bp, lambda, cl, cbl, leak, hold, restore, vos } = p;
  const retention = leak > 0 ? ((vdd - p.vih) * cl) / leak : NaN;
  const high = (t: number) => holdHigh(vdd, leak, cl, t);
  const atHold = high(hold);
  const floating = times(
    linear(0, Math.max(0.01, hold), 301),
    [hold, 0.002, 0.01],
    retention >= 0 && retention <= Math.max(0.01, hold) ? [retention] : [],
  );
  const sp = {
    ...sramDefaults,
    vdd,
    vt,
    vtp,
    bn,
    bp,
    lambda,
    cq: cl,
    cbl,
    bit: 1,
    pulse: 3e-9,
  };
  const supplied = !!p.power && !!p.valid;
  const stable = supplied ? supplyHold(sp, leak) : null;
  const memory = stable?.valid ? sram(sp) : null;
  const drp = {
    ...dramDefaults,
    vdd,
    vt,
    cl,
    cbl,
    leak,
    hold,
    restore,
    vos,
    write: 2e-8,
    delay: Math.max(1.35e-9, (15 * dramDefaults.ra * cl * cbl) / (cl + cbl)),
  };
  drp.read = drp.delay + Math.max(7e-9, (cl + cbl) * 42e3);
  const dr = dram(drp);
  return { retention, high, atHold, floating, stable, memory, dr, drp, sp };
}
