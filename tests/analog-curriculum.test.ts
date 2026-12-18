import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { createElement as h } from "react";
import { findWorkspace } from "../src/workspaces";
import { lessons, chapters, byLesson } from "../src/studio/registry";
import {
  createSession,
  readLesson,
  putLesson,
  adjust,
  cursorIndex,
  validateValue,
  sharedScale,
  fromSlider,
  toSlider,
  display,
  inputFormat,
} from "../src/studio/state";
import { parseEntry } from "../src/spectral/interaction";
import { type Ctx, type Lesson, type Params } from "../src/studio/types";
import { fixture } from "../src/analog/chain";

const analog = lessons
  .filter((x) => findWorkspace(x.workspace)?.section === "analog")
  .map((x) => x.lesson);
function check(l: Lesson, original: Params, show = false) {
  const p = Object.freeze({ ...original }),
    m = l.solve(p);
  expect(m.controls.length).toBeGreaterThan(0);
  expect(m.metrics.length).toBeGreaterThan(0);
  expect(new Set(m.controls.map((c) => c.key)).size).toBe(m.controls.length);
  expect(new Set(m.plots.map((c) => c.title)).size).toBe(m.plots.length);
  for (const c of m.controls) {
    const v = p[c.key] ?? c.defaultValue;
    const label = l.id + " " + c.key + " = " + v;
    expect(Number.isFinite(v), label).toBe(true);
    if (c.choices) expect(c.choices[v!], label).toBeDefined();
    else if (!c.toggle) {
      expect(
        Number.isFinite(c.min) && Number.isFinite(c.max) && c.max! >= c.min!,
        label,
      ).toBe(true);
      if (c.disabled) continue;
      const txt = inputFormat(v!, c);
      expect(
        validateValue(v!, c),
        label +
          " outside " +
          display(c.min, c.unit) +
          "…" +
          display(c.max, c.unit),
      ).not.toBeNull();
      expect(
        Math.abs(parseEntry(txt.value, c.unit ?? "", txt.unit) - v!),
        label + " unit " + txt.unit,
      ).toBeLessThanOrEqual(Math.max(1e-26, Math.abs(v!) * 1e-8));
    }
  }
  for (const g of m.plots) {
    expect(g.x.length, g.title).toBeGreaterThan(0);
    expect(
      g.x.every((v, i) => Number.isFinite(v) && (i === 0 || v >= g.x[i - 1])),
      g.title + " x",
    ).toBe(true);
    if (g.log) expect(g.x[0]).toBeGreaterThan(0);
    for (const t of g.lines)
      expect(t.y.length, g.title + " " + t.label).toBe((t.x ?? g.x).length);
  }
  for (const a of [...(m.links ?? []), ...(m.actions ?? [])]) {
    if (!a.send || a.disabled) continue;
    const t = byLesson(a.send.target);
    expect(
      t ?? findWorkspace(a.send.target),
      l.id + "→" + a.send.target,
    ).toBeDefined();
    expect(Object.values(a.send.values).every(Number.isFinite), a.label).toBe(
      true,
    );
    if (show && t) {
      const incoming = adjust(
        t.lesson,
        { ...t.lesson.initial },
        { ...a.send.values },
      );
      expect(t.lesson.solve(incoming).metrics.length, a.label).toBeGreaterThan(
        0,
      );
    }
  }
  if (show)
    for (const view of m.views ?? ["原理图"]) {
      const g = m.plots[0],
        i = cursorIndex(g, g?.cursor);
      const ctx: Ctx = {
        p,
        view,
        plot: g?.title ?? "",
        x: g?.x[i] ?? 0,
        index: i,
        focus: "",
        seek() {},
        send() {},
        select() {},
        set() {},
        at(label) {
          return g?.lines.find((v) => v.label === label)?.y[i] ?? NaN;
        },
      };
      const str = renderToStaticMarkup(h("svg", null, m.diagram(ctx)));
      expect(str.length).toBeGreaterThan(100);
      expect(
        str.match(/(?:NaN|Infinity|undefined)(?:<|\s|")/),
        l.id + " " + view + " finite SVG",
      ).toBeNull();
    }
}
describe("analog curriculum", () => {
  it("09, 10, 12 keep their own lessons and account for the joint study", () => {
    expect(
      ["op-amp-lab", "stability-lab", "reference-lab"].map(
        (id) => chapters[id as keyof typeof chapters]?.lessons.length,
      ),
    ).toEqual([9, 7, 12]);
    expect(analog).toHaveLength(28);
  });
  it.each(analog.map((l) => [l.id, l] as const))(
    "%s opens directly with consistent controls, drawings and destinations",
    (_id, l) => check(l, l.initial, true),
  );
  const joint = byLesson("ota-chain")!.lesson;
  it.each([0, 1, 2])(
    "case %s can be opened in every shared study without changing a parameter",
    (i) => {
      const p = { ...createSession(joint).p, ...fixture(i) };
      let bank = putLesson({}, joint, { ...createSession(joint), p });
      for (const l of analog.filter((l) => l.share === joint.share)) {
        const s = readLesson(bank, l);
        expect(s.p).toMatchObject(p);
        check(l, s.p);
        bank = putLesson(bank, l, s);
      }
    },
    20000,
  );
});

it("shared numeric fields use consistent SI units across the full range", () => {
  const ranges = new Map<string, Map<string, Set<string>>>();
  for (const l of analog.filter((l) => l.share === "ota")) {
    for (const p of [
      l.initial,
      { ...l.initial, ...fixture(2) },
      { ...l.initial, mode: 1, topo: 4 },
    ]) {
      for (const c of l.solve(p).controls) {
        if (c.disabled || c.choices || c.toggle) continue;
        const entries = ranges.get(c.key) ?? new Map<string, Set<string>>();
        const desc = ["倍", "×"].includes(c.unit ?? "") ? "" : (c.unit ?? "");
        entries.set(desc, (entries.get(desc) ?? new Set()).add(l.id));
        ranges.set(c.key, entries);
      }
    }
  }
  for (const [key, m] of ranges) expect([...m.keys()], key).toHaveLength(1);
}, 20000);

it("keeps imported values reachable without slider jumps or silent truncation", () => {
  const joint = byLesson("ota-chain")!.lesson;
  const ten = byLesson("st-loop")!.lesson;
  const p = { ...joint.initial, mode: 0, cc: 50e-12, beta: 0, vdd: 6, rz: 1e6 };
  const s = readLesson(
    putLesson({}, joint, { ...createSession(joint), p }),
    ten,
  );
  expect(s.p).toMatchObject(p);
  for (const l of [ten, joint]) {
    const m = l.solve(s.p);
    for (const key of ["cc", "beta", "vdd", "rz"]) {
      const v = s.p[key],
        c = m.controls.find((t) => t.key === key)!;
      expect(c, key).toBeDefined();
      const x = sharedScale(c, v);
      expect(toSlider(v, x), key).toBeCloseTo(key === "beta" ? 0 : 1, 6);
      expect(validateValue(v, x), key).not.toBeNull();
      if (x === c) continue;
      const midway = fromSlider(0.57, x);
      expect(sharedScale(c, midway, v), key).toEqual(x);
      expect(validateValue(midway, x), key).not.toBeNull();
      expect(sharedScale(c, c.min!), key).toBe(c);
    }
  }
});
