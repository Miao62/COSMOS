import { abs, TAU, type Complex } from "../../spectral/math";
import type { Analysis } from "./analysis";

export type Landmark = {
  z: Complex;
  index: number;
  id: string;
  keys: string[];
  frequency: number;
  name: string;
  kind: "pole" | "zero";
};
/** Associate factors with actual roots for highlighting only. Coupled poles
 * are ranked by |s|; neither a marker nor a diagram changes their values. */
export function landmarks({ q, o, p, independent }: Analysis): Landmark[] {
  const poles = q.openPoles
    .map((z, index) => ({ z, index, frequency: abs(z) / TAU }))
    .sort((a, b) => a.frequency - b.frequency);
  const zeros = q.zeros
    .map((z, index) => ({ z, index, frequency: abs(z) / TAU }))
    .sort((a, b) => a.frequency - b.frequency);
  const result: Landmark[] = [];
  function consume(
    kind: "pole" | "zero",
    name: string,
    id: string,
    others: string[] = [],
    f?: number,
  ) {
    const roots = kind === "zero" ? zeros : poles;
    if (!roots.length) return;
    const i =
      f === undefined
        ? 0
        : roots.reduce(
            (a, v, j) =>
              Math.abs(v.frequency - f) < Math.abs(roots[a].frequency - f)
                ? j
                : a,
            0,
          );
    const r = roots.splice(i, 1)[0];
    result.push({ ...r, id, keys: [id, ...others], kind, name });
  }
  if (independent) {
    for (let i = 1; i <= p.stOrder + 1; i++) {
      const key = "stPole" + (p.stTogether ? 1 : i);
      consume("pole", "p" + i, key, ["stOrder", "stTogether"], p[key]);
    }
    consume("zero", "z", "stZeroHz", ["stZero"]);
    return result;
  }
  if (p.mirrorPole && (o.two || p.topo === 0)) {
    consume("pole", "pM", "cmirror", ["mirrorPole"], o.fMirror);
    consume("zero", "zM", "cmirror", ["mirrorPole"], o.fMirror * 2);
  }
  if (o.folded || o.telescope) consume("pole", "pX", "cx", ["eta"], o.fX);
  if (o.two) {
    const aFirst = !p.cc && o.r1 * o.c1 < o.r2 * o.cout;
    const eKeys = ["r1", "gm2", "cc"];
    const outputKeys = ["r2", "gm2", "cc"];
    consume("pole", "p₁", aFirst ? "cl" : "c1", aFirst ? outputKeys : eKeys);
    consume("pole", "p₂", aFirst ? "c1" : "cl", aFirst ? eKeys : outputKeys);
    consume("pole", "p₃", "rz", ["cc", "c1"]);
    consume("zero", "zC", "rz", ["cc", "gm2"]);
  } else consume("pole", "pA", "cl", ["crossLoad", "r1", "linkR"]);
  return result;
}
