import { describe, expect, it } from "vitest";
import {
  coupled,
  defaultWire as w,
  elmoreTerms,
  ladder,
  metalLine,
  repeater,
  scaleLength,
  scanRepeaters,
  wireDelay,
} from "../src/digital/front/wire";

describe("06 · segmented line and repeater", () => {
  it("computes the first moment separately from measured delay", () => {
    const four = wireDelay(w);
    expect(four.elmore * 1e12).toBeCloseTo(190, 10);
    expect(four.lumped * 1e12).toBeCloseTo(250, 10);
    expect(four.lumped50 * 1e12).toBeCloseTo(173.2868, 4);
    expect(four.near50).toBe(0);
    expect(four.far50).toBeGreaterThan(four.near50);
    expect(four.far50).toBeLessThan(four.lumped50);
    expect(four.far50 / four.elmore).not.toBeCloseTo(Math.LN2, 2);
    const one = wireDelay(w, 1);
    expect(one.far50 * 1e12).toBeCloseTo(one.lumped50 * 1e12, 9);
    const terms = elmoreTerms(w, 4).terms;
    expect(terms.map((t) => Math.round(t.downstream * 1e15))).toEqual([
      50, 50, 40, 30, 20,
    ]);
    expect(terms.reduce((s, t) => s + t.delay, 0) * 1e12).toBeCloseTo(190, 10);
  });
  it("converges toward the uniform line limit", () => {
    const v = { ...w, rd: 0, rx: 0 };
    const samples = [1, 2, 4, 8, 16, 32, 64].map(
      (k) => wireDelay(v, k).far50 / (w.rw * w.cw),
    );
    expect(samples[samples.length - 1]).toBeCloseTo(0.38, 2);
    for (let i = 1; i < samples.length; i++)
      expect(samples[i]).toBeLessThan(samples[i - 1]);
  });
  it.each([0, 2e-15])("satisfies simultaneous KCL with Cd=%s", (cd) => {
    const p = { ...w, cd };
    const n = 8;
    const { at, crossing } = ladder(p, n);
    expect(at(crossing(n), n)).toBeCloseTo(0.5, 10);
    for (const t of [0, 4e-12, 24e-12, 55e-12, 1e-10, 9e-10]) {
      for (let i = 0; i <= n; i++) {
        const left =
          i === 0
            ? (1 - at(t, i)) / p.rd
            : ((at(t, i - 1) - at(t, i)) * n) / p.rw;
        const right = i === n ? 0 : ((at(t, i) - at(t, i + 1)) * n) / p.rw;
        const ic =
          at(t, i, true) * (i === 0 ? cd : p.cw / n + (i === n ? p.rx : 0));
        expect(Math.abs(left - right - ic)).toBeLessThan(1e-12);
      }
    }
  });
  it("only the wire's own RC scales quadratically", () => {
    const a = scaleLength(w, 1),
      b = scaleLength(w, 3);
    expect(b.load / a.load).toBeCloseTo(3);
    expect(b.self / a.self).toBeCloseTo(9);
    expect((b.driver - w.rd * w.rx) / (a.driver - w.rd * w.rx)).toBeCloseTo(3);
    expect(b.far50 / a.far50).toBeLessThan(9);
  });
  it("keeps the plate, edge and coupled capacitances separate", () => {
    const q = metalLine({
      rho: 2e-8,
      w: 1e-7,
      t: 2e-7,
      l: 0.004,
      d: 4e-7,
      eps: 3e-11,
      fringe: 2.5e-12,
      coupling: 4e-12,
    });
    expect(q.rw).toBeCloseTo(4e3, 8);
    expect(q.plate * 1e15).toBeCloseTo(30, 10);
    expect(q.edge * 1e15).toBeCloseTo(10, 10);
    for (const [direction, fF] of [
      [1, 40],
      [0, 56],
      [-1, 72],
    ])
      expect(coupled(q.cw, q.cc, direction) * 1e15).toBeCloseTo(fF, 10);
  });
  it("preserves total length, charges every Cin/Cd, reports infeasible budgets", () => {
    const p = {
      ...w,
      cin: 2e-15,
      bufferC: 1e-15,
      bufferR: 1e3,
      vdd: 1.2,
      freq: 1e9,
    };
    const a = repeater(p, 1, 2);
    expect(a.delay * 1e12).toBeCloseTo(wireDelay(w).far50 * 1e12);
    const b = repeater(p, 4, 2);
    expect(b.inverted).toBe(true);
    expect(b.first.rw * 4).toEqual(w.rw);
    expect(b.middle.cw * 4).toEqual(w.cw);
    expect(b.capacitance * 1e15).toBeCloseTo(68);
    expect(b.power * 1e6).toBeCloseTo(97.92);
    expect(scanRepeaters(p, 4, 1e-13, 1e-9).best).toBeUndefined();
    const ok = scanRepeaters(p, 4, 1e-9, 1e-3);
    expect(ok.best.m).toBe(1);
  });
  it("rejects numerically invalid models", () => {
    expect(() => wireDelay({ ...w, rx: -1 })).toThrow();
    expect(() => wireDelay({ ...w, rw: 0 })).toThrow();
    expect(() => wireDelay({ ...w, cw: 0 })).toThrow();
    expect(() => wireDelay(w, 0)).toThrow();
    expect(() => wireDelay(w, 2.5)).toThrow();
  });
});
