import { describe, test, expect } from "vitest";
import { init, labs, initialPatches } from "../src/spectral/catalog";
import {
  abs,
  phase,
  c,
  add,
  sub,
  mul,
  div,
  jw,
  at,
  tf,
  series,
  dc,
  TAU,
  db,
  grid,
  par,
  roots,
  reconstruct,
  factor,
  bode,
  metrics,
  crossings,
  eng,
  unwrap,
  powerDb,
} from "../src/spectral/math";
import {
  cascade,
  commonGate,
  commonSource,
  cascode,
  differential,
  element,
  follower,
  miller,
  ota,
  patchSweep,
  rc,
} from "../src/spectral/frequency";
import {
  gateEquivalent,
  oneSided,
  twoSided,
  thermal,
  mosThermal,
  ktc,
  kB,
  flicker,
  enbw,
  rcVariance,
  statistics,
  correlated,
  integrate,
  spectrum,
  sources,
} from "../src/spectral/noise";
import {
  feedback,
  closeLoop,
  capFeedback,
  ports,
  loading,
  convert,
  nonlinear,
  distortion,
  stepResponse,
  stabilityAPI,
  type TwoPortNetwork,
} from "../src/spectral/feedback";
import { feedbackView, frequencyView, noiseView } from "../src/spectral/views";
const p = init("cs"),
  near = (n: number, v: number, t = 1e-7) =>
    expect(Math.abs(n - v)).toBeLessThanOrEqual(t * Math.abs(v) + 1e-30);
