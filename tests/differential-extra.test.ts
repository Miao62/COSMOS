import { it, expect } from "vitest";
import {
  defaultDiffDesign as make,
  analyzeDifferential as analyze,
  operatingPoint,
} from "../src/differential/solver";
import { stimulus } from "../src/differential/stimulus";
import { sweepTailFrequencyResponse } from "../src/differential/mna2x2";
import {
  buildComparePresets,
  compareDiffDesigns,
} from "../src/differential/compare";
it("uses actual DC imbalance for VTH and sizing, and cancels the output at Vos", () => {
  const d = make("mismatch");
  d.values.deltaVthMv = 20;
  d.values.deltaWlPct = -4;
  const a = analyze(d);
  expect(a.point.id1).toBeLessThan(a.point.id2);
  expect(operatingPoint(d, a.eff, a.dcZeroDm.vOsIn).vod).toBeCloseTo(0, 10);
  expect(a.dcZeroDm.vOsOut).toBeCloseTo(a.point.vod, 10);
});
it("keeps bridge midpoint continuous through either cut-off", () => {
  const d = make("degenerated");
  d.degenTopo = "split-tail";
  const a = analyze(d);
  for (const sign of [-1, 1]) {
    const x = sign * a.linear.vdiffMaxFull;
    expect(operatingPoint(d, a.eff, x - sign * 1e-7).vp).toBeCloseTo(
      operatingPoint(d, a.eff, x + sign * 1e-7).vp,
      5,
    );
  }
});
it("checks implicit steering derivative and 1,5,10 percent thresholds", () => {
  for (const d of [make(), make("degenerated")]) {
    const { linear: l, eff: e } = analyze(d),
      f = (x: number) => operatingPoint(d, e, x);
    for (const [x, p] of [
      [l.vdiff1Pct, 0.01],
      [l.vdiff5Pct, 0.05],
      [l.vdiff10Pct, 0.1],
    ]) {
      expect(f(x).gmLarge / f(0).gmLarge).toBeCloseTo(1 - p, 9);
      expect((f(x + 1e-6).idiff - f(x - 1e-6).idiff) / 2e-6).toBeCloseTo(
        f(x).gmLarge,
        9,
      );
    }
  }
});
it("Gm and the differentiated Gilbert transfer agree at zero control", () => {
  const d = make("gilbert");
  d.values.gilbertVctrl = 1e-6;
  const g = analyze(d).gilbert;
  expect(g.avNet / 1e-6).toBeCloseTo(g.kMultApprox, 6);
});
it("removes correlated output pickup but preserves independent noise", () => {
  const d = make("signals");
  d.interference = "output";
  const a = analyze(d);
  expect(stimulus(d, a, 0.31).residual).toBeCloseTo(0, 12);
  d.values.randNoiseAmp = 0.02;
  expect(Math.abs(stimulus(d, a, 0.31).residual)).toBeGreaterThan(1e-6);
});
it("tests the hybrid endpoint and rechecks compliance under a load change", () => {
  const d = make("active-load");
  d.values.alpha = 1;
  expect(analyze(d).eff.gmPDiode).toBe(0);
  expect(Number.isFinite(analyze(d).matrix.aDmDm)).toBe(true);
  d.values.vBias = 1.7;
  expect(analyze(d).icmr.allSaturated).toBe(false);
  d.load = "resistor";
  expect(analyze(d).icmr.allSaturated).toBe(true);
});
it("retains ideal CMRR at all frequencies and allows CP=0", () => {
  const d = make("frequency");
  d.patches.mismatch = false;
  d.values.cp = 0;
  const v = sweepTailFrequencyResponse(d, analyze(d).eff);
  expect(
    v.every((s) => s.cmrrDb === Infinity && s.zssMag === d.values.rss),
  ).toBe(true);
});
it("evaluates both comparison frequencies", () => {
  const { a, b } = buildComparePresets()[7];
  const row = compareDiffDesigns(a, b).rows.find((r) => r.key === "cmrr")!;
  expect(row.aText).not.toBe(row.bText);
});
it("returns exactly the two saturation boundaries, then checks both actual gate voltages", () => {
  const d = make("icmr");
  const h = analyze(d).icmr;
  for (const n of [h.vcmMinZeroDm, h.vcmMaxZeroDm]) {
    d.values.vcm = n;
    expect(analyze(d).icmr.allSaturated).toBe(true);
  }
  d.values.vdiff = 0.2;
  expect(analyze(d).icmr.allSaturated).toBe(false);
});
