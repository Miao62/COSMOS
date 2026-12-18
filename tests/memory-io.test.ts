import { describe, it, expect } from "vitest";
import {
  arrayDefaults,
  cell,
  decode,
  normalTail,
  distribution,
  flash,
  flashAction,
  flashDefaults,
  rom,
  romDefaults,
} from "../src/digital/memory/array";
import {
  pad,
  padDefaults,
  hbm,
  ttl,
  ttlDefaults,
  bus,
  busDefaults,
  bounce,
  bounceDefaults,
  clockTree,
  clockDefaults,
  trimClock,
} from "../src/digital/memory/io";
describe("bitline load and physical encoding", () => {
  it("maps row bits first, writes a single cell, activates one full DRAM row", () => {
    const p = { ...arrayDefaults, row: 1, col: 2 },
      s = decode(p);
    expect(s.addr.binary).toEqual("01 10");
    expect(s.delay).toBeGreaterThan(0);
    expect(s.wl.at(s.delay, 4)).toBeCloseTo(0.5, 8);
    expect(s.cbl * 1e15).toBeCloseTo(180, 8);
    expect(s.develop * 1e9).toBeCloseTo(0.9, 9);
    expect(decode({ ...p, cwire: 280e-15 }).develop * 1e9).toBeCloseTo(1.8, 9);
    expect(decode({ ...p, size: 1 }).delay).toBeGreaterThan(s.delay);
    const changed = { ...p, ...decode(p, 1).updated };
    for (let i = 0; i < 4; i++)
      for (let j = 0; j < 4; j++)
        expect(cell(changed, i, j)).toBe(
          i === 1 && j === 2 ? 0 : cell(p, i, j),
        );
    const shared = decode({ ...p, restore: 0 }, 3);
    expect(Object.keys(shared.updated)).toHaveLength(4);
    const restored = decode({ ...p, ...shared.updated }, 3);
    expect(restored.sensed).toEqual([0, 1, 1, 0]);
    expect(restored.shared[2]).toBeCloseTo(0.606, 9);
    expect(() => decode({ ...p, row: 4 })).toThrow();
  });
  it("decodes NOR and NAND from physical current paths and flags short reads", () => {
    const p = { ...romDefaults, pulse: 50e-9 };
    for (const nand of [0, 1]) {
      const actual = [0, 1, 2, 3].map((row) =>
        rom({ ...p, row, nand })
          .columns.map((v) => v.bit)
          .join(""),
      );
      expect(actual).toEqual(["1010", "0110", "1101", "0001"]);
      const early = rom({ ...p, nand, row: 0, col: 1, pulse: 1e-13 }).selected;
      expect(early.closed).toBe(true);
      expect(early.bit).toBe(1);
      expect(early.ok).toBe(false);
    }
    expect(
      rom({ ...p, nand: 1, row: 0, col: 1, vpass: 0.2 }).selected.closed,
    ).toBe(false);
  });
  it("persists floating-gate charge without power and rejects a blocked NAND string", () => {
    const p = { ...flashDefaults },
      r = flash(p);
    expect(r.shift).toBeCloseTo(0.4, 10);
    expect(r.result).toBe(1);
    let cmd = { ...p, ...flashAction(p, 3) };
    expect(flash(cmd).result).toBeNull();
    cmd = { ...cmd, ...flashAction(cmd, 3) };
    expect(flash(cmd).vt).toBeCloseTo(0.8, 8);
    cmd = { ...cmd, ...flashAction(cmd, 1) };
    expect(flash(cmd).result).toBe(0);
    expect(flash({ ...cmd, ...flashAction(cmd, 0) }).result).toBe(1);
    expect(flash({ ...cmd, nand: 1, vpass: 1 }).blocked).toBe(true);
  });
  it("integrates Gaussian tails across the fixed 1.2 V window", () => {
    expect(normalTail(4)).toBeCloseTo(0.0000316712418331, 10);
    for (let bits = 1; bits <= 4; bits++) {
      const r = distribution(bits, 0.05, 0, 0);
      expect(r.means).toHaveLength(2 ** bits);
      expect(r.thresholds).toHaveLength(2 ** bits - 1);
      expect(r.means[0]).toBeCloseTo(0.4, 8);
      expect(r.means.at(-1)).toBeCloseTo(1.6, 8);
    }
    const m = distribution(2, 0.05, 0, 0);
    expect(m.ser).toBeCloseTo(0.00004750686275, 10);
    expect(distribution(2, 0.05, 0.1, 0).ser).toBeGreaterThan(0.01);
    expect(distribution(2, 0.05, 0.1, 0.1).ser).toBeCloseTo(m.ser, 10);
    expect(() => distribution(2, 0, 0, 0)).toThrow();
  });
});
describe("clock and I/O checks", () => {
  it("tracks input capacitance at both edges of a finite-width pulse", () => {
    const m = pad(padDefaults);
    expect(m.tau * 1e12).toBeCloseTo(2, 8);
    expect(m.rise * 1e12).toBeCloseTo(4.394449, 6);
    expect(m.sample(0).i).toBeCloseTo(0.012, 8);
    expect(m.sample(padDefaults.width).i).toBeCloseTo(-0.012, 8);
    expect(pad({ ...padDefaults, rp: 1e4 }).reached).toBe(false);
  });
  it("uses the correct diode or no clamp; charge is conserved on a floating rail", () => {
    const m = hbm(padDefaults);
    expect(m.clamp).toBeCloseTo(1.9, 8);
    expect(m.initial).toBeCloseTo(1.332, 3);
    expect(m.energy * 1e3).toBeCloseTo(0.2, 9);
    expect(m.tau * 1e9).toBeCloseTo(150, 8);
    expect(m.sample(m.tau).cap).toBeCloseTo(736.959, 2);
    const lo = hbm({ ...padDefaults, initial: -2000 });
    expect(lo.lower).toBe(true);
    expect(lo.clamp).toBe(-0.7);
    expect(lo.initial).toBeLessThan(0);
    const idle = hbm({ ...padDefaults, initial: 1.5 });
    expect(idle.initial).toBe(0);
    expect(idle.sample(1).cap).toBe(1.5);
    const floating = hbm({ ...padDefaults, rail: 1 }).sample(100e-9);
    expect(floating.vdd).toBeGreaterThan(0);
    expect(floating.vdd * 1e-9 + floating.cap * 1e-10).toBeCloseTo(
      2000e-10,
      17,
    );
  });
  it("uses two true slope tangencies for TTL compliance", () => {
    const m = ttl(ttlDefaults);
    expect(m.r).toBeCloseTo(6.5, 10);
    expect(m.ratio).toBeCloseTo(42.25, 8);
    expect(m.width).toBeCloseTo(14.08333, 5);
    expect(m.dc.vm).toBeCloseTo(1.4, 8);
    expect(m.dc.vil).toBeCloseTo(1.06782, 5);
    expect(m.dc.vih).toBeCloseTo(1.47099, 5);
    expect(m.pass).toBe(true);
    expect(ttl({ ...ttlDefaults, high: 1.45 }).pass).toBe(false);
    expect(ttl({ ...ttlDefaults, corner: 3 }).dc.vm).toBeLessThan(
      ttl({ ...ttlDefaults, corner: 4 }).dc.vm,
    );
  });
  it("detects contention, benign shared drive, Z and nonoverlap", () => {
    const p = busDefaults,
      c = bus(p).conflict!;
    expect(c.end).toBeCloseTo(0.8, 10);
    expect(c.sink * 1e3).toBeCloseTo(0.4, 8);
    const same = bus({ ...p, db: 0 });
    expect(same.conflict).toBeUndefined();
    expect(same.sections[0].tau * 1e12).toBeCloseTo(25, 8);
    const z = bus({ ...p, a: 0, b: 0 });
    expect(z.sample(0).tag).toBe("Z");
    expect(z.sample(0).v).toBe(1.2);
    expect(z.sample(50e-9).v).toBeCloseTo(0.441455, 6);
    const off = bus({ ...p, alternate: 1 });
    expect(off.sample((off.aOff + off.bOn) / 2).z).toBe(true);
    expect(bus({ ...p, alternate: 1, gap: 0 }).sections).toHaveLength(2);
    expect(bus({ ...p, alternate: 1, gap: -1e-13 }).conflict).toBeDefined();
  });
  it("sums individual current ramps at the left limit", () => {
    const p = bounceDefaults,
      m = bounce(p);
    expect(m.peak.inductive * 1e3).toBeCloseTo(160, 9);
    expect(m.peak.resistive * 1e3).toBeCloseTo(4, 8);
    expect(m.sample(m.stop).inductive).toBe(0);
    expect(bounce({ ...p, spread: 250e-12 }).peak.total).toBeLessThan(0.025);
    expect(() => bounce({ ...p, l: 0 })).toThrow();
  });
  it("transfers signed clock skew once, budgets added Cin and rejects missing crossings", () => {
    const p = clockDefaults,
      m = clockTree(p);
    expect(m.a.time * 1e12).toBeCloseTo(6.93147, 5);
    expect(m.b.time * 1e12).toBeCloseTo(20.79442, 5);
    expect(m.skew * 1e12).toBeCloseTo(13.86294, 5);
    expect(clockTree({ ...p, common: 1e-9, swap: 1 }).skew * 1e12).toBeCloseTo(
      -13.86294,
      5,
    );
    const trim = clockTree({ ...p, ...trimClock(p) });
    expect(trim.skew * 1e12).toBeCloseTo(0, 8);
    expect(trim.power).toBeGreaterThan(m.power);
    expect(clockTree({ ...p, freq: 100e9 }).a.enough).toBe(false);
    expect(() => clockTree({ ...p, freq: -1 })).toThrow();
  });
});
