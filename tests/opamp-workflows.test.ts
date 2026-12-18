import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, it, expect } from "vitest";
import { opAmpChapter } from "../src/components/AnalogOpAmp";
import { operating } from "../src/analog/operating";
import { devicePreset } from "../src/analog/design";
import {
  adjust,
  createSession,
  cursorIndex,
  editSession,
  importSession,
  pickByKey,
  probeValue,
  putLesson,
  readLesson,
  travelSession,
} from "../src/studio/state";
import type { Ctx, Model, Lesson, Params } from "../src/studio/types";

const chapter = opAmpChapter.lessons;
const [spec, ota, telescope, compare, boost, cmfb, slew, error] = chapter;
const make = (l: Lesson, patch: Params = {}) => adjust(l, l.initial, patch);
const link = (m: Model, to: string, index = 0) =>
  m.links!.filter((a) => a.send?.target === to)[index];
const send = (m: Model, to: string, index = 0) =>
  link(m, to, index).send!.values;
const scene = (m: Model, p: Params, view: string, plot = 0, focus = "") => {
  const g = m.plots[plot],
    index = cursorIndex(g, g.key ? p[g.key] : g.cursor);
  const ctx: Ctx = {
    p,
    view,
    focus,
    index,
    x: g.x[index],
    plot: g.title,
    at: (k) =>
      probeValue(
        g,
        g.lines.find((l) => l.label === k),
        index,
      ),
    set() {},
    seek() {},
    select() {},
    send() {},
  };
  return renderToStaticMarkup(h("svg", null, m.diagram(ctx)));
};

