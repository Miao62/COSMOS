import type { DiffDesign, DiffAnalysis } from "./types";
import { operatingPoint } from "./solver";
export function stimulus(
  d: DiffDesign,
  a: DiffAnalysis,
  phase: number,
  noise = true,
) {
  const { values: v, inputPattern: pattern } = d,
    m = a.matrix;
  const t = 2 * Math.PI * phase;
  const vid = pattern === "pure-cm" ? 0 : v.dmSigAmp * Math.sin(3 * t);
  const cm = pattern === "pure-dm" ? 0 : v.cmNoiseAmp * Math.sin(t);
  // Two deterministic independent streams so a parameter edit preserves the noise sample.
  function rnd(seed: number) {
    let x = (Math.floor(phase * 160) + seed) | 0;
    x = Math.imul(x ^ (x >>> 16), 0x7feb352d);
    x = Math.imul(x ^ (x >>> 15), 0x846ca68b);
    return noise ? v.randNoiseAmp * ((x >>> 0) / 2147483648 - 1) : 0;
  }
  const n1 = rnd(13579),
    n2 = rnd(93417),
    input = d.interference === "input";
  const dm = vid + (input ? n1 - n2 : 0),
    icm = input ? cm + (n1 + n2) / 2 : 0;
  const vo1 =
    (m.avSe1Dm ?? 0) * dm + (m.avSe1Cm ?? 0) * icm + (input ? 0 : cm + n1);
  const vo2 =
    (m.avSe2Dm ?? 0) * dm + (m.avSe2Cm ?? 0) * icm + (input ? 0 : cm + n2);
  const ideal = (m.aDmDm ?? 0) * vid;
  return {
    vid,
    cm,
    dm,
    icm,
    vin1: icm + dm / 2,
    vin2: icm - dm / 2,
    vo1,
    vo2,
    od: vo1 - vo2,
    ocm: (vo1 + vo2) / 2,
    ideal,
    error: (m.aCmDm ?? 0) * (input ? cm : 0),
    residual: vo1 - vo2 - ideal,
  };
}
export function stepResponse(d: DiffDesign, a: DiffAnalysis, tau: number) {
  const step = tau < 0 ? 0 : 0.02,
    g = a.matrix.vpOverVcm ?? 0;
  const vp = step * g * (1 - Math.exp(-Math.max(0, tau)));
  return { step, vp, vgs: step - vp };
}
export function movingPoint(
  d: DiffDesign,
  a: DiffAnalysis,
  phase: number,
  tab: string,
) {
  const { values: v } = d;
  if (tab === "阶跃") {
    const { step, vp, vgs } = stepResponse(d, a, phase * 7 - 1);
    const t = operatingPoint(d, a.eff, 0, a.matrix),
      i = a.eff.gmAvg * vgs;
    return {
      ...t,
      vin1: t.vin1 + step,
      vin2: t.vin2 + step,
      vgs1: t.vgs1 + vgs,
      vgs2: t.vgs2 + vgs,
      vp: t.vp + vp,
      id1: t.id1 + i,
      id2: t.id2 + i,
      vout1: t.vout1 - i * v.rd,
      vout2: t.vout2 - i * v.rd,
    };
  }
  if (
    tab === "波形" ||
    d.experiment === "signals" ||
    d.experiment === "common-mode"
  ) {
    const s = stimulus(d, a, phase),
      t = operatingPoint(d, a.eff, 0, a.matrix),
      m = a.matrix;
    const vp = s.icm * (m.vpOverVcm ?? 0) + s.dm * (m.vpOverVid ?? 0);
    const left = s.dm * (m.avSe1Dm ?? 0) + s.icm * (m.avSe1Cm ?? 0),
      right = s.dm * (m.avSe2Dm ?? 0) + s.icm * (m.avSe2Cm ?? 0);
    const i1 = Math.max(0, t.id1 - left / a.eff.rd1),
      i2 = Math.max(0, t.id2 - right / a.eff.rd2);
    return {
      ...t,
      vdiff: s.dm,
      vin1: t.vin1 + s.vin1,
      vin2: t.vin2 + s.vin2,
      vgs1: t.vgs1 + s.vin1 - vp + (t.id1 - i1) * a.eff.rs,
      vgs2: t.vgs2 + s.vin2 - vp + (t.id2 - i2) * a.eff.rs,
      vp: t.vp + vp,
      id1: i1,
      id2: i2,
      idiff: i1 - i2,
      vout1: t.vout1 + s.vo1,
      vout2: t.vout2 + s.vo2,
      vod: t.vod + s.od,
      vocm: t.vocm + s.ocm,
    };
  }
  return operatingPoint(
    d,
    a.eff,
    a.linear.vdiffMaxFull * 1.06 * Math.sin(2 * Math.PI * phase),
    a.matrix,
  );
}
