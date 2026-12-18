import { format, group, negate } from "./parser";
import type { AST, SP } from "./types";
export function flatten(n: SP): SP[] {
  return [n, ...("children" in n ? n.children.flatMap(flatten) : [])];
}
export function findParent(n: SP, id: string): SP | undefined {
  if (!("children" in n)) return;
  if (n.children.some((c) => c.uid === id)) return n;
  return n.children.map((c) => findParent(c, id)).find(Boolean);
}
export function fromExpr(a: AST): SP {
  const counts = new Map<string, number>();
  function id(key: string) {
    const n = counts.get(key) ?? 0;
    counts.set(key, n + 1);
    return key + "#" + n;
  }
  function build(n: AST): SP {
    if (n.kind === "and" || n.kind === "or")
      return {
        uid: id("g:" + format(n)),
        kind: n.kind === "and" ? "series" : "parallel",
        children: n.args.map(build),
      };
    if (n.kind === "const")
      return { uid: id("constant"), kind: n.value ? "wire" : "open" };
    const v = n.kind === "not" ? n.arg : n;
    if (v.kind !== "var") throw Error("Expected a literal");
    return {
      uid: id((n.kind === "not" ? "!" : "") + v.name),
      kind: "device",
      gate: v.name,
      inv: n.kind === "not",
    };
  }
  return build(a);
}
export function dual(n: SP): SP {
  if ("children" in n)
    return {
      ...n,
      kind: n.kind === "series" ? "parallel" : "series",
      children: n.children.map(dual),
    };
  if (n.kind === "open" || n.kind === "wire")
    return { ...n, kind: n.kind === "open" ? "wire" : "open" };
  return { ...n };
}
export function toExpr(n: SP): AST {
  if ("children" in n)
    return group(n.kind === "series" ? "and" : "or", n.children.map(toExpr));
  if (n.kind === "device") {
    const v: AST = { kind: "var", name: n.gate };
    return n.inv ? negate(v) : v;
  }
  return { kind: "const", value: n.kind === "wire" ? 1 : 0 };
}
export function replace(n: SP, id: string, fn: (s: SP) => SP): SP {
  if (n.uid === id) return fn(n);
  return "children" in n
    ? { ...n, children: n.children.map((c) => replace(c, id, fn)) }
    : n;
}
export function remove(n: SP, id: string): SP {
  function cut(t: SP): SP | null {
    if (t.uid === id) return null;
    if (!("children" in t)) return t;
    const children = t.children.map(cut).filter((c): c is SP => !!c);
    return children.length > 1 ? { ...t, children } : (children[0] ?? null);
  }
  return cut(n) ?? { uid: n.uid, kind: "open" };
}
export function insert(
  n: SP,
  id: string,
  part: SP,
  axis: "series" | "parallel",
  before: boolean,
  uid: string,
): SP {
  return replace(n, id, (t) => {
    if (t.kind === "open") return part;
    return { kind: axis, uid, children: before ? [part, t] : [t, part] };
  });
}
export function move(
  n: SP,
  source: string,
  target: string,
  axis: "series" | "parallel",
  before: boolean,
  uid: string,
): SP {
  const part = flatten(n).find((t) => t.uid === source);
  if (!part || flatten(part).some((t) => t.uid === target)) return n;
  const rest = remove(n, source);
  return flatten(rest).some((t) => t.uid === target)
    ? insert(rest, target, part, axis, before, uid)
    : n;
}
export function stack(n: SP): number {
  if ("children" in n) {
    const d = n.children.map(stack);
    return n.kind === "series" ? d.reduce((a, b) => a + b, 0) : Math.max(...d);
  }
  return Number(n.kind === "device");
}

// Match unchanged occurrences before assigning IDs to newly introduced nodes.
// This also preserves manually assigned IDs when the algebraic form is changed.
export function reconcile(next: SP, previous: SP): SP {
  const buckets = new Map<string, SP[]>(),
    mapping = new Map<SP, string>(),
    used = new Set<string>();
  const signature = (n: SP) => n.kind + ":" + format(toExpr(n));
  for (const n of flatten(previous)) {
    const key = signature(n),
      bucket = buckets.get(key) ?? [];
    bucket.push(n);
    buckets.set(key, bucket);
  }
  const nodes = flatten(next);
  for (const n of nodes) {
    const bucket = buckets.get(signature(n)) ?? [];
    const old =
      bucket.find((c) => c.uid === n.uid && !used.has(c.uid)) ??
      bucket.find((c) => !used.has(c.uid));
    if (old) {
      mapping.set(n, old.uid);
      used.add(old.uid);
    }
  }
  let serial = 0;
  function assign(n: SP): SP {
    let uid = mapping.get(n);
    if (!uid) {
      uid = n.uid;
      while (used.has(uid)) uid = n.uid + "@" + ++serial;
      used.add(uid);
    }
    return "children" in n
      ? { ...n, uid, children: n.children.map(assign) }
      : { ...n, uid };
  }
  return assign(next);
}
