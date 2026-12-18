import { describe, it, expect } from "vitest";
import {
  dram,
  dramCircuit,
  dramDefaults as d,
  senseDefaults as sa,
  share,
  sense,
  threeT,
  holdHigh,
} from "../src/digital/memory/dram";
import {
  sram,
  sramDefaults as s,
  sramCircuit,
  kcl,
  currents,
  supplyHold,
  sweepArea,
  pulseLimit,
  clamped,
  butterfly,
  halfCurrent,
} from "../src/digital/memory/sram";
import { validateCircuit } from "../src/digital/mos";
describe("1T1C charge, timing and sense", () => {
  it("connects both cells without dangling nets", () => {
    expect(validateCircuit(dramCircuit(d))).toEqual([]);
    expect(validateCircuit(sramCircuit(s))).toEqual([]);
    expect(sramCircuit(s).devices.map((t) => [t.g, t.d, t.s])).toEqual([
      ["QB", "Q", "VDD"],
      ["QB", "Q", "GND"],
      ["WL", "BL", "Q"],
      ["Q", "QB", "VDD"],
      ["Q", "QB", "GND"],
      ["WL", "BLB", "QB"],
    ]);
  });
  it("conserves charge at every share sample including 3τ", () => {
    const r = share(1.2, 0.6, 20e-15, 180e-15, 5000, 270e-12);
    expect(r.vf).toBeCloseTo(0.66, 10);
    expect(r.tau * 1e12).toBeCloseTo(90, 8);
    expect(r.bl).toBeCloseTo(0.6570127759, 8);
    expect(r.x + 9 * r.bl).toBeCloseTo(6.6, 12);
    expect(share(0, 0.6, d.cl, d.cbl, d.ra, 1).vf).toBeCloseTo(0.54, 10);
    expect(dram(d).first.chargeError).toBeLessThan(1e-26);
  });
  it("destroys the actual high and low level on repeated reads", () => {
    for (const bit of [0, 1]) {
      const r = dram({ ...d, bit, restore: 0 }),
        pol = bit ? 1 : -1;
      expect(r.first.x).toBeCloseTo(0.6 + pol * 0.06, 8);
      expect(r.first.diff).toBeCloseTo(pol * 0.06, 6);
      expect(r.second.diff).toBeCloseTo(pol * 0.006, 6);
      const good = dram({ ...d, bit });
      expect(good.first.bit).toBe(bit);
      expect(good.first.x).toBeCloseTo(1.2 * bit, 6);
      expect(good.second.diff).toBeCloseTo(pol * 0.06, 6);
      expect(good.first.amp.tau * 1e12).toBeCloseTo(1111.111, 2);
    }
  });
  it("keeps DC, hold, read and data-dependent refresh separate", () => {
    const r = dram({ ...d, leak: 1e-12, hold: 0.002, restore: 0 });
    expect(holdHigh(1.2, 1e-12, d.cl, 0.01)).toBeCloseTo(0.7, 10);
    expect(r.held).toBeCloseTo(1.1, 10);
    expect(r.minX).toBeCloseTo(0.9, 10);
    expect(r.retention).toBeCloseTo(0.006, 9);
    expect(r.first.x).toBeCloseTo(0.65, 7);
    expect(r.second.diff).toBeCloseTo(0.005, 7);
    expect(
      dram({ ...d, leak: 1e-12, hold: 0.008 }, 1, true).first.bit,
    ).toBeNull();
    expect(dram({ ...d, leak: 1e-12, hold: 0.021 }, 1, true).first.bit).toBe(0);
    expect(dram({ ...d, common: 0.05 }).first.diff).toBeCloseTo(0.06, 6);
    expect(dram({ ...d, noise: -0.07 }).first.bit).toBe(0);
    expect(dram({ ...d, read: 2e-12 }).first.bit).toBeNull();
    expect(dram({ ...d, delay: 0 }).first.bit).toBeNull();
    expect(threeT(d, 1.2, 5e-9).x).toBe(1.2);
    expect(threeT(d, 0, 5e-9).bl).toBe(1.2);
  });
  it("does not force a MOS switch past cutoff", () => {
    const p = { ...d, real: 1, wl: 1.2, write: 9e-9 };
    const r = dram(p),
      q = dram(p, 2);
    expect(r.written).toBeLessThan(0.8);
    expect(r.written).toBeGreaterThan(0.76);
    expect(r.first.chargeError).toBeLessThan(1e-26);
    expect(r.first.sharedBL).toBeCloseTo(q.first.sharedBL, 6);
    expect(r.first.diff).toBeLessThan(0.02);
    expect(dram({ ...p, gamma: 0.5 }).written).toBeLessThan(r.written);
    expect(dram({ ...p, wl: 0.8 }).first.sharedBL).toBeCloseTo(0.6, 3);
  });
  it("regenerates only an admissible nonzero seed", () => {
    const r = sense(sa);
    expect(r.seed).toBeCloseTo(0.055, 10);
    expect(r.tau * 1e12).toBeCloseTo(111.111, 2);
    expect(r.time * 1e12).toBeCloseTo(143.4, 1);
    expect(r.sample(r.time + 2e-9).diff).toBeCloseTo(1.2, 8);
    expect(sense({ ...sa, vdiff: sa.vos }).bit).toBeNull();
    expect(sense({ ...sa, vdiff: 0, vos: 0 }).bit).toBeNull();
    expect(sense({ ...sa, gm: 10e-6 }).bit).toBeNull();
    expect(sense({ ...sa, vcm: 1.2 }).valid).toBe(false);
    expect(() => dram({ ...d, cl: 0 })).toThrow();
    expect(() => sense({ ...sa, go: -1 })).toThrow();
  });
});
describe("6T four-node solve and geometric margins", () => {
  it("reproduces one-node clamps using independent current roots", () => {
    for (const [r, q] of [
      [2, 0.1468],
      [1, 0.2343],
      [0.5, 0.3381],
    ]) {
      const c = clamped({ ...s, bn: r * s.ax });
      expect(c.read).toBeCloseTo(q, 4);
      expect(c.read).toBeCloseTo(c.read0, 9);
    }
    for (const [rw, q] of [
      [2, 0.2343],
      [1, 0.6],
      [0.5, 0.9657],
    ])
      expect(clamped({ ...s, ax: rw * s.bp }).write.value).toBeCloseTo(q, 4);
    expect(clamped(s).vm).toBeCloseTo(0.533333, 6);
  });
  it("balances all floating nodes and accounts for forced BLs", () => {
    const state = [0.13, 1.12, 1.15, 1.2],
      j = currents(s, state, true);
    const [q, qb, b, bb] = kcl(s, state, true, false);
    expect(Math.abs(q * s.cq + b * s.cbl - j.p1 + j.n1)).toBeLessThan(1e-17);
    expect(Math.abs(qb * s.cq + bb * s.cbl - j.p2 + j.n2)).toBeLessThan(1e-17);
    expect(kcl(s, state, true, true).slice(2)).toEqual([0, 0]);
    const read = sram(s),
      fine = sram(s, 2);
    expect(read.bit).toBe(0);
    expect(read.peak).toBeCloseTo(0.1468, 4);
    expect(read.atClose[2]).toBeLessThan(1.1);
    expect(read.atClose[3]).toBeCloseTo(1.2, 5);
    expect(read.tRead).toBeGreaterThan(0);
    expect(read.tRead * 1e12).toBeCloseTo(fine.tRead * 1e12, 2);
    expect(read.rows.some((r) => r.a1 > 0 && r.n1 > 0)).toBe(true);
  });
  it("requires recovery after WL release, resolves disturbances and leakage", () => {
    const w = { ...s, bit: 1, mode: 1 },
      limit = pulseLimit(w);
    expect(limit.pulse).toBeGreaterThan(0);
    expect(limit.pulse).toBeLessThan(1e-9);
    expect(sram({ ...w, pulse: limit.pulse + 1e-12 }).success).toBe(true);
    expect(sram({ ...w, pulse: limit.lo - 1e-12 }).success).toBe(false);
    expect(sram({ ...w, ax: 1e-6 }).success).toBe(false);
    expect(sram({ ...s, mode: 2, upsetQ: 0.1 }).bit).toBe(0);
    expect(sram({ ...s, mode: 2, upsetQ: 1.1, upsetB: 1.1 }).bit).toBe(1);
    const hold = supplyHold(s, 1e-12);
    expect(hold.valid).toBe(true);
    expect(hold.q).toBeGreaterThan(1.1999);
    expect(hold.current * 1e12).toBeCloseTo(1, 6);
    expect(hold.power * 1e12).toBeCloseTo(1.2, 6);
  });
  it("finds the largest inscribed square against both VTCs, including λ=0", () => {
    for (const lambda of [0, 0.1]) {
      const p = { ...s, lambda },
        h = butterfly(p),
        r = butterfly(p, true),
        fine = butterfly(p, true, 401);
      expect(h.snm).toBeGreaterThan(r.snm);
      expect(r.snm).toBeGreaterThan(0.1);
      expect(r.snm).toBeCloseTo(fine.snm, 5);
      expect(r.error).toBeLessThan(0.001);
      const { x, y, side } = r.boxes[0];
      expect(Math.abs(halfCurrent(p, x, y, true))).toBeLessThan(2e-13);
      expect(Math.abs(halfCurrent(p, y + side, x + side, true))).toBeLessThan(
        2e-13,
      );
    }
    expect(butterfly({ ...s, ax: 1e-2 }, true).snm).toBe(0);
  });
  it("holds Σ(W/L) fixed across a feasible and an infeasible sizing sweep", () => {
    const rows = sweepArea(s);
    expect(rows.length).toBeGreaterThan(5);
    for (const r of rows)
      expect(r.bn / 100e-6 + r.ax / 100e-6 + r.bp / 50e-6).toBeCloseTo(4, 8);
    expect(rows.some((r) => r.possible)).toBe(true);
    expect(sweepArea({ ...s, pulse: 1e-13 }).every((r) => !r.possible)).toBe(
      true,
    );
  });
});
