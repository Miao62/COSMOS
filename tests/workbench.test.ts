import { describe, expect, it } from "vitest";
import { fitScope, scopeHeight, type ScopeKind } from "../src/studio/split";
import { buildGraph, tickLabels, hasCurveChange } from "../src/studio/chart";
import {
  createSession,
  editSession,
  controlText,
  editorFormat,
  parseControl,
} from "../src/studio/state";
import { starts } from "../src/components/Studio/FirstMove";
import { byLesson, lessons } from "../src/studio/registry";
import type { Graph } from "../src/studio/types";

describe("Responsive display budgets", () => {
  const desktop = { width: 920, height: 644, above: 65, below: 81 };
  it("gives the schematic more room for a trace, and gives both Bode panels and long digital buses more space", () => {
    const base = fitScope({ ...desktop, kind: "trace" });
    const dual = fitScope({ ...desktop, kind: "bode" });
    const timing = fitScope({ ...desktop, kind: "timing", lanes: 8 });
    expect(dual.auto).toBeGreaterThan(base.auto + 50);
    expect(timing.auto).toBeGreaterThan(base.auto + 50);
    expect(base.auto).toBeLessThan(desktop.height / 2);
    expect(
      fitScope({ ...desktop, width: 400, aspect: 2.4, kind: "trace" }).auto,
    ).toBeGreaterThan(base.auto);
    expect(
      fitScope({ ...desktop, height: 770, kind: "trace" }).auto,
    ).toBeGreaterThan(base.auto);
    expect(
      fitScope({ ...desktop, below: 112, kind: "trace" }).auto,
    ).toBeGreaterThan(base.auto);
  });
  it.each<ScopeKind>([
    "trace",
    "timing",
    "bode",
    "plane",
    "strip",
    "network",
    "spectral",
    "path",
  ])(
    "%s stays bounded at small sizes and keeps the requested proportion when resizing back",
    (kind) => {
      for (const height of [35, 251, 342, 391, 465, 601, 960, 1660]) {
        const fit = fitScope({ ...desktop, height, kind, lanes: 5 });
        expect(fit.min).toBeLessThanOrEqual(fit.auto);
        expect(fit.auto).toBeLessThanOrEqual(fit.max);
        expect(fit.max).toBeLessThanOrEqual(height);
        expect(scopeHeight(fit, 2)).toBe(fit.max);
        expect(scopeHeight(fit, -1)).toBe(fit.min);
        expect(scopeHeight(fit, undefined)).toBe(fit.auto);
        expect(scopeHeight(fit, Number.NaN)).toBe(fit.auto);
      }
      const large = fitScope({ ...desktop, kind, lanes: 3 }),
        small = fitScope({ ...desktop, kind, height: 320 });
      expect(scopeHeight(large, 0.47)).toBe(Math.round(large.height * 0.47));
      expect(scopeHeight(small, 0.47)).toBeLessThan(large.auto);
    },
  );
});

