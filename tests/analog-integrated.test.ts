import { describe, it, expect } from "vitest";
import { type Graph, type Params } from "../src/studio/types";
import { probeValue } from "../src/studio/state";
import {
  cases,
  controlled,
  dashboard,
  fixture,
  loadCase,
} from "../src/analog/chain";
import { referencePorts } from "../src/analog/reference/ports";
import { operating } from "../src/analog/operating";
import { jointModel, chainLesson } from "../src/components/AnalogBridge";
import { mirrorSweep } from "./analog-golden";
import { fromTransfer } from "../src/components/MirrorLab/session";
import { ratio } from "../src/mirror/model";
describe("physical cursor coordinates", () => {
  const g: Graph = { title: "", unit: "", x: [0, 1, 2, 3, 4, 5, 6], lines: [] };
  const line = { label: "", x: [1, 3, 5], y: [1, 5, 3] };
  it("interpolates each explicit grid independently", () => {
    expect(probeValue(g, line, 2)).toBe(3);
    expect(probeValue(g, line, 3)).toBe(5);
    expect(probeValue(g, line, 4)).toBe(4);
    expect(probeValue(g, { ...line, step: true }, 4)).toBe(5);
    expect(
      probeValue(
        { ...g, x: [1, 10, 100], log: true },
        { label: "", x: [1, 100], y: [0, -40] },
        1,
      ),
    ).toBeCloseTo(-20, 9);
  });
  it("neither extrapolates nor fills a missing segment", () => {
    expect(probeValue(g, line, 0)).toBeNaN();
    expect(probeValue(g, line, 6)).toBeNaN();
    expect(probeValue(g, { ...line, y: [0, NaN, 2] }, 4)).toBeNaN();
    expect(
      probeValue({ ...g, legend: false }, { ...line, x: [1, 0, -1] }, 1),
    ).toBe(5);
  });
  it("reads the linear and nonlinear traces at the same physical instant", () => {
    const s = jointModel(chainLesson.initial).plots[0];
    const i = s.x.findIndex((x) => x > 50e-9);
    expect(probeValue(s, s.lines[0], i)).toBeCloseTo(
      probeValue(s, s.lines[1], i),
      5,
    );
  });
});
describe("physical handoff from bias to closed loop", () => {
  it("isolates three controlled parameter sets and reports every reason that breaks the fixture", () => {
    cases().forEach(({ p, o, l }, i) => {
      const row = mirrorSweep[i];
      expect(controlled(p).id).toBe(i);
      expect(o.gm1).toBeCloseTo(row.gm, 9);
      expect(o.itail).toBeCloseTo(row.iss, 10);
      expect(o.a0).toBeCloseTo(row.a, 2);
      expect(l.gx / 1e6).toBeCloseTo(row.gx, 2);
      expect(l.pm).toBeCloseTo(row.pm, 1);
    });
    const p = fixture(2);
    for (const key of [
      "mirrorPole",
      "parasitics",
      "linkSecond",
      "cc",
      "rz",
      "beta",
      "ln",
      "wlN",
      "lambdaP",
      "linkR",
      "mu",
      "vdd",
      "mode",
      "temp",
      "mirror",
      "refK",
    ]) {
      expect(controlled({ ...p, [key]: p[key] ? p[key] / 2 : 1 }).id, key).toBe(
        -1,
      );
    }
    expect(
      controlled({ ...p, mirrorPole: 1, parasitics: 1, linkSecond: 1 }).reasons
        .length,
    ).toBe(3);
  });
  it("accounts for the reference overhead and fixed second stage", () => {
    const a = dashboard(fixture(1)),
      b = dashboard(fixture(2));
    expect(a.o.power).toBeCloseTo(360e-6, 10);
    expect(b.o.corePower).toBeCloseTo(420e-6, 10);
    expect(b.o.power).toBeCloseTo(540e-6, 10);
    expect(b.o.margin).toBeLessThan(a.o.margin);
    expect(b.settled).toBeGreaterThan(0);
    expect(b.accuracy).toBeCloseTo(1 / 5001, 10);
    expect(b.noise.rms).toBeGreaterThan(0);
    expect(b.l.stable).toBe(true);
    expect(b.o.i2).toBe(a.o.i2);
    expect(operating({ ...fixture(2), linkSecond: 1 }).i2).toBeCloseTo(
      2 * a.o.i2,
      10,
    );
  });
  it("preserves the user compensation during the equivalent → device handover", () => {
    const p: Params = {
      ...chainLesson.initial,
      gm1: 0.002,
      rz: 2123,
      cc: 0.9e-12,
    };
    const q = chainLesson.adjust!(p, { mode: 0 });
    expect(q).toMatchObject({ rz: 2123, cc: 0.9e-12 });
    expect(operating(q).gm1).toBeCloseTo(0.0001, 8);
    expect(operating(q).gm1).not.toBe(operating(p).gm1);
  });
  it("does not stamp unphysical working points as passing", () => {
    for (const patch of [
      { refK: 1 },
      { vdd: 0.4 },
      { refStart: 0 },
      { vcm: 0.5 },
      { refRs: 0 },
    ] as Params[]) {
      const d = dashboard({ ...fixture(2), ...patch });
      expect(d.valid).toBe(false);
      expect(d.settled).toBeNaN();
      expect(d.step).toBeNull();
      expect(d.warning).toBeTruthy();
      expect(d.tests.every((t) => !t.pass)).toBe(true);
    }
    const clip = dashboard({ ...fixture(0), stepV: 1.8 });
    expect(clip.step?.anyClip).toBe(true);
    expect(clip.settled).toBeNaN();
    expect(clip.tests.find((t) => t.key === "ts")?.pass).toBe(false);
  });
  it("links the actual reference current to the chapter 05 mirror", () => {
    const p = { ...chainLesson.initial, ...fixture(2), vdd: 3.2 };
    const req = jointModel(p).links?.find(
      (t) => t.send?.target === "current-mirror-lab",
    )?.send;
    expect(req).toBeDefined();
    const mirror = fromTransfer(req!)!.d;
    expect(mirror.vdd).toBe(3.2);
    expect(mirror.ref * ratio(mirror)).toBeCloseTo(operating(p).itail, 10);
  });
});

