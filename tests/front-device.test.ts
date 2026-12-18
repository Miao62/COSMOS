import { describe, expect, it } from "vitest";
import { validateCircuit } from "../src/digital/mos";
import {
  deviceDefaults as d,
  deviceCircuit,
  devicePoint,
  equivalentSwitch,
  offLeak,
  scaleDevice,
  transferPoint,
  transferWave,
  unitCost,
} from "../src/digital/front/device";

describe("01 · digital switch", () => {
  it.each([
    [0, 0, "triode"],
    [0.1, 15, "triode"],
    [0.8, 64, "saturation"],
    [1.2, 64, "saturation"],
  ])("Vds=%s", (vds, ua, region) => {
    for (const pmos of [0, 1]) {
      const q = devicePoint({ ...d, pmos, vds });
      expect(q.beta).toBeCloseTo(0.0002, 10);
      expect(q.i * 1e6).toBeCloseTo(ua, 10);
      expect(q.region).toEqual(region);
      expect(q.s).toBe(pmos ? 1.2 : 0);
      expect(q.d).toBeCloseTo(pmos ? 1.2 - vds : vds, 10);
    }
  });
  it("resolves local slope, chord and zero-bias limits", () => {
    const q = devicePoint(d),
      zero = devicePoint({ ...d, vds: 0 });
    expect(q.chord).toBeCloseTo(6666.666667, 5);
    expect(q.tangent).toBeCloseTo(7142.857143, 5);
    expect(zero.chord).toBeCloseTo(6250, 7);
    expect(zero.tangent).toBeCloseTo(6250, 7);
    expect(devicePoint({ ...d, vgs: 0.4 }).i).toBe(0);
    expect(devicePoint({ ...d, vds: 1.2 }).tangent).toBe(Infinity);
    expect(validateCircuit(deviceCircuit(d))).toEqual([]);
  });
  it("applies CLM only beyond the continuous joining voltage", () => {
    const q = devicePoint({ ...d, vds: 1.2, lambda: 0.1 });
    expect(q.i * 1e6).toBeCloseTo(66.56, 10);
    expect(q.gds * 1e6).toBeCloseTo(6.4, 9);
    expect(devicePoint({ ...d, vds: 0.8, lambda: 0.1 }).i * 1e6).toBeCloseTo(
      64,
    );
    expect(
      devicePoint({ ...d, pmos: 1, vsb: 0.4, gamma: 0.4 }).vth,
    ).toBeCloseTo(0.49016, 5);
    expect(devicePoint({ ...d, vds: 1.2, vcrit: 0.3 }).i * 1e6).toBeCloseTo(
      39,
      10,
    );
  });
  it("keeps the weak-inversion and equivalent-RC models independent", () => {
    const a = offLeak(0, 1.2, 0),
      b = offLeak(0, 1.2, -0.06);
    expect(a.current * 1e9).toBeCloseTo(1, 9);
    expect(b.current / a.current).toBeCloseTo(4.7, 1);
    expect(offLeak(0, 0, 0).current).toBe(0);
    expect(
      equivalentSwitch(0.5, true, 1e4, 1e-15, 0.5e-15).i * 1e6,
    ).toBeCloseTo(50);
    expect(equivalentSwitch(0.5, false, 1e4, 1e-15, 0.5e-15).i).toBe(0);
  });
  it("holds gate and substrate fixed when the source side changes", () => {
    const p = { ...d, bn: 2e-4, cl: 10e-15 },
      high = transferPoint(p, 1.2, 0.8),
      low = transferPoint(p, 0, 1.2);
    expect(high.sourceName).toBe("X");
    expect(high.end).toBeCloseTo(0.8, 9);
    expect(high.i).toBe(0);
    expect(low.sourceName).toBe("A");
    expect(low.vsb).toBe(0);
    expect(low.i * 1e6).toBeCloseTo(-64, 10);
    expect(transferPoint({ ...p, gamma: 0.4 }, 1.2, 0).end).toBeLessThan(0.8);
    expect(transferPoint(p, 1.2, 1).end).toBe(1);
  });
  it("integrates charging against the closed form with the source at X", () => {
    const p = { ...d, bn: 2e-4, cl: 10e-15 },
      u = p.vdd - p.vt;
    const wave = transferWave(p, p.vdd, 0);
    for (const { t, x } of wave) {
      expect(x).toBeCloseTo(u - u / (1 + (p.bn * u * t) / (2 * p.cl)), 6);
    }
    expect(wave.at(-1)?.x).toBeCloseTo(0.99 * u, 10);
    const down = transferWave(p, 0, p.vdd);
    for (let k = 1; k < down.length; k++) {
      expect(down[k].x).toBeLessThan(down[k - 1].x);
      expect(down[k].t).toBeGreaterThan(down[k - 1].t);
    }
    expect(down.at(-1)?.x).toBeCloseTo(0.01 * p.vdd, 9);
    expect(
      transferWave(p, 1.2, 1.1).every((row) => row.x === 1.1 && row.i === 0),
    ).toBe(true);
  });
  it("couples both parasitics and resistance to width", () => {
    const a = devicePoint(d),
      b = devicePoint({ ...d, wn: 2 });
    expect(b.cin / a.cin).toBe(2);
    expect(b.cd / a.cd).toBe(2);
    expect(b.beta / a.beta).toBe(2);
    expect(b.ron / a.ron).toBe(0.5);
  });
  it("distinguishes constant-field and fixed-voltage scaling", () => {
    const a = scaleDevice(1),
      b = scaleDevice(2),
      c = scaleDevice(2, true);
    expect(b.c * 1e15).toBeCloseTo(5);
    expect(b.v).toBe(0.6);
    expect(b.delay * 1e12).toBeCloseTo(10);
    expect(b.area).toBe(0.25);
    expect(b.density).toBe(4);
    expect(a.energy * 1e15).toBeCloseTo(14.4);
    expect(b.energy * 1e15).toBeCloseTo(1.8);
    expect(c.delay).toBeNaN();
    expect(c.energy * 1e15).toBeCloseTo(7.2);
  });
  it("accounts for clustered defects and whole dies, independent of the electrical scaling law", () => {
    expect(unitCost(2, 1200, 100, 0)).toEqual({
      dieCount: 400,
      yieldRate: 1,
      good: 400,
      cost: 3,
    });
    const b = unitCost(1, 1200, 100, 0.5),
      k = unitCost(1.25, 1200, 100, 0.5);
    expect(b.yieldRate).toBeCloseTo((1 + 0.5 / 3) ** -3, 10);
    expect(k.dieCount).toBe(156);
    expect(k.yieldRate).toBeGreaterThan(b.yieldRate);
    expect(k.cost).toBeLessThan(b.cost);
    expect(() => unitCost(1, 1200, 1.5, 0)).toThrow();
    expect(() => unitCost(1, 1200, 100, -1)).toThrow();
  });
  it("rejects forward body bias and invalid ranges", () => {
    expect(() => devicePoint({ ...d, vsb: -0.2 })).toThrow();
    expect(() => devicePoint({ ...d, vgs: 1.3 })).toThrow();
    expect(() => devicePoint({ ...d, wn: 40 })).toThrow();
    expect(() => scaleDevice(0)).toThrow();
  });
});
