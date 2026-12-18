import { selfBias } from "./bias";
import type { Params } from "../../studio/types";

export const startupLevel = 0.5;
// A reduced autonomous current loop. x is stored drive normalized to the
// nominal current; a depleted loop cannot spontaneously leave zero.
// ΔVgs − IR = I*R(√x − x). Transconductance is proportional to √x.
// The supply crossing is treated as an event, never stepped across.
export function startup(p: Params, substeps = 2) {
  const point = selfBias(p),
    tau = Math.max(1e-10, p.refTau);
  const ramp = Math.max(0, p.refRamp);
  const enable = point.feasible ? (ramp * point.required) / p.vdd : Infinity;
  const seed = Math.max(0, p.refInit);
  const drive = p.refStart && point.feasible ? Math.max(0, p.refStrength) : 0;
  const injection = (x: number) => drive * Math.max(0, 1 - x / startupLevel);
  const f = (x: number) => x * (1 - Math.sqrt(Math.max(0, x))) + injection(x);
  const end = Math.max(
    ramp + 4 * tau,
    (point.feasible ? enable : ramp) +
      32 * tau +
      (seed && drive === 0 && point.feasible ? enable : 0),
  );
  const t: number[] = [],
    i: number[] = [],
    inj: number[] = [],
    supply: number[] = [],
    stored: number[] = [],
    gates: number[] = [];
  const times = [0, end];
  if (ramp > 0 && ramp < end) times.push(ramp);
  if (enable > 0 && enable < end) times.push(enable);
  const points = Array.from(new Set(times)).sort((a, b) => a - b);
  let x = seed,
    start = NaN,
    exit = NaN,
    settle = NaN;
  const add = (time: number) => {
    const active = time >= enable,
      v = p.vdd * (ramp ? Math.min(1, time / ramp) : 1);
    const a = active ? x * point.target : 0;
    const pump = active ? injection(x) * point.target : 0;
    t.push(time);
    supply.push(v);
    stored.push(x);
    i.push(a);
    inj.push(pump);
    gates.push(a > 0 ? p.vth + point.ov * Math.sqrt(x) : 0);
    if (pump > 0 && !Number.isFinite(start)) start = time;
    if (pump === 0 && Number.isFinite(start) && !Number.isFinite(exit))
      exit = time;
    if (active && Math.abs(1 - x) <= 0.01 && !Number.isFinite(settle))
      settle = time;
  };
  add(0);
  for (let k = 1; k < points.length; k++) {
    const a = points[k - 1],
      b = points[k];
    const n = Math.max(6, Math.ceil(((b - a) / end) * 640));
    const dt = (b - a) / n;
    const steps = Math.max(substeps, Math.ceil((dt / tau) * 15));
    const h = dt / tau / steps;
    for (let j = 1; j <= n; j++) {
      const u = j === n ? b : a + dt * j;
      if (a < enable) x = seed * Math.exp(-u / tau);
      else
        for (let l = 0; l < steps; l++) {
          const k1 = f(x),
            k2 = f(x + (h * k1) / 2),
            k3 = f(x + (h * k2) / 2),
            k4 = f(x + h * k3);
          x = Math.max(0, x + (h * (k1 + 2 * k2 + 2 * k3 + k4)) / 6);
        }
      add(u);
    }
  }
  const ok = point.valid && Math.abs(1 - x) <= 0.01 && inj.at(-1) === 0;
  return {
    point,
    t,
    i,
    inj,
    supply,
    stored,
    gates,
    seed,
    drive,
    enable,
    start,
    exit,
    settle,
    end,
    ok,
    reason:
      point.reason || (ok ? "" : "观察窗口内尚未收敛，检查启动强度和初态"),
  };
}

// Charge balance in the averaged switched-capacitor alternative. A constant
// I charges the bypass capacitor except during the sink pulse, I/duty.
export function switched(p: Params) {
  const b = selfBias({ ...p, refSC: 1 });
  const period = 1 / p.refF,
    duty = Math.min(0.95, Math.max(0.05, p.refClockDuty));
  const charge = b.current * period;
  const pp = (charge * (1 - duty)) / p.refCB;
  const t = Array.from({ length: 301 }, (_, i) => (3 * period * i) / 300);
  const phase = (x: number) => x / period - Math.floor(x / period);
  const ripple = t.map((x) => {
    const u = phase(x);
    return pp * (u < duty ? 0.5 - u / duty : (u - duty) / (1 - duty) - 0.5);
  });
  return { t, ripple, pp, period, charge, duty, req: b.r };
}