describe("only connected reference ports participate in the budget", () => {
  it("switching from fully differential to single ended removes CMFB bias power exactly once", () => {
    const p = { ...fixture(2), useCM: 1, topo: 1 };
    const a = operating(p),
      b = operating({ ...p, topo: 4 });
    expect(a.power - a.corePower).toBeCloseTo(referencePorts(p).power, 12);
    expect(a.power - a.corePower).toBeGreaterThan(b.power - b.corePower);
    expect(b.power - b.corePower).toBeCloseTo(
      referencePorts({ ...p, useCM: 0 }).power,
      12,
    );
    const vi = { ...p, bias: 4, topo: 1 };
    expect(operating(vi).power - operating(vi).corePower).toBeCloseTo(
      referencePorts({ ...vi, useCM: 0 }).power,
      12,
    );
  });
  it("equivalent input currents do not accidentally turn on hidden self bias circuitry", () => {
    const p = { ...fixture(2), mode: 1, useCM: 1, topo: 1 };
    const a = operating(p),
      b = operating({ ...p, topo: 4 });
    expect(a.power - a.corePower).toBeCloseTo(
      referencePorts({ ...p, bias: 0 }).power,
      12,
    );
    expect(b.power).toBe(b.corePower);
    expect(b.itail).toBe(20e-6);
    const d = dashboard({ ...p, topo: 4, vdd: 0.5 });
    expect(d.valid).toBe(true);
    expect(d.warning).toMatch(/器件余量/);
    expect(
      d.tests
        .filter((t) => ["ts", "otaSwingMin", "otaSrMin"].includes(t.key))
        .every((t) => !t.pass),
    ).toBe(true);
  });
  it("loading the migration experiment maintains the same acceptance criteria", () => {
    const goals = {
      pMax: 0.00033,
      targetPM: 70,
      stepV: 0.04,
      noiseH: 300e3,
      ts: 20e-9,
    };
    for (const i of [-1, 0, 1, 2]) {
      const d = loadCase({ ...fixture(1), ...goals }, i);
      expect(d).toMatchObject(goals);
      if (i >= 0) expect(controlled(d).id).toBe(i);
    }
  });
});
