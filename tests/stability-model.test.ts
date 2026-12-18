import { describe, it, expect } from "vitest";
import type { Params, Model } from "../src/studio/types";
import { stabilityChapter } from "../src/components/AnalogStability";
import { otaDefaults } from "../src/analog/design";
import { analyzeDesign } from "../src/analog/stability/analysis";
import { stepResult } from "../src/analog/stability/step";

const lesson = (id: string) =>
  stabilityChapter.lessons.find((l) => l.id === id)!;
function modelCheck(m: Model) {
  expect(m.formula.length).toBeGreaterThan(4);
  expect(m.controls.length).toBeGreaterThan(0);
  expect(new Set(m.controls.map((t) => t.key)).size).toBe(m.controls.length);
  expect(new Set(m.plots.map((t) => t.title)).size).toBe(m.plots.length);
  for (const p of m.plots) {
    expect(p.x.length).toBeGreaterThan(0);
    expect(
      p.x.every((x, i) => Number.isFinite(x) && (!i || x > p.x[i - 1])),
    ).toBe(true);
    for (const l of p.lines) expect(l.y.length).toBe((l.x ?? p.x).length);
  }
  expect(JSON.stringify([m.metrics, m.steps, m.formula])).not.toMatch(
    /NaN|undefined|Infinity/,
  );
}
describe("模拟 10 · 工作台模型与参数复用", () => {
  it("全部实验可独立进入，只有独立极零点脱离共用 OTA", () => {
    expect(stabilityChapter.lessons).toHaveLength(7);
    for (const l of stabilityChapter.lessons) {
      expect(l.share).toBe(l.id === "st-factors" ? undefined : "ota");
      modelCheck(l.solve({ ...l.initial }));
      if (l.share) modelCheck(l.solve({ ...otaDefaults }));
    }
  });
  it.each(stabilityChapter.lessons.map((l) => l.id))(
    "%s 的控制上下限、切换与快捷操作均可求解",
    (id) => {
      const l = lesson(id),
        p = l.initial,
        m = l.solve(p);
      const edited = (q: Params) => l.adjust?.(p, q) ?? { ...p, ...q };
      for (const c of m.controls) {
        const values = c.choices
          ? c.choices.map((_, i) => i)
          : c.toggle
            ? [0, 1]
            : [c.min!, c.max!];
        for (const v of values) modelCheck(l.solve(edited({ [c.key]: v })));
      }
      for (const action of m.actions ?? []) {
        if (action.disabled || !action.set) continue;
        modelCheck(
          l.solve(
            edited(
              typeof action.set === "function" ? action.set(p) : action.set,
            ),
          ),
        );
      }
    },
    10000,
  );
  it("从任一拓扑进入后保持设计，直到主动切到两级", () => {
    for (const topo of [0, 1, 2, 3]) {
      const values = {
        ...otaDefaults,
        topo,
        mode: 0,
        bias: 2,
        cc: 1.6e-12,
        rz: 2222,
      };
      const m = lesson("st-miller").solve(values);
      expect(m.warning).toContain("切到两级");
      expect(m.actions?.find((v) => v.label === "切到两级")?.set).toEqual({
        topo: 4,
      });
      const b = lesson("st-miller").solve({ ...values, topo: 4 });
      expect(b.views).toContain("补偿支路");
      expect(b.controls.some((c) => c.key === "i2")).toBe(true);
      expect(b.controls.some((c) => c.key === "gm2")).toBe(false);
    }
  });
  it("无解、直接通路奇异与窄频域不生成虚假指标", () => {
    const invalid = lesson("st-loop").solve({
      ...otaDefaults,
      vdd: 0.6,
      mode: 0,
    });
    expect(invalid.plots.length).toBe(0);
    expect(invalid.warning).toBeTruthy();
    const factors = lesson("st-factors");
    expect(
      factors.solve({
        ...factors.initial,
        stZero: 2,
        stOrder: 0,
        stZeroHz: 4e6,
      }).plots,
    ).toEqual([]);
    const narrow = factors.solve({
      ...factors.initial,
      stManual: 1,
      stLo: 1e2,
      stHi: 1e4,
    });
    expect(narrow.metrics[0][1]).toBe("范围内未找到");
    expect(narrow.metrics[2][1]).toBe("稳定");
  });
  it("限流轨迹和小信号模型在小阶跃下一致，超过摆幅时不报告建立时间", () => {
    const small = analyzeDesign({ ...otaDefaults, stepV: 1e-3, stLimit: 1 });
    const step = stepResult(small);
    expect(step.limited?.anyClip).toBe(false);
    expect(step.limited?.anyLimit).toBe(false);
    expect(Math.abs(step.settling / small.step.settling - 1)).toBeLessThan(
      0.01,
    );
    const big = stepResult(
      analyzeDesign({ ...otaDefaults, stepV: 2, stLimit: 1 }),
    );
    expect(big.limited?.anyLimit).toBe(true);
    expect(big.limited?.anyClip).toBe(true);
    expect(big.settling).toBeNaN();
    expect(big.error).toContain("摆幅");
  });
  it.each([7.9, 7.95])(
    "K = %s 的轻阻尼波形按时间预览，避免慢拍混叠",
    (stGain) => {
      const a = analyzeDesign({ stGain }, true);
      expect(a.q.stable).toBe(true);
      expect(a.preview).toBe(true);
      const w = Math.max(...a.q.poles.map((z) => Math.abs(z.im)));
      expect((a.step.t.at(-1)! * w) / (2 * Math.PI)).toBeCloseTo(24, 6);
      expect(a.step.settling).toBeGreaterThan(a.step.t.at(-1)!);
      const m = lesson("st-factors").solve({ ...a.p });
      expect(m.plots.find((v) => v.title === "阶跃")?.caption).toContain(
        "前 24 周",
      );
    },
  );
});
