import { describe, it, expect } from "vitest";
import {
  TAU,
  abs,
  at,
  c,
  sub,
  phase,
  mul,
  add,
  scale,
  jw,
  dc,
  tf,
} from "../src/spectral/math";
import { otaDefaults } from "../src/analog/design";
import { operating } from "../src/analog/operating";
import { twoStage, forward, finiteZero } from "../src/analog/network";
import { assessLoop } from "../src/analog/loop";
import {
  analyzeDesign,
  complete,
  nearest,
  classifyReturn,
} from "../src/analog/stability/analysis";
import {
  equalPoles,
  factors,
  singularFeedback,
} from "../src/analog/stability/factors";
import { rootLocus, matchRoots } from "../src/analog/stability/locus";
import {
  millerCurrents,
  millerEstimates,
  cancelResistance,
  snapAdjustment,
  loadSweep,
} from "../src/analog/stability/physics";
import {
  screenCompensation,
  scanCompensation,
} from "../src/analog/stability/search";
import type { Params } from "../src/studio/types";

const close = (x: number, y: number, tol = 0.01) =>
  expect(Math.abs(x / y - 1)).toBeLessThan(tol);
describe("第 10 章 · 极零点实验", () => {
  it.each([
    [4, 27.14, 6.02, "stable"],
    [8, 0, 0, "marginal"],
    [16, -19.86, -6.02, "unstable"],
  ] as const)("三重极点 K=%s", (k, pm, gm, state) => {
    const { q, step } = analyzeDesign(equalPoles(k), true);
    expect(q.state).toBe(state);
    expect(q.pm).toBeCloseTo(pm, 2);
    expect(q.gm).toBeCloseTo(gm, 2);
    close(q.px, Math.sqrt(3) * 1e6, 1e-9);
    const normalized = q.poles.map((p) => scale(p, 1 / (TAU * 1e6)));
    expect(normalized).toHaveLength(3);
    const [real, ...pair] = normalized.sort((a, b) => a.re - b.re);
    expect(real.re).toBeCloseTo(-1 - Math.cbrt(k), 8);
    pair.forEach((z) => {
      expect(z.re).toBeCloseTo(-1 + 0.5 * Math.cbrt(k), 8);
      expect(Math.abs(z.im)).toBeCloseTo(Math.sqrt(3) * 0.5 * Math.cbrt(k), 8);
    });
    if (k === 4) {
      expect(step.overshoot).toBeGreaterThan(20);
      expect(step.settling).toBeGreaterThan(step.rise);
    } else {
      if (k === 8) {
        const i = nearest(q.f, q.gx);
        expect(q.cl.mag[i]).toBeNaN();
        expect(q.loop.mag[i]).toBeCloseTo(0, 8);
      }
      expect(step.settling).toBeNaN();
      expect(step.overshoot).toBeNaN();
      expect(step.final).toBeNaN();
    }
  });
  it("左右半平面零点有相同幅度，加在基线相位上的增量正负相反", () => {
    const p = equalPoles(4);
    const h = factors(p),
      left = factors({ ...p, stZero: 1 }),
      right = factors({ ...p, stZero: 2 });
    for (const f of [10, 1e5, 2e6, 4e6, 15e6, 1e10]) {
      close(abs(at(left, f)), abs(at(right, f)), 1e-12);
      const angle = (a: number) => ((a - phase(at(h, f)) + 540) % 360) - 180;
      expect(angle(phase(at(left, f)))).toBeGreaterThan(0);
      expect(angle(phase(at(left, f)))).toBeCloseTo(
        -angle(phase(at(right, f))),
        9,
      );
    }
  });
  it("一、二、三极点按独立频率重建，K 跟随 β", () => {
    for (const order of [0, 1, 2]) {
      const a = analyzeDesign(
        {
          ...equalPoles(4),
          stTogether: 0,
          stPole2: 2e6,
          stPole3: 6e6,
          stOrder: order,
          beta: 0.25,
        },
        true,
      );
      expect(a.k).toBe(1);
      expect(a.q.openPoles).toHaveLength(order + 1);
      const poles = a.q.openPoles
        .map((z) => abs(z) / TAU)
        .sort((l, r) => l - r);
      poles.forEach((f, i) => close(f, [1e6, 2e6, 6e6][i], 1e-8));
    }
  });
  it("扫频边界只影响带宽与裕度查找，无法替代闭环判稳", () => {
    const a = analyzeDesign(
      { ...equalPoles(16), stManual: 1, stLo: 1, stHi: 1e4 },
      true,
    );
    expect(a.q.pm).toBeNaN();
    expect(a.q.gm).toBeNaN();
    expect(a.q.state).toBe("unstable");
    expect(a.q.f[0]).toBe(1);
    expect(a.q.f.at(-1)).toBe(1e4);
    expect(analyzeDesign({ ...a.p, stLo: 1e6 }, true).reason).toContain("上限");
  });
  it("反馈断开、直通奇异与微量偏置分开处理", () => {
    const a = analyzeDesign({ ...equalPoles(4), beta: 0 }, true);
    expect(a.q.stable).toBe(true);
    expect(a.q.gainCrossovers).toEqual([]);
    expect(classifyReturn(-Infinity, NaN)).toContain("断开");
    expect(classifyReturn(0, -180)).toContain("等幅");
    const p = { ...equalPoles(4), stOrder: 0, stZero: 2, stZeroHz: 4e6 };
    expect(singularFeedback(factors(p), 1)).toBe(true);
    expect(singularFeedback(factors(p), 0.999)).toBe(false);
    expect(analyzeDesign(p, true).reason).toContain("奇异");
  });
  it("多交越逐一保留，不以首个 PM 代替判稳", () => {
    // Bandpass with two |T|=1 crossings.
    const q = assessLoop(tf([0.2, 8e-6], [1, 2e-6, 1e-12]), 1);
    expect(q.gainCrossovers).toHaveLength(2);
    for (const f of q.gainCrossovers) expect(abs(at(q.T, f))).toBeCloseTo(1, 9);
    expect(q.phaseMargins).toHaveLength(2);
  });
  it("独立根轨迹贯穿临界点，两级同一扫描保持实际 β 所对应的根", () => {
    const a = analyzeDesign(equalPoles(16), true);
    const trace = rootLocus(a.a, true, a.k);
    const critical = trace.find((v) => v.x === 8)!;
    expect(critical.roots.filter((z) => Math.abs(z.re) < 1e-5)).toHaveLength(2);
    const b = analyzeDesign({ ...otaDefaults, beta: 0.278 });
    const closed = rootLocus(b.a, false, b.p.beta).find((q) => q.x === 0.278)!;
    const actual = matchRoots(b.q.poles, closed.roots);
    actual.forEach((z, i) =>
      expect(abs(sub(z, b.q.poles[i]))).toBeLessThan(1e-9 * abs(z)),
    );
    expect(nearest([2, 3, 7, 10], 6)).toBe(2);
    expect(nearest([2, 3, 7, 10], 1)).toBe(0);
    expect(nearest([2, 3, 7, 10], 12)).toBe(3);
  });
});

