import { describe, it, expect } from "vitest";
import { devicePreset } from "../src/analog/design";
import { operating } from "../src/analog/operating";
import {
  specification,
  telescopeBudget,
  telescopeDesign,
  telescopeDefaults,
} from "../src/analog/opamp/budget";
import {
  branchPoint,
  terminalTable,
  sizeAtPower,
} from "../src/analog/opamp/stages";
import { budgetCase } from "../src/analog/opamp/compare";
import type { Params } from "../src/studio/types";
const relative = (n: number, target: number, tol = 1e-7) =>
  expect(Math.abs(n / target - 1)).toBeLessThan(tol);
const design = (topo: number, extra: Params = {}): Params => ({
  ...devicePreset,
  topo,
  ...extra,
});
const topologies = [0, 1, 2, 3, 4];

describe("09.1 · resistor feedback and the DC / dynamic error budget", () => {
  it("Examples 9.1 and 9.2 keep the exact and high-gain boundaries separate", () => {
    const q = specification();
    expect(q.beta).toBeCloseTo(0.1, 13);
    relative(q.exact, 990);
    relative(q.approx, 1000);
    relative(q.db, 59.9127039);
    relative(q.gbwLimit, 1.4658712e9);
    relative(q.ideal, 0.1);
    relative(q.final, 0.09900990099);
    relative(q.value(5e-9), 0.0980689, 1e-6);
    expect(q.passesTime && q.passesDC).toBe(true);
    expect(q.value(0)).toBe(0);
    relative(q.total(5e-9), 1 - q.value(5e-9) / q.ideal);
    relative(q.dynamic(5e-9), 1 - q.value(5e-9) / q.final);
    expect(q.dynamic(5e-9)).toBeLessThan(0.01);
    expect(q.total(5e-9)).toBeGreaterThan(0.01);
  });
  it.each([989, 990])(
    "A₀=%i leaves no finite total-error settling time",
    (opA) => {
      const q = specification({ opA, opTotal: 1 });
      expect(q.feasible || q.passesTime).toBe(false);
      expect(q.passesDC).toBe(opA === 990);
      expect(q.gbwLimit).toBeNaN();
      expect(q.gmMin).toBeNaN();
      expect(q.settle).toBeNaN();
    },
  );
  it.each([0, 1])(
    "allocates the exact finite-loop budget in error mode %i",
    (opTotal) => {
      const p = {
        opTotal,
        opA: 1800,
        cl: 2.5e-12,
        targetGain: 5,
        errDyn: 0.005,
        stepV: 0.1,
        ts: 2e-9,
      };
      const q = specification(p),
        edge = specification({ ...p, opGm: q.gmMin });
      expect(q.feasible).toBe(true);
      relative(edge.selectedError, 0.005);
      relative(edge.settle, p.ts);
      expect(specification({ ...p, opGm: q.gmMin * 0.999 }).passesTime).toBe(
        false,
      );
      relative(specification({ ...p, cl: p.cl * 2 }).gbw, q.gbw / 2);
      relative(specification({ ...p, cl: p.cl * 2 }).gmMin, 2 * q.gmMin);
    },
  );
  it("rejects invalid error fractions and negative load", () => {
    for (const errDyn of [0, 1, -1])
      expect(() => specification({ errDyn })).toThrow(RangeError);
    expect(() => specification({ cl: 0 })).toThrow(RangeError);
  });
});

