import { describe, expect, it } from "vitest";
import {
  sizeDefaults as q,
  bufferDefaults as b,
  sized,
  balanceSize,
  bestChain,
  equalChain,
  evaluateChain,
  ringOscillator,
} from "../src/digital/front/design";

describe("06 · sizing, ring, buffer chain", () => {
  it("changes rise but not fall with frozen CL; detects the preceding gate's cost", () => {
    const one = sized(q),
      frozen = sized({ ...q, ap: 2 }),
      linked = sized({ ...q, ap: 2, linked: 1 });
    expect(one.tplh * 1e12).toBeCloseTo(27.7259, 3);
    expect(frozen.tplh * 1e12).toBeCloseTo(13.86294, 4);
    expect(frozen.tphl).toBe(one.tphl);
    expect(linked.cl * 1e15).toBeCloseTo(11);
    expect(linked.tplh * 1e12).toBeCloseTo(15.24924, 4);
    expect(linked.tphl).toBe(linked.tplh);
    expect(one.previousHL * 1e12).toBeCloseTo(2.77259, 4);
    expect(linked.previousHL * 1e12).toBeCloseTo(4.15888, 4);
    const different = sized({ ...q, prevRiseR: 4e3 });
    expect(different.pathHL).toBe(different.tphl + different.previousLH);
    expect(different.pathLH).toBe(different.tplh + different.previousHL);
  });
  it("searches balance under width and fixed external load constraints", () => {
    const point = balanceSize({ ...q, ap: 3 });
    expect(point.an + point.ap).toBeCloseTo(4, 9);
    expect(point.ap / point.an).toBeCloseTo(2, 9);
    expect(point.balanced).toBe(true);
    expect(balanceSize({ ...q, an: 0.25, ap: 0.25 }).balanced).toBe(false);
  });
  it("requires both a closed odd loop and startup asymmetry", () => {
    const delay = 20.79e-12,
      ring = ringOscillator(5, delay);
    expect(ring.period * 1e12).toBeCloseTo(207.9);
    expect(ring.freq * 1e-9).toBeCloseTo(4.81, 2);
    for (let j = 1; j < 5; j++)
      for (let k = 0; k < 16; k++)
        expect(ring.sample((k + 1) * delay, j + 1)).toBe(
          1 - ring.sample(k * delay, j),
        );
    expect(ringOscillator(4, delay).freq).toBeNaN();
    expect(ringOscillator(5, delay, false).freq).toBeNaN();
    expect(ringOscillator(5, delay, true, true).freq).toBeNaN();
  });
  it("optimizes equal stage effort across all legal stage counts", () => {
    expect(equalChain(b, 3).normalized).toBeCloseTo(22.04881, 4);
    expect(equalChain(b, 5).normalized).toBeCloseTo(20.15717, 4);
    const opt = bestChain(b).best;
    expect(opt.n).toBe(4);
    expect(opt.normalized).toBeCloseTo(20, 10);
    expect(opt.delay * 1e12).toBeCloseTo(200);
    expect(opt.stages.map((s) => Math.round(s.c * 1e15))).toEqual([
      2, 8, 32, 128,
    ]);
    expect(bestChain({ ...b, p: 0 }).best.n).toBe(6);
    expect(bestChain(b, { polarity: 2 }).best.n).toBe(5);
    expect(bestChain(b, { polarity: 1, minN: 5 }).best.n).toBe(6);
    expect(bestChain(b, { polarity: 2, minN: 12 }).best).toBeUndefined();
  });
  it("manual edits affect the previous stage too", () => {
    const e = evaluateChain(b, [b.c1, 16e-15, 32e-15, 128e-15]);
    expect(e.stages.map((s) => s.effort)).toEqual([8, 2, 4, 4]);
    expect(e.normalized).toBeCloseTo(22);
    const opt = bestChain(b, { maxCap: 32e-15 });
    expect(opt.best.capped).toBe(true);
    expect(opt.best.stages.every((s) => s.c <= 32e-15)).toBe(true);
    expect(bestChain(b, { maxCap: 1e-15 }).best).toBeUndefined();
  });
  it("rejects invalid stages and loads", () => {
    expect(() => equalChain(b, 0)).toThrow();
    expect(() => equalChain({ ...b, load: 0 }, 4)).toThrow();
    expect(() => evaluateChain(b, [b.c1, 0])).toThrow();
    expect(() => ringOscillator(5, -1)).toThrow();
    expect(() => sized({ ...q, an: 0 })).toThrow();
  });
});
