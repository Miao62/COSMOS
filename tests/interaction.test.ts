import { expect, test } from "vitest";
import { abs, TAU, c } from "../src/spectral/math";
import {
  axis,
  createDesign,
  dragFrequency,
  editingValue,
  nearest,
  onCurve,
  parameter,
  parseEntry,
  record,
  sliderValue,
  start,
  thumb,
  travel,
} from "../src/spectral/interaction";
import { frequencyView } from "../src/spectral/views";
import { initialPatches, init, type Plot } from "../src/spectral/catalog";
test("entry preserves the display unit and accepts alternate SI representations", () => {
  for (const text of ["40", "40fF", "40 fF", ".04 pF", "40e-15", "4E-14 F"])
    expect(parseEntry(text, "F", "fF")).toBe(4e-14);
  expect(parseEntry("10kOhm", "Ω", "Ω")).toBe(10000);
  expect(parseEntry("25uA", "A", "mA")).toBe(0.000025);
  expect(parseEntry("1.2GHz", "Hz", "kHz")).toBe(1.2e9);
  expect(parseEntry("2MHz", "Hz", "kHz")).toBe(2e6);
  expect(parseEntry("2mHz", "Hz", "kHz")).toBe(0.002);
  expect(parseEntry("−3.4", "", "")).toBe(-3.4);
});
test("reject invalid numbers and dimensions", () => {
  for (const s of ["25 V", "", "Inf", "6e", "1.2.3", "5 ns"])
    expect(parseEntry(s, "F", "pF")).toBeNaN();
});
test("editing round trip", () => {
  for (const [v, u] of [
    [0.002, "S"],
    [0.0002, "A"],
    [1e-12, "F"],
    [0, "Ω"],
    [300, "K"],
    [1000, "V/V"],
    [1e-6, "m"],
    [6e-3, "F/m²"],
  ] as const) {
    const e = editingValue(v, u);
    expect(parseEntry(e.draft, u, e.shown)).toBe(v);
  }
});
test("gesture is one undo unit, redo is invalidated by branching", () => {
  let h = start("cs");
  for (let i = 1; i < 25; i++)
    h = record(h, parameter(h.now, "gm", i / 1000)!, 11);
  expect(h.past).toHaveLength(1);
  const prev = travel(h, false);
  expect(prev.now.p.gm).toBe(init("cs").gm);
  expect(travel(prev, true).now.p.gm).toBe(0.024);
  expect(record(prev, createDesign("cs")).future).toHaveLength(0);
});
test("port types retain their last gain and beta independently", () => {
  let d = parameter(createDesign("topology"), "a", 75)!;
  d = parameter(d, "sense", 1)!;
  expect(d.p.a).toBe(0.002);
  d = parameter(d, "b", 8300)!;
  d = parameter(d, "sense", 0)!;
  expect(d.p.a).toBe(75);
  expect(parameter(d, "sense", 1)!.p.b).toBe(8300);
});
test("switching bias entry preserves transconductance", () => {
  const d = parameter(createDesign("mos"), "gm", 0.003)!;
  const b = parameter(d, "bias", 1)!;
  expect(b.p.id).toBeCloseTo(0.0003, 10);
  expect(parameter(b, "bias", 0)!.p.gm).toBeCloseTo(0.003, 10);
});
test("basis switch preserves coefficients after round trip; reject singular change", () => {
  const d = parameter(createDesign("two"), "m21", 3.2)!;
  const back = parameter(parameter(d, "basis", 1)!, "basis", 3)!;
  expect(back.p.m21).toBeCloseTo(3.2);
  const z = parameter(d, "basis", 0)!;
  for (const k of ["m11", "m12", "m21", "m22"]) z.p[k] = 1;
  expect(parameter(z, "basis", 1)).toBeNull();
});
test("matrix slider resolves small conductances and large impedances", () => {
  for (const v of [-1e6, -0.002, 0, 0.0001, 2500, 1e6])
    expect(sliderValue(thumb(v, -1e6, 1e6, 0.00001), -1e6, 1e6, 0.00001)).toBe(
      v,
    );
});
test("complex pair dragging keeps the radial frequency at zero displacement", () => {
  const z = c(-5e3, 20e3);
  expect(dragFrequency(z, 0)).toBeCloseTo(abs(z) / TAU);
  expect(dragFrequency(z, -16)).toBeGreaterThan((10 * abs(z)) / TAU);
});
test("axis lock respects units, reads a reference on its own grid", () => {
  const q: Plot = {
    title: "幅相",
    unit: "dB",
    log: true,
    lines: [],
    x: [10, 100, 1000],
  };
  expect(axis(q)).toBe("Hz");
  expect(axis({ ...q, log: false, xunit: "s" })).not.toBe("Hz");
  expect(onCurve(q, [0, 20, 40], Math.sqrt(1000))).toBeCloseTo(10);
  expect(onCurve(q, [0, 20, 40], 5)).toBeNaN();
  expect(nearest(q.x, 95)).toBe(1);
});
test("selected RC corner appears exactly on the plotted curve", () => {
  const q = frequencyView("rc", init("rc"), initialPatches(), 0);
  const i = nearest(q.plots[0].x, abs(q.roots[0]) / TAU);
  expect(q.plots[0].lines[0].y[i]).toBeCloseTo(-3.01029995664, 9);
});
