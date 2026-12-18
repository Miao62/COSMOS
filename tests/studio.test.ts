import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { createElement as h } from "react";
import { workspaces, findWorkspace } from "../src/workspaces";
import { lessons, chapters, byLesson } from "../src/studio/registry";
import {
  createSession,
  editSession,
  travelSession,
  adjust,
  importSession,
  fromSlider,
  toSlider,
  inputFormat,
  display,
  cursorIndex,
} from "../src/studio/state";
import { parseEntry } from "../src/spectral/interaction";
import {
  type Ctx,
  type Control,
  type Lesson,
  type Params,
  type Model,
} from "../src/studio/types";
import { validateCircuit, pass, mos, dc, bisect } from "../src/digital/mos";
const digital = lessons.filter(
  (x) => findWorkspace(x.workspace)?.section === "digital",
);
const area = (id: string) => byLesson(id)!.lesson;
describe("shared SI and numerical guardrails", () => {
  it("separates conduction, terminal reversal, cutoff and reverse bias", () => {
    expect(mos(1.2, 0).i).toBe(0);
    expect(mos(1.2, 0).region).toBe("triode");
    expect(mos(0.4, 0.8).region).toBe("cutoff");
    for (const type of ["n", "p"] as const) {
      const a = type === "n" ? 1.2 : 0,
        b = 1.2 - a;
      const v = pass(type, a, 0.2, 1, b),
        u = pass(type, a, 1, 0.2, b);
      expect(v.source).toEqual(u.source);
      expect(v.i).toBeLessThan(0);
      expect(v.i).toBe(-u.i);
    }
    expect(pass("n", 1.2, 0, 0.5, 0.1).valid).toBe(false);
  });
  it("handles missing DC solutions and spectra without invented roots", () => {
    expect(dc((v) => 0.3 - v, 0, 1).value).toBeCloseTo(0.3, 10);
    expect(dc(() => 0, 0, 1)).toMatchObject({
      lo: 0,
      hi: 1,
      valid: true,
      unique: false,
    });
    expect(dc(() => 1, 0, 1).valid).toBe(false);
    expect(bisect((v) => v * v + 1, 0, 1)).toBeNaN();
  });
  it("keeps engineering scale through editing", () => {
    for (const [value, unit] of [
      [1e-15, "F"],
      [2e-12, "s"],
      [1e-6, "m"],
      [4.07e-9, "V/√Hz"],
      [5e3, "Ω"],
      [2e-3, "S"],
      [42, "°"],
      [1000000, "Hz"],
      [0.69, "V"],
      [1e-27, ""],
    ] as const) {
      const c = {
        unit,
        key: "p",
        label: "val",
        min: value * 0.01,
        max: value * 30,
        log: true,
      };
      const fmt = inputFormat(value, c);
      expect(
        parseEntry(fmt.value, unit, fmt.unit) / value,
        unit + " " + JSON.stringify(fmt),
      ).toBeCloseTo(1, 7);
      expect(fromSlider(toSlider(value, c), c) / value).toBeCloseTo(1, 6);
    }
    expect(display(Infinity, "Ω")).toBe("∞");
    expect(display(NaN)).toBe("—");
  });
});
describe("design history", () => {
  it("undo coalesces a continuous gesture and isolates incoming copies", () => {
    const lesson = area("path"),
      initial = createSession(lesson);
    expect(initial.a!.p.k).toBe(1);
    expect(initial.b!.p.k).toBe(2);
    const a = editSession(initial, { ...initial.p, k: 1.2 }, 4);
    const b = editSession(a, { ...a.p, k: 1.5 }, 4);
    expect(b.past).toHaveLength(1);
    const c = travelSession(b);
    expect(c.p.k).toBe(1);
    expect(travelSession(c, true).p.k).toBe(1.5);
    const d = importSession(b, { ...b.p, k: 8 }, "试验", "前一章");
    expect(d.copies.map((v) => v.p.k)).toEqual([8, 1.5]);
    expect(travelSession(d).p.k).toBe(1.5);
    expect(b.p.k).toBe(1.5);
  });
});
describe("chapter registry and integration", () => {
  it("keeps one unambiguous route and one lesson id per experiment", () => {
    const ids = workspaces.map((x) => x.id);
    expect(new Set(ids).size).toBe(21);
    expect(
      workspaces.filter((w) => w.section === "digital").map((w) => w.code),
    ).toEqual(["", "01", "05", "06", "07", "08", "09", "10", "13", "16", ""]);
    expect(
      workspaces.filter((w) => w.section === "analog").map((w) => w.code),
    ).toEqual(["02", "03", "04", "05", "06", "07", "08", "09", "10", "12"]);
    expect(new Set(lessons.map((o) => o.lesson.id)).size).toBe(lessons.length);
    expect(chapters["digital-project"]?.lessons).toHaveLength(3);
    expect(digital.length).toBeGreaterThanOrEqual(60);
  });
  it.each(digital.map((o) => o.lesson.id))(
    "%s initializes, graphs, renders, transfers",
    (id) => {
      const l = area(id),
        q = l.solve({ ...l.initial });
      expect(q.plots.length).toBeGreaterThan(0);
      expect(new Set(q.plots.map((v) => v.title)).size).toBe(q.plots.length);
      expect(q.metrics.length).toBeGreaterThan(0);
      expect(new Set(q.controls.map((c) => c.key)).size, id).toBe(
        q.controls.length,
      );
      for (const g of q.plots) {
        expect(g.x.length).toBeGreaterThan(0);
        expect(
          g.x.every(
            (v, i) => Number.isFinite(v) && (i === 0 || v >= g.x[i - 1]),
          ),
          g.title + " x",
        ).toBe(true);
        if (g.log) expect(g.x[0]).toBeGreaterThan(0);
        for (const t of g.lines)
          expect(t.y.length, g.title + " " + t.label).toBe((t.x ?? g.x).length);
      }
      for (const a of [...(q.links ?? []), ...(q.actions ?? [])]) {
        if (!a.send || a.disabled) continue;
        const t = byLesson(a.send.target);
        expect(
          t ?? findWorkspace(a.send.target),
          a.label + " " + a.send.target,
        ).toBeDefined();
        expect(
          Object.values(a.send.values).every(Number.isFinite),
          a.label,
        ).toBe(true);
        if (!t) continue;
        const incoming = adjust(
          t.lesson,
          { ...t.lesson.initial },
          { ...a.send.values },
        );
        const next = t.lesson.solve(incoming);
        for (const c of next.controls) {
          const v = incoming[c.key];
          if (!(c.key in a.send.values) || !Number.isFinite(v)) continue;
          if (c.min != null)
            expect(
              v + Math.abs(v) * 1e-9,
              id + "→" + t.lesson.id + "." + c.key,
            ).toBeGreaterThanOrEqual(c.min);
          if (c.max != null)
            expect(
              v - Math.abs(v) * 1e-9,
              id + "→" + t.lesson.id + "." + c.key,
            ).toBeLessThanOrEqual(c.max);
        }
      }
      for (const view of q.views ?? ["原理图"]) {
        const g = q.plots[0],
          i = cursorIndex(g, g.cursor);
        const ctx: Ctx = {
          p: l.initial,
          view,
          plot: g.title,
          x: g.x[i],
          index: i,
          focus: "",
          seek() {},
          send() {},
          select() {},
          set() {},
          at(label) {
            return g.lines.find((v) => v.label === label)?.y[i] ?? NaN;
          },
        };
        const str = renderToStaticMarkup(h("svg", null, q.diagram(ctx)));
        expect(str.length).toBeGreaterThan(100);
        expect(
          str.match(/(?:NaN|Infinity|undefined)(?:<|\s|")/),
          id + " " + view + " finite SVG",
        ).toBeNull();
      }
    },
  );
});
describe("combinational lesson range and action sweeps", () => {
  const selected = digital.filter(
    (e) =>
      ["gate-lab", "method-lab", "digital-project"].includes(e.workspace) &&
      e.lesson.id !== "one-bit",
  );
  it.each(selected.map((o) => o.lesson.id))(
    "%s controls accept both edges",
    (id) => {
      const l = area(id),
        p = l.initial,
        m = l.solve(p);
      for (const c of m.controls) {
        if (c.disabled) continue;
        const edits = c.choices
          ? c.choices.map((_, i) => i)
          : c.toggle
            ? [0, 1]
            : [c.min!, c.max!];
        for (const v of edits) {
          const q = adjust(l, p, { [c.key]: v });
          const a = l.solve(q);
          expect(a.plots.length, c.key).toBeGreaterThan(0);
          expect(
            a.metrics.some((x) => String(x[1]) === "undefined"),
            c.key,
          ).toBe(false);
        }
      }
      for (const action of m.actions ?? [])
        if (action.set && !action.disabled) {
          const change =
            typeof action.set === "function" ? action.set(p) : action.set;
          expect(
            l.solve(adjust(l, p, change)).metrics.length,
            action.label,
          ).toBeGreaterThan(0);
        }
    },
  );
});

import { eventIndex, pickByKey } from "../src/studio/state";
import { editBit } from "../src/digital/logic/method";
describe("playback and keyboard select real samples", () => {
  it("skips rounded events and reverses on the same sample throughout the curriculum", () => {
    let checked = 0;
    for (const { lesson: l } of digital) {
      for (const g of l.solve({ ...l.initial }).plots) {
        if (!g.play || !g.x.length || g.x.length < 2) continue;
        checked++;
        const hits = g.events?.length
          ? Array.from(
              new Set([
                0,
                ...g.events
                  .filter(Number.isFinite)
                  .map((t) => cursorIndex(g, t)),
                g.x.length - 1,
              ]),
            ).sort((a, b) => a - b)
          : g.x.map((_, i) => i);
        const points =
          hits.length < 42
            ? hits
            : hits.filter(
                (_, i) =>
                  i === hits.length - 1 ||
                  i % Math.ceil(hits.length / 40) === 0,
              );
        for (const x of points) {
          const next = eventIndex(g, x, 1);
          const prev = eventIndex(g, x, -1);
          expect(next).not.toBe(x);
          expect(prev).not.toBe(x);
          expect(eventIndex(g, next, -1)).toBe(x);
          expect(eventIndex(g, prev, 1)).toBe(x);
        }
      }
    }
    expect(checked).toBeGreaterThan(16);
  });
  for (const id of ["lut", "logic-tour", "flow", "gate-net"])
    it(id + " keyboard updates the same input row as pointer picking", () => {
      const l = area(id),
        p = { ...l.initial, ...(id === "flow" ? { style: 3 } : {}) };
      const g = l.solve(p).plots.find((v) => v.pick)!;
      expect(g).toBeDefined();
      for (let i = 0; i < g.x.length; i++) {
        const patch = pickByKey(g, i)!;
        expect(patch).toBeDefined();
        const next = l
          .solve(adjust(l, p, patch))
          .plots.find((v) => v.title === g.title)!;
        expect(next.cursor).toBeCloseTo(g.x[i], 9);
      }
    });
  it("the FPGA workflow keeps its functional preview and graph in sync", () => {
    const l = area("flow"),
      p = { ...l.initial, style: 3 };
    const a = l.solve(p);
    const b = l.solve({ ...p, ...editBit(p, a.plots[0].cursor!) });
    expect(b.warning).toMatch(/配置/);
    expect(b.metrics[0][1]).not.toBe(a.metrics[0][1]);
    expect(b.metrics[3][1]).toBe("7 / 8");
  });
});
