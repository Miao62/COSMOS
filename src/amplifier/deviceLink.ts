import { device, physics, type Device, type Point } from "../device/physics";
import type { Design, Values } from "./types";

/** Matched-current teaching points. M1 is independent. Auxiliary transistors
 * share its overdrive and process settings. W is solved for the branch ID,
 * never specified together with ID. These are local points, not a DC solver. */
export function deviceLink(d: Design): {
  values: Values;
  op: Point;
  aux: Device;
} {
  const primary = {
    ...d.device,
    polarity: "NMOS" as const,
    target: null,
    body: 0,
    clm: true,
    bodyEffect: true,
  };
  const op = physics(primary);
  function matched(polarity: Device["polarity"], diode = false) {
    const aux = {
      ...device(polarity),
      width: 1,
      gate: primary.gate,
      drain: diode ? primary.gate : primary.drain,
      length: primary.length,
      vth0: primary.vth0,
      temperature: primary.temperature,
      lambda: primary.lambda,
      gamma: primary.gamma,
    };
    const unit = physics(aux).current;
    if (unit > 0) aux.width = op.current / unit;
    return aux;
  }
  const aux = matched(
    d.topology === "sf" || d.topology === "cascode" ? "NMOS" : "PMOS",
    d.load === "diode",
  );
  const m2 = physics(aux);
  const pm = physics(matched("PMOS"));
  const values = {
    ...d.values,
    gm: op.gm,
    ro1: op.ro,
    gm2: m2.gm,
    ro2: m2.ro,
    gm3: pm.gm,
    ro3: pm.ro,
    ro4: pm.ro,
    gmb: d.topology === "cascode" ? m2.gmb : op.gmb,
    vov: op.overdrive,
    vov2: m2.overdrive,
    id: op.current,
    vx: primary.drain,
  };
  return { values, op, aux };
}
