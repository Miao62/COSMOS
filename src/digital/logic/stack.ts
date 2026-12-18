import { bisect } from "../mos";
import { timing, timingDefaults } from "../sequential/timing";
import type { Params } from "../../studio/types";

export const fF = 1e-15,
  ps = 1e-12;
export const stackDefaults = {
  vdd: 1.2,
  nor: 0,
  cx: 2 * fF,
  cl: 10 * fF,
  near: 1e3,
  far: 1e3,
  late: 1,
  weak: 0,
  vt: 0.4,
};
export function stack(p: Params = stackDefaults) {
  const { vdd: V, cl: cy, cx, near: ra, far: rb, nor } = p;
  if (!(Math.min(ra, rb, cy, V) > 0 && cx >= 0))
    throw Error("请设置正的电阻、负载和电源电压");
  // Reflect NOR voltages around the supply. "near" means the device nearest Y.
  const x0 = p.late ? Math.max(0, V - (p.weak ? p.vt : 0)) : 0;
  const refl = (v: number) => (nor ? V - v : v);
  const tau0 = (ra + rb) * cy,
    elmore = rb * cx + tau0;
  if (cx === 0) {
    const at = (t: number) => {
      const v = V * Math.exp(-t / tau0);
      return { x: refl((v * rb) / (ra + rb)), y: refl(v) };
    };
    return {
      at,
      elmore,
      tau0,
      delay: Math.LN2 * tau0,
      slope: (nor ? V : -V) / tau0,
      lo: 1 / tau0,
      hi: Infinity,
    };
  }
  // [Y,X](t) = C1 exp(−lo t) + C2 exp(−hi t). Use the product of the
  // roots to avoid subtracting two nearly equal numbers for the slow pole.
  const a = 1 / (ra * cy),
    b = 1 / (ra * cx),
    c = 1 / (rb * cx),
    sum = a + b + c;
  const hi = (sum + Math.hypot(a - b - c, 2 * Math.sqrt(a * b))) / 2,
    lo = (a * c) / hi;
  const dy = a * (x0 - V),
    dx = b * (V - x0) - c * x0;
  const slow = (hi * V + dy) / (hi - lo),
    fast = V - slow;
  const slowX = (hi * x0 + dx) / (hi - lo),
    fastX = x0 - slowX;
  function at(t: number) {
    const e = Math.exp(-lo * t),
      f = Math.exp(-hi * t);
    return { y: refl(slow * e + fast * f), x: refl(slowX * e + fastX * f) };
  }
  const delay = bisect((t) => at(t).y - 0.5 * V, 0, 10 / lo, 1e-21);
  return { at, elmore, tau0, delay, slope: nor ? -dy : dy, lo, hi };
}

export const effortDefaults = {
  tau: 10 * ps,
  c1: 2 * fF,
  load: 324 * fF,
  branch: 1,
  n: 2,
  kind: 0,
  parasitic: 0,
  p1: 1,
  p2: 2,
  p3: 1,
};
export type EffortStage = { name: string; g: number; p: number; b: number };
export function sizePath(
  path: EffortStage[],
  c1: number,
  load: number,
  tau: number,
) {
  if (
    !path.length ||
    !(Math.min(c1, load, tau) > 0) ||
    path.some((e) => e.g <= 0 || e.b < 1 || e.p < 0)
  )
    throw Error("检查扇入、分支和负载");
  const n = path.length,
    G = path.reduce((s, v) => s * v.g, 1),
    B = path.reduce((s, v) => s * v.b, 1),
    H = load / c1,
    F = G * B * H;
  const f = F ** (1 / n);
  let next = load;
  const stages = [...path]
    .reverse()
    .map((e) => {
      const on = next,
        total = e.b * on,
        cin = (total * e.g) / f;
      next = cin;
      return {
        ...e,
        cin,
        on,
        total,
        h: total / cin,
        d: f + e.p,
        delay: tau * (f + e.p),
      };
    })
    .reverse();
  const P = path.reduce((s, v) => s + v.p, 0);
  return { stages, G, B, H, F, f, P, d: n * f + P, total: (n * f + P) * tau };
}
export function logical(p: Params = effortDefaults) {
  const inv = { name: "INV", g: 1, p: 1, b: 1 };
  const nand = (n: number) => ({
    name: "NAND" + n,
    g: (n + 2) / 3,
    p: n,
    b: p.branch,
  });
  const nor = (n: number) => ({
    name: "NOR" + n,
    g: (2 * n + 1) / 3,
    p: n,
    b: p.branch,
  });
  const path =
    p.kind === 2
      ? [inv]
      : p.kind === 3
        ? [nand(4)]
        : p.kind === 4
          ? [
              { ...nand(2), b: 1 },
              { ...nor(2), b: 1 },
              { ...inv, b: p.branch },
            ]
          : [inv, p.kind === 1 ? nor(p.n) : nand(p.n), inv];
  // NAND4 = NOT(NOR(NAND(A,B),NAND(C,D))) along either symmetric input path.
  if (p.parasitic)
    path.forEach((v, i) => (path[i] = { ...v, p: p["p" + (i + 1)] }));
  return sizePath(path, p.c1, p.load, p.tau);
}
export const pathDefaults: Params = {
  ...timingDefaults,
  locked: 1,
  pcq: 40 * ps,
  setup: 25 * ps,
  period: 320 * ps,
  ccq: 15 * ps,
  tcd: 30 * ps,
  hold: 50 * ps,
  bufMin: 10 * ps,
  bufMax: 20 * ps,
  k: 1,
  vdd: 1.2,
  cl: 40 * fF,
  r0: 1e4,
  c0: fF,
  target: 240 * ps,
  real: 0,
  grid: 0,
  late: 0,
  cx: 2 * fF,
};

