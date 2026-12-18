import { it, describe, expect } from "vitest";
import { identicalPoles, millerSweep, mirrorSweep } from "./analog-golden";
import { otaDefaults, devicePreset } from "../src/analog/design";
import { operating } from "../src/analog/operating";
import { finiteZero, twoStage, forward } from "../src/analog/network";
import { analyzeLoop, assessLoop, stepAnalysis } from "../src/analog/loop";
import { classify, phaseAt180, gainAt } from "../src/analog/polynomial";
import {
  tf,
  dc,
  c,
  at,
  jw,
  add,
  sub,
  div,
  mul,
  abs,
  TAU,
  times,
  db,
  roots,
} from "../src/spectral/math";
const near = (a: number, b: number, t = 0.001) => {
  expect(Number.isFinite(a), a + " relative to " + b).toBe(true);
  expect(Math.abs(a - b)).toBeLessThan(Math.abs(b) * t + 1e-18);
};
describe("coupled Miller feedback", () => {
  for (const { rz, z, gx, pm, p } of millerSweep) {
    it("zero, characteristic order, unity and margin at " + rz + " Ω", () => {
      const design = { ...otaDefaults, rz };
      const o = operating(design);
      const h = forward(design);
      const q = analyzeLoop(h, 1);
      near(o.a0, 1e4, 1e-9);
      near(dc(h), 1e4, 1e-9);
      expect(q.poles.length).toBe(p);
      expect(q.stable).toBe(true);
      if (z === Infinity) {
        expect(q.zeros).toHaveLength(0);
        expect(finiteZero(1e-3, 1e-12, rz)).toBe(Infinity);
      } else {
        near(q.zeros[0]?.re, z, 1e-9);
        near(finiteZero(1e-3, 1e-12, rz), z, 1e-9);
      }
      near(q.gx, gx * 1e6);
      expect(Math.abs(q.pm - pm)).toBeLessThan(0.03);
      near(abs(at(q.T, q.gx)), 1, 1e-8);
      near(db(abs(at(q.closed, q.bw)) / dc(q.closed)), -3.010299956, 1e-7);
      const step = stepAnalysis(q.closed);
      expect(step.settling).toBeGreaterThan(0);
      expect(step.rise).toBeGreaterThan(0);
    });
  }
  it("checks the two-node KCL directly over frequency and all Rz modes", () => {
    for (const cc of [0, 0.5e-12, 1e-12, 2e-12])
      for (const rz of [0, 1000, 2000, 8000]) {
        const h = twoStage(1e-4, 0.001, 1e6, 1e5, 0.2e-12, 5e-12, cc, rz);
        if (!cc) {
          expect(h.d).toHaveLength(3);
          expect(h.n).toHaveLength(1);
        }
        for (const f of [0, 1e4, 1e6, 11e6, 1e8, 1e9, 3e10]) {
          const X = add(c(1e-6), mul(jw(f), c(0.2e-12))),
            Y = add(c(1e-5), mul(jw(f), c(5e-12)));
          const Yc = div(mul(jw(f), c(cc)), add(c(1), mul(jw(f), c(cc * rz))));
          const out = at(h, f),
            E = div(sub(mul(Yc, out), c(1e-4)), add(X, Yc));
          const residual = add(mul(sub(c(0.001), Yc), E), mul(add(Y, Yc), out));
          expect(abs(residual)).toBeLessThan(2e-12);
        }
      }
  });
  it("open-loop unity and negative-feedback crossover are distinct", () => {
    const q = analyzeLoop(forward(otaDefaults), 0.1);
    expect(q.gx).toBeLessThan(q.unity * 0.2);
    expect(q.unity).not.toBe(q.bw);
    near(dc(q.closed), 10000 / 1001);
  });
});
describe("09 / 10 / 12 controlled bias sweep", () => {
  for (const row of mirrorSweep)
    it("mu " + row.mu + " source " + row.bias, () => {
      const p: typeof devicePreset = {
        ...devicePreset,
        mu: row.mu,
        bias: row.bias,
      };
      const o = operating(p);
      expect(o.valid, o.reason).toBe(true);
      near(o.itail, row.iss, 1e-7);
      near(o.id, row.iss / 2, 1e-7);
      near(o.gm1, row.gm, 1e-6);
      near(o.r1, row.r, 1e-9);
      near(o.gm2, 1e-3, 1e-9);
      near(o.r2, 1e5, 1e-9);
      near(o.a0, row.a, 1e-6);
      const q = assessLoop(forward(p, o), p.beta);
      near(q.gx, row.gx * 1e6);
      expect(Math.abs(q.pm - row.pm)).toBeLessThan(0.03);
    });
  it("counts independent supplies, not series devices, and checks full differential load conventions", () => {
    for (let topo = 0; topo < 5; topo++) {
      const p: typeof devicePreset = { ...devicePreset, topo };
      const o = operating(p);
      expect(o.valid, o.reason).toBe(true);
      near(
        o.corePower,
        3 * (20e-6 + (topo === 4 ? 100e-6 : topo === 3 ? 24e-6 : 0)),
        1e-8,
      );
      near(dc(forward(p)), o.a0, 1e-8);
      if (o.differential)
        near(operating({ ...p, crossLoad: 1 }).cout, 2 * p.cl);
    }
  });
  it("separates disconnected equivalent and linked device mode", () => {
    near(operating({ ...otaDefaults, mu: 0.2 }).gm1, otaDefaults.gm1, 1e-10);
    const a = operating({ ...devicePreset, mu: 0.8, gm1: 0.04 });
    near(a.gm1, 100e-6 * Math.sqrt(0.8), 1e-8);
    expect(operating({ ...devicePreset, bias: 2, vdd: 0.75 }).valid).toBe(
      false,
    );
    expect(operating({ ...devicePreset, bias: 2, refK: 1 }).valid).toBe(false);
    expect(
      operating({ ...devicePreset, bias: 2, refStart: 0, refInit: 0 }).valid,
    ).toBe(false);
    expect(
      operating({ ...devicePreset, topo: 1, useCM: 1, cmScale: 3 }).valid,
    ).toBe(false);
  });
});
describe("crossings and internal stability", () => {
  for (const trial of identicalPoles)
    it("three equal poles at K=" + trial.k, () => {
      const t = 1 / (TAU * 1e6),
        A = tf(trial.k, [1, 3 * t, 3 * t * t, t ** 3]);
      const q = analyzeLoop(A, 1);
      expect(q.state).toBe(trial.state);
      expect(Math.abs(q.pm - trial.pm)).toBeLessThan(0.03);
      expect(Math.abs(q.gm - trial.gm)).toBeLessThan(0.01);
      near(q.px, Math.sqrt(3) * 1e6, 1e-9);
      const step = stepAnalysis(q.closed);
      if (trial.k === 8) {
        const sorted = q.poles.slice().sort((a, b) => a.re - b.re);
        near(sorted[0].re, -3 / t, 1e-9);
        near(Math.abs(sorted[1].im), Math.sqrt(3) / t, 1e-9);
        expect(Math.abs(sorted[1].re)).toBeLessThan(0.01);
      }
      if (trial.state !== "stable") {
        expect(step.settling).toBeNaN();
        expect(step.final).toBeNaN();
      } else {
        expect(step.settling).toBeGreaterThan(0);
        expect(step.overshoot).toBeGreaterThan(0);
      }
    });
  it("distinguishes origin, singular, repeated imaginary, almost and truly unstable modes", () => {
    expect(classify([0, 1])).toBe("marginal");
    expect(classify([0, 0, 1])).toBe("repeated");
    expect(classify([0])).toBe("invalid");
    expect(classify([1, 0, 2, 0, 1])).toBe("repeated");
    expect(classify([1, 1e-5, 1])).toBe("stable");
    expect(classify([1, -1e-5, 1])).toBe("unstable");
    expect(classify([1, 2, 1])).toBe("stable");
  });
  it("identifies multiple, tangent, out-of-range and absent gain crossings", () => {
    const peak = tf(0.8, [1, 0.1, 1]);
    const xs = gainAt(peak, 1, 0.0001, 1e4);
    expect(xs).toHaveLength(2);
    for (const x of xs) near(abs(at(peak, x)), 1, 1e-8);
    const touch = tf([0, 1], [1, 1, 1]);
    expect(gainAt(touch, 1, 0.001, 1e3)).toHaveLength(1);
    expect(gainAt(tf(1), 1, 1, 1e5)).toHaveLength(0);
    expect(phaseAt180(tf(1, [1, 1]), 0.001, 1e12)).toHaveLength(0);
    expect(assessLoop(tf(0.9, [1, 1]), 1).pm).toBeNaN();
    expect(assessLoop(tf(100, [1, 1]), 1, { lo: 1e5, hi: 1e7 }).gx).toBeNaN();
    expect(assessLoop(tf(1, [1, 1]), 0).gainCrossovers).toHaveLength(0);
  });
  it("preserves the phase difference of a LHP / RHP zero", () => {
    const den = [1, 3, 2],
      l = analyzeLoop(tf([10, 5], den), 1),
      r = analyzeLoop(tf([10, -5], den), 1);
    near(l.gx, r.gx);
    near(l.pm - r.pm, (2 * Math.atan(Math.PI * r.gx) * 180) / Math.PI, 1e-9);
  });
});
describe("step response", () => {
  it("matches analytical first order settling and signed output", () => {
    for (const amplitude of [1, -1, 1e-6]) {
      const r = stepAnalysis(tf(100, [1, 2e-8]), { amplitude });
      near(r.final, amplitude * 100, 1e-10);
      near(r.settling, Math.log(100) * 2e-8, 1e-7);
      near(r.rise, Math.log(9) * 2e-8, 1e-7);
      expect(r.overshoot).toBe(0);
    }
    expect(stepAnalysis(tf(1, [1, 1]), { span: 1 }).settling).toBeNaN();
  });
  it("solves repeated poles and integrators without changing their location", () => {
    const h = tf(1, times([1, 1], [1, 1]));
    expect(roots(h.d)).toHaveLength(2);
    const a = stepAnalysis(h, { count: 101, span: 15 });
    a.t.forEach((t, i) =>
      expect(a.y[i]).toBeCloseTo(1 - (1 + t) * Math.exp(-t), 9),
    );
    near(a.settling, 6.638352, 1e-5);
    const b = stepAnalysis(tf(1, [0, 1]), { span: 5, count: 65 });
    expect(b.settling).toBeNaN();
    b.t.forEach((t, i) => expect(b.y[i]).toBeCloseTo(t, 8));
  });
  it("does not use the first in-band sample on ringing responses", () => {
    const a = stepAnalysis(tf(1, [1, 0.2, 1]), { count: 951 });
    expect(a.overshoot).toBeCloseTo(
      100 * Math.exp((-Math.PI * 0.1) / Math.sqrt(0.99)),
      3,
    );
    expect(a.settling).toBeGreaterThan(40);
    expect(
      a.y.every((v, i) => a.t[i] < a.settling || Math.abs(v - 1) < 0.010001),
    ).toBe(true);
  });
});