describe("09 · applied actions and electrical design handoffs", () => {
  it("opens the independent problem first and keeps it separate from the shared OTA", () => {
    expect(chapter.map((l) => l.id)).toEqual([
      "op-spec",
      "op-ota",
      "op-telescope",
      "op-compare",
      "op-boost",
      "op-cmfb",
      "op-slew",
      "op-error",
    ]);
    expect(spec.share).toBeUndefined();
    expect(telescope.share).toBeUndefined();
    expect(ota.initial).toMatchObject({ topo: 0, mode: 0 });
    for (const l of [ota, compare, boost, cmfb, slew, error])
      expect(l.share).toBe("ota");
  });
  it("copies an exact single-pole candidate or only its goals", () => {
    const p = make(spec, {
        cl: 7e-12,
        targetGain: 20,
        opA: 2100,
        opGm: 0.024,
        stepV: 0.001,
      }),
      m = spec.solve(p);
    const single = send(m, "op-ota");
    expect(single).toMatchObject({
      mode: 1,
      topo: 0,
      beta: 0.05,
      cl: 7e-12,
      targetGain: 20,
      stepV: 0.001,
    });
    const o = operating(make(ota, single));
    expect(o.a0).toBeCloseTo(2100, 8);
    expect(o.gbw / 1e6).toBeCloseTo(545.6741, 3);
    expect(send(m, "st-loop")).toEqual(single);
    const target = send(m, "op-ota", 1);
    expect(target).toMatchObject({
      topo: 0,
      mode: 0,
      targetGain: 20,
      cl: 7e-12,
    });
    expect(target).not.toHaveProperty("gm1");
  });
  it("a manually adjusted common mode or dimension is always sampled on its own curve", () => {
    const p = make(telescope, { opLength: 2.15, outCm: 1.65, opWidth: 1.3 }),
      m = telescope.solve(p);
    const cm = m.plots[0];
    expect(cm.lines[0].y[cursorIndex(cm, p.outCm)]).toBeCloseTo(3, 10);
    for (const g of m.plots) {
      const value = p[g.key!],
        j = cursorIndex(g, value);
      expect(g.x[j]).toBe(value);
      expect(pickByKey(g, j)).toMatchObject({ [g.key!]: value });
      expect(g.x.every((x, i) => i === 0 || x > g.x[i - 1])).toBe(true);
    }
    for (const key of ["opTail", "opN", "opP", "outCm"])
      expect(scene(m, p, "")).toContain('data-drag="' + key + '"');
    expect(
      link(telescope.solve(make(telescope, { outCm: 0.7 })), "op-ota").disabled,
    ).toBe(true);
  });
  it("stores the telescope design, updates a second lesson and restores the design that preceded import", () => {
    const values = send(
      telescope.solve(make(telescope, { opLength: 2 })),
      "op-ota",
    );
    const receiver = createSession(ota);
    const s = importSession(
      receiver,
      adjust(ota, receiver.p, values),
      "3V 例题",
      telescope.title,
    );
    let bank = putLesson({}, ota, s);
    const a = readLesson(bank, boost);
    expect(a.p).toMatchObject({
      topo: 2,
      mode: 0,
      iss: 0.003,
      lp: 1e-6,
      lambdaP: 0.2,
      opAux: 20,
    });
    expect(a.copies[0].p).toMatchObject({ lp: 1e-6 });
    expect(a.copies[1].p).toMatchObject({ topo: 0 });
    bank = putLesson(bank, boost, editSession(a, { ...a.p, cl: 8e-12 }));
    const b = readLesson(bank, ota);
    expect(b.p.cl).toBe(8e-12);
    expect(travelSession(b).p.cl).toBe(5e-12);
    expect(travelSession(travelSession(b)).p.topo).toBe(0);
    expect(readLesson(bank, spec).p.cl).toBe(5e-12);
    expect(readLesson(bank, telescope).p.opLength).toBe(1);
  });
  it("uses the candidate geometry when an equal-power design is loaded", () => {
    const p = make(compare, {
      pMax: 0.003,
      opFirst: 3,
      opSecond: 4,
      crossLoad: 1,
      opFraction: 0.25,
    });
    const m = compare.solve(p);
    for (const index of [0, 1]) {
      const copy = send(m, "op-ota", index),
        d = { ...p, ...copy },
        o = operating(d);
      expect(o.valid).toBe(true);
      expect(copy).toMatchObject({
        topo: 3 + index,
        mode: 0,
        crossLoad: 0,
        bias: 0,
        linkSecond: 0,
      });
      expect(o.power).toBeCloseTo(0.003, 10);
      expect(o.itail).toBeCloseTo(0.25e-3, 13);
      expect(o.a0).toBeCloseTo(Number(m.metrics[index][1]), 7);
    }
  });
  it.each([0, 1, 2, 3, 4])(
    "maps topology %i to external VDD and terminal conventions",
    (topo) => {
      const p = { ...devicePreset, topo, vdd: 3.1, vdiff: 1e-6 };
      const o = operating(p),
        m = ota.solve(p),
        amp = send(m, "amplifier-lab"),
        pair = send(m, "differential-lab"),
        mirror = send(m, "current-mirror-lab");
      expect(amp.vdd).toBe(3.1);
      expect(amp.gm).toBe(o.two ? o.gm2 : o.gm1);
      expect(amp.rd).toBe(o.two ? o.rSink : o.rP);
      if (o.folded || o.telescope) {
        expect(amp.topo).toBe(3);
        expect(amp.gm2).toBe(o.gmCas);
        expect(amp.ro).toBe(o.folded ? o.rFold : o.roN);
        expect(amp.ro2).toBeGreaterThan(0);
      }
      expect(pair).toMatchObject({ iss: 20e-6, vdd: 3.1 });
      expect(pair.vcm).toBe(
        o.folded ? p.vdd - ota.initial.vcm : ota.initial.vcm,
      );
      expect(pair.vdiff).toBe(o.two || o.folded ? -1e-6 : 1e-6);
      expect(mirror).toMatchObject({ ref: 20e-6, ratio: 1, vdd: 3.1 });
      expect(link(m, o.two ? "st-miller" : "st-loop").send!.values).toEqual({});
      expect(link(m, "ref-bias").send!.values).toEqual({});
    },
  );
  it("prevents copying a disconnected reference in equivalent mode", () => {
    const p = make(ota, { bias: 2, mirror: 2, iss: 30e-6 });
    const mirror = send(ota.solve(p), "current-mirror-lab");
    expect(mirror.ref).toBeCloseTo(10e-6, 13);
    expect(mirror.ratio).toBe(2);
    for (const q of [
      { ...p, mode: 1 },
      { ...p, vdd: 0.8 },
    ]) {
      const m = ota.solve(q);
      for (const id of [
        "amplifier-lab",
        "differential-lab",
        "current-mirror-lab",
      ])
        expect(link(m, id).disabled).toBe(true);
    }
  });
});
describe("09 · electrical views and plot annotations", () => {
  it.each([0, 1, 2, 3, 4])(
    "shows all transistor groups in both views of topology %i",
    (topo) => {
      const p = make(ota, { topo, mirrorPole: 1 }),
        m = ota.solve(p);
      for (const view of ["晶体管", "节点电压"]) {
        const html = scene(m, p, view);
        expect(html).not.toMatch(/NaN|undefined|Infinity/);
        for (let num = 1; num <= [5, 5, 9, 11, 7][topo]; num++)
          expect(html).toContain('data-part="M' + num + '"');
        if (topo === 4)
          for (const key of ["E", "A", "Rz", "Cc"])
            expect(html).toContain('data-part="' + key + '"');
      }
      expect(scene(m, p, "交流等效")).toContain('data-part="CL"');
      expect(m.terms?.["Gₘ₁"]).toBe("M1");
      const marks = m.plots.find((g) => g.title === "开环增益")!.markers!;
      if (topo === 0 || topo === 4)
        expect(marks.find((q) => q.label === "F")?.x).toBeCloseTo(
          operating(p).fMirror,
          3,
        );
      if (topo === 2 || topo === 3) {
        expect(m.views).toContain("半电路");
        expect(scene(m, p, "半电路")).toContain('data-part="cx"');
        expect(marks.find((q) => q.label === "X")?.x).toBeCloseTo(
          operating(p).fX,
          3,
        );
      }
    },
  );
  it("changes the actual slew-limited waveform and labels clipping without fabricating a settling time", () => {
    for (const [stepV, status] of [
      [0.001, "线性"],
      [0.7, "限流"],
      [2.5, "削顶"],
    ] as const) {
      const p = make(slew, { stepV }),
        m = slew.solve(p);
      expect(m.metrics[3][1]).toBe(status);
      const g = m.plots[0];
      if (status !== "线性") expect(g.bands!.length).toBeGreaterThan(0);
      if (status === "削顶") {
        expect(m.metrics[2][1]).toBe("未建立");
        expect(g.markers).toEqual([]);
      }
      expect(scene(m, p, "限流支路")).not.toMatch(/NaN|undefined|Infinity/);
    }
  });
  it("leaves unmodelled interference channels without a fabricated suppression ratio", () => {
    const p = make(error, { opSupplyC: 0, opSupplyG: 0, opImbalance: 0 }),
      m = error.solve(p);
    expect(m.metrics[2][1]).toBe("未建模");
    expect(m.metrics[3][1]).toBe("未建模");
    expect(
      m.plots
        .find((g) => g.title === "抑制比")!
        .lines.every((l) => l.y.every(Number.isNaN)),
    ).toBe(true);
  });
  it("renders explicit diagnostics rather than valid-looking results in a failed bias or reference state", () => {
    for (const l of [ota, boost, cmfb, slew, error]) {
      const p = make(l, { vdd: 0.8, mode: 0 });
      const m = l.solve(p);
      expect(m.warning, l.id).toBeTruthy();
      for (const view of m.views ?? [""])
        expect(scene(m, p, view), l.id).not.toMatch(/NaN|undefined|Infinity/);
    }
  });
});