describe("第 10 章 · 两级 OTA 与补偿", () => {
  it.each([
    [0, 1e9, 13.864, 57.08],
    [1000, Infinity, 13.884, 61.82],
    [2000, -1e9, 13.994, 66.44],
  ])("Rz=%sΩ 零点和相位裕度", (rz, zero, mhz, pm) => {
    const a = analyzeDesign({ ...otaDefaults, rz });
    expect(dc(a.a)).toBeCloseTo(1e4, 8);
    const z = finiteZero(a.o.gm2, a.p.cc, rz);
    if (zero === Infinity) {
      expect(a.q.zeros).toHaveLength(0);
      expect(z).toBe(Infinity);
      expect(a.a.n).toHaveLength(1);
    } else {
      expect(a.q.zeros).toHaveLength(1);
      close(z, zero, 1e-10);
      close(a.q.zeros[0].re, zero, 1e-10);
    }
    close(a.q.gx, mhz * 1e6, 0.0001);
    expect(Math.abs(a.q.pm - pm)).toBeLessThan(0.02);
    expect(a.q.openPoles).toHaveLength(rz === 0 ? 2 : 3);
    expect(a.step.settling).toBeGreaterThan(0);
  });
  it("去除 Cc 后无补偿零点，改变 Rz 不再影响网络", () => {
    const a = analyzeDesign({ ...otaDefaults, cc: 0 });
    expect(a.a).toEqual(
      twoStage(100e-6, 1e-3, 1e6, 1e5, 0.2e-12, 5e-12, 0, 50e3),
    );
    expect(a.q.openPoles).toHaveLength(2);
    expect(a.q.zeros).toHaveLength(0);
    expect(a.q.pm).toBeLessThan(5);
    const estimate = millerEstimates(a.p, a.o, a.q.unity);
    expect(estimate.fu).toBeNaN();
  });
  it.each([0, 1])(
    "直接求解 E、A 的相量满足两条 KCL，镜像极点 %s",
    (mirrorPole) => {
      for (const cc of [0, 0.4e-12, 5e-12])
        for (const rz of [0, 1000, 2700]) {
          const p = { ...otaDefaults, cc, rz, mirrorPole },
            o = operating(p);
          for (const f of [1, 1e4, 3e7, 4e9]) {
            const { ve, vo, iBranch, drive } = millerCurrents(p, o, f);
            const X = add(c(1 / o.r1), scale(jw(f), o.c1)),
              Y = add(c(1 / o.r2), scale(jw(f), o.cout));
            expect(abs(add(add(mul(X, ve), iBranch), drive))).toBeLessThan(
              1e-16,
            );
            expect(
              abs(sub(add(scale(ve, o.gm2), mul(Y, vo)), iBranch)),
            ).toBeLessThan(1e-16);
            const predicted = scale(at(forward(p, o), f), 1e-3);
            expect(abs(sub(vo, predicted))).toBeLessThan(
              Math.max(1e-20, 1e-9 * abs(predicted)),
            );
          }
        }
    },
  );
  it("滑块卡位精确消去一次项。改变 gm₂ 或 CL 不自动重调电阻", () => {
    const p: Params = { ...complete({}), rz: 410 };
    expect(snapAdjustment(p, { rz: 17 }).rz).toBe(0);
    expect(snapAdjustment(p, { rz: 1005 }).rz).toBe(1000);
    expect(snapAdjustment(p, { rz: 1997 }).rz).toBe(2000);
    expect(snapAdjustment({ ...p, stSnap: 0 }, { rz: 1997 }).rz).toBe(1997);
    const rz = cancelResistance(operating(p), p.cc);
    close(rz, 6000, 1e-10);
    const updated = snapAdjustment({ ...p, rz }, { cl: 18e-12, gm2: 1.4e-3 });
    expect(updated.rz).toBe(rz);
    const m = (params: Params) => {
      const a = analyzeDesign(params);
      return millerEstimates(a.p, a.o, a.q.unity);
    };
    expect(
      Math.abs(m(updated).zeroVsPole - m({ ...p, rz }).zeroVsPole),
    ).toBeGreaterThan(0.5);
  });
  it("比较负载时五管与 Miller 使用同一 CL，输出极点下移对 PM 影响相反", () => {
    const r = loadSweep({ ...otaDefaults, cl: 5e-12 });
    expect(r.xs[r.k]).toBe(5e-12);
    const left = nearest(r.xs, 1e-12),
      right = nearest(r.xs, 10e-12);
    expect(r.single[left].pm).toBeLessThan(r.single[right].pm);
    expect(r.single[left].gx).toBeGreaterThan(r.single[right].gx);
    expect(r.miller[left].pm).toBeGreaterThan(r.miller[right].pm);
    expect(r.miller[left].gx).toBeGreaterThan(r.miller[right].gx);
    close(r.miller[r.k].gx, 13.884e6);
    const cross = loadSweep({ ...otaDefaults, crossLoad: 1, stCompare: 1 });
    const leg = loadSweep({ ...otaDefaults, crossLoad: 0, stCompare: 1 });
    expect(cross.single[cross.k]).toEqual(leg.single[leg.k]);
  });
  it("跨章器件联动下不能由恒定 gm 推断恒定环路", () => {
    for (const [bias, mu, tail, gm, r1, gain, gx, pm] of [
      [0, 1, 20, 100, 1, 1e4, 13.884, 61.82],
      [0, 0.5, 20, 70.71, 1, 7071, 10.318, 68.36],
      [2, 0.5, 40, 100, 0.5, 5000, 13.83, 62.04],
    ]) {
      const a = analyzeDesign({ ...otaDefaults, mode: 0, bias, mu });
      expect(a.reason).toBe("");
      close(a.o.itail, tail * 1e-6);
      close(a.o.gm1, gm * 1e-6);
      close(a.o.r1, r1 * 1e6);
      close(a.o.a0, gain);
      close(a.q.gx, gx * 1e6);
      expect(Math.abs(a.q.pm - pm)).toBeLessThan(0.2);
    }
  });
  it("工作点失饱和时不发布裕度或最快解", () => {
    const p = { ...otaDefaults, mode: 0, vdd: 0.7 };
    const a = analyzeDesign(p);
    expect(a.o.valid).toBe(false);
    expect(a.reason.length).toBeGreaterThan(1);
    expect(a.q.pm).toBeNaN();
    expect(scanCompensation(p).counts.bias).toBe(1);
  });
});

