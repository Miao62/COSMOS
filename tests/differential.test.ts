import { describe, expect, it } from "vitest";
import {
  analyzeDifferential,
  defaultDiffDesign,
  resolveEffective,
  solveLargeSignalPoint,
} from "../src/differential/solver";
import {
  solveTransferMatrix,
  sweepTailFrequencyResponse,
} from "../src/differential/mna2x2";
import { buildComparePresets, compareDiffDesigns } from "../src/differential/compare";
import { buildGilbertVisualData, compareActiveLoads } from "../src/differential/sweeps";

describe("Differential Lab · Basic Pair & Current Steering", () => {
  it("satisfies zero-DM operating point, sum ID1+ID2=ISS, odd Idiff symmetry, and even VP symmetry", () => {
    const d = defaultDiffDesign("basic");
    const a = analyzeDifferential(d);
    const iss = d.values.iss;

    expect(a.point.id1).toBeCloseTo(iss / 2, 12);
    expect(a.point.id2).toBeCloseTo(iss / 2, 12);
    expect(a.point.id1 + a.point.id2).toBeCloseTo(iss, 12);
    expect(a.point.gmLarge).toBeCloseTo(a.eff.gmAvg, 10);

    // Odd symmetry of Idiff and even symmetry of VP across [-0.5V, +0.5V]
    for (const vd of [0.02, 0.08, 0.18, 0.35, 0.6]) {
      const pos = solveLargeSignalPoint(
        vd,
        d.values.vcm,
        iss,
        a.eff.kN,
        d.values.vth0,
        d.values.vdd,
        d.values.rd,
        d.values.rd,
        0,
      );
      const neg = solveLargeSignalPoint(
        -vd,
        d.values.vcm,
        iss,
        a.eff.kN,
        d.values.vth0,
        d.values.vdd,
        d.values.rd,
        d.values.rd,
        0,
      );
      expect(pos.id1 + pos.id2).toBeCloseTo(iss, 12);
      expect(neg.id1 + neg.id2).toBeCloseTo(iss, 12);
      expect(pos.id1).toBeGreaterThanOrEqual(0);
      expect(pos.id2).toBeGreaterThanOrEqual(0);
      expect(pos.idiff).toBeCloseTo(-neg.idiff, 12);
      expect(pos.vp).toBeCloseTo(neg.vp, 12);
    }
  });

  it("clamps cleanly at full steering boundary |Vdiff| >= sqrt(2)*VOV0 with Gm = 0", () => {
    const d = defaultDiffDesign("basic");
    const a = analyzeDifferential(d);
    const vMax = Math.SQRT2 * a.eff.vov0;
    expect(a.linear.vdiffMaxFull).toBeCloseTo(vMax, 10);

    const beyondPos = solveLargeSignalPoint(
      vMax * 1.4,
      d.values.vcm,
      d.values.iss,
      a.eff.kN,
      d.values.vth0,
      d.values.vdd,
      d.values.rd,
      d.values.rd,
      0,
    );
    expect(beyondPos.fullySteered).toBe(true);
    expect(beyondPos.id1).toBeCloseTo(d.values.iss, 12);
    expect(beyondPos.id2).toBe(0);
    expect(beyondPos.gmLarge).toBe(0);

    const beyondNeg = solveLargeSignalPoint(
      -vMax * 1.4,
      d.values.vcm,
      d.values.iss,
      a.eff.kN,
      d.values.vth0,
      d.values.vdd,
      d.values.rd,
      d.values.rd,
      0,
    );
    expect(beyondNeg.id1).toBe(0);
    expect(beyondNeg.id2).toBeCloseTo(d.values.iss, 12);
    expect(beyondNeg.gmLarge).toBe(0);
  });

  it("distinguishes single-ended vs differential port impedances and branch vs port Gm cleanly", () => {
    const d = defaultDiffDesign("basic");
    d.patches.clm = true;
    const a = analyzeDifferential(d);
    const rParallel = (d.values.rd * a.eff.ro1) / (d.values.rd + a.eff.ro1);

    expect(a.matrix.routHalf).toBeCloseTo(rParallel, 6);
    expect(a.matrix.routDm).toBeCloseTo(2 * rParallel, 6);
    // True single-ended port resistance at out1 with ideal tail (VP floats via M2 ~ 1/gm): RD || ~2*ro > RD || ro
    expect(a.matrix.routSe1).toBeGreaterThan(rParallel);
    expect(a.matrix.gmBranchDiff!).toBeCloseTo(a.eff.gmAvg, 10);
    expect(a.matrix.gmPortNorton!).toBeCloseTo(a.eff.gmAvg / 2, 10);
    // Exact port identity: A_DM-DM = -Gm_port * Rout_DM = -gm * (RD || ro)
    expect(a.matrix.aDmDm!).toBeCloseTo(-a.eff.gmAvg * rParallel, 8);
    expect(a.matrix.aDmDm!).toBeCloseTo(
      -a.matrix.gmPortNorton! * a.matrix.routDm,
      8,
    );
    expect(a.matrix.avSe1Dm!).toBeCloseTo((-a.eff.gmAvg * rParallel) / 2, 8);
    expect(a.matrix.avSe2Dm!).toBeCloseTo((+a.eff.gmAvg * rParallel) / 2, 8);
  });
});

