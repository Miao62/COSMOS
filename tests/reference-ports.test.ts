import { expect, it } from "vitest";
import { otaDefaults } from "../src/analog/design";
import { referencePorts } from "../src/analog/reference/ports";
import { fullParams } from "../src/analog/reference/defaults";
import { selfBias, resistorBias } from "../src/analog/reference/bias";
import { bandPoint } from "../src/analog/reference/bandgap";
import type { Params } from "../src/studio/types";
const port = (p: Params = {}) => referencePorts({ ...otaDefaults, ...p });
const bg = (p: Params = {}) => bandPoint(fullParams(p));
it("does not power an unconnected reference", () => {
  expect(port()).toMatchObject({ power: 0, valid: true, voltageValid: true });
  expect(port().ref).toBeCloseTo(10e-6, 13);
});
it.each([
  [1, 10e-6],
  [0.5, 20e-6],
])("keeps 100 µS while mobility is %s", (mu, i) => {
  const p = fullParams({ mu, bias: 2, mode: 0 });
  const b = selfBias(p),
    o = referencePorts(p);
  expect(o.valid).toBe(true);
  expect(o.ref).toBeCloseTo(i, 13);
  expect(o.power).toBeCloseTo(6 * i, 13);
  expect(b.gm).toBeCloseTo(100e-6, 12);
  expect(b.ov - b.ov2).toBeCloseTo(b.r * o.ref, 12);
  expect(b.margin2).toBeGreaterThan(0);
  expect(b.margin4).toBeGreaterThan(0);
});
it("stops ideal formula at K=1, insufficient rail or no starting mechanism", () => {
  const edits: Params[] = [
    { refK: 1 },
    { vdd: 0.9 },
    { refStart: 0 },
    { refStrength: 0 },
  ];
  for (const edit of edits)
    expect(port({ bias: 2, ...edit })).toMatchObject({ valid: false, ref: 0 });
  expect(port({ bias: 2, refStart: 0, refInit: 0.1 }).valid).toBe(true);
});
it("solves resistor bias and checks its differential supply sensitivity", () => {
  const p = fullParams({ bias: 1 });
  const b = resistorBias(p);
  expect(p.vdd - b.gate).toBeCloseTo(b.r * b.current, 10);
  const diff =
    (port({ bias: 1, vdd: 3.0001 }).ref - port({ bias: 1, vdd: 2.9999 }).ref) /
    0.0002;
  expect(b.slope).toBeCloseTo(diff, 12);
  expect(port({ bias: 1, vdd: 0.4 }).valid).toBe(false);
});
it("matches the chapter bandgap, PTAT, low voltage, and explicit V/I values", () => {
  const z = bg();
  expect(z.valid).toBe(true);
  expect(z.n).toBe(8);
  expect(z.delta * 1e3).toBeCloseTo(53.76, 2);
  expect(z.iptat * 1e6).toBeCloseTo(5.376, 3);
  expect(z.ratio).toBeCloseTo(8.371, 3);
  expect(z.vo).toBeCloseTo(1.2, 11);
  expect(bg({ bgLow: 1 }).vo).toBeCloseTo(0.6, 11);
  expect(port({ bias: 3 }).ref).toBeCloseTo(z.iptat, 12);
  expect(port({ bias: 4 }).ref).toBeCloseTo(10e-6, 12);
  expect(port({ bias: 4, bgLow: 1 }).ref).toBeCloseTo(5e-6, 12);
});
it("keeps current and voltage ports independent and counts a common source only once", () => {
  const bare = port({ bias: 2 }),
    withCM = port({ bias: 2, useCM: 1 });
  expect(withCM.power - bare.power).toBeCloseTo(bg().power, 12);
  expect(port({ bias: 4, useCM: 1 }).power).toBeCloseTo(
    port({ bias: 4 }).power,
    12,
  );
  expect(port({ bias: 3, useCM: 1 }).power).toBeCloseTo(bg().power, 12);
  expect(port({ bias: 2, bgReverse: 1, useCM: 1 })).toMatchObject({
    valid: true,
    voltageValid: false,
  });
  expect(port({ bias: 3, vdd: 1.1 })).toMatchObject({
    valid: true,
    voltageValid: false,
  });
  expect(port({ bias: 4, vdd: 1.6 })).toMatchObject({
    valid: false,
    voltageValid: true,
  });
});
it("disables unavailable voltage ports", () => {
  const edits: Params[] = [
    { bgN: 1 },
    { bgReverse: 1 },
    { refSelfLoop: 1, bgStart: 0 },
    { bgLow: 1, vdd: 0.6 },
    { bgInMin: 0.8 },
  ];
  for (const p of edits) {
    const o = port({ ...p, bias: 4 });
    expect(o).toMatchObject({ voltageValid: false, valid: false, vref: 0 });
    expect(o.reason).not.toBe("");
  }
});
it("applies the low-voltage offset sign in Fig.12.33", () => {
  const z = bg({ bgLow: 1, bgVos: 1e-3 }),
    v = bg({ bgLow: 1 }).vo;
  expect(z.vo - v).toBeCloseTo(-z.r4 * (1 / z.r1 + 1 / z.r2) * 1e-3, 12);
});
it("solves finite-gain gate KCL and analytical line regulation", () => {
  const p = {
    bgFinite: 1,
    bgLow: 1,
    bgVos: 120e-6,
    bgLine: 0.0008,
    bgRatioErr: 0.004,
    bgMirrorErr: 0.008,
  };
  const z = bg(p);
  expect(z.vg).toBeCloseTo(1e3 * (z.y + p.bgVos - z.x), 9);
  expect(z.i4).toBeCloseTo(
    0.5 * otaDefaults.kp * otaDefaults.wlP * z.u * z.u,
    12,
  );
  const line =
    (bg({ ...p, vdd: 3.001 }).vo - bg({ ...p, vdd: 2.999 }).vo) / 0.002;
  expect(z.line).toBeCloseTo(line, 9);
});
