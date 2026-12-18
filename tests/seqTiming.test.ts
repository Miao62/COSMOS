import { describe, it, expect } from "vitest";
import { ps, ns, fF } from "../src/digital/sequential/time";
import {
  timing,
  timingDefaults,
  fixHold,
  gating,
  borrowing,
  sampleWindow,
} from "../src/digital/sequential/timing";
import { validateCircuit } from "../src/digital/mos";
import {
  pairCircuit,
  pairDefaults,
  pairOperating,
  regenerate,
} from "../src/digital/sequential/regeneration";
import {
  latchWave,
  latchDefaults,
  dffDefaults,
} from "../src/digital/sequential/latch";
import {
  schmitt,
  schmittDefaults,
  srWave,
  srCircuit,
  srDefaults,
  srLogic,
} from "../src/digital/sequential/logic";

describe("08 · 两个交叉耦合的反相器", () => {
  it("采用同一四端连接和双饱和反相器；不向理想平衡态加入噪声", () => {
    const c = pairCircuit(pairDefaults);
    expect(validateCircuit(c)).toEqual([]);
    expect(c.devices).toHaveLength(4);
    const r = pairOperating();
    expect(r.points).toHaveLength(3);
    const m = r.saddle!;
    expect(m.q).toBeCloseTo(0.6, 8);
    expect(m.qb).toBeCloseTo(0.6, 8);
    expect(m.gm * 1e6).toBeCloseTo(80, 7);
    expect(m.go).toBe(0);
    expect(r.tau! / ps).toBeCloseTo(125, 6);
    expect(r.decade! / ps).toBeCloseTo(287.823, 3);
    const b = regenerate({ q0: 0.6, qb0: 0.6 });
    expect(b.q.every((x, i) => x === b.qb[i] && x === 0.6)).toBe(true);
  });
  it.each([
    [0.61, 0.59, 1.2, 0],
    [0.59, 0.61, 0, 1.2],
  ])("再生 %f / %f V", (q0, qb0, q, qb) => {
    const a = regenerate({ q0, qb0 }),
      b = regenerate({ q0, qb0 }, 0.5);
    expect(a.stop).toBe("");
    expect(a.q.at(-1)).toBeCloseTo(q, 6);
    expect(a.qb.at(-1)).toBeCloseTo(qb, 6);
    expect(Math.max(...a.q.map((v, i) => Math.abs(v - b.q[i])))).toBeLessThan(
      5e-5,
    );
  });
  it("1 mV 与 10 mV 的积分再生至 0.1 V 差模目标", () => {
    const hit = (delta: number) => {
      const r = regenerate({ q0: 0.6 + delta / 2, qb0: 0.6 - delta / 2 });
      const i = r.x.findIndex((_, j) => r.q[j] - r.qb[j] >= 0.1);
      const d0 = r.q[i - 1] - r.qb[i - 1],
        d1 = r.q[i] - r.qb[i];
      return r.x[i - 1] + ((r.x[i] - r.x[i - 1]) * (0.1 - d0)) / (d1 - d0);
    };
    expect(Math.abs((hit(0.001) - hit(0.01)) / ps - 287.823)).toBeLessThan(0.2);
  });
  it("电流脉冲、失配、输出电导与两只电容独立", () => {
    expect(
      regenerate({ q0: 0.6, qb0: 0.6, pulseB: 1e-6 }).qb.at(-1),
    ).toBeGreaterThan(1);
    expect(
      regenerate({ q0: 0.6, qb0: 0.6, mismatch: 0.01 }).q.at(-1),
    ).toBeLessThan(0.02);
    expect(pairOperating({ lambda: 0.1 }).saddle!.go).toBeGreaterThan(0);
    expect(pairOperating({ ratio: 2 }).tau! / ps).toBeCloseTo(176.776695, 4);
    expect(regenerate({ q0: 1.2, qb0: 0, pulseQ: 200e-6 }).stop).toContain(
      "电源",
    );
  });
});
describe("08 · SR / JK / TG / Schmitt", () => {
  it("NOR、低有效 NAND 与同时解除禁态", () => {
    for (const kind of [0, 1]) {
      const c = srCircuit({ ...srDefaults, kind });
      expect(validateCircuit(c)).toEqual([]);
      expect(c.devices.length).toBe(8);
      const on = 1 - kind,
        off = kind;
      expect(srLogic(kind, off, off, 1).q).toBe(1);
      expect(srLogic(kind, on, off, 0).q).toBe(1);
      expect(srLogic(kind, off, on, 1).q).toBe(0);
      expect(srLogic(kind, on, on, 0)).toEqual({
        q: kind,
        qb: kind,
        forbidden: true,
      });
      expect(srWave({ kind, release: 1 }).q).toBe(2);
      expect(srWave({ kind, release: 1, skew: ps }).q).toBe(on);
    }
  });
  it("JK 反馈按有限往返延迟多次翻转", () => {
    const r = srWave({ kind: 2, s: 1, r: 1 });
    expect(r.race).toBe(true);
    expect(r.updates.map((s) => s.q)).toEqual([0, 1, 0, 1, 0, 1, 0]);
    expect(srWave({ kind: 2, s: 1, r: 1, window: 90 * ps }).race).toBe(false);
  });
  it("透明、断开、重新跟随，三态反馈取反", () => {
    for (const tri of [0, 1]) {
      const r = latchWave({ ...latchDefaults, tri });
      expect(validateCircuit(r.circuit)).toEqual([]);
      expect(r.circuit.devices).toHaveLength(tri ? 12 : 10);
      expect(r.changes.map((u) => Math.round(u.t / ps))).toEqual([
        300, 700, 2000,
      ]);
      expect(r.at(1.3 * ns).L.q).toBe(0);
      expect(r.at(0.4 * ns).L.x).toBe(1 - tri);
      expect(r.at(0.4 * ns).L.q).toBe(1);
    }
  });
  it("一条 D 同驱动 L、M、S，Q_S 仅在上升沿更新", () => {
    const r = latchWave(dffDefaults);
    expect(validateCircuit(r.circuit)).toEqual([]);
    expect(r.circuit.devices).toHaveLength(18);
    expect(r.at(1.2 * ns).M.input).toBe(true);
    expect(r.at(0.4 * ns).L.q).toBe(1);
    expect(r.at(0.4 * ns).M.q).toBe(0);
    expect(
      r.changes
        .filter((s) => s.stage === "S")
        .map((s) => [Math.round(s.t / ps), s.q]),
    ).toEqual([
      [2000, 1],
      [4000, 0],
    ]);
  });
  it("电阻、电容、门延迟、互补相缺口和同时事件", () => {
    const r = latchWave({ rc: 1, delay: 15 * ps });
    expect(r.changes[0].t / ps).toBeCloseTo(343.86294, 4);
    expect(latchWave({ slew: 40 * ps }).floating).toBe(true);
    expect(latchWave({ overlap: 60 * ps }).conflict).toBe(true);
    expect(latchWave({ t3: 1 * ns }).at(1.5 * ns).L.q).toBe(2);
    expect(latchWave({ ...dffDefaults, reset: 1 }).recovery).toBe(true);
  });
  it("输出追溯排队前的 D 边沿，后到达的数据不得改写来源", () => {
    for (const tri of [0, 1]) {
      const r = latchWave({ tri, delay: 100 * ps, t3: 850 * ps });
      const falling = r.changes.find((u) => Math.round(u.t / ps) === 900);
      expect(falling?.q).toBe(0);
      expect(falling?.d).toBe(0);
      expect(falling!.sample! / ps).toBeCloseTo(700, 8);
      expect(r.at(900 * ps).d).toBe(1);
    }
    const rc = latchWave({ delay: 100 * ps, t3: 850 * ps, rc: 1 });
    const fall = rc.changes.find((u) => u.q === 0)!;
    expect(fall.t / ps).toBeCloseTo(913.86294, 4);
    expect(fall.sample! / ps).toBeCloseTo(700, 8);
  });
  it("从级继承主级实际捕获的 D 边沿，闭合期间不取最新 D", () => {
    const r = latchWave({ ...dffDefaults, t4: 2100 * ps, delay: 100 * ps });
    const slave = r.changes.filter((u) => u.stage === "S");
    expect(
      slave.map((u) => [
        Math.round(u.t / ps),
        u.q,
        u.d,
        Math.round(u.sample! / ps),
      ]),
    ).toEqual([
      [2200, 1, 1, 1700],
      [4200, 0, 0, 2100],
    ]);
    expect(slave[0].reason).toBe("上升沿捕获");
  });
  it("冲突不伪造采样边沿，复位优先且只传播释放后的有效输入", () => {
    for (const r of [
      latchWave({ t3: 1 * ns }),
      latchWave({ overlap: 60 * ps }),
    ]) {
      const unresolved = r.changes.filter((u) => u.q === 2);
      expect(unresolved.length).toBeGreaterThan(0);
      expect(unresolved.every((u) => u.sample === null && u.d === null)).toBe(
        true,
      );
    }
    const r = latchWave({ reset: 1, release: 450 * ps, delay: 70 * ps });
    expect(r.changes[0].t / ps).toBeCloseTo(590, 8);
    expect(r.changes[0].sample! / ps).toBeCloseTo(300, 8);
    expect(r.changes[0].d).toBe(1);
  });
  it("迟滞区精确等于端点时保留状态", () => {
    expect(schmitt([0, 1, 0.6, 0.2])).toEqual([1, 0, 0, 1]);
    expect(schmitt([0.8, 0.81, 0.4, 0.39])).toEqual([1, 0, 0, 1]);
    expect(() => schmitt([0.1], { ...schmittDefaults, low: 0.9 })).toThrow();
  });
});
describe("08 · 时序闭合", () => {
  it.each([
    [1000, 0, 0, 20, -20],
    [1000, 20, 0, 40, -40],
    [1000, -20, 0, 0, 0],
    [2000, 0, 0, 1020, -20],
    [1000, 0, 1, -20, 10],
    [1020, 0, 1, 0, 10],
  ])("T=%d ps，s=%d ps，buffer=%d", (period, skew, buffer, s, h) => {
    const r = timing({ period: period * ps, skew: skew * ps, buffer });
    expect(r.setup / ps).toBeCloseTo(s, 7);
    expect(r.hold / ps).toBeCloseTo(h, 7);
  });
  it("1 s 周期也无法改变 hold，补丁区分分支与可用最大频率", () => {
    const r = timing();
    expect(r.aMax / ps).toBeCloseTo(930, 8);
    expect(r.rSetup / ps).toBeCloseTo(950, 8);
    expect(r.aMin / ps).toBeCloseTo(40, 8);
    expect(r.rHold / ps).toBeCloseTo(60, 8);
    expect(r.minPeriod / ps).toBeCloseTo(980, 8);
    expect(r.fmax).toBeNull();
    expect(timing({ period: 1 }).hold / ps).toBeCloseTo(-20, 7);
    expect(timing({ branch: 1, buffer: 1 }).setup / ps).toBeCloseTo(20, 7);
    expect(timing({ branch: 2, buffer: 1 }).hold / ps).toBeCloseTo(-20, 7);
    expect(timing(fixHold(timingDefaults)!).feasible).toBe(true);
  });
  it("11.1 锁定最大路径，插入延迟单元后不动频率", () => {
    const b = {
      ...timingDefaults,
      locked: 1,
      period: 320 * ps,
      pcq: 40 * ps,
      tcd: 30 * ps,
      ccq: 15 * ps,
      setup: 25 * ps,
      hold: 50 * ps,
      bufMin: 10 * ps,
      bufMax: 20 * ps,
      tpd: 228.74 * ps,
    };
    expect(timing({ ...b, tpd: 339.64 * ps }).setup / ps).toBeCloseTo(
      -84.64,
      5,
    );
    expect(timing(b).hold / ps).toBeCloseTo(-5, 5);
    const fixed = { ...b, ...fixHold(b)! };
    expect(timing(fixed).setup / ps).toBeCloseTo(6.26, 5);
    expect(timing(fixed).hold / ps).toBeCloseTo(5, 5);
    expect(timing({ ...fixed, skew: 10 * ps }).hold / ps).toBeCloseTo(-5, 5);
    const a = { ...b, tpd: 339.64 * ps },
      holdOnly = timing({ ...a, ...fixHold(a) });
    expect(holdOnly.hold).toBeGreaterThanOrEqual(0);
    expect(holdOnly.feasible).toBe(false);
    expect(holdOnly.setup).toBeLessThan(0);
  });
  it.each([
    [940, 1],
    [950, 1],
    [960, 0],
    [1000, 0],
    [1010, 0],
    [1020, 1],
    [1030, 1],
  ])("单沿 D=%d ps", (t, v) => {
    expect(sampleWindow({ data: t * ps }).valid).toBe(!!v);
  });
  it("借时、非重叠、提前到达与最短直通路径", () => {
    const r = borrowing();
    expect(r.borrow / ps).toBeCloseTo(120, 7);
    expect(r.budget! / ps).toBeCloseTo(860, 7);
    expect(borrowing({ arrival: 990 * ps }).budget).toBeNull();
    expect(
      borrowing({
        arrival: 400 * ps,
        close1: 450 * ps,
        open2: 550 * ps,
        latency: 25 * ps,
      }).budget! / ps,
    ).toBeCloseTo(855, 7);
    expect(borrowing({ open2: 450 * ps }).through).toBe(true);
    expect(borrowing({ open2: 450 * ps, shortest: 80 * ps }).through).toBe(
      false,
    );
  });
  it("ICG 高相锁定，直接 AND 出短脉冲，门控不能免费", () => {
    const r = gating();
    expect(r.direct[0].start / ps).toBeCloseTo(200, 7);
    expect(r.direct[0].end / ps).toBeCloseTo(500, 7);
    expect(r.safe[0].start / ps).toBeCloseTo(1000, 7);
    expect(r.countsDirect).toEqual([1, 1, 1]);
    expect(r.countsSafe).toEqual([0, 1, 1]);
    expect(r.overhead).toBeCloseTo((4 * fF * 1.44) / ns, 10);
    expect(gating({ en: 1 * ns }).edgeAtRise).toBe(true);
    expect(gating({ en: 500 * ps - ps / 50 }).short).toBe(true);
  });
});