describe("Differential Lab · VP Explorer & Common-Mode Response", () => {
  it("tracks VP = VCM - VGS under ideal tail, vp_DM = 0 at zero DM, and non-zero large-signal VP shift", () => {
    const d = defaultDiffDesign("basic");
    const a1 = analyzeDifferential(d);
    const dShift = { ...d, values: { ...d.values, vcm: d.values.vcm + 0.15 } };
    const a2 = analyzeDifferential(dShift);

    // Ideal tail: delta VP == delta VCM
    expect(a2.dcZeroDm.vp - a1.dcZeroDm.vp).toBeCloseTo(0.15, 10);
    expect(a1.matrix.vpOverVcm).toBeCloseTo(1, 10);
    expect(a1.matrix.vpOverVid).toBe(0);

    // Large-signal differential input strictly shifts VP upward!
    const dLarge = { ...d, values: { ...d.values, vdiff: 0.2 } };
    const aLarge = analyzeDifferential(dLarge);
    expect(aLarge.point.vp).toBeGreaterThan(a1.dcZeroDm.vp + 0.01);
  });

  it("matches exact closed-form vp/vcm with finite RSS, ro, and gmb against MNA", () => {
    const d = defaultDiffDesign("common-mode");
    d.patches.rss = true;
    d.patches.clm = true;
    d.patches.body = true;
    d.patches.cp = false;
    d.bodyTie = "ground";

    const eff = resolveEffective(d);
    const m = solveTransferMatrix(d, eff);

    const gds = 1 / eff.ro1;
    const expectedVpOverVcm =
      eff.gmAvg /
      (eff.gmAvg +
        eff.gmb1 +
        gds +
        (1 + gds * d.values.rd) / (2 * eff.rss));
    expect(m.vpOverVcm!).toBeCloseTo(expectedVpOverVcm, 10);

    // Ideal RSS -> infinity drives A_CM-CM -> 0 without changing matched DM gain
    const dIdeal = { ...d, patches: { ...d.patches, rss: false } };
    const mIdeal = solveTransferMatrix(dIdeal, resolveEffective(dIdeal));
    expect(mIdeal.aCmCm!).toBeCloseTo(0, 10);
    expect(m.aDmDm!).toBeCloseTo(mIdeal.aDmDm!, 9);
  });
});

describe("Differential Lab · Source Degeneration (Classic & Split-Tail 2RS)", () => {
  it("reduces to basic pair when RS=0, scales Gm=gm/D, extends steering boundary, and removes DC drop in split-tail", () => {
    const d0 = defaultDiffDesign("degenerated");
    d0.values.rs = 0;
    const a0 = analyzeDifferential(d0);
    const aBasic = analyzeDifferential(defaultDiffDesign("basic"));
    expect(a0.matrix.aDmDm!).toBeCloseTo(aBasic.matrix.aDmDm!, 10);

    const dClassic = defaultDiffDesign("degenerated");
    dClassic.values.rs = 1500;
    dClassic.patches.clm = true;
    dClassic.patches.body = true;
    const aC = analyzeDifferential(dClassic);

    // Exact D-factor verification: Gm = gm / D and Gm * Ro_eff = gm * ro
    const D = 1 + (aC.eff.gmAvg + aC.eff.gmb1) * 1500 + 1500 / aC.eff.ro1;
    expect(aC.eff.dFactor).toBeCloseTo(D, 10);
    expect(aC.matrix.gmBranchDiff!).toBeCloseTo(aC.eff.gmAvg / D, 9);
    expect(aC.linear.vdiffMaxFull).toBeCloseTo(
      Math.SQRT2 * aC.eff.vov0 + dClassic.values.iss * 1500,
      10,
    );
    expect(aC.linear.vrsDcDrop).toBeCloseTo(0.5 * dClassic.values.iss * 1500, 10);
    expect(aC.point.gmLarge).toBeCloseTo(
      aC.eff.gmAvg / (1 + aC.eff.gmAvg * 1500),
      8,
    );

    // Split-tail 2RS: identical DM gain & steering boundary, ZERO DC drop across 2RS!
    const dSplit = { ...dClassic, degenTopo: "split-tail" as const };
    const aS = analyzeDifferential(dSplit);
    expect(aS.matrix.aDmDm!).toBeCloseTo(aC.matrix.aDmDm!, 9);
    expect(aS.linear.vdiffMaxFull).toBeCloseTo(aC.linear.vdiffMaxFull, 10);
    expect(aS.linear.vrsDcDrop).toBe(0);
  });
});

