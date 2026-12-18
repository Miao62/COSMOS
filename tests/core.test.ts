import { describe, expect, it } from "vitest";
import {
  evaluate,
  format,
  negate,
  parse,
  SyntaxIssue,
} from "../src/core/parser";
import { factor, nnf } from "../src/core/optimizer";
import {
  dual,
  findParent,
  flatten,
  fromExpr,
  insert,
  move,
  remove,
  replace,
  stack,
  toExpr,
} from "../src/core/spTree";
import { synthesize } from "../src/core/synthesizer";
import { simulate, truthPage, inputsAt, rowIndex } from "../src/core/simulator";
import { layout } from "../src/core/layout";
import { reconcile } from "../src/core/spTree";
import { expressionLinks } from "../src/core/provenance";
import { preset, presets } from "../src/core/presets";
import { edit } from "../src/store/editor";
import { reduce } from "../src/store/history";
import type { Inputs, Mode, Form, Project, SP } from "../src/core/types";
const build = (expr: string, mode: Mode = "Auto-INV", form: Form = "Literal") =>
  synthesize({ ...preset(), expression: expr, mode, form });
describe("Boolean grammar", () => {
  it.each([
    ["AB", "A · B"],
    [" A & B * C ", "A · B · C"],
    ["Y = ~(A·B+C)", "~(A · B + C)"],
    ["EN(A0|B')", "EN · (A0 + ~B)"],
    ["!¬A", "A"],
    ["(A+B)'", "~(A + B)"],
    ["A^B&C|C", "A ⊕ B · C + C"],
    ["A⊕B", "A ⊕ B"],
    ["A0B1", "A0 · B1"],
    ["`CLK` EN", "`CLK` · EN"],
    ["0+1", "0 + 1"],
  ])("%s normalizes to %s", (s, v) => {
    expect(format(parse(s))).toBe(v);
    expect(parse(format(parse(s)))).toEqual(parse(s));
  });
  it.each([
    ["A+", 2],
    ["(A", 2],
    ["B)", 1],
    ["A@B", 1],
    ["()", 1],
    ["", 0],
    ["A ** B", 3],
  ])("locates failure in %s", (s, pos) => {
    try {
      parse(String(s));
      expect.fail("expected error");
    } catch (e) {
      expect(e).toBeInstanceOf(SyntaxIssue);
      expect((e as SyntaxIssue).offset).toBe(pos);
    }
    expect(format(parse("AB"))).toBe("A · B");
  });
});
describe("SP editing and strict duality", () => {
  const base = fromExpr(parse("AB+C"));
  it("is involutive at every depth", () => {
    expect(dual(dual(base))).toEqual(base);
    expect(dual(base).kind).toBe("series");
    expect(stack(base)).toBe(2);
  });
  it("inserts before or after and heals a series chain", () => {
    const leaf: SP = { uid: "extra", kind: "device", gate: "D", inv: false };
    const t = insert(base, "A#0", leaf, "series", true, "new");
    expect(format(toExpr(t))).toBe("D · A · B + C");
    expect(remove(t, "extra")).toEqual(base);
    expect(findParent(t, "extra")?.uid).toBe("new");
  });
  it("moves without duplicating devices and rejects descendant cycles", () => {
    const t = move(base, "B#0", "C#0", "parallel", false, "g");
    expect(flatten(t).filter((n) => n.kind === "device")).toHaveLength(3);
    expect(format(toExpr(t))).toBe("A + C + B");
    expect(move(base, base.uid, "A#0", "series", false, "g")).toBe(base);
  });
  it("renames, complements and preserves the leaf identity", () => {
    const t = replace(base, "B#0", (n) =>
      n.kind === "device" ? { ...n, gate: "EN", inv: true } : n,
    );
    expect(format(toExpr(t))).toBe("A · ~EN + C");
    expect(flatten(t).some((n) => n.uid === "B#0")).toBe(true);
  });
  it("edits on PUN reverse to the correct PDN under lock", () => {
    const p = preset(),
      n = synthesize(p),
      q = edit(
        p,
        n.topology,
        { side: "pun", uid: "A#0" },
        { type: "insert", axis: "series", before: true, gate: "D" },
        "add",
      );
    expect(q.topology?.pun).toEqual(dual(q.topology!.pdn));
    const actual = synthesize(q);
    for (const r of truthPage(actual))
      expect(r.y).toBe(+evaluate(parse(q.expression), r.inputs));
  });
});
describe("Synthesis and Boolean oracle", () => {
  for (const [i, [name, , expression]] of presets.entries())
    for (const mode of ["Auto-INV", "Dual-Rail"] as const)
      for (const form of ["Literal", "Factored"] as const) {
        it(name + " / " + mode + " / " + form, () => {
          const n = synthesize({ ...preset(i), mode, form });
          for (const r of truthPage(n)) {
            expect(r.y).toBe(+evaluate(parse(expression), r.inputs));
          }
          expect(n.topology.pun).toEqual(dual(n.topology.pdn));
          if (mode === "Dual-Rail") {
            expect(n.depth).toBe(1);
            expect(n.inputInv + n.outputInv).toBe(0);
          }
        });
      }
  it.each([
    ["~(AB)", 4, 0, 0, 1],
    ["~(AB+C)", 6, 0, 0, 1],
    ["AB", 6, 0, 2, 2],
    ["A^B", 14, 4, 2, 3],
    ["~(A~B+C)", 8, 2, 0, 2],
    ["~(AB+C(A+B))", 10, 0, 0, 1],
  ])("physical breakdown %s", (s, count, input, output, depth) => {
    const n = build(String(s));
    expect([n.devices.length, n.inputInv, n.outputInv, n.depth]).toEqual([
      count,
      input,
      output,
      depth,
    ]);
  });
  it.each([
    ["~(AB+AC)", 8, 6],
    ["~(AC+AD+BC+BD)", 16, 8],
  ])("factors %s with stable retained UIDs", (s, before, after) => {
    const a = build(String(s)),
      b = build(String(s), "Auto-INV", "Factored");
    expect(a.devices.length).toBe(before);
    expect(b.devices.length).toBe(after);
    expect(truthPage(a)).toEqual(truthPage(b));
    for (const d of b.devices)
      expect(a.devices.some((old) => old.id === d.id)).toBe(true);
  });
  it("normalizes negated XOR chains and handles absorption", () => {
    for (const s of ["~(A^B^C)", "A+A·B", "A·(A+B)", "~(A+~(BC))"]) {
      const a = parse(s),
        n = factor(nnf(a));
      for (let i = 0n; i < 8n; i++) {
        const bits = inputsAt(["A", "B", "C"], i);
        expect(evaluate(n, bits)).toBe(evaluate(a, bits));
        expect(evaluate(negate(n), bits)).not.toBe(evaluate(a, bits));
      }
    }
  });
});
describe("Graph solver", () => {
  it("implements negative unate product and sum forms in one physical stage", () => {
    for (const expr of ["~A * ~B", "~A + ~B"]) {
      const n = build(expr);
      expect(n.depth).toBe(1);
      expect(n.devices).toHaveLength(4);
      for (const row of truthPage(n))
        expect(row.y).toBe(+evaluate(parse(expr), row.inputs));
    }
  });
  it("retains absorbed primary inputs as truth table columns", () => {
    const n = build("A+AB", "Auto-INV", "Factored");
    expect(n.vars).toEqual(["A", "B"]);
    expect(truthPage(n).map((r) => r.y)).toEqual([0, 0, 1, 1]);
  });
  it("keeps a primary gate distinct from a rail with the same name", () => {
    const n = build("~(`VDD` + `GND`)");
    for (const row of truthPage(n))
      expect(row.y).toBe(+!(row.inputs.VDD || row.inputs.GND));
  });
  it("preserves manually edited UIDs and avoids collisions", () => {
    const base = replace(fromExpr(parse("A+B")), "A#0", (n) =>
        n.kind === "device" ? { ...n, gate: "C" } : n,
      ),
      t = reconcile(fromExpr(parse("A+B+C")), base);
    expect(
      flatten(t).find((n) => n.kind === "device" && n.gate === "C")?.uid,
    ).toBe("A#0");
    expect(new Set(flatten(t).map((n) => n.uid)).size).toBe(flatten(t).length);
  });
  it("links repeated literals to their own physical occurrences", () => {
    const ast = parse("~(AB+AC)"),
      t = build("~(AB+AC)").topology;
    const links = expressionLinks(ast, t.pdn, false);
    expect(
      [...links]
        .filter(([a]) => a.kind === "var" && a.name === "A")
        .map(([, ids]) => ids),
    ).toEqual([["A#0"], ["A#1"]]);
  });
  it("excludes dangling conducting devices from effective paths", () => {
    const n = build("~(AB+C)"),
      s = simulate(n, { A: 1, B: 0, C: 0 });
    expect(s.on.has("core/pdn/A#0")).toBe(true);
    expect(s.active.has("core/pdn/A#0")).toBe(false);
    expect(s.output).toBe(1);
    expect(Object.values(s.nodes).length).toBeGreaterThan(n.vars.length + 3);
  });
  it("detects a floating output and a rail short", () => {
    const p = preset(0),
      n = synthesize(p);
    const without = edit(
      { ...p, locked: false },
      n.topology,
      { side: "pun", uid: n.topology.pun.uid },
      { type: "delete" },
      "cut",
    );
    expect(simulate(synthesize(without), { A: 0 }).output).toBe("Z");
    const reversed = edit(
      { ...p, locked: false },
      n.topology,
      { side: "pun", uid: n.topology.pun.uid },
      { type: "flip" },
      "flip",
    );
    const s = simulate(synthesize(reversed), { A: 1 });
    expect(s.output).toBe("X");
    expect([...s.active].filter((k) => k.startsWith("core"))).toHaveLength(2);
    expect(s.nodes.VDD).toBe(1);
  });
  it("propagates an undriven inverter input as uncertain", () => {
    const p = { ...preset(3), locked: false },
      n = synthesize(p),
      q = edit(
        p,
        n.topology,
        { side: "pun", uid: n.topology.pun.uid },
        { type: "delete" },
        "drop",
      );
    const s = simulate(synthesize(q), { A: 0, B: 0 });
    expect(s.nodes.Y_int).toBe("Z");
    expect(s.output).toBe("X");
  });
  it("paginates by BigInt row without allocating the full table", () => {
    const n = build("ABCDEFGH");
    const rows = truthPage(n, 240n, 16);
    expect(rows).toHaveLength(16);
    expect(rowIndex(n.vars, rows[15].inputs)).toBe(255n);
    expect(rows.at(-1)?.y).toBe(1);
  });
});
describe("Layout geometry", () => {
  it("keeps nested mixed networks equivalent and their devices disjoint", () => {
    let seed = 4301;
    function sample(n: number) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return Math.floor((seed / 2 ** 32) * n);
    }
    function expression(depth: number): string {
      if (!depth || sample(4) === 0)
        return (sample(3) ? "" : "~") + "ABCD"[sample(4)];
      return (
        "(" +
        expression(depth - 1) +
        ["+", "·", "^"][sample(3)] +
        expression(depth - 1) +
        ")"
      );
    }
    for (let i = 0; i < 48; i++) {
      const text = expression(3),
        ast = parse(text);
      const n = build(
        text,
        i % 2 ? "Auto-INV" : "Dual-Rail",
        i % 3 ? "Literal" : "Factored",
      );
      for (const r of truthPage(n)) expect(r.y).toBe(+evaluate(ast, r.inputs));
      const drawing = layout(n);
      for (const [j, a] of drawing.cells.entries())
        for (const b of drawing.cells.slice(j + 1)) {
          expect(
            Math.abs(a.x - b.x) * 2 >= a.w + b.w - 0.001 ||
              Math.abs(a.y - b.y) * 2 >= a.h + b.h - 0.001,
          ).toBe(true);
        }
      expect(new Set(drawing.wires.map((w) => w.id)).size).toBe(
        drawing.wires.length,
      );
    }
  });
  it("preserves group identity when flipping every selected gate", () => {
    const p = preset(),
      t = synthesize(p).topology,
      top = t.pdn;
    const q = edit(
      p,
      t,
      { side: "pdn", uid: top.uid },
      { type: "flip" },
      "unused",
    );
    expect(
      flatten(q.topology!.pdn)
        .filter((n) => n.kind === "device")
        .every((n) => n.inv),
    ).toBe(true);
    expect(q.topology!.pdn.uid).toBe(top.uid);
    expect(q.topology!.pun).toEqual(dual(q.topology!.pdn));
  });
  for (const [name, , expr] of presets)
    it(
      name + " has deterministic nonoverlapping symbols and orthogonal routes",
      () => {
        const n = build(expr),
          l = layout(n);
        expect(layout(n)).toEqual(l);
        expect(l.cells.length).toBe(n.devices.length);
        for (const [i, c] of l.cells.entries())
          for (const other of l.cells.slice(i + 1))
            expect(
              Math.abs(other.x - c.x) * 2 >= other.w + c.w - 0.001 ||
                Math.abs(other.y - c.y) * 2 >= other.h + c.h - 0.001,
            ).toBe(true);
        for (const w of l.wires)
          expect(w.x1 === w.x2 || w.y1 === w.y2).toBe(true);
        for (const f of l.frames) expect(f.top).toBe(-f.bottom);
      },
    );
});
describe("Command history", () => {
  it("keeps edits and their evaluated paths when switching between history entries", () => {
    const p = preset();
    const q = edit(
      p,
      synthesize(p).topology,
      { side: "pdn", uid: "A#0" },
      { type: "flip" },
      "x",
    );
    const h = reduce(
      { past: [], present: p, future: [] },
      { type: "commit", project: q },
    );
    const restored = reduce(reduce(h, { type: "undo" }), {
      type: "redo",
    }).present;
    expect(restored.topology).toEqual(q.topology);
    expect(simulate(synthesize(restored), { B: 1 }).output).toEqual(
      simulate(synthesize(q), { B: 1 }).output,
    );
  });
  it("undoes, redoes and forks from history", () => {
    const p = preset(),
      q = { ...p, inputs: { A: 1 } as Inputs };
    const h = reduce(
      { past: [], present: p, future: [] },
      { type: "commit", project: q },
    );
    expect(reduce(h, { type: "undo" }).present).toBe(p);
    expect(reduce(reduce(h, { type: "undo" }), { type: "redo" }).present).toBe(
      q,
    );
    expect(
      reduce(reduce(h, { type: "undo" }), {
        type: "commit",
        project: preset(1),
      }).future,
    ).toEqual([]);
  });
});
