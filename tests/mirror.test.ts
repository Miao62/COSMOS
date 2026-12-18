import { it, expect } from "vitest";
import {
  design,
  solveMirror,
  output,
  diode,
  ratio,
  deviceOf,
  reference,
  setRatio,
  isolation,
} from "../src/mirror/model";
import { otaDC, otaLinear, differentialBias } from "../src/mirror/ota";
import { analyzeDifferential } from "../src/differential/solver";
it.each([false, true])(
  "copies the magnitude and uses the correct drain polarity PMOS=%s",
  (pmos) => {
    const d = { ...design(), pmos };
    const { o } = solveMirror(d);
    expect(o.i).toBeCloseTo(d.ref, 12);
    expect(o.m2.id).toBeCloseTo(pmos ? -d.ref : d.ref, 12);
  },
);
it("sums branch supply power without drawing gate current", () => {
  const d = design("distribution"),
    a = solveMirror(d);
  expect(a.r.bottom.current).toBeCloseTo(d.ref, 12);
  expect(a.power).toBeCloseTo(
    d.vdd * d.ref * (1 + d.branches.reduce((a, x) => a + x, 0)),
    10,
  );
});
it("links direct geometry and unit counts", () => {
  const d = design("scaling");
  expect(ratio(d)).toBe(2.5);
  expect(solveMirror(d).o.i).toBeCloseTo(2.5 * d.ref, 12);
  d.series = 2;
  expect(ratio(d)).toBe(1.25);
  expect(solveMirror(setRatio(d, 3)).o.i).toBeCloseTo(3 * d.ref, 12);
});
it("re-solves the gate with lambda and cancels CLM at equal drains", () => {
  const d = { ...design(), clm: true },
    m = solveMirror(d);
  expect(m.r.gate).toBeLessThan(0.6);
  expect(output(d, m.r, m.r.x).eps).toBeCloseTo(0, 9);
  expect(m.o.eps).toBeCloseTo(
    (d.lambda * (d.out - m.r.x)) / (1 + d.lambda * m.r.x),
    10,
  );
  expect(m.o.rout).toBeCloseTo(m.rt, 2);
});
it("respects PVT vs mismatch", () => {
  const d = design(),
    a = solveMirror(d);
  d.vt -= 0.05;
  expect(solveMirror(d).fixed.current / a.fixed.current).toBeCloseTo(1.5625, 9);
  expect(solveMirror(d).o.eps).toBeCloseTo(0, 12);
  d.mis = true;
  d.dv = 0.025;
  expect(solveMirror(d).o.eps).toBeLessThan(0);
});
it.each([
  ["basic", 0.2],
  ["cascode", 0.8],
  ["wide", 0.4],
] as const)("ideal compliance %s", (id, expected) => {
  const d = { ...design(id), clm: false },
    a = solveMirror(d);
  expect(a.min).toBeCloseTo(expected, 7);
  expect(a.o.i).toBeCloseTo(d.ref, 10);
  expect(output(d, a.r, expected - 0.04).valid).toBe(false);
  if (id !== "basic") expect(a.r.x).toBeCloseTo(a.o.y, 8);
});
it("rejects invalid gate bias and insufficient supply", () => {
  const d = design("generator");
  d.scale = 0.001;
  expect(reference(d).errors.length).toBeGreaterThan(0);
  expect(
    reference({ ...design("cascode"), vdd: 0.7 }).errors.length,
  ).toBeGreaterThan(0);
});
it("scales bias voltage and implements the series self-bias", () => {
  const d = design("generator"),
    m = solveMirror(d);
  expect(diode({ ...deviceOf(d), width: d.w / 4 }, d.ref) - d.vt).toBeCloseTo(
    0.4,
    9,
  );
  expect(m.r.bias).toBeCloseTo(0.8, 8);
  d.bias = "resistor";
  const r = reference(d);
  expect(r.bias - r.gate).toBeCloseTo(d.ref * d.res, 10);
  expect(r.x).toBeCloseTo(0.2, 7);
});
it("matches the exact cascode expression and local shielding derivatives", () => {
  const d = design("cascode");
  d.body = true;
  const a = solveMirror(d),
    m = a.o.m3!,
    r = a.o.m2.ro;
  expect(a.o.rout).toBeCloseTo(r + m.ro + (m.gm + m.gmb) * r * m.ro, 5);
  const delta = output(d, a.r, 1.001).y - output(d, a.r, 0.999).y;
  expect(delta / 0.002).toBeCloseTo(a.o.shield, 6);
  expect(a.o.rout).toBeGreaterThan(
    solveMirror({ ...d, circuit: "basic" }).o.rout * 20,
  );
  expect(Math.abs(a.o.rout / a.rt - 1)).toBeLessThan(0.001);
});
it("distinguishes cutoff, triode and saturation", () => {
  const d = design();
  d.out = 0.08;
  expect(solveMirror(d).o.m2.region).toBe("triode");
  d.mis = true;
  d.dv = 0.3;
  expect(solveMirror(d).o.m2.region).toBe("cutoff");
});
it("isolates DC and passes midband", () => {
  const d = design("network");
  d.freq = 0;
  expect(isolation(d).mag).toBe(0);
  d.freq = 1e10;
  expect(isolation(d).mag).toBeCloseTo(1, 7);
});
it("preserves an ideal OTA output family and short-circuit transconductance", () => {
  const d = design("ota");
  d.clm = false;
  const q = otaDC(d),
    a = otaLinear(d, q);
  expect(q.unique).toBe(false);
  expect(a.gain).toBeNull();
  expect(a.gm).toBeCloseTo(q.m1.gm, 11);
  expect(a.sc!.i4).toBeCloseTo(q.m1.gm / 2, 9);
  expect(a.sc!.i2).toBeCloseTo(-q.m1.gm / 2, 9);
});
it("solves unloaded KCL, loaded polarity and VoutQ = VF", () => {
  const d = design("ota"),
    q = otaDC(d);
  expect(q.vo).toBeCloseTo(q.vF0, 9);
  expect(q.m1.current).toBeCloseTo(1e-4, 11);
  d.vid = 0.001;
  const next = otaDC(d);
  expect(next.vo).toBeGreaterThan(q.vo);
  expect(next.net).toBeCloseTo(0, 10);
  d.out = q.vo;
  d.clamped = true;
  expect(otaDC(d).net).toBeGreaterThan(0);
});
it("checks 2 mS, 100 kΩ and independent MNA experiments", () => {
  const d = design("ota");
  d.small = true;
  const a = otaLinear(d, otaDC(d));
  expect(a.approxGain).toBeCloseTo(100, 8);
  expect(a.rout / 50000).toBeCloseTo(1, 1);
  expect(a.gain).toBeCloseTo(a.gm! * a.rout, 9);
  expect(a.dm!.vp).not.toBeCloseTo(0, 7);
  expect(a.gain).toBeGreaterThan(0);
  expect(a.cmGain).toBeLessThan(0);
  expect(a.cmrr).not.toBe(Infinity);
  expect(analyzeDifferential(differentialBias(d)).matrix.cmrrDiff).toBe(
    Infinity,
  );
});
it("checks open loop low-frequency gain against the nonlinear static slope", () => {
  const d = design("ota");
  d.finite = false;
  const a = otaLinear(d, otaDC(d));
  const derivative =
    (otaDC({ ...d, vid: 1e-6 }).vo - otaDC({ ...d, vid: -1e-6 }).vo) / 2e-6;
  expect(derivative / a.gain!).toBeCloseTo(1, 4);
});