describe("Differential Lab · Mismatch, 2x2 Matrix, CMRR & Tail Capacitance CP", () => {
  it("yields exact zero CM-DM and infinite CMRR when symmetric, and matches analytical A_CM-DM under RD/gm mismatch", () => {
    const sym = defaultDiffDesign("mismatch");
    sym.patches.mismatch = false;
    sym.patches.rss = true;
    sym.patches.clm = false;
    sym.patches.body = false;
    const aSym = analyzeDifferential(sym);
    expect(aSym.matrix.aCmDm).toBe(0);
    expect(aSym.matrix.cmrrDiff).toBe(Infinity);
    expect(aSym.matrix.cmrrDiffDb).toBe(Infinity);

    // Pure RD mismatch: A_CM-DM = gm * deltaRD / (1 + 2*gm*RSS)
    const misRd = {
      ...sym,
      patches: { ...sym.patches, mismatch: true },
      values: {
        ...sym.values,
        deltaRdPct: 10,
        deltaGmPct: 0,
        deltaWlPct: 0,
        deltaRoPct: 0,
      },
    };
    const aRd = analyzeDifferential(misRd);
    const deltaRd = misRd.values.rd * 0.1;
    const expectedRd =
      (aRd.eff.gmAvg * deltaRd) / (1 + 2 * aRd.eff.gmAvg * misRd.values.rss);
    expect(aRd.matrix.aCmDm!).toBeCloseTo(expectedRd, 10);

    // Pure gm mismatch: A_CM-DM = -deltaGm * RD / (1 + (gm1+gm2)*RSS)
    const misGm = {
      ...sym,
      paramMode: "small-signal" as const,
      patches: { ...sym.patches, mismatch: true },
      values: {
        ...sym.values,
        deltaRdPct: 0,
        deltaGmPct: 8,
        deltaWlPct: 0,
        deltaRoPct: 0,
      },
    };
    const aGm = analyzeDifferential(misGm);
    const dGm = aGm.eff.gm1 - aGm.eff.gm2;
    const expectedGm =
      (-dGm * misGm.values.rd) /
      (1 + (aGm.eff.gm1 + aGm.eff.gm2) * misGm.values.rss);
    expect(aGm.matrix.aCmDm!).toBeCloseTo(expectedGm, 10);

    // Raising RSS increases full-differential CMRR
    const higherRss = {
      ...misGm,
      values: { ...misGm.values, rss: misGm.values.rss * 5 },
    };
    expect(analyzeDifferential(higherRss).matrix.cmrrDiff!).toBeGreaterThan(
      aGm.matrix.cmrrDiff!,
    );

    // Single-ended CMRR differs cleanly from full-differential CMRR when symmetric!
    expect(aSym.matrix.cmrrSe).not.toBe(Infinity);
    expect(aSym.matrix.cmrrDiff).toBe(Infinity);
  });

  it("shows CMRR(f) degradation at high frequency when tail CP shunts RSS", () => {
    const d = defaultDiffDesign("mismatch");
    d.patches.cp = true;
    d.patches.rss = true;
    d.patches.mismatch = true;
    d.values.cp = 500e-15;
    const sweep = sweepTailFrequencyResponse(d, resolveEffective(d), 24);
    const lf = sweep[0];
    const hf = sweep[sweep.length - 1];
    expect(hf.zssMag).toBeLessThan(lf.zssMag * 0.05);
    expect(hf.cmrrDb!).toBeLessThan(lf.cmrrDb! - 10);
  });
});

