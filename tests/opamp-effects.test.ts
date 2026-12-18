import { describe, it, expect } from "vitest";
import { devicePreset } from "../src/analog/design";
import { operating } from "../src/analog/operating";
import { forward } from "../src/analog/network";
import { assessLoop, stepAnalysis } from "../src/analog/loop";
import { gainBoost, commonFeedback } from "../src/analog/opamp/local";
import { slewStep } from "../src/analog/opamp/slew";
import {
  inputNoise,
  outputLimits,
  rejection,
} from "../src/analog/opamp/quality";
import { budgetCase } from "../src/analog/opamp/compare";
import type { Params } from "../src/studio/types";
const relative = (n: number, target: number, tol = 1e-7) =>
  expect(Math.abs(n / target - 1)).toBeLessThan(tol);
const design = (topo: number, extra: Params = {}): Params => ({
  ...devicePreset,
  topo,
  ...extra,
});

describe("09 · auxiliary cascode gain and return ratio", () => {
  it.each([2, 3])(
    "recovers both baseline branches without enhancement, topology %i",
    (topo) => {
      const q = gainBoost(
        design(topo, { opBoostN: 0, opBoostP: 0, eta: 0.25 }),
      );
      relative(q.n.base, q.o.rN);
      relative(q.upper.base, q.o.rP);
      relative(q.resistance, q.o.r1);
      relative(q.gain, q.o.a0);
      relative(q.sample(1e5).boosted, q.sample(1e5).base);
      expect(q.localOK).toBe(true);
      expect(q.n.loop.gx).toBeNaN();
    },
  );
  it("boosts only the gm term on the selected side, preserving the other side as a bound", () => {
    const single = gainBoost(design(2));
    relative(single.n.dc, 8.404e9);
    relative(single.upper.dc, 404e6);
    relative(single.gain, 38546.95731);
    expect(single.resistance).toBeLessThan(404e6);
    expect(single.gain).toBeLessThan(2 * single.baseGain);
    expect(single.localOK).toBe(true);
    expect(single.n.loop.pm).toBeCloseTo(77.15, 1);
    const both = gainBoost(design(2, { opBoostP: 1 }));
    relative(both.gain, 420200);
    relative(both.power - both.o.power, 120e-6);
    expect(both.resistance).toBeGreaterThan(10 * single.resistance);
  });
  it("solves the added pole and detects local oscillation without changing the DC impedance", () => {
    const a = gainBoost(design(2, { opAux: 100, opAuxF: 20e6 }));
    const b = gainBoost(
      design(2, { opAux: 100, opAuxF: 20e6, opAuxSecond: 1, opAuxFp: 40e6 }),
    );
    expect(a.localOK).toBe(true);
    expect(b.localOK).toBe(false);
    expect(b.n.loop.poles.some((p) => p.re > 0)).toBe(true);
    relative(a.gain, b.gain);
    expect(Math.abs(a.sample(50e6).low - b.sample(50e6).low)).toBeGreaterThan(
      1,
    );
  });
});

