import { describe, expect, it } from "vitest";
import { createElement, Fragment } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import {
  deviceChapter,
  inverterChapter,
  switchingChapter,
} from "../src/components/DigitalFront";
import { dcParameters } from "../src/components/DigitalFront/inverter";
import { switchingSettings } from "../src/components/DigitalFront/switching";
import { wireSettings } from "../src/components/DigitalFront/wire";
import { inverterDC } from "../src/digital/front/dc";
import {
  adjust,
  createSession,
  cursorIndex,
  editSession,
  importSession,
  travelSession,
} from "../src/studio/state";
import type { Ctx, Lesson, Model, Params } from "../src/studio/types";

const units = [deviceChapter, inverterChapter, switchingChapter].flatMap(
  (c) => c.lessons,
);
const lesson = (id: string) => units.find((l) => l.id === id)!;
function setup(id: string, changes: Params = {}) {
  const l = lesson(id),
    p = adjust(l, l.initial, changes);
  return { p, m: l.solve(p) };
}
function validate(l: Lesson, p: Params, render = true) {
  const m = l.solve(p);
  expect(m.plots.length, l.id).toBeGreaterThan(0);
  expect(new Set(m.plots.map((g) => g.title)).size, l.id + " graph names").toBe(
    m.plots.length,
  );
  expect(new Set(m.controls.map((c) => c.key)).size, l.id + " controls").toBe(
    m.controls.length,
  );
  for (const c of m.controls) {
    expect(Number.isFinite(p[c.key]), l.id + "/" + c.key).toBe(true);
  }
  for (const g of m.plots) {
    const name = l.id + "/" + g.title;
    expect(g.x.length, name).toBeGreaterThan(0);
    expect(
      g.x.every((v, i) => Number.isFinite(v) && (!i || v >= g.x[i - 1])),
      name,
    ).toBe(true);
    for (const line of g.lines)
      expect(line.y.length, name + "/" + line.label).toBe(
        (line.x ?? g.x).length,
      );
    if (render)
      for (const view of m.views ?? ["原理图"]) {
        const index = cursorIndex(g, g.key ? p[g.key] : undefined);
        const ctx: Ctx = {
          p,
          set: () => {},
          select: () => {},
          plot: g.title,
          view,
          index,
          x: g.x[index],
          focus: "",
          seek: () => {},
          send: () => {},
          at: (label) =>
            g.lines.find((s) => s.label === label)?.y[index] ?? NaN,
        };
        const svg = renderToStaticMarkup(
          createElement("svg", null, m.diagram(ctx)),
        );
        expect(svg, name).not.toMatch(/NaN|Infinity|undefined/);
        expect(svg, name).toMatch(/path|rect/);
        const detail = renderToStaticMarkup(
          createElement(Fragment, null, m.details?.(ctx), m.extras?.(ctx)),
        );
        expect(detail, name).not.toMatch(/NaN|Infinity|undefined/);
        m.probe?.(ctx);
      }
  }
  return m;
}
function read(m: Model, label: string) {
  return m.metrics.find((t) => t[0] === label)?.[1] as number;
}
describe("01/05/06 · shared workbench state and diagrams", () => {
  it.each(units.map((l) => [l.id] as const))(
    "%s can be entered independently and renders every default diagram",
    (id) => {
      const l = lesson(id),
        p = { ...l.initial };
      const m = validate(l, p);
      for (const act of m.actions ?? [])
        if (act.set && !act.disabled) {
          const patch = typeof act.set === "function" ? act.set(p) : act.set;
          const q = adjust(l, p, patch);
          validate(l, q, false);
        }
      expect(p).toEqual(l.initial);
    },
  );
  it.each(units.map((l) => [l.id] as const))(
    "%s accepts accessible control endpoints",
    (id) => {
      const l = lesson(id);
      const p = l.initial;
      for (const c of l.solve(p).controls) {
        if (c.disabled) continue;
        const values = c.toggle
          ? [1 - p[c.key]]
          : c.choices
            ? [0, c.choices.length - 1]
            : [c.min!, c.max!];
        for (const value of values) {
          if (value === p[c.key]) continue;
          try {
            validate(l, adjust(l, p, { [c.key]: value }), false);
          } catch (e) {
            throw Error(id + " at " + c.key + "=" + value + ": " + e);
          }
        }
      }
    },
  );
  it("uses the same SI topology, bias, geometry and explicit C after DC → switching", () => {
    for (const topo of [0, 1, 2, 3]) {
      const { p, m } = setup("inverter", {
        topo,
        r: 20e3,
        cl: 17e-15,
        body: 1,
        loaded: 1,
        rload: 230e3,
        mismatch: 1,
        clm: 1,
      });
      const msg = m.links?.find((a) => a.send?.target === "switching")!.send!;
      const received = setup("switching", msg.values);
      const { q } = switchingSettings(received.p);
      expect(q.cl).toBe(17e-15);
      expect(q.topo).toBe(topo);
      expect(received.p.wn).toEqual(p.wn);
      expect(received.p.wp).toEqual(p.wp);
      const dc = dcParameters(p);
      for (const vin of [0, 0.6, 1.8]) {
        expect(inverterDC(q, vin)).toEqual(inverterDC(dc, vin));
      }
    }
  });
  it("copies saved designs, resets independent topology and undoes a parameter edit", () => {
    const l = lesson("inverter"),
      s = createSession(l);
    const session = editSession(
      s,
      adjust(l, s.p, { r: 20e3, loaded: 1, body: 1, mismatch: 1 }),
    );
    const incoming = {
      vdd: 1.2,
      bn: 2e-4,
      bp: 2e-4,
      lambda: 0,
      vt: 0.4,
      vtp: 0.4,
      topo: 3,
      gl: 1e-9 / 1.2,
      vin: 0.6,
      y0: 0.62,
      probe: 1,
    };
    const imported = importSession(
      session,
      adjust(l, session.p, incoming),
      "反相器 A",
      "双稳态",
    );
    expect(imported.copies[1].p.r).toBe(20e3);
    expect(dcParameters(imported.p)).toMatchObject({
      gl: incoming.gl,
      gamma: 0,
      vt: 0.4,
      vtp: 0.4,
    });
    expect(imported.p.cursorY).toBe(0.62);
    expect(travelSession(imported).p).toEqual(session.p);
    expect(travelSession(session).p).toEqual(l.initial);
  });
  it("keeps the input/output intersection synchronized, including a released node", () => {
    const l = lesson("inverter");
    let p = adjust(l, l.initial, { cursorY: 0.27 });
    expect(p.probe).toBe(1);
    expect(p.y0).toBe(0.27);
    p = adjust(l, p, { r: 20000, vin: 1.8 });
    expect(p.probe).toBe(0);
    expect(p.cursorY).toBeCloseTo(0.3, 10);
    expect(read(l.solve(p), "低电平 VOL")).toBeCloseTo(0.3, 10);
    const m = setup("dc-noise", { conservative: 1 }).m;
    expect(read(m, "低裕度 NML")).toBeCloseTo(0.65, 10);
  });
  it("keeps one and only one physical degree of freedom when fitting a CMOS ratio", () => {
    const l = lesson("dc-noise"),
      p = l.initial;
    const size = adjust(l, p, { ratio: 4, fit: 0 }),
      mu = adjust(l, p, { ratio: 4, fit: 1 });
    expect(size.wp / p.wp).toBeCloseTo(0.25, 10);
    expect(size.muP).toBe(p.muP);
    expect(mu.muP / p.muP).toBeCloseTo(0.25, 10);
    expect(mu.wp).toBe(p.wp);
    expect(read(l.solve(size), "翻转 VM")).toBeCloseTo(
      read(l.solve(mu), "翻转 VM"),
      9,
    );
  });
  it("keeps RC and transistor properties separate across repeated transfers", () => {
    const d = lesson("switch-device"),
      s = lesson("switching");
    const eq = adjust(d, d.initial, {
      body: 1,
      clm: 1,
      velocity: 1,
      eq: 1,
      vgs: 0.44,
    });
    expect(read(d.solve(eq), "工作区")).toBe("闭合");
    const old = adjust(s, s.initial, {
      mode: 1,
      vbn: 0.2,
      bpBias: 0.2,
      gamma: 0.4,
      gl: 0.0001,
      topo: 1,
    });
    const source = setup("switch-device", { wn: 2 }).m;
    const patch = source.links!.find((a) => a.send?.target === "switching")!
      .send!.values;
    const v = adjust(s, old, patch);
    const result = switchingSettings(v);
    expect(result.q).toMatchObject({
      gl: 0,
      topo: 3,
      vbn: 0,
      bpBias: 0,
      gamma: 0,
      bn: 0.0004,
    });
    expect(result.q.cl * 1e15).toBeCloseTo(15, 9);
  });
  it("replays a sampled Pareto point with a fresh physical model", () => {
    const l = lesson("sw-power");
    const { m, p } = setup(l.id, { scan: 1, width: 2e-9, slew: 100e-12 });
    const g = m.plots.find((v) => v.title === "Pareto")!;
    const i = g.x.length - 1;
    const patch = g.pick!(g.x[i], g.lines[0].y[i], i)!;
    const next = adjust(l, p, patch);
    const q = switchingSettings(next, true);
    const result = l.solve(next);
    const supplied = read(result, "供电能量");
    const energy = supplied + q.cin * next.scale * next.vdd ** 2;
    expect(energy / g.lines[0].y[i]).toBeCloseTo(1, 3);
  });
  it("restores nominal conductor parameters when transferred to a previously scaled network", () => {
    const l = lesson("sw-wire");
    const old = { ...l.initial, k: 3, geometry: 1, coupled: 1, model: 3 };
    const wire = { rd: 1200, rw: 2700, cw: 20e-15, rx: 8e-15 };
    const received = adjust(l, old, wire);
    expect(wireSettings(received).q).toEqual(wire);
    expect(received.model).toBe(2);
  });
  it("applies every listed MOS patch and geometry extreme without clipped data", () => {
    for (const [id, changed] of [
      [
        "switch-device",
        { pmos: 1, body: 1, clm: 1, velocity: 1, sub: 1, wp: 32 },
      ],
      ["switch-device", { eq: 1, vgs: 0 }],
      ["switch-pass", { body: 1, high: 0 }],
      ["switch-scale", { lock: 1, k: 4 }],
      ["inverter", { body: 1, topo: 1, overlay: 1, loaded: 1 }],
      ["dc-noise", { vdd: 0.8, vt: 0.7, vtp: 0.7, vin: 0.4 }],
      [
        "switching",
        { mode: 1, parasitic: 1, fanout: 10, slew: 250e-12, width: 1.5e-9 },
      ],
      [
        "sw-power",
        { mode: 1, slew: 150e-12, leaky: 1, sequence: 1, pattern: 0b10110101 },
      ],
      [
        "sw-wire",
        { segments: 4, geometry: 1, coupled: 1, direction: 2, edge: 12 },
      ],
      ["sw-wire", { model: 3, m: 12, segment: 10 }],
      ["sw-buffer", { n: 12, polarity: 1 }],
      ["sw-ring", { n: 8 }],
    ] as [string, Params][]) {
      const l = lesson(id);
      validate(l, adjust(l, l.initial, changed));
    }
  });
});
