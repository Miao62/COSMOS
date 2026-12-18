import { expect, it } from "vitest";
import { fullParams } from "../src/analog/reference/defaults";
import { bandPoint } from "../src/analog/reference/bandgap";
import { selfBias } from "../src/analog/reference/bias";
import { startup, switched } from "../src/analog/reference/startup";
import {
  idealWeight,
  slope,
  sweep,
  trim,
} from "../src/analog/reference/temperature";
import {
  referenceLoop,
  referenceNoise,
  loadPulse,
} from "../src/analog/reference/dynamics";
import { at, abs, dc } from "../src/spectral/math";

it("keeps the zero equilibrium without an injected or stored seed", () => {
  const z = startup(fullParams({ refStart: 0 }));
  expect(z.i.every((i) => i === 0)).toBe(true);
  expect(z.inj.every((i) => i === 0)).toBe(true);
  expect(z.ok).toBe(false);
  expect(startup(fullParams({ refStrength: 0 })).ok).toBe(false);
  expect(startup(fullParams({ refStart: 0, refInit: 0.1 })).ok).toBe(true);
});
it("integrates the ramp and shuts the injector down at the non-zero equilibrium", () => {
  const p = fullParams({}),
    s = startup(p),
    q = startup(p, 8);
  expect(s.ok).toBe(true);
  expect(s.start).toBeCloseTo((20e-6 * 1.1) / 3, 12);
  expect(Math.max(...s.inj)).toBeCloseTo(10e-6, 12);
  expect(s.exit).toBeGreaterThan(s.start);
  expect(s.settle).toBeGreaterThan(s.exit);
  expect(s.inj.at(-1)).toBe(0);
  expect(s.i.at(-1)).toBeCloseTo(10e-6, 10);
  expect(Math.max(...s.i.map((v, i) => Math.abs(v - q.i[i])))).toBeLessThan(
    5e-9,
  );
  expect(startup({ ...p, refStrength: 0.1 }).settle).toBeGreaterThan(s.settle);
  expect(startup({ ...p, refRamp: 100e-6 }).settle).toBeGreaterThan(s.settle);
  expect(startup({ ...p, vdd: 0.8 }).ok).toBe(false);
});
it("conserves charge through the switched-capacitor equivalent", () => {
  const p = fullParams({ refSC: 1 }),
    s = switched(p);
  expect(s.req).toBeCloseTo(1e4, 8);
  expect(s.charge).toBeCloseTo(1e-12, 17);
  expect(s.pp).toBeCloseTo(2.5e-3, 12);
  expect(Math.max(...s.ripple) - Math.min(...s.ripple)).toBeCloseTo(s.pp, 12);
  expect(selfBias({ ...p, refTc: 0.004, temp: 350 }).gm).toBeCloseTo(
    100e-6,
    12,
  );
  expect(selfBias({ ...p, refSC: 0, refTc: 0.004, temp: 350 }).gm).toBeCloseTo(
    100e-6 / 1.2,
    12,
  );
});
it("uses the density ratio rather than emitter area alone", () => {
  const a = bandPoint(fullParams({})),
    b = bandPoint(fullParams({ bgN: 2, bgRatio: 4 }));
  expect(a.n).toEqual(b.n);
  expect(a.iptat).toBeCloseTo(b.iptat, 12);
  expect(b.i1 / b.iptat).toBeCloseTo(4, 12);
  expect(b.vo).toBeCloseTo(a.vo, 12);
  const lo = bandPoint(fullParams({ bgN: 2, bgRatio: 4, bgLow: 1 }));
  expect(lo.i1 / lo.iptat).toBeCloseTo(4, 12);
  expect(lo.vo).toBeCloseTo(0.6, 12);
});
it("separates linear compensation from whole-temperature-range curvature", () => {
  const p = fullParams({ bgB: -2e-6 });
  const local = trim(p, true),
    all = trim(p, false);
  expect(local).toBeCloseTo(8.371, 3);
  expect(slope({ ...p, bgM: local })).toBeCloseTo(0, 10);
  const z = sweep({ ...p, bgM: local });
  expect(z.span).toBeCloseTo(2e-6 * 98.15 ** 2, 9);
  expect(z.tc).toBeCloseTo((1e6 * z.span) / (1.2 * 165), 8);
  const best = sweep({ ...p, bgM: all });
  expect(best.span).toBeLessThan(z.span);
  expect(best.span).toBeCloseTo(2e-6 * 82.5 ** 2, 6);
  expect(all).toBeCloseTo(
    (0.0015 + 2e-6 * 31.3) / (8.617333262145e-5 * Math.log(8)),
    7,
  );
  expect(sweep({ ...p, bgB: 0 }).span).toBe(0);
  expect(trim({ ...p, bgLockM: 1 }, false)).toBe(p.bgM);
  expect(idealWeight({ ...p, bgN: 1 })).toBeNaN();
});
it("propagates common resistance TC into current while preserving the ratio", () => {
  const p = fullParams({ bgTc: 0.002, temp: 350 }),
    z = bandPoint(p);
  expect(z.iptat).toBeCloseTo(
    (8.617333262145e-5 * 350 * Math.log(8)) / 11000,
    14,
  );
  expect(z.vo).toBeCloseTo(1.2, 10);
  expect(bandPoint({ ...p, bgDTc: 0.0001 }).vo).toBeGreaterThan(1.2);
});
it("matches the textbook one-pole impedance and the DC line slope with and without bypass", () => {
  const p = fullParams({ bgPar: 0, bgLine: 0.001 });
  const m = referenceLoop(p);
  expect(dc(m.Z)).toBeCloseTo(p.bgRo / (1 + p.bgLoop), 9);
  for (const f of [50e3, 1e6, 20e6]) {
    const x = f / p.bgPole;
    expect(abs(at(m.Z, f))).toBeCloseTo(
      (p.bgRo * Math.hypot(1, x)) / Math.hypot(1 + p.bgLoop, x),
      7,
    );
  }
  expect(dc(m.supply)).toBeCloseTo(m.g.line, 10);
  expect(m.loop.stable).toBe(true);
  expect(referenceLoop({ ...p, bgReverse: 1 }).loop.stable).toBe(false);
});
it("rebuilds the feedback characteristic, transient and noise for bypass capacitance", () => {
  const p = fullParams({}),
    no = referenceLoop(p),
    b = { ...p, bgBypass: 1 },
    yes = referenceLoop(b);
  const x = loadPulse(p, no),
    y = loadPulse(b, yes);
  expect(yes.loop.pm).toBeLessThan(no.loop.pm);
  expect(y.peak).toBeLessThan(x.peak);
  expect(y.recovery).toBeGreaterThan(x.recovery);
  expect(y.vp.at(-1)).toBeCloseTo(0, 6);
  expect(x.peak).toBeCloseTo(
    2 * loadPulse({ ...p, bgLoad: p.bgLoad / 2 }, no).peak,
    9,
  );
  expect(x.coupled[12]).toBeCloseTo(-p.bgCopyGm * x.vp[12], 14);
  const n = referenceNoise(p, no),
    k = referenceNoise(b, yes);
  expect(k.rms).not.toBe(n.rms);
  expect(
    k.report.contributions.reduce((sum, item) => sum + item.share, 0),
  ).toBeCloseTo(1, 5);
  expect(referenceNoise({ ...p, noiseH: 1 }).rms).toBeNaN();
});
