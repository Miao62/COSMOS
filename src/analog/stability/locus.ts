import {
  abs,
  dc,
  grid,
  plus,
  sub,
  type Complex,
  type TransferFunction,
} from "../../spectral/math";
import { rootsChecked } from "../polynomial";

/** Pair neighbouring samples by minimizing the sum of normalized distances.
 * Networks here have 1 to 4 poles. Enumerating permutations avoids swapping
 * complex conjugates when a remote real pole has a much larger magnitude. */
export function matchRoots(prev: Complex[], next: Complex[]): Complex[] {
  if (prev.length !== next.length || next.length < 2) return next;
  const distances = prev.map((a) =>
    next.map((b) => abs(sub(a, b)) / Math.max(abs(a), abs(b), 1)),
  );
  const ids: number[] = [];
  let cost = Infinity,
    match = next;
  function walk(index: number, sum: number) {
    if (sum >= cost) return;
    if (index === prev.length) {
      cost = sum;
      match = ids.map((i) => next[i]);
      return;
    }
    for (let i = 0; i < next.length; i++) {
      if (ids.includes(i)) continue;
      ids.push(i);
      walk(index + 1, sum + distances[index][i]);
      ids.pop();
    }
  }
  walk(0, 0);
  return match;
}

export type RootFrame = { x: number; roots: Complex[] };

/** Closed characteristic D + xN. x=β for an OTA. For the factor experiment
 * x=βA0, removing the current gain from N first gives a fixed trajectory. */
export function rootLocus(
  a: TransferFunction,
  independent: boolean,
  value: number,
): RootFrame[] {
  const gain = independent ? dc(a) : 1;
  const n = a.n.map((t) => t / gain);
  const max = independent ? Math.max(24, value) : Math.max(1, value);
  const points = [
    0,
    ...grid(max * 1e-8, max, 84),
    ...grid(0, max, 81, false),
    value,
  ];
  if (independent) points.push(4, 8, 16);
  const samples = [...new Set(points)].sort((u, v) => u - v);
  let prev: Complex[] = [];
  const last = a.d.length - 1;
  const singular = n.length === a.d.length ? -a.d[last] / n[last] : NaN;
  if (singular > 0 && singular < max) {
    samples.push(singular);
    samples.sort((u, v) => u - v);
  }
  return samples.map((x) => {
    const d = plus(
      a.d,
      n.map((k) => x * k),
    );
    const reduced =
      d.length !== a.d.length ||
      Math.abs(d[last]) < 1e-12 * Math.abs(a.d[last]);
    const roots = reduced
      ? []
      : rootsChecked(d).filter((z) => Number.isFinite(abs(z)));
    prev = matchRoots(prev, roots);
    return { x, roots: prev };
  });
}
