import { describe, it, expect } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { createElement } from "react";
import { dram, dramDefaults } from "../src/digital/memory/dram";
import { oneStudy, oneDefaults } from "../src/digital/memory/one";
import {
  flashEdit,
  flash,
  flashAction,
  flashDefaults,
  flashCharge,
} from "../src/digital/memory/array";
import {
  memoryChapter,
  ioChapter,
  oneBit,
} from "../src/components/DigitalMemory";
import type { Lesson, Ctx, Params } from "../src/studio/types";
import {
  createSession,
  adjust,
  importSession,
  editSession,
  travelSession,
} from "../src/studio/state";
const lessons = [...memoryChapter.lessons, ...ioChapter.lessons, oneBit];
const get = (id: string) => lessons.find((m) => m.id === id)!;
function check(lesson: Lesson, p: Params, full = false) {
  const m = lesson.solve(p);
  expect(m.plots.length).toBeGreaterThan(0);
  for (const g of m.plots) {
    expect(g.x.every(Number.isFinite), g.title).toBe(true);
    expect(
      g.x.every((v, i) => !i || v >= g.x[i - 1]),
      g.title,
    ).toBe(true);
    for (const l of g.lines)
      expect(l.y.length, l.label).toBe((l.x ?? g.x).length);
    if (!full) continue;
    for (const view of m.views ?? ["原理图"]) {
      for (const index of [0, Math.floor(g.x.length / 2), g.x.length - 1]) {
        const ctx: Ctx = {
          p,
          set() {},
          focus: "",
          select() {},
          plot: g.title,
          index,
          x: g.x[index],
          at: (label) =>
            g.lines.find((l) => l.label === label)?.y[index] ?? NaN,
          seek() {},
          view,
          send() {},
        };
        const markup = renderToStaticMarkup(
          createElement("svg", {}, m.diagram(ctx)),
        );
        expect(markup).not.toMatch(/NaN|Infinity|undefined/);
        if (m.probe) expect(m.probe(ctx)).toBeDefined();
      }
    }
  }
  for (const c of m.controls) {
    expect(Number.isFinite(p[c.key]), lesson.id + " " + c.key).toBe(true);
    if (c.choices) expect(c.choices[p[c.key]], c.key).toBeDefined();
  }
  return m;
}
describe("integrated bit, persistent charge, imported state", () => {
  it("compares matched 20 fF capacitor and KCL storage models", () => {
    const s = oneStudy(oneDefaults);
    expect(s.atHold).toBeCloseTo(1.1, 10);
    expect(s.high(0.01)).toBeCloseTo(0.7, 10);
    expect(s.retention).toBeCloseTo(0.008, 10);
    expect(s.stable!.power * 1e12).toBeCloseTo(1.2, 5);
    expect(s.memory!.bit).toBe(1);
    expect(s.dr.first.sharedBL).toBeCloseTo(0.65, 6);
    expect(s.dr.second.diff).toBeCloseTo(0.06, 6);
    const lost = oneStudy({ ...oneDefaults, restore: 0 });
    expect(lost.dr.first.x).toBeCloseTo(0.65, 8);
    expect(lost.dr.second.diff).toBeCloseTo(0.005, 6);
    expect(oneStudy({ ...oneDefaults, power: 0 }).memory).toBeNull();
  });
  it("never refreshes from a secret copy of the requested bit", () => {
    const r = dram({ ...dramDefaults, restore: 0 }),
      next = dram(dramDefaults, 1, true, r.first.x);
    expect(next.held).toBeCloseTo(0.66, 6);
    expect(next.first.diff).toBeCloseTo(0.006, 6);
    expect(next.first.enabled).toBe(false);
    expect(dram(dramDefaults, 1, true, 0.1).first.bit).toBe(0);
    expect(dram(dramDefaults, 1, true, 1.1).first.bit).toBe(1);
  });
  it("does not move charge when changing the address", () => {
    let p: Params = { ...flashDefaults };
    const edit = (q: Params) => {
      p = flashEdit(p, q);
    };
    edit(flashAction(p, 1));
    expect(flash(p).result).toBe(0);
    edit({ row: 2 });
    expect(flash(p).vt).toBeCloseTo(1.2, 9);
    edit({ row: 1 });
    expect(flash(p).result).toBe(0);
    edit({ col: 1 });
    expect(flash(p).result).toBe(1);
    edit({ command: 5 });
    for (let r = 0; r < 4; r++)
      for (let c = 0; c < 4; c++) expect(flashCharge(p, r, c)).toBe(0);
    edit({ command: 4, page: 0 });
    for (const c of [0, 1, 2, 3])
      expect(flashCharge(p, 1, c) * 1e15).toBeCloseTo(c % 2 ? 0 : -0.4, 8);
    edit(flashAction(p, 3));
    edit(flashAction(p, 3));
    edit({ col: 2 });
    expect(flash(p).result).toBe(1);
  });
  it("copies selected transfer values and preserves the prior target design", () => {
    const a = get("dram"),
      b = get("mem-sense");
    const transfer = a
      .solve(a.initial)
      .links!.find((v) => v.send?.target === b.id)!.send!;
    const state = createSession(b),
      p = adjust(b, state.p, transfer.values),
      next = importSession(state, p, "读出负载", "DRAM");
    expect(next.p.cl * 1e15).toBeCloseTo(200, 8);
    expect(next.p.vdiff).toBeCloseTo(0.06, 6);
    expect(next.copies[1].p.cl * 1e15).toBeCloseTo(20, 8);
    expect(travelSession(next).p).toEqual(b.initial);
    expect(
      get("clock-tree").solve(get("clock-tree").initial).links![0].send!.values
        .skew * 1e12,
    ).toBeCloseTo(13.86294, 5);
  });
  it("clears valid state through a power cycle until an explicit write", () => {
    const a = get("sram");
    const s = createSession(a);
    const off = editSession(s, adjust(a, s.p, { power: 0 })),
      on = adjust(a, off.p, { power: 1 });
    expect(on.bit).toBe(-1);
    expect(on.valid).toBe(0);
    expect(a.solve(on).metrics[0][1]).toBe("X");
    const p = adjust(oneBit, adjust(oneBit, oneBit.initial, { power: 0 }), {
      power: 1,
    });
    expect(p.valid).toBe(0);
    expect(adjust(oneBit, p, { stage: 0 }).valid).toBe(1);
  });
  it("reads the actual latched state after both successful and failed writes", () => {
    const a = get("sram");
    const good = adjust(a, a.initial, { mode: 1, target: 1, bit: 0 });
    const recovery = adjust(a, good, { mode: 0 });
    expect(recovery.bit).toBe(1);
    expect(recovery.seedQ).toBeGreaterThan(1.1);
    const fail = adjust(a, { ...good, pulse: 3e-12 }, { mode: 0 });
    expect(fail.bit).toBe(0);
    expect(fail.seedQ).toBeLessThan(0.1);
  });
});
describe("workbench registration and reproducible presets", () => {
  for (const l of lessons)
    it(l.id + " accepts each exposed endpoint independently", () => {
      const m = l.solve(l.initial);
      for (const c of m.controls) {
        if (c.disabled) continue;
        const endpoints = c.choices
          ? c.choices.map((_, i) => i)
          : c.toggle
            ? [1 - l.initial[c.key]]
            : [c.min, c.max];
        for (const value of endpoints) {
          if (value === undefined) continue;
          const p = adjust(l, l.initial, { [c.key]: value });
          expect(() => check(l, p), c.key + "=" + value).not.toThrow();
        }
      }
    });
  for (const l of lessons)
    it(l.id + " renders the full default and recomputes all actions", () => {
      const model = check(l, l.initial, true);
      for (const patch of l.presets ?? []) check(l, { ...l.initial, ...patch });
      for (const a of model.actions ?? [])
        if (a.set && !a.disabled) {
          const edit = typeof a.set === "function" ? a.set(l.initial) : a.set;
          check(l, adjust(l, l.initial, edit));
        }
    });
  for (const [id, patches] of Object.entries({
    dram: [
      { real: 1, wl: 1.2 },
      { hold: 0.002, leak: 1e-12, restore: 0 },
      { three: 1 },
      { tech: 1 },
      { tech: 2 },
      { delay: 0 },
      { read: 0.1e-9, delay: 1e-9 },
    ],
    sram: [
      { power: 0 },
      { mode: 1, bit: 1 },
      { mode: 2, upsetQ: 0.25 },
      { lambda: 0.1 },
      { sweep: 1 },
    ],
    "mem-sense": [{ vdiff: 0.005 }, { gm: 0 }, { vcm: 0.05 }],
    "mem-array": [{ size: 2, row: 12, col: 15 }],
    "mem-rom": [{ nand: 1 }, { nand: 1, vpass: 0.1 }],
    "mem-flash": [
      { nand: 1, vpass: 0.5 },
      { bitsMode: 3 },
      { power: 0 },
      { command: 4 },
    ],
    "io-pad": [
      { esd: 1 },
      { esd: 1, initial: -2e3 },
      { esd: 1, rail: 1 },
      { esd: 1, initial: 0 },
    ],
    "io-bus": [
      { a: 0, b: 0 },
      { alternate: 1, gap: -1e-10 },
    ],
    "clock-tree": [{ extra: 1 }, { swap: 1 }, { freq: 20e9, cb: 500e-15 }],
    "one-bit": [{ power: 0 }, { restore: 0 }, { hold: 0 }, { leak: 0 }],
  }))
    it(id + " renders alternate topologies", () => {
      const l = get(id);
      for (const p of patches)
        check(l, adjust(l, l.initial, p as Params), true);
    });
});