describe("09 · independent common-mode feedback", () => {
  it("opens to the rails, then corrects the same signed error on both outputs", () => {
    const off = commonFeedback(design(1, { opCM: 0 }));
    expect(off.avg.at(-1)).toBeGreaterThan(2.9);
    expect(off.clamped.some(Boolean)).toBe(true);
    expect(
      Math.max(...off.avg.map((v, i) => Math.abs(v - off.open[i]))),
    ).toBeLessThan(5e-6);
    const q = commonFeedback(design(1));
    relative(q.start, 7.2e-6);
    relative(q.tauO, 5e-6);
    relative(q.tauS, 50e-9);
    relative(q.diffR, 10e6 / 11);
    expect(q.loop.stable && q.senseOK).toBe(true);
    expect(q.loop.pm).toBeCloseTo(70.19, 1);
    relative(q.excursion, 1.8 / 26);
    relative(q.corr.at(-1)!, 25e-6 * q.excursion);
    relative(q.vod.at(-1)!, 0.2);
    for (const i of [0, 150, 260, 600]) {
      relative(q.avg[i], (q.a[i] + q.b[i]) / 2);
      expect(q.vod[i]).toBeCloseTo(q.a[i] - q.b[i], 13);
    }
    relative(
      commonFeedback(design(1, { opCmI: -1.8e-6 })).excursion,
      -q.excursion,
    );
  });
  it("distinguishes positive feedback from inadequate phase margin", () => {
    const reverse = commonFeedback(design(1, { opPolarity: 1 })),
      unstable = commonFeedback(design(1, { opCmp: 300e-6, opCmpF: 0.5e6 }));
    expect(reverse.loop.stable || unstable.loop.stable).toBe(false);
    expect(reverse.corr.at(-1)).toBeLessThan(0);
    expect(unstable.loop.pm).toBeLessThan(0);
    expect(unstable.loop.poles.some((p) => p.re > 0 && p.im !== 0)).toBe(true);
  });
  it("uses the correct reference shift and current decoder for active sensing", () => {
    const follower = commonFeedback(design(1, { opDetector: 1 })),
      triode = commonFeedback(design(1, { opDetector: 2 }));
    relative(follower.detector(1.6, 1.4), 0.62);
    relative(follower.reference, 0.62);
    relative(follower.senseLow, 1);
    relative(follower.power - follower.o.power, 60e-6);
    relative(triode.detector(1.6, 1.4), 1.5);
    relative(triode.senseLow, 0.75);
    expect(triode.detector(0.4, 0.5)).toBeGreaterThan(0.45);
    expect(follower.diffR).toBeGreaterThan(9.9e5);
    expect(
      commonFeedback(design(1, { opDetector: 1, outCm: 0.8 })).senseOK,
    ).toBe(false);
  });
  it("a purely differential bridge is open in common mode", () => {
    const q = commonFeedback(design(1, { crossLoad: 1 }));
    expect(q.noCap).toBe(true);
    expect(q.valid).toBe(false);
    expect(q.avg.every(Number.isNaN)).toBe(true);
    const loaded = commonFeedback(design(1, { crossLoad: 1, parasitics: 1 }));
    expect(loaded.valid).toBe(true);
    relative(loaded.pinCap, 4.375e-15);
  });
});

