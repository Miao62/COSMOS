import {
  tf,
  series,
  plus,
  times,
  TAU,
  type TransferFunction,
} from "../spectral/math";
import { operating } from "./operating";
import type { Params } from "../studio/types";

export function finiteZero(gm2: number, cc: number, rz: number) {
  const r = gm2 * rz - 1;
  return cc > 0 && Math.abs(r) > 8 * Number.EPSILON
    ? -gm2 / (cc * r)
    : Infinity;
}
// E and A are separate high-impedance nodes. Expanding the *coupled* KCL
// determinant cancels the Yc² terms. Multiplying through by 1+sRzCc adds
// the third pole when Rz>0, Cc>0. Coefficients use ascending powers of s.
export function twoStage(
  gm1: number,
  gm2: number,
  r1: number,
  r2: number,
  c1: number,
  cl: number,
  cc: number,
  rz: number,
): TransferFunction {
  if (
    ![gm1, gm2, r1, r2, c1, cl, cc, rz].every(Number.isFinite) ||
    Math.min(gm1, gm2, r1, r2, c1, cl) <= 0 ||
    Math.min(cc, rz) < 0
  )
    return tf([NaN]);
  const X = [1 / r1, c1],
    Y = [1 / r2, cl];
  const n0 = gm1 * gm2,
    e = gm2 * rz - 1;
  const n =
    cc === 0 || Math.abs(e) <= 8 * Number.EPSILON ? [n0] : [n0, gm1 * cc * e];
  return tf(
    n,
    plus(
      times([1, rz * cc], times(X, Y)),
      times([0, cc], plus(plus(X, Y), [gm2])),
    ),
  );
}
export function forward(p: Params, o = operating(p)): TransferFunction {
  if (!o.valid) return tf(NaN);
  let a = o.two
    ? twoStage(o.gm1, o.gm2, o.r1, o.r2, o.c1, o.cout, p.cc, p.rz)
    : tf(o.a0, [1, o.rout * o.cout]);
  if (o.folded || o.telescope) a = series(a, tf(1, [1, 1 / (TAU * o.fX)]));
  if ((p.topo === 0 || o.two) && p.mirrorPole) {
    const tau = 1 / (TAU * o.fMirror);
    a = series(a, tf([1, 0.5 * tau], [1, tau]));
  }
  return a;
}
