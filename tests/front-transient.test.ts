import { describe, it, expect } from "vitest";
import { defaultCMOS as c } from "../src/digital/front/dc";
import {
  rcProbe,
  restore,
  switching,
  switchingDefaults as rc,
} from "../src/digital/front/transient";
describe("06 · exact RC and event-split single-node transient", () => {
  it("probes the RC comparison at the very same time, including discontinuities", () => {
    const p = { ...rc, mode: 1 },
      ref = switching(rc),
      t = ref.measurements[0].start;
    const before = rcProbe(p, ref, { t, x: p.vdd }),
      after = rcProbe(p, ref, { t, x: 0 });
    expect(before.net).toBe(0);
    expect(after.net * 1e6).toBeCloseTo(300, 10);
    expect(after.y).toBe(before.y);
    const elapsed = 8.654e-12,
      now = rcProbe(p, ref, { x: 0, t: t + elapsed });
    expect(now.y).toBeCloseTo(
      p.vdd * (1 - Math.exp(-elapsed / (p.cl * p.rp))),
      12,
    );
    const ramp = { ...rc, slew: 150e-12 };
    const reference = switching(ramp);
    for (const s of switching({ ...ramp, mode: 1 }).points) {
      const op = rcProbe(ramp, reference, s);
      expect(op.net).toBeCloseTo(
        ((1 - s.x / p.vdd) * (p.vdd - op.y)) / p.rp -
          ((s.x / p.vdd) * op.y) / p.rn,
        14,
      );
    }
  });
  it("starts in the correct steady state and measures both full-swing edges", () => {
    const a = switching(rc);
    expect(a.points[0].x).toBe(1.2);
    expect(a.points[0].y).toBe(0);
    expect(a.tplh * 1e12).toBeCloseTo(27.72589, 4);
    expect(a.tphl * 1e12).toBeCloseTo(13.86287, 4);
    expect(a.tr * 1e12).toBeCloseTo(87.88898, 4);
    expect(a.tf * 1e12).toBeCloseTo(43.94449, 4);
    expect(a.average * 1e12).toBeCloseTo(20.7944, 4);
    expect(a.fullCycle).toBe(true);
    expect(a.peakStored * 1e15).toBeCloseTo(7.2, 3);
    expect(a.last.supply * 1e15).toBeCloseTo(14.4, 3);
    expect(a.last.loss * 1e15).toBeCloseTo(14.4, 3);
    const top = a.points.find((v) => v.t === a.measurements[0].end)!;
    expect(top.loss * 1e15).toBeCloseTo(7.2, 3);
    expect(a.last.supply).toBe(top.supply);
    expect(a.last.direct).toBe(0);
    const b = switching(rc, [0, 1, 0]);
    expect(b.points[0].y).toBe(1.2);
    expect(b.measurements[0].rising).toBe(false);
  });
  it("does not invent a crossing or full energy when the pulse is too short", () => {
    const a = switching({ ...rc, width: 1e-11 });
    expect(a.tplh).toBeNaN();
    expect(a.tr).toBeNaN();
    expect(a.tphl).toBeNaN();
    expect(a.fullCycle).toBe(false);
    expect(a.charges).toBe(0);
    expect(a.requested).toBe(1);
    expect(a.last.supply * 1e15).toBeCloseTo(14.4 * (1 - Math.exp(-0.25)), 7);
  });
  it("charges on actual rising output edges, including repeated input symbols", () => {
    const a = switching(rc, [1, 1, 0, 0, 1, 0, 1, 1]);
    expect(a.charges).toBe(2);
    expect(a.measurements).toHaveLength(4);
    expect(a.last.supply * 1e15).toBeCloseTo(28.8, 3);
    const b = switching(rc, [1, 1, 1, 1]);
    expect(b.charges).toBe(0);
    expect(b.last.supply).toBe(0);
  });
  it.each([0, 30, 500])(
    "actual MOS ramps with slew=%s ps satisfy KCL and half-step convergence",
    (slew) => {
      const p = { ...rc, mode: 1, width: 1.5e-9, slew: slew * 1e-12 };
      const a = switching(p);
      const fine = switching(p, undefined, 2);
      expect(a.fullCycle).toBe(true);
      expect(a.maxKCL).toBeLessThan(2e-10);
      expect(a.maxError).toBeLessThan(1e-4);
      expect(a.timingError / a.average).toBeLessThan(5e-4);
      expect(a.energyError / a.last.supply).toBeLessThan(5e-4);
      expect(Math.abs(a.average - fine.average) / fine.average).toBeLessThan(
        5e-4,
      );
      expect(a.last.supply * 1e15 - a.last.direct * 1e15).toBeCloseTo(14.4, 3);
      expect(a.points.every((v) => v.y >= 0 && v.y <= p.vdd)).toBe(true);
      for (const v of a.points)
        expect(v.ip - (Math.max(v.net, 0) + Math.min(v.ip, v.in))).toBeCloseTo(
          0,
          14,
        );
      if (slew === 0) expect(a.last.direct).toBe(0);
      else expect(a.last.direct).toBeGreaterThan(0);
    },
  );
  it("separates a static bypass from the direct conduction integral", () => {
    const p = { ...rc, mode: 1, width: 2e-9, slew: 150e-12 };
    const a = switching(p),
      b = switching({ ...p, leak: 1e-8 });
    expect(a.last.direct).toBe(b.last.direct);
    expect(b.last.leakage * 1e18).toBeCloseTo(
      1e-8 * p.vdd * b.last.t * 1e18,
      8,
    );
    expect((b.last.supply - a.last.supply) * 1e18).toBeCloseTo(
      b.last.leakage * 1e18,
      8,
    );
    expect(b.last.loss + b.deltaStorage).toBeCloseTo(b.last.supply, 18);
  });
  it("uses actual static endpoints under pseudo and resistor loads", () => {
    const p = { ...rc, ...c, mode: 1, width: 5e-9, topo: 2, bp: 50e-6 };
    const a = switching(p),
      b = switching({ ...p, bp: 25e-6 });
    expect(a.low).toBeCloseTo(0.18756, 5);
    expect(a.last.y).toBeCloseTo(0.18756, 5);
    expect(a.tplh).toBeLessThan(b.tplh);
    expect(a.fullCycle).toBe(false);
    expect(a.complete).toBe(true);
    const r = switching({ ...p, topo: 0, r: 1e4 });
    expect(r.low).toBeCloseTo(0.55464, 5);
    expect(r.tplh * 1e12).toBeCloseTo(69.3147, 2);
  });
  it("restores a displaced node, but retains a legitimate plateau", () => {
    const a = restore(c, 0, 0, 1e-14, 1.5e-9);
    expect(a.last.y).toBeCloseTo(1.8, 8);
    const b = restore(c, 0.9, 0.65, 1e-14, 1.5e-9);
    expect(b.last.y).toBeCloseTo(0.65, 10);
    const floating = restore(
      { ...c, vdd: 0.8, vt: 0.6, vtp: 0.55 },
      0.45,
      0.25,
      1e-14,
      1e-9,
    );
    expect(floating.last.y).toBe(0.25);
  });
  it("resolves a very stiff RC and MOS case without clipping", () => {
    const a = switching({ ...rc, cl: 1e-15, width: 1e-8, rn: 200, rp: 200 });
    expect(a.tplh * 1e12).toBeCloseTo(0.1386294, 6);
    expect(a.tf * 1e12).toBeCloseTo(0.4394449, 6);
    const b = switching({
      ...rc,
      cl: 1e-15,
      mode: 1,
      width: 1e-8,
      bn: 2e-3,
      bp: 2e-3,
    });
    expect(b.fullCycle).toBe(true);
    expect(b.maxKCL).toBeLessThan(1e-9);
  });
  it("rejects out-of-domain capacitance, invalid levels, negative time", () => {
    expect(() => switching({ ...rc, cl: 0 })).toThrow();
    expect(() => switching({ ...rc, slew: -1 })).toThrow();
    expect(() => switching({ ...rc, mode: 1, vdd: 0.3 })).toThrow();
    expect(() => restore(c, 0, 2, 1e-14, 1e-9)).toThrow();
  });
});
