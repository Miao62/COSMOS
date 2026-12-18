import { describe, expect, it } from "vitest";
import { dramLesson } from "../src/components/DigitalMemory/Dram";
import { sramLesson } from "../src/components/DigitalMemory/Sram";
import { senseLesson } from "../src/components/DigitalMemory/Sense";
import { oneBit } from "../src/components/DigitalMemory/OneBit";
import { sram, sramDefaults } from "../src/digital/memory/sram";
import {
  adjust,
  createSession,
  importSession,
  travelSession,
} from "../src/studio/state";
import type { Lesson, Model, Params } from "../src/studio/types";

const source = (edit: Params) =>
  dramLesson.solve(
    adjust(dramLesson, dramLesson.initial, { tech: 1, ...edit }),
  );
const link = (m: Model, l: Lesson) =>
  m.links!.find((a) => a.send?.target === l.id)!;
const metric = (m: Model, name: string) =>
  m.metrics.find(([key]) => key === name)![1];

// Use the same adjust, range checks and session snapshots as a confirmed Studio transfer.
function receive(m: Model, target: Lesson, previous: Params = target.initial) {
  const a = link(m, target);
  expect(a.disabled).not.toBe(true);
  const values = a.send!.values;
  expect(Object.values(values).every(Number.isFinite)).toBe(true);
  const state = { ...createSession(target), p: previous };
  const p = adjust(target, state.p, values);
  const dest = target.solve(p);
  for (const c of dest.controls) {
    const v = p[c.key];
    if (c.min !== undefined)
      expect(v, c.key).toBeGreaterThanOrEqual(c.min - 1e-10 * Math.abs(c.min));
    if (c.max !== undefined)
      expect(v, c.key).toBeLessThanOrEqual(c.max + 1e-10 * Math.abs(c.max));
    if (c.choices) expect(c.choices[v], c.key).toBeDefined();
  }
  const imported = importSession(state, p, a.label, "来源实验");
  expect(travelSession(imported).p).toEqual(previous);
  return { p, dest };
}

describe("单元读写 → 6T 读写裕度", () => {
  it.each([8e-9, 25e-9, 32e-9])(
    "可接收 %s s 字线脉宽并重现实测波形",
    (read) => {
      const m = source({ read, threshold: 0.085 });
      const { p, dest } = receive(m, sramLesson);
      expect(p).toMatchObject({
        bit: 1,
        valid: 1,
        prior: 1,
        mode: 0,
        pulse: read,
        threshold: 0.085,
      });
      expect(m.plots[1].markers?.find((x) => x.key === "threshold")?.y).toBe(
        p.threshold,
      );
      expect(metric(dest, "关断前 ΔBL")).toBe(metric(m, "关断前 ΔBL"));
      expect(dest.plots[0].lines).toEqual(m.plots[0].lines);
    },
  );

  it.each([0, 1])("写 %i 失败后按实际锁存值和释放电压读取", (bit) => {
    const m = source({ bit, write: 10e-12, read: 3e-9 });
    expect(metric(m, "写后锁存")).toBe(String(1 - bit));
    const old = {
      ...sramLesson.initial,
      power: 0,
      valid: 0,
      bit: -1,
      mode: 1,
      vdd: 1.6,
      bn: 400e-6,
      cq: 8e-15,
      lambda: 0.3,
      sweep: 1,
    };
    const { p, dest } = receive(m, sramLesson, old);
    expect(p).toMatchObject({
      bit: 1 - bit,
      valid: 1,
      power: 1,
      prior: 1,
      sweep: 0,
    });
    const write = sram({
      ...sramDefaults,
      mode: 1,
      bit: 1 - bit,
      target: bit,
      pulse: 10e-12,
    });
    expect([p.seedQ, p.seedB]).toEqual(write.state.slice(0, 2));
    expect(metric(dest, "关断前 ΔBL")).toBe(metric(m, "关断前 ΔBL"));
    expect(dest.plots[0].lines).toEqual(m.plots[0].lines);
    expect(adjust(sramLesson, p, { bit }).prior).toBe(0);
    expect(adjust(sramLesson, p, { vdd: 1.5 }).prior).toBe(0);
    expect(adjust(sramLesson, p, { power: 0 })).toMatchObject({
      bit: -1,
      valid: 0,
      prior: 0,
    });
  });

  it("锁存边界未决时禁止把目标值当成写后数据", () => {
    // Approach the divider between successful and failed writes without
    // depending on a particular integration step or a hard-coded pulse.
    let lo = 10e-12,
      hi = 1e-9,
      pulse = 0;
    for (let i = 0; i < 50; i++) {
      pulse = (lo + hi) / 2;
      const w = sram({ ...sramDefaults, mode: 1, target: 1, pulse });
      if (w.bit === null) break;
      if (w.bit === 1) hi = pulse;
      else lo = pulse;
    }
    const m = source({ write: pulse });
    expect(metric(m, "写后锁存")).toBe("X");
    expect(link(m, sramLesson)).toMatchObject({
      disabled: true,
      send: { values: { valid: 0, bit: -1 } },
    });
  });

  it("写入和保持图分别采用写脉宽和无 WL 的保持阶段", () => {
    const write = source({ phase: 0, write: 10e-12, read: 8e-9 }).plots[0];
    expect(write.cursor!).toBeLessThan(write.events![1]);
    const hold = source({ phase: 1 }).plots[0];
    expect(hold.bands).toEqual([]);
    expect(hold.markers?.some((v) => v.label.includes("WL"))).toBe(false);
  });

  it("只传读取阶段的实际位线小信号，不传写源、保持或越界差分", () => {
    const read = sramLesson.solve(sramLesson.initial);
    const { p } = receive(read, senseLesson);
    expect(p.vdiff).toBe(metric(read, "关断前 ΔBL"));
    expect(p.cl).toBe(sramLesson.initial.cbl);
    const blockedModes: Params[] = [{ mode: 1 }, { mode: 2 }, { pulse: 8e-9 }];
    for (const edits of blockedModes) {
      const m = sramLesson.solve(adjust(sramLesson, sramLesson.initial, edits));
      const blocked = link(m, senseLesson);
      expect(blocked.disabled).toBe(true);
      expect(blocked.title).toContain("位线判读");
    }
  });
});

