import { describe, it, expect } from "vitest";
import {
  idealEnergy,
  pareto,
  powerMetrics,
  scaleDesign,
} from "../src/digital/front/energy";
import {
  switching,
  switchingDefaults as rc,
} from "../src/digital/front/transient";
describe("06 · energy, activity and constrained Pareto points", () => {
  it("charges supply once, distinguishes stored and lost energy", () => {
    const a = idealEnergy(1e-14, 1.2, 0.25, 1e9);
    expect(a.energy * 1e15).toBeCloseTo(14.4, 8);
    expect(a.stored * 1e15).toBeCloseTo(7.2, 8);
    expect(a.chargeLoss + a.dischargeLoss).toBe(a.energy);
    expect(a.power * 1e6).toBeCloseTo(3.6, 8);
    expect(idealEnergy(1e-14, 1.2, 0.25, 5e8).energy).toBe(a.energy);
    expect(() => idealEnergy(1e-14, 1.2, 0.25, -5e8)).toThrow();
  });
  it("disables the CV² reference on an incomplete period", () => {
    const wave = switching({ ...rc, width: 1e-11 });
    const result = powerMetrics(rc, wave, 0.25, 1e9);
    expect(result.ideal).toBeNull();
    expect(result.operation).toBeNaN();
  });
  it("defines PDP and EDP using measurable quantities", () => {
    const run = switching(rc);
    const metrics = powerMetrics(rc, run, 0.25, 1e9);
    expect(metrics.power * 1e6).toBeCloseTo(3.6, 4);
    expect(metrics.pdp * 1e18).toBeCloseTo(74.86, 2);
    expect(metrics.edp * 1e27).toBeCloseTo(299.44, 2);
  });
  it("rejects invalid energy candidates and checks every dominating pair", () => {
    const p = {
      ...rc,
      wn: 1,
      wp: 2,
      cinUnit: 1e-15,
      cdUnit: 0.5e-15,
      scale: 1,
      width: 2e-9,
      slew: 60e-12,
    };
    const limits = {
      limit: 100e-12,
      freq: 1e9,
      maxArea: 8,
      minHigh: 1.05,
      driver: 2000,
    };
    const { best, front, feasible, points } = pareto(p, limits);
    expect(feasible.length).toBeGreaterThan(0);
    expect(points.some((n) => n.failed)).toBe(true);
    expect(points.some((n) => n.late)).toBe(true);
    expect(points.some((n) => n.low)).toBe(true);
    expect(points.some((n) => n.large)).toBe(true);
    expect(best.energy).toBe(Math.min(...feasible.map((n) => n.energy)));
    expect(best.high).toBeGreaterThanOrEqual(limits.minHigh);
    expect(best.area).toBeLessThanOrEqual(limits.maxArea);
    const q = scaleDesign({ ...p, mode: 1, vdd: best.vdd, scale: best.scale });
    const replay = switching(q);
    expect(
      Math.abs(replay.last.supply + q.cin * q.vdd ** 2 - best.energy) /
        best.energy,
    ).toBeLessThan(1e-3);
    for (const q of front)
      expect(
        feasible.some((v) => v.energy <= q.energy && v.delay < q.delay),
      ).toBe(false);
    expect(
      pareto(p, { ...limits, maxArea: 0.1 }, [1.2], [1]).best,
    ).toBeUndefined();
  });
});
