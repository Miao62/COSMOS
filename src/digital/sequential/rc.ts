import { requireNonnegative, requirePositive } from "./time";

/** Sum each node KCL, with i = conductance × (source - node).
 * All conductances below are positive magnitudes. F has zero capacitance,
 * so its two series resistors can be eliminated exactly. */
export type PairState = { x: number; u: number };
export type PairLoads = {
  cx: number;
  cu: number;
  link: number;
  up: number;
  down: number;
  uUp: number;
  uDown: number;
  vdd: number;
};
function phi(l: number, t: number) {
  return l === 0 ? t : Math.expm1(l * t) / l;
}
function integralPhi(l: number, t: number) {
  const lt = l * t;
  return Math.abs(lt) < 1e-4
    ? t * t * (0.5 + lt * (1 / 6 + lt * (1 / 24 + lt / 120)))
    : (phi(l, t) - t) / l;
}
export function pairRC(start: PairState, p: PairLoads) {
  requirePositive(p.cx, p.vdd);
  requireNonnegative(p.cu, p.link, p.up, p.down, p.uUp, p.uDown);
  const { x, u } = start,
    { cx, cu, up, down, link, uUp, uDown, vdd } = p;
  if (!cu) {
    // U is algebraic unless all three paths open (undefined, no forced 0).
    const total = link + uUp + uDown;
    const gu = total ? (link * uUp) / total : 0,
      gd = total ? (link * uDown) / total : 0;
    const l = -(up + down + gu + gd) / cx;
    const dx = (vdd * (up + gu) - (up + down + gu + gd) * x) / cx;
    return (t: number) => {
      const v = x + dx * phi(l, t),
        ix = x * t + dx * integralPhi(l, t);
      return {
        x: v,
        u: total ? (v * link + vdd * uUp) / total : u,
        ix,
        iu: total ? (ix * link + vdd * uUp * t) / total : u * t,
        floating: !total,
      };
    };
  }
  const a = -(link + up + down) / cx,
    b = link / cx,
    c = link / cu,
    d = -(link + uUp + uDown) / cu;
  const dx = (link * (u - x) + up * (vdd - x) - down * x) / cx;
  const du = (link * (x - u) + uUp * (vdd - u) - uDown * u) / cu;
  const disc = Math.hypot(a - d, 2 * Math.sqrt(b * c));
  const fast = (a + d - disc) / 2;
  // This product form avoids loss of the small eigenvalue of an almost floating pair.
  const det =
    ((up + down) * (uUp + uDown) + link * (up + down + uUp + uDown)) /
    (cx * cu);
  const slow = fast ? det / fast : 0;
  const xSlow = disc ? ((a - fast) * dx + b * du) / disc : dx,
    uSlow = disc ? (c * dx + (d - fast) * du) / disc : du;
  const xFast = dx - xSlow,
    uFast = du - uSlow;
  return (t: number) => {
    const f = phi(fast, t),
      s = phi(slow, t),
      fi = integralPhi(fast, t),
      si = integralPhi(slow, t);
    return {
      x: x + xFast * f + xSlow * s,
      u: u + uFast * f + uSlow * s,
      ix: x * t + xFast * fi + xSlow * si,
      iu: u * t + uFast * fi + uSlow * si,
      floating: false,
    };
  };
}