describe("Graph geometry and probe math", () => {
  const g: Graph = {
    title: "temperature",
    x: [0, 1, 2],
    xUnit: "K",
    unit: "V",
    lines: [
      { label: "wide", y: [0, 0.2, 1.3] },
      { label: "trim", y: [1.19994, 1.2, 1.19997] },
    ],
  };
  it("compares actual traces, including explicit abscissas and gaps, and skips marker-only changes", () => {
    const base = { ...g, lines: [{ label: "wave", y: [0, NaN, 2] }] };
    expect(
      hasCurveChange(
        { ...base, markers: [{ x: 1, label: "T" }] },
        structuredClone(base),
      ),
    ).toBe(false);
    expect(hasCurveChange({ ...base, x: [0, 2, 4] }, base)).toBe(true);
    expect(
      hasCurveChange(
        { ...base, lines: [{ ...base.lines[0], x: [0, 2, 3] }] },
        base,
      ),
    ).toBe(true);
    expect(
      hasCurveChange(
        { ...base, lines: [{ ...base.lines[0], step: true }] },
        base,
      ),
    ).toBe(true);
    expect(
      hasCurveChange(
        { ...base, lines: [{ ...base.lines[0], y: [0, 0, 2] }] },
        base,
      ),
    ).toBe(true);
  });
  it("keeps the 1% budget in view on log axes even if the curve spans six decades", () => {
    const l = byLesson("op-spec")!.lesson;
    const plot = (patch = {}) =>
      l
        .solve({ ...l.initial, ...patch })
        .plots.find((g) => g.title === "增益预算")!;
    const graph = plot();
    const p = buildGraph(graph, undefined, 395, 120);
    expect(p.logY).toBe(true);
    expect(p.Y(1)).toBeLessThan(p.bottom - 25);
    expect(p.Y(1)).toBeGreaterThan(p.top + 12);
    expect(p.invY(p.Y(0.5))).toBeCloseTo(0.5, 10);
    expect(p.invX(p.X(1990))).toBeCloseTo(1990, 8);
    expect(p.xLabels.join()).toContain("10²");
    expect(hasCurveChange(graph, plot({ errDC: 0.005, opA: 1200 }))).toBe(
      false,
    );
    expect(hasCurveChange(graph, plot({ targetGain: 20 }))).toBe(true);
    expect(buildGraph({ ...g, logY: true }, undefined, 395, 120).logY).toBe(
      false,
    );
    expect(
      buildGraph(
        { ...g, logY: true, lines: [{ label: "s", y: [1, -1, 2] }] },
        undefined,
        395,
        120,
      ).logY,
    ).toBe(false);
  });
  it("fits a selected small signal and the matching reference, with readable ticks", () => {
    const ref = {
      ...g,
      lines: [
        { label: "trim", y: [1.19993, 1.19995, 1.19999] },
        { label: "wide", y: [0, 1, 2] },
      ],
    };
    const wide = buildGraph(g, ref, 700, 195),
      trim = buildGraph(g, ref, 700, 195, 1);
    expect(Math.abs(wide.Y(1.2) - wide.Y(1.19994))).toBeLessThan(1);
    expect(Math.abs(trim.Y(1.2) - trim.Y(1.19994))).toBeGreaterThan(110);
    expect(trim.invY(trim.bottom)).toBeLessThan(1.19993);
    expect(
      trim.series.filter((t) => t.selected).map((t) => t.line.label),
    ).toEqual(["trim", "trim"]);
    expect(new Set(trim.yLabels).size).toBe(trim.yLabels.length);
    expect(tickLabels([1.199995, 1.200005], "V")).toEqual([
      "1.199995 V",
      "1.200005 V",
    ]);
  });
  it("retains step offsets during isolation and breaks paths at missing samples", () => {
    const q = {
      ...g,
      lines: [
        { label: "clk", y: [0, 1, 0], step: true, offset: 0 },
        { label: "out", y: [2, NaN, 3], step: true, offset: 2 },
      ],
    };
    const normal = buildGraph(q, undefined, 900, 295),
      solo = buildGraph(q, undefined, 900, 295, 0);
    expect(solo.lanes).toBe(true);
    expect(solo.Y(2)).toBe(normal.Y(2));
    expect(solo.series[0].d.match(/M/g)?.length).toBe(2);
    expect(solo.series[1].d).toMatch(/H.*V/);
  });
  for (const [id, title] of [
    ["sram", "读 SNM"],
    ["sram", "保持 SNM"],
    ["bistable", "相平面 · 拖初值"],
  ]) {
    it(
      title +
        " preserves a square and both coordinates before and after enlargement",
      () => {
        const l = byLesson(id)!.lesson,
          q = l.solve(l.initial).plots.find((t) => t.title === title)!;
        expect(q.plane).toBeDefined();
        for (const [w, h] of [
          [350, 143],
          [945, 170],
          [600, 660],
          [367, 835],
        ]) {
          const p = buildGraph(q, undefined, w, h);
          expect(p.right - p.left).toBeCloseTo(p.bottom - p.top, 8);
          expect(p.X(0.7) - p.X(0.3)).toBeCloseTo(p.Y(0.3) - p.Y(0.7), 8);
          expect(p.invX(p.X(0.53))).toBeCloseTo(0.53, 8);
          expect(p.invY(p.Y(0.42))).toBeCloseTo(0.42, 8);
          expect(p.series.every((s) => !/(NaN|Infinity)/.test(s.d))).toBe(true);
        }
      },
    );
  }
  it("keeps level labels on their guides without colliding at low heights", () => {
    const levels = [0.1, 0.5, 0.9, 0.91];
    const v = {
      ...g,
      lines: [{ label: "output", y: [0, 0.48, 1] }],
      markers: levels.map((y) => ({ y, label: 100 * y + "%" })),
    };
    for (const h of [78, 97, 102, 111, 112, 115, 164, 350]) {
      const p = buildGraph(v, undefined, 425, h);
      expect(p.markerLabels.filter(Boolean)).toHaveLength(4);
      p.markerLabels.forEach((label, i) => {
        expect(Math.abs(label!.y - 4 - p.Y(levels[i]))).toBeLessThan(2);
        for (const o of p.markerLabels.slice(i + 1))
          expect(
            Math.abs(o!.x - label!.x) > 20 || Math.abs(o!.y - label!.y) >= 15,
          ).toBe(true);
      });
    }
  });
  it("inverts a log probe accurately on narrow, large and fractional-pixel surfaces", () => {
    const q = { ...g, log: true, x: [1e-4, 10, 1e6] };
    for (const [w, h] of [
      [322, 119],
      [1063.5, 313.25],
      [789, 199],
    ]) {
      const p = buildGraph(q, undefined, w, h);
      for (const x of q.x) expect(p.invX(p.X(x)) / x).toBeCloseTo(1, 8);
      expect(new Set(p.xLabels).size).toBe(p.xt.length);
    }
  });
});
describe("Percentage parameters", () => {
  it("accepts percentages on the displayed scale without changing the stored SI ratio", () => {
    const l = byLesson("op-spec")!.lesson;
    const c = l.solve(l.initial).controls.find((t) => t.key === "errDC")!;
    expect(controlText(0.01, c)).toBe("1 %");
    expect(editorFormat(0.005, c)).toEqual({ value: "0.5", unit: "%" });
    for (const entered of ["0.5%", "0.5％", "0.5", " 0.5 % "])
      expect(parseControl(entered, c, "%")).toBe(0.005);
    for (const bad of ["-1%", "20.1%", "1V", ""])
      expect(parseControl(bad, c, "%")).toBeNull();
  });
  it("round trips the nominal error budgets on every lesson that exposes one", () => {
    const ids = new Set<string>();
    for (const { lesson: l } of lessons)
      for (const c of l.solve(l.initial).controls.filter((c) => c.percent)) {
        ids.add(l.id);
        const f = editorFormat(l.initial[c.key], c);
        expect(f.unit).toBe("%");
        expect(
          parseControl(f.value, c, f.unit),
          l.id + "/" + c.key,
        ).toBeCloseTo(l.initial[c.key], 10);
      }
    expect([...ids]).toEqual(
      expect.arrayContaining(["op-spec", "st-opt", "ota-chain"]),
    );
  });
});
describe("First actions use real controls", () => {
  it("starts with a clean response and retains both presets for deliberate comparison", () => {
    const l = byLesson("op-spec")!.lesson,
      s = createSession(l);
    expect(s.compare).toBeUndefined();
    expect(s.a).toBeDefined();
    expect(s.b).toBeDefined();
    const after = editSession(s, { ...s.p, errDC: 0.003 });
    expect(after.compare).toBe("last");
    expect(after.past[0]).toEqual(s.p);
  });
  for (const { lesson: l } of lessons) {
    it(
      l.id + " has a working initial control or direct circuit actions",
      () => {
        const cue = starts[l.id],
          m = l.solve(l.initial);
        if (!cue) {
          expect((m.actions ?? []).length).toBeGreaterThan(0);
          return;
        }
        const [k, phrase, plot] = cue;
        expect(m.controls.some((c) => c.key === k && !c.disabled)).toBe(true);
        expect(phrase.split(/[\[\]]/)).toHaveLength(3);
        if (plot) expect(m.plots.map((p) => p.title)).toContain(plot);
      },
    );
  }
});
