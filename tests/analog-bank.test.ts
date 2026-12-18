import { describe, test, expect } from "vitest";
import type { Lesson } from "../src/studio/types";
import {
  type Bank,
  readLesson,
  putLesson,
  editSession,
  travelSession,
  importSession,
} from "../src/studio/state";
import { sharedLesson } from "../src/analog/design";
const make = (id: string, initial: Lesson["initial"]) =>
  sharedLesson({
    id,
    title: id,
    question: id,
    group: "test",
    initial,
    solve() {
      throw Error("UI should not be evaluated.");
    },
  });
const nine = make("op-ota", { topo: 0, mode: 0, opX: 9 }),
  ten = make("st-loop", { stY: 10 }),
  twelve = make("ref-gm", { bias: 2, refZ: 12 });
describe("shared electrical state and independent probes", () => {
  test("first shared page owns the default even before an edit", () => {
    let b: Bank = putLesson({}, nine, readLesson({}, nine));
    expect(readLesson(b, ten).p).toMatchObject({ topo: 0, mode: 0, stY: 10 });
    b = putLesson({}, ten, readLesson({}, ten));
    expect(readLesson(b, nine).p).toMatchObject({ topo: 4, mode: 1, opX: 9 });
  });
  test("crossing chapters retains device and compensation, each page restores its own view", () => {
    let s = readLesson({}, ten);
    s = editSession(s, { ...s.p, rz: 2000, cc: 2e-12, stY: 16 });
    let b = putLesson({}, ten, {
      ...s,
      focus: "rz",
      view: "loop",
      plot: "gain",
      cursors: { gain: 35e6 },
      a: { p: s.p, name: "A" },
    });
    s = readLesson(b, twelve);
    expect(s.p).toMatchObject({ refZ: 12, bias: 0, cc: 2e-12, rz: 2000 });
    expect(s.cursors).toEqual({});
    expect(s.focus).toBeUndefined();
    s = editSession(s, { ...s.p, refZ: 15, mode: 0, bias: 2, mu: 0.5 });
    b = putLesson(b, twelve, {
      ...s,
      view: "current",
      cursors: { current: 0.5 },
      b: { p: s.p, name: "B" },
    });
    s = readLesson(b, ten);
    expect(s).toMatchObject({
      p: { refZ: 15, stY: 16, bias: 2, mu: 0.5 },
      view: "loop",
      plot: "gain",
      focus: "rz",
      cursors: { gain: 35e6 },
    });
    b = putLesson(b, ten, travelSession(s));
    s = readLesson(b, nine);
    expect(s.p).toMatchObject({ rz: 2000, stY: 16, refZ: 12, mu: 1, opX: 9 });
    expect(s.a?.p).toMatchObject({ opX: 9, rz: 2000, refZ: 12 });
    expect(s.b?.p).toMatchObject({ opX: 9, rz: 2000, refZ: 15 });
    expect(travelSession(s, true).p.mu).toBe(0.5);
    expect(readLesson(b, twelve).view).toBe("current");
  });
  test("recalled imported records get new private defaults and never leak into independent labs", () => {
    const src = readLesson({}, ten);
    const next = importSession(src, { ...src.p, cl: 8e-12 }, "rx", "test");
    const b = putLesson({}, ten, next);
    expect(readLesson(b, nine).copies[0].p).toMatchObject({
      cl: 8e-12,
      opX: 9,
    });
    expect(readLesson(b, nine).copies[1].p.cl).toBe(5e-12);
    expect(readLesson(b, { ...nine, share: undefined }).p.cl).toBe(5e-12);
    expect(src.p.cl).toBe(5e-12);
  });
});
