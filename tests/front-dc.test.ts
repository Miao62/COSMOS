import { describe, expect, it } from "vitest";
import {
  branches,
  cascade,
  cmosDC,
  cmosVTC,
  defaultCMOS as c,
  enhancementCeiling,
  inverterBudget,
  inverterCircuit,
  inverterDC,
  inverterVTC,
  ratioForVM,
  ratioDesign,
  retain,
  sweepVTC,
} from "../src/digital/front/dc";
import { validateCircuit } from "../src/digital/mos";

describe("05 · four pull-ups and DC points", () => {
  it("checks both margins and the worse rail power independently of the probe", () => {
    const limits = { minLow: 0.3, minHigh: 0.3, maxPower: 150e-6 };
    const poor = inverterBudget({ ...c, topo: 0, r: 1e4 }, limits);
    expect(poor.worstPower * 1e6).toBeCloseTo(224.165, 2);
    expect(poor.ok).toBe(false);
    const improved = inverterBudget({ ...c, topo: 0, r: 2e4 }, limits);
    expect(improved.ok).toBe(true);
    expect(improved.worstPower * 1e6).toBeCloseTo(135, 8);
    expect(inverterBudget(c, { ...limits, maxPower: 0 }).ok).toBe(true);
    const high = inverterBudget(
      { ...c, gl: 0.00001 },
      { ...limits, maxPower: 0 },
    );
    expect(high.ph).toBeGreaterThan(high.pl);
    expect(high.ok).toBe(false);
    expect(
      inverterBudget(c, { ...limits, minLow: 0.775, minHigh: 0.775 }).ok,
    ).toBe(true);
    expect(
      inverterBudget(
        c,
        { ...limits, minLow: 0.7, minHigh: 0.7 },
        inverterVTC(c, true),
      ).failures,
    ).toHaveLength(2);
    expect(() => inverterBudget(c, { ...limits, maxPower: -1 })).toThrow();
  });
  it.each([
    [10000, 0.5546375953, 224.165, 69.3147],
    [20000, 0.3, 135, 138.629],
  ])("R=%s Ω: DC and separate zero-to-half charge", (r, vol, power, delay) => {
    const p = { ...c, r, topo: 0 };
    const result = inverterVTC(p);
    expect(result.endLow).toBeCloseTo(vol, 7);
    expect(((c.vdd * (c.vdd - result.endLow)) / r) * 1e6).toBeCloseTo(power, 2);
    expect(Math.LN2 * r * 1e-14 * 1e12).toBeCloseTo(delay, 3);
    expect(result.endHigh).toBe(c.vdd);
  });
  it("checks actual -1 tangents on the loaded VTC, and rejects invalid solutions", () => {
    const m = inverterVTC({ ...c, topo: 0, r: 20000 });
    expect(m.valid).toBe(true);
    expect(m.vil).toBeCloseTo(0.65, 10);
    expect(m.vih).toBeCloseTo(1.2454451, 6);
    expect(m.nml).toBeCloseTo(0.35, 9);
    expect(m.nmh).toBeCloseTo(0.5545549, 6);
    const p = { ...c, topo: 0, r: 1000 };
    const poor = inverterVTC(p);
    expect(poor.valid).toBe(false);
    expect(poor.endLow).toBeCloseTo(1.604, 10);
    expect(branches(p, p.vdd, poor.endLow).n.region).toEqual("saturation");
  });
  it("diode load's high endpoint is reached from below only", () => {
    const p = { ...c, topo: 1, bp: 50e-6 };
    expect(inverterVTC(p).endHigh).toBeCloseTo(1.4, 10);
    const elevated = inverterDC({ ...p, gamma: 0.4 }, 0);
    const high = elevated.lo;
    expect(high).toBeLessThan(1.4);
    expect(high).toBeCloseTo(
      1.8 - 0.4 - 0.4 * (Math.sqrt(0.6 + high) - Math.sqrt(0.6)),
      10,
    );
    expect(enhancementCeiling({ ...p, gamma: 0.4 })).toBe(high);
    expect(elevated.hi).toBe(1.8);
    expect(retain(elevated, 1.7)).toBe(1.7);
    expect(retain(elevated, 0)).toBe(high);
  });
  it.each([
    [50e-6, 0.18756, 88.2],
    [25e-6, 0.09042, 44.1],
  ])("pseudo-NMOS βp=%s", (bp, vol, power) => {
    const p = { ...c, topo: 2, bp };
    const point = inverterDC(p, c.vdd);
    expect(point.value).toBeCloseTo(vol, 5);
    const b = branches(p, c.vdd, point.value);
    expect(b.ip * c.vdd * 1e6).toBeCloseTo(power, 10);
    expect(b.up?.region).toBe("saturation");
    expect(b.net).toBeCloseTo(0, 15);
  });
  it("changes operating region when the pull-up wins", () => {
    const p = { ...c, bp: 2e-3, topo: 2 };
    const r = inverterDC(p, c.vdd);
    expect(r.value).toBeGreaterThan(1.4);
    expect(branches(p, c.vdd, r.value).up?.region).toBe("triode");
    expect(inverterVTC(p).valid).toBe(false);
  });
  it("CMOS plateau is a real vertical segment", () => {
    const m = cmosVTC(c);
    expect(m.valid).toBe(true);
    for (const [actual, expected] of [
      [m.vm, 0.9],
      [m.vil, 0.775],
      [m.vih, 1.025],
      [m.yIL, 1.675],
      [m.yIH, 0.125],
      [m.nml, 0.775],
      [m.nmh, 0.775],
    ])
      expect(actual).toBeCloseTo(expected, 10);
    const point = cmosDC(c, 0.9);
    expect(point.unique).toBe(false);
    expect(point.lo).toBeCloseTo(0.5, 12);
    expect(point.hi).toBeCloseTo(1.3, 12);
    const curve = sweepVTC(c);
    const samples = curve.y.filter((_, i) => curve.x[i] === m.vm);
    expect(samples).toHaveLength(2);
    expect(samples[0]).toBeCloseTo(1.3, 10);
    expect(samples[1]).toBeCloseTo(0.5, 10);
    expect(cmosVTC(c, true).nml).toBeCloseTo(0.65, 10);
    expect(cmosVTC(c, true).nmh).toBeCloseTo(0.65, 10);
    expect(cmosVTC({ ...c, bp: 50e-6 }).vm).toBeCloseTo(0.7333333, 7);
    expect(ratioDesign(c, 0.9, 2.5).widthRatio).toBeCloseTo(2.5);
    expect(ratioForVM(c, 1.4)).toBeNaN();
    expect(ratioForVM(c, 0.4)).toBeNaN();
  });
  it("distinguishes indeterminate input levels from a definite cascade error", () => {
    expect(cascade(c, 0, 0.6).level).toBe("0");
    expect(cascade(c, 0, 0.8).level).toBe("X");
    expect(cascade(c, 0, 0.8).correct).toBe(true);
    expect(cascade(c, 0, 1.2).correct).toBe(false);
    expect(cascade(c, 1.8, 0.3).level).toBe("越轨");
  });
  it("reports a floating rail-to-rail interval and invalid margins below threshold sum", () => {
    const p = { ...c, vdd: 0.8, vt: 0.55, vtp: 0.6 };
    expect(cmosDC(p, 0.45)).toMatchObject({
      unique: false,
      lo: 0,
      hi: 0.8,
      kind: "floating",
    });
    expect(cmosVTC(p).valid).toBe(false);
    expect(cmosVTC(p).nml).toBeNaN();
    expect(cmosDC({ ...c, lambda: 0.1 }, 0.9).unique).toBe(true);
    const a = { ...c, cl: 1e-15 },
      b = { ...c, cl: 2e-13 };
    expect(cmosVTC(a)).toEqual(cmosVTC(b));
    expect(inverterVTC({ ...c, gl: 1e-5 }).vm).toBeLessThan(0.9);
  });
  it("uses body and geometry, preserves network IDs and checks the bracket", () => {
    for (const topo of [0, 1, 2, 3]) {
      const p = {
        ...c,
        topo,
        gamma: 0.4,
        vbn: 0.3,
        bpBias: 0.2,
        lambda: 0.1,
        gl: 1e-6,
      };
      expect(validateCircuit(inverterCircuit(p, 0, 1.2, 1e-14, 1, 2))).toEqual(
        [],
      );
      for (let k = 0; k <= 26; k++) {
        const x = p.vdd * (k / 26);
        const r = inverterDC(p, x);
        expect(r.valid).toBe(true);
        expect(Math.abs(branches(p, x, r.value).net)).toBeLessThan(2e-15);
      }
    }
    expect(() => inverterDC({ ...c, topo: 0, r: -1 }, 0)).toThrow();
    expect(() => cmosDC(c, 1.9)).toThrow();
    expect(() => cmosVTC({ ...c, bn: 0 })).toThrow();
  });
});