describe("Differential Lab · ICMR, Active Loads, Cascode & Gilbert Cell", () => {
  it("detects tail triode at low VCM and input triode at high VCM, and catches unbounded ideal CS load", () => {
    const d = defaultDiffDesign("icmr");
    const nominal = analyzeDifferential(d);
    expect(nominal.icmr.allSaturated).toBe(true);

    const lowVcm = analyzeDifferential({
      ...d,
      values: { ...d.values, vcm: 0.4 },
    });
    expect(lowVcm.icmr.allSaturated).toBe(false);
    expect(lowVcm.icmr.satChecks.find((c) => c.name === "M3")?.region).not.toBe(
      "saturation",
    );

    const highVcm = analyzeDifferential({
      ...d,
      values: { ...d.values, vcm: 1.95 },
    });
    expect(highVcm.icmr.allSaturated).toBe(false);
    expect(highVcm.icmr.satChecks.find((c) => c.name === "M1")?.region).toBe(
      "triode",
    );

    // Pure ideal PMOS CS load with CLM off -> unbounded gain cleanly reported (never NaN)
    const idealPmos = defaultDiffDesign("active-load");
    idealPmos.load = "pmos-cs";
    idealPmos.patches.clm = false;
    idealPmos.values.roP = Infinity;
    const aUnb = analyzeDifferential(idealPmos);
    expect(aUnb.matrix.status).toBe("unbounded");
    expect(aUnb.matrix.aDmDm).toBeNull();
  });

  it("raises gain smoothly with Hybrid Active Load alpha while staying bounded by finite ro", () => {
    const d0 = defaultDiffDesign("active-load");
    d0.load = "hybrid";
    d0.patches.clm = true;
    d0.values.alpha = 0;
    const dMid = { ...d0, values: { ...d0.values, alpha: 0.75 } };
    const dHi = { ...d0, values: { ...d0.values, alpha: 0.98 } };

    const g0 = Math.abs(analyzeDifferential(d0).matrix.aDmDm!);
    const gMid = Math.abs(analyzeDifferential(dMid).matrix.aDmDm!);
    const gHi = Math.abs(analyzeDifferential(dHi).matrix.aDmDm!);

    expect(gMid).toBeGreaterThan(g0);
    expect(gHi).toBeGreaterThan(gMid);
    expect(Number.isFinite(gHi)).toBe(true);

    const loadTable = compareActiveLoads(dMid);
    expect(loadTable).toHaveLength(4);
  });

  it("verifies Cascode gain boost over plain diff pair and exact Gilbert Cell polarity reversal", () => {
    const plain = defaultDiffDesign("cascode");
    plain.cascodeMode = "none";
    const both = defaultDiffDesign("cascode");
    both.cascodeMode = "both";
    expect(Math.abs(analyzeDifferential(both).matrix.aDmDm!)).toBeGreaterThan(
      Math.abs(analyzeDifferential(plain).matrix.aDmDm!) * 10,
    );

    // Gilbert Cell checks
    const g = defaultDiffDesign("gilbert");
    g.gilbertMode = "manual";

    const gZero = analyzeDifferential({
      ...g,
      values: { ...g.values, gilbertRatio: 0.5 },
    });
    expect(gZero.gilbert.iss1 + gZero.gilbert.iss2).toBeCloseTo(g.values.iss, 12);
    expect(gZero.gilbert.avNet).toBeCloseTo(0, 12);
    expect(gZero.gilbert.polarity).toBe("zero");

    const gPos = analyzeDifferential({
      ...g,
      values: { ...g.values, gilbertRatio: 0.8 },
    });
    const gNeg = analyzeDifferential({
      ...g,
      values: { ...g.values, gilbertRatio: 0.2 },
    });
    expect(gPos.gilbert.avNet).toBeCloseTo(-gNeg.gilbert.avNet, 10);

    // Full steering to side A recovers single diff pair gain -RD*sqrt(K*ISS)
    const gFull = analyzeDifferential({
      ...g,
      values: { ...g.values, gilbertRatio: 1.0 },
    });
    expect(gFull.gilbert.avNet).toBeCloseTo(gFull.vga.av, 10);

    const vis = buildGilbertVisualData(g, resolveEffective(g));
    expect(vis.gainCurve.length).toBeGreaterThan(20);
    expect(vis.spectrum.length).toBe(12);
  });

  it("validates all 10 comparison presets cleanly", () => {
    const presets = buildComparePresets();
    expect(presets).toHaveLength(10);
    for (const pr of presets) {
      const cmp = compareDiffDesigns(pr.a, pr.b);
      expect(cmp.rows.length).toBeGreaterThanOrEqual(8);
    }
  });
});
