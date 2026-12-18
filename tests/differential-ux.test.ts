import { describe, expect, it } from "vitest";
import {
  analyzeDifferential,
  defaultDiffDesign,
} from "../src/differential/solver";
import { differentialBias } from "../src/mirror/ota";
import { design } from "../src/mirror/model";
import {
  createSession,
  editSession,
  fieldGroups,
  freshDisplay,
  primaryGroups,
  reveal,
  sameDesign,
  transfer,
  travel,
} from "../src/components/DifferentialLab/session";
import { readings } from "../src/components/DifferentialLab/readings";
import { experiments } from "../src/components/DifferentialLab/DiffSidebar";
import type {
  DiffDesign,
  DiffExperimentId as Id,
} from "../src/differential/types";

const change = (d: DiffDesign, n: number) => ({
  ...d,
  values: { ...d.values, vdiff: n },
});

describe("Differential Lab history", () => {
  it("deduplicates an edit without conflating finite and open impedances", () => {
    const s = createSession("common-mode");
    const a = structuredClone(s.d);
    expect(sameDesign(s.d, a)).toBe(true);
    expect(editSession(s, a)).toBe(s);
    a.values.rss = Infinity;
    const b = editSession(s, a);
    expect(b.past).toHaveLength(1);
    expect(sameDesign(a, structuredClone(a))).toBe(true);
    expect(travel(travel(b), true).d.values.rss).toBe(Infinity);
    expect(editSession(b, { ...a, load: "diode" }).past).toHaveLength(2);
  });
  it("coalesces a complete drag but never the next drag or exact entry", () => {
    let s = createSession("basic");
    for (let i = 1; i <= 30; i++) s = editSession(s, change(s.d, i * 1e-3), 1);
    expect(s.past).toHaveLength(1);
    s = editSession(s, change(s.d, 0.19), 2);
    s = editSession(s, change(s.d, 0.17));
    expect(s.past).toHaveLength(3);
    expect(travel(s).d.values.vdiff).toBe(0.19);
    const prev = travel(travel(s));
    expect(prev.d.values.vdiff).toBeCloseTo(0.03);
    expect(travel(prev).d.values.vdiff).toBe(0);
    expect(travel(prev, true).d.values.vdiff).toBe(0.19);
    expect(editSession(prev, change(prev.d, 0.27)).future).toHaveLength(0);
  });
  it("keeps a viewed chart through parameter undo and restores full snapshots on reset", () => {
    const initial = createSession("basic");
    const s = editSession(initial, change(initial.d, 0.11));
    const changed = {
      ...s,
      display: {
        ...s.display,
        tab: "波形",
        wave: "误差",
        view: "cm-equiv" as const,
        level: "物理",
      },
    };
    expect(travel(changed).display).toEqual(changed.display);
    const reset = editSession(
      changed,
      defaultDiffDesign(),
      undefined,
      freshDisplay(),
    );
    const restored = travel(reset);
    expect(restored.display).toEqual(changed.display);
    expect(restored.d.values.vdiff).toBe(0.11);
    expect(travel(restored, true).display).toEqual(freshDisplay());
    const viewed = { ...initial, display: changed.display };
    expect(
      travel(editSession(viewed, initial.d, undefined, freshDisplay())).display,
    ).toEqual(changed.display);
  });
  it("retains a receiving-side checkpoint independently from the 50-step working history", () => {
    const s = createSession("common-mode");
    const prior = {
      ...s,
      d: change(s.d, 0.04),
      display: { ...s.display, tab: "波形", wave: "相减" },
    };
    const imported = differentialBias(design("basic"), 85e-6, Infinity);
    let received = transfer(prior, imported);
    expect(travel(received).d).toEqual(prior.d);
    expect(travel(received).display).toEqual(prior.display);
    expect(travel(travel(received), true).d).toEqual(imported);
    expect(transfer(received, structuredClone(imported))).toBe(received);
    for (let i = 1; i <= 60; i++)
      received = editSession(received, change(received.d, i / 1000));
    expect(received.past).toHaveLength(50);
    expect(received.beforeTransfer?.d).toEqual(prior.d);
    expect(received.beforeTransfer?.display).toEqual(prior.display);
  });
});

describe("Differential Lab contextual readouts", () => {
  it("exposes controls for all twelve default diagrams", () => {
    const ids = Object.keys(experiments) as Id[];
    expect(ids).toHaveLength(12);
    for (const id of ids) {
      const d = defaultDiffDesign(id),
        tab = experiments[id][3];
      const v = readings(d, analyzeDifferential(d), tab);
      expect(v.items).toHaveLength(4);
      for (const [label, text, k] of v.items) {
        expect(text, id + " " + label).not.toMatch(/NaN|undefined|Infinity/);
        expect(fieldGroups[k]).toBeTruthy();
      }
      expect(primaryGroups(d, tab).length).toBeGreaterThan(0);
    }
  });
  it("keeps direct inputs and common/differential coordinates distinct", () => {
    let display = freshDisplay();
    display = reveal(display, "vin1");
    expect(display.input).toBe("legs");
    expect(display.groups.input).toBe(true);
    display = reveal(display, "rss");
    expect(display.input).toBe("legs");
    expect(display.groups.tail).toBe(true);
    display = reveal(display, "vcm");
    expect(display.input).toBe("both");
    expect(display.groups.tail).toBe(true);
  });
  it("updates the high-frequency readout at the actual cursor frequency", () => {
    const d = defaultDiffDesign("frequency");
    d.values.freqHz = 1e5;
    const low = readings(d, analyzeDifferential(d), "频响");
    d.values.freqHz = 1e9;
    const high = readings(d, analyzeDifferential(d), "频响");
    expect(low.items[0][1]).not.toBe(high.items[0][1]);
    expect(low.items[1][1]).not.toBe(high.items[1][1]);
    expect(high.items[0][2]).toBe("freqHz");
    expect(primaryGroups(d, "频响")[0]).toBe("tail");
  });
});
