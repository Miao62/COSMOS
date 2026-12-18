import { operating } from "../operating";
import { assessLoop, stepAnalysis } from "../loop";
import { forward } from "../network";
import { otaDefaults } from "../design";
import { sizeAtPower, sizingDefaults } from "./stages";
import { inputNoise, outputLimits } from "./quality";
import { slewStep } from "./slew";
import type { Params } from "../../studio/types";

export function budgetCase(values: Params, topo: number) {
  const p: Params = { ...otaDefaults, ...sizingDefaults, ...values };
  const edits = sizeAtPower(p, topo);
  const design: Params = { ...p, ...edits };
  const o = operating(design);
  const A = forward(design, o);
  const loop = assessLoop(A, design.beta);
  const linear = stepAnalysis(loop.closed, {
    amplitude: design.stepV,
    band: design.errDyn,
    count: 321,
  });
  const noise = inputNoise(design, o);
  const limits = outputLimits(design, o);
  const dcError = 1 / (1 + design.beta * o.a0);
  const validPower = Math.abs(o.power - p.pMax) <= 1e-10 * p.pMax;
  // A legal final level alone does not exclude a transient current limit at
  // the internal or output stage. Test the same step against both stages.
  const nonlinear = linear.stable
    ? slewStep(design, o, { count: 201 })
    : undefined;
  const large = !!nonlinear && (nonlinear.anyLimit || nonlinear.anyClip);
  const wn = edits.wlN * p.ln,
    wp = edits.wlP * p.lp;
  const tail = edits.wlTail * (o.folded ? p.lp : p.ln) ** 2;
  const area =
    tail +
    (o.folded ? 4 : o.telescope ? 4 : 2) * p.ln * wn +
    (o.folded ? 6 : o.telescope ? 4 : 2) * p.lp * wp +
    (o.two ? edits.wlDrive * p.lp ** 2 + edits.wlSink * p.ln ** 2 : 0);
  return {
    design,
    edits,
    o,
    A,
    loop,
    linear,
    noise,
    limits,
    dcError,
    validPower,
    large,
    area,
  };
}
