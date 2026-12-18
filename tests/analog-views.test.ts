import { describe, expect, it } from "vitest";
import {
  extent,
  traceGroups,
  verticalGrid,
  linearTicks,
  logCell,
} from "../src/components/Experiment/curves";

describe("Analog graph scales", () => {
  it("fits only the selected small signal, with no artificial volt-scale floor", () => {
    const error = [1.2e-14, 1.4e-14, 1.201e-14, NaN];
    expect(extent([[3, -4], error])).toEqual({ lo: -4, hi: 3 });
    expect(extent([error])).toEqual({ lo: 1.2e-14, hi: 1.4e-14 });
    expect(extent([error], true)).toEqual({ lo: 0, hi: 1.4e-14 });
  });
  it("keeps a flat mirror current visible and an ideal CMRR separate from 0 dB", () => {
    expect(extent([[100, 100, 100]])).toEqual({ lo: 95, hi: 105 });
    expect(extent([[-Infinity, Infinity, NaN]])).toBeNull();
    expect(extent([[0, 0]])).toEqual({ lo: -1, hi: 1 });
    const flat = extent([[1e-22, 1e-22]])!;
    expect(flat.hi).toBeLessThan(2e-22);
    expect(flat.lo).toBeLessThan(1e-22);
  });
  it("keeps ticks distinct despite a very small span and an SI prefix", () => {
    for (const [lo, hi, divisor] of [
      [20, 20.000001, 1],
      [-1.1e-15, -1.099999e-15, 1e-15],
      [8e9, 8.000001e9, 1e9],
      [-1e-8, 1e-8, 1],
    ]) {
      const ticks = verticalGrid(lo, hi, 120, divisor);
      expect(new Set(ticks.map((t) => t.text)).size).toBe(ticks.length);
      for (const t of ticks)
        expect(Math.abs(Number(t.text) * divisor - t.value)).toBeLessThan(
          (hi - lo) * 0.01,
        );
    }
  });
  it("evenly spaces a linear power axis despite logarithmically sampled values", () => {
    const ticks = linearTicks(36e-6, 3.6e-3, 405);
    expect(ticks.length).toBeGreaterThan(1);
    for (const [j, v] of ticks.slice(1).entries()) {
      expect(((v - ticks[j]) / (3.6e-3 - 36e-6)) * 405).toBeGreaterThanOrEqual(
        87,
      );
    }
    expect(linearTicks(-1, 1, 500)).toContain(0);
  });
  it("locates a continuous operating point on a log map, without snapping off-screen points", () => {
    const grid = [100, 1000, 10000];
    expect(logCell(10, grid)).toBeNull();
    expect(logCell(Infinity, grid)).toBeNull();
    expect(logCell(100, grid, true)?.index).toBe(2);
    const a = logCell(10 ** 3.25, grid)!;
    expect(a.index).toBe(1);
    expect(a.percent).toBeCloseTo(75);
    expect(logCell(10 ** 3.25, grid, true)?.percent).toBeCloseTo(25);
  });
  it("limits the number of grid lines in short panes", () => {
    expect(verticalGrid(0, 1, 27)).toHaveLength(2);
    expect(verticalGrid(0, 1, 53)).toHaveLength(3);
    expect(verticalGrid(-1, 1, 112)[2]).toEqual({ text: "0", value: 0 });
  });
});

describe("Legend correspondence", () => {
  const lines = (...names: string[]) => names.map((name) => ({ name }));
  it("preserves phase with its magnitude and color", () => {
    const bode = lines("精确", "Miller", "主极点");
    const { primary, secondary, labels } = traceGroups(bode, bode);
    expect(primary).toEqual(secondary);
    expect(labels).toEqual(["精确", "Miller", "主极点"]);
  });
  it("keeps a different lower quantity selectable, even if both panes have one line", () => {
    expect(traceGroups(lines("CMRR"), lines("|Zss|"))).toEqual({
      labels: ["CMRR", "|Zss|"],
      primary: [0],
      secondary: [1],
    });
    expect(
      traceGroups(lines("闭环", "开环"), lines("局部增益")).secondary,
    ).toEqual([2]);
  });
  it("keeps the two open-loop test-port currents separate", () => {
    const g = traceGroups(lines("Iin", "开环"), lines("Iout", "开环"));
    expect(g.secondary).toEqual([2, 3]);
    expect(new Set(g.labels).size).toBe(4);
  });
});
