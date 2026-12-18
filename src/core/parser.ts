import type { AST, Inputs } from "./types";
export class SyntaxIssue extends Error {
  constructor(
    public offset: number,
    message: string,
  ) {
    super(message + " · column " + (offset + 1));
  }
}
const priority = { or: 1, xor: 2, and: 3, not: 4, var: 5, const: 5 };
export const group = (kind: "and" | "or" | "xor", args: AST[]): AST => {
  const flat = args.flatMap((a) => (a.kind === kind ? a.args : [a]));
  return flat.length === 1 ? flat[0] : { kind, args: flat };
};
export const negate = (a: AST): AST =>
  a.kind === "not"
    ? a.arg
    : a.kind === "const"
      ? { kind: "const", value: a.value ? 0 : 1 }
      : { kind: "not", arg: a };
type Token = { text: string; pos: number; name?: boolean };
// Single capitals juxtapose. EN is reserved as a common enable signal. Backticks quote arbitrary signal names.
function tokenize(source: string): Token[] {
  const ts: Token[] = [];
  let i = /^\s*Y\s*=\s*/i.exec(source)?.[0].length ?? 0;
  while (i < source.length) {
    const start = i,
      c = source[i];
    if (/\s/.test(c)) {
      i++;
      continue;
    }
    const name =
      /^(?:`([A-Za-z][A-Za-z0-9_]{0,39})`|(EN(?:[0-9]+)?|[A-Z][a-z_][a-zA-Z_0-9]*|[A-Z][0-9]*|[a-z][A-Za-z0-9_]*))/.exec(
        source.slice(i),
      );
    if (name) {
      ts.push({ text: name[1] ?? name[2], pos: i, name: true });
      i += name[0].length;
      continue;
    }
    if ("~!¬'*&·+|^⊕()01".includes(c)) {
      ts.push({ text: c, pos: i++ });
      continue;
    }
    throw new SyntaxIssue(start, "Unexpected character " + c);
  }
  return [...ts, { text: "", pos: i }];
}
export function parse(source: string): AST {
  if (source.length > 4096)
    throw new SyntaxIssue(4096, "Expression is too long");
  const ts = tokenize(source);
  let i = 0;
  function unary(): AST {
    const t = ts[i];
    let a: AST;
    if (["~", "!", "¬"].includes(t.text)) {
      i++;
      a = negate(unary());
    } else if (t.name) {
      i++;
      a = { kind: "var", name: t.text };
    } else if (t.text === "0" || t.text === "1") {
      i++;
      a = { kind: "const", value: t.text === "1" ? 1 : 0 };
    } else if (t.text === "(") {
      i++;
      a = expr(1);
      if (ts[i].text !== ")")
        throw new SyntaxIssue(ts[i].pos, "Expected closing parenthesis");
      i++;
    } else throw new SyntaxIssue(t.pos, "Expected an input or expression");
    while (ts[i].text === "'") {
      i++;
      a = negate(a);
    }
    return a;
  }
  function expr(min: number): AST {
    let a = unary();
    for (;;) {
      const t = ts[i],
        implicit = t.name || ["(", "!", "~", "¬", "0", "1"].includes(t.text);
      const op =
        implicit || ["*", "&", "·"].includes(t.text)
          ? "and"
          : ["^", "⊕"].includes(t.text)
            ? "xor"
            : ["+", "|"].includes(t.text)
              ? "or"
              : null;
      if (!op || priority[op] < min) break;
      if (!implicit) i++;
      a = group(op, [a, expr(priority[op] + 1)]);
    }
    return a;
  }
  const a = expr(1);
  if (ts[i].text)
    throw new SyntaxIssue(ts[i].pos, "Unexpected token " + ts[i].text);
  return a;
}
export function format(a: AST, parent = 0): string {
  let s: string;
  if (a.kind === "var")
    s = /^(?:EN\d*|[A-Z]\d*|[A-Z][a-z_][a-zA-Z_0-9]*|[a-z][A-Za-z0-9_]*)$/.test(
      a.name,
    )
      ? a.name
      : "`" + a.name + "`";
  else if (a.kind === "const") s = String(a.value);
  else if (a.kind === "not") s = "~" + format(a.arg, 4);
  else
    s = a.args
      .map((n) => format(n, priority[a.kind]))
      .join({ and: " · ", or: " + ", xor: " ⊕ " }[a.kind]);
  return priority[a.kind] < parent ? "(" + s + ")" : s;
}
export function evaluate(a: AST, bits: Inputs): boolean {
  switch (a.kind) {
    case "var":
      return !!bits[a.name];
    case "const":
      return !!a.value;
    case "not":
      return !evaluate(a.arg, bits);
    case "and":
      return a.args.every((n) => evaluate(n, bits));
    case "or":
      return a.args.some((n) => evaluate(n, bits));
    case "xor":
      return a.args.reduce((x, n) => x !== evaluate(n, bits), false);
  }
}