export function pathBudget(p: Params, k = p.k) {
  const { cl, r0, c0 } = p;
  if (!(Math.min(cl, r0, c0, k, p.vdd) > 0))
    throw Error("电容、驱动电阻及尺寸必须为正");
  const cn = 4 * k * c0,
    x = 2 * c0 + cn,
    y = 3 * k * c0 + cl;
  const d0 = Math.LN2 * r0 * x;
  // U2 is high; in falling-Y mode X starts discharged. The independent
  // alternate order illustrates a different launching pin.
  const rc = p.real
    ? stack({
        ...stackDefaults,
        near: r0 / (2 * k),
        far: r0 / (2 * k),
        cx: p.cx * k,
        cl: y,
        vdd: p.vdd,
        late: p.late,
      })
    : null;
  const d1 = rc?.delay ?? (Math.LN2 * r0 * y) / k;
  const tpd = d0 + d1,
    energy = (x + y) * p.vdd ** 2;
  const signoff = timing({ ...p, tpd });
  return { k, x, y, cn, d0, d1, tpd, energy, rc, signoff };
}

export function pathOptions(p: Params) {
  // Unimodal two-stage budget. The unpatched optimum is analytic.
  const delay = (k: number) => pathBudget(p, k).tpd;
  let best = Math.sqrt(p.cl / (4 * p.c0));
  if (p.real) {
    let a = 0.5,
      b = 8;
    for (let j = 0; j < 52; j++) {
      const d = (b - a) / 3;
      if (delay(a + d) < delay(b - d)) b -= d;
      else a += d;
    }
    best = (a + b) * 0.5;
  }
  best = Math.max(0.5, Math.min(8, best));
  const q = (k: number) => delay(k) - p.target;
  if (q(best) > 1e-19) return { best, low: null, high: null, pick: null };
  const low = q(0.5) <= 0 ? 0.5 : q(best) > 0 ? best : bisect(q, 0.5, best);
  const high = q(8) <= 0 ? 8 : q(best) > 0 ? best : bisect(q, best, 8);
  const inc = [0, 0.1, 0.5, 1][p.grid] ?? 0;
  let pick: number | null = low;
  if (inc) {
    pick = null;
    for (let j = 1; j * inc <= 8; j++) {
      const k = Number((j * inc).toFixed(4));
      if (k >= 0.5 && q(k) <= 1e-19) {
        pick = k;
        break;
      }
    }
  }
  return { best, low, high, pick };
}
export function timingCopy(p: Params, tpd: number) {
  const keys = [
    "pcq",
    "ccq",
    "tcd",
    "hold",
    "setup",
    "period",
    "skew",
    "bufMin",
    "bufMax",
    "buffer",
    "branch",
  ];
  return {
    ...Object.fromEntries(
      keys.filter((k) => Number.isFinite(p[k])).map((k) => [k, p[k]]),
    ),
    tpd,
    locked: 1,
  };
}
