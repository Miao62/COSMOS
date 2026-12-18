import { expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { referenceChapter } from "../src/components/AnalogReference";
import type { Ctx, Lesson, Model, Params } from "../src/studio/types";
import {
  adjust,
  putLesson,
  readLesson,
  editSession,
  travelSession,
} from "../src/studio/state";
import { operating } from "../src/analog/operating";
import {
  fullParams,
  idealReference,
  constantGmPreset,
} from "../src/analog/reference/defaults";
import { referencePorts } from "../src/analog/reference/ports";
import { precision } from "../src/analog/reference/precision";
import { bandPoint } from "../src/analog/reference/bandgap";
import { sweep, trim } from "../src/analog/reference/temperature";
import { fromTransfer } from "../src/components/MirrorLab/session";

const all = referenceChapter.lessons;
const lesson = (s: string) => all.find((l) => l.id === "ref-" + s)!;
function solve(s: string, a: Params = {}) {
  const l = lesson(s),
    p = { ...l.initial, ...a };
  return { p, m: l.solve(p), l };
}
function click(l: Lesson, p: Params, label: string) {
  const a = l.solve(p).actions!.find((a) => a.label === label)!;
  expect(!a.disabled && !!a.set).toBe(true);
  return adjust(l, p, typeof a.set === "function" ? a.set(p) : a.set!);
}
function graphIntegrity(m: Model) {
  for (const g of m.plots) {
    expect(
      g.x.every((u, i, x) => Number.isFinite(u) && (!i || u > x[i - 1])),
      g.title,
    ).toBe(true);
    if (g.log) expect(g.x[0]).toBeGreaterThan(0);
    for (const row of g.lines) {
      expect(row.y).toHaveLength(g.x.length);
      expect(
        row.y.every((v) => typeof v === "number" && Math.abs(v) !== Infinity),
        row.label,
      ).toBe(true);
    }
  }
}
function figure(m: Model, p: Params, view: string) {
  const g = m.plots[0];
  const ctx: Ctx = {
    view,
    p,
    set: () => {},
    send: () => {},
    select: () => {},
    seek: () => {},
    focus: "",
    index: 0,
    x: g.x[0],
    plot: g.title,
    at: (k) => g.lines.find((t) => t.label === k)?.y[0] ?? NaN,
  };
  return renderToStaticMarkup(m.diagram(ctx));
}

it("registers twelve independent questions in one electrical design", () => {
  expect(all).toHaveLength(12);
  expect(new Set(all.map((l) => l.id)).size).toBe(12);
  expect(all.every((l) => l.share === "ota")).toBe(true);
});
it.each(all.map((l) => [l.id, l] as const))(
  "%s has monotone SI traces, renderable views, and coherent controls",
  (_id, l) => {
    const p = l.initial,
      m = l.solve(p);
    expect(m.metrics.length).toBeGreaterThanOrEqual(4);
    expect(m.warning).toBeUndefined();
    expect(new Set(m.controls.map((x) => x.key)).size).toBe(m.controls.length);
    graphIntegrity(m);
    for (const view of m.views ?? ["原理图"]) {
      const svg = figure(m, p, view);
      expect(svg).toContain("<path");
      expect(svg).not.toMatch(/NaN|Infinity|undefined/);
    }
    for (const c of m.controls) {
      expect(Number.isFinite(p[c.key]), c.key).toBe(true);
      const edges = c.toggle
        ? [1 - p[c.key]]
        : c.choices
          ? [c.choices.length - 1]
          : [c.min, c.max];
      for (const v of edges) {
        if (v === undefined) continue;
        const next = adjust(l, p, { [c.key]: v });
        const z = l.solve(next);
        graphIntegrity(z);
        expect(
          z.metrics.some((row) => row[1] === undefined),
          c.key,
        ).toBe(false);
      }
    }
    for (const a of m.actions ?? []) {
      if (a.disabled || !a.set) continue;
      const next = click(l, p, a.label);
      const z = l.solve(next);
      graphIntegrity(z);
      if (a.plot)
        expect(
          z.plots.map((g) => g.title),
          a.label,
        ).toContain(a.plot);
      expect(figure(z, next, z.views?.[0] ?? "原理图")).not.toMatch(
        /NaN|Infinity|undefined/,
      );
    }
  },
);
it("matches the chapter 5 lower mirror with explicit SI values", () => {
  const { l, p } = solve("bias");
  const a = adjust(l, p, { mirror: 3 });
  expect(a.iss).toBeCloseTo(30e-6, 12);
  expect(l.solve(a).metrics[0][1]).toBeCloseTo(10e-6, 13);
  expect(l.solve(a).metrics[1][1]).toBeCloseTo(30e-6, 13);
  const t = l
    .solve(a)
    .links!.find((s) => s.send?.target === "current-mirror-lab")!.send!;
  const old = fromTransfer(t)!;
  expect(old.d.ref).toBeCloseTo(10e-6, 13);
  expect(old.d.w2 / old.d.w).toBeCloseTo(3, 12);
});
it("restores the same self-bias, migration and load history from different lessons", () => {
  const a = lesson("gm"),
    b = lesson("start");
  const s = readLesson({}, a);
  const p = click(a, s.p, "迁移率减半");
  const bank = putLesson({}, a, editSession(s, p));
  const v = readLesson(bank, b);
  expect(v.p.mu).toBe(0.5);
  expect(b.solve(v.p).metrics[0][1]).toBeCloseTo(20e-6, 10);
  expect(travelSession(v).p.mu).toBe(1);
  const send = a
    .solve(p)
    .links!.find((x) => x.send?.target === "op-ota")!.send!;
  const o = operating({ ...p, ...send.values });
  expect(o.itail).toBeCloseTo(40e-6, 12);
  expect(o.gm1).toBeCloseTo(100e-6, 12);
  expect(o.r1).toBeCloseTo(5e5, 5);
});
it("retains the gate feedback direction and disables PTAT on reversed inputs", () => {
  const { m } = solve("ptat", { bgReverse: 1 });
  expect(m.warning).toContain("正反馈");
  expect(
    m
      .links!.filter((x) => x.send?.target !== "ref-band")
      .every((a) => a.disabled),
  ).toBe(true);
  const one = solve("band", { bgN: 1 }).m;
  expect(one.warning).toMatch(/n ≤ 1/);
  expect(one.actions!.find((a) => a.label === "300 K 斜率归零")!.disabled).toBe(
    true,
  );
  expect(one.metrics[0][1]).toBeNull();
});
it("holds every locked error fixed and shows an exact noninteger quadratic extremum", () => {
  const { p, l } = solve("band", {
    bgB: -2e-6,
    bgVos: 0.0007,
    bgLockVos: 1,
    bgLockProcess: 1,
    bgMirrorErr: 0.01,
  });
  const optimal = click(l, p, "全温区峰峰最小");
  expect(optimal).toMatchObject({
    bgB: -2e-6,
    bgVos: 0.0007,
    bgMirrorErr: 0.01,
  });
  const t = sweep(optimal);
  expect(t.span).toBeCloseTo(0.0136125, 11);
  expect(t.t.some((x) => Math.abs(x - 315.65) < 1e-6)).toBe(true);
  const m = l.solve({ ...p, bgLockM: 1 });
  expect(m.actions!.every((a) => a.disabled)).toBe(true);
  expect(m.controls.find((c) => c.key === "bgM")!.disabled).toBe(true);
});
it("trims the actual finite-gain, differential resistance network", () => {
  const p = fullParams({
    ...idealReference,
    bgLow: 1,
    bgMirrorErr: -0.02,
    bgRatioErr: 0.01,
    bgDTc: 0.0003,
    bgFinite: 1,
    bgB: -1e-6,
  });
  const a = trim(p, true),
    b = trim(p, false);
  expect(sweep({ ...p, bgM: a }).local).toBeCloseTo(0, 8);
  expect(sweep({ ...p, bgM: b }).span).toBeLessThanOrEqual(
    sweep({ ...p, bgM: a }).span,
  );
});
it("does not offer an unreachable local slope target for nearly equal current densities", () => {
  const { p, m } = solve("band", { bgN: 1.05 });
  expect(m.actions!.find((a) => a.label === "300 K 斜率归零")!.disabled).toBe(
    true,
  );
  expect(m.warning).toContain("超出可调范围");
  expect(trim(p, false)).toBe(60);
});
it("marks an undefined phase margin when the reference has no unity crossing", () => {
  const { m } = solve("load", { bgLoop: 0.5 });
  expect(m.warning).toContain("没有 0 dB 交越");
  expect(m.metrics[0][1]).toBeGreaterThan(0);
});
it("converts the same voltage to current while keeping the CMFB voltage path separate", () => {
  const { p, l, m } = solve("link", { ...constantGmPreset });
  const cm = m.links!.find((a) => a.send?.target === "op-cmfb")!;
  expect(cm.disabled).toBe(false);
  expect(cm.send!.values).toEqual({
    mode: 0,
    topo: 1,
    useCM: 1,
    cmScale: 1.25,
  });
  const o = operating({ ...p, ...cm.send!.values });
  expect(o.valid).toBe(true);
  expect(o.ocm).toBeCloseTo(1.5, 13);
  expect(o.vmin).toBeCloseTo(0.7, 12);
  expect(o.vmax).toBeCloseTo(2.8, 12);
  for (const scale of [0.2, 4]) {
    const z = l.solve({ ...p, cmScale: scale });
    expect(z.links![0].disabled).toBe(true);
  }
  const asI = click(l, p, "V/I → 镜像");
  const s = l.solve(asI).links!.find((a) => a.send?.target === "st-loop")!;
  expect(s.send!.values).toMatchObject({
    mode: 0,
    bias: 4,
    viR: 120000,
    mirror: 2,
  });
  expect(operating({ ...p, ...s.send!.values }).itail).toBeCloseTo(20e-6, 12);
  expect(referencePorts({ ...p, ...s.send!.values }).power).toBeCloseTo(
    3 * (3 * bandPoint(p).i4 + 2 * p.bgIq + 10e-6),
    11,
  );
  const dead = click(l, asI, "启动死锁");
  expect(l.solve(dead).links!.every((a) => a.disabled)).toBe(true);
  expect(l.solve(dead).warning).toContain("互相等待");
  expect(l.solve({ ...asI, vdd: 1.6 }).links!.every((a) => a.disabled)).toBe(
    true,
  );
});
it("keeps the floating voltage difference fixed when shifting its common mode", () => {
  const p = fullParams({}),
    q = precision(p);
  expect(q.vr).toBeCloseTo(1.2, 12);
  expect(q.vddl).toBeCloseTo(2.4, 12);
  expect(q.diff).toBeCloseTo(1.2, 12);
  const r = precision({ ...p, bgPrecCenter: 1.6 });
  expect(r.ok).toBe(true);
  expect(r.minus - q.minus).toBeCloseTo(0.4, 12);
  expect(r.plus - q.plus).toBeCloseTo(0.4, 12);
  expect(precision({ ...p, bgStart: 0 }).ok).toBe(false);
  expect(precision({ ...p, bgPrecCenter: 2 }).ok).toBe(false);
});