describe("09.3 · 3 V telescopic worked design", () => {
  it("uses both bias branches and the dominant branch terms on p.31–36", () => {
    const q = telescopeBudget();
    relative(q.power, 9.9e-3);
    relative(q.id, 1.5e-3);
    relative(q.wlN, 1250);
    relative(q.wlP, 1111.111111);
    relative(q.wlTail, 400);
    relative(q.wlBN, 20);
    relative(q.wlBP, 111.111111);
    relative(q.lo, 0.9);
    relative(q.hi, 2.4);
    relative(q.pp, 1.5);
    relative(q.diff, 3);
    relative(q.vb1, 1.6);
    relative(q.vb2, 1.7);
    relative(q.gmN, 0.015);
    relative(q.gmP, 0.01);
    relative(q.gain, 1428.57142857);
    expect(q.okPower && q.okSwing && !q.okGain).toBe(true);
  });
  it("uses the weaker side of an off-center bias and preserves empty ranges", () => {
    relative(telescopeBudget({ outCm: 1.1 }).diff, 0.8);
    relative(telescopeBudget({ outCm: 2.1 }).diff, 1.2);
    const bad = telescopeBudget({ vdd: 1.2 });
    expect(bad.valid || bad.okGain || bad.okSwing).toBe(false);
    expect(bad.pp).toBe(0);
    expect(() => telescopeBudget({ opBias: -1 })).toThrow();
  });
  it("PMOS width and length doubling preserves W/L, costs area, and depends on λ(L)", () => {
    const a = telescopeBudget(),
      b = telescopeBudget({ opLength: 2 });
    relative(b.lambdaP, 0.1);
    relative(b.wlP, a.wlP);
    relative(b.wp, 2 * a.wp);
    relative(b.lp, 2 * a.lp);
    relative(b.gain, 4000);
    relative(b.power, a.power);
    expect(b.parasitic).toBeGreaterThan(a.parasitic);
    expect(b.area).toBeGreaterThan(2 * a.area);
    expect(b.okGain && b.okPower && b.okSwing).toBe(true);
    relative(telescopeBudget({ opLength: 2, lambdaScale: 0 }).gain, a.gain);
  });
  it("same L and doubled W, I leave gain fixed and speed up less with parasitics", () => {
    const a = telescopeBudget(),
      b = telescopeBudget({ opWidth: 2 });
    relative(b.gain, a.gain);
    relative(b.gbw, 2 * a.gbw);
    relative(b.power, 0.0198);
    relative(b.area, 2 * a.area);
    expect(b.okPower).toBe(false);
    const ratio =
      telescopeBudget({ opWidth: 2, parasitics: 1 }).gbw /
      telescopeBudget({ parasitics: 1 }).gbw;
    expect(ratio).toBeGreaterThan(1);
    expect(ratio).toBeLessThan(2);
  });
  it.each([1, 2])(
    "the transferable device design includes the small ro terms at PMOS scale %i",
    (opLength) => {
      const p = { ...telescopeDefaults, opLength, parasitics: 1 },
        q = telescopeBudget(p);
      const o = operating({ ...devicePreset, ...telescopeDesign(p) });
      expect(o.valid && o.telescope && o.differential).toBe(true);
      relative(o.vmin, q.lo);
      relative(o.vmax, q.hi);
      relative(o.swingDiff, 3);
      relative(o.power, 9.9e-3);
      relative(o.gbw, q.gbw);
      relative(o.lambdaP, q.lambdaP);
      relative(o.cout, q.cout);
      relative(o.rN, q.down + 2 * q.roN);
      relative(o.rP, q.up + 2 * q.roP);
      expect(o.a0).toBeGreaterThan(q.gain);
    },
  );
});

