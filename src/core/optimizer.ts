import { format, group, negate } from "./parser";
import type { AST } from "./types";
export function nnf(a: AST, inv = false): AST {
  if (a.kind === "var" || a.kind === "const") return inv ? negate(a) : a;
  if (a.kind === "not") return nnf(a.arg, !inv);
  if (a.kind === "xor") {
    const [left, ...rest] = a.args;
    const right = group("xor", rest);
    return group("or", [
      group("and", [nnf(left), nnf(right, !inv)]),
      group("and", [nnf(left, true), nnf(right, inv)]),
    ]);
  }
  return group(
    inv ? (a.kind === "and" ? "or" : "and") : a.kind,
    a.args.map((n) => nnf(n, inv)),
  );
}
// Factor subsets recursively, then look for common terms again (including product-of-sums rectangles).
export function factor(a: AST): AST {
  if (a.kind !== "and" && a.kind !== "or") return a;
  const outer = a.kind,
    inner = outer === "or" ? "and" : "or";
  const terms = [
    ...new Map(a.args.map(factor).map((t) => [format(t), t])).values(),
  ];
  if (terms.length === 1) return terms[0];
  const parts = terms.map((t) => (t.kind === inner ? t.args : [t]));
  const counts = new Map<string, number>();
  for (const row of parts)
    for (const key of new Set(row.map((t) => format(t))))
      counts.set(key, (counts.get(key) ?? 0) + 1);
  const best = [...counts].sort((a, b) => b[1] - a[1])[0];
  if (!best || best[1] < 2) return group(outer, terms);
  const shared = parts.flat().find((n) => format(n) === best[0])!;
  const remainders: AST[] = [],
    others: AST[] = [];
  let absorbs = false;
  parts.forEach((row, i) => {
    const at = row.findIndex((n) => format(n) === best[0]);
    if (at < 0) {
      others.push(terms[i]);
      return;
    }
    const rest = row.filter((_, j) => j !== at);
    if (!rest.length) absorbs = true;
    else remainders.push(group(inner, rest));
  });
  const pulled = absorbs
    ? shared
    : group(inner, [shared, factor(group(outer, remainders))]);
  return others.length ? factor(group(outer, [pulled, ...others])) : pulled;
}
