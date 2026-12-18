import { describe, it, expect } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import type { Ctx, Lesson, Params } from "../src/studio/types";
import { adjust } from "../src/studio/state";
import { createSession, importSession } from "../src/studio/state";
import {
  sequentialChapter,
  dynamicChapter,
} from "../src/components/DigitalSequential";
import { ffGuide, dynamicGuide } from "../src/digital/sequential/principles";
import { ps, ns } from "../src/digital/sequential/time";

const all = [...sequentialChapter.lessons, ...dynamicChapter.lessons];
const noop = () => {};
function exercise(l: Lesson, p: Params, allSamples = true) {
  const m = l.solve(p);
  for (const g of m.plots) {
    const prefix = l.id + "/" + g.title;
    expect(g.x.length, prefix).toBeGreaterThan(1);
    expect(
      g.x.every((q, i) => Number.isFinite(q) && (i === 0 || q > g.x[i - 1])),
      prefix + " x axis",
    ).toBe(true);
    for (const q of g.lines)
      expect(q.y.length, prefix + " " + q.label).toBe(
        q.x?.length ?? g.x.length,
      );
    for (const view of m.views ?? ["原理图"]) {
      for (const i of allSamples
        ? [0, Math.floor(g.x.length / 2), g.x.length - 1]
        : [Math.floor(g.x.length / 2)]) {
        const ctx: Ctx = {
          p,
          view,
          set: noop,
          send: noop,
          select: noop,
          seek: noop,
          plot: g.title,
          x: g.x[i],
          index: i,
          at: (key) => g.lines.find((a) => a.label === key)?.y[i] ?? NaN,
          focus: "",
        };
        const svg = renderToStaticMarkup(
          createElement("svg", null, m.diagram(ctx)),
        );
        expect(svg, prefix + " " + view).not.toMatch(
          /NaN|undefined|Infinity|\[object Object\]/,
        );
        const probe = m.probe?.(ctx);
        expect(
          probe?.every((a) => a[1] !== undefined && !Number.isNaN(a[1])) ??
            true,
          prefix + " probe",
        ).toBe(true);
        if ((i === 0 && view === m.views?.[0]) || (!i && !m.views)) {
          const html = renderToStaticMarkup(
            createElement("div", null, m.details?.(ctx), m.extras?.(ctx)),
          );
          expect(html, prefix + " details").not.toMatch(
            /NaN|undefined|Infinity/,
          );
        }
      }
    }
  }
}
describe("08/09 · 计算与可视化接口", () => {
  it("入口覆盖 22 个可独立运行的实验", () => {
    expect(all.length).toBe(22);
    expect(new Set(all.map((q) => q.id)).size).toBe(all.length);
  });
  for (const l of all) {
    it(l.id + " 的图、首尾工作点、切换与全部快捷操作", () => {
      exercise(l, l.initial);
      const m = l.solve(l.initial);
      for (const a of m.actions ?? []) {
        if (!a.set || a.disabled) continue;
        const p = adjust(
          l,
          l.initial,
          typeof a.set === "function" ? a.set(l.initial) : a.set,
        );
        exercise(l, p, false);
      }
    });
  }
  it("单独拖动初始状态下的任意可用控件到两端", () => {
    const failures: string[] = [];
    for (const l of all) {
      for (const c of l.solve(l.initial).controls) {
        if (c.disabled) continue;
        for (const v of c.choices
          ? c.choices.map((_, i) => i)
          : c.toggle
            ? [0, 1]
            : [c.min!, c.max!]) {
          if (v === l.initial[c.key]) continue;
          try {
            const p = adjust(l, l.initial, { [c.key]: v }),
              m = l.solve(p);
            if (m.metrics.some(([, n]) => n === undefined || Number.isNaN(n)))
              throw Error("未定义的指标");
          } catch (e) {
            failures.push(l.id + " " + c.key + "=" + v + " " + String(e));
          }
        }
      }
    }
    expect(failures).toEqual([]);
  }, 15000);
  it("锁定来自组合路径的独立最大值，仍可调整最小角", () => {
    const l = all.find((l) => l.id === "timing")!,
      p = adjust(l, l.initial, { tpd: 123 * ps, locked: 1 });
    const m = l.solve(p);
    expect(m.controls.find((c) => c.key === "tpd")?.disabled).toBe(true);
    expect(m.controls.find((c) => c.key === "tcd")?.disabled).not.toBe(true);
    expect(p.tcd).toBe(l.initial.tcd);
    expect(adjust(l, p, { skew: 8e-9 }).skew).toBe(8e-9);
  });
  it("逐一演算跨章快照，不改动来源设计，并保留原先状态与 A/B", async () => {
    const { byLesson } = await import("../src/studio/registry");
    const failures: string[] = [];
    for (const l of all) {
      const from = JSON.stringify(l.initial);
      const source = createSession(l);
      expect(source.a).toBeTruthy();
      expect(source.b).toBeTruthy();
      exercise(l, source.b!.p, false);
      for (const action of l.solve(l.initial).links ?? []) {
        if (!action.send) continue;
        const { target, values } = action.send,
          dest = byLesson(target)?.lesson;
        const id = l.id + " → " + target;
        if (!dest) {
          failures.push(id + " missing");
          continue;
        }
        try {
          const prior = createSession(dest),
            p = adjust(dest, prior.p, values);
          const incoming = importSession(prior, p, "来自 " + l.title, l.title);
          expect(
            incoming.copies.some(
              (c) => JSON.stringify(c.p) === JSON.stringify(prior.p),
            ),
            id,
          ).toBe(true);
          const m = dest.solve(p);
          for (const c of m.controls) {
            if (!(c.key in values)) continue;
            if (
              (c.min !== undefined &&
                p[c.key] < c.min - Math.abs(c.min) * 1e-10) ||
              (c.max !== undefined &&
                p[c.key] > c.max + Math.abs(c.max) * 1e-10)
            )
              failures.push(
                id + " " + c.key + "=" + p[c.key] + " out of range",
              );
          }
        } catch (err) {
          failures.push(id + " " + String(err));
        }
      }
      expect(JSON.stringify(l.initial)).toBe(from);
    }
    expect(failures).toEqual([]);
  }, 15000);
  it("进阶功能模型保留采样与相位的区别", () => {
    expect(ffGuide().race).toBe(true);
    expect(ffGuide({ width: 30 * ps }).race).toBe(false);
    expect(ffGuide({ kind: 1 }).at(80 * ps).out).toBe(1);
    expect(ffGuide({ kind: 2, b: 0 }).at(80 * ps).out).toBe(0);
    expect(dynamicGuide({ dead: -50 * ps }).at(1.02 * ns).conflict).toBe(true);
    expect(dynamicGuide({ kind: 2, dead: -50 * ps }).conflict).toBe(false);
  });
});