describe("09.2 · operating point, terminal voltages and current steering", () => {
  it.each(topologies)(
    "topology %i balances branch KCL and exposes every terminal",
    (topo) => {
      const p = design(topo),
        o = operating(p),
        b = branchPoint(p, o);
      const { devices, at } = terminalTable(p, o, b);
      expect(o.valid).toBe(true);
      relative(b.iL, 1e-5);
      relative(b.iR, 1e-5);
      relative(o.power, [60, 60, 60, 132, 360][topo] * 1e-6);
      expect(devices.length).toBe([5, 5, 9, 11, 7][topo]);
      expect(new Set(devices.map((d) => d.id)).size).toBe(devices.length);
      relative(
        devices
          .filter((d) => d.source === "VDD")
          .reduce((v, d) => v + d.current, 0),
        o.power / p.vdd,
      );
      for (const d of devices) {
        expect(
          [at[d.gate], at[d.drain], at[d.source], d.margin, d.vgs, d.vds].every(
            Number.isFinite,
          ),
        ).toBe(true);
        expect(["饱和", "边界"]).toContain(d.region);
        expect(d.margin).toBeCloseTo(d.vds - d.ov, 12);
        expect(d.margin).toBeGreaterThan(-1e-10);
      }
      const dx = 1e-8,
        signal = (x: number) => branchPoint(p, o, x).out;
      relative((signal(dx) - signal(-dx)) / (2 * dx), o.a0, 1e-6);
    },
  );
  it("the mirror sums both sides, while E inverts before the PMOS common-source stage", () => {
    const p = design(0, { vdiff: 1e-4 }),
      o = operating(p),
      b = branchPoint(p, o),
      d = terminalTable(p, o, b).devices;
    expect(d[2].gate).toBe("F");
    expect(d[2].drain).toBe("F");
    expect(d[3].gate).toBe("F");
    relative(b.icap, d[3].current - d[1].current);
    relative(b.iL + b.iR, o.itail);
    relative(b.currentHeld(0).ic, b.icap);
    const tau = 5e-6;
    relative(b.currentHeld(tau).ic, b.icap / Math.E);
    relative(b.currentHeld(tau).a - o.ocm, (1 - 1 / Math.E) * b.icap * 1e6);
    const t = design(4, { vdiff: 1e-6 }),
      to = operating(t),
      tb = branchPoint(t, to),
      td = terminalTable(t, to, tb).devices;
    expect(tb.vE).toBeLessThan(to.nodeE);
    expect(tb.high).toBeGreaterThan(to.ocm);
    expect(td[5].gate).toBe("E");
    expect(td[5].drain).toBe("A");
    expect(td[5].type).toBe("p");
    relative(td[5].current - td[6].current, tb.iSecond);
  });
  it("cuts off a fully steered side and clamps the capacitor at compliance", () => {
    const p = design(0, { vdiff: 0.5 }),
      o = operating(p),
      b = branchPoint(p, o);
    expect(b.steered && b.clipped).toBe(true);
    expect(b.iR).toBeCloseTo(0, 15);
    expect(terminalTable(p, o, b).devices[1].region).toBe("截止");
    relative(b.currentHeld(1).a, o.vmax);
    expect(b.currentHeld(1).ic).toBe(0);
  });
  it("splits a differential signal and doubles a bridge capacitor per half", () => {
    const p = design(1, { vdiff: 2e-4, crossLoad: 1 }),
      o = operating(p),
      b = branchPoint(p, o);
    relative(b.icap, b.delta / 2);
    relative(b.cm, 1.5);
    relative(b.high - b.low, o.r1 * b.delta);
    relative(o.cout, 10e-12);
    relative(o.swingDiff, 2 * o.swing);
  });
  it("folds a PMOS input into a finite NMOS sink with additional bias current", () => {
    const p = design(3, { vdiff: 0.03 }),
      o = operating(p),
      b = branchPoint(p, o);
    expect(b.iL).toBeLessThan(b.iR);
    expect(b.bottomLeft).toBeGreaterThan(b.bottomRight);
    relative(b.bottomLeft + b.iL, 22e-6);
    relative(b.bottomRight + b.iR, 22e-6);
    relative(o.rFold, 1 / (0.05 * 10e-6 + 0.05 * 22e-6));
    expect(terminalTable(p, o, b).devices[0].type).toBe("p");
    const starved = branchPoint({ ...p, ifold: 1e-6, vdiff: 0.4 });
    expect(starved.foldedStarved).toBe(true);
    relative(starved.icap, 1e-6);
  });
  it("changes the output resistance alone in equivalent mode", () => {
    const a = operating(design(0)),
      b = operating(design(0, { mode: 1, r1: 2e6 }));
    relative(a.roN, 2e6);
    relative(a.rout, 1e6);
    relative(a.gm1, 100e-6);
    relative(b.a0, 2 * a.a0);
    relative(b.fp, a.fp / 2);
    relative(b.gbw, a.gbw);
    relative(a.gbw, 3.18309886e6);
  });
  it("does not mark a bad supply or a frozen transistor as saturated", () => {
    expect(operating(design(2, { vdd: 1 })).valid).toBe(false);
    const p = design(0, { mode: 1 });
    expect(
      terminalTable(p, operating(p)).devices.every((d) => d.region === "未定"),
    ).toBe(true);
  });
});

describe("09 · equal-power design and comparisons", () => {
  it.each(topologies)(
    "sizes topology %i at the same supply, load and power",
    (topo) => {
      const a = budgetCase(
        { pMax: 3e-3, vdd: 3, cl: 7e-12, opFraction: 0.4 },
        topo,
      );
      const { o } = a;
      expect(o.valid && a.validPower && a.noise.valid).toBe(true);
      relative(o.power, 0.003);
      relative(o.cout, 7e-12);
      relative(o.itail, o.two || o.folded ? 0.4e-3 : 1e-3);
      relative(o.vov, 0.2);
      relative(o.vovTail, 0.2);
      expect(a.area).toBeGreaterThan(0);
      if (o.folded) {
        relative(o.ifold, 0.3e-3);
        relative(o.vovFold, 0.2);
      }
      if (o.two) {
        relative(o.i2, 0.6e-3);
        relative(o.vov2, 0.2);
        relative(o.vovSink, 0.2);
      }
    },
  );
  it("reserves the requested extra source currents before assigning a tail", () => {
    const q = budgetCase(
      { vdd: 3, pMax: 9.9e-3, opAuxBudget: 300e-6, opVtail: 0.5, opVp: 0.3 },
      2,
    );
    relative(q.o.itail, 0.003);
    relative(q.design.wlN, 1250);
    relative(q.design.wlP, 1111.111111);
    relative(q.design.wlTail, 400);
    expect(q.validPower).toBe(true);
    expect(() =>
      sizeAtPower({ pMax: 1e-4, vdd: 3, opAuxBudget: 5e-5 }, 4),
    ).toThrow(RangeError);
  });
});