describe("第 10 章 · 实际运行补偿搜索", () => {
  it("检查每项约束并复算最快方案的阶跃", () => {
    const results = scanCompensation(otaDefaults);
    expect(results.tested.length).toBeGreaterThan(180);
    expect(results.counts.margin).toBeGreaterThan(0);
    expect(results.feasible.length).toBeGreaterThan(0);
    expect(
      results.feasible.length +
        Object.values(results.counts).reduce((n, v) => n + v, 0),
    ).toBe(results.tested.length);
    const best = results.best!;
    const a = analyzeDesign({ ...otaDefaults, cc: best.cc, rz: best.rz });
    expect(a.q.stable).toBe(true);
    expect(Math.min(...a.q.phaseMargins)).toBeGreaterThanOrEqual(
      otaDefaults.targetPM - 1e-7,
    );
    close(a.step.settling, best.settling, 1e-7);
    expect(results.feasible.every((v) => v.settling >= best.settling)).toBe(
      true,
    );
    expect(best.settling).toBeLessThan(
      analyzeDesign({ ...otaDefaults, rz: 2000 }).step.settling,
    );
  });
  it("考察未找到 GX、PM 过高、闭环失稳与无法建立", () => {
    expect(scanCompensation({ ...otaDefaults, beta: 0 }).counts.crossing).toBe(
      1,
    );
    expect(
      scanCompensation({ ...otaDefaults, targetPM: 179 }).best,
    ).toBeUndefined();
    expect(
      screenCompensation(
        { ...otaDefaults, errDyn: 0, targetPM: 10 },
        1e-12,
        1000,
      ).reason,
    ).toBe("settling");
    expect(
      screenCompensation({ ...otaDefaults, mirrorPole: 1 }, 0, 0).reason,
    ).toBe("unstable");
    expect(screenCompensation(otaDefaults, 1e-12, 1000).reason).toBe("margin");
  });
});
