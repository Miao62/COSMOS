import type { Params } from "../../studio/types";
import { tf, abs, grid, at, TAU, db } from "../../spectral/math";
import { analyzeLoop } from "../loop";
import { unitStep } from "../step";
import {
  budget,
  spectrum,
  thermal,
  type NoiseSource,
} from "../../spectral/noise";
import { bandPoint } from "./bandgap";

// Fig. 12.26 with CΣ in parallel with Rout at node P.
// vP / ix = R (1+sτa) / [(1+sτa)(1+sRCΣ)+L0].
// At CΣ=0 this is exactly the single-pole result in the text.
export function referenceLoop(p: Params) {
  const g = bandPoint(p);
  const cap = p.bgPar + (p.bgBypass ? p.bgCL : 0);
  const tauA = 1 / (TAU * p.bgPole),
    tauP = p.bgRo * cap;
  const poles = [1, tauA + tauP, tauA * tauP];
  const A = tf(p.bgLoop, poles),
    beta = p.bgReverse ? -1 : 1;
  const loop = analyzeLoop(A, beta, { lo: 1, hi: 1e10, count: 261 });
  const D = loop.closed.d;
  const Z = tf([p.bgRo, p.bgRo * tauA], D);
  // A calibrated line-regulation path plus capacitive supply feedthrough.
  // Cfeed is a fraction of the original parasitic, not of an added bypass.
  const feed = p.bgHF * p.bgPar * p.bgRo;
  const supply = tf([g.line * (1 + p.bgLoop), feed, feed * tauA], D);
  const f = loop.f;
  const H = f.map((x) => abs(at(supply, x)));
  const psrr = H.map((x) => (x > 0 ? -db(x) : NaN));
  return {
    g,
    loop,
    cap,
    tauA,
    tauP,
    Z,
    supply,
    f,
    H,
    psrr,
    z: f.map((x) => abs(at(Z, x))),
    valid: g.coreValid && loop.stable,
  };
}

export function loadPulse(p: Params, m = referenceLoop(p)) {
  const { Z, loop } = m,
    width = p.bgWidth;
  const decay = 1 / Math.max(1, -Math.max(...loop.poles.map((z) => z.re)));
  const fast = 1 / Math.max(1, ...loop.poles.map(abs));
  const end = width + 11 * decay;
  const transient = unitStep(Z);
  const front = grid(
    Math.min(fast / 1000, width / 1000),
    Math.min(width, 5 * fast),
    121,
  );
  // Sample both edges independently so that a short pulse remains resolvable
  // even when the bypass creates a much slower envelope.
  const t = Array.from(
    new Set([
      ...grid(0, width, 241, false),
      ...front,
      ...front.map((a) => width + a),
      ...grid(width, end, 650, false),
    ]),
  ).sort((a, b) => a - b);
  const gate = (u: number) =>
    m.valid
      ? -p.bgLoad *
        (transient.sample(u) - (u >= width ? transient.sample(u - width) : 0))
      : NaN;
  const vp = t.map(gate),
    coupled = vp.map((v) => -p.bgCopyGm * v);
  const input = t.map((u) => (u < width ? p.bgLoad : 0));
  const peak = Math.max(...vp.map(Math.abs)),
    pp = Math.max(...vp) - Math.min(...vp);
  let last = -1;
  for (let i = 0; i < t.length; i++)
    if (t[i] >= width && Math.abs(vp[i]) > peak * 0.01) last = i;
  let recovery = m.valid ? 0 : NaN;
  if (last === t.length - 1) recovery = NaN;
  else if (last >= 0) {
    let a = t[last],
      b = t[last + 1];
    for (let j = 0; j < 40; j++) {
      const c = (a + b) / 2;
      if (Math.abs(gate(c)) > peak * 0.01) a = c;
      else b = c;
    }
    recovery = b - width;
  }
  const events = [
    0,
    t[vp.indexOf(Math.min(...vp))],
    width,
    width + recovery,
    end,
  ]
    .filter(Number.isFinite)
    .sort((a, b) => a - b);
  const large = m.valid && peak > Math.max(1e-3, m.g.u * 0.2);
  return {
    t,
    vp,
    input,
    coupled,
    peak,
    pp,
    recovery,
    width,
    end,
    events,
    large,
  };
}

export function referenceNoise(p: Params, m = referenceLoop(p)) {
  // The error amplifier is referred to its input; closed-loop error-to-P
  // gain is A0/D. A0 is inferred from the equivalent DC sensor slope.
  const sensor = (m.g.u * p.kp * p.wlP) / Math.max(1e-12, m.g.G);
  const gain = p.bgLoop / Math.max(1e-12, sensor);
  const error = tf(gain, m.loop.closed.d);
  const h = (f: number) => at(error, f);
  const sources: NoiseSource[] = [
    {
      device: "Rout",
      from: "P",
      to: "0",
      unit: "A²/Hz",
      kind: "thermal",
      psd: () => thermal(p.temp, 1 / p.bgRo),
      h: (f) => at(m.Z, f),
    },
    {
      device: "R 检测",
      from: "Y",
      to: "X",
      unit: "V²/Hz",
      kind: "thermal",
      psd: () => thermal(p.temp, 1 / Math.max(1e-12, m.g.G)),
      h,
    },
    {
      device: "运放白噪声",
      from: "Y",
      to: "X",
      unit: "V²/Hz",
      kind: "white",
      psd: () => p.bgEn ** 2,
      h,
    },
    {
      device: "运放 1/f",
      from: "Y",
      to: "X",
      unit: "V²/Hz",
      kind: "flicker",
      psd: (f) => (p.bgEn ** 2 * p.bgCorner) / f,
      h,
    },
  ];
  const good = p.noiseL > 0 && p.noiseH > p.noiseL && m.valid;
  const f = good ? grid(p.noiseL, p.noiseH, 501) : grid(1, 1e8, 201);
  const rows = f.map((x) => spectrum(sources, x)),
    report = budget(sources, f, rows);
  return {
    f,
    good,
    report,
    rms: good ? report.rms : NaN,
    asd: rows.map((r) => (good ? Math.sqrt(r.total) : NaN)),
    curves: sources.map((_, i) =>
      rows.map((r) => (good ? Math.sqrt(r.parts[i]) : NaN)),
    ),
  };
}
