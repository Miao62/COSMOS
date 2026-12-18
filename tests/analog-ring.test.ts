import { it, describe, expect } from "vitest";
import { stepAnalysis, assessLoop } from "../src/analog/loop";
import { tf, TAU } from "../src/spectral/math";
// Unit-DC second order response. Its extrema occur at exactly k*pi/wd.
// Bracket the last band crossing using this closed-form reference, independent
// of the partial-fraction and envelope implementation.
function expected(z: number, band: number) {
  const w = Math.sqrt(1 - z * z),
    k = Math.floor((-Math.log(band) * w) / (Math.PI * z));
  const residual = (t: number) =>
    Math.abs(Math.exp(-z * t) * (Math.cos(w * t) + (z / w) * Math.sin(w * t)));
  let l = (k * Math.PI) / w,
    h = l + Math.PI / (2 * w) + Math.asin(z) / w;
  for (let i = 0; i < 62; i++) {
    const m = (l + h) / 2;
    if (residual(m) > band) l = m;
    else h = m;
  }
  return (l + h) / 2;
}
describe("end of the final out-of-band lobe", () => {
  it.each([0.2, 0.05, 0.002, 0.0001, 1e-6, 1e-8])(
    "isolates even a very narrow last crest for ζ=%s",
    (z) => {
      const h = tf(1, [1, 2 * z, 1]);
      const exact = expected(z, 0.01);
      for (const count of [59, 801]) {
        const s = stepAnalysis(h, { count, amplitude: -2 });
        expect(s.stable).toBe(true);
        expect(s.overshoot).toBeCloseTo(
          100 * Math.exp((-Math.PI * z) / Math.sqrt(1 - z * z)),
          5,
        );
        expect(Math.abs(s.settling / exact - 1)).toBeLessThan(1e-9);
        expect(s.rise).toBeGreaterThan(0);
      }
    },
  );
  it.each([7.9, 7.95, 7.99, 7.999])(
    "matches a near-critical three-pole analytic transient at K=%s",
    (K) => {
      // (1+s)^3 + K. At late times the real-pole contribution is below
      // floating-point resolution. Bound the last possible peak by the pair.
      const q = Math.cbrt(K),
        a = q / 2 - 1,
        b = (Math.sqrt(3) * q) / 2;
      const x = (a * ((q * q) / 4 - b * b) - b * (q * b)) * 3;
      const y = (a * q * b + b * ((q * q) / 4 - b * b)) * 3;
      const u = ((1 + K) * x) / (x * x + y * y),
        v = (-(1 + K) * y) / (x * x + y * y);
      const residual = (t: number) =>
        Math.abs(
          2 * Math.exp(a * t) * (u * Math.cos(b * t) - v * Math.sin(b * t)),
        );
      let h = Math.log(0.01 / (2 * Math.hypot(u, v))) / a,
        l = h;
      const dt = Math.PI / (b * 5000);
      while (residual(l) <= 0.01 && h - l < (4 * Math.PI) / b) l -= dt;
      expect(residual(l)).toBeGreaterThan(0.01);
      h = l + dt;
      for (let i = 0; i < 50; i++) {
        const mid = (l + h) / 2;
        if (residual(mid) > 0.01) l = mid;
        else h = mid;
      }
      const w = TAU * 1e6,
        T = assessLoop(tf(K, [1, 3 / w, 3 / w ** 2, 1 / w ** 3]), 1);
      for (const count of [251, 801, 1103]) {
        const s = stepAnalysis(T.closed, { count });
        expect(s.stable).toBe(true);
        expect(Math.abs((s.settling * w) / l - 1)).toBeLessThan(1e-8);
      }
    },
  );
});