describe("06 · Frequency", () => {
  test("complex operations and frequency units", () => {
    const a = c(2, 3),
      b = c(1, -2);
    expect(add(a, b)).toEqual(c(3, 1));
    expect(sub(a, b)).toEqual(c(1, 5));
    near(abs(div(mul(a, b), b)), abs(a));
    expect(jw(1)).toEqual(c(0, TAU));
    expect([1, 1e3, 1e6, 1e9].map((n) => eng(n, "Hz"))).toEqual([
      "1 Hz",
      "1 kHz",
      "1 MHz",
      "1 GHz",
    ]);
    expect(eng(1e-15, "F")).toBe("1 fF");
    expect(eng(1e-12, "F")).toBe("1 pF");
    expect(eng(1000, "Ω")).toBe("1 kΩ");
  });
  test("RC pole −3.0103 dB, −45 degrees", () => {
    const v = at(rc(1e3, 1e-12), 1e9 / TAU);
    near(db(abs(v)), -3.0103, 1e-6);
    near(phase(v), -45);
  });
  test("zero gain and DC singular cases", () => {
    expect(dc(rc(50, 1e-9, true))).toBe(0);
    expect(dc(tf(1, [0, 1]))).toBe(Infinity);
    expect(dc(tf([0, 2], [0, 3]))).toBeCloseTo(2 / 3);
  });
  test("LHP cancellation and all-pass phase", () => {
    const l = { right: false, pole: true, hz: 1e3 },
      z = { ...l, pole: false },
      f = [10, 1e3, 1e10];
    const a = patchSweep(f, 1, [l, z]),
      b = patchSweep(f, 1, [l, { ...z, right: true }]);
    expect(a.mag).toEqual([0, 0, 0]);
    expect(a.angle).toEqual([0, 0, 0]);
    expect(b.mag).toEqual([0, 0, 0]);
    near(b.angle[1], -90);
    near(b.angle[2], -180, 1e-5);
    expect(patchSweep(f, 1, [l], true).mag[2]).toBe(-140);
    expect(patchSweep([1e3], 1, [{ ...l, right: true }]).angle[0]).toBeCloseTo(
      45,
    );
  });
  test("root reconstruction, conjugate pair and multiplicity", () => {
    const h = series(
      element({ pole: true, right: false, hz: 10, pair: true, zeta: 0.15 }),
      tf([2, -1], [1, 0.3]),
    );
    const g = reconstruct(factor(h));
    for (const f of [0, 10, 1e4]) near(abs(at(g, f)), abs(at(h, f)));
    expect(roots([1, 2, 1])).toHaveLength(2);
  });
  test("phase unwrap, multiple crossings", () => {
    expect(unwrap([179, -178, -171])).toEqual([179, 182, 189]);
    expect(crossings([1, 10, 100], [2, -2, 2], 0)).toHaveLength(2);
  });
  test("CS exact zero, degeneration of order", () => {
    const z = commonSource(p);
    near(roots(z.exact.n)[0].re, p.gm / p.gd);
    near(dc(z.exact), -p.gm * par(p.rd, p.ro));
    expect(commonSource({ ...p, rs: 0 }).exact.d).toHaveLength(2);
    expect(commonSource({ ...p, gd: 0 }).exact.n).toHaveLength(1);
  });
  test("SF LHP zero and Rout cancellation", () => {
    const v = follower({ ...p, rs: 1 / p.gm });
    near(roots(v.exact.n)[0].re, -p.gm / p.gs);
    for (const f of [1, 1e8, 1e13]) near(abs(at(v.zout, f)), 1 / p.gm);
  });
  test("CG DC and Miller", () => {
    const G = p.gm + p.gmb;
    near(dc(commonGate(p).exact), (G * p.rd) / (1 + G * p.rs));
    expect(miller(1, 0).cout).toBeNull();
    near(miller(1, -4).cin, 5);
  });
  test("Cascode three poles, non-zero feedthrough and reduced capacitance", () => {
    const h = cascode(p);
    expect(h.ci).toBeGreaterThan(cascode({ ...p, gm2: 2 * p.gm2 }).ci);
    expect(h.exact.d).toHaveLength(4);
    near(roots(h.exact.n)[0].re, p.gm / p.gd);
    near(
      dc(h.exact),
      (-p.gm * (p.gm2 + p.gmb + 1 / p.ro2)) /
        ((1 / p.ro + p.gm2 + p.gmb + 1 / p.ro2) * (1 / p.ro2 + 1 / p.rd) -
          (p.gm2 + p.gmb + 1 / p.ro2) / p.ro2),
    );
  });
  test("OTA fast plus slow, mirror goes to one half", () => {
    const o = ota(p);
    near(abs(at(o.mirror, 1e18)), 0.5);
    for (const f of [0, 1e3, 1e8, 1e11])
      near(abs(add(at(o.fast, f), at(o.slow, f))), abs(at(o.exact, f)));
  });
  test("differential AC half circuit and CMRR", () => {
    const d = differential({ ...p, mis: 0 });
    near(abs(d.response(1e7)), abs(at(d.half, 1e7)));
    expect(abs(d.response(1e7, true))).toBe(0);
    const m = differential(p);
    const ratio = (f: number) => abs(m.response(f)) / abs(m.response(f, true));
    // Hcm = gm (Z2-Z1)/(1+2gm Zss), Hdm = -gm(Z1+Z2)/2.
    for (const f of [1, 1e6, 1e8, 1e9]) {
      const z = (r: number) => div(c(r), c(1, TAU * f * r * p.cl)),
        z1 = z(p.rd),
        z2 = z(p.rd * (1 + p.mis));
      const D = add(c(1), mul(c(2 * p.gm), at(m.zss, f)));
      near(ratio(f), (abs(add(z1, z2)) * abs(D)) / (2 * abs(sub(z2, z1))));
    }
    expect(ratio(1)).toBeGreaterThan(ratio(1e8));
  });
  test("cascade bandwidth", () => {
    const q = cascade(p.gm, p.rd, p.cl, 4);
    near(abs(at(q.exact, q.single * q.ratio)), dc(q.exact) / Math.SQRT2);
    near(q.gbw, p.gm / (TAU * p.cl));
  });
});
describe("07 · Noise", () => {
  test("resistor and kT/C", () => {
    near(Math.sqrt(thermal(300, 1000)), 4.07e-9, 0.001);
    near(ktc(300, 1e-12), 64.36e-6, 0.001);
    for (const r of [1, 1e3, 1e8]) near(rcVariance(300, r, 1e-12), kB * 300e12);
  });
  test("PSD and spectrum conventions", () => {
    expect(oneSided(3)).toBe(6);
    expect(twoSided(6)).toBe(3);
    expect(oneSided(3, true)).toBe(3);
    expect(powerDb(10)).toBe(10);
    near(enbw(1), 1.570796, 0.000001);
  });
  test("correlation endpoints and independent sources", () => {
    expect([0, 1, -1].map((q) => correlated(1, 1, q))).toEqual([2, 4, 0]);
  });
  test("seeded white time series, Parseval and expected RMS", () => {
    const q = statistics(42, 0, 0.1, 1e6);
    expect(q.sum).toEqual(statistics(42, 0, 0.1, 1e6).sum);
    near(q.rms, 0.1 * Math.SQRT2, 0.04);
    near((q.psd.reduce((a, b) => a + b) * 1e6) / 4096, q.variance);
    expect(statistics(22, -1, 0.1, 4e3, true).rms).toBe(0);
  });
  test("MOS area, transconductance scaling", () => {
    near(
      mosThermal(300, p.gamma, 2 * p.gm),
      mosThermal(300, p.gamma, p.gm) / 2,
    );
    near(
      flicker(p.K, p.cox, 2 * p.w, 2 * p.l, 1),
      flicker(p.K, p.cox, p.w, p.l, 1) / 4,
    );
  });
  test("numerical and analytic integration", () => {
    const f = grid(1, 1e11, 1500);
    near(
      integrate(
        f,
        f.map((x) => thermal(300, 1e3) / (1 + (TAU * x * 1e-9) ** 2)),
      ),
      rcVariance(300, 1e3, 1e-12, 1, 1e11),
      0.0001,
    );
  });
  test("injection PSD sum and tail cancellation", () => {
    const a = sources("pairNoise", { ...p, mis: 0 }),
      s = spectrum(a.src, 100);
    near(
      s.parts.reduce((a, b) => a + b),
      s.total,
    );
    expect(s.parts.at(-1)).toBe(0);
    const other = sources("pairNoise", p);
    expect(spectrum(other.src, 100).parts.at(-1)).toBeGreaterThan(0);
    near(
      s.total / abs(a.gain(100)) ** 2,
      8 * kB * p.temp * (p.gamma / p.gm + 1 / (p.gm ** 2 * p.rd)) +
        2 * flicker(p.K, p.cox, p.w, p.l, 100),
    );
  });
  test("CS, active, complementary, follower and CG limits", () => {
    const t = 4 * kB * p.temp,
      g = p.gm,
      y = p.gamma,
      b = p.gm2,
      r = p.rd;
    const exp = [
      y / g + 1 / (g * g * r),
      y * (1 / g + b / g ** 2),
      y / (g + b),
      y * (1 / g + b / g ** 2),
      (y * g + 1 / r) / (g + p.gmb) ** 2,
    ];
    exp.forEach((v, i) => {
      const a = sources("single", { ...p, amp: i, K: 0 });
      near(spectrum(a.src, 1).total / abs(a.gain(1)) ** 2, t * v);
    });
  });
  test("mirror N² and N scaling plus RB", () => {
    const a = sources("mirrorNoise", p),
      s = spectrum(a.src, 0);
    near(s.parts[0] / s.parts[1], p.ratio);
    expect(s.parts[2]).toBeGreaterThan(0);
    expect(spectrum(a.src, 1e10).parts[0]).toBeLessThan(s.parts[0]);
  });
  test("input covariance term", () => {
    const a = sources("refer", { ...p, rho: -1 });
    const s = spectrum(a.src, 0, a.links);
    near(s.total, (Math.sqrt(s.parts[0]) - Math.sqrt(s.parts[1])) ** 2);
  });
  test("CG equivalent voltage and current are correlated through RD", () => {
    const a = gateEquivalent(p, 1);
    near(a.i, thermal(p.temp, 1 / p.rd));
    near(a.cross, a.i / (p.gm + p.gmb));
    expect(a.total).toBeGreaterThan(a.v + a.i * p.zs ** 2);
  });
  test("reject divergent integration", () => {
    expect(noiseView("mos", { ...p, low: 0 }).warnings.length).toBeGreaterThan(
      0,
    );
  });
});
describe("08 · Feedback", () => {
  test("D correction, gain and error", () => {
    const q = feedback("loop", p);
    near(q.cl, 9.90099, 1e-6);
    near(100 / q.D, 0.9901, 1e-5);
    near(q.poles[0].re, -TAU * p.fp * q.D);
    near(q.cl * q.D, p.a);
  });
  test("dynamic beta and characteristic equation", () => {
    const q = feedback("loop", { ...p, multi: 1, dynamic: 1 }),
      m = stabilityAPI(q);
    expect(q.poles.length).toBe(3);
    expect(m.gainCrossovers.length).toBeGreaterThan(0);
    expect(m.phaseCrossovers.length).toBeGreaterThan(0);
    for (const f of [0, 1e5, 1e7])
      near(abs(at(q.closed, f)), abs(at(q.A, f)) / abs(add(c(1), at(q.T, f))));
  });
  test("two-pole step steady state and initial value", () => {
    const h = feedback("band", { ...p, multi: 1 }).closed;
    const y = stepResponse(h, [0, 1]);
    expect(y[0]).toBeCloseTo(0);
    near(y[1], dc(h));
  });
  test("positive feedback RHP warning", () => {
    expect(feedback("loop", { ...p, sign: 1 }).poles[0].re).toBeGreaterThan(0);
  });
  test.each([
    ["VVF", 10, 0.1],
    ["CVF", 10, 10],
    ["VCF", 0.1, 0.1],
    ["CCF", 0.1, 10],
  ] as const)("port impedance %s", (t, i, o) => {
    expect(ports(t, 10, 1, 1)).toEqual({ rin: i, rout: o });
  });
  test("capacitive gain, feedback and noise gain", () => {
    const u = capFeedback(1, 4, false),
      v = capFeedback(1, 4, true);
    near(u.beta, 0.2);
    near(v.beta, 0.2);
    near(u.ideal, 5);
    near(v.ideal, -4);
    near(v.noiseGain, u.noiseGain);
    expect(feedback("capacitive", p).T).toEqual(
      feedback("capacitive", { ...p, inv: 1 }).T,
    );
  });
  test("input referred invariant in noiseless feedback", () => {
    const q = feedback("fbNoise", p);
    expect(q.network).toBe(0);
    for (const f of [1, 1e6])
      near(
        (q.noise * abs(at(q.closed, f)) ** 2) / abs(at(q.closed, f)) ** 2,
        q.noise,
      );
    expect(feedback("fbNoise", { ...p, rf: 1e3 }).network).toBeGreaterThan(0);
  });
  test("zero loading", () => {
    const q = loading(1000, 0.1, 1e4, 100, 0, 0);
    near(q.open, 1000);
    near(q.closed, 1000 / 101);
    near(q.rin, 1e4 * 101);
    near(q.rout, 100 / 101);
  });
  test("two port round trip and singular rejection", () => {
    const port: TwoPortNetwork = { type: "G", m: [0.001, -0.1, 5, 1000] };
    for (const type of ["Z", "Y", "H"] as const) {
      const m = convert(port, type)!;
      convert({ type, m }, "G")!.forEach((x, i) => near(x, port.m[i]));
    }
    expect(convert({ type: "Z", m: [1, 2, 2, 4] }, "Y")).toBeNull();
  });
  test("nonlinear closure, distortion and step", () => {
    const q = nonlinear(0.1, 10, 0.3, 1);
    near(q.y, Math.tanh(10 * (0.1 - 0.3 * q.y)));
    expect(distortion(0.1, 10, 0.3, 1).thd).toBeLessThan(
      distortion(0.1, 10, 0, 1).thd,
    );
    near(
      stepResponse(tf(1, [1, 1]), grid(0, 1, 100, false)).at(-1)!,
      1 - Math.exp(-1),
    );
  });
});
for (const [ch, list] of Object.entries(labs))
  for (const [id] of list)
    test("finite default " + id, () => {
      const p = init(id),
        r =
          ch === "frequency"
            ? frequencyView(id, p, initialPatches(), 0)
            : ch === "noise"
              ? noiseView(id, p)
              : feedbackView(id, p);
      expect(r.plots.length).toBeGreaterThan(0);
      for (const q of r.plots)
        expect(q.lines[0].y.some(Number.isFinite)).toBe(true);
    });

test("all-pass has no isolated unity crossing", () => {
  const b = bode([1, 2, 3], () => c(1));
  expect(metrics(b, 1).unity).toEqual([]);
  expect(metrics(b, 1).bw).toBeUndefined();
});
test("signed dynamic feedback can become marginal at the origin", () => {
  const q = closeLoop(tf(2, [1, 1]), tf(-0.5));
  expect(q.D).toBe(0);
  expect(q.poles[0].re).toEqual(0);
});