describe("同一个比特 → 单元与读出", () => {
  const cases: Params[] = [
    {},
    { hold: 25e-3, cl: 100e-15, cbl: 500e-15 },
    { restore: 0, vos: -0.012 },
  ];
  it.each(cases)("传递实际电容、漏电、时序和失调 %o", (edit) => {
    const q: Params = { ...oneBit.initial, ...edit };
    const m = oneBit.solve(q);
    const d = receive(m, dramLesson, {
      ...dramLesson.initial,
      tech: 1,
      three: 1,
      phase: 0,
      real: 1,
      noise: 0.05,
      common: 0.02,
      vos: -0.01,
      refresh: 1,
    });
    expect(d.p).toMatchObject({
      phase: 2,
      tech: 0,
      three: 0,
      refresh: 0,
      real: 0,
      hold: q.hold,
      cl: q.cl,
      cbl: q.cbl,
      leak: q.leak,
      vos: q.vos,
      write: 20e-9,
    });
    expect(metric(d.dest, "首读 ΔBL")).toBe(metric(m, "首读 ΔBL"));
    expect(metric(d.dest, "二读 ΔBL")).toBe(metric(m, "二读 ΔBL"));
    const s = receive(m, sramLesson, {
      ...sramLesson.initial,
      mode: 1,
      ax: 400e-6,
      prior: 1,
      seedQ: 0,
      seedB: 1.2,
      sweep: 1,
    });
    expect(s.p).toMatchObject({ mode: 0, prior: 0, cq: q.cl, pulse: 3e-9 });
    expect(metric(s.dest, "关断前 ΔBL")).toBe(metric(m, "SRAM 读差分"));
    const sa = receive(m, senseLesson, {
      ...senseLesson.initial,
      gm: 1e-6,
      go: 2e-6,
    });
    expect(metric(sa.dest, "初始有效差模")).toBe(metric(m, "DRAM 再生种子"));
    expect(sa.p.gm).toBe(d.p.gm);
    expect(sa.p.go).toBe(d.p.go);
  });

  it("掉电后只恢复供电仍不可传出，重新写入再恢复 6T 读取", () => {
    const off = adjust(oneBit, oneBit.initial, { power: 0 });
    const on = adjust(oneBit, off, { power: 1 });
    for (const q of [off, on]) {
      const m = oneBit.solve(q);
      expect(link(m, sramLesson)).toMatchObject({
        disabled: true,
        send: { values: { valid: 0, bit: -1 } },
      });
      expect(link(m, dramLesson).disabled).not.toBe(true);
    }
    const m = oneBit.solve(adjust(oneBit, on, { stage: 0 }));
    expect(receive(m, sramLesson).p).toMatchObject({
      power: 1,
      valid: 1,
      bit: 1,
    });
  });
});
