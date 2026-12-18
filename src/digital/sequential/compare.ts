import type { Params } from "../../studio/types";
import {
  events,
  ps,
  fF,
  reached,
  requirePositive,
  requireNonnegative,
} from "./time";

export const compareDefaults: Params = {
  vdd: 1.2,
  cl: 20 * fF,
  cx: 10 * fF,
  cclk: 4 * fF,
  pre: 200 * ps,
  evaluate: 400 * ps,
  rpre: 1e3,
  rpd: 6e3,
  rk: 60e3,
  rs: 4e3,
  ri: 2e3,
  fixed: 1,
  keeper: 0,
  leak: 0,
  mode: 2,
};
type WireSample = { x: number; y: number };
export type Flavor = "static" | "pe" | "domino" | "nand";
type Section = {
  start: number;
  end: number;
  at: (t: number) => WireSample;
  up: number;
  down: number;
  yHigh: boolean;
};

/** Ideal inverting threshold at VDD/2 followed by a loaded linear driver.
 * Energy integrates only the conducting supply paths (plus clock and a separate
 * equivalent quiescent current). Internal nodes are not folded into external CL.
 */
export function compareGate(input: Params, flavor: Flavor) {
  const p = { ...compareDefaults, ...input };
  requirePositive(
    p.vdd,
    p.cl,
    p.cx,
    p.pre,
    p.evaluate,
    p.rpre,
    p.rpd,
    p.rk,
    p.rs,
    p.ri,
  );
  requireNonnegative(p.cclk, p.leak);
  const { vdd, cl, ri, pre } = p,
    period = pre + p.evaluate,
    vm = vdd / 2;
  const dynamic = flavor === "pe" || flavor === "domino",
    inv = flavor === "static" || flavor === "domino";
  const cx = inv ? p.cx : cl,
    keeper = flavor === "domino" && p.keeper;
  let x = 0,
    y = vdd;
  // Warm-up to the periodic state; short windows can carry prior-cycle history.
  let parts: Section[] = [],
    q = 0,
    tX: number | null = null,
    tY: number | null = null,
    tPre: number | null = null;
  function run(isEval: boolean) {
    const precharging = dynamic ? !isEval : !p.fixed && !isEval;
    const pathUp = precharging ? 1 / (dynamic ? p.rpre : p.rs) : 0;
    const down = precharging ? 0 : 1 / (dynamic ? p.rpd : p.rs);
    let t = isEval ? pre : 0;
    const stop = isEval ? period : pre;
    let high = x > vm;
    for (let j = 0; j < 2 && t < stop; j++) {
      const up = pathUp + (high && keeper ? 1 / p.rk : 0),
        xInf = (vdd * up) / (up + down),
        tx = cx / (up + down);
      const cross =
        xInf > vm !== high && Math.abs(xInf - vm) > 1e-14
          ? tx * Math.log((x - xInf) / (vm - xInf))
          : Infinity;
      const dt = Math.min(stop - t, cross);
      const x0 = x,
        y0 = y,
        yInf = high ? 0 : vdd,
        ty = ri * cl;
      const at = (a: number) => ({
        x: xInf + (x0 - xInf) * Math.exp(-a / tx),
        y: yInf + (y0 - yInf) * Math.exp(-a / ty),
      });
      if (dt > 0)
        parts.push({ start: t, end: t + dt, at, up, down, yHigh: !high });
      const end = at(dt);
      const dq =
        up * ((vdd - xInf) * dt + (x0 - xInf) * tx * Math.expm1(-dt / tx));
      q += dq + (inv && !high ? cl * (end.y - y0) : 0);
      if (isEval && y0 <= vm && end.y >= vm && yInf === vdd)
        tY = t - pre + ty * Math.log((vdd - y0) / (vdd - vm));
      if (!isEval && x0 <= 0.9 * vdd && end.x >= 0.9 * vdd)
        tPre = t + tx * Math.log((xInf - x0) / (xInf - 0.9 * vdd));
      x = end.x;
      y = end.y;
      t += dt;
      if (dt < cross) break;
      if (isEval) tX = t - pre;
      high = !high;
    }
  }
  let converged = false;
  for (let i = 0; i < 240; i++) {
    const oldX = x,
      oldY = y;
    q = 0;
    tX = null;
    tY = null;
    tPre = null;
    parts = [];
    run(false);
    run(true);
    if (Math.abs(oldX - x) + Math.abs(oldY - y) < vdd * 1e-9) {
      converged = true;
      break;
    }
  }
  const at = (t: number) => {
    const part = parts.find((e) => !reached(t, e.end)) ?? parts.at(-1)!;
    const r = part.at(t - part.start);
    return {
      ...r,
      output: inv ? r.y : r.x,
      up: part.up * (vdd - r.x),
      down: part.down * r.x,
    };
  };
  const edges = events(...parts.map((s) => s.start), period);
  const clock = dynamic ? p.cclk * vdd * vdd : 0;
  const switching = q * vdd,
    quiet = p.leak * vdd * period,
    total = switching + clock + quiet;
  const end = at(period),
    early = at(pre);
  const success =
    end.x < vm && (!inv || end.y > vm) && (!dynamic || early.x >= 0.9 * vdd);
  return {
    at,
    edges,
    success,
    period,
    converged,
    clock,
    switching,
    quiet,
    total,
    tX: tX as number | null,
    tY: tY as number | null,
    tPre: tPre as number | null,
    transistors: 4 + 2 * +inv + +!!keeper,
    cx,
    inv,
    dynamic,
  };
}