describe("09 · transient KCL, slew and clipping", () => {
  const small: [string, Params][] = [
    ["5T", { topo: 0 }],
    ["5T with mirror", { topo: 0, mirrorPole: 1 }],
    ["balanced bridge", { topo: 1, crossLoad: 1 }],
    ["telescope", { topo: 2 }],
    ["folded", { topo: 3 }],
    ["Miller cancellation", { topo: 4 }],
    ["Cc=0", { topo: 4, cc: 0 }],
    ["Rz=0", { topo: 4, rz: 0 }],
    ["LHP zero", { topo: 4, rz: 1e4 }],
    ["mirror and both nodes", { topo: 4, mirrorPole: 1 }],
  ];
  it.each(small)(
    "small-signal limit matches independent closed-loop poles for %s",
    (_, edits) => {
      const p = design(4, { ...edits, stepV: 1e-3 });
      const o = operating(p),
        loop = assessLoop(forward(p, o), p.beta);
      const w = slewStep(p, o);
      const expected = stepAnalysis(loop.closed, {
        amplitude: 1e-3,
        band: 0.01,
        span: w.span,
      });
      expect(w.stable && w.valid && w.resolved).toBe(true);
      expect(w.anyClip || w.anyLimit).toBe(false);
      relative(w.rise, expected.rise, 0.002);
      relative(w.peak, expected.peak, 0.002);
      relative(w.settling, expected.settling, 0.002);
      expect(Math.abs(w.overshoot - expected.overshoot)).toBeLessThan(0.03);
      expect(
        w.t.every((v, i) => Number.isFinite(w.y[i]) && (!i || v > w.t[i - 1])),
      ).toBe(true);
    },
  );
  it("agrees with the analytical step of one output node", () => {
    const p = design(0),
      w = slewStep(p);
    const tau = 5e-12 / 101e-6;
    relative(w.final, (0.01 * 100) / 101);
    relative(w.rise, tau * Math.log(9), 1e-4);
    relative(w.settling, tau * Math.log(100), 1e-4);
    expect(w.overshoot).toBe(0);
    expect(w.events).toEqual([0, w.span]);
  });
  it("uses the right branch and load per pin for each architecture", () => {
    relative(outputLimits(design(0)).positive, 4e6);
    relative(outputLimits(design(1)).positive, 2e6);
    relative(outputLimits(design(1)).differential, 4e6);
    relative(outputLimits(design(2, { crossLoad: 1 })).differential, 2e6);
    relative(outputLimits(design(3, { ifold: 5e-6 })).positive, 1e6);
    relative(outputLimits(design(4, { cc: 4e-12 })).positive, 5e6);
    relative(outputLimits(design(4, { i2: 50e-6 })).negative, 10e6);
    expect(outputLimits(design(4)).limit).toBe("两级共同");
    expect(outputLimits(design(4, { cc: 0 })).first).toBe(Infinity);
  });
  it("initial Miller current follows the coupled capacitance matrix and the Rz switch", () => {
    const p = design(4, { rz: 0, stepV: 0.01 });
    const w = slewStep(p);
    relative(w.ic[0], (-1e-6 * 5) / (0.2 * 5 + (0.2 + 5)));
    relative(w.current[0], w.ic[0]);
    expect(w.y[1]).toBeLessThan(0);
    expect(slewStep({ ...p, rz: 1000 }).ic[0]).toBe(0);
    expect(slewStep({ ...p, cc: 0 }).ic.every((i) => i === 0)).toBe(true);
  });
  it.each([0, 1, 2, 3, 4])(
    "topology %i limits both polarities before restoring linear settling",
    (topo) => {
      const p = design(topo, { stepV: 0.7 }),
        w = slewStep(p),
        d = slewStep(p, undefined, { amplitude: -0.7, refine: 2 });
      expect(w.anyLimit && d.anyLimit).toBe(true);
      expect(w.anyClip || d.anyClip).toBe(false);
      expect(w.limitEnd).toBeGreaterThan(0);
      expect(w.settling).toBeGreaterThan(w.limitEnd);
      relative(w.settling, d.settling, 0.003);
      relative(w.peak, -d.peak, 0.003);
      expect(Math.max(...w.i1.map(Math.abs))).toBeLessThanOrEqual(
        w.limits.current * 1.000001,
      );
      expect(w.events.length).toBeGreaterThan(2);
      const clipped = slewStep(p, undefined, { amplitude: 2.5 });
      expect(clipped.anyLimit && clipped.anyClip).toBe(true);
      relative(clipped.y.at(-1)!, clipped.hi);
      expect(clipped.current.at(-1)).toBe(0);
      expect(clipped.settling).toBeNaN();
    },
  );
  it("distinguishes transient second-stage overload from a legal final level", () => {
    const a = budgetCase({ stepV: 0.15 }, 4);
    expect(a.o.valid && a.loop.stable && a.large).toBe(true);
    expect(a.linear.final).toBeLessThan(a.o.swing / 2);
    expect(0.15 * a.o.gm1).toBeLessThan(a.o.itail);
  });
  it("suppresses settling time in unstable, unresolved and invalid conditions", () => {
    const unstable = slewStep(design(4, { mirrorPole: 1, cc: 0 }));
    expect(unstable.stable).toBe(false);
    expect(unstable.settling).toBeNaN();
    expect(unstable.final).toBeNaN();
    const under = slewStep(design(4, { cc: 0 }), undefined, { span: 100e-6 });
    expect(under.resolved).toBe(false);
    expect(under.settling).toBeNaN();
    const dead = slewStep(design(4, { vdd: 1 }));
    expect(dead.valid).toBe(false);
    expect(dead.y.every(Number.isNaN)).toBe(true);
  });
});

