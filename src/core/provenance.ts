import { format, negate } from "./parser";
import { nnf } from "./optimizer";
import { flatten, toExpr } from "./spTree";
import type { AST, SP } from "./types";
// Associate occurrences, not just signal names. When XOR expansion or factoring
// distributes a term across branches, all participating literal occurrences are returned.
export function expressionLinks(
  ast: AST,
  pdn: SP,
  outputInv: boolean,
): Map<AST, string[]> {
  const index = new Map<string, SP[]>();
  for (const n of flatten(pdn)) {
    const key = format(toExpr(n));
    const bucket = index.get(key) ?? [];
    bucket.push(n);
    index.set(key, bucket);
  }
  const links = new Map<AST, string[]>(),
    used = new Set<string>();
  function walk(
    a: AST,
    inv: boolean,
    scope: SP[],
    distributed = false,
  ): string[] {
    const desired = format(nnf(a, inv)),
      within = new Set(scope.map((n) => n.uid)),
      candidates = index.get(desired) ?? [];
    const exact =
      candidates.find((n) => within.has(n.uid) && !used.has(n.uid)) ??
      candidates.find((n) => within.has(n.uid));
    const nextScope = exact && !distributed ? flatten(exact) : scope;
    if (a.kind === "var") {
      const matches =
        distributed || !exact
          ? scope
              .filter((n) => n.kind === "device" && n.gate === a.name)
              .map((n) => n.uid)
          : [exact.uid];
      if (!distributed) matches.forEach((id) => used.add(id));
      links.set(a, matches);
      return matches;
    }
    const ids =
      a.kind === "not"
        ? walk(a.arg, !inv, nextScope, distributed)
        : "args" in a
          ? a.args.flatMap((c) =>
              walk(c, inv, nextScope, distributed || a.kind === "xor"),
            )
          : [];
    const result =
      exact && !distributed
        ? flatten(exact).map((n) => n.uid)
        : [...new Set(ids)];
    links.set(a, result);
    return result;
  }
  walk(ast, !outputInv, flatten(pdn));
  return links;
}
export function displayExpression(
  original: AST,
  pdn: SP,
  outputInv: boolean,
  factored: boolean,
) {
  if (!factored) return original;
  const sense = toExpr(pdn);
  return outputInv ? sense : negate(sense);
}
