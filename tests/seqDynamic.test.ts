import { describe, it, expect } from "vitest";
import { ps, ns, fF, ms, pA } from "../src/digital/sequential/time";
import {
  passDefaults,
  passCircuit,
  passWave,
  retention,
  bootstrap,
} from "../src/digital/sequential/pass";
import { validateCircuit } from "../src/digital/mos";
import { dynamicRegister } from "../src/digital/sequential/register";
import { cascade, pe } from "../src/digital/sequential/pe";
import {
  keeper,
  sharing,
  sharingDefaults,
  prechargeWindow,
} from "../src/digital/sequential/sharing";
import { domino, npPair } from "../src/digital/sequential/domino";
import { compareGate } from "../src/digital/sequential/compare";

describe("09 · 通过管与电荷保持", () => {
  it("动态充电有有限斜率，NMOS 源漏随输入改变", () => {
    const r = passWave(),
      a = r.times.indexOf(375 * ps),
      b = r.times.indexOf(875 * ps);
    expect(r.x[a]).toBeCloseTo(0.6, 9);
    expect(r.x[b]).toBeCloseTo(0.7, 9);
    expect(r.read(a).n.vgs).toBeCloseTo(0.6, 9);
    expect(r.read(a).n.vds).toBeCloseTo(0.6, 9);
    expect(r.read(a).n.source).toBe(r.x[a]);
    expect(r.read(a).n.region).toBe("saturation");
    const d = passWave({ discharge: 1 });
    expect(d.slope * ns).toBeCloseTo(6.4, 8);
    expect(d.join / ps).toBeCloseTo(62.5, 8);
    expect(d.read(0).i * 1e6).toBeCloseTo(-64, 8);
    expect(d.x[d.times.indexOf(d.join)]).toBeCloseTo(0.8, 8);
    expect(d.read(0).n.source).toBe(0);
    expect(d.end.n.region).toBe("triode");
    expect(d.end.i).toBe(0);
  });
  it("串联节点同一栅压与分级栅压不同，体效应独立求解", () => {
    for (const topology of [0, 1, 2, 3, 4]) {
      const c = passCircuit({ ...passDefaults, topology });
      expect(validateCircuit(c)).toEqual([]);
    }
    expect(passWave({ topology: 3 }).target).toBeCloseTo(0.8, 9);
    expect(passWave({ topology: 4 }).target).toBeCloseTo(0.4, 9);
    expect(passWave({ topology: 1, discharge: 1 }).target).toBeCloseTo(0.4, 9);
    expect(passWave({ topology: 2 }).target).toBe(1.2);
    const r = passWave({ body: 1 }),
      v = r.target;
    expect(v).toBeLessThan(0.8);
    expect(v + 0.4 + 0.4 * (Math.sqrt(0.6 + v) - Math.sqrt(0.6))).toBeCloseTo(
      1.2,
      9,
    );
    const h = passWave({ body: 1 }, 0.5);
    expect(Math.max(...h.x.map((x, j) => Math.abs(x - r.x[j])))).toBeLessThan(
      1e-5,
    );
  });
  it("恒流保持、反向漏电、零漏电、阈值不等于逻辑低", () => {
    const r = retention();
    expect(r.hold / ms).toBeCloseTo(1.4, 7);
    expect(r.at(1.4 * ms).state).toBe("X");
    expect(retention({ x0: 0.72 }).hold / ms).toBeCloseTo(0.6, 8);
    expect(retention({ leak: -pA }).hold).toBe(Infinity);
    expect(retention({ leak: 0 }).hold).toBe(Infinity);
    expect(retention({ leak: 0, x0: 0.5 }).hold).toBe(0);
    expect(retention({ nonlinear: 1 }).at(ms).v).toBeGreaterThan(r.at(ms).v);
    expect(retention({ goal: r.hold }).cap / fF).toBeCloseTo(10, 8);
    expect(retention({ goal: r.hold }).imax / pA).toBeCloseTo(1, 8);
    const b = retention({ x0: 1.2, cl: 20 * fF, vih: 0.8 });
    expect(b.hold / ms).toBeCloseTo(8, 7);
    expect(b.at(2 * ms).v).toBeCloseTo(1.1, 8);
    expect(b.at(10 * ms).v).toBeCloseTo(0.7, 8);
  });
  it("Cboot 双端计电荷，不能把悬浮节点凭空夹到 VDD", () => {
    const r = bootstrap(),
      small = bootstrap({ cboot: 10 * fF });
    expect(r.high).toBeCloseTo(1.76, 8);
    expect(r.full.u).toBeCloseTo(0.16, 8);
    expect(r.unsafe).toBe(true);
    expect(small.unsafe).toBe(false);
    expect(small.high).toBeCloseTo(1.4, 8);
    expect(small.target).toBeCloseTo(1, 8);
    const slew = bootstrap({ rise: 200 * ps });
    expect(
      Math.max(...slew.times.map((_, j) => Math.abs(slew.at(j).q - slew.q0))),
    ).toBeLessThan(1e-27);
  });
  it("两相寄存器只在实际传播完成时判抢跑", () => {
    const r = dynamicRegister();
    expect(validateCircuit(r.circuit)).toEqual([]);
    expect(r.at(0.7 * ns).x).toBeCloseTo(1.2, 6);
    expect(r.at(0.7 * ns).q).toBe(0);
    expect(r.at(1.5 * ns).q).toBe(1.2);
    expect(r.at(3.5 * ns).q).toBe(0);
    expect(dynamicRegister({ delta: -0.05, glitch: 1 }).race).toBe(true);
    expect(dynamicRegister({ delta: -0.05, glitch: 1, ron: 12e3 }).race).toBe(
      false,
    );
    expect(dynamicRegister({ delta: 0.05, glitch: 1 }).race).toBe(false);
  });
});
describe("09 · 动态 NAND、双节点 RC 与保持器", () => {
  it("独立电荷分享与保持器预充视图按支路 R 和节点 C 求解", () => {
    const pre = prechargeWindow({ ...sharingDefaults, internal: 1 });
    const one = pre.at(-pre.duration + 20 * ps);
    expect(one.x).toBeCloseTo(1.2 * (1 - Math.exp(-1)), 8);
    expect(one.u).toBeCloseTo(1.2 * (1 - Math.exp(-4)), 8);
    expect(one.iPre * 1000 + one.x).toBeCloseTo(1.2, 8);
    expect(one.iU * 1000 + one.u).toBeCloseTo(1.2, 8);
  });
  it("PE NAND 的真实串联拓扑、预充与求值", () => {
    const r = pe();
    expect(validateCircuit(r.circuit)).toEqual([]);
    expect(r.circuit.devices).toHaveLength(4);
    expect(r.tauPre / ps).toBeCloseTo(20, 8);
    expect(r.ideal90 / ps).toBeCloseTo(46.051702, 5);
    expect(r.tauDown / ps).toBeCloseTo(120, 8);
    expect(r.ideal50 / ps).toBeCloseTo(83.177662, 5);
    expect(r.t90! / ps).toBeCloseTo(46.051702, 4);
    expect(r.t50! / ps).toBeCloseTo(83.177662, 2);
    expect(r.start.u / r.start.x).toBeCloseTo(2 / 3, 7);
    expect(r.start.f! / r.start.x).toBeCloseTo(1 / 3, 7);
    expect(pe({ a: 0, b: 0 }).start.floating).toBe(true);
    expect(pe({ a: 1, b: 0 }).t50).toBeNull();
    expect(pe({ a: 1, b: 0, cu: 5 * fF }).last.x).toBeCloseTo(0.96, 4);
    expect(pe({ a: 1, b: 0, cu: 5 * fF, u0: 1.2 }).last.x).toBeCloseTo(1.2, 4);
  });
  it("输入历史保持与下一次预充，极短脉冲也切段", () => {
    const r = pe({ pulse: 1, arrival: 30 * ps, fall: 200 * ps });
    expect(r.failed).toBe(true);
    expect(r.at(310 * ps).x).toBeCloseTo(r.at(200 * ps).x, 9);
    expect(r.at(600 * ps).x).toBeGreaterThan(1.19);
    const short = pe({ pulse: 1, arrival: 30 * ps, fall: 30.01 * ps });
    expect(short.last.x).toBeLessThan(short.start.x);
    expect(pe({ restart: 0, a: 0, b: 0, x0: 0.3 }).last.x).toBe(0.3);
  });
  it("同相错误级联失去电荷，延后打开 footer 或静态反相可修复", () => {
    const r = cascade();
    expect(r.t1 / ps).toBeCloseTo(138.62944, 4);
    expect(r.t2 / ps).toBeCloseTo(27.725887, 4);
    expect(r.final).toBeCloseTo(0.0375, 9);
    expect(r.at(300 * ps).x2).toBeCloseTo(r.final, 9);
    expect(r.failed).toBe(true);
    expect(cascade({ cutoff: 20 * ps }).failed).toBe(false);
    expect(cascade({ start: 150 * ps }).failed).toBe(false);
    expect(cascade({ restore: 1 }).failed).toBe(false);
  });
  it("孤立均压、阈值限制、漏电与 keeper 的电荷账", () => {
    const r = sharing();
    expect(r.eq).toBeCloseTo(0.64, 9);
    expect(r.q0 / fF).toBeCloseTo(16, 7);
    expect(r.tau / ps).toBeCloseTo(8, 7);
    expect(r.last.x).toBeCloseTo(0.64, 6);
    expect(r.last.u).toBeCloseTo(0.64, 6);
    expect(r.at(r.times.indexOf(r.tau)).x).toBeCloseTo(0.64 + 0.16 / Math.E, 7);
    const a = sharing({ x0: 1.2 }),
      b = sharing({ x0: 1.2, mos: 1, duration: 4 * ns });
    expect(a.eq).toBeCloseTo(0.96, 9);
    expect(b.xFinal).toBeCloseTo(1, 9);
    expect(b.uFinal).toBeCloseTo(0.8, 9);
    expect(Math.abs(b.last.u - 0.8)).toBeLessThan(0.015);
    const h = sharing({ x0: 1.2, mos: 1, duration: 4 * ns }, 0.5);
    expect(
      Math.max(...h.times.map((_, i) => Math.abs(h.at(i).u - b.at(i).u))),
    ).toBeLessThan(1e-5);
    for (const mos of [0, 1]) {
      const w = sharing({
        x0: 1.2,
        keeper: 1,
        leak: 1e-7,
        duration: 2 * ns,
        mos,
      });
      expect(w.last.qk).toBeGreaterThan(0);
      expect(w.last.ql).toBeGreaterThan(0);
      expect(Math.abs(w.last.error)).toBeLessThan(1e-25);
    }
    const noDip = sharing({ internal: 1, x0: 1.2 });
    expect(noDip.min).toBeCloseTo(1.2, 9);
    expect(sharing({ keeper: 1, x0: 0.66 }).trip).not.toBeNull();
  });
  it("过强 keeper 将导致永不交越；恰好等强时仅渐近", () => {
    const r = keeper();
    expect(r.base / ps).toBeCloseTo(83.17766, 4);
    expect(r.eq).toBeCloseTo(0.10909091, 7);
    expect(r.tOff / ps).toBeCloseTo(87.1, 1);
    expect(r.at(r.tOff).x).toBeCloseTo(0.6, 8);
    expect(r.at(r.tOff + ps).iK).toBe(0);
    expect(r.at(30 * ps).iK).toBeGreaterThan(0);
    expect(keeper({ rk: 3000 }).eq).toBeCloseTo(0.8, 8);
    expect(keeper({ rk: 3000 }).tOff).toBe(Infinity);
    expect(keeper({ rk: 6000 }).asymptotic).toBe(true);
    expect(keeper({ rk: 6000 }).tOff).toBe(Infinity);
  });
});
describe("09 · Domino 与统一极性对比", () => {
  it("AB+C 的 12T，默认两级 70/140 ps，任意向量与超窗", () => {
    const r = domino();
    expect(validateCircuit(r.circuit)).toEqual([]);
    expect(r.circuit.devices).toHaveLength(12);
    expect(r.first.y / ps).toBeCloseTo(70, 8);
    expect(r.second.y / ps).toBeCloseTo(140, 8);
    for (const a of [0, 1])
      for (const b of [0, 1])
        for (const c of [0, 1]) {
          expect(domino({ a, b, c }).last.y2).toBe(+(!!(a && b) || !!c));
        }
    expect(domino({ evaluate: 130 * ps }).under).toBe(true);
    expect(domino({ glitch: 1, c: 1, a: 0 }).hazard).toBe(true);
    expect(domino({ glitch: 2, fall: 160 * ps }).hazard).toBe(true);
    expect(domino({ keeper: 1, rk: 1e3 }).under).toBe(true);
    expect(domino({ ta: 30 * ps, tb: 20 * ps }).second.y / ps).toBeCloseTo(
      170,
      7,
    );
  });
  it("NP header 和预放电管共用 φbar", () => {
    const r = npPair();
    expect(validateCircuit(r.circuit)).toEqual([]);
    expect(r.at(-ps)).toMatchObject({ x: 1, z: 0 });
    expect(r.at(200 * ps)).toMatchObject({ x: 0, z: 1 });
    expect(npPair({ a: 0 }).at(200 * ps)).toMatchObject({ x: 1, z: 0 });
    expect(npPair({ lag: 260 * ps }).valid).toBe(false);
  });
  it("持续真输入，静态门无理想切换，动态门每拍仍需给 X/Y 与时钟充电", () => {
    const s = compareGate({}, "static"),
      raw = compareGate({}, "pe"),
      d = compareGate({}, "domino");
    expect(s.total).toBe(0);
    expect(d.total).toBeGreaterThan(d.clock);
    expect(d.clock / fF).toBeCloseTo(5.76, 6);
    expect(raw.inv).toBe(false);
    expect(raw.transistors).toBe(4);
    expect(d.transistors).toBe(6);
    expect(compareGate({ keeper: 1 }, "domino").transistors).toBe(7);
    expect(d.tY!).toBeGreaterThan(d.tX!);
    expect(d.success).toBe(true);
    expect(compareGate({ fixed: 0 }, "static").switching).toBeGreaterThan(0);
    expect(compareGate({ keeper: 1, rk: 3000 }, "domino").success).toBe(false);
  });
  it("物理量越界必须显式拒绝", () => {
    for (const run of [
      () => pe({ cl: 0 }),
      () => sharing({ cu: 0 }),
      () => bootstrap({ cboot: 0 }),
      () => keeper({ rpd: -5 }),
      () => retention({ vih: 0.1 }),
    ])
      expect(run).toThrow();
  });
});