describe("09 · input noise, offset, rejection and drive", () => {
  it("matches a sum of four thermal sources and a one-sided logarithmic flicker integral", () => {
    const n = inputNoise(design(0));
    const white = 4 * ((4 * 1.380649e-23 * 300 * (2 / 3)) / 1e-4);
    const k = 2.4e-10;
    relative(n.white, white);
    relative(n.coefficient, k);
    relative(n.rms, Math.sqrt(white * (1e7 - 10) + k * Math.log(1e6)), 1e-5);
    relative(n.rms, 87.941997e-6);
    relative(n.asd(n.corner), Math.sqrt(2 * white));
    expect(n.f).toContain(n.corner);
    relative(
      n.contributions.reduce((s, c) => s + c.share, 0),
      1,
      1e-4,
    );
    const plain = inputNoise(design(0, { opKf: 0 }));
    relative(plain.rms, Math.sqrt(white * (1e7 - 10)));
    const offset = inputNoise(design(0, { offset: 0.001 }));
    relative(offset.rms, n.rms);
    expect(inputNoise(design(0, { noiseL: 1e6, noiseH: 1e6 })).valid).toBe(
      false,
    );
  });
  it("refers second-stage and folded sink noise to the input separately", () => {
    const two = inputNoise(design(4)),
      fold = inputNoise(design(3));
    expect(two.contributions.some((c) => c.source.device === "驱动管")).toBe(
      true,
    );
    expect(fold.contributions.some((c) => c.source.device === "折叠下拉")).toBe(
      true,
    );
    expect(two.white).toBeGreaterThan(inputNoise(design(0)).white);
    expect(fold.white).toBeGreaterThan(two.white);
  });
  it("uses complex gain for independent, simultaneous and absent disturbances", () => {
    const z = rejection(
      design(0, { vdiff: 10e-6, commonDrive: 0.01, supplyDrive: 0.01 }),
    ).sample(1e6);
    relative(z.cmrr, 20100);
    relative(z.cmDb, 86.063921148);
    relative(z.psrr, 99.992105251);
    relative(z.psDb, 39.99931424);
    relative(
      z.amplitude,
      Math.hypot(z.od.re + z.oc.re + z.os.re, z.od.im + z.oc.im + z.os.im),
    );
    const uncoupled = rejection(
      design(0, { opImbalance: 0, opSupplyG: 0, opSupplyC: 0 }),
    ).sample(1e6);
    expect(uncoupled.amplitude).toBe(0);
    expect(uncoupled.cmrr).toBeNaN();
    expect(uncoupled.psrr).toBeNaN();
  });
  it("retains polarity for a DC offset on an asymmetric single output", () => {
    const base = { outCm: 0.72 };
    const pos = rejection(design(0, { ...base, offset: 0.001 })).sample(1e6),
      neg = rejection(design(0, { ...base, offset: -0.001 })).sample(1e6);
    expect(pos.saturated).toBe(false);
    expect(neg.saturated).toBe(true);
    relative(pos.dc, 0.1);
    relative(neg.dc, -0.1);
  });
  it("diagnoses input range, current demand and nonlinear steering independently", () => {
    const z = rejection(design(0, { commonDrive: 0.4 })).sample(1e6);
    expect(z.commonOK).toBe(false);
    expect(z.driveOK).toBe(true);
    const edge = 0.2 * Math.SQRT2;
    const c = rejection(design(0, { vdiff: edge })).sample(1e8);
    expect(c.fullSteering).toBe(true);
    expect(c.driveOK).toBe(false);
    expect(c.saturated).toBe(false);
    relative(c.compression, 1 - 1 / Math.SQRT2);
    relative(rejection(design(0, { vdiff: 0.4 })).sample(1).compression, 0.5);
  });
});
