import { it, expect, describe } from "vitest";
import {
  analyzeDifferential,
  defaultDiffDesign,
} from "../src/differential/solver";
import { design, setRatio, solveMirror } from "../src/mirror/model";
import { labs, type Chapter } from "../src/spectral/catalog";
import { patchSweep, rc } from "../src/spectral/frequency";
import { abs, at, phase } from "../src/spectral/math";
import { sources } from "../src/spectral/noise";
import { topology } from "../src/spectral/feedback";
import { noiseView, feedbackView, frequencyView } from "../src/spectral/views";
import {
  createDesign,
  parameter,
  record,
  travel,
  start,
} from "../src/spectral/interaction";
import {
  ordered,
  mirrorStructure,
  mirrorLimits,
  changePorts,
  poleFrequency,
  scaleArea,
  factorsForPreset,
} from "../src/components/Experiment/operations";
describe("one workbench per chapter", () => {
  for (const ch of ["frequency", "noise", "feedback"] as Chapter[]) {
    it(
      ch + " covers the complete catalog once and opens a usable model",
      () => {
        const ids = ordered(ch).map((e) => e.lesson[0]);
        expect(ids[0]).toBe(
          { frequency: "rc", noise: "resistor", feedback: "loop" }[ch],
        );
        expect([...ids].sort()).toEqual(labs[ch].map((l) => l[0]).sort());
        expect(new Set(ids).size).toBe(ids.length);
        for (const id of ids) {
          const { p, ps, sel } = createDesign(id);
          const r =
            ch === "frequency"
              ? frequencyView(id, p, ps, sel)
              : ch === "noise"
                ? noiseView(id, p)
                : feedbackView(id, p);
          expect(r.plots.length, id).toBeGreaterThan(0);
          expect(r.plots[0].x.length, id).toBeGreaterThan(1);
        }
      },
    );
  }
  it("steers at a custom current without dropping degeneration", () => {
    const d = defaultDiffDesign("degenerated");
    d.values.iss = 170e-6;
    for (const vdiff of [-0.12, 0, 0.12]) {
      const a = analyzeDifferential({ ...d, values: { ...d.values, vdiff } });
      expect(Math.sign(a.point.idiff)).toBe(Math.sign(vdiff));
      expect(a.point.id1 + a.point.id2).toBeCloseTo(d.values.iss, 12);
      expect(a.linear.vdiff5Pct).toBeGreaterThan(
        analyzeDifferential(defaultDiffDesign()).linear.vdiff5Pct,
      );
    }
  });
  it("load mismatch sign is visible in the conversion matrix", () => {
    const d = defaultDiffDesign("mismatch");
    const matrix = (deltaRdPct: number) =>
      analyzeDifferential({
        ...d,
        values: {
          ...d.values,
          deltaRdPct,
          deltaGmPct: 0,
          deltaVthMv: 0,
          deltaWlPct: 0,
          deltaRoPct: 0,
        },
      }).matrix;
    expect(matrix(0).cmrrDiffDb).toBe(Infinity);
    expect(matrix(5).aCmDm).toBeGreaterThan(0);
    expect(matrix(-5).aCmDm).toBeLessThan(0);
  });
  it("compares wide and regular bias without changing the rail, Vth or reference", () => {
    const d = { ...design("wide"), out: 0.6 };
    const regular = mirrorStructure(d, "cascode");
    expect(mirrorStructure(regular, "wide")).toEqual(d);
    expect(solveMirror(regular).o.valid).toBe(false);
    expect(solveMirror(d).o.valid).toBe(true);
    expect(mirrorLimits(d).delta).toBeCloseTo(d.vt, 5);
  });
  it("includes every output current in the distribution total", () => {
    const d = {
      ...design("distribution"),
      branches: [0.5, 2, 1, 3],
      ref: 120e-6,
    };
    expect(solveMirror(d).totalOutput).toBeCloseTo(6.5 * d.ref, 11);
    expect(
      solveMirror(setRatio({ ...design(), ref: d.ref }, 2)).o.i,
    ).toBeCloseTo(2 * d.ref, 11);
  });
  it("locked RC corner tracks either component in Hz", () => {
    const d = createDesign("rc");
    for (const [rd, cl] of [
      [1e3, 1e-12],
      [2e3, 1e-12],
      [2e3, 2e-12],
    ]) {
      const z = at(rc(rd, cl), poleFrequency({ ...d, p: { ...d.p, rd, cl } }));
      expect(abs(z)).toBeCloseTo(Math.SQRT1_2, 11);
      expect(phase(z)).toBeCloseTo(-45, 10);
    }
  });
  it("presets reuse the selected frequency, keep gain, undo in one step", () => {
    const h = start("pz");
    expect(h.now.ps).toHaveLength(1);
    const initial = {
      ...h.now,
      p: { ...h.now.p, gain: 10 },
      ps: [...h.now.ps, { pole: false, right: false, hz: 12345 }],
      sel: 1,
    };
    for (const [key, db, angle] of [
      ["单极点", 16.9897, -45],
      ["同频相消", 20, 0],
      ["全通", 20, -90],
    ] as const) {
      const ps = factorsForPreset(initial.ps, initial.sel, key);
      const q = record({ ...h, now: initial }, { ...initial, ps, sel: 0 });
      const b = patchSweep([12345], q.now.p.gain, ps);
      expect(b.mag[0]).toBeCloseTo(db, 4);
      expect(b.angle[0]).toBeCloseTo(angle, 9);
      expect(travel(q, false).now).toEqual(initial);
    }
  });
  it("frequency of the second pole is one decade up within limits", () => {
    const ps = factorsForPreset([], 0, "双极点");
    expect(ps[1].hz / ps[0].hz).toBe(10);
    expect(factorsForPreset(ps, 1, "共轭极点")[0].pair).toBe(true);
  });
  it("MOS area control preserves W/L, corner and noise source selection use actual design", () => {
    const d = createDesign("mos");
    const big = scaleArea(d, 2)!;
    expect(d.p.w / d.p.l).toBeCloseTo(big.p.w / big.p.l);
    expect(
      sources("mos", d.p).corner / sources("mos", big.p).corner,
    ).toBeCloseTo(4, 10);
    expect(
      sources("mos", { ...big.p, flickerOn: 0 }).src.map((s) => s.kind),
    ).toEqual(["thermal"]);
    expect(scaleArea(big, 0.5)).toEqual(d);
    expect(scaleArea({ ...d, p: { ...d.p, l: 15e-6 } }, 2)).toBeNull();
  });
  it("topologies keep their own physical port units and last adjustment", () => {
    let d = createDesign("topology");
    for (const [sense, ret, k, a] of [
      [0, 0, "VVF", 75],
      [1, 1, "CCF", 335],
      [0, 1, "VCF", 2300],
      [1, 0, "CVF", 0.005],
    ] as const) {
      d = changePorts(d, sense, ret);
      expect(topology(d.p.sense, d.p.ret)).toBe(k);
      d = parameter(d, "a", a)!;
    }
    expect(changePorts(d, 0, 0).p.a).toBe(75);
    expect(changePorts(d, 1, 1).p.a).toBe(335);
    expect(changePorts(d, 0, 1).p.a).toBe(2300);
    const h = record({ ...start("topology"), now: d }, changePorts(d, 0, 1));
    expect(travel(h, false).now).toEqual(d);
  });
  it("feedback sign and formula agree", () => {
    const d = createDesign("loop");
    expect(feedbackView("loop", { ...d.p, sign: 1 }).formula).toContain(
      "1 − Aβ",
    );
  });
});
